'use server';

import { revalidatePath } from 'next/cache';
import { getSession, type Session } from '@/lib/session';
import { getServerSupabase } from '@/lib/supabaseServer';
import { assertDigitalId } from '@/lib/documents/validation';
import { initialDigitalValues, sameCaptureShape, type DigitalRow, type DigitalTemplate, type DigitalValues } from '@/lib/documents/schema';
import { persistDigitalEntry } from '@/lib/documents/entryStore';
import { signDigitalPdf } from '@/lib/documents/storage';
import {
    ACTION_TABLES, OPEN_STAGES, RAC_STAGE_LABEL, deriveRac, describeRacChanges, formatDate, isActiveRow, isInvolved, isIsoDate,
    nameMatches, todayIso, type ActionTable, type RacSummary,
} from '@/lib/rac/tracking';
import { findRacDocument, findRacLogDocument, loadRacEntries, loadRacEntry, racAccess, type RacAccess } from '@/lib/rac/server';

// ===========================================================================
// Seguimiento de RAC. Lee y escribe las capturas del formato ISO-F-08: cada
// avance es una nueva revisión de la captura con su PDF, igual que si se
// editara desde Documentos. Las acciones devuelven `{ ok, error }` en vez de
// lanzar, para que el mensaje llegue al navegador también en producción.
// ===========================================================================

type Result<T> = { ok: true; data: T } | { ok: false; error: string };
const fail = (error: unknown): { ok: false; error: string } => ({ ok: false, error: error instanceof Error ? error.message : String(error || 'No se pudo completar la operación.') });

export type RacListItem = RacSummary & { mine: boolean };
export type RacCut = { id: string; documentId: string; folio: string; fechaCorte: string; status: 'draft' | 'finalized'; updatedAt: string };
export type RacListData = {
    racs: RacListItem[];
    racDocumentId: string | null;
    logDocumentId: string | null;
    cuts: RacCut[];
    access: RacAccess;
    today: string;
    userName: string;
};

export type RacTimelineItem = { revision: number; at: string; by: string; status: string; changes: string[] };
export type RacDetailData = {
    rac: RacListItem;
    text: Record<string, string>;
    signed: { originador: boolean; asignado: boolean; implementacion: boolean; eficacia: boolean; cierre: boolean };
    timeline: RacTimelineItem[];
    access: RacAccess;
    allowed: { progressRows: string[]; analysis: boolean; signOriginador: boolean; signAsignado: boolean; verify: boolean; close: boolean };
    closeBlockers: string[];
    racDocumentId: string | null;
    templateStale: boolean;
    today: string;
    userName: string;
};

async function requireRac(): Promise<{ session: Session; access: RacAccess }> {
    const session = await getSession();
    if (!session) throw new Error('Inicia sesión para continuar.');
    const access = racAccess(session);
    if (!access.view) throw new Error('No tienes permiso para ver las acciones correctivas.');
    return { session, access };
}

const userName = (session: Session) => session.fullName || session.username;
const str = (value: unknown) => (value == null || typeof value === 'object' ? '' : String(value).trim());

function cleanText(value: unknown, label: string, max = 4000, required = false): string {
    if (value != null && typeof value !== 'string') throw new Error(`${label}: texto no válido.`);
    const text = (value ?? '').trim();
    if (required && !text) throw new Error(`Completa ${label.toLowerCase()}.`);
    if (text.length > max) throw new Error(`${label}: texto demasiado largo.`);
    return text;
}

function cleanDate(value: unknown, label: string, today: string, { required = false, past = false } = {}): string {
    if (value == null || value === '') {
        if (required) throw new Error(`Indica ${label.toLowerCase()}.`);
        return '';
    }
    if (!isIsoDate(value)) throw new Error(`${label}: fecha no válida.`);
    if (past && value > today) throw new Error(`${label} no puede ser posterior a hoy.`);
    return value;
}

function cleanSignature(value: unknown, label: string, required: boolean): string {
    if (value == null || value === '') {
        if (required) throw new Error(`Falta ${label.toLowerCase()}.`);
        return '';
    }
    if (typeof value !== 'string' || !value.startsWith('data:image/png;base64,')) throw new Error(`${label}: dibuja una firma válida.`);
    return value;
}

/** Campos requeridos por el formato que siguen vacíos (lo que impediría finalizar). */
function missingRequired(template: DigitalTemplate, values: DigitalValues): string[] {
    const missing: string[] = [];
    for (const section of template.sections) {
        for (const field of section.fields || []) {
            if (field.required && !str(values[field.key])) missing.push(field.label);
        }
        if (!section.table) continue;
        const rows = Array.isArray(values[section.table.key]) ? values[section.table.key] as DigitalRow[] : [];
        const active = rows.filter(isActiveRow);
        if (active.length < (section.table.minRows ?? 0)) missing.push(`${section.table.label}: al menos ${section.table.minRows} fila(s)`);
        active.forEach((row, index) => {
            for (const column of section.table!.columns) {
                if (column.required && !str(row[column.key])) missing.push(`${column.label} (fila ${index + 1} de ${section.table!.label})`);
            }
        });
    }
    return missing;
}

function closeBlockers(rac: RacSummary, values: DigitalValues, template: DigitalTemplate): string[] {
    const blockers: string[] = [];
    const pending = rac.actions.filter(action => action.state !== 'done').length;
    if (pending) blockers.push(`Registrar la fecha real de ${pending} acción${pending === 1 ? '' : 'es'}.`);
    if (rac.implementacion !== 'Sí') blockers.push('Verificar la implementación con resultado «Sí».');
    if (!['Sí', 'No'].includes(rac.eficacia)) blockers.push('Verificar la eficacia con resultado «Sí» o «No».');
    else if (!str(values['firma-verificacion-eficacia'])) blockers.push('Firma de la verificación de eficacia.');
    const signatures = new Set(['firma-originador', 'firma-asignado']);
    if (!str(values['firma-originador'])) blockers.push(`Firma del originador (${rac.originador || 'sin nombre'}): la registra esa persona desde esta pantalla.`);
    if (!str(values['firma-asignado'])) blockers.push(`Firma del asignado (${rac.asignado || 'sin nombre'}): la registra esa persona desde esta pantalla.`);
    const labels = new Set(template.sections.flatMap(section => (section.fields || []).filter(field => signatures.has(field.key)).map(field => field.label)));
    for (const label of missingRequired(template, values)) if (!labels.has(label)) blockers.push(`Formato: completa ${label}.`);
    return blockers;
}

async function racDocumentIds() {
    const found = await findRacDocument();
    return { ...found, idSet: new Set(found.ids) };
}

// ------------------------------------------------------------ consultas ----

export async function listRacsAction(): Promise<Result<RacListData>> {
    try {
        const { session, access } = await requireRac();
        const today = todayIso();
        const [{ current, ids }, log] = await Promise.all([findRacDocument(), findRacLogDocument()]);
        const entries = await loadRacEntries(ids);
        const name = userName(session);
        const racs = entries.map(entry => deriveRac(entry, today)).map(rac => ({ ...rac, mine: isInvolved(name, rac) }))
            .sort((a, b) => a.numero.localeCompare(b.numero, 'es', { numeric: true }));
        let cuts: RacCut[] = [];
        if (log.ids.length) {
            const { data, error } = await getServerSupabase().from('document_entries').select('id,document_id,folio,status,updated_at,values')
                .in('document_id', log.ids).order('updated_at', { ascending: false }).limit(10);
            if (error) throw new Error(`No se pudieron consultar los cortes: ${error.message}`);
            cuts = (data || []).map(row => ({ id: row.id, documentId: row.document_id, folio: row.folio, status: row.status,
                updatedAt: row.updated_at, fechaCorte: str((row.values as DigitalValues)?.['fecha-corte']) }));
        }
        return { ok: true, data: { racs, racDocumentId: current?.id ?? null, logDocumentId: log.current?.id ?? null, cuts, access, today, userName: name } };
    } catch (error) { return fail(error); }
}

export async function getRacAction(entryId: string): Promise<Result<RacDetailData>> {
    try {
        const { session, access } = await requireRac();
        assertDigitalId(entryId, 'RAC');
        const { current, idSet } = await racDocumentIds();
        const entry = await loadRacEntry(entryId);
        if (!entry || !idSet.has(entry.document_id)) throw new Error('La RAC no existe.');
        const today = todayIso();
        const name = userName(session);
        const rac = { ...deriveRac(entry, today), mine: false };
        rac.mine = isInvolved(name, rac);
        const values = entry.values || {};
        const text: Record<string, string> = {};
        for (const [key, value] of Object.entries(values)) if (!key.startsWith('firma-') && !Array.isArray(value)) text[key] = str(value);
        const { data: versions, error } = await getServerSupabase().from('document_entry_versions')
            .select('revision,created_at,created_by_name,status,values').eq('entry_id', entryId).order('revision');
        if (error) throw new Error(`No se pudo consultar el historial: ${error.message}`);
        const timeline: RacTimelineItem[] = (versions || []).map((version, index, list) => ({
            revision: version.revision, at: version.created_at, by: version.created_by_name, status: version.status,
            changes: describeRacChanges(index ? list[index - 1].values as DigitalValues : null, version.values as DigitalValues,
                index ? list[index - 1].status : null, version.status),
        })).reverse();
        const open = entry.status === 'draft';
        const isAssigned = nameMatches(name, rac.asignado);
        // Un borrador con los mismos campos pasa solo a la revisión vigente del
        // formato al guardar; sólo se bloquea si los campos cambiaron.
        const templateStale = !current || current.id !== entry.document_id ||
            ((current.version !== entry.template_version || current.revision !== entry.template_revision) &&
                !sameCaptureShape(entry.template_snapshot as DigitalTemplate, current.template));
        const template = (entry.template_snapshot || current?.template) as DigitalTemplate;
        return { ok: true, data: {
            rac, text, timeline, access, today, userName: name, racDocumentId: current?.id ?? null, templateStale,
            signed: {
                originador: !!str(values['firma-originador']), asignado: !!str(values['firma-asignado']),
                implementacion: !!str(values['firma-verificacion-implementacion']), eficacia: !!str(values['firma-verificacion-eficacia']),
                cierre: !!str(values['firma-cierre']),
            },
            allowed: {
                progressRows: open ? rac.actions.filter(action => access.edit || isAssigned || nameMatches(name, action.responsable)).map(action => `${action.table}:${action.index}`) : [],
                analysis: open && (access.edit || isAssigned),
                signOriginador: open && !str(values['firma-originador']) && nameMatches(name, rac.originador),
                signAsignado: open && !str(values['firma-asignado']) && isAssigned,
                verify: open && access.complete,
                close: open && access.complete,
            },
            closeBlockers: open ? closeBlockers(rac, values, template) : [],
        } };
    } catch (error) { return fail(error); }
}

// ------------------------------------------------------------- cambios ----

type MutationContext = { session: Session; access: RacAccess; rac: RacSummary; today: string; name: string };

async function mutateRac(entryId: string, expectedRevision: number,
    mutate: (values: DigitalValues, context: MutationContext) => DigitalValues, status: 'draft' | 'finalized' = 'draft'): Promise<{ revision: number }> {
    const { session, access } = await requireRac();
    assertDigitalId(entryId, 'RAC');
    if (!Number.isInteger(expectedRevision) || expectedRevision < 1) throw new Error('Actualiza la RAC antes de guardar.');
    const { idSet } = await racDocumentIds();
    const entry = await loadRacEntry(entryId);
    if (!entry || !idSet.has(entry.document_id)) throw new Error('La RAC no existe.');
    if (entry.status === 'finalized') throw new Error('La RAC ya está cerrada y su registro no se puede modificar.');
    if (entry.revision !== expectedRevision) throw new Error('Otra persona guardó cambios en esta RAC. Actualiza la pantalla antes de guardar.');
    const today = todayIso();
    const rac = deriveRac(entry, today);
    const values = mutate(structuredClone(entry.values || {}), { session, access, rac, today, name: userName(session) });
    // Sin versión esperada del formato: si ISO-F-08 tiene una revisión nueva con
    // los mismos campos, persistDigitalEntry pasa el borrador a esa revisión.
    const saved = await persistDigitalEntry(session, {
        documentId: entry.document_id, entryId, expectedRevision, values, status,
    }, true);
    revalidatePath('/corrective-actions');
    revalidatePath(`/corrective-actions/${entryId}`);
    return { revision: saved.revision };
}

function tableRows(values: DigitalValues, table: ActionTable): DigitalRow[] {
    return Array.isArray(values[table]) ? values[table] as DigitalRow[] : [];
}

export async function registerActionProgressAction(input: {
    entryId: string; expectedRevision: number; table: ActionTable; index: number; fechaReal: string; evidencia: string; signature?: string;
}): Promise<Result<{ revision: number }>> {
    try {
        if (!ACTION_TABLES.includes(input?.table)) throw new Error('Tabla de acciones no válida.');
        const result = await mutateRac(input.entryId, input.expectedRevision, (values, { access, rac, today, name }) => {
            const rows = tableRows(values, input.table);
            const row = Number.isInteger(input.index) ? rows[input.index] : undefined;
            if (!row || !isActiveRow(row)) throw new Error('La acción no existe en esta RAC.');
            const isResponsible = nameMatches(name, str(row.responsable));
            if (!access.edit && !isResponsible && !nameMatches(name, rac.asignado)) {
                throw new Error('Sólo el responsable de la acción, el asignado de la RAC o quien tenga permiso de registrar avance puede actualizarla.');
            }
            const fechaReal = cleanDate(input.fechaReal, 'La fecha real', today, { past: true });
            const evidencia = cleanText(input.evidencia, 'Evidencia', 20_000, !!fechaReal);
            const signature = cleanSignature(input.signature, 'Firma del responsable', false);
            if (signature && !isResponsible) throw new Error('Sólo el responsable de la acción puede firmarla.');
            rows[input.index] = { ...row, 'fecha-real': fechaReal, evidencia, ...(signature ? { 'firma-responsable': signature } : {}) };
            return { ...values, [input.table]: rows };
        });
        return { ok: true, data: result };
    } catch (error) { return fail(error); }
}

export async function submitAnalysisAction(input: {
    entryId: string; expectedRevision: number; metodo: string; causa: string;
    newActions: { table: ActionTable; descripcion: string; responsable: string; fechaCompromiso: string }[];
}): Promise<Result<{ revision: number }>> {
    try {
        const result = await mutateRac(input.entryId, input.expectedRevision, (values, { access, rac, today, name }) => {
            if (!access.edit && !nameMatches(name, rac.asignado)) throw new Error('Sólo el asignado de la RAC o quien tenga permiso de registrar avance puede capturar el análisis.');
            const metodo = cleanText(input.metodo, 'Método de análisis', 4000);
            const causa = cleanText(input.causa, 'Causa raíz', 20_000, true);
            const additions = Array.isArray(input.newActions) ? input.newActions : [];
            if (additions.length > 20) throw new Error('Agrega como máximo 20 acciones a la vez.');
            const next: DigitalValues = { ...values, 'metodo-causa': metodo, 'causa-raiz': causa };
            if (!str(values['fecha-real-analisis'])) next['fecha-real-analisis'] = today;
            for (const table of ACTION_TABLES) {
                const added = additions.filter(item => item?.table === table).map(item => ({
                    descripcion: cleanText(item.descripcion, 'Descripción de la acción', 20_000, true),
                    responsable: cleanText(item.responsable, 'Responsable de la acción', 4000, true),
                    'fecha-compromiso': cleanDate(item.fechaCompromiso, 'Fecha compromiso', today, { required: true }),
                    'fecha-real': '', 'firma-responsable': '', evidencia: '',
                }));
                if (additions.some(item => !ACTION_TABLES.includes(item?.table))) throw new Error('Tipo de acción no válido.');
                if (added.length) next[table] = [...tableRows(values, table).filter(isActiveRow), ...added];
            }
            const correctives = tableRows(next, 'acciones-correctivas').filter(isActiveRow);
            if (!correctives.length) throw new Error('Agrega al menos una acción correctiva para eliminar la causa raíz.');
            return next;
        });
        return { ok: true, data: result };
    } catch (error) { return fail(error); }
}

export async function signRacAction(input: { entryId: string; expectedRevision: number; role: 'originador' | 'asignado'; signature: string }): Promise<Result<{ revision: number }>> {
    try {
        if (!['originador', 'asignado'].includes(input?.role)) throw new Error('Firma no válida.');
        const result = await mutateRac(input.entryId, input.expectedRevision, (values, { name }) => {
            const key = input.role === 'originador' ? 'firma-originador' : 'firma-asignado';
            if (!nameMatches(name, str(values[input.role]))) throw new Error(`Sólo ${str(values[input.role]) || 'la persona indicada en la RAC'} puede registrar esta firma.`);
            if (str(values[key])) throw new Error('Esta firma ya está registrada.');
            return { ...values, [key]: cleanSignature(input.signature, 'La firma', true) };
        });
        return { ok: true, data: result };
    } catch (error) { return fail(error); }
}

export async function verifyImplementationAction(input: {
    entryId: string; expectedRevision: number; resultado: 'Sí' | 'No' | 'Pendiente'; comentarios: string; fecha: string; signature?: string;
}): Promise<Result<{ revision: number }>> {
    try {
        if (!['Sí', 'No', 'Pendiente'].includes(input?.resultado)) throw new Error('Selecciona el resultado de la verificación.');
        const result = await mutateRac(input.entryId, input.expectedRevision, (values, { access, rac, today, name }) => {
            if (!access.complete) throw new Error('No tienes permiso para verificar acciones correctivas.');
            const decided = input.resultado !== 'Pendiente';
            if (input.resultado === 'Sí' && rac.actions.some(action => action.state !== 'done')) {
                throw new Error('Registra la fecha real y la evidencia de todas las acciones antes de verificar la implementación.');
            }
            return {
                ...values, 'acciones-implementadas': input.resultado,
                'comentarios-implementacion': cleanText(input.comentarios, 'Comentarios de implementación', 20_000, decided),
                'verificador-implementacion': name,
                'fecha-verificacion-implementacion': cleanDate(input.fecha, 'La fecha de verificación', today, { required: decided, past: true }),
                'firma-verificacion-implementacion': cleanSignature(input.signature, 'Firma de verificación', decided) || (decided ? '' : str(values['firma-verificacion-implementacion'])),
            };
        });
        return { ok: true, data: result };
    } catch (error) { return fail(error); }
}

export async function verifyEffectivenessAction(input: {
    entryId: string; expectedRevision: number; resultado: 'Sí' | 'No' | 'Pendiente'; comentarios: string; fecha: string; signature?: string;
}): Promise<Result<{ revision: number }>> {
    try {
        if (!['Sí', 'No', 'Pendiente'].includes(input?.resultado)) throw new Error('Selecciona el resultado de la verificación.');
        const result = await mutateRac(input.entryId, input.expectedRevision, (values, { access, rac, today, name }) => {
            if (!access.complete) throw new Error('No tienes permiso para verificar acciones correctivas.');
            const decided = input.resultado !== 'Pendiente';
            if (decided && rac.implementacion !== 'Sí') throw new Error('Primero verifica la implementación de las acciones.');
            return {
                ...values, 'acciones-efectivas': input.resultado,
                'comentarios-eficacia': cleanText(input.comentarios, 'Comentarios y evidencia de eficacia', 20_000, decided),
                'verificador-eficacia': name,
                // Mientras la eficacia está pendiente, la fecha es la programada.
                'fecha-verificacion-eficacia': cleanDate(input.fecha, decided ? 'La fecha de verificación' : 'La fecha programada', today, { required: decided, past: decided }),
                'firma-verificacion-eficacia': decided ? cleanSignature(input.signature, 'Firma de verificación', true) : str(values['firma-verificacion-eficacia']),
            };
        });
        return { ok: true, data: result };
    } catch (error) { return fail(error); }
}

export async function closeRacAction(input: { entryId: string; expectedRevision: number; comentariosGenerales: string; signature: string }): Promise<Result<{ revision: number }>> {
    try {
        const result = await mutateRac(input.entryId, input.expectedRevision, (values, { access, rac, today, name }) => {
            if (!access.complete) throw new Error('No tienes permiso para cerrar acciones correctivas.');
            const next: DigitalValues = {
                ...values, 'fecha-cierre': today, 'coordinador-iso': name, 'firma-cierre': cleanSignature(input.signature, 'Firma de cierre', true),
                'comentarios-generales': cleanText(input.comentariosGenerales, 'Comentarios generales', 20_000) || str(values['comentarios-generales']),
            };
            const pendingActions = rac.actions.filter(action => action.state !== 'done').length;
            if (pendingActions) throw new Error(`Faltan ${pendingActions} acción(es) por implementar.`);
            if (rac.implementacion !== 'Sí') throw new Error('Verifica la implementación antes de cerrar.');
            if (!['Sí', 'No'].includes(rac.eficacia) || !str(values['firma-verificacion-eficacia'])) throw new Error('Verifica y firma la eficacia antes de cerrar.');
            if (!str(values['firma-originador']) || !str(values['firma-asignado'])) throw new Error('Faltan las firmas del originador o del asignado.');
            return next;
        }, 'finalized');
        return { ok: true, data: result };
    } catch (error) { return fail(error); }
}

// -------------------------------------------------- corte ISO-F-18 ----

const LOG_ORIGINS = ['Auditoría interna', 'Auditoría externa', 'Queja de cliente', 'Producto o servicio no conforme', 'Proveedor', 'Revisión por la Dirección', 'Otro'];
const LOG_CLASSES = ['No conformidad mayor', 'No conformidad menor', 'Observación', 'Oportunidad de mejora', 'No conformidad operativa'];

function brief(text: string, max = 280): string {
    if (text.length <= max) return text;
    const cut = text.slice(0, max);
    const stop = cut.lastIndexOf('. ');
    return (stop > max * 0.5 ? cut.slice(0, stop + 1) : `${cut.trimEnd()}…`);
}

export async function generateLogCutAction(): Promise<Result<{ id: string; documentId: string; folio: string }>> {
    try {
        const { session, access } = await requireRac();
        if (!access.create) throw new Error('No tienes permiso para generar el corte de la bitácora.');
        const log = await findRacLogDocument();
        if (!log.current) throw new Error('No existe el formato ISO-F-18 vigente en Documentos.');
        const { ids } = await findRacDocument();
        const today = todayIso();
        const racs = (await loadRacEntries(ids)).map(entry => deriveRac(entry, today))
            .sort((a, b) => a.numero.localeCompare(b.numero, 'es', { numeric: true }));
        if (!racs.length) throw new Error('No hay RAC registradas para el corte.');
        const template = log.current.template;
        const keys = new Set(template.sections.flatMap(section => [...(section.fields || []).map(field => field.key), ...(section.table ? [section.table.key] : [])]));
        const columnKeys = new Set(template.sections.find(section => section.table?.key === 'registro')?.table?.columns.map(column => column.key) || []);
        if (!keys.has('registro') || !columnKeys.has('rac')) throw new Error('El formato ISO-F-18 cambió y ya no tiene el registro de RAC esperado.');
        const count = (stages: string[]) => racs.filter(rac => stages.includes(rac.stage)).length;
        const open = racs.filter(rac => OPEN_STAGES.includes(rac.stage));
        const overdue = open.filter(rac => rac.overdueCount > 0);
        const registro = racs.map(rac => {
            const origen = LOG_ORIGINS.includes(rac.origen) ? rac.origen : 'Otro';
            const clasificacion = LOG_CLASSES.includes(rac.categoria) ? rac.categoria : 'No conformidad operativa';
            const notes = [
                rac.actions.length ? `Acciones con fecha real: ${rac.actionsDone} de ${rac.actions.length}.` : 'Sin acciones registradas.',
                rac.overdueCount ? `Vencidas: ${rac.overdueCount}.` : '',
                rac.nextDue && OPEN_STAGES.includes(rac.stage) ? `Próximo: ${rac.nextDue.label.toLowerCase()} el ${formatDate(rac.nextDue.date)}.` : '',
                origen === 'Otro' && rac.origen ? `Origen en la RAC: ${rac.origen}.` : '',
            ].filter(Boolean).join(' ');
            const row: DigitalRow = {
                rac: rac.numero, 'fecha-apertura': isIsoDate(rac.fechaApertura) ? rac.fechaApertura : '', origen, proceso: rac.proceso, clasificacion,
                requisito: rac.requisito, descripcion: brief(rac.descripcion), responsable: rac.asignado,
                'fecha-analisis': isIsoDate(rac.fechaObjetivoAnalisis) ? rac.fechaObjetivoAnalisis : '',
                'fecha-compromiso': rac.fechaCompromisoFinal, avance: RAC_STAGE_LABEL[rac.stage],
                'fecha-eficacia': isIsoDate(rac.fechaEficacia) ? rac.fechaEficacia : '', 'fecha-cierre': isIsoDate(rac.fechaCierre) ? rac.fechaCierre : '',
                comentarios: notes,
            };
            return Object.fromEntries(Object.entries(row).filter(([key]) => columnKeys.has(key)));
        });
        const summary: DigitalValues = {
            coordinador: userName(session), 'fecha-corte': today,
            'origen-general': 'Todas las RAC registradas en ISO-F-08 (corte generado desde el seguimiento de acciones correctivas del ERP).',
            registro, total: racs.length, abiertas: open.length, implementadas: count(['implemented']),
            cerradas: count(['closed_effective', 'closed_ineffective']), vencidas: overdue.length,
            analisis: [
                `Corte generado el ${formatDate(today)} con ${racs.length} RAC: ${count(['analysis'])} con análisis pendiente, ${count(['in_progress'])} con acciones en proceso, ${count(['implemented'])} con eficacia pendiente y ${count(['closed_effective', 'closed_ineffective'])} cerradas.`,
                overdue.length ? `Con alguna fecha vencida: ${overdue.map(rac => rac.numero).join(', ')}.` : 'Ninguna RAC abierta tiene fechas vencidas.',
                'Coordinación ISO completa las decisiones del corte antes de firmar la revisión.',
            ].join(' '),
        };
        const values: DigitalValues = initialDigitalValues(template);
        for (const [key, value] of Object.entries(summary)) if (keys.has(key)) values[key] = value;
        const saved = await persistDigitalEntry(session, {
            documentId: log.current.id, expectedTemplateVersion: log.current.version, expectedTemplateRevision: log.current.revision,
            values, status: 'draft',
        }, false);
        const { data } = await getServerSupabase().from('document_entries').select('folio').eq('id', saved.id).maybeSingle();
        revalidatePath('/corrective-actions');
        return { ok: true, data: { id: saved.id, documentId: log.current.id, folio: data?.folio || '' } };
    } catch (error) { return fail(error); }
}

// ------------------------------------------------------------------ PDF ----

/** PDF archivado de la revisión vigente de la RAC (o de la indicada). */
export async function getRacPdfAction(entryId: string, revision?: number, download = false): Promise<Result<string>> {
    try {
        await requireRac();
        assertDigitalId(entryId, 'RAC');
        if (revision !== undefined && (!Number.isInteger(revision) || revision < 1)) throw new Error('Revisión no válida.');
        const { idSet } = await racDocumentIds();
        const entry = await loadRacEntry(entryId);
        if (!entry || !idSet.has(entry.document_id)) throw new Error('La RAC no existe.');
        const { data, error } = await getServerSupabase().from('document_entry_versions').select('pdf_path,revision')
            .eq('entry_id', entryId).eq('revision', revision ?? entry.revision).maybeSingle();
        if (error || !data) throw new Error('No se encontró el PDF de esta revisión.');
        return { ok: true, data: await signDigitalPdf(data.pdf_path, `${entry.folio.replaceAll('/', '-')}_r${data.revision}.pdf`, download) };
    } catch (error) { return fail(error); }
}
