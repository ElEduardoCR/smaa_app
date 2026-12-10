// ===========================================================================
// Analítica del SGC: seguimiento de las partes interesadas (ISO 9001, 4.2).
//
// Cálculo puro, sin acceso a la base: recibe las filas del ERP ya leídas y
// devuelve cada indicador por periodo (año y trimestres) con su evidencia.
// Las partes interesadas y su texto de seguimiento salen de la captura más
// reciente de ISO-F-19, así que la pantalla cambia cuando cambia la matriz.
// ===========================================================================

import type { DigitalRow, DigitalValues } from '@/lib/documents/schema';
import { OPEN_STAGES, RAC_STAGE_SHORT, deriveRac, nameMatches, normalizeText, type RacEntryInput } from '@/lib/rac/tracking';

export const PLANT_TZ = 'America/Chihuahua';

// ---------------------------------------------------------------- periodos ----

export type PeriodKey = 'year' | 'q1' | 'q2' | 'q3' | 'q4';
export const PERIOD_KEYS: PeriodKey[] = ['year', 'q1', 'q2', 'q3', 'q4'];
export const QUARTER_KEYS: PeriodKey[] = ['q1', 'q2', 'q3', 'q4'];
export const PERIOD_LABEL: Record<PeriodKey, string> = {
    year: 'Año completo', q1: '1.er trimestre', q2: '2.º trimestre', q3: '3.er trimestre', q4: '4.º trimestre',
};
export const PERIOD_SHORT: Record<PeriodKey, string> = { year: 'Año', q1: 'T1', q2: 'T2', q3: 'T3', q4: 'T4' };

export type Range = { start: string; end: string };

export function periodRange(year: number, key: PeriodKey): Range {
    if (key === 'year') return { start: `${year}-01-01`, end: `${year}-12-31` };
    const q = Number(key.slice(1));
    const startMonth = (q - 1) * 3 + 1;
    const endMonth = startMonth + 2;
    const lastDay = new Date(Date.UTC(year, endMonth, 0)).getUTCDate();
    return { start: `${year}-${String(startMonth).padStart(2, '0')}-01`, end: `${year}-${String(endMonth).padStart(2, '0')}-${lastDay}` };
}

/** Del 1 de enero al cierre del periodo (para indicadores acumulados). */
function cumulativeRange(year: number, key: PeriodKey): Range {
    return { start: `${year}-01-01`, end: periodRange(year, key).end };
}

const inRange = (date: string, range: Range) => !!date && date >= range.start && date <= range.end;

export function quarterOf(date: string): PeriodKey | null {
    const month = Number(date.slice(5, 7));
    return month >= 1 && month <= 12 ? (`q${Math.ceil(month / 3)}` as PeriodKey) : null;
}

/** Fecha local de la planta (YYYY-MM-DD) de una marca de tiempo o una fecha. */
export function localDate(value: string | null | undefined): string {
    if (!value) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return new Intl.DateTimeFormat('en-CA', { timeZone: PLANT_TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

function addDays(iso: string, days: number): string {
    const date = new Date(`${iso}T12:00:00Z`);
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
}

// ------------------------------------------------------- partes interesadas ----

export type PartyKey = 'clientes-industriales' | 'clientes-institucionales' | 'proveedores' | 'personal' | 'direccion' | 'autoridades' | 'certificador';

const PARTY_PATTERNS: { key: PartyKey; test: RegExp }[] = [
    { key: 'clientes-institucionales', test: /institucional/ },
    { key: 'clientes-industriales', test: /cliente/ },
    { key: 'proveedores', test: /proveedor|subcontrat/ },
    { key: 'autoridades', test: /autoridad|gobierno/ },
    { key: 'certificador', test: /certificador|certificacion/ },
    { key: 'direccion', test: /direccion|socio|accionista/ },
    { key: 'personal', test: /personal|operador|trabajador|colaborador|empleado/ },
];

/** A qué grupo de indicadores corresponde una parte de la matriz, por su nombre. */
export function partyKeyOf(name: string): PartyKey | null {
    const text = normalizeText(name);
    return PARTY_PATTERNS.find(pattern => pattern.test.test(text))?.key ?? null;
}

/** «… Responsables: A y B.» → «A y B». */
export function responsiblesOf(seguimiento: string): string {
    const match = /responsables?\s*:\s*([^]*?)\.?\s*$/i.exec(seguimiento);
    return match ? match[1].trim() : '';
}

// --------------------------------------------------------------- resultado ----

export type Status = 'cumple' | 'no_cumple' | 'informativo' | 'sin_datos' | 'sin_fuente';
export const STATUS_LABEL: Record<Status, string> = {
    cumple: 'Cumple', no_cumple: 'No cumple', informativo: 'Informativo', sin_datos: 'Sin datos', sin_fuente: 'Sin registro en el ERP',
};

export type Measure = { value: number | null; display: string; status: Status; detail: string };
export type Evidence = { date: string; reference: string; description: string; value: string; result: string; href?: string };
export type IndicatorMode = 'period' | 'cumulative' | 'snapshot';

export type Indicator = {
    key: string;
    name: string;
    parties: PartyKey[];
    meta: string;
    frequency: string;
    source: string;
    href: string | null;
    mode: IndicatorMode;
    unit: '%' | 'h' | 'n';
    periods: Record<PeriodKey, Measure>;
    evidence: Evidence[];
    note: string;
    responsible: string;
};

export type PartyRow = {
    key: PartyKey | null;
    parte: string;
    necesidades: string;
    requisito: string;
    atencion: string;
    seguimiento: string;
    responsables: string;
};

export type MatrixInfo = { entryId: string; documentId: string; folio: string; status: string; revision: number; updatedAt: string; updatedBy: string };

export type SgcAnalytics = {
    year: number;
    years: number[];
    today: string;
    generatedAt: string;
    matrix: MatrixInfo | null;
    parties: PartyRow[];
    indicators: Indicator[];
};

// ------------------------------------------------------------------ entrada ----

export type EntryRow = {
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

export type FormData = { documentId: string | null; template: unknown; entries: EntryRow[] };

export const FORM_KEYS = {
    matriz: 'matriz-contexto-riesgos',
    satisfaccion: 'encuesta-satisfaccion-cliente',
    evaluacionProveedores: 'evaluacion-proveedores-desempeno',
    verificacionSuministro: 'verificacion-suministro-externo',
    asistencia: 'lista-asistencia',
    ambiente: 'encuesta-ambiente-laboral',
    objetivos: 'objetivos-indicadores',
    presupuesto: 'planeacion-presupuesto',
    programaAuditorias: 'programa-auditorias-internas',
    rac: 'requisicion-accion-correctiva',
} as const;
export type FormKey = keyof typeof FORM_KEYS;

export type AnalyticsInput = {
    year: number;
    today: string;
    generatedAt: string;
    forms: Record<FormKey, FormData>;
    workOrders: { id: string; order_number: string | null; client_name: string | null; quotation_id: string | null; status: string | null; qc_released_at: string | null; cancelled_at: string | null }[];
    quotations: { id: string; quotation_number: string | null; delivery_date: string | null }[];
    deliveries: { id: string; delivery_number: string | null; work_order_id: string | null; stage: string | null; delivered_at: string | null; quantity: number | null; delivery_signature_url: string | null; evidence_photo_url: string | null; evidence_signed_url: string | null }[];
    deliveryPhotos: { delivery_id: string; kind: string | null }[];
    closures: { id: string; work_order_id: string; qc_status: string | null; qc_released_qty: number | null; qc_rejected_qty: number | null; qc_decided_at: string | null }[];
    warranty: { id: string; work_order_id: string; reopened_at: string | null; quantity: number | null; kind: string | null; reason: string | null }[];
    purchaseOrders: { id: string; po_number: string | null; supplier_id: string | null; status: string | null; created_at: string; is_active: boolean | null }[];
    suppliers: { id: string; name: string | null; business_name: string | null }[];
    employees: { id: string; full_name: string; role: string | null; is_active: boolean | null }[];
    documents: { id: string; folio: string; title: string; status: string }[];
};

// --------------------------------------------------------------- utilidades ----

const str = (value: unknown): string => (value == null || typeof value === 'object' ? '' : String(value).trim());
const num = (value: unknown): number => {
    const n = typeof value === 'number' ? value : parseFloat(str(value).replace(/[$,\s]/g, ''));
    return Number.isFinite(n) ? n : 0;
};
const rows = (values: DigitalValues | null | undefined, key: string): DigitalRow[] => {
    const value = values?.[key];
    return Array.isArray(value) ? value : [];
};
const pct = (part: number, total: number): number | null => (total > 0 ? (part / total) * 100 : null);
const round1 = (value: number) => Math.round(value * 10) / 10;
const fmtNumber = (value: number, digits = 1) => value.toLocaleString('es-MX', { maximumFractionDigits: digits });
export const fmtPct = (value: number | null) => (value == null ? '—' : `${fmtNumber(round1(value))} %`);
const fmtMoney = (value: number) => value.toLocaleString('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 });
const plural = (n: number, one: string, many: string) => `${fmtNumber(n, 0)} ${n === 1 ? one : many}`;

function judge(value: number | null, target: number, direction: 'min' | 'max'): Status {
    if (value == null) return 'sin_datos';
    return (direction === 'min' ? value >= target - 1e-9 : value <= target + 1e-9) ? 'cumple' : 'no_cumple';
}

const docHref = (documentId: string | null | undefined) => (documentId ? `/documents/${documentId}` : null);
const entryHref = (entry: EntryRow) => `/documents/${entry.document_id}?entry=${entry.id}`;
const entryDate = (entry: EntryRow, field: string) => localDate(str(entry.values?.[field])) || localDate(entry.created_at);
const entryState = (entry: EntryRow) => (entry.status === 'finalized' ? 'Finalizada' : 'Borrador');

/** La captura más reciente cuyo periodo mencione el año; si ninguna lo hace, la más reciente. */
function latestForYear(entries: EntryRow[], year: number, field: string): EntryRow | null {
    const sorted = [...entries].sort((a, b) => b.updated_at.localeCompare(a.updated_at));
    return sorted.find(entry => str(entry.values?.[field]).includes(String(year))) ?? sorted[0] ?? null;
}

type Builder = Omit<Indicator, 'periods' | 'evidence' | 'note' | 'responsible'>;

function perPeriod(fn: (key: PeriodKey) => Measure): Record<PeriodKey, Measure> {
    return Object.fromEntries(PERIOD_KEYS.map(key => [key, fn(key)])) as Record<PeriodKey, Measure>;
}

function same(measure: Measure): Record<PeriodKey, Measure> {
    return perPeriod(() => measure);
}

function noSource(base: Builder, detail: string, note: string): Indicator {
    return { ...base, periods: same({ value: null, display: '—', status: 'sin_fuente', detail }), evidence: [], note, responsible: '' };
}

/** «09:00 a 11:30», «9-13 h», «10:00 am - 12:00 pm» → horas. */
export function parseHours(text: string): number {
    const times = [...text.toLowerCase().matchAll(/(\d{1,2})(?::(\d{2}))?\s*(a\.?\s?m\.?|p\.?\s?m\.?)?/g)]
        .map(match => {
            let hour = Number(match[1]);
            const minutes = Number(match[2] || 0);
            const meridiem = (match[3] || '').replace(/[.\s]/g, '');
            if (meridiem === 'pm' && hour < 12) hour += 12;
            if (meridiem === 'am' && hour === 12) hour = 0;
            return hour <= 24 && minutes < 60 ? hour + minutes / 60 : NaN;
        })
        .filter(value => Number.isFinite(value));
    if (times.length < 2) return 0;
    const hours = times[1] - times[0];
    return hours > 0 && hours <= 16 ? hours : 0;
}

// ------------------------------------------------------------ indicadores ----

function deliveriesOnTime(input: AnalyticsInput): Indicator {
    const { year } = input;
    const quotes = new Map(input.quotations.map(q => [q.id, q]));
    const orders = new Map(input.workOrders.map(w => [w.id, w]));
    const deliveredOn = new Map<string, string>();
    for (const delivery of input.deliveries) {
        const date = localDate(delivery.delivered_at);
        if (!date || !delivery.work_order_id) continue;
        if (!deliveredOn.has(delivery.work_order_id) || date > deliveredOn.get(delivery.work_order_id)!) deliveredOn.set(delivery.work_order_id, date);
    }
    const items = [...deliveredOn].map(([orderId, date]) => {
        const order = orders.get(orderId);
        const quote = order?.quotation_id ? quotes.get(order.quotation_id) : undefined;
        const commitment = localDate(quote?.delivery_date);
        return { order, date, commitment, onTime: commitment ? date <= commitment : null, quote };
    });
    const released = input.workOrders.filter(w => localDate(w.qc_released_at).startsWith(`${year}-`)).length;
    const deliveredInYear = items.filter(item => item.date.startsWith(`${year}-`));
    return {
        key: 'entregas-a-tiempo', name: 'Entregas a tiempo', parties: ['clientes-industriales'], meta: '90 % o más', frequency: 'Trimestral',
        source: 'Entregas y fecha de entrega de la cotización (Ventas)', href: '/deliveries', mode: 'period', unit: '%',
        periods: perPeriod(key => {
            const range = periodRange(year, key);
            const inPeriod = items.filter(item => inRange(item.date, range));
            const measured = inPeriod.filter(item => item.onTime != null);
            const onTime = measured.filter(item => item.onTime).length;
            const value = pct(onTime, measured.length);
            const missing = inPeriod.length - measured.length;
            const detail = measured.length
                ? `${onTime} de ${plural(measured.length, 'OT entregada', 'OT entregadas')} a tiempo${missing ? `; ${missing} sin fecha compromiso` : ''}`
                : inPeriod.length ? `${plural(inPeriod.length, 'OT entregada', 'OT entregadas')}, ninguna con fecha compromiso en la cotización` : 'Sin entregas registradas en el periodo';
            return { value, display: fmtPct(value), status: judge(value, 90, 'min'), detail };
        }),
        evidence: items.sort((a, b) => a.date.localeCompare(b.date)).map(item => ({
            date: item.date, reference: item.order?.order_number || 'OT', description: `${item.order?.client_name || 'Cliente sin nombre'}${item.quote?.quotation_number ? ` · ${item.quote.quotation_number}` : ''}`,
            value: item.commitment ? `Compromiso ${item.commitment}` : 'Sin fecha compromiso',
            result: item.onTime == null ? 'No medible' : item.onTime ? 'A tiempo' : 'Tarde',
            href: item.order ? `/manufacturing/ot/${item.order.id}` : undefined,
        })),
        note: `En ${year}: ${plural(released, 'OT liberada', 'OT liberadas')} por Calidad, ${plural(deliveredInYear.length, 'con entrega registrada', 'con entrega registrada')} y ${deliveredInYear.filter(item => item.commitment).length} con fecha compromiso. Para medirlo, cada OT debe tener cotización con fecha de entrega y su entrega registrada en el módulo Entregas.`,
        responsible: '',
    };
}

function closureQuantities(input: AnalyticsInput) {
    const orders = new Map(input.workOrders.map(w => [w.id, w]));
    return input.closures
        .map(closure => ({ closure, date: localDate(closure.qc_decided_at), released: num(closure.qc_released_qty), rejected: num(closure.qc_rejected_qty), order: orders.get(closure.work_order_id) }))
        .filter(item => item.date && (item.released > 0 || item.rejected > 0));
}

function internalNonconforming(input: AnalyticsInput): Indicator {
    const items = closureQuantities(input);
    return {
        key: 'retrabajo', name: 'Piezas no conformes en la liberación (retrabajo)', parties: ['clientes-industriales'], meta: '3 % o menos', frequency: 'Trimestral',
        source: 'Liberaciones de Calidad (cierres de OT)', href: '/quality', mode: 'period', unit: '%',
        periods: perPeriod(key => {
            const range = periodRange(input.year, key);
            const inPeriod = items.filter(item => inRange(item.date, range));
            const rejected = inPeriod.reduce((sum, item) => sum + item.rejected, 0);
            const inspected = inPeriod.reduce((sum, item) => sum + item.released + item.rejected, 0);
            const value = pct(rejected, inspected);
            return { value, display: fmtPct(value), status: judge(value, 3, 'max'),
                detail: inspected ? `${fmtNumber(rejected)} de ${fmtNumber(inspected)} piezas inspeccionadas rechazadas` : 'Sin liberaciones en el periodo' };
        }),
        evidence: items.sort((a, b) => a.date.localeCompare(b.date)).map(item => ({
            date: item.date, reference: item.order?.order_number || 'OT', description: item.order?.client_name || '',
            value: `Liberadas ${fmtNumber(item.released)} · rechazadas ${fmtNumber(item.rejected)}`, result: item.rejected > 0 ? 'Con rechazo' : 'Conforme',
            href: item.order ? `/manufacturing/ot/${item.order.id}` : undefined,
        })),
        note: 'Meta de PGR-ISO-02 §6: retrabajo 3 % o menos. Cuenta las piezas que Calidad rechaza al liberar cada cierre de OT.',
        responsible: '',
    };
}

function customerRejections(input: AnalyticsInput): Indicator {
    const released = closureQuantities(input);
    const orders = new Map(input.workOrders.map(w => [w.id, w]));
    const events = input.warranty.map(event => ({ event, date: localDate(event.reopened_at), qty: event.quantity == null ? 1 : num(event.quantity), order: orders.get(event.work_order_id) }))
        .filter(item => item.date);
    return {
        key: 'rechazo-cliente', name: 'Piezas rechazadas por el cliente (garantías)', parties: ['clientes-industriales'], meta: '1 % o menos', frequency: 'Trimestral',
        source: 'Garantías y reparaciones de OT (Fabricación)', href: '/manufacturing/garantias', mode: 'period', unit: '%',
        periods: perPeriod(key => {
            const range = periodRange(input.year, key);
            const reopened = events.filter(item => inRange(item.date, range)).reduce((sum, item) => sum + item.qty, 0);
            const base = released.filter(item => inRange(item.date, range)).reduce((sum, item) => sum + item.released, 0);
            const value = pct(reopened, base);
            return { value, display: fmtPct(value), status: judge(value, 1, 'max'),
                detail: base ? `${fmtNumber(reopened)} piezas reabiertas por garantía o reparación de ${fmtNumber(base)} liberadas` : 'Sin piezas liberadas en el periodo' };
        }),
        evidence: events.sort((a, b) => a.date.localeCompare(b.date)).map(item => ({
            date: item.date, reference: item.order?.order_number || 'OT', description: item.event.reason || '',
            value: `${fmtNumber(item.qty)} piezas`, result: item.event.kind === 'reparacion' ? 'Reparación' : 'Garantía',
            href: item.order ? `/manufacturing/ot/${item.order.id}` : undefined,
        })),
        note: 'Meta de PGR-ISO-02 §6: rechazo 1 % o menos. Se mide contra las piezas liberadas en el mismo periodo.',
        responsible: '',
    };
}

function deliveryDocumentation(input: AnalyticsInput): Indicator {
    const photos = new Map<string, Set<string>>();
    for (const photo of input.deliveryPhotos) {
        if (!photos.has(photo.delivery_id)) photos.set(photo.delivery_id, new Set());
        photos.get(photo.delivery_id)!.add(photo.kind || 'otra');
    }
    const orders = new Map(input.workOrders.map(w => [w.id, w]));
    const items = input.deliveries.map(delivery => {
        const date = localDate(delivery.delivered_at);
        const signed = !!delivery.delivery_signature_url;
        const kinds = photos.get(delivery.id) ?? new Set<string>();
        const evidence = !!(delivery.evidence_photo_url || delivery.evidence_signed_url || kinds.has('invoice') || kinds.has('delivery'));
        return { delivery, date, signed, evidence, complete: signed && evidence, order: delivery.work_order_id ? orders.get(delivery.work_order_id) : undefined };
    }).filter(item => item.date);
    return {
        key: 'documentacion-entregas', name: 'Entregas con documentación completa', parties: ['clientes-institucionales'], meta: '100 %', frequency: 'Por pedido; trimestral',
        source: 'Entregas: firma de recibido y factura o evidencia', href: '/deliveries', mode: 'period', unit: '%',
        periods: perPeriod(key => {
            const range = periodRange(input.year, key);
            const inPeriod = items.filter(item => inRange(item.date, range));
            const complete = inPeriod.filter(item => item.complete).length;
            const value = pct(complete, inPeriod.length);
            return { value, display: fmtPct(value), status: judge(value, 100, 'min'),
                detail: inPeriod.length ? `${complete} de ${plural(inPeriod.length, 'entrega', 'entregas')} con firma de recibido y factura o evidencia` : 'Sin entregas registradas en el periodo' };
        }),
        evidence: items.sort((a, b) => a.date.localeCompare(b.date)).map(item => ({
            date: item.date, reference: item.delivery.delivery_number || 'Entrega', description: item.order ? `${item.order.order_number || ''} · ${item.order.client_name || ''}` : '',
            value: `Firma: ${item.signed ? 'sí' : 'no'} · evidencia: ${item.evidence ? 'sí' : 'no'}`, result: item.complete ? 'Completa' : 'Incompleta',
        })),
        note: 'Cuenta las entregas cerradas en el módulo Entregas. Si un pedido se entrega sin registrarlo ahí, no entra en el cálculo.',
        responsible: '',
    };
}

function customerSatisfaction(input: AnalyticsInput): Indicator {
    const form = input.forms.satisfaccion;
    const items = form.entries.map(entry => {
        const scores = rows(entry.values, 'evaluaciones').map(row => num(row.calificacion)).filter(score => score >= 1 && score <= 5);
        const score = scores.length ? (scores.reduce((a, b) => a + b, 0) / scores.length / 5) * 100 : null;
        return { entry, date: entryDate(entry, 'fecha'), score, client: str(entry.values?.cliente_referencia) };
    });
    return {
        key: 'satisfaccion', name: 'Satisfacción del cliente', parties: ['clientes-industriales', 'clientes-institucionales'], meta: '80 % o más', frequency: 'Anual',
        source: 'Encuestas ISO-F-14', href: docHref(form.documentId), mode: 'period', unit: '%',
        periods: perPeriod(key => {
            const range = periodRange(input.year, key);
            const scored = items.filter(item => inRange(item.date, range) && item.score != null);
            const value = scored.length ? scored.reduce((sum, item) => sum + item.score!, 0) / scored.length : null;
            return { value, display: fmtPct(value), status: judge(value, 80, 'min'),
                detail: scored.length ? `Promedio de ${plural(scored.length, 'encuesta', 'encuestas')} (calificación de 1 a 5 llevada a %)` : 'Sin encuestas ISO-F-14 en el periodo' };
        }),
        evidence: items.sort((a, b) => a.date.localeCompare(b.date)).map(item => ({
            date: item.date, reference: item.entry.folio, description: item.client, value: fmtPct(item.score), result: entryState(item.entry), href: entryHref(item.entry),
        })),
        note: form.documentId ? '' : 'No se encontró el formato ISO-F-14.',
        responsible: '',
    };
}

function supplierNames(supplier: AnalyticsInput['suppliers'][number]) {
    return [supplier.name, supplier.business_name].map(name => normalizeText(name || '')).filter(name => name.length >= 3);
}

function supplierReevaluation(input: AnalyticsInput): Indicator {
    const form = input.forms.evaluacionProveedores;
    const suppliers = new Map(input.suppliers.map(s => [s.id, s]));
    const orders = input.purchaseOrders
        .filter(po => po.is_active !== false && po.supplier_id && po.status !== 'Draft')
        .map(po => ({ po, date: localDate(po.created_at) }));
    const evaluations = form.entries.flatMap(entry => {
        const date = entryDate(entry, 'fecha_evaluacion');
        return rows(entry.values, 'proveedores').map(row => ({ entry, date, name: normalizeText(str(row.proveedor)), score: str(row.calificacion_total) })).filter(item => item.name);
    });
    const evaluatedBy = (supplierId: string, end: string) => {
        const supplier = suppliers.get(supplierId);
        if (!supplier) return null;
        const names = supplierNames(supplier);
        const since = addDays(end, -365);
        return evaluations.find(item => item.date >= since && item.date <= end && names.some(name => item.name.includes(name) || name.includes(item.name))) ?? null;
    };
    const activeIn = (range: Range) => [...new Set(orders.filter(item => inRange(item.date, range)).map(item => item.po.supplier_id!))];
    const yearSuppliers = activeIn(periodRange(input.year, 'year'));
    return {
        key: 'reevaluacion-proveedores', name: 'Proveedores activos reevaluados', parties: ['proveedores'], meta: '100 % de los proveedores con compras', frequency: 'Según DOC-GAD-01',
        source: 'Órdenes de compra y evaluaciones GAD-F-04', href: docHref(form.documentId), mode: 'cumulative', unit: '%',
        periods: perPeriod(key => {
            const range = cumulativeRange(input.year, key);
            const active = activeIn(range);
            const evaluated = active.filter(id => evaluatedBy(id, range.end)).length;
            const value = pct(evaluated, active.length);
            return { value, display: fmtPct(value), status: judge(value, 100, 'min'),
                detail: active.length ? `${evaluated} de ${plural(active.length, 'proveedor con compras', 'proveedores con compras')} evaluados en los 12 meses previos` : 'Sin compras autorizadas en el periodo' };
        }),
        evidence: yearSuppliers.map(id => {
            const supplier = suppliers.get(id);
            const evaluation = evaluatedBy(id, periodRange(input.year, 'year').end);
            const count = orders.filter(item => item.po.supplier_id === id && item.date.startsWith(`${input.year}-`)).length;
            return { date: evaluation?.date || '', reference: supplier?.name || supplier?.business_name || 'Proveedor', description: plural(count, 'orden de compra', 'órdenes de compra'),
                value: evaluation ? `${evaluation.entry.folio}${evaluation.score ? ` · ${evaluation.score} puntos` : ''}` : '', result: evaluation ? 'Evaluado' : 'Sin evaluar',
                href: evaluation ? entryHref(evaluation.entry) : undefined };
        }).sort((a, b) => a.reference.localeCompare(b.reference, 'es')),
        note: 'La frecuencia de reevaluación por tipo de proveedor sigue pendiente en DOC-GAD-01; mientras tanto se toma una evaluación en los 12 meses previos.',
        responsible: '',
    };
}

function supplyVerification(input: AnalyticsInput): Indicator {
    const form = input.forms.verificacionSuministro;
    const items = form.entries.map(entry => ({ entry, date: entryDate(entry, 'fecha'), decision: str(entry.values?.decision), supplier: str(entry.values?.proveedor) }));
    const received = input.purchaseOrders.filter(po => po.is_active !== false && po.status === 'Received').map(po => localDate(po.created_at));
    return {
        key: 'suministros-rechazados', name: 'Suministros rechazados en la recepción', parties: ['proveedores'], meta: 'Sin meta; se analiza en la reevaluación', frequency: 'En cada recepción',
        source: 'Verificaciones COM-F-02', href: docHref(form.documentId), mode: 'period', unit: '%',
        periods: perPeriod(key => {
            const range = periodRange(input.year, key);
            const inPeriod = items.filter(item => inRange(item.date, range));
            const rejected = inPeriod.filter(item => /rechaz|retenid/i.test(item.decision)).length;
            const value = pct(rejected, inPeriod.length);
            const receivedCount = received.filter(date => inRange(date, range)).length;
            return { value, display: fmtPct(value), status: inPeriod.length ? 'informativo' : 'sin_datos',
                detail: `${plural(inPeriod.length, 'verificación', 'verificaciones')} COM-F-02, ${rejected} rechazadas o retenidas; ${plural(receivedCount, 'orden de compra recibida', 'órdenes de compra recibidas')} en Compras` };
        }),
        evidence: items.sort((a, b) => a.date.localeCompare(b.date)).map(item => ({
            date: item.date, reference: item.entry.folio, description: item.supplier, value: item.decision || 'Sin decisión', result: entryState(item.entry), href: entryHref(item.entry),
        })),
        note: '',
        responsible: '',
    };
}

function trainingHours(input: AnalyticsInput): Indicator {
    const form = input.forms.asistencia;
    const staff = input.employees.filter(e => e.is_active !== false && e.role === 'operator');
    const events = form.entries
        .filter(entry => normalizeText(str(entry.values?.evento)) === 'capacitacion')
        .map(entry => ({
            entry, date: entryDate(entry, 'fecha'), hours: parseHours(str(entry.values?.horario)), topic: str(entry.values?.tema),
            attendees: rows(entry.values, 'asistentes').map(row => str(row.nombre)).filter(Boolean),
        }));
    const hoursFor = (person: string, range: Range) => events
        .filter(event => inRange(event.date, range) && event.attendees.some(name => nameMatches(person, name)))
        .reduce((sum, event) => sum + event.hours, 0);
    const yearRange = periodRange(input.year, 'year');
    return {
        key: 'horas-capacitacion', name: 'Horas de capacitación por persona del personal operativo', parties: ['personal'], meta: '20 h o más al año', frequency: 'Anual (acumulado)',
        source: 'Listas de asistencia ISO-F-21 de tipo «Capacitación»', href: docHref(form.documentId), mode: 'cumulative', unit: 'h',
        periods: perPeriod(key => {
            const range = cumulativeRange(input.year, key);
            const total = staff.reduce((sum, person) => sum + hoursFor(person.full_name, range), 0);
            const value = staff.length ? total / staff.length : null;
            const quarters = key === 'year' ? 4 : Number(key.slice(1));
            const target = 20 * quarters / 4;
            const count = events.filter(event => inRange(event.date, range)).length;
            return { value, display: value == null ? '—' : `${fmtNumber(round1(value))} h`, status: judge(value, target, 'min'),
                detail: staff.length
                    ? `${plural(count, 'capacitación registrada', 'capacitaciones registradas')} al cierre del periodo; ${staff.length} personas con rol de operador${key === 'year' ? '' : `; meta proporcional ${fmtNumber(target)} h`}`
                    : 'No hay personal activo con rol de operador' };
        }),
        evidence: [
            ...events.sort((a, b) => a.date.localeCompare(b.date)).map(event => ({
                date: event.date, reference: event.entry.folio, description: event.topic || 'Capacitación',
                value: event.hours ? `${fmtNumber(event.hours)} h × ${event.attendees.length} asistentes` : 'Horario sin «hh:mm a hh:mm»', result: entryState(event.entry), href: entryHref(event.entry),
            })),
            ...staff.map(person => ({ date: '', reference: person.full_name, description: `Total ${input.year}`, value: `${fmtNumber(round1(hoursFor(person.full_name, yearRange)))} h`,
                result: hoursFor(person.full_name, yearRange) >= 20 ? 'Cumple' : 'Pendiente' })),
        ],
        note: 'Las horas salen del campo «Horario» de cada lista de asistencia (por ejemplo, «09:00 a 11:00»). RHU-F-01 sirve para detectar las necesidades; las horas impartidas se registran en ISO-F-21.',
        responsible: '',
    };
}

type TemplateField = { key: string; type?: string; options?: string[] };
function selectFields(template: unknown): TemplateField[] {
    const sections = (template as { sections?: { fields?: TemplateField[] }[] } | null)?.sections || [];
    return sections.flatMap(section => section.fields || []).filter(field => field.type === 'select' && /^respuesta-\d+$/.test(field.key) && (field.options || []).length > 1);
}

function workClimate(input: AnalyticsInput): Indicator {
    const form = input.forms.ambiente;
    const fields = selectFields(form.template);
    const items = form.entries.map(entry => {
        let answered = 0;
        let favorable = 0;
        for (const field of fields) {
            const answer = str(entry.values?.[field.key]);
            if (!answer) continue;
            answered += 1;
            if (answer === field.options![0]) favorable += 1;
        }
        return { entry, date: entryDate(entry, 'fecha'), answered, favorable };
    });
    return {
        key: 'ambiente-laboral', name: 'Respuestas favorables en la encuesta de ambiente laboral', parties: ['personal'], meta: 'Por definir en RHU-01', frequency: 'Según RHU-01',
        source: 'Encuestas RHU-F-02', href: docHref(form.documentId), mode: 'period', unit: '%',
        periods: perPeriod(key => {
            const range = periodRange(input.year, key);
            const inPeriod = items.filter(item => inRange(item.date, range) && item.answered);
            const answered = inPeriod.reduce((sum, item) => sum + item.answered, 0);
            const favorable = inPeriod.reduce((sum, item) => sum + item.favorable, 0);
            const value = pct(favorable, answered);
            return { value, display: fmtPct(value), status: inPeriod.length ? 'informativo' : 'sin_datos',
                detail: inPeriod.length ? `${plural(inPeriod.length, 'encuesta', 'encuestas')}; se cuenta como favorable la primera opción de cada pregunta` : 'Sin encuestas RHU-F-02 en el periodo' };
        }),
        evidence: items.sort((a, b) => a.date.localeCompare(b.date)).map(item => ({
            date: item.date, reference: item.entry.folio, description: `${item.answered} respuestas`, value: fmtPct(pct(item.favorable, item.answered)), result: entryState(item.entry), href: entryHref(item.entry),
        })),
        note: 'RHU-01 todavía no fija la frecuencia ni la meta de la encuesta.',
        responsible: '',
    };
}

function qualityObjectives(input: AnalyticsInput): Indicator {
    const form = input.forms.objetivos;
    const entry = latestForYear(form.entries, input.year, 'periodo');
    const objectives = entry ? rows(entry.values, 'objetivos').filter(row => str(row.objetivo) || str(row.indicador)) : [];
    const met = objectives.filter(row => str(row.cumple) === 'Sí').length;
    const measured = objectives.filter(row => ['Sí', 'No'].includes(str(row.cumple))).length;
    const value = pct(met, measured);
    const detail = !entry ? 'Sin captura de ISO-F-20'
        : !measured ? `${plural(objectives.length, 'objetivo', 'objetivos')} en ${entry.folio}, ninguno medido`
            : `${met} de ${plural(measured, 'objetivo medido', 'objetivos medidos')} cumplen (${entry.folio})`;
    return {
        key: 'objetivos-calidad', name: 'Objetivos de calidad que cumplen su meta', parties: ['direccion'], meta: '100 %', frequency: 'Trimestral',
        source: 'Matriz de objetivos e indicadores ISO-F-20', href: entry ? entryHref(entry) : docHref(form.documentId), mode: 'snapshot', unit: '%',
        periods: same({ value, display: fmtPct(value), status: judge(value, 100, 'min'), detail }),
        evidence: objectives.map(row => ({ date: str(entry?.values?.['fecha-corte']), reference: str(row.indicador) || str(row.objetivo), description: str(row.proceso),
            value: `${str(row.resultado) || '—'} (meta ${str(row.meta) || '—'})`, result: str(row.cumple) || 'Sin medición' })),
        note: 'Toma la captura de ISO-F-20 del año (o la más reciente).',
        responsible: '',
    };
}

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

function budget(input: AnalyticsInput): Indicator {
    const form = input.forms.presupuesto;
    const entry = [...form.entries].sort((a, b) => b.updated_at.localeCompare(a.updated_at)).find(item => num(item.values?.ejercicio) === input.year) ?? null;
    const lines = entry ? rows(entry.values, 'presupuesto') : [];
    const monthTotals = MONTHS.map((month, index) => ({
        month: index + 1,
        planned: lines.reduce((sum, row) => sum + num(row[`${month}_programado`]), 0),
        actual: lines.reduce((sum, row) => sum + num(row[`${month}_real`]), 0),
    }));
    return {
        key: 'presupuesto', name: 'Presupuesto ejercido contra lo programado', parties: ['direccion'], meta: '100 % o menos', frequency: 'Mensual; anual en la revisión',
        source: 'Planeación de presupuesto GAD-F-01', href: entry ? entryHref(entry) : docHref(form.documentId), mode: 'cumulative', unit: '%',
        periods: perPeriod(key => {
            if (!entry) return { value: null, display: '—', status: 'sin_datos', detail: `Sin captura de GAD-F-01 para ${input.year}` };
            const lastMonth = key === 'year' ? 12 : Number(key.slice(1)) * 3;
            const window = monthTotals.filter(item => item.month <= lastMonth);
            const planned = window.reduce((sum, item) => sum + item.planned, 0);
            const actual = window.reduce((sum, item) => sum + item.actual, 0);
            const value = pct(actual, planned);
            return { value, display: fmtPct(value), status: judge(value, 100, 'max'),
                detail: planned ? `Ejercido ${fmtMoney(actual)} de ${fmtMoney(planned)} programado (${entry.folio})` : `${entry.folio} sin montos programados` };
        }),
        evidence: entry ? monthTotals.map(item => ({ date: `${input.year}-${String(item.month).padStart(2, '0')}-01`, reference: entry.folio, description: MONTHS[item.month - 1],
            value: `Programado ${fmtMoney(item.planned)} · real ${fmtMoney(item.actual)}`, result: item.planned ? fmtPct(pct(item.actual, item.planned)) : '—' })) : [],
        note: '',
        responsible: '',
    };
}

function correctiveActions(input: AnalyticsInput): Indicator {
    const racs = input.forms.rac.entries.map(entry => deriveRac(entry as RacEntryInput, input.today));
    const open = racs.filter(rac => OPEN_STAGES.includes(rac.stage));
    const overdue = open.filter(rac => rac.overdueCount > 0);
    const effective = racs.filter(rac => rac.stage === 'closed_effective').length;
    const value = racs.length ? overdue.length : null;
    return {
        key: 'rac-vencidas', name: 'RAC abiertas con fechas vencidas', parties: ['certificador'], meta: '0', frequency: 'En cada auditoría y en la revisión por la Dirección',
        source: 'Acciones correctivas (ISO-F-08)', href: '/corrective-actions', mode: 'snapshot', unit: 'n',
        periods: same({
            value, display: value == null ? '—' : String(value), status: value == null ? 'sin_datos' : value === 0 ? 'cumple' : 'no_cumple',
            detail: racs.length ? `${plural(open.length, 'RAC abierta', 'RAC abiertas')}, ${overdue.length} con fechas vencidas; ${effective} de ${racs.length} cerradas como eficaces` : 'Sin RAC registradas',
        }),
        evidence: racs.sort((a, b) => a.numero.localeCompare(b.numero, 'es', { numeric: true })).map(rac => ({
            date: rac.fechaApertura, reference: rac.numero || rac.folio, description: `${rac.proceso}${rac.asignado ? ` · ${rac.asignado}` : ''}`,
            value: `${rac.actionsDone} de ${rac.actions.length} acciones hechas${rac.overdueCount ? ` · ${rac.overdueCount} vencidas` : ''}`, result: RAC_STAGE_SHORT[rac.stage],
            href: `/corrective-actions/${rac.entryId}`,
        })),
        note: 'Estado al día de hoy: no depende del periodo elegido.',
        responsible: '',
    };
}

function auditProgram(input: AnalyticsInput): Indicator {
    const form = input.forms.programaAuditorias;
    const entry = latestForYear(form.entries, input.year, 'periodo');
    const audits = entry ? rows(entry.values, 'programa').map(row => ({ row, date: localDate(str(row['fecha-programada'])), state: str(row.estado) })).filter(item => item.date) : [];
    return {
        key: 'programa-auditorias', name: 'Auditorías del programa realizadas', parties: ['certificador'], meta: '100 % de las programadas a la fecha', frequency: 'En cada auditoría',
        source: 'Programa anual de auditorías ISO-F-17', href: entry ? entryHref(entry) : docHref(form.documentId), mode: 'period', unit: '%',
        periods: perPeriod(key => {
            if (!entry) return { value: null, display: '—', status: 'sin_datos', detail: 'Sin captura de ISO-F-17' };
            const range = periodRange(input.year, key);
            const scheduled = audits.filter(item => inRange(item.date, range) && item.state !== 'Cancelada');
            const due = scheduled.filter(item => item.date <= input.today);
            const done = due.filter(item => item.state === 'Realizada').length;
            const value = pct(done, due.length);
            const upcoming = scheduled.length - due.length;
            return { value, display: fmtPct(value), status: judge(value, 100, 'min'),
                detail: due.length ? `${done} de ${due.length} realizadas (programadas hasta hoy)${upcoming ? `; ${upcoming} por venir` : ''}`
                    : upcoming ? `${plural(upcoming, 'auditoría programada', 'auditorías programadas')} después de hoy` : 'Sin auditorías programadas en el periodo' };
        }),
        evidence: audits.sort((a, b) => a.date.localeCompare(b.date)).map(item => ({
            date: item.date, reference: str(item.row['numero-auditoria']) || 'Auditoría', description: `${str(item.row.tipo)} · ${str(item.row.procesos)}`.slice(0, 200),
            value: str(item.row['auditor-lider']), result: item.state || 'Sin estado', href: entry ? entryHref(entry) : undefined,
        })),
        note: entry ? `Programa ${entry.folio} (${entryState(entry).toLowerCase()}).` : '',
        responsible: '',
    };
}

const DOC_STATUS: Record<string, string> = { draft: 'Borrador', in_review: 'En revisión (para firma)', approved: 'Vigente' };

function approvedDocuments(input: AnalyticsInput): Indicator {
    const docs = input.documents.filter(doc => !['obsolete', 'pending_obsolete'].includes(doc.status));
    const approved = docs.filter(doc => doc.status === 'approved').length;
    const value = pct(approved, docs.length);
    const counts = Object.entries(docs.reduce<Record<string, number>>((acc, doc) => ({ ...acc, [doc.status]: (acc[doc.status] || 0) + 1 }), {}))
        .map(([status, count]) => `${count} ${(DOC_STATUS[status] || status).toLowerCase()}`).join(', ');
    return {
        key: 'documentos-vigentes', name: 'Documentos del SGC aprobados y vigentes', parties: ['certificador'], meta: '100 % antes de la auditoría de certificación', frequency: 'Mensual',
        source: 'Control de documentos', href: '/documents', mode: 'snapshot', unit: '%',
        periods: same({ value, display: fmtPct(value), status: judge(value, 100, 'min'), detail: docs.length ? `${approved} de ${docs.length} vigentes; ${counts}` : 'Sin documentos' }),
        evidence: docs.sort((a, b) => a.folio.localeCompare(b.folio, 'es', { numeric: true })).map(doc => ({
            date: '', reference: doc.folio, description: doc.title, value: '', result: DOC_STATUS[doc.status] || doc.status, href: `/documents/${doc.id}`,
        })),
        note: 'Estado al día de hoy: no depende del periodo elegido.',
        responsible: '',
    };
}

// ------------------------------------------------------------------ armado ----

export function buildAnalytics(input: AnalyticsInput, years: number[]): SgcAnalytics {
    const matrixEntry = [...input.forms.matriz.entries].sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0] ?? null;
    const parties: PartyRow[] = matrixEntry ? rows(matrixEntry.values, 'partes-interesadas').filter(row => str(row.parte)).map(row => {
        const seguimiento = str(row.seguimiento);
        return {
            key: partyKeyOf(str(row.parte)), parte: str(row.parte), necesidades: str(row.necesidades), requisito: str(row['requisito-sgc']),
            atencion: str(row.atencion), seguimiento, responsables: responsiblesOf(seguimiento),
        };
    }) : [];

    const indicators: Indicator[] = [
        deliveriesOnTime(input),
        internalNonconforming(input),
        customerRejections(input),
        customerSatisfaction(input),
        deliveryDocumentation(input),
        supplierReevaluation(input),
        supplyVerification(input),
        trainingHours(input),
        workClimate(input),
        noSource({ key: 'accidentes', name: 'Accidentes e incidentes de trabajo', parties: ['personal', 'autoridades'], meta: '0', frequency: 'Al ocurrir',
            source: 'IT-RHU-01', href: null, mode: 'period', unit: 'n' },
            'IT-RHU-01 todavía no define el formato para registrar accidentes e incidentes',
            'Cuando Dirección General apruebe el formato de IT-RHU-01, este indicador se calcula de sus capturas.'),
        qualityObjectives(input),
        budget(input),
        noSource({ key: 'obligaciones-legales', name: 'Obligaciones legales de seguridad, higiene y residuos al corriente', parties: ['autoridades'], meta: '100 %', frequency: 'Anual en la revisión por la Dirección',
            source: 'Revisión por la Dirección (ISO-P-01)', href: null, mode: 'snapshot', unit: '%' },
            'No hay un registro de obligaciones legales en el ERP',
            'Administración las revisa y las presenta en la revisión por la Dirección.'),
        correctiveActions(input),
        auditProgram(input),
        approvedDocuments(input),
    ];

    for (const indicator of indicators) {
        indicator.responsible = indicator.parties
            .map(key => parties.find(party => party.key === key)?.responsables)
            .find(Boolean) || '';
    }

    return {
        year: input.year, years, today: input.today, generatedAt: input.generatedAt,
        matrix: matrixEntry ? {
            entryId: matrixEntry.id, documentId: matrixEntry.document_id, folio: matrixEntry.folio, status: matrixEntry.status,
            revision: matrixEntry.revision, updatedAt: matrixEntry.updated_at, updatedBy: matrixEntry.updated_by_name || matrixEntry.created_by_name,
        } : null,
        parties,
        indicators,
    };
}

/** Evidencia de un indicador que cae en el periodo (o toda, si no tiene fecha o es una foto del estado actual). */
export function evidenceFor(indicator: Indicator, year: number, period: PeriodKey): Evidence[] {
    if (indicator.mode === 'snapshot') return indicator.evidence;
    const range = indicator.mode === 'cumulative' ? cumulativeRange(year, period) : periodRange(year, period);
    return indicator.evidence.filter(item => !item.date || inRange(item.date, range));
}
