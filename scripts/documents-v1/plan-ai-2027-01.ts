/** Plan de la auditoría interna AI-2027-01 (PGR-ISO-01), primera semana de enero de 2027 (04 al 07/01), según el
 *  programa ISO-F-17/2026/0001 rev. 4. Mismos 13 procesos y requisitos que AI-2026-01, más la verificación de la eficacia de
 *  sus RAC. Nadie audita su propio trabajo (dueños de proceso en MAN-SGC-01): Eduardo Castañeda no audita
 *  Coordinación ISO, Calidad, maquinado CNC, Administración ni Ventas (cubre al auxiliar administrativo); Ernesto
 *  Macías no audita Producción, automatización ni entregas. Si el plan ya existe, guarda una revisión nueva.
 *  Las personas siguen el organigrama DOC-RHU-01 v1.1.
 *
 *   Revisión sin tocar la base:  npx tsx scripts/documents-v1/plan-ai-2027-01.ts --check --out <carpeta>
 *   Carga real:                  npx tsx scripts/documents-v1/plan-ai-2027-01.ts --apply --confirm-host <host>
 *   (ambas con NEXT_PUBLIC_SUPABASE_URL y la llave de servicio en el entorno) */
import { randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { generateDigitalPdf } from '../../src/lib/documents/pdf';
import type { DigitalRow, DigitalTemplate, DigitalValues } from '../../src/lib/documents/schema';
import { readDigitalTemplate, validateDigitalValues } from '../../src/lib/documents/validation';
import { ACTOR_USERNAME } from './common';

const CODE = 'PGR-ISO-01';
const AUDIT = 'AI-2027-01';
const BUCKET = 'digital-document-pdfs';

const EDUARDO = 'Jose Eduardo Castañeda Regalado';
const ERNESTO = 'Ernesto Macías Sánchez';
const IRVING = 'Irving Alberto Cortez Peña';
const TEAM = 'Equipo auditor';
const ERNESTO_T = `${ERNESTO} y tercer auditor (en formación)`;
const ADMIN = `${IRVING} y ${EDUARDO}`;

const D1 = '2027-01-04', D2 = '2027-01-05', D3 = '2027-01-06', D4 = '2027-01-07';
const r = (dia: string, hora: string, proceso: string, auditor: string, auditado: string, actividad: string): DigitalRow =>
    ({ dia, hora, proceso, auditor, 'principal-auditado': auditado, 'actividad-requisito': actividad });
const req = (list: string) => `Requisitos ${list}`;

export const VALUES: DigitalValues = {
    'numero-auditoria': AUDIT,
    'fecha-revision': '2026-12-10',
    revision: '1',
    programa: [
        // Lunes 4: Eduardo audita los procesos de Dirección (los atiende Irving); Ventas la audita Ernesto,
        // porque Eduardo cubre al auxiliar administrativo que apoya a Ventas.
        r(D1, '08:30 a 09:00', 'Reunión de apertura', TEAM, 'Dirección y responsables de proceso', 'Objetivo, alcance, criterios, plan, método y confidencialidad'),
        r(D1, '09:00 a 11:30', 'Revisiones por la Dirección', EDUARDO, IRVING, req('4.1, 4.2, 4.3, 4.4.1, 4.4.2, 5.1.1, 5.1.2, 5.2.1, 5.2.2, 5.3, 6.1, 6.2, 7.1.1, 7.1.2, 7.2, 7.3, 7.4, 7.5.2, 7.5.3, 9.1.1, 9.1.3, 9.3.1, 9.3.2, 9.3.3, 10.1, 10.2, 10.3')),
        r(D1, '11:30 a 12:30', 'Medición de la satisfacción del cliente', EDUARDO, IRVING, req('4.4.1, 5.2.2, 5.3, 6.2, 7.2, 7.3, 7.4, 7.5.2, 7.5.3, 8.2.1, 9.1.2, 9.1.3, 10.2')),
        r(D1, '12:30 a 13:30', 'Quejas de cliente', EDUARDO, IRVING, req('4.4.1, 5.2.2, 5.3, 6.2.1, 7.2, 7.3, 7.4, 7.5.2, 7.5.3, 8.2.1, 9.1.3, 10.2')),
        r(D1, '14:30 a 15:30', 'Comunicación interna y externa', EDUARDO, IRVING, req('4.4.1, 5.2.2, 5.3, 6.2, 7.2, 7.3, 7.4, 7.5.2, 7.5.3, 8.2.1, 9.1.3, 10.2')),
        r(D1, '15:30 a 17:00', 'Ventas y requisitos del cliente', ERNESTO_T, IRVING, req('4.4.1, 5.2.2, 5.3, 6.1, 6.2, 7.2, 7.5.2, 7.5.3, 8.2.2, 8.2.3, 8.2.4, 8.5.2, 9.1.3, 10.2 (8.3 excluido del alcance)')),
        r(D1, '17:00 a 17:30', 'Reunión de auditores', TEAM, 'No aplica', 'Revisión de avance y evidencias del día'),
        // Martes 5: Ernesto audita los procesos de apoyo (los atienden Irving y Eduardo).
        r(D2, '08:30 a 10:30', 'Recursos humanos', ERNESTO_T, ADMIN, req('4.4.1, 5.2.2, 5.3, 6.1, 6.2, 7.1.4, 7.1.6, 7.2, 7.3, 7.4, 7.5.2, 7.5.3, 9.1.3, 10.2')),
        r(D2, '10:30 a 12:00', 'Administración y finanzas (facturación y cobranza)', ERNESTO_T, ADMIN, req('4.4.1, 5.2.2, 5.3, 6.1, 6.2, 7.1.1, 7.2, 7.3, 7.4, 7.5.2, 7.5.3, 9.1.3, 10.2')),
        r(D2, '12:00 a 13:00', 'Control de cambios', ERNESTO_T, EDUARDO, req('4.4, 5.2.2, 5.3, 6.1, 6.2, 6.3, 7.1.6, 7.2, 7.3, 7.4, 7.5.2, 7.5.3, 8.2.4, 8.5.6, 9.1.3, 10.2')),
        r(D2, '14:00 a 16:00', 'Compras y proveedores externos', ERNESTO_T, `${ADMIN} (cubren al auxiliar administrativo)`, req('4.4.1, 5.2.2, 5.3, 6.1, 6.2, 7.2, 7.5.2, 7.5.3, 8.4.1, 8.4.2, 8.4.3, 9.1.3, 10.2')),
        r(D2, '16:00 a 17:00', 'Reunión de auditores', TEAM, 'No aplica', 'Revisión de avance y evidencias del día'),
        // Miércoles 6: operación. Soldadura, ensamble, automatización y entregas (de Ernesto) las audita Eduardo;
        // el maquinado CNC y Calidad (de Eduardo) los audita Ernesto.
        r(D3, '08:30 a 11:30', 'Producción, almacén y entregas (soldadura, ensamble y automatización)', EDUARDO, `${ERNESTO}, Jorge Escárcega y Andrés Lechuga; ${IRVING} para WPS y calificación de soldadores`,
            req('4.4.1, 5.2.2, 5.3, 6.1, 6.2, 7.1.3, 7.2, 7.5.2, 7.5.3, 8.5.1 (soldadura como proceso especial: WPS, PQR y WPQ), 8.5.2, 8.5.3, 8.5.4, 8.5.5, 9.1.3, 10.2')),
        r(D3, '11:30 a 13:00', 'Maquinado CNC, control de calidad, liberación y calibración', ERNESTO_T, EDUARDO, req('7.1.5, 7.2, 7.5.3, 8.5.1, 8.5.2, 8.6, 8.7, 9.1.3, 10.2')),
        r(D3, '14:00 a 16:00', 'Información documentada (control de documentos y registros)', ERNESTO_T, EDUARDO, req('4.4.1, 5.2.2, 5.3, 6.2.1, 7.1.6, 7.2, 7.3, 7.4, 7.5.1, 7.5.2, 7.5.3, 9.1.3, 10.2')),
        r(D3, '16:00 a 17:00', 'Reunión de auditores', TEAM, 'No aplica', 'Revisión de avance y evidencias del día'),
        // Jueves 7: Coordinación ISO, eficacia de las RAC de AI-2026-01, consenso y cierre.
        r(D4, '08:30 a 10:00', 'Auditorías internas', `Tercer auditor (en formación), con ${ERNESTO}`, EDUARDO, req('4.4.1, 5.2.2, 5.3, 6.1.1, 6.1.2, 6.2.1, 7.1.2, 7.2, 7.3, 7.4, 7.5.2, 7.5.3, 9.1.3, 9.2, 10.2')),
        r(D4, '10:00 a 11:30', 'Acciones correctivas y gestión de riesgos', ERNESTO_T, EDUARDO, req('4.4.1, 5.2.2, 5.3, 6.1.2, 6.2.1, 7.2, 7.3, 7.4, 7.5.2, 7.5.3, 9.1.3, 10.2')),
        r(D4, '11:30 a 13:00', 'Implementación y eficacia de las RAC de AI-2026-01 (RAC-2026-01 a RAC-2026-14)', `${TEAM}: cada RAC la verifica un auditor que no sea su responsable`,
            'Responsables de cada RAC', 'Requisitos 9.2.2 y 10.2.1: evidencia de implementación de cada RAC y, donde ya se pueda, su criterio de eficacia (ISO-F-08), avance en ISO-F-18; prioridad a las mayores RAC-2026-01 y RAC-2026-02'),
        r(D4, '14:00 a 15:00', 'Reunión de consenso', TEAM, 'No aplica', 'Clasificación de hallazgos y conclusiones'),
        r(D4, '15:00 a 16:00', 'Reunión de cierre', TEAM, 'Dirección y responsables de proceso', 'Presentación de hallazgos, conclusiones y plazos de las RAC'),
    ],
    coordinador: EDUARDO,
    'firma-coordinador': '',
    'fecha-aprobacion': '',
};

function args() {
    const list = process.argv.slice(2);
    const get = (name: string) => { const i = list.indexOf(name); return i >= 0 ? list[i + 1] : undefined; };
    return { check: list.includes('--check'), apply: list.includes('--apply'), out: get('--out'), host: get('--confirm-host') };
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
        global: { headers: { 'x-smaa-actor': actor.id, 'x-smaa-reason': Buffer.from(`Plan de la auditoría interna ${AUDIT}`).toString('base64') } } });
    const { data: form, error: formError } = await db.from('documents').select('id,folio,title,version,revision,status,template_schema').eq('folio', CODE).single();
    if (formError || !form) throw new Error(`${CODE}: ${formError?.message || 'no encontrado'}`);
    if (['obsolete', 'pending_obsolete'].includes(form.status)) throw new Error(`${CODE} está obsoleto.`);
    const template = readDigitalTemplate(form.template_schema as DigitalTemplate);
    const values = validateDigitalValues(template, VALUES, false);
    const { data: existing, error: existingError } = await db.from('document_entries').select('id,folio,revision,status,values').eq('document_id', form.id);
    if (existingError) throw new Error(existingError.message);
    const entry = (existing || []).find(e => (e.values as DigitalValues)?.['numero-auditoria'] === AUDIT) as
        { id: string; folio: string; revision: number; status: string; values: DigitalValues } | undefined;
    if (entry) {
        if (entry.status !== 'draft') throw new Error(`${entry.folio} está finalizada; su evidencia no se modifica.`);
        const same = JSON.stringify({ ...values, revision: '' }) === JSON.stringify({ ...validateDigitalValues(template, entry.values, false), revision: '' });
        if (same) { console.log(`${entry.folio} ya tiene este plan.`); return; }
        values.revision = String((Number(entry.values.revision) || entry.revision) + 1);
    }
    const revision = (entry?.revision || 0) + 1;
    const pdfFor = (folio: string, savedAt: string) => generateDigitalPdf({ template: { ...template, code: form.folio, title: form.title }, values, folio,
        templateVersion: form.version, templateRevision: form.revision, revision, status: 'draft', authorName: actor.full_name, savedAt });
    if (options.check) {
        if (!options.out) throw new Error('Indica --out.');
        const pdf = pdfFor(entry?.folio || `${CODE}/2026/(nuevo)`, new Date().toISOString());
        mkdirSync(resolve(options.out), { recursive: true });
        writeFileSync(join(resolve(options.out), `${AUDIT}.pdf`), pdf.bytes);
        console.log(`~ plan ${AUDIT} ${entry ? `${entry.folio} rev. ${entry.revision} → ${revision}` : 'nuevo'} · ${(values.programa as DigitalRow[]).length} actividades · ${pdf.pageCount} páginas (sin escribir en la base)`);
        return;
    }
    if (!options.host || new URL(url).host !== options.host) throw new Error(`Confirma el destino con --confirm-host ${new URL(url).host}`);
    let folio = entry?.folio;
    if (!folio) {
        const { data, error: folioError } = await db.rpc('digital_next_entry_folio', { p_document_id: form.id });
        if (folioError || typeof data !== 'string') throw new Error(`Folio: ${folioError?.message || 'respuesta no válida'}`);
        folio = data;
    }
    const entryId = entry?.id || randomUUID();
    const savedAt = new Date().toISOString();
    const pdf = pdfFor(folio, savedAt);
    const pdfPath = `entries/${entryId}/r${revision}-${randomUUID()}.pdf`;
    const { error: uploadError } = await db.storage.from(BUCKET).upload(pdfPath, pdf.bytes, { contentType: 'application/pdf', upsert: false, cacheControl: '0' });
    if (uploadError) throw new Error(`PDF de ${folio}: ${uploadError.message}`);
    const { error: saveError } = await db.rpc('save_digital_entry', {
        p_entry_id: entryId, p_document_id: form.id, p_expected_revision: entry?.revision || 0, p_folio: folio,
        p_template_version: form.version, p_template_revision: form.revision, p_template_snapshot: form.template_schema,
        p_values: values, p_status: 'draft', p_actor_id: actor.id, p_actor_name: actor.full_name, p_can_edit: true,
        p_pdf_path: pdfPath, p_sha256: pdf.sha256, p_pdf_size: pdf.bytes.length, p_saved_at: savedAt, p_upgrade_template: true,
    });
    if (saveError) { await db.storage.from(BUCKET).remove([pdfPath]); throw new Error(`${folio}: ${saveError.message}`); }
    console.log(`${entry ? '~' : '+'} ${folio} rev. ${revision} · plan ${AUDIT} · borrador · formato ${CODE} v${form.version} rev. ${form.revision}`);
}

main().catch(error => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; });
