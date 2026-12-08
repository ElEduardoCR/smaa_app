/** DOC-ISO-01: banco de preguntas por proceso, tomado de las listas de verificación
 * de AI-2026-01, para preparar las listas ISO-F-10 de las siguientes auditorías. */
import type { DigitalSection, DigitalTemplate } from '../../src/lib/documents/schema';
import type { Checklist } from './common';
import { accionesCorrectivas, auditoriasInternas, controlCambios, informacionDocumentada } from './checklists-sgc';
import { administracionFinanzas, comunicacion, quejas, recursosHumanos, satisfaccion } from './checklists-apoyo';
import { compras, produccion, revisionDireccion, ventas } from './checklists-direccion';

const lists: Checklist[] = [revisionDireccion, ventas, compras, produccion, administracionFinanzas, recursosHumanos, comunicacion, quejas, satisfaccion,
    informacionDocumentada, controlCambios, auditoriasInternas, accionesCorrectivas];

const section = (c: Checklist, i: number): DigitalSection => ({
    title: `${i + 1}. ${c.proceso}`,
    paragraphs: [`Documentos de referencia: ${c.ficha}. Requisitos: ${c.requisitos}.${c.origen === 'Lista de SMAA' ? '' : ' Lista elaborada con la estructura de las listas de SMAA para cubrir el capítulo 8.'}`],
    table: { key: `proceso-${i + 1}`, label: c.proceso, columns: [{ key: 'requisito', label: 'REQ' }, { key: 'pregunta', label: 'Contra qué se audita', type: 'textarea' }],
        initialRows: c.rows.map(([requisito, pregunta]) => ({ requisito, pregunta })) },
});

export const questionBank: DigitalTemplate = {
    key: 'banco-listas-verificacion', code: 'DOC-ISO-01', title: 'Listas de verificación por proceso', kind: 'document', area: 'ISO', priority: 22,
    sourceFiles: [], sourceIsExample: false, captureEnabled: false,
    description: 'Preguntas de auditoría interna por proceso y requisito. Se copian a ISO-F-10 al preparar cada auditoría y se actualizan con los hallazgos y los cambios del SGC.',
    relatedCodes: ['ISO-P-03', 'ISO-F-10', 'ISO-F-17', 'PGR-ISO-01'],
    sections: [
        { title: 'Uso', paragraphs: [
            'El auditor selecciona las preguntas del proceso, agrega las de los cambios y RAC abiertas y las registra en ISO-F-10 con la evidencia objetiva de cada una.',
            'Las preguntas de las listas de SMAA se conservan con su redacción. Ventas, Compras y Producción usan listas elaboradas con la misma estructura durante la auditoría AI-2026-01.',
            'Borrador elaborado el 08/12/2026 como acción derivada de la RAC-2026-08. Requiere revisión y aprobación en el módulo Documentos del ERP.',
        ] },
        ...lists.map(section),
    ],
};
