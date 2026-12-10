/** Minutas de la capacitación en las instrucciones de trabajo del ERP (ISO-F-21 «Lista de asistencia», evento
 *  «Capacitación»), una por tema. Cada una lista a todo el personal activo; firman de enterado sólo quienes aplican
 *  la instrucción, como indica el último acuerdo de cada minuta. La evidencia de competencia se pasa a RHU-F-03.
 *
 *   Revisión sin tocar la base:  npx tsx scripts/documents-v1/minutas-capacitacion-erp.ts --check --out <carpeta>
 *   Carga real:                  npx tsx scripts/documents-v1/minutas-capacitacion-erp.ts --apply --confirm-host <host>
 *   Si una minuta ya existe (mismo tema) y cambió, guarda una revisión nueva; la anterior queda en su historial. */
import { randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { generateDigitalPdf } from '../../src/lib/documents/pdf';
import type { DigitalRow, DigitalTemplate, DigitalValues } from '../../src/lib/documents/schema';
import { readDigitalTemplate, validateDigitalValues } from '../../src/lib/documents/validation';
import { ACTOR_USERNAME } from './common';

const CODE = 'ISO-F-21';
const BUCKET = 'digital-document-pdfs';
const DATE = '2026-12-10';
const INSTRUCTOR = 'Jose Eduardo Castañeda Regalado';

/** Personal activo en el ERP al 10/12/2026, con su puesto del organigrama DOC-RHU-01. */
const STAFF: [string, string, string][] = [
    ['Irving Alberto Cortez Peña', 'Director General', 'Dirección'],
    ['Jose Eduardo Castañeda Regalado', 'Calidad e ISO; Administración', 'Calidad e ISO'],
    ['Ernesto Macías Sánchez', 'Producción, automatización y entregas', 'Producción'],
    ['Jorge Escárcega', 'Operador de soldadura', 'Producción'],
    ['Andrés Lechuga', 'Operador multifuncional', 'Producción'],
    ['Kimberly Yamileth Madrid Saavedra', 'Practicante de automatización', 'Producción'],
];
const attendees = (): DigitalRow[] => STAFF.map(([nombre, puesto, area]) => ({ nombre, puesto, area, firma: '' }));
const lines = (items: string[]) => items.map((text, i) => `${i + 1}. ${text}`).join('\n');

type Minute = { tema: string; referencia: string; agenda: string[]; acuerdos: string[]; evaluacion: string };

export const MINUTES: Minute[] = [
    {
        tema: 'Capacitación: responsabilidades y permisos en el ERP (IT-SGC-01)',
        referencia: 'IT-SGC-01',
        agenda: [
            'Uso del ERP con usuario propio: todo queda con nombre, fecha y valor anterior en el historial de cada registro; no se comparten usuarios ni contraseñas.',
            'Permisos por módulo y acción; en Fabricación, por proceso (Maquinado, Soldadura y Automatización). Si falta un botón, falta el permiso y se pide a Dirección.',
            'Quién hace qué: Ventas cotiza y aprueba con la aceptación del cliente; Producción crea la OT; el operador del proceso inicia, pausa con motivo, reanuda y cierra piezas con su firma; Calidad libera o rechaza con su firma; Entregas crea la nota y quien recibe firma; Compras convierte requisiciones, crea y recibe órdenes de compra.',
            'Firmas en el ERP: operador al cerrar piezas, inspector al liberar y quien recibe al confirmar la entrega. Nadie firma por otra persona.',
            'Permisos vigentes de cada persona (tabla de IT-SGC-01).',
        ],
        acuerdos: [
            'Cada persona usa sólo su usuario y firma sólo lo que hizo.',
            'Dirección asigna a Andrés Lechuga los permisos de Fabricación y Requisiciones de su puesto antes de que opere OT en el ERP.',
            'Las instrucciones de trabajo se consultan en Control de Documentos, categoría «Instrucciones de trabajo».',
            'Las dudas o fallas del ERP se reportan a Calidad e ISO.',
            'Firman de enterado: todo el personal.',
        ],
        evaluacion: 'Práctica en el ERP: cada participante entra con su usuario, identifica qué acciones tiene en una OT y en Requisiciones según sus permisos, y explica quién libera y quién firma cada registro. Quien lo hace sin ayuda queda capacitado; quien no, repite la práctica. El resultado se registra en RHU-F-03.',
    },
    {
        tema: 'Capacitación: alta de clientes y cotizaciones en el ERP (IT-VTA-01)',
        referencia: 'IT-VTA-01',
        agenda: [
            'Alta de cliente: RFC, razón social, régimen y C.P. fiscal de la Constancia; días de crédito y anticipo; obsoletar en lugar de borrar.',
            'Cotización normal: costo más utilidad (general o por línea), productos, servicios por concepto y horas, IVA de 16 %, términos y condiciones; folio SMAA… en «Draft».',
            'Cotización rápida: sólo precio de venta; no guarda el costo.',
            'PDF para el cliente, cambios con motivo en el historial y VTA-F-03 para cambios de requisitos.',
            'Aprobación con «Confirmar» sólo con la aceptación del cliente; «Subir OC» del cliente y comparación de la OC contra la cotización.',
            'Extras durante la fabricación y envío a cuentas por cobrar.',
        ],
        acuerdos: [
            'Ninguna cotización se aprueba sin la aceptación documentada del cliente (OC, correo o firma).',
            'La OC del cliente se sube en «OC Cliente» antes de crear la OT.',
            'Las cotizaciones que deben registrar costo se hacen con la cotización normal.',
            'Firman de enterado: Irving Alberto Cortez Peña y Jose Eduardo Castañeda Regalado (Ventas y Administración). El resto del personal se lista para conocimiento.',
        ],
        evaluacion: 'Práctica: con una cotización existente en el ERP, cada participante explica cómo se calculó el precio, genera el PDF y dice qué falta para aprobarla. Quien lo hace sin ayuda queda capacitado. El resultado se registra en RHU-F-03.',
    },
    {
        tema: 'Capacitación: órdenes de trabajo, Calidad y entregas en el ERP (IT-PRD-01 a IT-PRD-04)',
        referencia: 'IT-PRD-01, IT-PRD-02, IT-PRD-03, IT-PRD-04',
        agenda: [
            'Crear la OT (IT-PRD-01): etapas en orden, cotización aprobada o trabajo ad-hoc, título, cantidad, prioridad y notas; WPS obligatorio en soldadura; folio OT-nnnnn.',
            'Archivos de la OT: plano vigente como «Plano / Diseño» (versión «Actual»), STEP e IGES en el visor 3D; operadores asignados; editar y cancelar con motivo.',
            'Operación en piso (IT-PRD-02): «Iniciar», «Pausar» con motivo (también al terminar el turno), «Reanudar» y «Cerrar piezas» total o parcial con nombre, fotos y firma; la última etapa envía a Calidad.',
            'Liberación (IT-PRD-03): Calidad revisa cada lote contra el plano, libera con firma o rechaza con motivo; las piezas rechazadas regresan a la última etapa; la OT queda «Liberada».',
            'Entregas (IT-PRD-04): nota de entrega total o parcial (NE-…), embalaje, evidencia y firma de quien recibe; nombre y firma también en la nota impresa.',
            'Garantías y reparaciones: OT ligada (-G o -R), registro de la queja del cliente y RAC cuando aplique.',
        ],
        acuerdos: [
            'Ninguna pieza se trabaja sin la OT abierta y el plano «Actual» revisado.',
            'Toda detención se registra con «Pausar» y su motivo.',
            'Cada quien cierra y firma sólo las piezas que trabajó.',
            'Sólo Calidad libera; nada se entrega sin liberación.',
            'Firman de enterado: todo el personal.',
        ],
        evaluacion: 'Práctica en la siguiente OT real de cada operador, acompañado del instructor: inicia, pausa con motivo, reanuda y cierra piezas de su proceso con su firma; Calidad libera o rechaza un lote. Quien lo hace sin ayuda queda capacitado; quien no, repite la práctica. El resultado se registra en RHU-F-03.',
    },
    {
        tema: 'Capacitación: requisiciones, compras, archivos y proveedores en el ERP (IT-COM-01 a IT-COM-03)',
        referencia: 'IT-COM-01, IT-COM-02, IT-COM-03',
        agenda: [
            'Requisiciones (IT-COM-02): prioridad, fecha, proveedor sugerido, para qué se requiere (folio de la OT), artículos con especificación y cotizaciones adjuntas; folio REQ-…; avisos de compra o cancelación.',
            'Compras: «Marcar como comprada» con factura crea la OC en «Draft»; completar proveedor y precios; OC directa y multicompra; PDF al proveedor; estados Draft, Sent, Approved y Received; recepción con factura y COM-F-02; obsoletar en lugar de borrar.',
            'Archivos (IT-COM-03): dónde va cada archivo y sus límites; factura XML timbrada para corregir la OC («Corregir con la factura»); fotos y otros documentos; borrar sólo después de subir el archivo correcto; «Bandeja IA».',
            'Proveedores (IT-COM-01): alta con la Constancia («Subir CSF (auto-rellenar)»), revisión de los datos y alias después de leer la Constancia; evaluación y aprobación en GAD-F-03, GAD-F-04 y COM-F-03.',
        ],
        acuerdos: [
            'Toda compra de material para una OT lleva el folio de la OT en «para qué se requiere».',
            'La factura de compra se sube en XML para corregir la OC; el PDF la acompaña.',
            'No se compra material que afecte al producto a proveedores no aprobados (COM-F-03).',
            'Firman de enterado: Irving Alberto Cortez Peña y Jose Eduardo Castañeda Regalado (todo el tema); Ernesto Macías Sánchez, Jorge Escárcega, Andrés Lechuga y Kimberly Yamileth Madrid Saavedra (requisiciones, punto 1).',
        ],
        evaluacion: 'Práctica: cada participante elabora su siguiente requisición real con el instructor; Compras aplica una factura XML a una OC y revisa la vista previa antes de corregir. Quien lo hace sin ayuda queda capacitado. El resultado se registra en RHU-F-03.',
    },
];

function minuteValues(minute: Minute): DigitalValues {
    return {
        evento: 'Capacitación', tema: minute.tema, fecha: DATE, horario: '', lugar: 'Oficinas de SMAA', conduce: INSTRUCTOR,
        referencia: minute.referencia, asistentes: attendees(), agenda: lines(minute.agenda), acuerdos: lines(minute.acuerdos),
        evaluacion: minute.evaluacion, responsable: INSTRUCTOR, 'firma-responsable': '', 'fecha-registro': DATE,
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
        global: { headers: { 'x-smaa-actor': actor.id, 'x-smaa-reason': Buffer.from('Minutas de capacitación en las instrucciones de trabajo del ERP').toString('base64') } } });
    const { data: form, error: formError } = await db.from('documents').select('id,folio,title,version,revision,status,template_schema').eq('folio', CODE).single();
    if (formError || !form) throw new Error(`${CODE}: ${formError?.message || 'no encontrado'}`);
    const template = readDigitalTemplate(form.template_schema as DigitalTemplate);
    const { data: existing, error: existingError } = await db.from('document_entries').select('id,folio,revision,status,values').eq('document_id', form.id);
    if (existingError) throw new Error(existingError.message);
    if (options.apply && (!options.host || new URL(url).host !== options.host)) throw new Error(`Confirma el destino con --confirm-host ${new URL(url).host}`);
    for (const minute of MINUTES) {
        const values = validateDigitalValues(template, minuteValues(minute), false);
        const entry = (existing || []).find(e => (e.values as DigitalValues)?.tema === minute.tema) as
            { id: string; folio: string; revision: number; status: string; values: DigitalValues } | undefined;
        if (entry?.status === 'finalized') { console.log(`= ${entry.folio} finalizada; no se modifica.`); continue; }
        if (entry && JSON.stringify(validateDigitalValues(template, entry.values, false)) === JSON.stringify(values)) { console.log(`= ${entry.folio} sin cambios`); continue; }
        const revision = (entry?.revision || 0) + 1;
        const pdfFor = (folio: string, savedAt: string) => generateDigitalPdf({ template: { ...template, code: form.folio, title: form.title }, values, folio,
            templateVersion: form.version, templateRevision: form.revision, revision, status: 'draft', authorName: actor.full_name, savedAt });
        if (options.check) {
            if (!options.out) throw new Error('Indica --out.');
            const folio = entry?.folio || `${CODE}/2026/(nuevo)`;
            const pdf = pdfFor(folio, new Date().toISOString());
            mkdirSync(resolve(options.out), { recursive: true });
            writeFileSync(join(resolve(options.out), `minuta-${minute.referencia.split(',')[0].trim()}.pdf`), pdf.bytes);
            console.log(`~ ${folio} rev. ${revision} · ${minute.tema} · ${pdf.pageCount} páginas (sin escribir en la base)`);
            continue;
        }
        let folio = entry?.folio;
        if (!folio) {
            const { data, error } = await db.rpc('digital_next_entry_folio', { p_document_id: form.id });
            if (error || typeof data !== 'string') throw new Error(`Folio: ${error?.message || 'respuesta no válida'}`);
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
        console.log(`${entry ? '~' : '+'} ${folio} rev. ${revision} · ${minute.tema}`);
    }
}

main().catch(error => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; });
