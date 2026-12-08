/** Emite la versión 1.0 de los documentos del SGC en el módulo Documentos.
 *
 *   Revisión sin tocar la base (valida, lista pendientes y genera los PDF en blanco):
 *     npx tsx scripts/documents-v1/run.ts --check --snapshot <templates.json> [--entries <values.json>] [--out <carpeta>]
 *
 *   Carga real:
 *     NEXT_PUBLIC_SUPABASE_URL=… SUPABASE_SECRET_KEY=… \
 *     npx tsx scripts/documents-v1/run.ts --apply --confirm-host <host de Supabase>
 *
 * La carga usa las mismas RPC que la app: update_digital_document_content guarda
 * la versión anterior en document_versions antes de cambiar la plantilla, y
 * save_digital_entry guarda una nueva revisión de cada captura con su PDF.
 * Los documentos sin pendientes quedan «En revisión» (listos para firma); los que
 * tienen algo por decidir de la Dirección quedan en borrador. Se puede volver a
 * correr: lo ya emitido se salta. */
import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { digitalTemplateContent } from '../../src/lib/documents/catalog';
import { generateDigitalPdf } from '../../src/lib/documents/pdf';
import { initialDigitalValues, sameCaptureShape, type DigitalTemplate, type DigitalValues } from '../../src/lib/documents/schema';
import { readDigitalTemplate, validateDigitalValues } from '../../src/lib/documents/validation';
import { ACTOR_USERNAME, VERSION } from './common';
import { DELETED_CODES, transformTemplates, type Pending } from './content';
import { CAPTURE_EDITS, editCapture } from './captures';

const BUCKET = 'digital-document-pdfs';
const CHANGE_SUMMARY = 'Emisión de la versión 1.0: alcance a plano del cliente con el 8.3 excluido, control de emisión (elaboró, revisó y aprobó) y retiro de los textos de preparación.';
/** JSON con las claves ordenadas: jsonb no conserva el orden de las claves. */
const canonical = (value: unknown): string => JSON.stringify(value, (_key, inner) => inner && typeof inner === 'object' && !Array.isArray(inner)
    ? Object.fromEntries(Object.entries(inner).sort(([a], [b]) => a.localeCompare(b))) : inner);
const statusFor = (code: string, pending: Pending) => pending[code]?.length ? 'draft' : 'in_review';

function args() {
    const list = process.argv.slice(2);
    const get = (name: string) => { const i = list.indexOf(name); return i >= 0 ? list[i + 1] : undefined; };
    return { check: list.includes('--check'), apply: list.includes('--apply'), snapshot: get('--snapshot'),
        entries: get('--entries'), out: get('--out'), host: get('--confirm-host') };
}

function validate(templates: DigitalTemplate[]) {
    for (const template of templates) {
        readDigitalTemplate(template);
        validateDigitalValues(template, initialDigitalValues(template), false);
    }
}

function blankPdf(template: DigitalTemplate, documentStatus: string) {
    return generateDigitalPdf({ template, values: initialDigitalValues(template),
        folio: template.captureEnabled === false ? template.code : `${template.code} · EN BLANCO`, templateVersion: VERSION, templateRevision: 0,
        revision: 0, status: 'blank', documentStatus, authorName: 'Sin captura', savedAt: new Date().toISOString() });
}

function check(snapshotPath: string, entriesPath?: string, out?: string) {
    const current = JSON.parse(readFileSync(resolve(snapshotPath), 'utf8')) as Record<string, DigitalTemplate>;
    const { templates, created, pending } = transformTemplates(current);
    const all = [...Object.values(templates), ...created];
    validate(all);
    const codes = new Set(all.map(t => t.code));
    for (const t of all) for (const code of t.relatedCodes || []) if (!codes.has(code)) console.warn(`Aviso: ${t.code} refiere a ${code}, que no existe.`);
    const reshaped = Object.values(templates).filter(t => t.captureEnabled !== false && current[t.code].captureEnabled !== false && !sameCaptureShape(current[t.code], t)).map(t => t.code);
    if (out) {
        mkdirSync(resolve(out), { recursive: true });
        for (const t of all) writeFileSync(join(resolve(out), `${t.code}.pdf`), blankPdf(t, statusFor(t.code, pending)).bytes);
    }
    if (entriesPath) {
        const entries = JSON.parse(readFileSync(resolve(entriesPath), 'utf8')) as Record<string, DigitalValues>;
        for (const folio of Object.keys(CAPTURE_EDITS)) {
            if (!entries[folio]) { console.log(`- ${folio}: no existe en la instantánea`); continue; }
            const code = folio.split('/')[0];
            validateDigitalValues(templates[code], editCapture(folio, entries[folio]), false);
            console.log(`OK ${folio}`);
        }
    }
    const ready = all.filter(t => statusFor(t.code, pending) === 'in_review').map(t => t.code);
    console.log(JSON.stringify({ retirados: DELETED_CODES, nuevos: created.map(t => t.code), paraFirma: ready.length, borrador: Object.keys(pending),
        cambiaEstructuraDeCaptura: reshaped, consulta: all.filter(t => t.captureEnabled === false).length, pendientes: pending }, null, 1));
}

type DocumentRow = { id: string; folio: string; title: string; version: string; revision: number; status: string; type_id: string; template_schema: DigitalTemplate | null };

async function deleteWithdrawn(db: SupabaseClient, docs: DocumentRow[]) {
    for (const code of DELETED_CODES) {
        const doc = docs.find(d => d.folio === code);
        if (!doc) { console.log(`= ${code} ya no existe`); continue; }
        const { count, error } = await db.from('document_entries').select('id', { count: 'exact', head: true }).eq('document_id', doc.id);
        if (error) throw new Error(error.message);
        if (count) throw new Error(`${code} tiene ${count} capturas; no se borra.`);
        const { error: deleteError } = await db.from('documents').delete().eq('id', doc.id);
        if (deleteError) throw new Error(`${code}: ${deleteError.message}`);
        console.log(`- ${code} retirado`);
    }
}

async function issueTemplates(db: SupabaseClient, docs: DocumentRow[], actorName: string) {
    const current = Object.fromEntries(docs.filter(d => d.template_schema && !DELETED_CODES.includes(d.folio)).map(d => [d.folio, d.template_schema!]));
    const { templates, created, pending } = transformTemplates(current);
    validate([...Object.values(templates), ...created]);
    for (const template of created) {
        const { data: type, error: typeError } = await db.from('document_types').select('id').eq('code', 'INS').single();
        if (typeError || !type) throw new Error('Falta el tipo de documento INS');
        const { error } = await db.from('documents').insert({
            folio: template.code, type_id: type.id, title: template.title, objective: template.description,
            content: digitalTemplateContent(template), version: VERSION, revision: 1, status: statusFor(template.code, pending), created_by: actorName,
            source_key: template.key, digital_kind: template.kind, area: template.area, priority_order: template.priority,
            source_files: template.sourceFiles, source_is_example: template.sourceIsExample, needs_adaptation: false, template_schema: template,
        });
        if (error) throw new Error(`${template.code}: ${error.message}`);
        console.log(`+ ${template.code} ${template.title}`);
    }
    for (const doc of docs) {
        const template = templates[doc.folio];
        if (!template) continue;
        if (template.captureEnabled === false && doc.template_schema?.captureEnabled !== false) {
            const { count } = await db.from('document_entries').select('id', { count: 'exact', head: true }).eq('document_id', doc.id);
            if (count) throw new Error(`${doc.folio} tiene capturas; no puede pasar a documento de consulta.`);
        }
        const { error } = await db.rpc('update_digital_document_content', {
            p_document_id: doc.id, p_expected_revision: doc.revision, p_template_schema: template,
            p_content: digitalTemplateContent(template), p_actor_name: actorName, p_change_summary: CHANGE_SUMMARY,
        });
        if (error) throw new Error(`${doc.folio}: ${error.message}`);
        const status = statusFor(doc.folio, pending);
        const { error: updateError } = await db.from('documents').update({ version: VERSION, status, needs_adaptation: false, objective: template.description })
            .eq('id', doc.id).eq('revision', doc.revision + 1);
        if (updateError) throw new Error(`${doc.folio}: ${updateError.message}`);
        console.log(`~ ${doc.folio} v${VERSION} rev. ${doc.revision + 1} · ${status === 'draft' ? 'borrador (pendientes)' : 'para firma'}`);
    }
    return pending;
}

async function updateCaptures(db: SupabaseClient, actor: { id: string; full_name: string }) {
    for (const folio of Object.keys(CAPTURE_EDITS)) {
        const { data: entry, error } = await db.from('document_entries').select('id,folio,revision,status,values,document_id,template_version,template_revision').eq('folio', folio).maybeSingle();
        if (error) throw new Error(error.message);
        if (!entry) { console.log(`= ${folio} no existe`); continue; }
        if (entry.status !== 'draft') { console.log(`= ${folio} finalizada; no se modifica`); continue; }
        const { data: document, error: docError } = await db.from('documents').select('id,folio,title,version,revision,template_schema').eq('id', entry.document_id).single();
        if (docError || !document) throw new Error(`${folio}: documento no encontrado`);
        const template = document.template_schema as DigitalTemplate;
        const values = validateDigitalValues(template, editCapture(folio, entry.values as DigitalValues), false);
        const upgrade = entry.template_version !== document.version || entry.template_revision !== document.revision;
        if (!upgrade && canonical(values) === canonical(entry.values)) { console.log(`= ${folio} sin cambios`); continue; }
        const revision = entry.revision + 1;
        const savedAt = new Date().toISOString();
        const pdf = generateDigitalPdf({ template: { ...template, code: document.folio, title: document.title }, values, folio, templateVersion: document.version,
            templateRevision: document.revision, revision, status: 'draft', authorName: actor.full_name, savedAt });
        const pdfPath = `entries/${entry.id}/r${revision}-${randomUUID()}.pdf`;
        const { error: uploadError } = await db.storage.from(BUCKET).upload(pdfPath, pdf.bytes, { contentType: 'application/pdf', upsert: false, cacheControl: '0' });
        if (uploadError) throw new Error(`PDF de ${folio}: ${uploadError.message}`);
        const { error: saveError } = await db.rpc('save_digital_entry', {
            p_entry_id: entry.id, p_document_id: document.id, p_expected_revision: entry.revision, p_folio: folio,
            p_template_version: document.version, p_template_revision: document.revision, p_template_snapshot: template,
            p_values: values, p_status: 'draft', p_actor_id: actor.id, p_actor_name: actor.full_name, p_can_edit: true,
            p_pdf_path: pdfPath, p_sha256: pdf.sha256, p_pdf_size: pdf.bytes.length, p_saved_at: savedAt,
            ...(upgrade ? { p_upgrade_template: true } : {}),
        });
        if (saveError) { await db.storage.from(BUCKET).remove([pdfPath]); throw new Error(`${folio}: ${saveError.message}`); }
        console.log(`~ ${folio} rev. ${revision}${upgrade ? ` (formato v${document.version} rev. ${document.revision})` : ''}`);
    }
}

async function main() {
    const options = args();
    if (options.check) {
        if (!options.snapshot) throw new Error('Indica --snapshot con las plantillas actuales.');
        return check(options.snapshot, options.entries, options.out);
    }
    if (!options.apply) throw new Error('Usa --check o --apply.');
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) throw new Error('Faltan NEXT_PUBLIC_SUPABASE_URL y la llave de servicio.');
    if (!options.host || new URL(url).host !== options.host) throw new Error(`Confirma el destino con --confirm-host ${new URL(url).host}`);
    const { data: actor, error: actorError } = await createClient(url, key).from('employees').select('id,full_name').eq('username', ACTOR_USERNAME).single();
    if (actorError || !actor) throw new Error(`No se encontró al usuario ${ACTOR_USERNAME}`);
    const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false },
        global: { headers: { 'x-smaa-actor': actor.id, 'x-smaa-reason': Buffer.from('Emisión de la versión 1.0 de los documentos del SGC').toString('base64') } } });
    const { data: docs, error } = await db.from('documents').select('id,folio,title,version,revision,status,type_id,template_schema').not('template_schema', 'is', null);
    if (error) throw new Error(error.message);
    await deleteWithdrawn(db, docs as DocumentRow[]);
    const pending = await issueTemplates(db, docs as DocumentRow[], actor.full_name);
    await updateCaptures(db, actor);
    console.log(JSON.stringify({ pendientes: pending }, null, 1));
}

main().catch(error => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; });
