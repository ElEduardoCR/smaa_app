import { PERIOD_LABEL, PERIOD_SHORT, QUARTER_KEYS, STATUS_LABEL, evidenceFor, quarterOf, type PartyKey, type PeriodKey, type SgcAnalytics } from './sgc';

export const PARTY_LABEL: Record<PartyKey, string> = {
    'clientes-industriales': 'Clientes industriales',
    'clientes-institucionales': 'Clientes institucionales',
    proveedores: 'Proveedores externos',
    personal: 'Personal y operadores',
    direccion: 'Dirección y socios',
    autoridades: 'Autoridades laborales y ambientales',
    certificador: 'Organismo certificador',
};

export function partyName(data: SgcAnalytics, key: PartyKey): string {
    return data.parties.find(party => party.key === key)?.parte || PARTY_LABEL[key];
}

const round = (value: number | null) => (value == null ? null : Math.round(value * 10) / 10);
const UNIT: Record<string, string> = { '%': '%', h: 'horas', n: 'número' };

function stamp(iso: string) {
    const date = new Date(iso);
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chihuahua', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })
        .formatToParts(date).reduce<Record<string, string>>((acc, part) => ({ ...acc, [part.type]: part.value }), {});
    return { file: `${parts.year}${parts.month}${parts.day}-${parts.hour}${parts.minute}`, text: `${parts.day}/${parts.month}/${parts.year} ${parts.hour}:${parts.minute}` };
}

type Xlsx = typeof import('xlsx');
const FILE_PERIOD: Record<PeriodKey, string> = { year: 'Anual', q1: 'T1', q2: 'T2', q3: 'T3', q4: 'T4' };

/** Libro con el resumen del periodo, la matriz ISO-F-19 y la evidencia de cada indicador. */
export function buildAnalyticsWorkbook(XLSX: Xlsx, data: SgcAnalytics, period: PeriodKey) {
    const when = stamp(data.generatedAt);
    const book = XLSX.utils.book_new();

    const header = ['Parte interesada', 'Indicador', 'Meta', 'Frecuencia', `Valor (${PERIOD_SHORT[period]})`, 'Unidad', 'Estado', 'Detalle',
        ...QUARTER_KEYS.map(key => PERIOD_SHORT[key]), 'Año', 'Tipo de corte', 'Fuente', 'Responsable', 'Nota'];
    const summary: (string | number | null)[][] = [
        ['Analítica del SGC: seguimiento de partes interesadas (ISO 9001, 4.2)'],
        ['Año', data.year],
        ['Periodo', PERIOD_LABEL[period]],
        ['Calculado', when.text],
        ['Matriz', data.matrix ? `${data.matrix.folio} · rev. ${data.matrix.revision} · ${data.matrix.status === 'finalized' ? 'finalizada' : 'borrador'}` : 'Sin captura de ISO-F-19'],
        [],
        header,
    ];
    for (const indicator of data.indicators) {
        const measure = indicator.periods[period];
        const snapshot = indicator.mode === 'snapshot';
        summary.push([
            indicator.parties.map(key => partyName(data, key)).join(' / '), indicator.name, indicator.meta, indicator.frequency,
            round(measure.value), UNIT[indicator.unit], STATUS_LABEL[measure.status], measure.detail,
            ...QUARTER_KEYS.map(key => (snapshot ? null : round(indicator.periods[key].value))), snapshot ? null : round(indicator.periods.year.value),
            snapshot ? 'Estado al día de hoy' : indicator.mode === 'cumulative' ? 'Acumulado desde el 1 de enero' : 'Del periodo',
            indicator.source, indicator.responsible, indicator.note,
        ]);
    }
    const summarySheet = XLSX.utils.aoa_to_sheet(summary);
    summarySheet['!cols'] = [24, 44, 22, 20, 12, 9, 18, 60, 8, 8, 8, 8, 8, 22, 40, 36, 60].map(wch => ({ wch }));
    summarySheet['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 6, c: 0 }, e: { r: summary.length - 1, c: header.length - 1 } }) };
    XLSX.utils.book_append_sheet(book, summarySheet, 'Indicadores');

    const matrix = XLSX.utils.aoa_to_sheet([
        ['Parte interesada', 'Necesidades y expectativas', '¿Requisito del SGC?', 'Cómo se atiende', 'Seguimiento', 'Responsables'],
        ...data.parties.map(party => [party.parte, party.necesidades, party.requisito, party.atencion, party.seguimiento, party.responsables]),
    ]);
    matrix['!cols'] = [24, 50, 12, 70, 60, 36].map(wch => ({ wch }));
    XLSX.utils.book_append_sheet(book, matrix, 'Partes interesadas');

    const evidence: (string | null)[][] = [['Indicador', 'Fecha', 'Trimestre', 'Referencia', 'Descripción', 'Valor', 'Resultado']];
    for (const indicator of data.indicators) {
        for (const item of evidenceFor(indicator, data.year, period)) {
            evidence.push([indicator.name, item.date || null, item.date ? PERIOD_SHORT[quarterOf(item.date) || 'year'] : null, item.reference, item.description, item.value, item.result]);
        }
    }
    const evidenceSheet = XLSX.utils.aoa_to_sheet(evidence);
    evidenceSheet['!cols'] = [44, 12, 10, 26, 50, 40, 18].map(wch => ({ wch }));
    evidenceSheet['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: Math.max(evidence.length - 1, 0), c: 6 } }) };
    XLSX.utils.book_append_sheet(book, evidenceSheet, 'Evidencia');

    return { book, fileName: `Analitica-SGC-${data.year}-${FILE_PERIOD[period]}-${when.file}.xlsx` };
}

/** Descarga el Excel en el navegador. */
export async function downloadAnalyticsXlsx(data: SgcAnalytics, period: PeriodKey) {
    const XLSX = await import('xlsx');
    const { book, fileName } = buildAnalyticsWorkbook(XLSX, data, period);
    XLSX.writeFile(book, fileName, { compression: true });
}
