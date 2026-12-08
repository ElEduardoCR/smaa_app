/** Carga la auditoría interna simulada AI-2026-01 en el módulo Documentos.
 *
 *   Revisión sin tocar la base (valida y genera los PDF en una carpeta):
 *     npx tsx scripts/internal-audit/run.ts --check --snapshot <templates.json> --out <carpeta>
 *
 *   Carga real (crea los documentos que faltan y las capturas en borrador):
 *     NEXT_PUBLIC_SUPABASE_URL=… SUPABASE_SECRET_KEY=… \
 *     npx tsx scripts/internal-audit/run.ts --apply --confirm-host <host de Supabase> [--update]
 *
 * Las capturas se guardan con la misma ruta que la app: folio de la RPC
 * digital_next_entry_folio, PDF archivado en Storage y save_digital_entry.
 * El historial de capturas es inmutable: una vez cargadas, no se pueden borrar. */
import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { digitalTemplateContent } from '../../src/lib/documents/catalog';
import { prepareIso2026 } from '../../src/lib/documents/iso2026';
import { generateDigitalPdf } from '../../src/lib/documents/pdf';
import { initialDigitalValues, type DigitalTemplate, type DigitalValues } from '../../src/lib/documents/schema';
import { readDigitalTemplate, validateDigitalValues } from '../../src/lib/documents/validation';
import { internalAuditTemplates } from './templates';
import { questionBank } from './questionBank';
import { simulationCaptures, AUDIT_ACTOR_USERNAME, CATALOG_ACTOR } from './simulation';

const BUCKET = 'digital-document-pdfs';
const typeCode = (template: DigitalTemplate) => template.kind === 'form' ? 'FOR' : template.kind === 'register' ? 'REG'
    : template.code.startsWith('MAN-') ? 'MAN' : template.code.startsWith('DOC-') ? 'INS' : 'PRO';

export function newTemplates(): DigitalTemplate[] {
    return [...internalAuditTemplates, questionBank].map(source => {
        const template = prepareIso2026(source);
        readDigitalTemplate(template);
        validateDigitalValues(template, initialDigitalValues(template), false);
        return template;
    });
}

type DocumentRow = { id: string; folio: string; title: string; version: string; revision: number; status: string; template_schema: DigitalTemplate };

function args() {
    const list = process.argv.slice(2);
    const get = (name: string) => { const i = list.indexOf(name); return i >= 0 ? list[i + 1] : undefined; };
    return { check: list.includes('--check'), apply: list.includes('--apply'), update: list.includes('--update'),
        snapshot: get('--snapshot'), out: get('--out'), host: get('--confirm-host'), only: get('--only') };
}

const matches = (values: DigitalValues, match: Record<string, string>) =>
    Object.entries(match).every(([key, value]) => String(values[key] ?? '') === value);

/** Validación y PDF sin base de datos, con las plantillas de una instantánea. */
function check(snapshotPath: string, out?: string) {
    const raw = JSON.parse(readFileSync(resolve(snapshotPath), 'utf8')) as Record<string, DigitalTemplate> | DigitalTemplate[];
    const existing = (Array.isArray(raw) ? raw : Object.values(raw)).filter(t => t && t.code);
    const fresh = newTemplates();
    const byCode = new Map<string, DigitalTemplate>([...existing, ...fresh].map(t => [t.code, t]));
    for (const t of fresh) if (existing.some(e => e.code === t.code || e.key === t.key)) throw new Error(`Código o clave ya existente: ${t.code}`);
    const codes = new Set(byCode.keys());
    for (const t of fresh) for (const code of t.relatedCodes || []) if (!codes.has(code)) console.warn(`Aviso: ${t.code} refiere a ${code}, que no existe.`);
    if (out) mkdirSync(resolve(out), { recursive: true });
    const counters = new Map<string, number>();
    for (const t of fresh) {
        if (out) writeFileSync(join(resolve(out), `00-plantilla-${t.code}.pdf`), generateDigitalPdf({ template: t, values: initialDigitalValues(t), folio: t.code,
            templateVersion: '1.0', templateRevision: 1, revision: 0, status: 'draft', authorName: CATALOG_ACTOR, savedAt: new Date().toISOString() }).bytes);
    }
    for (const capture of simulationCaptures) {
        const template = byCode.get(capture.code);
        if (!template) throw new Error(`No existe la plantilla ${capture.code}`);
        const values = validateDigitalValues(template, capture.values, false);
        const n = (counters.get(capture.code) || 0) + 1; counters.set(capture.code, n);
        const folio = `${capture.code}/2026/${String(n).padStart(4, '0')}`;
        const pdf = generateDigitalPdf({ template, values, folio, templateVersion: '1.0', templateRevision: 1, revision: 1, status: 'draft',
            authorName: 'Jose Eduardo Castañeda Regalado', savedAt: new Date().toISOString() });
        if (out) writeFileSync(join(resolve(out), `${folio.replaceAll('/', '_')}-${capture.label.replace(/[^\p{L}\p{N}]+/gu, '_').slice(0, 60)}.pdf`), pdf.bytes);
        console.log(`OK ${folio} · ${capture.label} · ${pdf.pageCount} pág.`);
    }
    console.log(JSON.stringify({ nuevosDocumentos: fresh.map(t => t.code), capturas: simulationCaptures.length }));
}

async function ensureCatalog(db: SupabaseClient) {
    const fresh = newTemplates();
    const { data: docs, error } = await db.from('documents').select('folio,source_key');
    if (error) throw new Error(error.message);
    const { data: types, error: typeError } = await db.from('document_types').select('id,code');
    if (typeError) throw new Error(typeError.message);
    for (const template of fresh) {
        if (docs!.some(d => d.folio === template.code)) { console.log(`= ${template.code} ya existe`); continue; }
        if (docs!.some(d => d.source_key === template.key)) throw new Error(`La clave ${template.key} ya pertenece a otro documento.`);
        const type = types!.find(t => t.code === typeCode(template));
        if (!type) throw new Error(`Falta el tipo de documento ${typeCode(template)}`);
        const { error: insertError } = await db.from('documents').insert({
            folio: template.code, type_id: type.id, title: template.title, objective: template.description,
            content: digitalTemplateContent(template), version: '1.0', revision: 1, status: 'draft', created_by: CATALOG_ACTOR,
            source_key: template.key, digital_kind: template.kind, area: template.area, priority_order: template.priority,
            source_files: template.sourceFiles, source_is_example: template.sourceIsExample, needs_adaptation: !!template.needsAdaptation,
            template_schema: template,
        });
        if (insertError) throw new Error(`${template.code}: ${insertError.message}`);
        console.log(`+ ${template.code} ${template.title}`);
    }
}

async function loadCaptures(db: SupabaseClient, update: boolean, only?: string) {
    const { data: actor, error: actorError } = await db.from('employees').select('id,full_name').eq('username', AUDIT_ACTOR_USERNAME).single();
    if (actorError || !actor) throw new Error(`No se encontró al usuario ${AUDIT_ACTOR_USERNAME}`);
    const cache = new Map<string, DocumentRow>();
    for (const capture of simulationCaptures) {
        if (only && capture.code !== only) continue;
        let document = cache.get(capture.code);
        if (!document) {
            const { data, error } = await db.from('documents').select('id,folio,title,version,revision,status,template_schema').eq('folio', capture.code).single();
            if (error || !data) throw new Error(`No existe el documento ${capture.code}`);
            document = data as DocumentRow; cache.set(capture.code, document);
        }
        const template = document.template_schema;
        const values = validateDigitalValues(template, capture.values, false);
        const { data: entries, error: entriesError } = await db.from('document_entries').select('id,folio,revision,status,values').eq('document_id', document.id);
        if (entriesError) throw new Error(entriesError.message);
        const existing = entries!.find(entry => matches(entry.values as DigitalValues, capture.match));
        if (existing && (!update || existing.status !== 'draft')) { console.log(`= ${existing.folio} ${capture.label} (sin cambios)`); continue; }
        const entryId = existing?.id ?? randomUUID();
        let folio = existing?.folio as string | undefined;
        if (!folio) {
            const { data, error } = await db.rpc('digital_next_entry_folio', { p_document_id: document.id });
            if (error || typeof data !== 'string') throw new Error(`Folio de ${capture.code}: ${error?.message}`);
            folio = data;
        }
        const revision = existing ? existing.revision + 1 : 1;
        const savedAt = new Date().toISOString();
        const pdf = generateDigitalPdf({ template: { ...template, code: document.folio, title: document.title }, values, folio, templateVersion: document.version,
            templateRevision: document.revision, revision, status: 'draft', authorName: actor.full_name, savedAt });
        const pdfPath = `entries/${entryId}/r${revision}-${randomUUID()}.pdf`;
        const { error: uploadError } = await db.storage.from(BUCKET).upload(pdfPath, pdf.bytes, { contentType: 'application/pdf', upsert: false, cacheControl: '0' });
        if (uploadError) throw new Error(`PDF de ${folio}: ${uploadError.message}`);
        const { error } = await db.rpc('save_digital_entry', {
            p_entry_id: entryId, p_document_id: document.id, p_expected_revision: existing?.revision ?? 0, p_folio: folio,
            p_template_version: document.version, p_template_revision: document.revision, p_template_snapshot: document.template_schema,
            p_values: values, p_status: 'draft', p_actor_id: actor.id, p_actor_name: actor.full_name, p_can_edit: true,
            p_pdf_path: pdfPath, p_sha256: pdf.sha256, p_pdf_size: pdf.bytes.length, p_saved_at: savedAt,
        });
        if (error) { await db.storage.from(BUCKET).remove([pdfPath]); throw new Error(`${folio}: ${error.message}`); }
        console.log(`${existing ? '~' : '+'} ${folio} ${capture.label}`);
    }
}

async function main() {
    const options = args();
    if (options.check) {
        if (!options.snapshot) throw new Error('Indica --snapshot con las plantillas actuales.');
        return check(options.snapshot, options.out);
    }
    if (!options.apply) throw new Error('Usa --check o --apply.');
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) throw new Error('Faltan NEXT_PUBLIC_SUPABASE_URL y la llave de servicio.');
    if (!options.host || new URL(url).host !== options.host) throw new Error(`Confirma el destino con --confirm-host ${new URL(url).host}`);
    const { data: actor } = await createClient(url, key).from('employees').select('id').eq('username', AUDIT_ACTOR_USERNAME).single();
    const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false },
        global: { headers: actor ? { 'x-smaa-actor': actor.id, 'x-smaa-reason': Buffer.from('Auditoría interna AI-2026-01 (simulacro)').toString('base64') } : {} } });
    await ensureCatalog(db);
    await loadCaptures(db, options.update, options.only);
}

main().catch(error => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; });
