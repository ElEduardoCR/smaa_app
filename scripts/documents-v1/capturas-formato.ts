/** Revisión nueva de las capturas en borrador con el formato de impresión del 10-dic-2026 (logotipo, marca de agua
 *  y sin leyenda de borrador). Los valores no cambian: cada captura pasa a la versión vigente de su formato (v1.1) y
 *  guarda una revisión nueva con su PDF. Las revisiones anteriores y sus PDF se conservan en el historial.
 *  Las capturas finalizadas no se tocan: su evidencia es inmutable.
 *
 *   Revisión sin tocar la base (lee de producción y escribe los PDF en una carpeta):
 *     NEXT_PUBLIC_SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… \
 *     npx tsx scripts/documents-v1/capturas-formato.ts --check --out <carpeta>
 *
 *   Carga real (misma RPC que la app; solo toma las capturas que no están en la revisión vigente de su formato):
 *     NEXT_PUBLIC_SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… \
 *     npx tsx scripts/documents-v1/capturas-formato.ts --apply --confirm-host <host de Supabase> */
import { randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { generateDigitalPdf } from '../../src/lib/documents/pdf';
import { sameCaptureShape, type DigitalTemplate, type DigitalValues } from '../../src/lib/documents/schema';
import { readDigitalTemplate, validateDigitalValues } from '../../src/lib/documents/validation';
import { ACTOR_USERNAME } from './common';

const BUCKET = 'digital-document-pdfs';

type Form = { id: string; folio: string; title: string; version: string; revision: number; status: string; template_schema: DigitalTemplate };
type Entry = { id: string; document_id: string; folio: string; revision: number; status: 'draft' | 'finalized'; values: DigitalValues;
    template_version: string; template_revision: number; template_snapshot: DigitalTemplate };
type Plan = { entry: Entry; form: Form; template: DigitalTemplate; values: DigitalValues };

function args() {
    const list = process.argv.slice(2);
    const get = (name: string) => { const i = list.indexOf(name); return i >= 0 ? list[i + 1] : undefined; };
    return { check: list.includes('--check'), apply: list.includes('--apply'), out: get('--out'), host: get('--confirm-host') };
}

async function load(db: SupabaseClient): Promise<{ plans: Plan[]; skipped: string[] }> {
    const { data: entries, error } = await db.from('document_entries')
        .select('id,document_id,folio,revision,status,values,template_version,template_revision,template_snapshot').order('folio');
    if (error || !entries) throw new Error(`Capturas: ${error?.message || 'sin respuesta'}`);
    const ids = [...new Set(entries.map(e => e.document_id))];
    const { data: forms, error: formsError } = await db.from('documents').select('id,folio,title,version,revision,status,template_schema').in('id', ids);
    if (formsError || !forms) throw new Error(`Formatos: ${formsError?.message || 'sin respuesta'}`);
    const byId = new Map((forms as Form[]).map(f => [f.id, f]));
    const plans: Plan[] = [];
    const skipped: string[] = [];
    for (const entry of entries as Entry[]) {
        const form = byId.get(entry.document_id)!;
        if (entry.status !== 'draft') { skipped.push(`${entry.folio} (finalizada)`); continue; }
        if (['obsolete', 'pending_obsolete'].includes(form.status)) { skipped.push(`${entry.folio} (formato obsoleto)`); continue; }
        if (entry.template_version === form.version && entry.template_revision === form.revision) { skipped.push(`${entry.folio} (ya en v${form.version} rev. ${form.revision})`); continue; }
        if (!sameCaptureShape(entry.template_snapshot, form.template_schema)) throw new Error(`${entry.folio}: sus campos no coinciden con ${form.folio} v${form.version}.`);
        const template = readDigitalTemplate(form.template_schema);
        plans.push({ entry, form, template, values: validateDigitalValues(template, entry.values, false) });
    }
    return { plans, skipped };
}

function pdfFor({ entry, form, template, values }: Plan, author: string, savedAt: string) {
    return generateDigitalPdf({ template: { ...template, code: form.folio, title: form.title }, values, folio: entry.folio,
        templateVersion: form.version, templateRevision: form.revision, revision: entry.revision + 1, status: entry.status, authorName: author, savedAt });
}

async function main() {
    const options = args();
    if (!options.check && !options.apply) throw new Error('Usa --check o --apply.');
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) throw new Error('Faltan NEXT_PUBLIC_SUPABASE_URL y la llave de servicio.');
    const { data: actor, error: actorError } = await createClient(url, key).from('employees').select('id,full_name').eq('username', ACTOR_USERNAME).single();
    if (actorError || !actor) throw new Error(`No se encontró al usuario ${ACTOR_USERNAME}`);
    const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false },
        global: { headers: { 'x-smaa-actor': actor.id, 'x-smaa-reason': Buffer.from('Capturas con el formato nuevo de impresión (logotipo, sin leyenda de borrador)').toString('base64') } } });
    const { plans, skipped } = await load(db);
    if (skipped.length) console.log(`Sin cambio: ${skipped.join(', ')}`);
    if (options.check) {
        if (!options.out) throw new Error('Indica --out.');
        const out = resolve(options.out);
        mkdirSync(out, { recursive: true });
        let pages = 0;
        for (const plan of plans) {
            const pdf = pdfFor(plan, actor.full_name, new Date().toISOString());
            pages += pdf.pageCount;
            writeFileSync(join(out, `${plan.entry.folio.replaceAll('/', '_')}.pdf`), pdf.bytes);
        }
        console.log(`~ ${plans.length} capturas · ${pages} páginas (sin escribir en la base)`);
        return;
    }
    if (!options.host || new URL(url).host !== options.host) throw new Error(`Confirma el destino con --confirm-host ${new URL(url).host}`);
    for (const plan of plans) {
        const { entry, form, values } = plan;
        const revision = entry.revision + 1;
        const savedAt = new Date().toISOString();
        const pdf = pdfFor(plan, actor.full_name, savedAt);
        const pdfPath = `entries/${entry.id}/r${revision}-${randomUUID()}.pdf`;
        const { error: uploadError } = await db.storage.from(BUCKET).upload(pdfPath, pdf.bytes, { contentType: 'application/pdf', upsert: false, cacheControl: '0' });
        if (uploadError) throw new Error(`PDF de ${entry.folio}: ${uploadError.message}`);
        const { error: saveError } = await db.rpc('save_digital_entry', {
            p_entry_id: entry.id, p_document_id: form.id, p_expected_revision: entry.revision, p_folio: entry.folio,
            p_template_version: form.version, p_template_revision: form.revision, p_template_snapshot: form.template_schema,
            p_values: values, p_status: entry.status, p_actor_id: actor.id, p_actor_name: actor.full_name, p_can_edit: true,
            p_pdf_path: pdfPath, p_sha256: pdf.sha256, p_pdf_size: pdf.bytes.length, p_saved_at: savedAt, p_upgrade_template: true,
        });
        if (saveError) { await db.storage.from(BUCKET).remove([pdfPath]); throw new Error(`${entry.folio}: ${saveError.message}`); }
        console.log(`~ ${entry.folio} rev. ${entry.revision} → ${revision} · formato ${form.folio} v${form.version} rev. ${form.revision}`);
    }
    console.log(`${plans.length} capturas con revisión nueva.`);
}

main().catch(error => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; });
