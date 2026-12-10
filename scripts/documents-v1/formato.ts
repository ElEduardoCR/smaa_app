/** Nuevo formato de impresión (10-dic-2026): logotipo de SMAA en el encabezado, su símbolo como marca de agua y
 *  copias limpias, sin leyendas de borrador, revisión o firma. El contenido no cambia, pero cada documento emite
 *  una versión nueva (1.0 → 1.1) y la anterior queda obsoleta en el historial, como evidencia del cambio.
 *
 *   Revisión sin tocar la base (PDF de cada documento con su versión nueva):
 *     npx tsx scripts/documents-v1/formato.ts --check --documents <documents.json> --out <carpeta>
 *
 *   Carga real (misma RPC que la app; solo toma los documentos que siguen en --from, por omisión 1.0):
 *     NEXT_PUBLIC_SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… \
 *     npx tsx scripts/documents-v1/formato.ts --apply --confirm-host <host de Supabase> */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { generateDigitalPdf } from '../../src/lib/documents/pdf';
import { initialDigitalValues, type DigitalTemplate } from '../../src/lib/documents/schema';
import { readDigitalTemplate } from '../../src/lib/documents/validation';
import { ACTOR_USERNAME, issueNewVersion } from './common';

type Row = { id: string; folio: string; title: string; version: string; revision: number; status: string; content: string; template_schema: DigitalTemplate };

const nextMinor = (version: string) => { const [major, minor = '0'] = version.split('.'); return `${major}.${Number(minor) + 1}`; };
const summary = (from: string) => `Nuevo formato de impresión: logotipo de SMAA en el encabezado y su símbolo como marca de agua; las copias salen limpias, sin leyendas de borrador, revisión o firma, listas para imprimir y firmar. El contenido no cambia. La v${from} queda obsoleta en el historial.`;

function args() {
    const list = process.argv.slice(2);
    const get = (name: string) => { const i = list.indexOf(name); return i >= 0 ? list[i + 1] : undefined; };
    return { check: list.includes('--check'), apply: list.includes('--apply'), documents: get('--documents'), out: get('--out'), host: get('--confirm-host'), from: get('--from') || '1.0' };
}

function pdfFor(row: Row, version: string, revision: number) {
    const template = readDigitalTemplate(row.template_schema);
    return generateDigitalPdf({ template: { ...template, code: row.folio, title: row.title }, values: initialDigitalValues(template),
        folio: template.captureEnabled === false ? row.folio : `${row.folio} · EN BLANCO`, templateVersion: version, templateRevision: revision,
        revision: 0, status: 'blank', documentStatus: row.status, authorName: 'Sin captura', savedAt: new Date().toISOString() });
}

async function main() {
    const options = args();
    if (options.check) {
        if (!options.documents || !options.out) throw new Error('Indica --documents y --out.');
        const rows = (JSON.parse(readFileSync(resolve(options.documents), 'utf8')) as Row[]).filter(r => r.version === options.from && !['obsolete', 'pending_obsolete'].includes(r.status));
        mkdirSync(resolve(options.out), { recursive: true });
        let pages = 0;
        for (const row of rows) {
            const pdf = pdfFor(row, nextMinor(row.version), row.revision + 1);
            pages += pdf.pageCount;
            writeFileSync(join(resolve(options.out), `${row.folio}.pdf`), pdf.bytes);
        }
        console.log(`~ ${rows.length} documentos de v${options.from} a v${nextMinor(options.from)} · ${pages} páginas`);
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
        global: { headers: { 'x-smaa-actor': actor.id, 'x-smaa-reason': Buffer.from('Nuevo formato de impresión con logotipo; la versión anterior queda obsoleta').toString('base64') } } });
    const { data, error } = await db.from('documents').select('id,folio,title,version,revision,status,content,template_schema').eq('version', options.from).order('folio');
    if (error || !data) throw new Error(error?.message || 'Sin documentos');
    const rows = (data as Row[]).filter(r => r.template_schema && !['obsolete', 'pending_obsolete'].includes(r.status));
    // Primero valida que todos se puedan imprimir; luego escribe.
    for (const row of rows) pdfFor(row, nextMinor(row.version), row.revision + 1);
    for (const row of rows) {
        const issued = await issueNewVersion(db, row, readDigitalTemplate(row.template_schema), { actorName: actor.full_name, summary: summary(row.version), content: row.content });
        console.log(`~ ${row.folio} v${row.version} → v${issued.version} rev. ${issued.revision} · ${row.status}`);
    }
    console.log(`${rows.length} documentos con versión nueva.`);
}

main().catch(error => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; });
