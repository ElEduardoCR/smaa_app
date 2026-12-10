/** Partes interesadas (ISO 9001, 4.2) — propuesta del 10-dic-2026 para el taller de RAC-2026-03.
 *
 *  - Llena en la captura ISO-F-19/2026/0001 (sigue en borrador) si cada parte es requisito
 *    del SGC, cómo se atiende y su seguimiento, citando documentos y módulos del ERP.
 *  - «Producción» deja de ser parte interesada (es un proceso): su expectativa pasa a
 *    «Personal y operadores» y entra «Dirección y socios».
 *  - Alinea con la misma lista PGR-ISO-02 (4.2 y 8), SGC-MC-01 (comunicación externa),
 *    MAN-SGC-01 (alcance, 4.3) e ISO-P-01 (revisión por la Dirección).
 *  - El seguimiento de cada parte cita los indicadores del módulo Analítica del SGC.
 *  - Reasigna a Jose Eduardo Castañeda Regalado las actividades pendientes de Paulina
 *    Delgado (ya no trabaja en SMAA): RAC (ISO-F-08), corte ISO-F-18 y riesgos de ISO-F-19.
 *    Lo histórico (listas de verificación, asistencia, plan y memorándum de auditoría) no cambia.
 *  - Las plantillas se cambian con la RPC de la app (la revisión anterior queda en
 *    document_versions) y conservan su versión 1.0 y su estado; nada estaba firmado.
 *    Cada captura se guarda como revisión nueva con su PDF, igual que desde la app.
 *
 *   Revisión sin tocar la base:
 *     npx tsx scripts/documents-v1/partes-interesadas.ts --check --documents <documents.json> --entries <document_entries.json> --out <carpeta>
 *   Carga real:
 *     NEXT_PUBLIC_SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… \
 *     npx tsx scripts/documents-v1/partes-interesadas.ts --apply --confirm-host <host de Supabase> */
import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { digitalTemplateContent } from '../../src/lib/documents/catalog';
import { generateDigitalPdf } from '../../src/lib/documents/pdf';
import { initialDigitalValues, type DigitalRow, type DigitalSection, type DigitalTemplate, type DigitalValues } from '../../src/lib/documents/schema';
import { readDigitalTemplate, validateDigitalValues } from '../../src/lib/documents/validation';
import { ACTOR_USERNAME } from './common';

const BUCKET = 'digital-document-pdfs';
const ENTRY_FOLIO = 'ISO-F-19/2026/0001';
const CHANGE_SUMMARY = 'Partes interesadas alineadas con ISO-F-19: «Producción» deja de ser parte interesada (es un proceso) y entra «Dirección y socios»; referencias a ISO-F-19 y al módulo Analítica del SGC para requisitos, atención y seguimiento.';

type Party = { parte: string; expectativa: string; necesidades: string; requisito: 'Sí' | 'No'; atencion: string; seguimiento: string };

export const PARTIES: Party[] = [
    {
        parte: 'Clientes industriales',
        expectativa: 'Piezas y ensambles conformes a plano, calidad consistente, entregas a tiempo, trazabilidad y certificación ISO 9001.',
        necesidades: 'Piezas, estructuras y ensambles conformes al plano y la especificación aprobados; calidad consistente; entregas completas y a tiempo; trazabilidad; aviso oportuno de cambios o retrasos, y un SGC certificado en ISO 9001.',
        requisito: 'Sí',
        atencion: 'Revisión de requisitos antes de comprometer el pedido (VTA-01, VTA-F-01) y plan por pedido (VTA-F-02). Fabricación con hoja viajera e inspección (PRD-F-01), liberación (PRD-F-04) y control de salidas no conformes (PRD-F-05), con la trazabilidad de la orden de trabajo en el módulo Fabricación. Cambios del cliente en VTA-F-03; quejas según MP-ISO-03 y acciones correctivas en el módulo RAC (ISO-F-08).',
        seguimiento: 'Entregas a tiempo (meta: 90 % o más), piezas no conformes en la liberación (meta: 3 % o menos) y piezas rechazadas por el cliente (meta: 1 % o menos), trimestral; satisfacción con ISO-F-14 (meta: 80 % o más), anual en la revisión por la Dirección. Se consultan en el módulo Analítica del SGC. Responsables: Producción, automatización y entregas; Calidad e ISO; Dirección General.',
    },
    {
        parte: 'Clientes institucionales',
        expectativa: 'Formalidad, documentación completa, transparencia y cumplimiento contractual.',
        necesidades: 'Formalidad y transparencia; cumplimiento de los requisitos del contrato o la licitación; documentación completa de cada entrega y facturación correcta.',
        requisito: 'Sí',
        atencion: 'Revisión de los requisitos contractuales y documentales en VTA-F-01 antes de aceptar el pedido y plan por pedido (VTA-F-02); propiedad del cliente, preservación y documentación de entrega en PRD-F-02; facturación y cobranza según MP-GAD-01 en el ERP.',
        seguimiento: 'Entregas con documentación completa, con firma de recibido y factura o evidencia (meta: 100 %), en cada pedido y trimestral; satisfacción con ISO-F-14 (meta: 80 % o más), anual en la revisión por la Dirección. Responsables: Dirección General y Administración.',
    },
    {
        parte: 'Proveedores externos',
        expectativa: 'Requisitos de compra claros, pedidos planeados, pagos puntuales y relación de largo plazo.',
        necesidades: 'Requisitos de compra claros y completos, pedidos planeados, pagos puntuales y relación de largo plazo.',
        requisito: 'Sí',
        atencion: 'Se convierte en requisito del SGC la información de compra (ISO 9001, 8.4.3). Selección, evaluación y reevaluación según COM-01 y DOC-GAD-01, con la lista de proveedores aprobados (COM-F-03); requisitos completos en la requisición y orden externa (COM-F-01) y verificación del suministro (COM-F-02), en los módulos Requisiciones, Compras y Proveedores. Pagos según GAD-01.',
        seguimiento: 'Proveedores con compras reevaluados con GAD-F-04 (meta: 100 %), con la frecuencia que fije DOC-GAD-01; suministros rechazados en COM-F-02, en cada recepción. Responsable: Administración.',
    },
    {
        parte: 'Personal y operadores',
        expectativa: 'Condiciones de trabajo seguras; materiales, herramientas, equipo e información a tiempo; capacitación, estabilidad y crecimiento.',
        necesidades: 'Condiciones de trabajo seguras; materiales, herramientas, equipo e información a tiempo para hacer su trabajo; funciones claras; capacitación, estabilidad y crecimiento.',
        requisito: 'Sí',
        atencion: 'Funciones y competencias por puesto (DOC-RHU-01, DOC-RHU-02, RHU-F-03); inducción y capacitación (RHU-01; necesidades en RHU-F-01 y asistencia en ISO-F-21); atención de accidentes e incidentes (IT-RHU-01); mantenimiento preventivo (PRD-F-06) y control de almacén (ALM-F-01); órdenes de trabajo y programa de producción en el módulo Fabricación, y comunicación interna según SGC-MC-01.',
        seguimiento: 'Horas de capacitación por persona del personal operativo (meta: 20 o más al año), con las listas de asistencia ISO-F-21 de cada capacitación; encuesta de ambiente laboral RHU-F-02, con la frecuencia que fije RHU-01; accidentes e incidentes con IT-RHU-01, al ocurrir. Responsables: Administración y Dirección General.',
    },
    {
        parte: 'Dirección y socios',
        expectativa: 'Rentabilidad y crecimiento de las tres líneas de negocio, cumplimiento de la planeación estratégica y certificación ISO 9001.',
        necesidades: 'Rentabilidad y crecimiento de las tres líneas de negocio, cumplimiento de la planeación estratégica 2026 a 2029 y certificación ISO 9001 en 2027.',
        requisito: 'Sí',
        atencion: 'Planeación estratégica (PGR-ISO-02), presupuesto (GAD-F-01), objetivos e indicadores de calidad (ISO-F-20), plan de transición (PGR-ISO-03) y revisión por la Dirección (ISO-P-01).',
        seguimiento: 'Objetivos de ISO-F-20 que cumplen su meta, trimestral; presupuesto ejercido contra lo programado en GAD-F-01 (meta: 100 % o menos) y avance de la planeación en la revisión por la Dirección, anual. Responsables: Dirección General y Calidad e ISO.',
    },
    {
        parte: 'Autoridades laborales y ambientales',
        expectativa: 'Cumplimiento normativo en seguridad e higiene y manejo de residuos de soldadura y maquinado.',
        necesidades: 'Cumplimiento de la normatividad de seguridad e higiene en el trabajo y del manejo de residuos de soldadura y maquinado.',
        requisito: 'Sí',
        atencion: 'Atención de accidentes e incidentes (IT-RHU-01) y constancias de capacitación de la STPS (RHU-01). Administración identifica las obligaciones aplicables de seguridad e higiene y de residuos y atiende avisos e inspecciones según SGC-MC-01.',
        seguimiento: 'Accidentes e incidentes con IT-RHU-01, al ocurrir; cumplimiento de obligaciones e inspecciones en la revisión por la Dirección, anual. Responsable: Administración.',
    },
    {
        parte: 'Organismo certificador',
        expectativa: 'Evidencia documental, coherencia entre estrategia y SGC y mejora continua medible.',
        necesidades: 'Evidencia documental del SGC, coherencia entre la estrategia y el SGC, cumplimiento de los requisitos de ISO 9001 y mejora continua medible.',
        requisito: 'Sí',
        atencion: 'Información documentada controlada en el módulo Documentos (ISO-P-02); auditorías internas (ISO-P-03, ISO-F-17); no conformidades y acciones correctivas (ISO-P-04, módulo RAC); plan de transición (PGR-ISO-03) y revisión por la Dirección (ISO-P-01). La comunicación con el organismo sigue SGC-MC-01.',
        seguimiento: 'Auditorías del programa ISO-F-17 realizadas (meta: 100 % de las programadas a la fecha), RAC abiertas con fechas vencidas (meta: 0) y documentos del SGC vigentes (meta: 100 % antes de la auditoría de certificación), en cada auditoría y en la revisión por la Dirección; resultado de la auditoría de certificación. Responsable: Calidad e ISO.',
    },
];

const COMMUNICATION_ROWS: DigitalRow[] = [
    { proceso: 'Dirección / SGC', informacion: 'Obligaciones de seguridad e higiene y de manejo de residuos; avisos y atención de inspecciones', frecuencia: 'Cuando la norma lo exija y ante inspecciones',
        emisor: 'Administración', receptor: 'Autoridades laborales y ambientales', medio: 'Trámite, aviso oficial o visita', evidencia: 'Acuse, constancia o acta de inspección',
        proposito: 'Cumplir los requisitos legales aplicables', prioridad: 'Alta' },
    { proceso: 'Calidad', informacion: 'Información del SGC, plan y resultados de auditoría y planes de acción', frecuencia: 'Antes y después de cada auditoría externa',
        emisor: 'Calidad e ISO', receptor: 'Organismo certificador', medio: 'Correo, portal del organismo o reunión', evidencia: 'Plan e informe de auditoría externa; plan de acciones',
        proposito: 'Obtener y mantener la certificación ISO 9001', prioridad: 'Alta' },
    { proceso: 'Dirección / SGC', informacion: 'Resultados del SGC, de la planeación estratégica y del presupuesto', frecuencia: 'Anual, en la revisión por la Dirección',
        emisor: 'Dirección General', receptor: 'Socios', medio: 'Reunión', evidencia: 'Acta de la revisión por la Dirección (ISO-P-01)',
        proposito: 'Rendir cuentas y decidir recursos', prioridad: 'Media' },
];

// --- utilidades ---------------------------------------------------------------
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));
function sectionOf(doc: DigitalTemplate, title: string): DigitalSection {
    const found = doc.sections.find(s => s.title === title);
    if (!found) throw new Error(`${doc.code}: no existe la sección «${title}».`);
    return found;
}
/** Reemplaza un párrafo exacto de una sección; exige que exista una sola vez. */
function replaceParagraph(doc: DigitalTemplate, title: string, from: string, to: string) {
    const section = sectionOf(doc, title);
    const index = (section.paragraphs || []).indexOf(from);
    if (index < 0) throw new Error(`${doc.code}: «${from.slice(0, 60)}…» no está en «${title}».`);
    section.paragraphs![index] = to;
}
function addRelated(doc: DigitalTemplate, code: string) {
    if (!(doc.relatedCodes || []).includes(code)) doc.relatedCodes = [...(doc.relatedCodes || []), code];
}

// --- documentos controlados --------------------------------------------------
export const TEMPLATE_EDITS: Record<string, (doc: DigitalTemplate) => void> = {
    'PGR-ISO-02': doc => {
        const section = sectionOf(doc, '4 2 Partes interesadas y expectativas');
        const table = section.table;
        if (!table || table.columns.map(c => c.key).join() !== 'parte,expectativa') throw new Error('PGR-ISO-02: la tabla de partes interesadas cambió.');
        if (!(table.initialRows || []).some(row => row.parte === 'Producción')) throw new Error('PGR-ISO-02: la lista de partes interesadas ya no es la esperada.');
        section.paragraphs = ['Partes interesadas pertinentes para el SGC y su expectativa principal. Los requisitos que se derivan de cada una, cómo se atienden y su seguimiento se evalúan en ISO-F-19, que se revisa al menos una vez al año en la revisión por la Dirección (ISO-P-01). Los indicadores de seguimiento se consultan en el módulo Analítica del SGC del ERP.'];
        table.initialRows = PARTIES.map(p => ({ parte: p.parte, expectativa: p.expectativa }));
        replaceParagraph(doc, '8 Revisión actualización e integración',
            'Relacionar el seguimiento con ISO-P-01, POL-ISO-01, GAD-F-01 para presupuesto, RHU-F-01 para capacitación, ISO-F-14 para satisfacción e ISO-F-08 para acciones correctivas.',
            'Relacionar el seguimiento con ISO-P-01, POL-ISO-01, GAD-F-01 para presupuesto, RHU-F-01 para capacitación, ISO-F-14 para satisfacción, ISO-F-19 para contexto, partes interesadas, riesgos y oportunidades e ISO-F-08 para acciones correctivas.');
        addRelated(doc, 'ISO-F-19');
    },
    'SGC-MC-01': doc => {
        const table = sectionOf(doc, 'Matriz de comunicación').table;
        if (!table || table.key !== 'matriz-comunicacion') throw new Error('SGC-MC-01: falta la matriz.');
        const rows = table.initialRows || [];
        if (rows.some(row => COMMUNICATION_ROWS.some(added => added.receptor === row.receptor))) throw new Error('SGC-MC-01: las filas nuevas ya existen.');
        table.initialRows = [...rows, ...COMMUNICATION_ROWS];
    },
    'MAN-SGC-01': doc => {
        const section = sectionOf(doc, 'Alcance del sistema');
        const paragraphs = section.paragraphs || [];
        const at = paragraphs.findIndex(p => p.startsWith('El alcance se revisa una vez al año'));
        if (at < 0 || paragraphs.some(p => p.includes('ISO-F-19'))) throw new Error('MAN-SGC-01: el alcance cambió.');
        paragraphs.splice(at, 0, 'Para determinar el alcance se consideraron las cuestiones internas y externas y los requisitos de las partes interesadas pertinentes, identificados en PGR-ISO-02 y evaluados en ISO-F-19.');
        section.paragraphs = paragraphs;
        addRelated(doc, 'ISO-F-19');
    },
    'ISO-P-01': doc => {
        replaceParagraph(doc, '4. Planeación estratégica',
            'Revisar contexto, partes interesadas, riesgos y oportunidades, proyectos, objetivos de calidad y alcance del sistema de gestión.',
            'Revisar contexto, partes interesadas, riesgos y oportunidades (ISO-F-19), proyectos, objetivos de calidad y alcance del sistema de gestión.');
        addRelated(doc, 'ISO-F-19');
    },
};

export function editTemplate(code: string, current: DigitalTemplate) {
    const doc = clone(current);
    TEMPLATE_EDITS[code](doc);
    return readDigitalTemplate(doc);
}

// --- capturas ----------------------------------------------------------------
export const FORMER_OWNER = 'Paulina Delgado';
export const NEW_OWNER = 'Jose Eduardo Castañeda Regalado';

/** Cambia a Paulina por Eduardo en las columnas indicadas, sólo en filas sin fecha real (pendientes). */
function reassign(values: DigitalValues, tables: Record<string, string[]>, fields: string[] = []): number {
    let changes = 0;
    const swap = (text: unknown) => (typeof text === 'string' && text.includes(FORMER_OWNER) ? text.split(FORMER_OWNER).join(NEW_OWNER) : null);
    for (const field of fields) {
        const next = swap(values[field]);
        if (next != null) { values[field] = next; changes += 1; }
    }
    for (const [table, columns] of Object.entries(tables)) {
        const rows = values[table];
        if (!Array.isArray(rows)) continue;
        for (const row of rows) {
            if (String(row['fecha-real'] ?? '').trim()) continue;
            for (const column of columns) {
                const next = swap(row[column]);
                if (next != null) { row[column] = next; changes += 1; }
            }
        }
    }
    return changes;
}

/** Cambios por formato. Devuelve null si la captura no necesita cambios. */
export function editCapture(formCode: string, folio: string, values: DigitalValues): { values: DigitalValues; summary: string } | null {
    const next = clone(values);
    if (formCode === 'ISO-F-19') {
        if (folio !== ENTRY_FOLIO) return null;
        const current = next['partes-interesadas'];
        if (!Array.isArray(current) || !current.some(row => row.parte === 'Producción')) throw new Error(`${ENTRY_FOLIO}: la tabla de partes interesadas ya no es la esperada.`);
        next['partes-interesadas'] = PARTIES.map(p => ({ parte: p.parte, necesidades: p.necesidades, 'requisito-sgc': p.requisito, atencion: p.atencion, seguimiento: p.seguimiento }));
        const participants = String(next.participantes || '');
        if (!participants.includes('Coordinación ISO')) throw new Error(`${ENTRY_FOLIO}: el texto de participantes cambió.`);
        next.participantes = participants.replace('Borrador de Coordinación ISO', 'Propuesta de Calidad e ISO');
        const risks = reassign(next, { riesgos: ['responsable'] });
        return { values: next, summary: `partes interesadas llenadas; ${risks} riesgos reasignados` };
    }
    if (formCode === 'ISO-F-08') {
        const changes = reassign(next, { correcciones: ['responsable'], 'acciones-correctivas': ['responsable'] }, ['asignado']);
        return changes ? { values: next, summary: `${changes} ${changes === 1 ? 'campo reasignado' : 'campos reasignados'}` } : null;
    }
    if (formCode === 'ISO-F-18') {
        const changes = reassign(next, { registro: ['responsable'] });
        return changes ? { values: next, summary: `${changes} ${changes === 1 ? 'fila reasignada' : 'filas reasignadas'}` } : null;
    }
    return null;
}

const CAPTURE_FORMS = ['ISO-F-19', 'ISO-F-08', 'ISO-F-18'];

type DocRow = { id: string; folio: string; title: string; version: string; revision: number; status: string; template_schema: DigitalTemplate };
type EntryRow = { id: string; folio: string; revision: number; status: string; values: DigitalValues; document_id: string; template_version?: string; template_revision?: number };

/** Capturas a cambiar, ya validadas contra su formato. */
function planCaptures(docs: DocRow[], entries: EntryRow[]) {
    const forms = new Map(docs.filter(doc => CAPTURE_FORMS.includes(doc.folio)).map(doc => [doc.id, doc]));
    const planned: { entry: EntryRow; form: DocRow; values: DigitalValues; summary: string }[] = [];
    for (const entry of [...entries].sort((a, b) => a.folio.localeCompare(b.folio))) {
        const form = forms.get(entry.document_id);
        if (!form) continue;
        const edit = editCapture(form.folio, entry.folio, entry.values);
        if (!edit) continue;
        if (entry.status !== 'draft') throw new Error(`${entry.folio} está finalizada; no se cambia.`);
        planned.push({ entry, form, values: validateDigitalValues(form.template_schema, edit.values, false), summary: edit.summary });
    }
    if (!planned.some(item => item.entry.folio === ENTRY_FOLIO)) throw new Error(`No se encontró ${ENTRY_FOLIO}.`);
    const left = planned.flatMap(item => JSON.stringify(item.values).includes(FORMER_OWNER) ? [item.entry.folio] : []);
    if (left.length) throw new Error(`Quedan menciones pendientes de ${FORMER_OWNER} en ${left.join(', ')}.`);
    return planned;
}

function args() {
    const list = process.argv.slice(2);
    const get = (name: string) => { const i = list.indexOf(name); return i >= 0 ? list[i + 1] : undefined; };
    return { check: list.includes('--check'), apply: list.includes('--apply'), documents: get('--documents'), entries: get('--entries'), out: get('--out'), host: get('--confirm-host') };
}

function blankPdf(doc: DocRow, template: DigitalTemplate) {
    return generateDigitalPdf({ template: { ...template, code: doc.folio }, values: initialDigitalValues(template), folio: doc.folio, templateVersion: doc.version,
        templateRevision: doc.revision + 1, revision: 0, status: 'blank', documentStatus: doc.status, authorName: 'Sin captura', savedAt: new Date().toISOString() });
}

function entryPdf(doc: DocRow, entry: EntryRow, values: DigitalValues, author: string, savedAt: string) {
    return generateDigitalPdf({ template: { ...doc.template_schema, code: doc.folio, title: doc.title }, values, folio: entry.folio, templateVersion: doc.version,
        templateRevision: doc.revision, revision: entry.revision + 1, status: 'draft', authorName: author, savedAt });
}

async function main() {
    const options = args();
    if (options.check) {
        if (!options.documents || !options.entries || !options.out) throw new Error('Indica --documents, --entries y --out.');
        const docs = JSON.parse(readFileSync(resolve(options.documents), 'utf8')) as DocRow[];
        const byFolio = new Map(docs.map(d => [d.folio, d]));
        const out = resolve(options.out);
        mkdirSync(out, { recursive: true });
        for (const code of Object.keys(TEMPLATE_EDITS)) {
            const doc = byFolio.get(code)!;
            const template = editTemplate(code, doc.template_schema);
            writeFileSync(join(out, `${code}.pdf`), blankPdf(doc, template).bytes);
            writeFileSync(join(out, `${code}.json`), JSON.stringify(template, null, 1));
            console.log(`~ ${code} v${doc.version} rev. ${doc.revision + 1} · ${doc.status}`);
        }
        const entries = JSON.parse(readFileSync(resolve(options.entries), 'utf8')) as EntryRow[];
        for (const { entry, form, values, summary } of planCaptures(docs, entries)) {
            writeFileSync(join(out, `${entry.folio.replace(/\//g, '-')}.pdf`), entryPdf(form, entry, values, NEW_OWNER, new Date().toISOString()).bytes);
            writeFileSync(join(out, `${entry.folio.replace(/\//g, '-')}.json`), JSON.stringify(values, null, 1));
            console.log(`~ ${entry.folio} rev. ${entry.revision + 1} · borrador · ${summary}`);
        }
        return;
    }
    if (!options.apply) throw new Error('Usa --check o --apply.');
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) throw new Error('Faltan NEXT_PUBLIC_SUPABASE_URL y la llave de servicio.');
    if (!options.host || new URL(url).host !== options.host) throw new Error(`Confirma el destino con --confirm-host ${new URL(url).host}`);
    const { data: actor, error: actorError } = await createClient(url, key).from('employees').select('id,full_name').eq('username', ACTOR_USERNAME).single();
    if (actorError || !actor) throw new Error(`No se encontró al usuario ${ACTOR_USERNAME}`);
    const db: SupabaseClient = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false },
        global: { headers: { 'x-smaa-actor': actor.id, 'x-smaa-reason': Buffer.from('Partes interesadas (ISO-F-19 y documentos relacionados) y reasignación de las actividades de Paulina Delgado').toString('base64') } } });
    // Primero se valida todo; si algo no cuadra, no se escribe nada.
    const { data: docs, error } = await db.from('documents').select('id,folio,title,version,revision,status,template_schema').in('folio', [...Object.keys(TEMPLATE_EDITS), ...CAPTURE_FORMS]);
    if (error || !docs) throw new Error(error?.message || 'Sin documentos');
    const byFolio = new Map((docs as DocRow[]).map(d => [d.folio, d]));
    const plannedTemplates = Object.keys(TEMPLATE_EDITS).map(code => {
        const doc = byFolio.get(code);
        if (!doc) throw new Error(`${code} no existe.`);
        return { doc, template: editTemplate(code, doc.template_schema) };
    });
    const formIds = CAPTURE_FORMS.map(code => byFolio.get(code)?.id).filter(Boolean) as string[];
    const { data: entries, error: entriesError } = await db.from('document_entries')
        .select('id,folio,revision,status,values,document_id,template_version,template_revision').in('document_id', formIds);
    if (entriesError || !entries) throw new Error(entriesError?.message || 'Sin capturas');
    const plannedCaptures = planCaptures(docs as DocRow[], entries as EntryRow[]);

    for (const { doc, template } of plannedTemplates) {
        const { error: rpcError } = await db.rpc('update_digital_document_content', {
            p_document_id: doc.id, p_expected_revision: doc.revision, p_template_schema: template,
            p_content: digitalTemplateContent(template), p_actor_name: actor.full_name, p_change_summary: CHANGE_SUMMARY,
        });
        if (rpcError) throw new Error(`${doc.folio}: ${rpcError.message}`);
        // La RPC sube a 1.1 y deja borrador; nada se ha firmado, así que cada uno conserva su versión y su estado.
        const { error: updateError } = await db.from('documents').update({ version: doc.version, status: doc.status }).eq('id', doc.id).eq('revision', doc.revision + 1);
        if (updateError) throw new Error(`${doc.folio}: ${updateError.message}`);
        console.log(`~ ${doc.folio} v${doc.version} rev. ${doc.revision + 1} · ${doc.status}`);
    }

    for (const { entry, form, values, summary } of plannedCaptures) {
        const revision = entry.revision + 1;
        const savedAt = new Date().toISOString();
        const upgrade = entry.template_version !== form.version || entry.template_revision !== form.revision;
        const pdf = entryPdf(form, entry, values, actor.full_name, savedAt);
        const pdfPath = `entries/${entry.id}/r${revision}-${randomUUID()}.pdf`;
        const { error: uploadError } = await db.storage.from(BUCKET).upload(pdfPath, pdf.bytes, { contentType: 'application/pdf', upsert: false, cacheControl: '0' });
        if (uploadError) throw new Error(`PDF de ${entry.folio}: ${uploadError.message}`);
        const { error: saveError } = await db.rpc('save_digital_entry', {
            p_entry_id: entry.id, p_document_id: form.id, p_expected_revision: entry.revision, p_folio: entry.folio,
            p_template_version: form.version, p_template_revision: form.revision, p_template_snapshot: form.template_schema,
            p_values: values, p_status: 'draft', p_actor_id: actor.id, p_actor_name: actor.full_name, p_can_edit: true,
            p_pdf_path: pdfPath, p_sha256: pdf.sha256, p_pdf_size: pdf.bytes.length, p_saved_at: savedAt,
            ...(upgrade ? { p_upgrade_template: true } : {}),
        });
        if (saveError) { await db.storage.from(BUCKET).remove([pdfPath]); throw new Error(`${entry.folio}: ${saveError.message}`); }
        console.log(`~ ${entry.folio} rev. ${revision} · borrador · ${summary}${upgrade ? ` (formato v${form.version} rev. ${form.revision})` : ''}`);
    }
}

main().catch(error => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; });
