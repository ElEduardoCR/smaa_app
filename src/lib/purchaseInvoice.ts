// Factura del proveedor (CFDI) → datos de la compra.
//
// Se usa en el navegador (para llenar el formulario y mostrar la vista previa)
// y en el servidor (que vuelve a leer el XML ya subido: lo que se guarda sale
// de la factura, no de lo que mande el formulario).

import { parseCFDI } from './cfdiParse';

export type PurchaseInvoiceLine = {
    description: string;
    quantity: number;
    unit_price: number;   // sin IVA y con el descuento ya aplicado
    line_total: number;   // Importe − Descuento
    vat: number;
};

export type PurchaseInvoice = {
    uuid: string;
    folio: string | null;           // Serie-Folio
    date: string | null;            // ISO
    supplierRfc: string;
    supplierName: string;
    supplierRegime: string | null;
    receiverRfc: string | null;
    receiverName: string | null;
    currency: string;
    exchangeRate: number | null;
    subtotal: number;               // ya sin descuento
    vat: number;
    retentions: number;
    total: number;
    paymentMethod: string | null;   // PUE / PPD
    lines: PurchaseInvoiceLine[];
    warnings: string[];
};

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

const money = (n: number) => n.toLocaleString('es-MX', { style: 'currency', currency: 'MXN' });

export function normalizeRfc(rfc: string | null | undefined): string {
    return (rfc || '').trim().toUpperCase();
}

const OTHER_TYPES: Record<string, string> = {
    E: 'una nota de crédito (egreso)',
    P: 'un complemento de pago',
    T: 'un comprobante de traslado',
    N: 'un recibo de nómina',
};

// La Fecha del CFDI es hora local sin zona; se toma como hora del centro de México.
function invoiceDate(fecha?: string): string | null {
    if (!fecha) return null;
    const withZone = /(z|[+-]\d{2}:?\d{2})$/i.test(fecha) ? fecha : `${fecha}-06:00`;
    const d = new Date(withZone);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** Lee el XML de la factura. Lanza un error con el motivo si no sirve para una compra. */
export function readPurchaseInvoice(xml: string): PurchaseInvoice {
    const cfdi = parseCFDI(xml.replace(/^﻿/, ''));
    if (!cfdi.isCfdi) throw new Error('El archivo no es una factura electrónica (CFDI del SAT).');
    if (!cfdi.uuid) throw new Error('La factura no está timbrada: el XML no trae UUID.');
    const tipo = (cfdi.tipo || 'I').toUpperCase();
    if (tipo !== 'I') throw new Error(`El XML es ${OTHER_TYPES[tipo] || `un comprobante tipo ${tipo}`}, no una factura de compra.`);
    if (!cfdi.emisor_rfc) throw new Error('El XML no trae el RFC del proveedor.');
    if (cfdi.conceptos.length === 0) throw new Error('La factura no trae conceptos.');

    const lines = cfdi.conceptos.map((c) => {
        const net = round2((c.line_total || 0) - (c.discount || 0));
        const quantity = c.quantity > 0 ? c.quantity : 1;
        return {
            description: c.description.trim(),
            quantity,
            unit_price: Math.round((net / quantity) * 1e6) / 1e6,
            line_total: net,
            vat: round2(c.vat || 0),
        };
    });
    const linesTotal = round2(lines.reduce((sum, l) => sum + l.line_total, 0));
    const subtotal = cfdi.subtotal !== undefined ? round2(cfdi.subtotal - (cfdi.descuento || 0)) : linesTotal;
    const vat = round2(cfdi.iva || 0);
    const retentions = round2(cfdi.retenciones || 0);
    const total = round2(cfdi.total ?? subtotal + vat - retentions);
    const currency = (cfdi.moneda || 'MXN').toUpperCase();

    const warnings: string[] = [];
    if (currency !== 'MXN' && currency !== 'XXX') {
        warnings.push(`La factura está en ${currency}${cfdi.tipo_cambio ? ` (tipo de cambio ${cfdi.tipo_cambio})` : ''}: los importes quedan en esa moneda.`);
    }
    if (retentions > 0) warnings.push(`Trae retenciones por ${money(retentions)}: el total ya las descuenta.`);
    if (Math.abs(linesTotal - subtotal) > 0.05) {
        warnings.push(`La suma de los conceptos (${money(linesTotal)}) no cuadra con el subtotal de la factura (${money(subtotal)}).`);
    }

    return {
        uuid: cfdi.uuid.trim().toUpperCase(),
        folio: [cfdi.serie, cfdi.folio].map((v) => v?.trim()).filter(Boolean).join('-') || null,
        date: invoiceDate(cfdi.fecha),
        supplierRfc: normalizeRfc(cfdi.emisor_rfc),
        supplierName: (cfdi.emisor_nombre || '').trim() || normalizeRfc(cfdi.emisor_rfc),
        supplierRegime: cfdi.emisor_regimen?.trim() || null,
        receiverRfc: normalizeRfc(cfdi.receptor_rfc) || null,
        receiverName: cfdi.receptor_nombre?.trim() || null,
        currency,
        exchangeRate: cfdi.tipo_cambio ?? null,
        subtotal,
        vat,
        retentions,
        total,
        paymentMethod: cfdi.metodo_pago || null,
        lines,
        warnings,
    };
}

// ---------------------------------------------------------------------------
// Emparejar las líneas de la factura con los artículos que ya tenía la compra,
// para conservar su destino («para qué se requiere / proyecto») y actualizarlos
// en su lugar (el historial muestra qué cambió en cada uno).
// ---------------------------------------------------------------------------

export type ExistingLine = { id: string; description: string; quantity: number; notes: string | null };
export type LineMatch = { itemId: string | null; notes: string | null };

function tokens(text: string): Set<string> {
    return new Set(
        text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
            .split(/[^a-z0-9]+/).filter((t) => t.length > 1 || /\d/.test(t)),
    );
}

function overlap(a: Set<string>, b: Set<string>): number {
    if (a.size === 0 || b.size === 0) return 0;
    let common = 0;
    for (const t of a) if (b.has(t)) common++;
    return common / Math.min(a.size, b.size);
}

export function matchInvoiceLines(existing: ExistingLine[], lines: { description: string; quantity: number }[]): LineMatch[] {
    const result: LineMatch[] = lines.map(() => ({ itemId: null, notes: null }));
    const usedItems = new Set<number>();
    const matchedLines = new Set<number>();

    // 1) Por parecido de descripción (y un poco por cantidad igual).
    const itemTokens = existing.map((e) => tokens(e.description));
    const pairs: { li: number; ei: number; score: number }[] = [];
    lines.forEach((line, li) => {
        const lineTokens = tokens(line.description);
        existing.forEach((item, ei) => {
            let score = overlap(lineTokens, itemTokens[ei]);
            if (score > 0 && Math.abs(Number(item.quantity) - line.quantity) < 1e-9) score += 0.1;
            if (score >= 0.5) pairs.push({ li, ei, score });
        });
    });
    pairs.sort((a, b) => b.score - a.score);
    for (const p of pairs) {
        if (matchedLines.has(p.li) || usedItems.has(p.ei)) continue;
        matchedLines.add(p.li);
        usedItems.add(p.ei);
        result[p.li] = { itemId: existing[p.ei].id, notes: existing[p.ei].notes };
    }

    // 2) Si la factura trae tantas líneas como la compra, lo que falte va por posición.
    if (lines.length === existing.length) {
        const freeItems = existing.map((_, i) => i).filter((i) => !usedItems.has(i));
        lines.forEach((_, li) => {
            if (matchedLines.has(li)) return;
            const ei = freeItems.shift();
            if (ei === undefined) return;
            usedItems.add(ei);
            result[li] = { itemId: existing[ei].id, notes: existing[ei].notes };
        });
    }

    // 3) Si toda la compra iba a un solo destino, las líneas nuevas lo heredan.
    const destinations = Array.from(new Set(existing.map((e) => e.notes?.trim()).filter((n): n is string => !!n)));
    if (destinations.length === 1) {
        for (const r of result) if (!r.notes?.trim()) r.notes = destinations[0];
    }
    return result;
}
