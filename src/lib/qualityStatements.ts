// Política de calidad, misión y visión para la pantalla de inicio.
//
// No se capturan aparte: se leen de los documentos controlados que ya los
// contienen, así el inicio cambia solo cuando el documento se revisa.
//   - POL-ISO-01, sección «Política de calidad de SMAA…».
//   - PGR-ISO-02, sección «2 Misión visión y valores» (párrafos «Misión: …» y «Visión: …»).

export const POLICY_FOLIO = 'POL-ISO-01';
export const STRATEGY_FOLIO = 'PGR-ISO-02';

export type StatementSource = {
    documentId: string;
    folio: string;
    title: string;
    version: string | null;
    status: string;
};

export type QualityStatements = {
    policy: { intro: string[]; commitments: string[]; closing: string | null; source: StatementSource } | null;
    mission: { text: string; source: StatementSource } | null;
    vision: { text: string; source: StatementSource } | null;
};

export type StatementDocument = {
    id: string;
    folio: string;
    title: string;
    version: string | null;
    status: string;
    template_schema: unknown;
};

type Section = { title?: unknown; paragraphs?: unknown };

function sectionsOf(doc: StatementDocument): { title: string; paragraphs: string[] }[] {
    const sections = (doc.template_schema as { sections?: Section[] } | null)?.sections;
    if (!Array.isArray(sections)) return [];
    return sections.map((s) => ({
        title: typeof s.title === 'string' ? s.title : '',
        paragraphs: Array.isArray(s.paragraphs) ? s.paragraphs.filter((p): p is string => typeof p === 'string' && p.trim() !== '').map((p) => p.trim()) : [],
    }));
}

function sourceOf(doc: StatementDocument): StatementSource {
    return { documentId: doc.id, folio: doc.folio, title: doc.title, version: doc.version, status: doc.status };
}

/** «brindar soluciones…» → «Brindar soluciones…». */
function capitalize(text: string): string {
    return text ? text.charAt(0).toLocaleUpperCase('es-MX') + text.slice(1) : text;
}

function labeled(paragraphs: string[], label: RegExp): string | null {
    for (const p of paragraphs) {
        const m = p.match(label);
        if (m) return capitalize(p.slice(m[0].length).trim());
    }
    return null;
}

export function extractQualityStatements(docs: StatementDocument[]): QualityStatements {
    const result: QualityStatements = { policy: null, mission: null, vision: null };

    const policyDoc = docs.find((d) => d.folio === POLICY_FOLIO);
    if (policyDoc) {
        const section = sectionsOf(policyDoc).find((s) => /^pol[ií]tica de (la )?calidad/i.test(s.title));
        if (section && section.paragraphs.length) {
            const paragraphs = [...section.paragraphs];
            const closing = paragraphs.length > 2 && /^esta pol[ií]tica/i.test(paragraphs[paragraphs.length - 1]) ? paragraphs.pop()! : null;
            const listStart = paragraphs.findIndex((p) => /^nos comprometemos/i.test(p));
            result.policy = {
                intro: listStart >= 0 ? paragraphs.slice(0, listStart) : paragraphs,
                commitments: listStart >= 0 ? paragraphs.slice(listStart) : [],
                closing,
                source: sourceOf(policyDoc),
            };
        }
    }

    const strategyDoc = docs.find((d) => d.folio === STRATEGY_FOLIO);
    if (strategyDoc) {
        const paragraphs = sectionsOf(strategyDoc).filter((s) => /misi[oó]n/i.test(s.title)).flatMap((s) => s.paragraphs);
        const mission = labeled(paragraphs, /^misi[oó]n\s*:/i);
        const vision = labeled(paragraphs, /^visi[oó]n\s*:/i);
        if (mission) result.mission = { text: mission, source: sourceOf(strategyDoc) };
        if (vision) result.vision = { text: vision, source: sourceOf(strategyDoc) };
    }

    return result;
}
