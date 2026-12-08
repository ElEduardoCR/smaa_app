/** Datos comunes del simulacro de auditoría interna AI-2026-01. */
export const AUDIT = 'AI-2026-01';
export const CONVENTION = 'Simulacro de auditoría interna. La evidencia documental y de registros proviene del ERP con corte al 30/11/2026; las respuestas de entrevistas y las observaciones en piso marcadas como simuladas no ocurrieron y deben confirmarse antes de usarse como evidencia.';

export const P = {
    irving: 'Irving Alberto Cortez Peña',
    eduardo: 'Jose Eduardo Castañeda Regalado',
    ernesto: 'Ernesto Macías Sánchez',
    paulina: 'Paulina Delgado',
    alejandro: 'Alejandro Rocha Rez',
    cesar: 'Cesar Yeredh Cortez Mendoza',
    jorge: 'Jorge Escárcega',
    mikel: 'Mikel',
    kimberly: 'Kimberly Yamileth Madrid Saavedra',
    andres: 'Andrés Cardona',
} as const;

export const ROLE = {
    irving: `${P.irving} (Director General)`,
    eduardo: `${P.eduardo} (Coordinador ISO)`,
    ernesto: `${P.ernesto} (Producción)`,
    paulina: `${P.paulina} (Compras, Calidad y Administración)`,
};

export type Category = 'No conformidad mayor' | 'No conformidad menor' | 'Observación' | 'Oportunidad de mejora' | 'Sin hallazgo';
export const S: Category = 'Sin hallazgo';
export const m: Category = 'No conformidad menor';
export const M: Category = 'No conformidad mayor';
export const O: Category = 'Observación';
export const OM: Category = 'Oportunidad de mejora';

/** [requisito, criterio (pregunta de la lista real), resultado, evidencia, categoría] */
export type Row = [string, string, 'C' | 'NC', string, Category];

export type Checklist = {
    proceso: string; ficha: string; requisitos: string; fecha: string; horario: string;
    auditor: string; auditado: string; resumen: { ncm: number; ncmenor: number; obs: number; om: number };
    origen: 'Lista de SMAA' | 'Lista elaborada con la estructura de las listas de SMAA';
    rows: Row[];
};

/** Referencia a un hallazgo ya registrado en otra lista, para no contarlo dos veces. */
export const ref = (rac: string, note: string) => `${note} Hallazgo registrado en ${rac}; no se cuenta de nuevo en esta lista.`;
