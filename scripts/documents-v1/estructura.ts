/** Estructura de puestos de SMAA: la comparten el organigrama DOC-RHU-01 y las
 *  descripciones de puestos DOC-RHU-02, para que ambos documentos tengan los
 *  mismos puestos, las mismas dependencias y las mismas personas.
 *  Última actualización: 10-dic-2026 (Ventas y Compras dentro de Administración). */
import type { DigitalSection, DigitalTemplate } from '../../src/lib/documents/schema';
import { readDigitalTemplate } from '../../src/lib/documents/validation';

export const ORG_CODE = 'DOC-RHU-01';

type Node = NonNullable<DigitalSection['flow']>['nodes'][number];

// Dirección arriba; las cuatro áreas en una fila; los puestos de cada área se
// apilan debajo con sangría por nivel (la app y el PDF trazan el riel de dependencia).
const W = 260, PITCH = 300, LEFT = 20, AREA_Y = 142, STACK_Y = 250, STEP = 86, INDENT = 30;
const WIDTH = LEFT * 2 + PITCH * 3 + W;
const COLUMNS = { administracion: 0, produccion: 1, ingenieria: 2, calidad: 3 } as const;

export type Position = {
    id: string;
    title: string;
    /** Persona que ocupa el puesto; cada `\n` es un renglón más en la caja del organigrama. */
    person: string;
    parent: string | null;
    column: number;
    depth: number;
    /** Lugar en la pila de su columna; -1 para Dirección y las áreas. */
    index: number;
    vacant?: boolean;
};

const P = (id: string, title: string, person: string, parent: string | null, column: number, depth: number, index: number, vacant?: boolean): Position =>
    ({ id, title, person, parent, column, depth, index, ...(vacant ? { vacant } : {}) });

/** En el orden en que se leen (tabla del organigrama y descripciones de puestos). */
export const POSITIONS: Position[] = [
    P('direccion', 'Dirección General', 'Irving Cortez', null, -1, 0, -1),
    P('administracion', 'Administración', 'Irving Cortez y Eduardo Castañeda', 'direccion', COLUMNS.administracion, 0, -1),
    P('ventas', 'Ventas', 'Irving Cortez\nCon apoyo del auxiliar administrativo', 'administracion', COLUMNS.administracion, 1, 0),
    P('compras', 'Compras', 'A cargo del auxiliar administrativo', 'administracion', COLUMNS.administracion, 1, 1),
    P('auxiliar-administrativo', 'Auxiliar administrativo', 'Vacante: lo cubren Eduardo Castañeda e Irving Cortez', 'administracion', COLUMNS.administracion, 1, 2, true),
    P('calidad', 'Calidad e ISO', 'Eduardo Castañeda', 'direccion', COLUMNS.calidad, 0, -1),
    P('ingenieria', 'Ingeniería', 'Irving Cortez', 'direccion', COLUMNS.ingenieria, 0, -1),
    P('ingenieria-cnc', 'Ingeniería CNC', 'Eduardo Castañeda', 'ingenieria', COLUMNS.ingenieria, 1, 0),
    P('ingenieria-soldadura', 'Ingeniería de soldadura', 'Irving Cortez', 'ingenieria', COLUMNS.ingenieria, 1, 1),
    P('ingenieria-automatizacion', 'Ingeniería de automatización', 'Ernesto Macías', 'ingenieria', COLUMNS.ingenieria, 1, 2),
    P('produccion', 'Producción', 'Irving Cortez', 'direccion', COLUMNS.produccion, 0, -1),
    P('produccion-automatizacion', 'Producción, automatización y entregas', 'Ernesto Macías', 'produccion', COLUMNS.produccion, 1, 0),
    P('operador-cnc', 'Operador CNC', 'Eduardo Castañeda', 'produccion-automatizacion', COLUMNS.produccion, 2, 1),
    P('operador-soldadura', 'Operador de soldadura', 'Jorge Escárcega', 'produccion-automatizacion', COLUMNS.produccion, 2, 2),
    P('operador-multifuncional', 'Operador multifuncional', 'Andrés Lechuga', 'produccion-automatizacion', COLUMNS.produccion, 2, 3),
    P('auxiliar-operativo', 'Auxiliar operativo', 'Vacante: lo cubren Andrés Lechuga y Ernesto Macías', 'produccion-automatizacion', COLUMNS.produccion, 2, 4, true),
];

const byId = new Map(POSITIONS.map(p => [p.id, p]));

export function position(id: string): Position {
    const found = byId.get(id);
    if (!found) throw new Error(`No existe el puesto ${id}.`);
    return found;
}

export const parentTitle = (p: Position) => p.parent ? position(p.parent).title : null;
export const childTitles = (p: Position) => POSITIONS.filter(c => c.parent === p.id).map(c => c.title);

/** Persona en un renglón, para tablas. */
export const personLine = (p: Position) => (p.vacant ? p.person.replace(/^Vacante: /, 'Vacante; ') : p.person).replace(/\n/g, '. ');

function place(p: Position): Node {
    const base = { id: p.id, label: `${p.title}\n${p.person}`, ...(p.vacant ? { vacant: true } : {}) };
    if (!p.parent) return { ...base, x: (WIDTH - 300) / 2, y: 10, width: 300, height: 72 };
    if (p.index < 0) return { ...base, x: LEFT + p.column * PITCH, y: AREA_Y, width: W, height: 72 };
    return { ...base, x: LEFT + p.column * PITCH + p.depth * INDENT, y: STACK_Y + p.index * STEP, width: W - p.depth * INDENT, height: 72 };
}

const AUTHORITIES = [
    'Calidad e ISO coordina el Sistema de Gestión de Calidad y mantiene relación funcional con todos sus procesos. La representación de puestos y nombres no asigna ni modifica permisos de cuentas de la app.',
    'Las líneas del organigrama indican de quién depende cada puesto. Una persona puede ocupar más de un puesto; mientras un puesto está vacante, lo cubren las personas indicadas.',
    'Ventas y Compras forman parte de Administración: Ventas está a cargo de Irving Cortez con apoyo del auxiliar administrativo, y Compras la realiza el auxiliar administrativo.',
    'La estructura deberá revisarse cuando cambien puestos, suplencias o facultades. La descripción, responsabilidades, autoridad y requisitos de cada puesto se conservan en DOC-RHU-02 y el proceso de personal en RHU-01.',
];

function sectionOf(doc: DigitalTemplate, title: string): DigitalSection {
    const found = doc.sections.find(s => s.title === title);
    if (!found) throw new Error(`${doc.code}: no existe la sección «${title}».`);
    return found;
}

export function organigrama(current: DigitalTemplate): DigitalTemplate {
    const doc = JSON.parse(JSON.stringify(current)) as DigitalTemplate;
    if (doc.code !== ORG_CODE) throw new Error(`Se esperaba ${ORG_CODE} y llegó ${doc.code}.`);
    const nodes = POSITIONS.map(place);
    const edges = POSITIONS.filter(p => p.parent).map(p => ({ from: p.parent!, to: p.id }));
    sectionOf(doc, 'Estructura organizacional').flow = {
        layout: 'org', nodes, edges, width: WIDTH,
        height: Math.max(...nodes.map(n => n.y + n.height)) + 12,
    };
    const table = sectionOf(doc, 'Puestos y personas').table;
    if (!table || table.key !== 'puestos-referencia') throw new Error(`${ORG_CODE}: falta la tabla de puestos.`);
    table.columns = [
        { key: 'puesto', type: 'text', label: 'Puesto', readOnly: true },
        { key: 'persona', type: 'text', label: 'Persona', readOnly: true },
        { key: 'depende', type: 'text', label: 'Depende de', readOnly: true },
    ];
    table.initialRows = POSITIONS.map(p => ({ puesto: p.title, persona: personLine(p), depende: parentTitle(p) || '—' }));
    const authorities = sectionOf(doc, 'Relación funcional y autoridades');
    if (!authorities.paragraphs?.[0]?.startsWith('Calidad e ISO coordina el Sistema de Gestión de Calidad')) throw new Error(`${ORG_CODE}: el texto de autoridades cambió.`);
    authorities.paragraphs = AUTHORITIES;
    return readDigitalTemplate(doc);
}
