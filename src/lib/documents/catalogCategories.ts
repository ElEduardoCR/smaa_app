/** Categorías del catálogo de Control de Documentos: qué es cada documento (documento de calidad, instrucción de
 *  trabajo, formato, registro, minuta) y a qué proceso pertenece. Se deducen del código, el tipo y la clase digital,
 *  así que un documento nuevo cae solo en su categoría si respeta la nomenclatura (IT-PRD-02, COM-F-04…). */

export type CatalogCategory =
    | 'sgc' | 'instrucciones' | 'formatos' | 'registros' | 'minutas'
    | 'auditorias' | 'acciones' | 'produccion' | 'compras' | 'ventas' | 'rh' | 'administracion' | 'direccion';

/** En el orden en que se muestran. Las cinco primeras dicen qué es; las demás, de qué proceso. */
export const CATALOG_CATEGORIES: { key: CatalogCategory; label: string; hint: string }[] = [
    { key: 'sgc', label: 'Documentos de calidad', hint: 'Manual, política, procedimientos, planes, matrices y mapas de proceso' },
    { key: 'instrucciones', label: 'Instrucciones de trabajo', hint: 'Cómo hacer cada actividad, paso a paso (IT-…)' },
    { key: 'formatos', label: 'Formatos', hint: 'Formatos y listados que se llenan en el ERP' },
    { key: 'registros', label: 'Registros', hint: 'Formatos ya llenados (capturas) con su PDF' },
    { key: 'minutas', label: 'Minutas y asistencias', hint: 'Juntas, capacitaciones y listas de asistencia (ISO-F-21)' },
    { key: 'produccion', label: 'Producción y calidad', hint: 'Órdenes de trabajo, liberación, entregas, calibración y almacén' },
    { key: 'compras', label: 'Compras y proveedores', hint: 'Requisiciones, órdenes de compra y proveedores' },
    { key: 'ventas', label: 'Ventas', hint: 'Requisitos del cliente y cotizaciones' },
    { key: 'auditorias', label: 'Auditorías', hint: 'Programa, planes, listas de verificación y reportes' },
    { key: 'acciones', label: 'Acciones correctivas', hint: 'RAC y su seguimiento' },
    { key: 'rh', label: 'Recursos humanos', hint: 'Organigrama, puestos, competencias y capacitación' },
    { key: 'administracion', label: 'Administración y finanzas', hint: 'Presupuesto, facturación y cobranza' },
    { key: 'direccion', label: 'Dirección', hint: 'Revisión por la Dirección, planeación, contexto y objetivos' },
];

/** Formatos cuyas capturas son minutas de reunión o de capacitación. */
export const MINUTE_FORMS = new Set(['ISO-F-21']);

const startsWith = (code: string, prefixes: string[]) => prefixes.some(prefix => code === prefix || code.startsWith(`${prefix}-`));

/** Proceso al que pertenece un código. Las instrucciones de trabajo usan el proceso de su segundo segmento
 *  (IT-PRD-01 → Producción). Lo que es de todo el SGC (MAN-SGC-01, ISO-P-02…) no tiene proceso. */
export function processOfCode(code: string): CatalogCategory | null {
    const folio = code.trim().toUpperCase();
    const base = folio.startsWith('IT-') ? folio.slice(3) : folio;
    if (startsWith(base, ['ISO-F-08', 'ISO-F-18', 'ISO-P-04'])) return 'acciones';
    if (startsWith(base, ['ISO-F-09', 'ISO-F-10', 'ISO-F-11', 'ISO-F-12', 'ISO-F-13', 'ISO-F-17', 'ISO-P-03', 'PGR-ISO-01', 'DOC-ISO-01', 'AUD'])) return 'auditorias';
    if (startsWith(base, ['ISO-P-01', 'PGR-ISO-02', 'DOC-DIR-01', 'POL-ISO-01', 'ISO-F-19', 'ISO-F-20', 'DIR'])) return 'direccion';
    if (startsWith(base, ['GAD-F-03', 'GAD-F-04', 'DOC-GAD-01', 'COM'])) return 'compras';
    if (startsWith(base, ['VTA'])) return 'ventas';
    if (startsWith(base, ['PRD', 'CAL', 'ALM'])) return 'produccion';
    if (startsWith(base, ['RHU', 'DOC-RHU'])) return 'rh';
    if (startsWith(base, ['GAD', 'MANADM', 'MP-GAD', 'DOC-GAD'])) return 'administracion';
    return null;
}

/** Categorías de un documento controlado (plantilla). */
export function documentCategories(doc: { folio: string; digital_kind?: string | null }): CatalogCategory[] {
    const folio = doc.folio.trim().toUpperCase();
    const kind: CatalogCategory = folio.startsWith('IT-') ? 'instrucciones'
        : doc.digital_kind === 'form' || doc.digital_kind === 'register' ? 'formatos' : 'sgc';
    const process = processOfCode(folio);
    return process ? [kind, process] : [kind];
}

/** Categorías de un registro (captura) del formato `formFolio`. */
export function recordCategories(formFolio: string): CatalogCategory[] {
    const folio = formFolio.trim().toUpperCase();
    const categories: CatalogCategory[] = ['registros'];
    if (MINUTE_FORMS.has(folio)) categories.push('minutas');
    const process = processOfCode(folio);
    if (process) categories.push(process);
    return categories;
}

const SUMMARY_KEYS = ['tema', 'asunto', 'numero-rac', 'numero-auditoria', 'numero_auditoria', 'proceso-area', 'proceso', 'nombre-documento', 'periodo', 'fecha-corte'];

/** Texto corto para reconocer una captura en el catálogo: tema de la junta, número de auditoría o de RAC, proceso… */
export function recordSummary(values: Record<string, unknown> | null | undefined): string {
    if (!values) return '';
    const parts: string[] = [];
    for (const key of SUMMARY_KEYS) {
        const value = values[key];
        if (typeof value === 'string' && value.trim() && !parts.includes(value.trim())) parts.push(value.trim());
        if (parts.length === 2) break;
    }
    const text = parts.join(' · ');
    return text.length > 160 ? `${text.slice(0, 157)}…` : text;
}
