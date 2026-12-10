/** Programa de auditorías ISO-F-17/2026/0001 con el calendario acordado el 10-dic-2026:
 *  - Antes de la certificación, dos auditorías internas: AI-2026-01 (realizada) y AI-2027-01 en la primera semana
 *    de enero de 2027. La certificación externa es en febrero de 2027 (el organismo confirma el día).
 *  - Desde la certificación: dos auditorías internas al año (enero, antes de cada auditoría externa, y julio),
 *    vigilancia externa cada año y recertificación al tercer año.
 *  El formato ISO-F-17 no tenía el tipo «Externa de recertificación»: se agrega y emite versión nueva (la anterior
 *  queda obsoleta). La captura guarda una revisión nueva; la anterior queda en su historial.
 *
 *   Revisión sin tocar la base:  npx tsx scripts/documents-v1/programa-auditorias.ts --check --out <carpeta>
 *   Carga real:                  npx tsx scripts/documents-v1/programa-auditorias.ts --apply --confirm-host <host>
 *   (ambas con NEXT_PUBLIC_SUPABASE_URL y la llave de servicio en el entorno) */
import { randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { generateDigitalPdf } from '../../src/lib/documents/pdf';
import { sameCaptureShape, type DigitalRow, type DigitalTemplate, type DigitalValues } from '../../src/lib/documents/schema';
import { readDigitalTemplate, validateDigitalValues } from '../../src/lib/documents/validation';
import { ACTOR_USERNAME, issueNewVersion } from './common';

const CODE = 'ISO-F-17';
const FOLIO = 'ISO-F-17/2026/0001';
const BUCKET = 'digital-document-pdfs';
const RECERT = 'Externa de recertificación';
const SUMMARY = `Se agrega el tipo «${RECERT}» para programar el ciclo de certificación de tres años (vigilancias anuales y recertificación). Sin otros cambios.`;

type Form = { id: string; folio: string; title: string; version: string; revision: number; status: string; template_schema: DigitalTemplate };
type Entry = { id: string; document_id: string; folio: string; revision: number; status: 'draft' | 'finalized'; values: DigitalValues };

/** Formato con el tipo de recertificación (sin cambios si ya lo tiene). */
function withRecertification(current: DigitalTemplate): DigitalTemplate {
    const doc = JSON.parse(JSON.stringify(current)) as DigitalTemplate;
    const column = doc.sections.flatMap(s => s.table ? s.table.columns : []).find(c => c.key === 'tipo');
    if (!column?.options) throw new Error(`${CODE}: no se encontró la columna «tipo».`);
    if (!column.options.includes(RECERT)) column.options = [...column.options, RECERT];
    return readDigitalTemplate(doc);
}

const LEAD = 'Jose Eduardo Castañeda Regalado';
const ALL = 'Los 13 procesos del SGC';
const ISO = 'ISO 9001, capítulos 4 a 10';
const CB = 'Organismo de certificación por definir';
const row = (r: Partial<Record<string, string>>): DigitalRow => ({ 'numero-auditoria': '', tipo: '', procesos: '', requisitos: '', 'fecha-programada': '',
    'auditor-lider': '', equipo: '', estado: 'Programada', referencia: '', observaciones: '', ...r });
const internal = (numero: string, fecha: string, mes: string, extra = '') => row({ 'numero-auditoria': numero, tipo: 'Interna completa', procesos: ALL, requisitos: ISO,
    'fecha-programada': fecha, 'auditor-lider': 'Por designar', observaciones: `Primera semana de ${mes}; la fecha exacta se fija en su plan (PGR-ISO-01).${extra ? ` ${extra}` : ''}` });
const external = (numero: string, tipo: string, fecha: string, requisitos: string, observaciones: string) => row({ 'numero-auditoria': numero, tipo, procesos: 'SGC completo',
    requisitos, 'fecha-programada': fecha, 'auditor-lider': CB, observaciones });

function programValues(current: DigitalValues): DigitalValues {
    const rows = Array.isArray(current.programa) ? current.programa as DigitalRow[] : [];
    const done = rows.find(r => r['numero-auditoria'] === 'AI-2026-01');
    if (!done) throw new Error(`${FOLIO}: no está la fila de AI-2026-01.`);
    return {
        ...current,
        periodo: 'Diciembre de 2026 a febrero de 2030: preparación, certificación (febrero de 2027) y su primer ciclo de tres años, hasta la recertificación.',
        objetivo: 'Verificar que el SGC cumple ISO 9001 y los requisitos de SMAA, preparar la certificación de febrero de 2027, verificar la eficacia de las acciones correctivas y mantener la certificación durante su ciclo de tres años.',
        'criterios-programacion': 'Antes de la certificación se hacen dos auditorías internas completas: AI-2026-01 (realizada) y AI-2027-01 en la primera semana de enero de 2027. La auditoría externa de certificación es en febrero de 2027; el organismo confirma los días. Desde la certificación: dos auditorías internas completas al año, en la primera semana de enero (antes de cada auditoría externa) y en la primera de julio; una auditoría externa de vigilancia cada año (febrero de 2028 y de 2029) y la de recertificación al tercer año (febrero de 2030). Todos los procesos se auditan al menos una vez al año. Los procesos de Coordinación ISO los audita alguien distinto del Coordinador ISO. Las fechas exactas de cada auditoría interna se fijan en su plan (PGR-ISO-01).',
        programa: [
            done,
            row({ 'numero-auditoria': 'AI-2027-01', tipo: 'Interna completa', procesos: ALL, requisitos: `${ISO}, e implementación y eficacia de las RAC de AI-2026-01`,
                'fecha-programada': '2027-01-04', 'auditor-lider': LEAD, equipo: 'Ernesto Macías Sánchez y tercer auditor (RAC-2026-08)',
                observaciones: 'Primera semana de enero de 2027 (04 al 07/01), plan PGR-ISO-01/2026/0002. Segunda auditoría interna antes de la certificación; verifica la implementación de las RAC y, donde ya se pueda, su eficacia, empezando por las mayores RAC-2026-01 y RAC-2026-02.' }),
            external('EXT-2027-E1', 'Externa de certificación (etapa 1)', '2027-02-02', 'Revisión documental y preparación', 'Febrero de 2027; el organismo confirma el día.'),
            external('EXT-2027-E2', 'Externa de certificación (etapa 2)', '2027-02-02', 'ISO 9001', 'Febrero de 2027, después de la etapa 1; el organismo confirma el día.'),
            internal('AI-2027-02', '2027-07-05', 'julio de 2027', 'Primer año certificado: dos auditorías internas al año.'),
            internal('AI-2028-01', '2028-01-03', 'enero de 2028', 'Antes de la primera vigilancia.'),
            external('EXT-2028-V1', 'Externa de vigilancia', '2028-02-01', 'ISO 9001', 'Primera vigilancia; febrero de 2028, el organismo confirma el día.'),
            internal('AI-2028-02', '2028-07-03', 'julio de 2028'),
            internal('AI-2029-01', '2029-01-02', 'enero de 2029', 'Antes de la segunda vigilancia.'),
            external('EXT-2029-V2', 'Externa de vigilancia', '2029-02-01', 'ISO 9001', 'Segunda vigilancia; febrero de 2029, el organismo confirma el día.'),
            internal('AI-2029-02', '2029-07-02', 'julio de 2029'),
            internal('AI-2030-01', '2030-01-07', 'enero de 2030', 'Antes de la recertificación.'),
            external('EXT-2030-R', RECERT, '2030-02-01', 'ISO 9001', 'Recertificación al tercer año, antes de que venza el certificado; el organismo confirma el día.'),
        ],
        cumplimiento: 'AI-2026-01 realizada en la fecha programada con los 13 procesos. El programa se formaliza el 08/12/2026 como corrección de RAC-2026-08. El 10/12/2026 se ajusta al calendario de certificación: segunda auditoría interna en la primera semana de enero de 2027 y certificación en febrero de 2027 (corrige la revisión 3, que las ponía en noviembre de 2027 y febrero de 2028); se retira la auditoría de seguimiento de febrero de 2027, porque las RAC se verifican en su seguimiento y en AI-2027-01.',
        'fecha-elaboracion': '2026-12-10',
    };
}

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
        global: { headers: { 'x-smaa-actor': actor.id, 'x-smaa-reason': Buffer.from('Programa de auditorías con el calendario de certificación de febrero de 2027').toString('base64') } } });
    const loadForm = async () => {
        const { data, error } = await db.from('documents').select('id,folio,title,version,revision,status,template_schema').eq('folio', CODE).single();
        if (error || !data) throw new Error(`${CODE}: ${error?.message || 'no encontrado'}`);
        return data as Form;
    };
    let form = await loadForm();
    const { data: entryData, error: entryError } = await db.from('document_entries').select('id,document_id,folio,revision,status,values').eq('folio', FOLIO).single();
    if (entryError || !entryData) throw new Error(`${FOLIO}: ${entryError?.message || 'no encontrada'}`);
    const entry = entryData as Entry;
    if (entry.status !== 'draft') throw new Error(`${FOLIO} está finalizada; su evidencia no se modifica.`);
    const template = withRecertification(form.template_schema);
    const needsVersion = JSON.stringify(template) !== JSON.stringify(readDigitalTemplate(form.template_schema));
    const values = validateDigitalValues(template, programValues(entry.values), false);
    if (options.check) {
        if (!options.out) throw new Error('Indica --out.');
        const version = needsVersion ? `${form.version.split('.')[0]}.${Number(form.version.split('.')[1]) + 1}` : form.version;
        const pdf = generateDigitalPdf({ template: { ...template, code: form.folio, title: form.title }, values, folio: FOLIO, templateVersion: version,
            templateRevision: form.revision + (needsVersion ? 1 : 0), revision: entry.revision + 1, status: 'draft', authorName: actor.full_name, savedAt: new Date().toISOString() });
        mkdirSync(resolve(options.out), { recursive: true });
        writeFileSync(join(resolve(options.out), 'ISO-F-17_2026_0001.pdf'), pdf.bytes);
        console.log(`~ ${CODE}${needsVersion ? ` v${form.version} → v${version}` : ' sin cambio de formato'} · ${FOLIO} rev. ${entry.revision} → ${entry.revision + 1} · ${(values.programa as DigitalRow[]).length} auditorías · ${pdf.pageCount} páginas`);
        return;
    }
    if (!options.host || new URL(url).host !== options.host) throw new Error(`Confirma el destino con --confirm-host ${new URL(url).host}`);
    if (needsVersion) {
        const issued = await issueNewVersion(db, form, template, { actorName: actor.full_name, summary: SUMMARY });
        console.log(`~ ${CODE} v${form.version} → v${issued.version} rev. ${issued.revision} · ${form.status}`);
        form = await loadForm();
    }
    if (!sameCaptureShape(form.template_schema, template)) throw new Error(`${CODE}: el formato cambió de campos.`);
    if (!needsVersion && JSON.stringify(values) === JSON.stringify(entry.values)) { console.log(`${FOLIO} ya tiene este programa.`); return; }
    const revision = entry.revision + 1;
    const savedAt = new Date().toISOString();
    const pdf = generateDigitalPdf({ template: { ...readDigitalTemplate(form.template_schema), code: form.folio, title: form.title }, values, folio: FOLIO,
        templateVersion: form.version, templateRevision: form.revision, revision, status: 'draft', authorName: actor.full_name, savedAt });
    const pdfPath = `entries/${entry.id}/r${revision}-${randomUUID()}.pdf`;
    const { error: uploadError } = await db.storage.from(BUCKET).upload(pdfPath, pdf.bytes, { contentType: 'application/pdf', upsert: false, cacheControl: '0' });
    if (uploadError) throw new Error(`PDF de ${FOLIO}: ${uploadError.message}`);
    const { error: saveError } = await db.rpc('save_digital_entry', {
        p_entry_id: entry.id, p_document_id: form.id, p_expected_revision: entry.revision, p_folio: FOLIO,
        p_template_version: form.version, p_template_revision: form.revision, p_template_snapshot: form.template_schema,
        p_values: values, p_status: 'draft', p_actor_id: actor.id, p_actor_name: actor.full_name, p_can_edit: true,
        p_pdf_path: pdfPath, p_sha256: pdf.sha256, p_pdf_size: pdf.bytes.length, p_saved_at: savedAt, p_upgrade_template: true,
    });
    if (saveError) { await db.storage.from(BUCKET).remove([pdfPath]); throw new Error(`${FOLIO}: ${saveError.message}`); }
    console.log(`~ ${FOLIO} rev. ${entry.revision} → ${revision} · formato ${CODE} v${form.version} rev. ${form.revision}`);
}

main().catch(error => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; });
