/** Actualiza el organigrama DOC-RHU-01 con los puestos y personas vigentes
 *  indicados el 10-dic-2026. El documento sigue en la versión 1.0 «para firma»:
 *  la 1.0 aún no se firma, así que se corrige antes de imprimirla.
 *
 *   Revisión sin tocar la base (PDF y plantilla resultante):
 *     npx tsx scripts/documents-v1/organigrama.ts --check --snapshot <fila de documents.json> --out <carpeta>
 *
 *   Carga real (usa la misma RPC que la app; la revisión anterior queda en document_versions):
 *     NEXT_PUBLIC_SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… \
 *     npx tsx scripts/documents-v1/organigrama.ts --apply --confirm-host <host de Supabase> */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { digitalTemplateContent } from '../../src/lib/documents/catalog';
import { generateDigitalPdf } from '../../src/lib/documents/pdf';
import { initialDigitalValues, type DigitalSection, type DigitalTemplate } from '../../src/lib/documents/schema';
import { readDigitalTemplate } from '../../src/lib/documents/validation';
import { ACTOR_USERNAME, VERSION } from './common';

const CODE = 'DOC-RHU-01';
const CHANGE_SUMMARY = 'Organigrama actualizado con los puestos y personas vigentes al 10-dic-2026, incluidas Ingeniería de soldadura e Ingeniería de automatización, las vacantes y quién las cubre, y de quién depende cada puesto.';

type Node = NonNullable<DigitalSection['flow']>['nodes'][number];

// Dirección arriba; las cuatro áreas en una fila; los puestos de cada área se
// apilan debajo con sangría por nivel (la app y el PDF trazan el riel de dependencia).
const W = 260, PITCH = 300, LEFT = 20, AREA_Y = 142, STACK_Y = 250, STEP = 86, INDENT = 30;
const WIDTH = LEFT * 2 + PITCH * 3 + W;
const COLUMNS = { administracion: 0, produccion: 1, ingenieria: 2, calidad: 3 } as const;

/** [id, puesto, persona, depende de, columna, nivel de sangría, lugar en la pila, vacante] */
const POSITIONS: [string, string, string, string | null, number, number, number, boolean?][] = [
    ['direccion', 'Dirección General', 'Irving Cortez', null, -1, 0, -1],
    ['administracion', 'Administración', 'Irving Cortez y Eduardo Castañeda', 'direccion', COLUMNS.administracion, 0, -1],
    ['produccion', 'Producción', 'Irving Cortez', 'direccion', COLUMNS.produccion, 0, -1],
    ['ingenieria', 'Ingeniería', 'Irving Cortez', 'direccion', COLUMNS.ingenieria, 0, -1],
    ['calidad', 'Calidad e ISO', 'Eduardo Castañeda', 'direccion', COLUMNS.calidad, 0, -1],
    ['auxiliar-administrativo', 'Auxiliar administrativo', 'Vacante: lo cubren Eduardo Castañeda e Irving Cortez', 'administracion', COLUMNS.administracion, 1, 0, true],
    ['produccion-automatizacion', 'Producción, automatización y entregas', 'Ernesto Macías', 'produccion', COLUMNS.produccion, 1, 0],
    ['operador-cnc', 'Operador CNC', 'Eduardo Castañeda', 'produccion-automatizacion', COLUMNS.produccion, 2, 1],
    ['operador-soldadura', 'Operador de soldadura', 'Jorge Escárcega', 'produccion-automatizacion', COLUMNS.produccion, 2, 2],
    ['operador-multifuncional', 'Operador multifuncional', 'Andrés Lechuga', 'produccion-automatizacion', COLUMNS.produccion, 2, 3],
    ['auxiliar-operativo', 'Auxiliar operativo', 'Vacante: lo cubren Andrés Lechuga y Ernesto Macías', 'produccion-automatizacion', COLUMNS.produccion, 2, 4, true],
    ['ingenieria-cnc', 'Ingeniería CNC', 'Eduardo Castañeda', 'ingenieria', COLUMNS.ingenieria, 1, 0],
    ['ingenieria-soldadura', 'Ingeniería de soldadura', 'Irving Cortez', 'ingenieria', COLUMNS.ingenieria, 1, 1],
    ['ingenieria-automatizacion', 'Ingeniería de automatización', 'Ernesto Macías', 'ingenieria', COLUMNS.ingenieria, 1, 2],
];

function place([id, title, person, parent, column, depth, index, vacant]: (typeof POSITIONS)[number]): Node {
    const base = { id, label: `${title}\n${person}`, ...(vacant ? { vacant: true } : {}) };
    if (!parent) return { ...base, x: (WIDTH - 300) / 2, y: 10, width: 300, height: 72 };
    if (index < 0) return { ...base, x: LEFT + column * PITCH, y: AREA_Y, width: W, height: 72 };
    return { ...base, x: LEFT + column * PITCH + depth * INDENT, y: STACK_Y + index * STEP, width: W - depth * INDENT, height: 64 };
}

/** Tabla de puestos: en orden de lectura, con de quién depende cada uno. */
const TABLE_ORDER = ['direccion', 'administracion', 'auxiliar-administrativo', 'calidad', 'ingenieria', 'ingenieria-cnc', 'ingenieria-soldadura',
    'ingenieria-automatizacion', 'produccion', 'produccion-automatizacion', 'operador-cnc', 'operador-soldadura', 'operador-multifuncional', 'auxiliar-operativo'];

const AUTHORITIES = [
    'Calidad e ISO coordina el Sistema de Gestión de Calidad y mantiene relación funcional con todos sus procesos. La representación de puestos y nombres no asigna ni modifica permisos de cuentas de la app.',
    'Las líneas del organigrama indican de quién depende cada puesto. Una persona puede ocupar más de un puesto; mientras un puesto está vacante, lo cubren las personas indicadas.',
    'La estructura deberá revisarse cuando cambien puestos, suplencias o facultades. Las descripciones detalladas se conservan en DOC-RHU-02 y el proceso de personal en RHU-01.',
];

function sectionOf(doc: DigitalTemplate, title: string): DigitalSection {
    const found = doc.sections.find(s => s.title === title);
    if (!found) throw new Error(`${CODE}: no existe la sección «${title}».`);
    return found;
}

export function organigrama(current: DigitalTemplate): DigitalTemplate {
    const doc = JSON.parse(JSON.stringify(current)) as DigitalTemplate;
    if (doc.code !== CODE) throw new Error(`Se esperaba ${CODE} y llegó ${doc.code}.`);
    if (TABLE_ORDER.length !== POSITIONS.length || TABLE_ORDER.some(id => !POSITIONS.some(p => p[0] === id))) throw new Error('La tabla y el diagrama no tienen los mismos puestos.');
    const nodes = POSITIONS.map(place);
    const edges = POSITIONS.filter(p => p[3]).map(p => ({ from: p[3]!, to: p[0] }));
    sectionOf(doc, 'Estructura organizacional').flow = {
        layout: 'org', nodes, edges, width: WIDTH,
        height: Math.max(...nodes.map(n => n.y + n.height)) + 12,
    };
    const table = sectionOf(doc, 'Puestos y personas').table;
    if (!table || table.key !== 'puestos-referencia') throw new Error(`${CODE}: falta la tabla de puestos.`);
    table.columns = [
        { key: 'puesto', type: 'text', label: 'Puesto', readOnly: true },
        { key: 'persona', type: 'text', label: 'Persona', readOnly: true },
        { key: 'depende', type: 'text', label: 'Depende de', readOnly: true },
    ];
    const byId = new Map(POSITIONS.map(p => [p[0], p]));
    table.initialRows = TABLE_ORDER.map(id => {
        const [, puesto, persona, parent, , , , vacant] = byId.get(id)!;
        return { puesto, persona: vacant ? persona.replace(/^Vacante: /, 'Vacante; ') : persona, depende: parent ? byId.get(parent)![1] : '—' };
    });
    const authorities = sectionOf(doc, 'Relación funcional y autoridades');
    if (!authorities.paragraphs?.[0]?.startsWith('Calidad e ISO coordina el Sistema de Gestión de Calidad')) throw new Error(`${CODE}: el texto de autoridades cambió.`);
    authorities.paragraphs = AUTHORITIES;
    return readDigitalTemplate(doc);
}

function args() {
    const list = process.argv.slice(2);
    const get = (name: string) => { const i = list.indexOf(name); return i >= 0 ? list[i + 1] : undefined; };
    return { check: list.includes('--check'), apply: list.includes('--apply'), snapshot: get('--snapshot'), out: get('--out'), host: get('--confirm-host') };
}

async function main() {
    const options = args();
    if (options.check) {
        if (!options.snapshot || !options.out) throw new Error('Indica --snapshot y --out.');
        const raw = JSON.parse(readFileSync(resolve(options.snapshot), 'utf8'));
        const row = Array.isArray(raw) ? raw[0] : raw;
        const template = organigrama(row.template_schema as DigitalTemplate);
        mkdirSync(resolve(options.out), { recursive: true });
        const pdf = generateDigitalPdf({ template, values: initialDigitalValues(template), folio: CODE, templateVersion: VERSION, templateRevision: row.revision + 1,
            revision: 0, status: 'blank', documentStatus: 'in_review', authorName: 'Sin captura', savedAt: new Date().toISOString() });
        writeFileSync(join(resolve(options.out), `${CODE}.pdf`), pdf.bytes);
        writeFileSync(join(resolve(options.out), `${CODE}.json`), JSON.stringify(template, null, 1));
        console.log(digitalTemplateContent(template));
        return;
    }
    if (!options.apply) throw new Error('Usa --check o --apply.');
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) throw new Error('Faltan NEXT_PUBLIC_SUPABASE_URL y la llave de servicio.');
    if (!options.host || new URL(url).host !== options.host) throw new Error(`Confirma el destino con --confirm-host ${new URL(url).host}`);
    const { data: actor, error: actorError } = await createClient(url, key).from('employees').select('id,full_name').eq('username', ACTOR_USERNAME).single();
    if (actorError || !actor) throw new Error(`No se encontró al usuario ${ACTOR_USERNAME}`);
    const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false },
        global: { headers: { 'x-smaa-actor': actor.id, 'x-smaa-reason': Buffer.from('Actualización del organigrama DOC-RHU-01').toString('base64') } } });
    const { data: doc, error } = await db.from('documents').select('id,folio,version,revision,status,template_schema').eq('folio', CODE).single();
    if (error || !doc) throw new Error(`${CODE}: ${error?.message || 'no encontrado'}`);
    if (doc.version !== VERSION || doc.status !== 'in_review') throw new Error(`${CODE} está en v${doc.version} (${doc.status}); se esperaba v${VERSION} para firma.`);
    const template = organigrama(doc.template_schema as DigitalTemplate);
    const { error: rpcError } = await db.rpc('update_digital_document_content', {
        p_document_id: doc.id, p_expected_revision: doc.revision, p_template_schema: template,
        p_content: digitalTemplateContent(template), p_actor_name: actor.full_name, p_change_summary: CHANGE_SUMMARY,
    });
    if (rpcError) throw new Error(`${CODE}: ${rpcError.message}`);
    // La RPC sube a 1.1 y deja borrador; la 1.0 nunca se firmó, así que sigue siendo la 1.0 para firma.
    const { error: updateError } = await db.from('documents').update({ version: VERSION, status: 'in_review' }).eq('id', doc.id).eq('revision', doc.revision + 1);
    if (updateError) throw new Error(`${CODE}: ${updateError.message}`);
    console.log(`~ ${CODE} v${VERSION} rev. ${doc.revision + 1} · para firma`);
}

main().catch(error => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; });
