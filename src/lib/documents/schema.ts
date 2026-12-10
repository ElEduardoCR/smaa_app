export type DigitalField = {
    key: string;
    label: string;
    type?: 'text' | 'textarea' | 'number' | 'date' | 'select' | 'checkbox' | 'signature';
    required?: boolean;
    options?: string[];
    min?: number;
    max?: number;
    readOnly?: boolean;
    placeholder?: string;
};

export type DigitalRow = Record<string, string | number | boolean | null>;
export type DigitalValues = Record<string, string | number | boolean | null | DigitalRow[]>;
export type DigitalTable = {
    key: string;
    label: string;
    columns: DigitalField[];
    initialRows?: DigitalRow[];
    minRows?: number;
    maxRows?: number;
    fixedRows?: boolean;
};
export type DigitalSection = {
    title: string;
    paragraphs?: string[];
    fields?: DigitalField[];
    table?: DigitalTable;
    flow?: {
        nodes: { id: string; label: string; x: number; y: number; width: number; height: number; decision?: boolean; vacant?: boolean }[];
        edges: { from: string; to: string; label?: string }[];
        width: number;
        height: number;
        /** 'org': organigrama (puesto y persona por caja, líneas de dependencia sin flechas). */
        layout?: 'org';
    };
};
/** Persona que firma la emisión de un documento controlado. */
export type DigitalIssuer = { name: string; role: string };
/** Quién elabora, revisa y aprueba la versión vigente del documento. Se imprime
 *  al final del PDF para firmarlo a mano; el escaneo firmado se sube en la
 *  ficha del documento. */
export type DigitalIssuance = { preparedBy: DigitalIssuer; reviewedBy: DigitalIssuer; approvedBy: DigitalIssuer };
export type DigitalTemplate = {
    key: string;
    code: string;
    title: string;
    kind: 'form' | 'document' | 'process_map' | 'presentation' | 'register';
    area: string;
    priority: number;
    sourceFiles: string[];
    sourceIsExample: boolean;
    description: string;
    needsAdaptation?: boolean;
    captureEnabled?: boolean;
    relatedCodes?: string[];
    normativeBaseline?: string;
    transitionNote?: string;
    sourceEvidence?: { label: string; fileName: string; sha256: string; storagePath: string }[];
    issuance?: DigitalIssuance;
    sections: DigitalSection[];
};

/** Campos que se capturan (clave y tipo), sin textos. Dos plantillas con la
 *  misma forma aceptan los mismos valores, así que un borrador puede pasar a la
 *  revisión vigente del formato sin perder datos. */
export function captureShape(template: Pick<DigitalTemplate, 'sections'>): string {
    const keys: string[] = [];
    for (const section of template.sections || []) {
        for (const field of section.fields || []) keys.push(`f:${field.key}:${field.type || 'text'}`);
        if (section.table) {
            keys.push(`t:${section.table.key}`);
            for (const column of section.table.columns) keys.push(`c:${section.table.key}.${column.key}:${column.type || 'text'}`);
        }
    }
    return keys.sort().join('|');
}

export function sameCaptureShape(a: Pick<DigitalTemplate, 'sections'> | null | undefined, b: Pick<DigitalTemplate, 'sections'> | null | undefined): boolean {
    return !!a && !!b && captureShape(a) === captureShape(b);
}

export function initialDigitalValues(template: DigitalTemplate): DigitalValues {
    const values: DigitalValues = {};
    for (const section of template.sections) {
        for (const field of section.fields || []) values[field.key] = field.type === 'checkbox' ? false : '';
        if (section.table) {
            const table = section.table;
            values[table.key] = table.initialRows?.map(row => ({ ...row })) ||
                Array.from({ length: table.minRows ?? 1 }, () => Object.fromEntries(table.columns.map(field => [field.key, ''])));
        }
    }
    return values;
}
