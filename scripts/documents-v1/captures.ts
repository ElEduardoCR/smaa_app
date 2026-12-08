/** Ajustes a las capturas en borrador de la auditoría AI-2026-01 por la decisión
 *  de alcance «a plano del cliente» (8.3 excluido). Las OT observadas se conservan
 *  como evidencia: lo que cambia es la lectura del hallazgo (alcance sin determinar
 *  y exclusión sin justificar) y las acciones (exclusión justificada y control en
 *  Ventas en lugar de un proceso de diseño).
 *
 *  Cada edición indica la ruta del valor y, si aplica, el texto exacto que se
 *  sustituye; si el texto ya no está, la captura no se toca. */
import type { DigitalValues } from '../../src/lib/documents/schema';

export type CaptureEdit = { path: string; to: string; from?: string };

const RAC01_DESCRIPTION = 'SMAA no ha determinado ni documentado el alcance del SGC ni la justificación de los requisitos que no aplican. Hay órdenes de trabajo de automatización y fixtures en las que SMAA definió la solución técnica sin un criterio para decidir si el pedido estaba dentro del alcance.';
const RAC01_REQUIREMENT = '4.3 Alcance del SGC (exclusión del 8.3 no determinada ni justificada)';
const RAC01_PROGRESS_FROM = '(MAN-SGC-01, ING-P-01 e ING-F-01 en borrador en el ERP)';
const RAC01_PROGRESS_TO = '(MAN-SGC-01 y DOC-DIR-01 en el ERP; ING-P-01 e ING-F-01 retirados y referencias a diseño eliminadas)';

export const CAPTURE_EDITS: Record<string, CaptureEdit[]> = {
    'ISO-F-08/2026/0001': [
        { path: 'requisito-iso', to: RAC01_REQUIREMENT },
        { path: 'hallazgo-contra', from: 'ISO 9001, apartados 4.3 y 8.3;', to: 'ISO 9001, apartado 4.3 (justificación de la exclusión del 8.3);' },
        { path: 'descripcion-hallazgo', to: `${RAC01_DESCRIPTION} Impacto: el organismo de certificación no puede delimitar el certificado, y un pedido que requiera diseño podría entrar al SGC sin los controles del 8.3.` },
        { path: 'evidencia-hallazgo', from: '2) OT con solución técnica definida por SMAA y sin planificación, revisión, verificación ni validación registradas:',
            to: '2) OT en las que SMAA definió la solución técnica, sin un criterio documentado para decidir si estaban dentro del alcance:' },
        { path: 'evidencia-hallazgo', from: '3) ISO-F-16 asigna a Ingeniería la responsabilidad de «Diseño y desarrollo de soluciones», mientras VTA-01 y PRD-01 registran que la fuente documental propone excluir diseño del alcance y que el soporte de no aplicabilidad aún debe verificarse.',
            to: '3) ISO-F-16 asignaba a Ingeniería «Diseño y desarrollo de soluciones», mientras VTA-01 y PRD-01 planteaban excluir el diseño sin una justificación documentada.' },
        { path: 'evidencia-hallazgo', from: 'Requisito: determinar los límites y la aplicabilidad del SGC y, si la organización diseña, establecer un proceso de diseño y desarrollo.',
            to: 'Requisito: determinar los límites y la aplicabilidad del SGC y justificar todo requisito que no aplique.' },
        { path: 'causa-raiz', from: '3. ¿Por qué el diseño quedó fuera de hecho? Porque se consideró que SMAA «fabrica sobre pedido» y no se analizó que en automatización y fixtures SMAA define la solución. 4. ¿Por qué no se analizó? Porque no hay responsable de Ingeniería con funciones de diseño definidas ni un criterio para saber cuándo un pedido implica diseño. Causa raíz: falta un método de planificación del SGC que determine alcance y aplicabilidad a partir de los productos reales, y falta un responsable designado del diseño.',
            to: '3. ¿Por qué no se decidió si el diseño estaba dentro del alcance? Porque se consideró que SMAA «fabrica sobre pedido» y no se analizaron los pedidos de automatización y fixtures en los que SMAA define la solución. 4. ¿Por qué no se analizó? Porque Ventas no tiene un criterio para identificar, antes de comprometerse, los pedidos que requieren diseño. Causa raíz: falta un método de planificación del SGC que determine alcance y aplicabilidad a partir de los productos reales, y falta un criterio en Ventas para identificar los pedidos fuera del alcance.' },
        { path: 'correcciones.0.descripcion', to: 'Redactar el Manual del SGC con el alcance a plano del cliente y la exclusión justificada del 8.3 (MAN-SGC-01), y la tabla de aplicabilidad DOC-DIR-01.' },
        { path: 'correcciones.0.evidencia', to: 'MAN-SGC-01 y DOC-DIR-01 versión 1.0 en el módulo Documentos del ERP.' },
        { path: 'correcciones.1.descripcion', to: 'Retirar ING-P-01 e ING-F-01 y quitar las referencias a diseño de VTA-01, VTA-F-01, PRD-01, PRD-F-03, ISO-F-16, DOC-RHU-02 y PGR-ISO-02.' },
        { path: 'correcciones.1.evidencia', to: 'Documentos versión 1.0 en el módulo Documentos del ERP y bitácora de cambios.' },
        { path: 'acciones-correctivas.0.descripcion', to: 'Aprobar MAN-SGC-01 y DOC-DIR-01 y publicarlos como vigentes.' },
        { path: 'acciones-correctivas.0.evidencia', to: 'Escaneo firmado en la ficha de cada documento.' },
        { path: 'acciones-correctivas.1.descripcion', to: 'Aprobar VTA-F-01 con la verificación del plano o especificación aprobada por el cliente y la identificación de pedidos fuera del alcance.' },
        { path: 'acciones-correctivas.1.evidencia', to: 'VTA-F-01 versión 1.0 vigente.' },
        { path: 'acciones-correctivas.1.responsable', to: 'Jose Eduardo Castañeda Regalado' },
        { path: 'acciones-correctivas.1.fecha-compromiso', to: '2027-01-15' },
        { path: 'acciones-correctivas.2.descripcion', to: 'Aplicar VTA-F-01 a los pedidos nuevos de automatización y fixtures de enero y febrero de 2027.' },
        { path: 'acciones-correctivas.2.evidencia', to: 'Capturas de VTA-F-01 con la verificación del plano o especificación llena.' },
        { path: 'acciones-correctivas.2.responsable', to: 'Irving Alberto Cortez Peña' },
        { path: 'acciones-correctivas.3.descripcion', to: 'Capacitar a Dirección, Ventas e Ingeniería en el alcance del SGC y en el criterio para identificar los pedidos que requieren diseño.' },
        { path: 'comentarios-eficacia', to: 'Criterio: alcance aprobado y sin contradicciones de razón social; 100 % de los pedidos nuevos de automatización y fixtures de enero y febrero de 2027 con VTA-F-01 que confirma el plano o especificación aprobada por el cliente o los identifica como fuera del alcance. Verificación programada: 31/03/2027 y auditoría AI-2027-01.' },
        { path: 'comentarios-implementacion', from: RAC01_PROGRESS_FROM, to: RAC01_PROGRESS_TO },
    ],
    'ISO-F-08/2026/0008': [
        { path: 'causa-raiz', from: 'no asignó responsable al diseño del proceso de auditoría', to: 'no asignó responsable al establecimiento del proceso de auditoría' },
    ],
    'ISO-F-09/2026/0001': [
        { path: 'resumen', from: 'RAC-2026-01 (4.3 y 8.3: alcance del SGC no determinado y diseño sin controles)', to: 'RAC-2026-01 (4.3: alcance del SGC no determinado y exclusión del 8.3 sin justificar)' },
    ],
    'ISO-F-10/2026/0001': [
        { path: 'verificaciones.7.evidencia', from: 'SMAA diseña estaciones de automatización, fixtures y prototipos sin controles de diseño:', to: 'Hay OT en las que SMAA definió la solución técnica sin un criterio documentado para decidir si el pedido estaba dentro del alcance:' },
        { path: 'verificaciones.7.evidencia', from: 'ISO-F-16 asigna a Ingeniería «Diseño y desarrollo de soluciones», pero VTA-01 y PRD-01 registran que la fuente documental propone excluir diseño del alcance y que el soporte de no aplicabilidad aún debe verificarse.',
            to: 'ISO-F-16 asignaba a Ingeniería «Diseño y desarrollo de soluciones», mientras VTA-01 y PRD-01 planteaban excluir el diseño sin una justificación documentada.' },
    ],
    'ISO-F-10/2026/0004': [
        { path: 'verificaciones.5.criterio', to: 'Verificar que los pedidos se fabrican conforme a planos y especificaciones aprobados por el cliente y que la exclusión del 8.3 está justificada.' },
        { path: 'verificaciones.5.requisito', to: '4.3 y 8.3 (exclusión)' },
        { path: 'verificaciones.5.evidencia', from: 'SMAA define la solución técnica sin planificación, revisión, verificación ni validación registradas.', to: 'SMAA definió la solución técnica sin un criterio documentado para decidir si el pedido estaba dentro del alcance.' },
    ],
    'ISO-F-07/2026/0003': [
        { path: 'propuestas.0.comentarios', to: 'Agregar la interpretación de planos del cliente (Ingeniería de manufactura) entre Ventas y Producción, con referencia a MAN-SGC-01 (RAC-2026-01).' },
    ],
    'ISO-F-07/2026/0007': [
        { path: 'propuestas.1.comentarios', to: 'Sustituir la propuesta de excluir diseño por la exclusión justificada en MAN-SGC-01 y DOC-DIR-01 (RAC-2026-01).' },
    ],
    'ISO-F-07/2026/0009': [
        { path: 'propuestas.0.comentarios', to: 'Sustituir la propuesta de excluir diseño por la exclusión justificada en MAN-SGC-01 y DOC-DIR-01 (RAC-2026-01).' },
    ],
    'ISO-F-18/2026/0001': [
        { path: 'analisis', from: 'borradores de MAN-SGC-01, ING-P-01, ING-F-01,', to: 'MAN-SGC-01 y DOC-DIR-01, retiro de ING-P-01 e ING-F-01, y borradores de' },
        { path: 'registro.0.requisito', to: RAC01_REQUIREMENT },
        { path: 'registro.0.descripcion', to: RAC01_DESCRIPTION },
        { path: 'registro.0.comentarios', from: RAC01_PROGRESS_FROM, to: RAC01_PROGRESS_TO },
    ],
    'ISO-F-18/2026/0002': [
        { path: 'registro.0.requisito', to: RAC01_REQUIREMENT },
        { path: 'registro.0.descripcion', to: RAC01_DESCRIPTION },
    ],
};

function locate(values: DigitalValues, path: string): { parent: Record<string, unknown>; key: string } {
    const parts = path.split('.');
    let node: unknown = values;
    for (const part of parts.slice(0, -1)) {
        node = Array.isArray(node) ? node[Number(part)] : (node as Record<string, unknown> | undefined)?.[part];
        if (!node || typeof node !== 'object') throw new Error(`no existe ${path}`);
    }
    const key = parts[parts.length - 1];
    const parent = node as Record<string, unknown>;
    if (typeof parent[key] !== 'string') throw new Error(`${path} no es texto`);
    return { parent, key };
}

/** Devuelve los valores editados o un error con las ediciones que no coinciden. */
export function editCapture(folio: string, values: DigitalValues): DigitalValues {
    const next = JSON.parse(JSON.stringify(values)) as DigitalValues;
    const errors: string[] = [];
    for (const edit of CAPTURE_EDITS[folio] || []) {
        try {
            const { parent, key } = locate(next, edit.path);
            const current = parent[key] as string;
            if (edit.from === undefined) parent[key] = edit.to;
            else if (current.includes(edit.from)) parent[key] = current.replace(edit.from, edit.to);
            else if (!current.includes(edit.to)) throw new Error(`${edit.path}: no se encontró «${edit.from.slice(0, 70)}»`);
        } catch (error) { errors.push(error instanceof Error ? error.message : String(error)); }
    }
    if (errors.length) throw new Error(`${folio}: ${errors.join('; ')}`);
    return next;
}
