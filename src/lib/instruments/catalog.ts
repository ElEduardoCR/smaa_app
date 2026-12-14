export const types = {
    CMT: { name: 'Cinta métrica', color: '#144F9C' },
    VER: { name: 'Vernier', color: '#006650' },
    MIC: { name: 'Micrómetro', color: '#AC400C' },
};
export type Prefix = keyof typeof types;
export const prefixes = Object.keys(types) as Prefix[];
export const serialPattern = /^(CMT|VER|MIC)-\d{2}-(?!000)\d{3}$/;
export const typeOf = (id: string) => types[id.slice(0, 3) as Prefix];
export const basePath = '/quality/instruments';

export const states = {
    failed: 'Fuera de uso', overdue: 'Vencida', today: 'Vence hoy', soon: 'Por vencer',
    pending: 'Sin programar', planned: 'Programada', current: 'Vigente',
};
export type Status = keyof typeof states;
export type Instrument = {
    id: string;
    brand_model: string | null;
    factory_serial: string | null;
    measuring_range: string | null;
    resolution: string | null;
    location: string | null;
    verified_on: string | null;
    first_due_on: string | null;
    alert_days: number;
    calibrated_on: string | null;
    next_due_on: string | null;
    days_left: number | null;
    state: Status;
};
export type Calibration = {
    id: number;
    calibrated_on: string;
    due_on: string | null;
    passed: boolean;
    provider: string;
    certificate: string | null;
    notes: string | null;
    created_by_name: string;
    created_at: string;
};

export function nextSerial(ids: string[], prefix: Prefix, year: string) {
    const start = prefix + '-' + year.slice(-2) + '-';
    const max = ids.reduce((n, id) => id.startsWith(start) ? Math.max(n, Number(id.slice(-3))) : n, 0);
    return max >= 999 ? '' : start + String(max + 1).padStart(3, '0');
}

export const dateText = (iso: string | null) => iso ? iso.split('-').reverse().join('/') : '—';
export function labelDate(iso: string | null) {
    if (!iso) return '—';
    const [y, m, d] = iso.split('-');
    return [d, 'ENE FEB MAR ABR MAY JUN JUL AGO SEP OCT NOV DIC'.split(' ')[Number(m) - 1], y].join(' ');
}

export function addMonths(iso: string, months: number) {
    const [year, month, day] = iso.split('-').map(Number);
    const last = new Date(Date.UTC(year, month + months, 0));
    last.setUTCDate(Math.min(day, last.getUTCDate()));
    return last.toISOString().slice(0, 10);
}

export function dueText(days: number | null) {
    if (days === null) return '';
    if (days === 0) return 'Hoy';
    const unit = Math.abs(days) === 1 ? 'día' : 'días';
    return days < 0 ? `Hace ${-days} ${unit}` : `En ${days} ${unit}`;
}

export function normalize(value: string) {
    return value.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
}
