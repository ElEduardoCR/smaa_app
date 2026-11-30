// Parser de CFDI (3.3 y 4.0) basado en regex (sin dependencias de XML).
// Este archivo NO es server-only para poder usarse también en el navegador
// (carga masiva de facturas emitidas, factura del proveedor en compras). El
// módulo server `cfdi.ts` lo re-exporta.

export type CfdiConcepto = {
    description: string;
    quantity: number;
    unit_price: number;
    line_total: number;         // Importe, antes de descuento
    discount?: number;
    unit?: string;
    product_code?: string;      // ClaveProdServ
    sku?: string;               // NoIdentificacion
    vat?: number;               // IVA trasladado de la partida
};

export type CfdiData = {
    isCfdi: boolean;
    version?: string;
    tipo?: string;              // TipoDeComprobante: I ingreso, E egreso, P pago, T traslado, N nómina
    serie?: string;
    folio?: string;
    fecha?: string;             // tal como viene (hora local, sin zona)
    subtotal?: number;          // SubTotal, antes de descuento
    descuento?: number;
    iva?: number;               // IVA trasladado (impuesto 002) del comprobante
    retenciones?: number;       // TotalImpuestosRetenidos
    total?: number;
    moneda?: string;
    tipo_cambio?: number;
    metodo_pago?: string;       // PUE / PPD
    forma_pago?: string;
    lugar_expedicion?: string;
    emisor_rfc?: string;
    emisor_nombre?: string;
    emisor_regimen?: string;
    receptor_rfc?: string;
    receptor_nombre?: string;
    uuid?: string;              // UUID del timbre
    conceptos: CfdiConcepto[];
};

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

/** «Tornillo 1&quot; A&amp;B» → «Tornillo 1" A&B». */
function decodeXml(value: string): string {
    return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code: string) => {
        if (code[0] === '#') {
            const n = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
            return Number.isFinite(n) ? String.fromCodePoint(n) : match;
        }
        return ENTITIES[code.toLowerCase()] ?? match;
    });
}

// Atributo de una etiqueta ya recortada. Exige espacio antes del nombre para
// no confundir `Importe` con `TotalImporte`.
function tagAttr(tag: string | undefined, name: string): string | undefined {
    if (!tag) return undefined;
    const m = tag.match(new RegExp(`\\s${name}\\s*=\\s*"([^"]*)"`, 'i')) || tag.match(new RegExp(`\\s${name}\\s*=\\s*'([^']*)'`, 'i'));
    return m ? decodeXml(m[1]) : undefined;
}

// Primera etiqueta de apertura con ese nombre, con o sin prefijo (cfdi:, tfd:…).
function firstTag(xml: string, name: string): string | undefined {
    return xml.match(new RegExp(`<(?:[\\w-]+:)?${name}\\b[^>]*>`, 'i'))?.[0];
}

function num(v?: string): number | undefined {
    if (v === undefined || v === null || v === '') return undefined;
    const n = Number(v);
    return isNaN(n) ? undefined : n;
}

/** Suma el IVA (Impuesto 002) de los Traslado que aparecen en el fragmento. */
function sumIva(fragment: string): { found: boolean; total: number } {
    let found = false;
    let total = 0;
    for (const m of fragment.matchAll(/<(?:[\w-]+:)?Traslado\b[^>]*>/gi)) {
        found = true;
        if (tagAttr(m[0], 'Impuesto') !== '002') continue;
        const importe = num(tagAttr(m[0], 'Importe'));
        if (importe !== undefined) total += importe;
    }
    return { found, total };
}

export function parseCFDI(xml: string): CfdiData {
    const out: CfdiData = { isCfdi: false, conceptos: [] };

    // Validar que sea CFDI (raíz Comprobante, con o sin namespace)
    if (!/<(?:[\w-]+:)?Comprobante[\s>]/i.test(xml)) {
        return out;
    }
    out.isCfdi = true;

    const comprobante = firstTag(xml, 'Comprobante');
    out.version = tagAttr(comprobante, 'Version');
    out.tipo = tagAttr(comprobante, 'TipoDeComprobante');
    out.serie = tagAttr(comprobante, 'Serie');
    out.folio = tagAttr(comprobante, 'Folio');
    out.fecha = tagAttr(comprobante, 'Fecha');
    out.subtotal = num(tagAttr(comprobante, 'SubTotal'));
    out.descuento = num(tagAttr(comprobante, 'Descuento'));
    out.total = num(tagAttr(comprobante, 'Total'));
    out.moneda = tagAttr(comprobante, 'Moneda');
    out.tipo_cambio = num(tagAttr(comprobante, 'TipoCambio'));
    out.metodo_pago = tagAttr(comprobante, 'MetodoPago');
    out.forma_pago = tagAttr(comprobante, 'FormaPago');
    out.lugar_expedicion = tagAttr(comprobante, 'LugarExpedicion');

    const emisor = firstTag(xml, 'Emisor');
    out.emisor_rfc = tagAttr(emisor, 'Rfc');
    out.emisor_nombre = tagAttr(emisor, 'Nombre');
    out.emisor_regimen = tagAttr(emisor, 'RegimenFiscal');

    const receptor = firstTag(xml, 'Receptor');
    out.receptor_rfc = tagAttr(receptor, 'Rfc');
    out.receptor_nombre = tagAttr(receptor, 'Nombre');

    out.uuid = tagAttr(firstTag(xml, 'TimbreFiscalDigital'), 'UUID');

    // Conceptos: los atributos van en la etiqueta de apertura; sus impuestos, dentro.
    let conceptIva = 0;
    for (const m of xml.matchAll(/<(?:[\w-]+:)?Concepto\b([^>]*?)(\/>|>([\s\S]*?)<\/(?:[\w-]+:)?Concepto>)/gi)) {
        const attrs = ` ${m[1]}`;
        const description = tagAttr(attrs, 'Descripcion') || '';
        if (!description) continue;
        const vat = sumIva(m[3] || '').total;
        conceptIva += vat;
        out.conceptos.push({
            description,
            quantity: num(tagAttr(attrs, 'Cantidad')) ?? 0,
            unit_price: num(tagAttr(attrs, 'ValorUnitario')) ?? 0,
            line_total: num(tagAttr(attrs, 'Importe')) ?? 0,
            discount: num(tagAttr(attrs, 'Descuento')),
            unit: tagAttr(attrs, 'Unidad') || tagAttr(attrs, 'ClaveUnidad'),
            product_code: tagAttr(attrs, 'ClaveProdServ'),
            sku: tagAttr(attrs, 'NoIdentificacion'),
            vat: vat || undefined,
        });
    }

    // Impuestos del comprobante: el bloque que queda fuera de Conceptos y del
    // Complemento. Sumar todos los Traslado del XML contaba el IVA dos veces
    // (el de cada partida y el resumen final).
    const resto = xml
        .replace(/<(?:[\w-]+:)?Conceptos\b[\s\S]*?<\/(?:[\w-]+:)?Conceptos>/i, '')
        .replace(/<(?:[\w-]+:)?Complemento\b[\s\S]*?<\/(?:[\w-]+:)?Complemento>/i, '');
    const globalIva = sumIva(resto);
    const iva = globalIva.found ? globalIva.total : conceptIva;
    out.iva = iva > 0 ? Number(iva.toFixed(2)) : undefined;
    out.retenciones = num(tagAttr(firstTag(resto, 'Impuestos'), 'TotalImpuestosRetenidos'));

    return out;
}
