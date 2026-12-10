/** Instrucciones de trabajo del ERP (IT-…): cómo se hace cada actividad en el sistema, paso a paso, con los nombres
 *  de botones y campos tal como aparecen en pantalla, y quién puede hacerla según los permisos del ERP.
 *  El contenido está en instrucciones-contenido.ts y se revisó contra el código de la app (dic-2026).
 *
 *  Un documento nuevo se da de alta en la versión 1.0 «para firma». Si ya existe y su contenido cambió, se emite una
 *  versión nueva y la anterior queda obsoleta en el historial (nunca se regresa el número de versión).
 *
 *   Revisión sin tocar la base (PDF de cada instrucción):
 *     npx tsx scripts/documents-v1/instrucciones.ts --check --out <carpeta>
 *   Carga real:
 *     npx tsx scripts/documents-v1/instrucciones.ts --apply --confirm-host <host de Supabase>
 *   (ambas con NEXT_PUBLIC_SUPABASE_URL y la llave de servicio en el entorno) */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { digitalTemplateContent } from '../../src/lib/documents/catalog';
import { generateDigitalPdf } from '../../src/lib/documents/pdf';
import { initialDigitalValues, type DigitalSection, type DigitalTemplate } from '../../src/lib/documents/schema';
import { readDigitalTemplate } from '../../src/lib/documents/validation';
import { ACTOR_USERNAME, ISSUANCE, issueNewVersion, sameTemplate, VERSION } from './common';
import { INSTRUCTIONS, type Instruction } from './instrucciones-contenido';

const readOnly = (key: string, label: string) => ({ key, type: 'text' as const, label, readOnly: true });

/** Plantilla de consulta (sin captura) con la estructura común de todas las instrucciones. */
export function instructionTemplate(it: Instruction): DigitalTemplate {
    let n = 0;
    const title = (text: string) => `${++n}. ${text}`;
    const sections: DigitalSection[] = [
        // El propósito se imprime como descripción al inicio del documento; aquí va el alcance.
        { title: title('Alcance'), paragraphs: [it.scope] },
        { title: title('Quién lo hace'), paragraphs: it.rolesNote ? [it.rolesNote] : undefined, table: {
            key: 'responsables', label: 'Actividades, responsables y permiso en el ERP', fixedRows: true,
            columns: [readOnly('actividad', 'Actividad'), readOnly('responsable', 'Quién la hace'), readOnly('permiso', 'Permiso en el ERP')],
            initialRows: it.roles.map(([actividad, responsable, permiso]) => ({ actividad, responsable, permiso })),
        } },
    ];
    if (it.before?.length) sections.push({ title: title('Antes de empezar'), paragraphs: it.before.map(text => `• ${text}`) });
    for (const step of it.steps) {
        const number = n + 1;
        sections.push({ title: title(step.title), paragraphs: [
            ...(step.intro ? [step.intro] : []),
            ...step.items.map((text, i) => `${number}.${i + 1} ${text}`),
        ] });
        if (step.table) sections.push({ title: step.table.title, table: {
            key: `tabla-${number}`, label: step.table.title, fixedRows: true,
            columns: step.table.columns.map((label, i) => readOnly(`c${i + 1}`, label)),
            initialRows: step.table.rows.map(row => Object.fromEntries(row.map((value, i) => [`c${i + 1}`, value]))),
        } });
    }
    if (it.problems?.length) sections.push({ title: title('Problemas frecuentes'), table: {
        key: 'problemas', label: 'Situación y qué hacer', fixedRows: true,
        columns: [readOnly('situacion', 'Situación o mensaje'), readOnly('accion', 'Qué hacer')],
        initialRows: it.problems.map(([situacion, accion]) => ({ situacion, accion })),
    } });
    sections.push({ title: title('Registros y evidencia'), paragraphs: it.records });
    sections.push({ title: title('Documentos relacionados'), paragraphs: [it.related.join(', ') + '.'] });
    return readDigitalTemplate({
        key: it.code.toLowerCase(), code: it.code, title: it.title, kind: 'document', area: it.area, priority: it.priority,
        sourceFiles: [], sourceIsExample: false, description: it.purpose, captureEnabled: false,
        relatedCodes: it.related.filter(code => /^[A-Z]{2,}-/.test(code)), normativeBaseline: 'ISO 9001:2026', issuance: ISSUANCE, sections,
    });
}

function args() {
    const list = process.argv.slice(2);
    const get = (name: string) => { const i = list.indexOf(name); return i >= 0 ? list[i + 1] : undefined; };
    return { check: list.includes('--check'), apply: list.includes('--apply'), out: get('--out'), host: get('--confirm-host'), only: get('--only'), motivo: get('--motivo'), version: get('--version'), revision: get('--revision') };
}

async function main() {
    const options = args();
    if (!options.check && !options.apply) throw new Error('Usa --check o --apply.');
    const list = INSTRUCTIONS.filter(it => !options.only || options.only.split(',').includes(it.code));
    const templates = list.map(instructionTemplate);
    if (options.check) {
        if (!options.out) throw new Error('Indica --out.');
        const out = resolve(options.out);
        mkdirSync(out, { recursive: true });
        for (const template of templates) {
            const pdf = generateDigitalPdf({ template, values: initialDigitalValues(template), folio: template.code, templateVersion: options.version || VERSION,
                templateRevision: Number(options.revision || 1), revision: 0, status: 'draft', authorName: ISSUANCE.preparedBy.name, savedAt: new Date().toISOString() });
            writeFileSync(join(out, `${template.code}.pdf`), pdf.bytes);
            console.log(`~ ${template.code} · ${template.title} · ${pdf.pageCount} páginas`);
        }
        return;
    }
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) throw new Error('Faltan NEXT_PUBLIC_SUPABASE_URL y la llave de servicio.');
    if (!options.host || new URL(url).host !== options.host) throw new Error(`Confirma el destino con --confirm-host ${new URL(url).host}`);
    const { data: actor, error: actorError } = await createClient(url, key).from('employees').select('id,full_name').eq('username', ACTOR_USERNAME).single();
    if (actorError || !actor) throw new Error(`No se encontró al usuario ${ACTOR_USERNAME}`);
    const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false },
        global: { headers: { 'x-smaa-actor': actor.id, 'x-smaa-reason': Buffer.from('Instrucciones de trabajo del ERP').toString('base64') } } });
    const { data: type, error: typeError } = await db.from('document_types').select('id').eq('code', 'INS').single();
    if (typeError || !type) throw new Error('Falta el tipo de documento INS.');
    for (const template of templates) {
        const { data: existing, error } = await db.from('documents').select('id,folio,revision,status,template_schema').eq('folio', template.code).maybeSingle();
        if (error) throw new Error(`${template.code}: ${error.message}`);
        if (!existing) {
            const { error: insertError } = await db.from('documents').insert({
                folio: template.code, type_id: type.id, title: template.title, objective: template.description,
                content: digitalTemplateContent(template), version: VERSION, revision: 1, status: 'in_review', created_by: actor.full_name,
                source_key: template.key, digital_kind: template.kind, area: template.area, priority_order: template.priority,
                source_files: [], source_is_example: false, needs_adaptation: false, template_schema: template,
            });
            if (insertError) throw new Error(`${template.code}: ${insertError.message}`);
            console.log(`+ ${template.code} v${VERSION} · para firma · ${template.title}`);
            continue;
        }
        if (sameTemplate(readDigitalTemplate(existing.template_schema as DigitalTemplate), template)) { console.log(`= ${template.code} sin cambios`); continue; }
        const issued = await issueNewVersion(db, existing, template, { actorName: actor.full_name,
            summary: options.motivo || 'Se actualiza la instrucción con el funcionamiento vigente del ERP.', extra: { title: template.title, objective: template.description } });
        console.log(`~ ${template.code} v${issued.version} rev. ${issued.revision}`);
    }
}

if (process.argv[1]?.endsWith('instrucciones.ts')) main().catch(error => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; });
