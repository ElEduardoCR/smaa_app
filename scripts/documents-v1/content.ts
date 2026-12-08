/** Emisión de la versión 1.0 de los documentos del SGC de SMAA.
 *
 *  - Alcance «a plano del cliente»: se retira todo lo de diseño (8.3 excluido).
 *  - Se quitan los textos de borrador o propuesta de la preparación documental.
 *  - Elaboró y revisó: Jose Eduardo Castañeda Regalado (Control de Calidad e ISO);
 *    aprobó: Irving Alberto Cortez Peña (Director General).
 *  - Lo que sólo la Dirección puede decidir queda como «Pendiente de definir» y
 *    su documento se queda en borrador; `pending` lo lista para pedirlo.
 *
 *  Cada cambio se ancla en el texto actual: si un texto esperado no existe, la
 *  transformación se detiene en lugar de dejar el documento a medias. */
import type { DigitalField, DigitalSection, DigitalTemplate } from '../../src/lib/documents/schema';
import { applicabilityTemplate } from './aplicabilidad';
import { EXCLUSION_83, ISSUANCE, PENDING, SCOPE, SITE } from './common';

export const DELETED_CODES = ['ING-P-01', 'ING-F-01'];
export type Pending = Record<string, string[]>;
type Doc = DigitalTemplate;

// --- utilidades ---------------------------------------------------------------
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));

function section(doc: Doc, title: string): DigitalSection {
    const found = doc.sections.find(s => s.title === title);
    if (!found) throw new Error(`${doc.code}: no existe la sección «${title}».`);
    return found;
}

function drop(doc: Doc, ...titles: string[]) {
    doc.sections = doc.sections.filter(s => !titles.includes(s.title));
}

function dropRequired(doc: Doc, ...titles: string[]) {
    for (const title of titles) section(doc, title);
    drop(doc, ...titles);
}

/** Recorre los textos visibles (no claves, códigos de origen ni evidencias). */
function eachText(value: unknown, visit: (text: string) => string): unknown {
    if (typeof value === 'string') return visit(value);
    if (Array.isArray(value)) return value.map(item => eachText(item, visit));
    if (value && typeof value === 'object') {
        const out: Record<string, unknown> = {};
        for (const [key, inner] of Object.entries(value)) {
            out[key] = ['key', 'code', 'sourceFiles', 'sourceEvidence', 'relatedCodes', 'issuance', 'normativeBaseline', 'id', 'from', 'to'].includes(key)
                ? inner : eachText(inner, visit);
        }
        return out;
    }
    return value;
}

/** Reemplaza un texto exacto en todo el documento; exige que exista. */
function replace(doc: Doc, from: string, to: string) {
    let hits = 0;
    const next = eachText(doc, text => {
        if (!text.includes(from)) return text;
        hits += text.split(from).length - 1;
        return text.split(from).join(to);
    }) as Doc;
    if (!hits) throw new Error(`${doc.code}: no se encontró «${from.slice(0, 80)}».`);
    Object.assign(doc, next);
}

function setParagraphs(doc: Doc, title: string, paragraphs: string[]) {
    section(doc, title).paragraphs = paragraphs;
}

function retitle(doc: Doc, from: string, to: string) {
    section(doc, from).title = to;
}

/** Oraciones de la preparación documental que no van en un documento emitido. */
const DRAFT_SENTENCES: RegExp[] = [
    /Preparado para revisión de la transición[^.]*\.\s*/g,
    /Las referencias y la numeración de apartados del documento de origen se conservan como trazabilidad técnica y deben cotejarse con la edición aplicable antes de aprobar este borrador\.\s*/g,
    /La preparación documental no (acredita|demuestra)[^.]*\.\s*/g,
    /Formato derivado del procedimiento; pendiente de validación por SMAA S\.A\. de C\.V\.\s*/g,
    /Borrador elaborado el [^.]*\.\s*/g,
    /Requiere revisión y aprobación en el módulo Documentos del ERP[^.]*\.\s*/g,
    /Deben validarse con una operación real y aprobarse por las autoridades de SMAA antes de ponerse en uso\.\s*/g,
    /La versión digital requiere revisión y aprobación documental antes de declararse vigente\.\s*/g,
    /Propuesta para revisión y aprobación\.\s*/g,
    /\s*\(referencia de origen para revisión de transición\)/g,
];

function cleanText(text: string): string {
    let out = text;
    for (const pattern of DRAFT_SENTENCES) out = out.replace(pattern, '');
    return out.replace(/S\.A\. de C\.V\.\./g, 'S.A. de C.V.').replace(/[ \t]{2,}/g, ' ').trim();
}

function cleanDocument(doc: Doc) {
    doc.description = cleanText(doc.description);
    for (const s of doc.sections) {
        if (s.paragraphs) s.paragraphs = s.paragraphs.map(cleanText).filter(Boolean);
    }
}

/** Convierte una sección de campos de decisión en texto del documento. */
function decisions(doc: Doc, title: string, newTitle: string, answers: Record<string, string | null>, pending: Pending) {
    const s = section(doc, title);
    const fields: DigitalField[] = s.fields || [];
    const unknown = Object.keys(answers).filter(key => !fields.some(f => f.key === key));
    if (unknown.length) throw new Error(`${doc.code}: campos inexistentes ${unknown.join(', ')}.`);
    s.title = newTitle;
    s.paragraphs = [...(s.paragraphs || []), ...fields.map(field => {
        const answer = answers[field.key];
        if (answer === undefined) throw new Error(`${doc.code}: falta decidir el campo ${field.key}.`);
        if (answer === null) (pending[doc.code] ||= []).push(field.label);
        return `${field.label}: ${answer ?? PENDING}`;
    })];
    delete s.fields;
}

/** Documentos de consulta que se habían armado como captura: el control de
 *  emisión pasa al bloque Elaboró/Revisó/Aprobó y al escaneo firmado. */
function asConsultation(doc: Doc) {
    dropRequired(doc, 'Control del documento', 'Elaboración y aprobación');
    doc.captureEnabled = false;
    if (doc.sections.some(s => s.fields?.length)) throw new Error(`${doc.code}: aún tiene campos de captura.`);
}

function related(doc: Doc, add: string[] = [], remove: string[] = []) {
    const set = new Set((doc.relatedCodes || []).filter(code => !remove.includes(code) && !DELETED_CODES.includes(code)));
    for (const code of add) if (code !== doc.code) set.add(code);
    doc.relatedCodes = [...set];
}

// --- documentos ---------------------------------------------------------------
const PATCHES: Record<string, (doc: Doc, pending: Pending) => void> = {
    'MAN-SGC-01': doc => {
        setParagraphs(doc, 'Organización', [
            'SMAA S.A. de C.V. fabrica, conforme a planos y especificaciones de sus clientes, piezas maquinadas, estructuras y ensambles soldados, dispositivos de sujeción (fixtures) y estaciones de automatización para la industria, con centros de maquinado CNC y maquinado convencional, procesos de soldadura SMAW, GMAW y GTAW y ensamble mecánico y eléctrico.',
            `Sede: ${SITE} La instalación y el arranque en las instalaciones del cliente forman parte del servicio cuando el pedido los incluye.`,
        ]);
        setParagraphs(doc, 'Alcance del sistema', [
            SCOPE,
            'Fuera del alcance: el diseño y desarrollo del producto, los productos propios de SMAA (presetter, sistemas de monitoreo de máquinas CNC y ERP) y los pedidos en los que SMAA tendría que diseñar el producto. Ventas identifica estos pedidos en VTA-F-01 antes de comprometerlos y Dirección General decide si se aceptan fuera del SGC.',
            'El alcance se revisa una vez al año en la revisión por la Dirección (ISO-P-01) y cada vez que cambie el tipo de producto o servicio.',
        ]);
        const applicability = section(doc, 'Aplicabilidad de los requisitos');
        applicability.paragraphs = ['Todos los requisitos de ISO 9001 aplican, excepto 8.3 Diseño y desarrollo. La tabla completa, con los procesos y la evidencia de cada requisito, es DOC-DIR-01. La tabla siguiente resume las decisiones que delimitan el alcance.'];
        applicability.table!.initialRows = [
            { requisito: '8.3 Diseño y desarrollo', aplica: 'No', justificacion: EXCLUSION_83 },
            { requisito: '7.1.5 Recursos de seguimiento y medición', aplica: 'Sí', justificacion: 'SMAA mide para liberar producto. Los instrumentos se identifican, calibran o verifican y se controlan con CAL-F-01.' },
            { requisito: '8.5.1 f) Validación de procesos especiales', aplica: 'Sí', justificacion: 'La soldadura no se puede verificar por completo después de realizada. Se valida con WPS, PQR y calificación de soldadores (RHU-F-03).' },
            { requisito: '8.5.3 Propiedad del cliente', aplica: 'Sí', justificacion: 'Material, planos y piezas que entrega el cliente se controlan con PRD-F-02.' },
            { requisito: '8.5.4 Preservación', aplica: 'Sí', justificacion: 'Identificación, manipulación, empaque, almacenamiento y protección del producto hasta la entrega: PRD-F-02 y ALM-F-01.' },
            { requisito: '8.5.5 Actividades posteriores a la entrega', aplica: 'Sí', justificacion: 'Garantías y soporte de estaciones de automatización según PRD-F-03.' },
        ];
        const processes = section(doc, 'Procesos del sistema').table!;
        const before = processes.initialRows!.length;
        processes.initialRows = processes.initialRows!.filter(row => row.proceso !== 'Ingeniería y diseño');
        if (processes.initialRows.length !== before - 1) throw new Error('MAN-SGC-01: no se encontró el proceso Ingeniería y diseño.');
        const levels = section(doc, 'Estructura documental').table!.initialRows!;
        levels[0].ejemplos = 'MAN-SGC-01, DOC-DIR-01, POL-ISO-01, PGR-ISO-02';
        levels[1].ejemplos = 'ISO-P-02, ISO-P-03, ISO-P-04, VTA-01, COM-01, PRD-01';
        setParagraphs(doc, 'Información documentada en el ERP', [
            'Los documentos y formatos se controlan en el módulo Documentos del ERP (ISO-P-02). Cada versión se imprime con su bloque Elaboró, Revisó y Aprobó; el original firmado se escanea y se conserva en la ficha del documento. La versión vigente es la que muestra el ERP.',
            'Las órdenes de trabajo, compras, liberaciones de calidad, entregas, acciones correctivas y su bitácora de cambios son registros del SGC y se conservan en el ERP con respaldo periódico.',
        ]);
        related(doc, ['DOC-DIR-01', 'VTA-01', 'VTA-F-01']);
    },

    'VTA-01': doc => {
        setParagraphs(doc, 'Propósito y alcance', [
            'Establecer los controles de planificación operacional y de requisitos del cliente (ISO 9001, apartados 8.1, 8.2.1, 8.2.2, 8.2.3 y 8.2.4). Vincula los cinco procesos de SMAA: Ventas, Facturación y Cobranza, Producción, Control de Calidad, y Logística y Entregas.',
            'El diseño y desarrollo (8.3) está excluido del alcance del SGC (MAN-SGC-01 y DOC-DIR-01): SMAA fabrica conforme a planos y especificaciones que el cliente proporciona y aprueba. Antes de comprometer un pedido, Ventas confirma en VTA-F-01 que existe el plano o la especificación aprobada por el cliente. Si el pedido requiere que SMAA diseñe el producto, se registra como fuera del alcance del SGC y Dirección General decide si se acepta.',
        ]);
        dropRequired(doc, 'Uso y estado documental', 'Control de aprobación', 'Activación y revisión práctica', 'Referencias para la revisión');
        replace(doc, 'En automatización, identificar quién define especificaciones, lógica e interfaces. Si se detectan tareas de diseño, registrar el hallazgo y revisar el soporte de no aplicabilidad antes del compromiso.',
            'En automatización, obtener la especificación aprobada por el cliente de la lógica, las interfaces y las pruebas de aceptación. Si el cliente no la proporciona y SMAA tendría que diseñar el producto, registrarlo en VTA-F-01 como pedido fuera del alcance del SGC antes del compromiso.');
        replace(doc, 'SMAA propone comunicar capacidad', 'SMAA comunica capacidad');
        replace(doc, 'Control propuesto', 'Control');
        replace(doc, 'según las facultades que SMAA designe', 'según las facultades asignadas por Dirección General');
        replace(doc, 'Al aprobar este procedimiento, SMAA asignará custodio, permisos de acceso, respaldo, plazo de retención y disposición final conforme a obligaciones legales, contractuales y necesidades de trazabilidad.',
            'Ventas custodia el expediente en el ERP (cotización, orden de trabajo y documentos adjuntos), con acceso por permisos y respaldo periódico. El plazo de conservación y la disposición se indican en ISO-F-02.');
        related(doc, ['MAN-SGC-01', 'DOC-DIR-01']);
    },

    'PRD-01': doc => {
        replace(doc, 'La fuente documental de SMAA propone excluir diseño del alcance de certificación solicitado. La justificación y evidencia de no aplicabilidad del apartado 8.3 deben verificarse y documentarse.',
            'El diseño y desarrollo (8.3) está excluido del alcance (MAN-SGC-01 y DOC-DIR-01): Producción fabrica conforme a planos y especificaciones aprobados por el cliente.');
        replace(doc, 'La asignación nominal y el alcance de autoridad para liberar, autorizar cambios y aceptar concesiones requieren confirmación de SMAA. Ingeniería se conserva solo para la revisión de especificaciones descrita en la ficha.',
            'Las personas asignadas a cada función y su autoridad para liberar, autorizar cambios y aceptar concesiones se indican en ISO-F-16 y DOC-RHU-02. Ingeniería interpreta los planos y especificaciones del cliente; no define el diseño del producto.');
        retitle(doc, 'Responsabilidades conservadas de la ficha', 'Responsabilidades');
        replace(doc, 'Si el cambio implica definir o modificar diseño, revisar su coherencia con la exclusión decidida y la justificación de no aplicabilidad antes de ejecutarlo.',
            'Si el cambio modifica el plano o la especificación del producto, requiere la aprobación del cliente antes de ejecutarlo (VTA-F-03).');
        replace(doc, 'El custodio concreto, ubicación, acceso, respaldo y plazo de conservación deben confirmarse en la puesta en uso.',
            'Los registros se conservan en el ERP, vinculados a la orden de trabajo, con acceso por permisos y respaldo periódico; el plazo de conservación se indica en ISO-F-02.');
        related(doc, ['MAN-SGC-01', 'DOC-DIR-01']);
    },

    'PRD-F-03': doc => {
        const s = section(doc, 'Solicitud y alcance del cambio');
        const at = s.fields!.findIndex(f => f.key === 'implica-diseno');
        if (at < 0 || s.fields![at + 1]?.key !== 'revision-alcance-diseno') throw new Error('PRD-F-03: campos de diseño no encontrados.');
        s.fields!.splice(at, 2,
            { key: 'cambia-plano-cliente', label: '¿El cambio modifica el plano o la especificación del cliente?', type: 'select', options: ['Sí', 'No'] },
            { key: 'aprobacion-plano-cliente', label: 'Aprobación del cliente del plano o especificación modificada (nombre, fecha y evidencia)', type: 'textarea' });
    },

    'VTA-F-01': doc => {
        replace(doc, 'Responsabilidad sobre especificaciones lógica e interfaces de automatización', 'Plano o especificación aprobada por el cliente (en automatización, lógica, interfaces y pruebas de aceptación)');
        replace(doc, 'Aplicabilidad de diseño y responsabilidad de automatización revisadas cuando corresponda', 'Plano o especificación aprobada por el cliente disponible; si SMAA tendría que diseñar el producto, pedido registrado como fuera del alcance del SGC');
    },

    'ISO-F-16': doc => {
        replace(doc, 'Diseño y desarrollo de soluciones', 'Interpretación de planos y planeación de la manufactura');
        replace(doc, 'La referencia normativa del documento se presenta como ISO 9001:2026 para su revisión dentro de la transición solicitada.', '');
        cleanDocument(doc);
    },

    'DOC-RHU-02': doc => {
        replace(doc, 'Diseñar o coordinar el diseño de fixtures, dispositivos, herramentales y ayudas de manufactura cuando sea requerido.',
            'Definir métodos de fabricación, programas CNC y dispositivos de sujeción para producir conforme a los planos y especificaciones aprobados por el cliente.');
        replace(doc, 'diseño de fixtures y control de documentación técnica', 'dispositivos de sujeción para manufactura y control de documentación técnica');
        replace(doc, 'Los requisitos y responsabilidades son información de la fuente de SMAA. Su asignación a una persona y las suplencias deben revisarse con el organigrama DOC-RHU-01 y el procedimiento RHU-01.',
            'La persona asignada a cada puesto se indica en el organigrama DOC-RHU-01.');
        replace(doc, 'Requisito de la fuente', 'Requisito');
        retitle(doc, 'Propósito y estado del documento', 'Propósito');
    },

    'DOC-RHU-01': doc => {
        replace(doc, 'SMAA S.A. de C.V. — estructura de puestos documentada en el archivo proporcionado.', 'Estructura organizacional de SMAA S.A. de C.V.');
        replace(doc, 'Los nombres y las funciones siguientes se conservan como información de la fuente. Los campos de elaboración revisión y aprobación del original indican nombres, pero no contienen firmas ni fechas de autorización; esta versión permanece en borrador.', '');
        dropRequired(doc, 'Control nominal de la fuente sin firmas de aprobación');
        retitle(doc, 'Identificación y estado del documento', 'Propósito');
        retitle(doc, 'Puestos y personas indicados en la fuente', 'Puestos y personas');
        replace(doc, 'Puestos y personas indicados en la fuente', 'Puestos y personas');
        cleanDocument(doc);
    },

    'DOC-ISO-01': doc => {
        replace(doc, 'Verificar si SMAA define la solución técnica de algún producto y, en ese caso, cómo planifica, revisa, verifica y valida el diseño.',
            'Verificar que los pedidos se fabrican conforme a planos y especificaciones aprobados por el cliente y que la exclusión del 8.3 (DOC-DIR-01) sigue siendo válida.');
    },

    'PGR-ISO-02': (doc, pending) => {
        retitle(doc, 'Control del documento y alcance de la adaptación', 'Control del documento');
        setParagraphs(doc, 'Control del documento', [
            'Versión digital controlada de la planeación estratégica 2026–2029 de SMAA S.A. de C.V., con ISO 9001:2026 como marco de referencia. El documento firmado de origen (versión 1.0, junio de 2026, elaborado por Paulina Delgado y aprobado por Irving Cortez) se conserva como evidencia privada.',
            `La planeación firmada menciona ISO 9001:2025 y Delicias, Chihuahua, en su portada; esta versión usa ISO 9001:2026 y la sede del SGC: ${SITE}`,
        ]);
        replace(doc, 'SMAA opera tres líneas de negocio interrelacionadas: maquinados de precisión, soldadura y automatización, incluida esta última el desarrollo de productos propios.',
            'SMAA opera tres líneas de negocio interrelacionadas: maquinados de precisión, soldadura y automatización, incluida esta última el desarrollo de productos propios, que queda fuera del alcance del SGC (MAN-SGC-01).');
        replace(doc, 'La sede concreta debe confirmarse por la discrepancia señalada en el control de esta adaptación.', `La sede es ${SITE}`);
        replace(doc, 'desarrollo de propuestas de solución, cotización', 'cotización');
        const scope = section(doc, '3 Alcance del sistema').paragraphs!;
        scope.splice(scope.findIndex(p => p.startsWith('SMAA recibe de sus clientes planos')) + 1, 0,
            `El diseño y desarrollo del producto (ISO 9001, 8.3) no aplica: ${EXCLUSION_83.replace(/^No aplica: /, '')}`);
        replace(doc, 'con objetivos y metas conservados de la fuente firmada', 'con los objetivos y metas de la planeación firmada');
        replace(doc, 'La fuente establece crecimiento equilibrado', 'La planeación establece crecimiento equilibrado');
        replace(doc, 'La frecuencia de inspección indicada como cada x número de piezas en la fuente debe definirse por producto, orden y plan de control; no se sustituye por una cifra inventada.',
            `Frecuencia de inspección del objetivo de maquinados: ${PENDING}`);
        replace(doc, 'Diseñar, implementar y certificar el SGC', 'Implementar y certificar el SGC');
        replace(doc, 'La revisión normativa de esta adaptación se prepara para ISO 9001:2026.', 'La referencia normativa es ISO 9001:2026.');
        replace(doc, 'Diseñar el SGC mediante manual, procedimientos y formatos.', 'Documentar el SGC mediante manual, procedimientos y formatos.');
        replace(doc, 'Antes de aprobar esta adaptación, confirmar la sede aplicable, validar la revisión contra ISO 9001:2026 y ratificar responsables, indicadores y metas conservados. El original firmado',
            'El original firmado');
        // La Dirección debe ratificar quién responde por cada objetivo.
        const roles = (section(doc, '6 Objetivos de calidad').table!.initialRows || []).map(row => String(row.responsable));
        const unknownRoles = roles.filter(role => ['Dirección de operaciones', 'Responsable de calidad / taller', 'Responsable de soldadura', 'Dirección comercial'].includes(role));
        if (unknownRoles.length) (pending[doc.code] ||= []).push(`Responsables de los objetivos de calidad: ${unknownRoles.join(', ')} no existen en el organigrama (DOC-RHU-01); indicar la persona o puesto real de cada uno.`);
        (pending[doc.code] ||= []).push('Frecuencia de inspección del objetivo de maquinados («cada x número de piezas»): definir por producto u orden.');
    },

    'POL-ISO-01': doc => {
        retitle(doc, 'Identificación y control de la adaptación', 'Control del documento');
        setParagraphs(doc, 'Control del documento', [
            'Versión digital controlada de la política de la calidad de SMAA S.A. de C.V. El original firmado por Dirección General el 24 de agosto de 2026 se conserva como evidencia privada.',
        ]);
    },

    'ISO-F-15': doc => {
        replace(doc, 'Se conservan los cinco perfiles de procesos del documento entregado.', 'Contiene las fichas de los cinco procesos operativos.');
        replace(doc, 'La fuente no establece metas numéricas, fórmulas de cálculo ni frecuencia de medición.', 'Las metas, fórmulas y frecuencias de medición se establecen y siguen en ISO-F-20.');
        related(doc, ['ISO-F-20']);
    },

    'SGC-MC-01': doc => {
        replace(doc, 'Código original SGC-MC-01. Versión de la fuente 01. Fecha 21/08/2026.', 'Matriz de comunicación del SGC. Versión de origen: 21/08/2026.');
        dropRequired(doc, 'Responsables de elaboración revisión y aprobación');
    },

    'MP-ISO-04': doc => {
        replace(doc, 'El mapa original también distingue procesos administrados fuera del SGC. SMAA debe identificar cuáles son, su justificación e interfaces; no se excluye un proceso concreto sin esa definición.',
            'Quedan fuera del SGC los productos propios de SMAA (presetter, sistemas de monitoreo de máquinas CNC y ERP) y los pedidos en los que SMAA tendría que diseñar el producto (MAN-SGC-01).');
        replace(doc, 'conserva los grupos y las relaciones de la fuente', 'conserva los grupos y las relaciones del mapa de procesos firmado');
        related(doc, ['MAN-SGC-01', 'DOC-DIR-01']);
    },

    'ISO-F-11': doc => {
        replace(doc, ' La revisión con el texto autorizado de la norma completa el detalle de subcláusulas antes de aprobar su uso como lista exhaustiva.', '');
        replace(doc, 'Matriz preliminar por temas', 'Matriz por temas');
    },

    'COM-01': doc => {
        dropRequired(doc, 'Decisiones para ponerlo en operación', 'Cobertura y revisión para ISO 9001', 'Revisión antes de aprobar');
        retitle(doc, 'Propósito y estado de uso', 'Propósito');
        setParagraphs(doc, 'Propósito', ['Establecer cómo solicitar, evaluar, contratar y verificar los suministros externos que pueden afectar los productos y las entregas de SMAA (ISO 9001, 8.4), dentro de los cinco procesos de las fichas técnicas (ISO-F-15).']);
        retitle(doc, 'Participación propuesta', 'Participación');
        replace(doc, 'Participación propuesta', 'Participación');
        replace(doc, 'Actividad propuesta para este control', 'Actividad en este control');
        replace(doc, 'Autoriza compras según la asignación descrita en la fuente de SMAA. Se propone que decida la autorización y reevaluación del proveedor, con revisión técnica de Calidad. Formalizar límites, suplencias y autoridad para excepciones.',
            'Autoriza las compras y decide la autorización y reevaluación de cada proveedor, con la revisión técnica de Calidad. Los límites de autorización se establecen en GAD-01.');
        replace(doc, 'Reglas propuestas para aplicar después de aprobar Control de proveedores externos. Referencias 8.4.1 y 8.4.2 de ISO 9001.', 'Reglas de control de proveedores externos (ISO 9001, 8.4.1 y 8.4.2).');
        replace(doc, 'Control propuesto según su efecto', 'Control según su efecto');
        replace(doc, 'Se propone que el supervisor de compras registre', 'El supervisor de compras registra');
        replace(doc, 'Administración propone un expediente por proveedor', 'Administración integra un expediente por proveedor');
        replace(doc, 'SMAA propone conservar la fuente', 'SMAA conserva la fuente');
        replace(doc, 'Antes de usar este control, SMAA debe definir custodio, ubicación, permisos, plazo de conservación y disposición de los registros según necesidades del cliente y requisitos aplicables. No se ha supuesto un plazo legal.',
            'Administración custodia los registros en el ERP, con acceso por permisos y respaldo periódico; el plazo de conservación y la disposición se indican en ISO-F-02.');
    },

    // --- documentos con decisiones de la Dirección -----------------------------
    'MP-ISO-01': (doc, pending) => {
        decisions(doc, 'Seguimiento de la implementación del proceso', 'Responsables y medición', {
            'cambios-al-flujo': 'Los cambios al flujo se tramitan con ISO-F-04 y se registran en ISO-F-06.',
            'responsables-designados': 'Coordinación ISO (Jose Eduardo Castañeda Regalado) administra el control de cambios; cada responsable de proceso solicita y ejecuta sus cambios; Dirección General (Irving Alberto Cortez Peña) autoriza los cambios significativos.',
            indicadores: 'Los indicadores y metas del proceso se establecen y siguen en ISO-F-20.',
        }, pending);
        replace(doc, 'Cada indicador debe definir fórmula, fuente, frecuencia, responsable y meta en su ficha aprobada.', 'La fórmula, fuente, frecuencia, responsable y meta de cada indicador están en ISO-F-20.');
        asConsultation(doc);
    },
    'MP-ISO-02': doc => {
        const matrix = section(doc, 'Matriz de comunicación del proceso');
        delete matrix.table;
        matrix.paragraphs = ['La matriz de comunicación vigente es SGC-MC-01: información, emisor, receptores, frecuencia, medio y registro de cada comunicación del SGC.'];
        asConsultation(doc);
        related(doc, ['SGC-MC-01']);
    },
    'MP-ISO-03': (doc, pending) => {
        decisions(doc, 'Definición operativa de SMAA', 'Definición operativa', {
            'dias-verificacion': null,
            'criterios-cierre': null,
            indicadores: 'Los indicadores y metas del proceso se establecen y siguen en ISO-F-20.',
        }, pending);
        asConsultation(doc);
    },
    'MP-GAD-01': (doc, pending) => {
        decisions(doc, 'Configuración operativa del proceso', 'Configuración operativa', {
            'plataforma-facturacion': null,
            'niveles-cobranza': null,
            autorizaciones: null,
            indicadores: 'Los indicadores y metas del proceso se establecen y siguen en ISO-F-20.',
        }, pending);
        asConsultation(doc);
    },
    'GAD-01': (doc, pending) => {
        decisions(doc, 'Reglas por definir y aprobar para SMAA', 'Reglas de operación', {
            'calendario-presupuesto': null, 'limites-autorizacion': null, 'cotizaciones-requeridas': null,
            'anticipacion-requisiciones': null, 'plazos-pago': null, 'reglas-caja-chica': null,
        }, pending);
        replace(doc, 'SMAA debe definir y aprobar cantidad de cotizaciones, criterios y montos aplicables.', 'La cantidad de cotizaciones, los criterios y los montos se indican en Reglas de operación.');
        asConsultation(doc);
    },
    'DOC-GAD-01': (doc, pending) => {
        const criteria = section(doc, 'Criterios aprobados para SMAA');
        delete criteria.table;
        criteria.title = 'Frecuencia de reevaluación';
        criteria.paragraphs = [`Frecuencia de reevaluación y responsables por tipo de proveedor: ${PENDING}`];
        (pending[doc.code] ||= []).push('Frecuencia de reevaluación y responsable por tipo de proveedor (instalaciones subcontratadas, mantenimiento vehicular, edificios, materiales y refacciones, suministros, capacitación) y si habrá auditorías de segunda parte.');
        replace(doc, 'SMAA debe aprobar la periodicidad de reevaluación por tipo de proveedor, las auditorías de segunda parte y sus criterios. Registrar la frecuencia aprobada de cada tipo de proveedor en la tabla de criterios.',
            'La reevaluación de cada proveedor activo se hace con GAD-F-04 con la frecuencia indicada en Frecuencia de reevaluación.');
        asConsultation(doc);
    },
    'DOC-GAD-02': (doc, pending) => {
        const annex = section(doc, 'Anexo A Lista de control por cuenta');
        annex.paragraphs = ['Para cada cuenta se comprueba:', ...(annex.fields || []).map((field, index) => `${index + 1}. ${field.label}.`)];
        delete annex.fields;
        decisions(doc, 'Definiciones pendientes de SMAA', 'Definiciones de operación', {
            'protocolos-aprobados': null, 'facultades-autorizacion': null, 'frecuencias-metas': null,
        }, pending);
        replace(doc, ' Los instrumentos no entregados como formato independiente deben definirse y aprobarse antes de su uso.', '');
        (pending[doc.code] ||= []).push('Formatos de cobranza que no existen como formato controlado: invitación de pago, convenio, pagaré, tabla de amortización, dictamen de cuenta incobrable y constancia de liquidación (indicar si se usan los del ERP o hay que crearlos).');
        asConsultation(doc);
    },
    'IT-RHU-01': (doc, pending) => {
        decisions(doc, 'Protocolo y responsables de SMAA', 'Protocolo y responsables', {
            'responsable-seguridad': null, 'contactos-emergencia': null, 'protocolo-atencion': null,
            'personal-capacitado': null, cseh: null, 'criterios-cierre': null,
        }, pending);
        replace(doc, 'SMAA debe mantener actualizados sus contactos', 'El responsable de seguridad mantiene actualizados los contactos');
        replace(doc, 'La base de datos y los registros de investigación deben identificarse y aprobarse antes de su uso como formatos controlados.', `Formatos para registrar e investigar accidentes: ${PENDING}`);
        (pending[doc.code] ||= []).push('Formatos para registrar e investigar accidentes (o indicar que se usa ISO-F-08 para la investigación).');
        asConsultation(doc);
    },
    'MANADM': (doc, pending) => {
        decisions(doc, 'Condiciones internas por aprobar', 'Condiciones internas', {
            'caja-chica': null, viaticos: null, calendarios: null, 'politicas-rh': null,
            remuneraciones: null, 'equipos-regalos': null, 'instalaciones-materiales': null,
        }, pending);
        replace(doc, 'SMAA debe aprobar montos, fondos por ubicación, límites por operación, frecuencia del arqueo y plazo de comprobación.',
            'Los montos, fondos por ubicación, límites por operación, frecuencia del arqueo y plazo de comprobación se indican en Condiciones internas.');
        replace(doc, 'SMAA debe definir y aprobar el resguardo, uso y devolución de equipos y el tratamiento de regalos o beneficios de clientes y proveedores. Registrar esas condiciones en la sección de políticas internas.',
            'El resguardo, uso y devolución de equipos y el tratamiento de regalos o beneficios de clientes y proveedores se indican en Condiciones internas.');
        replace(doc, 'SMAA debe establecer y aprobar responsables, autorizaciones, resguardos, cuidados, devoluciones y tratamiento de incidencias de instalaciones y materiales. Registrar las condiciones en la sección de políticas internas.',
            'Los responsables, autorizaciones, resguardos, cuidados, devoluciones e incidencias de instalaciones y materiales se indican en Condiciones internas.');
        replace(doc, 'SMAA debe contar con un procedimiento autorizado para investigar incumplimientos, comunicar decisiones, documentar medidas y registrar el seguimiento correspondiente.',
            `Procedimiento para investigar incumplimientos, comunicar decisiones y dar seguimiento: ${PENDING}`);
        (pending[doc.code] ||= []).push('Procedimiento para investigar incumplimientos del manual administrativo (quién investiga, cómo se comunica y se registra).');
        replace(doc, 'Elaboración: Administración. Aprobación: Dirección. Revisiones y firmas se conservan en el sistema de control documental.', 'Las revisiones y firmas se conservan en el módulo Documentos del ERP.');
        asConsultation(doc);
    },
    'RHU-01': (doc, pending) => {
        decisions(doc, 'Decisiones operativas de SMAA', 'Decisiones operativas', {
            responsables: null, 'calendario-nomina': null, 'calendario-formacion': null, 'periodicidad-encuesta': null, seguridad: null,
        }, pending);
        replace(doc, 'SMAA debe definir el calendario y la fecha de corte de incidencias, así como el tratamiento autorizado de movimientos posteriores.',
            'El calendario, la fecha de corte de incidencias y el tratamiento de movimientos posteriores se indican en Decisiones operativas.');
        replace(doc, 'SMAA debe aprobar su calendario de aplicación.', 'La frecuencia se indica en Decisiones operativas.');
        asConsultation(doc);
    },
    'ISO-P-02': doc => {
        replace(doc, 'El responsable del proceso revisa y Dirección aprueba en «Historial y firmas». El ERP registra aprobador, fecha y firma y lo publica como vigente.',
            'El responsable del proceso revisa. Para aprobar, se imprime el documento con su bloque Elaboró, Revisó y Aprobó, se firma a mano y Coordinación ISO sube el escaneo firmado en la ficha del documento; el ERP registra aprobador y fecha de firma y lo publica como vigente. La firma electrónica en «Historial y firmas» también aprueba el documento.');
    },
    'GAD-F-04': (doc, pending) => {
        retitle(doc, 'Criterios y escala de origen', 'Criterios y escala');
        setParagraphs(doc, 'Criterios y escala', [
            'Cada criterio se califica con 2 (verde), 1 (amarillo) o 0 (rojo); el motivo se anota en las observaciones.',
            `La calificación es la suma de los cuatro criterios; todo ajuste se explica en las observaciones. Calificación mínima para aprobar al proveedor: ${PENDING}`,
            'El reporte de evaluación anterior a este formato se conserva como evidencia privada; sus resultados no se trasladan a nuevas evaluaciones.',
        ]);
        (pending[doc.code] ||= []).push('Calificación mínima (de 0 a 8) para aprobar, condicionar o rechazar a un proveedor.');
    },
    'ISO-F-14': (_doc, pending) => {
        (pending['ISO-F-14'] ||= []).push('Texto del aviso de privacidad autorizado de SMAA (la encuesta recaba datos personales del cliente).');
    },
};

/** Documentos que quedan listos para firma; los que tienen pendientes se quedan en borrador. */
/** Ya emitido: tiene el bloque Elaboró/Revisó/Aprobó. Se deja como está. */
export const isIssued = (template: Doc) => !!template.issuance;

export function transformTemplates(current: Record<string, Doc>): { templates: Record<string, Doc>; created: Doc[]; pending: Pending } {
    const pending: Pending = {};
    const templates: Record<string, Doc> = {};
    for (const code of Object.keys(PATCHES)) if (!current[code]) throw new Error(`No existe ${code} en el catálogo actual.`);
    const errors: string[] = [];
    for (const [code, source] of Object.entries(current)) {
        if (DELETED_CODES.includes(code) || code === 'DOC-DIR-01' || isIssued(source)) continue;
        const doc = clone(source);
        drop(doc, 'Estado y alcance de la preparación', 'Estado del documento');
        try { PATCHES[code]?.(doc, pending); } catch (error) { errors.push(error instanceof Error ? error.message : String(error)); continue; }
        cleanDocument(doc);
        related(doc);
        delete doc.transitionNote;
        doc.needsAdaptation = false;
        doc.issuance = ISSUANCE;
        templates[code] = doc;
    }
    if (errors.length) throw new Error(`Cambios que no coinciden con el texto actual:\n- ${errors.join('\n- ')}`);
    const created = current['DOC-DIR-01'] ? [] : [{ ...clone(applicabilityTemplate), issuance: ISSUANCE }];
    return { templates, created, pending };
}
