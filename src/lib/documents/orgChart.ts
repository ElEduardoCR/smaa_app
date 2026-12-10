import type { DigitalSection } from './schema';

/** Organigrama: diagrama con `layout: 'org'`. Cada caja es un puesto; su
 *  etiqueta lleva el puesto en la primera línea y la persona (o la vacante)
 *  en las siguientes. Lo comparten la pantalla y el PDF. */
export type OrgFlow = NonNullable<DigitalSection['flow']>;
export type OrgNode = OrgFlow['nodes'][number];
export type OrgPoint = { x: number; y: number };

export function isOrgChart(flow: OrgFlow | undefined): flow is OrgFlow {
    return flow?.layout === 'org';
}

export function orgLabel(label: string) {
    const [title = '', ...details] = label.split('\n').map(line => line.trim()).filter(Boolean);
    return { title, details };
}

/** Puestos sin jefe dentro del diagrama (normalmente, la Dirección). */
export function orgRoots(flow: OrgFlow) {
    const children = new Set(flow.edges.map(edge => edge.to));
    return new Set(flow.nodes.filter(node => !children.has(node.id)).map(node => node.id));
}

/** Puestos que dependen directamente de una raíz: las áreas. */
export function orgAreas(flow: OrgFlow) {
    const roots = orgRoots(flow);
    return new Set(flow.edges.filter(edge => roots.has(edge.from)).map(edge => edge.to));
}

/** Líneas de dependencia, en coordenadas del diagrama y sin flechas.
 *  - Hijos debajo del jefe y con sangría (dentro de su mitad izquierda): se
 *    apilan y cuelgan de un riel vertical a la izquierda.
 *  - Los demás: línea en «T» desde el centro inferior del jefe. */
export function orgConnectors(flow: OrgFlow): OrgPoint[][] {
    const byId = new Map(flow.nodes.map(node => [node.id, node]));
    const childrenOf = new Map<string, OrgNode[]>();
    for (const edge of flow.edges) {
        const child = byId.get(edge.to);
        if (!byId.has(edge.from) || !child) continue;
        childrenOf.set(edge.from, [...(childrenOf.get(edge.from) || []), child]);
    }
    const lines: OrgPoint[][] = [];
    for (const [parentId, children] of childrenOf) {
        const parent = byId.get(parentId)!;
        const bottom = parent.y + parent.height;
        const stacked = children.filter(child => child.x > parent.x && child.x < parent.x + parent.width / 2 && child.y >= bottom);
        const spread = children.filter(child => !stacked.includes(child));
        if (stacked.length) {
            const rail = parent.x + Math.min(...stacked.map(child => child.x - parent.x)) / 2;
            lines.push([{ x: rail, y: bottom }, { x: rail, y: Math.max(...stacked.map(child => child.y + child.height / 2)) }]);
            for (const child of stacked) lines.push([{ x: rail, y: child.y + child.height / 2 }, { x: child.x, y: child.y + child.height / 2 }]);
        }
        if (spread.length) {
            const center = parent.x + parent.width / 2;
            const below = spread.filter(child => child.y > bottom);
            const bus = below.length ? bottom + (Math.min(...below.map(child => child.y)) - bottom) / 2 : bottom;
            const xs = spread.map(child => child.x + child.width / 2);
            lines.push([{ x: center, y: bottom }, { x: center, y: bus }]);
            if (Math.min(center, ...xs) < Math.max(center, ...xs)) lines.push([{ x: Math.min(center, ...xs), y: bus }, { x: Math.max(center, ...xs), y: bus }]);
            for (const child of spread) lines.push([{ x: child.x + child.width / 2, y: bus }, { x: child.x + child.width / 2, y: child.y }]);
        }
    }
    return lines;
}
