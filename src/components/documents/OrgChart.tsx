import type { DigitalSection } from '@/lib/documents/schema';
import { orgAreas, orgConnectors, orgLabel, orgRoots } from '@/lib/documents/orgChart';

/** Parte un texto en renglones que caben en `width` (aproximado por ancho medio de carácter). */
function wrapText(value: string, width: number, size: number, bold: boolean) {
    const max = Math.max(8, Math.floor(width / (size * (bold ? 0.58 : 0.52))));
    const lines: string[] = [];
    for (const word of value.split(/\s+/).filter(Boolean)) {
        if (lines.length && (lines[lines.length - 1] + ' ' + word).length <= max) lines[lines.length - 1] += ' ' + word;
        else lines.push(word);
    }
    return lines;
}

/** Organigrama: cada caja con el puesto en negritas y la persona debajo; las
 *  líneas de dependencia van sin flechas y las vacantes con borde punteado. */
export default function OrgChart({ flow, title }: { flow: NonNullable<DigitalSection['flow']>; title: string }) {
    const roots = orgRoots(flow), areas = orgAreas(flow);
    const padding = 24;
    return <div className="mt-5 overflow-auto rounded-lg border border-neutral-700 bg-neutral-900 p-4" tabIndex={0} role="region" aria-label={`Organigrama: ${title}`}>
        <svg role="img" aria-label={title} viewBox={`${-padding} ${-padding} ${flow.width + padding * 2} ${flow.height + padding * 2}`} className="h-auto w-full" style={{ minWidth: Math.max(800, flow.width) }}>
            {orgConnectors(flow).map((points, index) => <polyline key={index} points={points.map(point => `${point.x},${point.y}`).join(' ')} fill="none" stroke="var(--ink-3)" strokeWidth={1.5} />)}
            {flow.nodes.map(node => {
                const { title: position, details } = orgLabel(node.label);
                const root = roots.has(node.id), area = areas.has(node.id), vacant = node.vacant === true;
                let titleSize = root ? 16 : 14, detailSize = 12.5;
                let titleLines: string[] = [], detailLines: string[] = [], block = 0;
                for (;;) {
                    titleLines = wrapText(position, node.width - 20, titleSize, true);
                    detailLines = details.flatMap(detail => wrapText(detail, node.width - 20, detailSize, false));
                    block = titleLines.length * titleSize * 1.25 + (detailLines.length ? 4 : 0) + detailLines.length * detailSize * 1.3;
                    if (block <= node.height - 12 || titleSize <= 10) break;
                    titleSize -= 1; detailSize -= 0.75;
                }
                const center = node.x + node.width / 2;
                let cursor = node.y + (node.height - block) / 2;
                const line = (value: string, size: number, height: number, weight: number, fill: string, italic = false) => {
                    const baseline = cursor + height / 2 + size * 0.35;
                    cursor += height;
                    return <tspan key={`${cursor}-${value}`} x={center} y={baseline} fontSize={size} fontWeight={weight} fill={fill} fontStyle={italic ? 'italic' : undefined}>{value}</tspan>;
                };
                const titleFill = root ? 'var(--brand-ink)' : vacant ? 'var(--ink-2)' : 'var(--ink-1)';
                const detailFill = root ? 'var(--brand-ink)' : vacant ? 'var(--ink-3)' : 'var(--ink-2)';
                const spans = titleLines.map(value => line(value, titleSize, titleSize * 1.25, 700, titleFill));
                if (detailLines.length) cursor += 4;
                spans.push(...detailLines.map(value => line(value, detailSize, detailSize * 1.3, 400, detailFill, vacant)));
                return <g key={node.id}><title>{node.label.replace(/\n/g, ' · ')}</title>
                    <rect x={node.x} y={node.y} width={node.width} height={node.height} rx="8"
                        fill={root ? 'var(--brand)' : area ? 'var(--brand-soft)' : 'var(--surface-1)'}
                        stroke={root ? 'var(--brand)' : area ? 'var(--brand-line)' : vacant ? 'var(--ink-3)' : 'var(--line-strong)'}
                        strokeWidth={area || root ? 1.5 : 1.25} strokeDasharray={vacant ? '6 4' : undefined} />
                    {area ? <rect x={node.x + 10} y={node.y} width={node.width - 20} height={3} rx="1.5" fill="var(--brand)" /> : null}
                    <text textAnchor="middle">{spans}</text>
                </g>;
            })}
        </svg>
    </div>;
}
