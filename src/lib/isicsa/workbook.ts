import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { roundMoney } from "@/lib/pricing";

export interface IsicsaQuotation {
    quotation_number: string;
    title: string | null;
    created_at: string;
    seller: string | null;
    delivery_time: string | null;
    delivery_date: string | null;
    terms_conditions: string | null;
    subtotal: number;
    client: {
        business_name: string;
        phone: string | null;
        email: string | null;
        payment_days: number | null;
        requires_advance: boolean | null;
        advance_pct: number | null;
    };
    items: {
        description: string;
        extra_note: string | null;
        quantity: number;
        item_type: string | null;
        unit_price: number;
        line_total: number;
    }[];
}

// La plantilla local ya contiene el logo, estilos, membrete y la hoja oculta.
// Solo se rellenan las celdas vacías y se repite la fila 19 para las partidas.
const FIRST_ITEM = 19;
const TOTAL = 42;
const LAST_ROW = 58;
const SHEET = "xl/worksheets/sheet1.xml";
const BOOK = "xl/workbook.xml";

type Cell = string | number | { formula: string; value: number };
type Values = Record<string, Cell>;

function cellXml(value: Cell): string {
    if (typeof value === "number") return `><x:v>${value}</x:v></x:c>`;
    if (typeof value === "object") return `><x:f>${value.formula}</x:f><x:v>${value.value}</x:v></x:c>`;
    // Los textos de cliente se escriben como texto literal, incluso si empiezan con "=".
    const text = value.replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, "")
        .replace(/_x[0-9a-f]{4}_/gi, match => "_x005F_" + match.slice(1))
        .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
    return ` t="inlineStr"><x:is><x:t xml:space="preserve">${text}</x:t></x:is></x:c>`;
}

// Se renumeran antes de insertar el texto para no interpretar datos como referencias.
function fillRow(template: string, row: number, values: Values, height?: number) {
    let xml = template.replace(/\br="([A-Z]*)\d+"/g, (_, col) => `r="${col}${row}"`);
    if (height) {
        xml = xml.replace(/<x:row [^>]*>/, `<x:row r="${row}" ht="${height}" customHeight="1">`);
    }
    return xml.replace(/<x:c r="([A-Z]+)\d+" s="\d+"\s*\/>/g, (cell, col) =>
        values[col] === undefined ? cell : cell.replace(/\s*\/>$/, () => cellXml(values[col])));
}

function heightFor(text: string) {
    if (text.length > 32767) throw new Error("Un texto supera el límite de 32,767 caracteres por celda de Excel.");
    const lines = text.split("\n").reduce((sum, part) => sum + Math.max(1, Math.ceil(part.length / 65)), 0);
    return Math.min(409, 15 * lines + 4);
}

function quotationDate(iso: string) {
    // Fecha del documento en la zona de la planta, independientemente del navegador.
    const day = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Chihuahua" }).format(new Date(iso));
    return (Date.parse(day) - Date.UTC(1899, 11, 30)) / 86400000;
}

function headerAndTerms(quote: IsicsaQuotation) {
    const { client } = quote;
    const delivery = [quote.delivery_time, quote.delivery_date?.split("-").reverse().join("/")].filter(Boolean).join(" · ");
    const credit = client.payment_days && client.payment_days > 0 ? `CRÉDITO A ${client.payment_days} DÍAS` : "DE CONTADO";
    const advance = client.requires_advance
        ? (client.advance_pct ? `ANTICIPO: ${client.advance_pct}%` : "SE REQUIERE ANTICIPO") : "";
    return {
        8: { C: client.business_name, D: `No. ${quote.quotation_number}` },
        9: { C: client.phone || "" },
        10: { C: client.email || "", G: quotationDate(quote.created_at) },
        15: { C: quote.title?.trim() || quote.items[0].description.split("\n")[0] },
        44: { C: quote.terms_conditions?.trim() || "" },
        49: { C: delivery ? `TIEMPO DE ENTREGA: ${delivery}` : "" },
        51: { C: advance },
        52: { C: `PAGO: ${credit}` },
        58: { C: quote.seller?.trim() || "ISICSA" },
    };
}

export function buildIsicsaWorkbook(template: Uint8Array, quote: IsicsaQuotation) {
    const { items } = quote;
    if (!quote.client?.business_name || !items?.length) throw new Error("Falta el cliente o las partidas de la cotización.");
    const files = unzipSync(template);
    const sheet = strFromU8(files[SHEET]);
    const book = strFromU8(files[BOOK]);
    const rowTemplate = sheet.match(/<x:row r="19"[^>]*>[\s\S]*?<\/x:row>/)?.[0];
    if (!rowTemplate || !sheet.includes('r="G42"')) throw new Error("No se pudo leer la plantilla ISICSA.");

    const fields: Record<number, Values> = headerAndTerms(quote);
    const extra = Math.max(0, items.length - (TOTAL - FIRST_ITEM));
    let subtotal = 0;
    let extraHeight = 0;
    const detail = items.map((item, index) => {
        const row = FIRST_ITEM + index;
        const description = [item.description, item.extra_note].filter(Boolean).join("\n");
        const height = heightFor(description);
        extraHeight += height - 15;
        const quantity = Number(item.quantity);
        const unit = Number(item.unit_price);
        const amount = Number(item.line_total);
        if (![quantity, unit, amount].every(Number.isFinite) || quantity <= 0) throw new Error("Importe o cantidad inválidos.");
        subtotal += amount;
        // Las ventas antiguas guardaban el unitario redondeado. En ese caso prevalece el importe registrado.
        const line = roundMoney(quantity * unit) === amount
            ? { formula: `ROUND(D${row}*F${row},2)`, value: amount } : amount;
        return fillRow(rowTemplate, row, {
            B: index + 1, C: description, D: quantity, E: item.item_type === "service" ? "Serv." : "Pz", F: unit, G: line,
        }, height);
    }).join("");

    subtotal = roundMoney(subtotal);
    if (subtotal !== roundMoney(Number(quote.subtotal))) {
        throw new Error("El subtotal no coincide con las partidas. Revisa la cotización antes de exportar.");
    }
    fields[TOTAL] = { G: { formula: `SUM(G${FIRST_ITEM}:G${TOTAL + extra - 1})`, value: subtotal } };
    const longQuote = extra * 15 + extraHeight + heightFor(String(fields[44].C)) > 165;
    // En impresiones largas Excel calcula la paginación. Se repite el encabezado
    // con el folio y se imprime el número real de hoja al pie de cada página.
    fields[12] = longQuote ? { D: "PARTIDAS", G: items.length } : { D: "HOJA", G: "1 DE 1" };
    let workbook = book.replace("$G$58</x:definedName>", () => `$G$${LAST_ROW + extra}</x:definedName>`);
    let layout = sheet;
    if (longQuote) {
        workbook = workbook.replace("</x:definedNames>", () =>
            `<x:definedName name="_xlnm.Print_Titles" localSheetId="0">'COTIZACION  (2)'!$1:$17</x:definedName></x:definedNames>`);
        layout = sheet.replace('fitToHeight="1"', 'fitToHeight="0"')
            .replace('bottom="0" header="0" footer="0"', 'bottom="0.5" header="0" footer="0.2"')
            .replace("<x:drawing ", "<x:headerFooter><x:oddFooter>&amp;C&amp;P DE &amp;N</x:oddFooter></x:headerFooter><x:drawing ");
    }
    const output = layout
        .replace(/<x:mergeCell ref="([A-Z]+)(\d+):([A-Z]+)(\d+)"/g, (tag, a, from, b, to) =>
            Number(from) < TOTAL ? tag : `<x:mergeCell ref="${a}${Number(from) + extra}:${b}${Number(to) + extra}"`)
        .replace(/<x:row r="(\d+)"[^>]*>[\s\S]*?<\/x:row>/g, (xml, key) => {
            const row = Number(key);
            if (row === FIRST_ITEM) return detail;
            if (row > FIRST_ITEM && row < FIRST_ITEM + items.length && row < TOTAL) return "";
            const values = fields[row] || {};
            const height = typeof values.C === "string" && values.C ? heightFor(values.C) : undefined;
            return fillRow(xml, row >= TOTAL ? row + extra : row, values, height);
        });
    files[SHEET] = strToU8(output);
    files[BOOK] = strToU8(workbook);
    return zipSync(files);
}
