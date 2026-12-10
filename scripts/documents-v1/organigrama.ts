/** Actualiza el organigrama DOC-RHU-01 con los puestos y personas vigentes
 *  indicados el 10-dic-2026. El documento sigue en la versión 1.0 «para firma»:
 *  la 1.0 aún no se firma, así que se corrige antes de imprimirla.
 *  Los puestos están en estructura.ts; puestos.ts actualiza a la vez este
 *  documento y las descripciones de puestos DOC-RHU-02.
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
import { initialDigitalValues, type DigitalTemplate } from '../../src/lib/documents/schema';
import { ACTOR_USERNAME, VERSION } from './common';
import { organigrama } from './estructura';

const CODE = 'DOC-RHU-01';
const CHANGE_SUMMARY = 'Organigrama actualizado con los puestos y personas vigentes al 10-dic-2026, incluidas Ingeniería de soldadura e Ingeniería de automatización, las vacantes y quién las cubre, y de quién depende cada puesto.';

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
