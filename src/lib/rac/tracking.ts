// ===========================================================================
// Seguimiento de RAC (ISO-F-08): reglas puras, sin acceso a la base.
//
// La RAC vive como captura del formato ISO-F-08 en Documentos. Este módulo
// deriva de sus valores la etapa, las fechas límite y el avance, para que el
// tablero y los avisos usen el mismo criterio que la bitácora ISO-F-18.
// ===========================================================================

import type { DigitalRow, DigitalValues } from '@/lib/documents/schema';

export const RAC_SOURCE_KEY = 'requisicion-accion-correctiva';
export const RAC_LOG_SOURCE_KEY = 'seguimiento-acciones-correctivas';
/** Días antes de la fecha límite en que una acción se marca «por vencer». */
export const DUE_SOON_DAYS = 7;

export type RacStage = 'analysis' | 'in_progress' | 'implemented' | 'closed_effective' | 'closed_ineffective';

/** Coinciden con las opciones de «Avance» de la bitácora ISO-F-18. */
export const RAC_STAGE_LABEL: Record<RacStage, string> = {
    analysis: 'Abierta: análisis pendiente',
    in_progress: 'Abierta: acciones en proceso',
    implemented: 'Implementada: eficacia pendiente',
    closed_effective: 'Cerrada eficaz',
    closed_ineffective: 'Cerrada no eficaz: nueva RAC',
};

export const RAC_STAGE_SHORT: Record<RacStage, string> = {
    analysis: 'Análisis pendiente',
    in_progress: 'Acciones en proceso',
    implemented: 'Eficacia pendiente',
    closed_effective: 'Cerrada eficaz',
    closed_ineffective: 'Cerrada no eficaz',
};

export const OPEN_STAGES: RacStage[] = ['analysis', 'in_progress', 'implemented'];

export type ActionTable = 'correcciones' | 'acciones-correctivas';
export const ACTION_TABLES: ActionTable[] = ['correcciones', 'acciones-correctivas'];
export const ACTION_TABLE_LABEL: Record<ActionTable, string> = { correcciones: 'Corrección', 'acciones-correctivas': 'Acción correctiva' };

export type DueState = 'overdue' | 'due_soon' | 'on_time';
export type ActionState = DueState | 'done' | 'no_date';

export type RacAction = {
    table: ActionTable;
    /** Índice de la fila en la tabla de la captura (incluye filas vacías). */
    index: number;
    /** Número visible: posición entre las filas con datos. */
    number: number;
    descripcion: string;
    responsable: string;
    fechaCompromiso: string;
    fechaReal: string;
    evidencia: string;
    firmado: boolean;
    state: ActionState;
};

export type RacDue = {
    kind: 'analysis' | 'action' | 'effectiveness';
    label: string;
    date: string;
    state: DueState;
    responsable: string;
    table?: ActionTable;
    index?: number;
};

export type RacEntryInput = {
    id: string;
    document_id: string;
    folio: string;
    revision: number;
    status: 'draft' | 'finalized';
    values: DigitalValues;
    created_at: string;
    updated_at: string;
    created_by_name: string;
    updated_by_name?: string | null;
};

export type RacSummary = {
    entryId: string;
    documentId: string;
    folio: string;
    entryRevision: number;
    entryStatus: 'draft' | 'finalized';
    numero: string;
    proceso: string;
    area: string;
    asignado: string;
    originador: string;
    origen: string;
    categoria: string;
    requisito: string;
    descripcion: string;
    fechaApertura: string;
    fechaObjetivoAnalisis: string;
    fechaRealAnalisis: string;
    fechaCompromisoFinal: string;
    fechaEficacia: string;
    fechaCierre: string;
    implementacion: string;
    eficacia: string;
    stage: RacStage;
    actions: RacAction[];
    actionsDone: number;
    dues: RacDue[];
    nextDue: RacDue | null;
    overdueCount: number;
    dueSoonCount: number;
    responsables: string[];
    updatedAt: string;
    updatedByName: string;
};

// --------------------------------------------------------------- fechas ----

/** Fecha de hoy (YYYY-MM-DD) en la zona horaria de la planta. */
export function todayIso(now = new Date()): string {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chihuahua', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

export function addDays(iso: string, days: number): string {
    const date = new Date(`${iso}T12:00:00Z`);
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
}

export function isIsoDate(value: unknown): value is string {
    return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
}

export function formatDate(iso: string | null | undefined): string {
    if (!iso || !isIsoDate(iso)) return iso || '';
    const [y, m, d] = iso.split('-');
    return `${d}/${m}/${y}`;
}

export function dueState(date: string, today: string): DueState {
    if (date < today) return 'overdue';
    if (date <= addDays(today, DUE_SOON_DAYS)) return 'due_soon';
    return 'on_time';
}

/** Lee «Verificación…: dd/mm/aaaa» de los comentarios de eficacia. */
export function scheduledVerificationDate(text: string): string {
    const match = /verificaci[oó]n[^:\n]{0,40}:\s*(\d{1,2})\/(\d{1,2})\/(\d{4})/i.exec(text);
    if (!match) return '';
    const iso = `${match[3]}-${match[2].padStart(2, '0')}-${match[1].padStart(2, '0')}`;
    return isIsoDate(iso) ? iso : '';
}

// -------------------------------------------------------------- nombres ----

const NAME_STOPWORDS = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'e', 'ing', 'lic', 'sr', 'sra', 'mtro', 'dr']);

export function normalizeText(value: string): string {
    return value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

function nameTokens(value: string): string[] {
    return normalizeText(value).split(' ').filter(token => token.length > 1 && !NAME_STOPWORDS.has(token));
}

/**
 * ¿El texto de un campo «Responsable» menciona a esta persona? Se exige que
 * aparezcan al menos dos palabras de su nombre (o la única que tenga), para
 * que «Cortez» no confunda a dos personas con el mismo apellido.
 */
export function nameMatches(fullName: string | null | undefined, text: string | null | undefined): boolean {
    if (!fullName || !text) return false;
    const person = nameTokens(fullName);
    if (!person.length) return false;
    const words = new Set(nameTokens(text));
    const hits = person.filter(token => words.has(token)).length;
    return hits >= Math.min(2, person.length);
}

// ------------------------------------------------------------ derivación ----

const str = (value: unknown): string => (value == null || typeof value === 'object' ? '' : String(value).trim());

export function isActiveRow(row: DigitalRow): boolean {
    return Object.values(row).some(value => value !== false && value != null && String(value).trim() !== '');
}

export function racActions(values: DigitalValues, today: string): RacAction[] {
    const out: RacAction[] = [];
    for (const table of ACTION_TABLES) {
        const rows = Array.isArray(values[table]) ? values[table] as DigitalRow[] : [];
        let number = 0;
        rows.forEach((row, index) => {
            if (!isActiveRow(row)) return;
            number += 1;
            const fechaCompromiso = str(row['fecha-compromiso']);
            const fechaReal = str(row['fecha-real']);
            const state: ActionState = fechaReal ? 'done' : isIsoDate(fechaCompromiso) ? dueState(fechaCompromiso, today) : 'no_date';
            out.push({
                table, index, number, descripcion: str(row.descripcion), responsable: str(row.responsable),
                fechaCompromiso, fechaReal, evidencia: str(row.evidencia), firmado: !!str(row['firma-responsable']), state,
            });
        });
    }
    return out;
}

export function racStage(status: 'draft' | 'finalized', values: DigitalValues, actions: RacAction[]): RacStage {
    if (status === 'finalized') return str(values['acciones-efectivas']) === 'No' ? 'closed_ineffective' : 'closed_effective';
    const correctives = actions.filter(action => action.table === 'acciones-correctivas');
    if (!str(values['causa-raiz']) || correctives.length === 0) return 'analysis';
    if (str(values['acciones-implementadas']) === 'Sí' || actions.every(action => action.state === 'done')) return 'implemented';
    return 'in_progress';
}

/** Fecha programada (o real) de la verificación de eficacia. */
export function effectivenessDate(values: DigitalValues): string {
    const explicit = str(values['fecha-verificacion-eficacia']);
    if (isIsoDate(explicit)) return explicit;
    return scheduledVerificationDate(str(values['comentarios-eficacia']));
}

export function deriveRac(entry: RacEntryInput, today: string): RacSummary {
    const values = entry.values || {};
    const actions = racActions(values, today);
    const stage = racStage(entry.status, values, actions);
    const open = OPEN_STAGES.includes(stage);
    const asignado = str(values.asignado);
    const dues: RacDue[] = [];
    if (open && !str(values['fecha-real-analisis']) && (stage === 'analysis') && isIsoDate(str(values['fecha-objetivo-analisis']))) {
        const date = str(values['fecha-objetivo-analisis']);
        dues.push({ kind: 'analysis', label: 'Entrega del análisis de causa raíz y plan de acción', date, state: dueState(date, today), responsable: asignado });
    }
    if (open) for (const action of actions) {
        if (action.state === 'done' || action.state === 'no_date') continue;
        dues.push({ kind: 'action', label: `${ACTION_TABLE_LABEL[action.table]} ${action.number}`, date: action.fechaCompromiso,
            state: action.state, responsable: action.responsable, table: action.table, index: action.index });
    }
    const fechaEficacia = effectivenessDate(values);
    if (stage === 'implemented' && fechaEficacia && !['Sí', 'No'].includes(str(values['acciones-efectivas']))) {
        dues.push({ kind: 'effectiveness', label: 'Verificación de eficacia', date: fechaEficacia, state: dueState(fechaEficacia, today),
            responsable: str(values['verificador-eficacia']) || str(values['coordinador-iso']) });
    }
    dues.sort((a, b) => a.date.localeCompare(b.date));
    const correctiveDates = actions.filter(a => a.table === 'acciones-correctivas').map(a => a.fechaCompromiso).filter(isIsoDate).sort();
    const responsables = Array.from(new Set([asignado, ...actions.map(a => a.responsable)].filter(Boolean)));
    return {
        entryId: entry.id, documentId: entry.document_id, folio: entry.folio, entryRevision: entry.revision, entryStatus: entry.status,
        numero: str(values['numero-rac']) || entry.folio, proceso: str(values.proceso), area: str(values.area), asignado,
        originador: str(values.originador), origen: str(values.origen), categoria: str(values.categoria), requisito: str(values['requisito-iso']),
        descripcion: str(values['descripcion-hallazgo']), fechaApertura: str(values['fecha-originador']) || entry.created_at.slice(0, 10),
        fechaObjetivoAnalisis: str(values['fecha-objetivo-analisis']), fechaRealAnalisis: str(values['fecha-real-analisis']),
        fechaCompromisoFinal: correctiveDates[correctiveDates.length - 1] || '', fechaEficacia, fechaCierre: str(values['fecha-cierre']),
        implementacion: str(values['acciones-implementadas']) || 'Pendiente', eficacia: str(values['acciones-efectivas']) || 'Pendiente',
        stage, actions, actionsDone: actions.filter(a => a.state === 'done').length, dues, nextDue: dues[0] ?? null,
        overdueCount: dues.filter(d => d.state === 'overdue').length, dueSoonCount: dues.filter(d => d.state === 'due_soon').length,
        responsables, updatedAt: entry.updated_at, updatedByName: entry.updated_by_name || entry.created_by_name,
    };
}

/** ¿La persona participa en la RAC (asignada o responsable de alguna acción)? */
export function isInvolved(fullName: string, rac: RacSummary): boolean {
    return rac.responsables.some(text => nameMatches(fullName, text));
}

// -------------------------------------------------------- historial ----

const SIGNATURES: Array<[string, string]> = [
    ['firma-originador', 'Firmó el originador'],
    ['firma-asignado', 'Firmó el asignado'],
    ['firma-verificacion-implementacion', 'Firma de verificación de implementación'],
    ['firma-verificacion-eficacia', 'Firma de verificación de eficacia'],
    ['firma-cierre', 'Firma de cierre de Coordinación ISO'],
];

/** Describe en lenguaje llano qué cambió entre dos revisiones de la RAC. */
export function describeRacChanges(previous: DigitalValues | null, next: DigitalValues, previousStatus: string | null, nextStatus: string): string[] {
    if (!previous) return ['RAC registrada'];
    const changes: string[] = [];
    if (str(previous['causa-raiz']) !== str(next['causa-raiz']) || str(previous['metodo-causa']) !== str(next['metodo-causa'])) {
        changes.push('Análisis de causa raíz actualizado');
    }
    if (!str(previous['fecha-real-analisis']) && str(next['fecha-real-analisis'])) changes.push(`Análisis entregado el ${formatDate(str(next['fecha-real-analisis']))}`);
    for (const table of ACTION_TABLES) {
        const before = Array.isArray(previous[table]) ? previous[table] as DigitalRow[] : [];
        const after = Array.isArray(next[table]) ? next[table] as DigitalRow[] : [];
        let number = 0;
        after.forEach((row, index) => {
            if (!isActiveRow(row)) return;
            number += 1;
            const old = before[index];
            const label = `${ACTION_TABLE_LABEL[table]} ${number}`;
            if (!old || !isActiveRow(old)) { changes.push(`Se agregó ${label.toLowerCase()}: ${str(row.descripcion).slice(0, 120)}`); return; }
            if (str(old.descripcion) !== str(row.descripcion) || str(old.responsable) !== str(row.responsable) || str(old['fecha-compromiso']) !== str(row['fecha-compromiso'])) {
                changes.push(`${label}: se cambió el plan (${[str(row.responsable), formatDate(str(row['fecha-compromiso']))].filter(Boolean).join(', ')})`);
            }
            if (!str(old['fecha-real']) && str(row['fecha-real'])) changes.push(`${label} implementada el ${formatDate(str(row['fecha-real']))}`);
            else if (str(old['fecha-real']) && !str(row['fecha-real'])) changes.push(`${label}: se quitó la fecha real`);
            if (str(old.evidencia) !== str(row.evidencia)) changes.push(`${label}: evidencia actualizada`);
            if (!str(old['firma-responsable']) && str(row['firma-responsable'])) changes.push(`${label}: firmó el responsable`);
        });
    }
    if (str(previous['acciones-implementadas']) !== str(next['acciones-implementadas'])) changes.push(`Implementación verificada: ${str(next['acciones-implementadas']) || 'sin dato'}`);
    if (str(previous['acciones-efectivas']) !== str(next['acciones-efectivas'])) changes.push(`Eficacia verificada: ${str(next['acciones-efectivas']) || 'sin dato'}`);
    else if (str(previous['comentarios-eficacia']) !== str(next['comentarios-eficacia'])) changes.push('Comentarios de eficacia actualizados');
    if (str(previous['fecha-verificacion-eficacia']) !== str(next['fecha-verificacion-eficacia']) && str(next['fecha-verificacion-eficacia'])) {
        changes.push(`Fecha de verificación de eficacia: ${formatDate(str(next['fecha-verificacion-eficacia']))}`);
    }
    for (const [key, label] of SIGNATURES) if (!str(previous[key]) && str(next[key])) changes.push(label);
    if (previousStatus !== 'finalized' && nextStatus === 'finalized') changes.push(`RAC cerrada el ${formatDate(str(next['fecha-cierre'])) || 'día del guardado'}`);
    if (!changes.length) changes.push('Datos de la RAC actualizados');
    return changes;
}
