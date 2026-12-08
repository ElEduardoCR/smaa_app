/** Formatos y procedimientos del SGC que faltaban en el catálogo del ERP.
 * Se insertan como documentos controlados en borrador (status 'draft'); su
 * aprobación sigue el flujo normal del módulo Documentos. No forman parte del
 * paquete de la app: los usa sólo scripts/internal-audit/run.ts. */
import type { DigitalField, DigitalSection, DigitalTemplate } from '../../src/lib/documents/schema';

const text = (key: string, label: string, required = false): DigitalField => ({ key, label, required });
const area = (key: string, label: string, required = false): DigitalField => ({ key, label, type: 'textarea', required });
const date = (key: string, label: string, required = false): DigitalField => ({ key, label, type: 'date', required });
const num = (key: string, label: string, min?: number, max?: number): DigitalField => ({ key, label, type: 'number', ...(min !== undefined ? { min } : {}), ...(max !== undefined ? { max } : {}) });
const select = (key: string, label: string, options: string[], required = false): DigitalField => ({ key, label, type: 'select', options, required });
const signature = (key: string, label: string, required = false): DigitalField => ({ key, label, type: 'signature', required });
const paragraph = (title: string, ...paragraphs: string[]): DigitalSection => ({ title, paragraphs });
const approval = (title = 'Elaboración y aprobación'): DigitalSection => ({
    title,
    fields: [text('elaboro', 'Elaboró', true), date('fecha-elaboracion', 'Fecha de elaboración', true),
        text('aprobo', 'Aprobó', true), signature('firma-aprobacion', 'Firma de aprobación', true), date('fecha-aprobacion', 'Fecha de aprobación', true)],
});
const review = (title = 'Revisión'): DigitalSection => ({
    title, fields: [text('reviso', 'Revisó', true), signature('firma-reviso', 'Firma de quien revisó', true), date('fecha-revision', 'Fecha de revisión', true)],
});
const draftNote = (origin: string) => paragraph('Estado del documento',
    `Borrador elaborado el 08/12/2026 como acción derivada de ${origin}. Requiere revisión y aprobación en el módulo Documentos del ERP antes de usarse como documento vigente.`,
    'La versión controlada es la que se consulta en el ERP. Una copia impresa sólo es válida si coincide con la versión y revisión vigentes que muestra el sistema.');
const RESPONSIBLE_POSITIONS = 'Dirección general, Coordinación ISO, Calidad, Producción, Compras y Administración, Recursos Humanos';

/* ---------------------------------------------------------------- formatos */

const auditProgram: DigitalTemplate = {
    key: 'programa-auditorias-internas', code: 'ISO-F-17', title: 'Programa anual de auditorías internas', kind: 'form', area: 'ISO', priority: 17,
    sourceFiles: [], sourceIsExample: false,
    description: 'Planifica las auditorías internas del periodo considerando la importancia de los procesos, los cambios y los resultados de auditorías previas.',
    relatedCodes: ['ISO-P-03', 'ISO-F-13', 'PGR-ISO-01', 'ISO-F-09', 'ISO-F-18'],
    sections: [
        { title: 'Datos del programa', paragraphs: [
            'El programa cubre todos los procesos del alcance del SGC al menos una vez al año. La frecuencia aumenta en los procesos con no conformidades abiertas, cambios importantes o riesgos de nivel alto.',
        ], fields: [text('periodo', 'Periodo del programa', true),
            area('objetivo', 'Objetivo del programa', true), area('criterios-programacion', 'Criterios para definir frecuencia y prioridad', true), area('metodos', 'Métodos de auditoría y recursos')] },
        { title: 'Auditorías programadas', table: { key: 'programa', label: 'Programa de auditorías', minRows: 1, columns: [
            text('numero-auditoria', 'No. de auditoría', true),
            select('tipo', 'Tipo', ['Interna completa', 'Interna parcial', 'Seguimiento de acciones', 'Externa de certificación (etapa 1)', 'Externa de certificación (etapa 2)', 'Externa de vigilancia'], true),
            area('procesos', 'Procesos o áreas', true), area('requisitos', 'Requisitos o enfoque'), date('fecha-programada', 'Fecha programada', true),
            text('auditor-lider', 'Auditor líder'), text('equipo', 'Equipo auditor'),
            select('estado', 'Estado', ['Programada', 'Realizada', 'Reprogramada', 'Cancelada'], true),
            text('referencia', 'Registros relacionados'), area('observaciones', 'Observaciones'),
        ] } },
        { title: 'Seguimiento del programa', fields: [area('cumplimiento', 'Cumplimiento del programa y cambios realizados'), area('eficacia', 'Evaluación de la eficacia del programa')] },
        approval('Aprobación del programa'),
    ],
};

const correctiveLog: DigitalTemplate = {
    key: 'seguimiento-acciones-correctivas', code: 'ISO-F-18', title: 'Seguimiento de no conformidades y acciones correctivas', kind: 'form', area: 'ISO', priority: 18,
    sourceFiles: [], sourceIsExample: false,
    description: 'Bitácora de Coordinación ISO para controlar cada RAC desde su apertura hasta la verificación de eficacia y el cierre.',
    relatedCodes: ['ISO-P-04', 'ISO-F-08', 'PRD-F-05', 'ISO-F-19'],
    sections: [
        { title: 'Datos del corte', fields: [text('coordinador', 'Coordinación ISO', true), date('fecha-corte', 'Fecha de corte', true), text('origen-general', 'Origen o periodo que se controla')] },
        { title: 'Registro de RAC', paragraphs: [
            'Una fila por RAC. El avance se actualiza en cada corte y la RAC se cierra sólo después de verificar la eficacia con evidencia.',
        ], table: { key: 'registro', label: 'No conformidades y acciones correctivas', minRows: 1, columns: [
            text('rac', 'No. RAC', true), date('fecha-apertura', 'Fecha de apertura', true),
            select('origen', 'Origen', ['Auditoría interna', 'Auditoría externa', 'Queja de cliente', 'Producto o servicio no conforme', 'Proveedor', 'Revisión por la Dirección', 'Otro'], true),
            text('proceso', 'Proceso', true),
            select('clasificacion', 'Clasificación', ['No conformidad mayor', 'No conformidad menor', 'Observación', 'Oportunidad de mejora', 'No conformidad operativa'], true),
            text('requisito', 'Requisito'), area('descripcion', 'Descripción breve', true), text('responsable', 'Responsable', true),
            date('fecha-analisis', 'Fecha límite del análisis'), date('fecha-compromiso', 'Fecha compromiso de la última acción'),
            select('avance', 'Avance', ['Abierta: análisis pendiente', 'Abierta: acciones en proceso', 'Implementada: eficacia pendiente', 'Cerrada eficaz', 'Cerrada no eficaz: nueva RAC'], true),
            date('fecha-eficacia', 'Fecha de verificación de eficacia'), date('fecha-cierre', 'Fecha de cierre'), area('comentarios', 'Comentarios del seguimiento'),
        ] } },
        { title: 'Resumen del corte', fields: [num('total', 'RAC registradas', 0), num('abiertas', 'Abiertas', 0), num('implementadas', 'Implementadas con eficacia pendiente', 0), num('cerradas', 'Cerradas', 0), num('vencidas', 'Con fecha vencida', 0), area('analisis', 'Análisis del corte y decisiones')] },
        review('Revisión del corte'),
    ],
};

const contextRisks: DigitalTemplate = {
    key: 'matriz-contexto-riesgos', code: 'ISO-F-19', title: 'Matriz de contexto, partes interesadas, riesgos y oportunidades', kind: 'form', area: 'ISO', priority: 19,
    sourceFiles: [], sourceIsExample: false,
    description: 'Determina las cuestiones internas y externas, incluido el cambio climático, las partes interesadas y sus requisitos, y evalúa riesgos y oportunidades de cada proceso.',
    relatedCodes: ['PGR-ISO-02', 'ISO-F-15', 'ISO-P-01', 'ISO-F-06', 'ISO-P-04'],
    sections: [
        { title: 'Datos de la evaluación', fields: [text('periodo', 'Periodo', true), text('coordino', 'Coordinó la evaluación', true), date('fecha', 'Fecha', true), text('participantes', 'Participantes')] },
        paragraph('Método de evaluación',
            'Severidad (S) de 1 a 5: 1 sin efecto en el cliente; 3 retrabajo o retraso interno; 5 producto no conforme entregado, reclamo o pérdida de cliente.',
            'Probabilidad (P) de 1 a 5: 1 no ha ocurrido y hay controles; 3 ocurrió en el último año; 5 ocurre con frecuencia o no hay control.',
            'Nivel = S × P. De 15 a 25 es alto: acción obligatoria con responsable y fecha. De 8 a 14 es medio: acción o justificación aprobada por Dirección. De 1 a 7 es bajo: seguimiento.',
            'Las oportunidades se priorizan por beneficio y factibilidad, de 1 a 5 cada uno. La eficacia de las acciones se revisa en la revisión por la Dirección.'),
        { title: 'Cuestiones internas y externas', table: { key: 'cuestiones', label: 'Cuestiones del contexto', minRows: 1, columns: [
            select('tipo', 'Tipo', ['Interna', 'Externa'], true),
            select('categoria', 'Categoría', ['Estratégica', 'Operativa', 'Tecnológica', 'Mercado y clientes', 'Legal y regulatoria', 'Económica', 'Ambiental y cambio climático', 'Personas'], true),
            area('cuestion', 'Cuestión', true), area('efecto', 'Efecto en los resultados del SGC'), text('proceso', 'Proceso relacionado'), text('seguimiento', 'Cómo se da seguimiento'),
        ] } },
        { title: 'Partes interesadas', table: { key: 'partes-interesadas', label: 'Partes interesadas pertinentes', minRows: 1, columns: [
            text('parte', 'Parte interesada', true), area('necesidades', 'Necesidades y expectativas', true),
            select('requisito-sgc', '¿Se convierte en requisito del SGC?', ['Sí', 'No']), area('atencion', 'Cómo se atiende'), text('seguimiento', 'Seguimiento'),
        ] } },
        { title: 'Riesgos y oportunidades', table: { key: 'riesgos', label: 'Evaluación de riesgos y oportunidades', minRows: 1, columns: [
            text('proceso', 'Proceso', true), select('tipo', 'Tipo', ['Riesgo', 'Oportunidad'], true), area('descripcion', 'Descripción', true), area('causa-efecto', 'Causa y efecto'),
            num('severidad', 'S o beneficio', 1, 5), num('probabilidad', 'P o factibilidad', 1, 5), num('nivel', 'Nivel', 1, 25),
            select('prioridad', 'Prioridad', ['Alta', 'Media', 'Baja', 'Por evaluar']), area('accion', 'Acción'), text('responsable', 'Responsable'), date('fecha', 'Fecha compromiso'),
            select('estado', 'Estado', ['Por evaluar', 'Abierto', 'En tratamiento', 'Cerrado eficaz', 'Reevaluar']), area('eficacia', 'Resultado y eficacia'),
        ] } },
        approval('Revisión y aprobación de la Dirección'),
    ],
};

const objectives: DigitalTemplate = {
    key: 'objetivos-indicadores', code: 'ISO-F-20', title: 'Matriz de objetivos e indicadores de calidad', kind: 'form', area: 'ISO', priority: 20,
    sourceFiles: [], sourceIsExample: false,
    description: 'Define cómo se mide cada objetivo de calidad, su meta, frecuencia, fuente de datos y responsable, y registra los resultados del periodo.',
    relatedCodes: ['PGR-ISO-02', 'POL-ISO-01', 'ISO-P-01', 'ISO-F-14'],
    sections: [
        { title: 'Datos del periodo', fields: [text('periodo', 'Periodo', true), text('responsable', 'Responsable del seguimiento', true), date('fecha-corte', 'Fecha de corte', true)] },
        { title: 'Objetivos e indicadores', table: { key: 'objetivos', label: 'Objetivos de calidad', minRows: 1, columns: [
            area('objetivo', 'Objetivo', true), text('proceso', 'Proceso'), text('indicador', 'Indicador', true), area('formula', 'Fórmula', true), text('meta', 'Meta', true),
            select('frecuencia', 'Frecuencia', ['Mensual', 'Bimestral', 'Trimestral', 'Semestral', 'Anual'], true), text('fuente', 'Fuente de datos'), text('responsable', 'Responsable', true),
            text('resultado', 'Último resultado'), select('cumple', 'Cumple', ['Sí', 'No', 'Sin medición']), area('accion', 'Acción si no cumple'),
        ] } },
        { title: 'Mediciones', table: { key: 'mediciones', label: 'Resultados por periodo', minRows: 0, columns: [
            text('indicador', 'Indicador', true), text('periodo', 'Periodo', true), text('valor', 'Resultado', true), text('meta', 'Meta'), select('cumple', 'Cumple', ['Sí', 'No']), area('comentario', 'Análisis'),
        ] } },
        { title: 'Análisis', fields: [area('analisis', 'Tendencias, conclusiones y decisiones')] },
        review(),
    ],
};

const attendance: DigitalTemplate = {
    key: 'lista-asistencia', code: 'ISO-F-21', title: 'Lista de asistencia', kind: 'form', area: 'ISO', priority: 21,
    sourceFiles: [], sourceIsExample: false,
    description: 'Registra la asistencia y los acuerdos de reuniones de auditoría, capacitaciones, revisiones por la Dirección y reuniones del SGC.',
    relatedCodes: ['ISO-P-03', 'ISO-P-01', 'RHU-F-01'],
    sections: [
        { title: 'Datos del evento', fields: [
            select('evento', 'Tipo de evento', ['Reunión de apertura de auditoría', 'Reunión de cierre de auditoría', 'Capacitación', 'Revisión por la Dirección', 'Reunión del SGC', 'Otra'], true),
            text('tema', 'Tema', true), date('fecha', 'Fecha', true), text('horario', 'Horario'), text('lugar', 'Lugar'),
            text('conduce', 'Conduce o imparte', true), text('referencia', 'Referencia (auditoría, curso o folio)'),
        ] },
        { title: 'Asistentes', table: { key: 'asistentes', label: 'Asistentes', minRows: 1, columns: [
            text('nombre', 'Nombre', true), text('puesto', 'Puesto'), text('area', 'Área'), signature('firma', 'Firma'),
        ] } },
        { title: 'Contenido y acuerdos', fields: [area('agenda', 'Agenda o contenido'), area('acuerdos', 'Acuerdos'), area('evaluacion', 'Evaluación de la comprensión o eficacia, cuando aplique')] },
        { title: 'Cierre', fields: [text('responsable', 'Responsable del registro', true), signature('firma-responsable', 'Firma', true), date('fecha-registro', 'Fecha', true)] },
    ],
};

const calibration: DigitalTemplate = {
    key: 'inventario-calibracion', code: 'CAL-F-01', title: 'Inventario y programa de calibración de equipos de medición', kind: 'form', area: 'Calidad', priority: 30,
    sourceFiles: [], sourceIsExample: false,
    description: 'Identifica los instrumentos de seguimiento y medición, su estado de calibración o verificación y la trazabilidad a patrones nacionales o internacionales.',
    relatedCodes: ['PRD-01', 'PRD-F-01', 'PRD-F-04', 'ISO-P-04'],
    sections: [
        paragraph('Criterios',
            'Se registra todo instrumento con el que se acepta o rechaza producto: calibradores, micrómetros, indicadores, alturímetros, flexómetros, escuadras, galgas de soldadura, torquímetros y los palpadores o sistemas de medición de las máquinas cuando se usen para liberar.',
            'Cada instrumento lleva identificación visible y etiqueta con la fecha de la próxima calibración. La calibración externa se hace con laboratorio acreditado ante la EMA y el certificado se conserva en el ERP.',
            'Si un instrumento resulta fuera de tolerancia, se retira de uso y Calidad evalúa la validez de las mediciones anteriores desde la última calibración conforme. La evaluación se registra en ISO-F-08 o PRD-F-05.'),
        { title: 'Datos del inventario', fields: [text('responsable', 'Responsable', true), date('fecha-actualizacion', 'Fecha de actualización', true)] },
        { title: 'Equipos', table: { key: 'equipos', label: 'Instrumentos de medición', minRows: 1, columns: [
            text('id', 'Identificación', true), text('instrumento', 'Instrumento', true), text('marca-modelo', 'Marca y modelo'), text('serie', 'No. de serie'), text('rango', 'Rango'), text('resolucion', 'Resolución'),
            text('ubicacion', 'Ubicación o responsable'),
            select('control', 'Tipo de control', ['Calibración externa acreditada', 'Verificación interna con patrón', 'Verificación funcional', 'Fuera de uso'], true),
            select('frecuencia', 'Frecuencia', ['6 meses', '12 meses', '24 meses', 'Antes de cada uso']),
            date('ultima', 'Última calibración'), date('proxima', 'Próxima calibración'), text('certificado', 'Certificado'),
            select('resultado', 'Resultado', ['Conforme', 'No conforme: fuera de uso', 'Pendiente']), area('observaciones', 'Observaciones'),
        ] } },
        review(),
    ],
};

const competence: DigitalTemplate = {
    key: 'matriz-competencias', code: 'RHU-F-03', title: 'Matriz de competencias y calificaciones del personal', kind: 'form', area: 'Recursos Humanos', priority: 40,
    sourceFiles: [], sourceIsExample: false,
    description: 'Compara la competencia requerida por puesto con la evidencia de cada persona y registra calificaciones especiales como soldadores, inspectores y auditores internos.',
    relatedCodes: ['RHU-01', 'DOC-RHU-02', 'RHU-F-01', 'ISO-F-16'],
    sections: [
        { title: 'Datos', fields: [text('area', 'Área o proceso', true), date('fecha', 'Fecha de corte', true)] },
        { title: 'Competencia por persona', table: { key: 'personal', label: 'Evaluación de competencia', minRows: 1, columns: [
            text('nombre', 'Nombre', true), text('puesto', 'Puesto', true), area('requerida', 'Competencia requerida (educación, formación, experiencia)', true), area('evidencia', 'Evidencia'),
            select('evaluacion', 'Evaluación', ['Competente', 'Competente con supervisión', 'En formación', 'No evaluado'], true),
            area('brecha', 'Brecha'), area('accion', 'Acción'), date('fecha-compromiso', 'Fecha compromiso'), area('eficacia', 'Eficacia de la acción'),
        ] } },
        { title: 'Calificaciones especiales', table: { key: 'calificaciones', label: 'Calificaciones vigentes', minRows: 0, columns: [
            text('nombre', 'Nombre', true), select('tipo', 'Tipo', ['Soldador (WPQ)', 'Inspector', 'Auditor interno', 'Operador de equipo especial', 'Otra'], true),
            text('norma', 'Norma o criterio'), text('alcance', 'Alcance (WPS, proceso, posición)'), date('emision', 'Emisión'), date('vigencia', 'Vigencia'), text('evidencia', 'Evidencia'),
        ] } },
        approval(),
    ],
};

const maintenance: DigitalTemplate = {
    key: 'programa-mantenimiento', code: 'PRD-F-06', title: 'Programa de mantenimiento preventivo de maquinaria y equipo', kind: 'form', area: 'Producción', priority: 46,
    sourceFiles: [], sourceIsExample: false,
    description: 'Planifica y registra el mantenimiento preventivo de la infraestructura que afecta la conformidad del producto: centros de maquinado, equipos de soldadura, compresores y herramientas.',
    relatedCodes: ['PRD-01', 'ISO-F-19'],
    sections: [
        { title: 'Datos del programa', fields: [text('periodo', 'Periodo', true), text('responsable', 'Responsable', true), date('fecha', 'Fecha de elaboración', true)] },
        { title: 'Programa', table: { key: 'equipos', label: 'Mantenimiento por equipo', minRows: 1, columns: [
            text('equipo', 'Equipo', true), text('id', 'Identificación'), text('ubicacion', 'Ubicación'), area('actividad', 'Actividad', true),
            select('frecuencia', 'Frecuencia', ['Diaria', 'Semanal', 'Mensual', 'Trimestral', 'Semestral', 'Anual', 'Según horas de uso'], true),
            text('responsable', 'Responsable'), date('programada', 'Fecha programada'), date('realizada', 'Fecha realizada'),
            select('estado', 'Estado', ['Programado', 'Realizado', 'Vencido', 'Correctivo']), area('evidencia', 'Evidencia u observaciones'),
        ] } },
        review(),
    ],
};

const approvedSuppliers: DigitalTemplate = {
    key: 'padron-proveedores-aprobados', code: 'COM-F-03', title: 'Lista de proveedores aprobados', kind: 'form', area: 'Compras', priority: 33,
    sourceFiles: [], sourceIsExample: false,
    description: 'Concentra los proveedores externos autorizados para cada tipo de suministro, su criticidad, calificación vigente y fecha de reevaluación.',
    relatedCodes: ['COM-01', 'DOC-GAD-01', 'GAD-F-03', 'GAD-F-04'],
    sections: [
        paragraph('Criterios',
            'Sólo se emiten órdenes de compra de materiales, procesos o servicios críticos a proveedores Aprobados o Condicionados. Un proveedor Condicionado requiere verificación al 100 % en recepción hasta su reevaluación.',
            'Calificación según DOC-GAD-01: calidad 40 %, entrega 30 %, servicio 15 % y precio 15 %. De 85 a 100 Aprobado; de 70 a 84 Condicionado; menos de 70 No aprobado.'),
        { title: 'Datos', fields: [text('responsable', 'Responsable de Compras', true), date('fecha-corte', 'Fecha de corte', true)] },
        { title: 'Proveedores', table: { key: 'proveedores', label: 'Proveedores', minRows: 1, columns: [
            text('proveedor', 'Proveedor', true), text('suministro', 'Suministro'), select('criticidad', 'Criticidad', ['Crítico', 'No crítico'], true),
            select('metodo', 'Método de aprobación', ['Evaluación inicial GAD-F-03', 'Historial de desempeño GAD-F-04', 'Visita o auditoría', 'Designado por el cliente']),
            num('calificacion', 'Calificación', 0, 100), select('estado', 'Estado', ['Aprobado', 'Condicionado', 'En evaluación', 'No aprobado', 'Inactivo'], true),
            date('fecha-evaluacion', 'Fecha de evaluación'), date('proxima', 'Próxima reevaluación'), area('observaciones', 'Observaciones'),
        ] } },
        approval(),
    ],
};

const designPlan: DigitalTemplate = {
    key: 'plan-diseno-desarrollo', code: 'ING-F-01', title: 'Plan y revisión de diseño y desarrollo', kind: 'form', area: 'Ingeniería', priority: 51,
    sourceFiles: [], sourceIsExample: false,
    description: 'Controla las entradas, etapas, revisiones, verificación, validación, salidas y cambios de cada proyecto que SMAA diseña.',
    relatedCodes: ['ING-P-01', 'VTA-F-01', 'VTA-F-02', 'PRD-F-01'],
    sections: [
        { title: 'Proyecto', fields: [text('proyecto', 'Proyecto', true), text('cliente', 'Cliente', true), text('ot', 'Orden de trabajo'), text('cotizacion', 'Cotización o pedido'),
            select('tipo', 'Tipo', ['Dispositivo o fixture', 'Estación de automatización', 'Prototipo', 'Producto propio', 'Modificación de diseño del cliente'], true),
            text('responsable', 'Responsable del diseño', true), date('fecha-inicio', 'Fecha de inicio', true)] },
        { title: 'Entradas', fields: [area('funcionales', 'Requisitos funcionales y de desempeño', true), area('requisitos-cliente', 'Requisitos y especificaciones del cliente', true),
            area('normas', 'Requisitos legales, normas y códigos aplicables'), area('antecedentes', 'Información de diseños similares'), area('fallas', 'Consecuencias potenciales de falla')] },
        { title: 'Etapas y controles', table: { key: 'etapas', label: 'Plan de etapas', minRows: 1, columns: [
            select('etapa', 'Etapa', ['Planificación', 'Revisión de diseño', 'Verificación', 'Validación', 'Liberación a producción', 'Cambio'], true),
            area('descripcion', 'Actividad y criterio', true), text('responsable', 'Responsable'), date('fecha-plan', 'Fecha planeada'), date('fecha-real', 'Fecha real'),
            select('resultado', 'Resultado', ['Pendiente', 'Aprobado', 'Aprobado con cambios', 'Rechazado']), area('evidencia', 'Evidencia'),
        ] } },
        { title: 'Salidas', fields: [area('planos', 'Planos, modelos y revisión'), area('materiales', 'Lista de materiales'), area('aceptacion', 'Criterios de aceptación e inspección'), area('instrucciones', 'Instrucciones de fabricación, uso o mantenimiento')] },
        { title: 'Cambios de diseño', table: { key: 'cambios', label: 'Cambios', minRows: 0, columns: [
            area('descripcion', 'Cambio', true), area('motivo', 'Motivo'), area('impacto', 'Impacto evaluado'), text('autorizo', 'Autorizó'), date('fecha', 'Fecha'),
        ] } },
        { title: 'Liberación', fields: [text('libero', 'Liberó', true), signature('firma-libero', 'Firma', true), date('fecha-liberacion', 'Fecha', true),
            select('acepta-cliente', 'Aceptación del cliente', ['Sí', 'No', 'No aplica']), area('evidencia-cliente', 'Evidencia de la aceptación')] },
    ],
};

/* ---------------------------------------------------- documentos narrativos */

const doc = (template: Omit<DigitalTemplate, 'kind' | 'sourceFiles' | 'sourceIsExample' | 'captureEnabled'>): DigitalTemplate =>
    ({ ...template, kind: 'document', sourceFiles: [], sourceIsExample: false, captureEnabled: false });

const manual = doc({
    key: 'manual-sgc', code: 'MAN-SGC-01', title: 'Manual del sistema de gestión de la calidad', area: 'ISO', priority: 0,
    description: 'Describe el alcance del SGC, la aplicabilidad de los requisitos, los procesos y su interacción y la estructura documental de SMAA.',
    relatedCodes: ['POL-ISO-01', 'PGR-ISO-02', 'MP-ISO-04', 'ISO-F-15', 'ISO-F-16', 'ING-P-01', 'ISO-P-02'],
    sections: [
        draftNote('la RAC-2026-01 de la auditoría interna AI-2026-01'),
        paragraph('Organización',
            'SMAA S.A. de C.V. fabrica piezas maquinadas, estructuras y ensambles soldados, dispositivos de sujeción (fixtures), estaciones de automatización y prototipos para clientes industriales, con centros de maquinado CNC, procesos de soldadura SMAW, GMAW y GTAW y ensamble mecánico y eléctrico.',
            'Pendiente antes de aprobar: confirmar la razón social completa, que los documentos del ERP abrevian como «SMAA S.A. de C.V.», y el domicilio del sitio, que la planeación estratégica registra distinto en su portada (Delicias) y en su alcance (Chihuahua).'),
        paragraph('Alcance del sistema',
            'Propuesta: «Diseño, fabricación por maquinado CNC y soldadura, ensamble y automatización de piezas, dispositivos y estaciones de trabajo industriales, desde la cotización hasta la entrega al cliente».',
            'El alcance se revisa una vez al año en la revisión por la Dirección y cada vez que cambie el tipo de producto o servicio.'),
        { title: 'Aplicabilidad de los requisitos', paragraphs: ['Todos los requisitos de ISO 9001 aplican, salvo los que se justifican en la tabla. Ninguna exclusión puede afectar la capacidad de SMAA de dar productos conformes.'],
            table: { key: 'aplicabilidad', label: 'Aplicabilidad', columns: [text('requisito', 'Requisito'), text('aplica', 'Aplica'), area('justificacion', 'Justificación o forma de cumplimiento')], initialRows: [
                { requisito: '8.3 Diseño y desarrollo', aplica: 'Sí', justificacion: 'SMAA diseña fixtures, estaciones de automatización, prototipos y productos propios. Se controla con ING-P-01 e ING-F-01. Cuando el cliente entrega el diseño completo, el control se limita a la revisión de requisitos (VTA-F-01).' },
                { requisito: '7.1.5.2 Trazabilidad de las mediciones', aplica: 'Sí', justificacion: 'Los instrumentos con los que se libera producto se controlan con CAL-F-01.' },
                { requisito: '8.5.1 f) Validación de procesos especiales', aplica: 'Sí', justificacion: 'La soldadura no se verifica por completo después de realizada. Se valida con WPS, PQR y calificación de soldadores (RHU-F-03).' },
                { requisito: '8.5.3 Propiedad del cliente', aplica: 'Sí', justificacion: 'Material, planos y piezas que entrega el cliente se controlan con PRD-F-02.' },
                { requisito: '8.5.5 Actividades posteriores a la entrega', aplica: 'Sí', justificacion: 'Garantías y soporte de estaciones de automatización según PRD-F-03.' },
            ] } },
        { title: 'Procesos del sistema', paragraphs: ['La interacción se muestra en MP-ISO-04 y cada proceso se describe en su ficha (ISO-F-15).'],
            table: { key: 'procesos', label: 'Procesos', columns: [text('proceso', 'Proceso'), text('tipo', 'Tipo'), text('responsable', 'Responsable'), text('documentos', 'Documentos principales')], initialRows: [
                { proceso: 'Dirección y planeación estratégica', tipo: 'Estratégico', responsable: 'Dirección general', documentos: 'POL-ISO-01, PGR-ISO-02, ISO-P-01, ISO-F-19, ISO-F-20' },
                { proceso: 'Ventas y revisión de requisitos', tipo: 'Operativo', responsable: 'Dirección general', documentos: 'VTA-01, VTA-F-01, VTA-F-02, VTA-F-03' },
                { proceso: 'Ingeniería y diseño', tipo: 'Operativo', responsable: 'Por designar', documentos: 'ING-P-01, ING-F-01' },
                { proceso: 'Compras y proveedores externos', tipo: 'Apoyo', responsable: 'Compras y Administración', documentos: 'COM-01, COM-F-01, COM-F-02, COM-F-03, DOC-GAD-01, GAD-F-03, GAD-F-04' },
                { proceso: 'Producción (maquinado, soldadura, ensamble y automatización)', tipo: 'Operativo', responsable: 'Producción', documentos: 'PRD-01, PRD-F-01, PRD-F-03, PRD-F-06' },
                { proceso: 'Control de calidad y liberación', tipo: 'Operativo', responsable: 'Calidad', documentos: 'PRD-F-04, PRD-F-05, CAL-F-01' },
                { proceso: 'Logística, almacén y entregas', tipo: 'Operativo', responsable: 'Producción', documentos: 'PRD-F-02, ALM-F-01' },
                { proceso: 'Facturación y cobranza', tipo: 'Apoyo', responsable: 'Compras y Administración', documentos: 'GAD-01, MP-GAD-01, DOC-GAD-02' },
                { proceso: 'Recursos humanos', tipo: 'Apoyo', responsable: 'Recursos Humanos', documentos: 'RHU-01, DOC-RHU-02, RHU-F-01, RHU-F-03' },
                { proceso: 'Gestión del SGC (documentos, auditorías, mejora)', tipo: 'Evaluación y mejora', responsable: 'Coordinación ISO', documentos: 'ISO-P-02, ISO-P-03, ISO-P-04, ISO-F-01, ISO-F-17, ISO-F-18' },
            ] } },
        { title: 'Estructura documental', table: { key: 'niveles', label: 'Niveles', columns: [text('nivel', 'Nivel'), text('tipo', 'Tipo'), text('ejemplos', 'Ejemplos')], initialRows: [
            { nivel: '1', tipo: 'Manual, política y planeación', ejemplos: 'MAN-SGC-01, POL-ISO-01, PGR-ISO-02' },
            { nivel: '2', tipo: 'Procedimientos y fichas de proceso', ejemplos: 'ISO-P-02, ISO-P-03, ISO-P-04, VTA-01, COM-01, PRD-01, ING-P-01' },
            { nivel: '3', tipo: 'Instrucciones, mapas y documentos de apoyo', ejemplos: 'IT-RHU-01, MP-ISO-01 a MP-ISO-04, DOC-RHU-02' },
            { nivel: '4', tipo: 'Formatos y registros', ejemplos: 'Formatos ISO-F, VTA-F, PRD-F, COM-F, CAL-F y los registros de los módulos del ERP' },
        ] } },
        paragraph('Información documentada en el ERP',
            'Los documentos y formatos se controlan en el módulo Documentos del ERP (ISO-P-02). Las órdenes de trabajo, compras, liberaciones de calidad, entregas y su bitácora de cambios son registros del SGC y se conservan en el ERP con respaldo periódico.'),
        paragraph('Responsabilidades', `Los responsables de los procesos (${RESPONSIBLE_POSITIONS}) y sus autoridades se asignan en ISO-F-16 y en DOC-RHU-02.`),
    ],
});

const documentedInformation = doc({
    key: 'procedimiento-informacion-documentada', code: 'ISO-P-02', title: 'Procedimiento de control de la información documentada', area: 'ISO', priority: 2,
    description: 'Establece cómo se elaboran, revisan, aprueban, distribuyen, cambian, conservan y retiran los documentos y registros del SGC en el ERP.',
    relatedCodes: ['ISO-F-01', 'ISO-F-02', 'ISO-F-03', 'ISO-F-04', 'ISO-F-05', 'ISO-F-06', 'ISO-F-07', 'MP-ISO-01'],
    sections: [
        draftNote('la RAC-2026-05 de la auditoría interna AI-2026-01'),
        paragraph('Objetivo', 'Asegurar que la información documentada del SGC esté aprobada, identificada, disponible donde se usa, protegida y que sólo se use la versión vigente.'),
        paragraph('Alcance', 'Aplica a manuales, políticas, procedimientos, instrucciones, mapas, formatos y registros del SGC, internos y de origen externo, en el ERP y en papel.'),
        { title: 'Responsabilidades', table: { key: 'responsabilidades', label: 'Responsabilidades', columns: [text('puesto', 'Puesto'), area('responsabilidad', 'Responsabilidad')], initialRows: [
            { puesto: 'Coordinación ISO', responsabilidad: 'Administra el módulo Documentos, asigna códigos, revisa el formato y mantiene ISO-F-01, ISO-F-02 e ISO-F-05.' },
            { puesto: 'Responsable del proceso', responsabilidad: 'Elabora o solicita el documento, revisa su contenido técnico y difunde los cambios a su personal.' },
            { puesto: 'Dirección general', responsabilidad: 'Aprueba manual, política, planeación y procedimientos. Puede delegar por escrito la aprobación de formatos.' },
        ] } },
        { title: 'Codificación', paragraphs: ['El código se forma con el prefijo del proceso, el tipo y un consecutivo. La versión y la revisión las asigna el ERP en cada cambio aprobado.'],
            table: { key: 'codigos', label: 'Prefijos', columns: [text('prefijo', 'Prefijo'), text('uso', 'Uso')], initialRows: [
                { prefijo: 'MAN-', uso: 'Manuales' }, { prefijo: 'POL-', uso: 'Política' }, { prefijo: 'PGR-', uso: 'Planes y programas' },
                { prefijo: 'ISO-P, VTA-, COM-, PRD-, GAD-, RHU-, ING-P', uso: 'Procedimientos por proceso' },
                { prefijo: '…-F-', uso: 'Formatos' }, { prefijo: 'IT-', uso: 'Instrucciones de trabajo' }, { prefijo: 'MP-', uso: 'Mapas de proceso' },
                { prefijo: 'DOC-', uso: 'Documentos de apoyo' }, { prefijo: 'EXT-', uso: 'Documentos externos' },
            ] } },
        paragraph('Alta de documentos nuevos', 'El solicitante llena ISO-F-03 (RDN) en el ERP. Coordinación ISO asigna código y crea el documento en borrador. El responsable del proceso revisa y Dirección aprueba en «Historial y firmas». El ERP registra aprobador, fecha y firma y lo publica como vigente.'),
        paragraph('Cambios', 'Los cambios se solicitan con ISO-F-04 (RCD). Las sugerencias que no son urgentes se juntan en ISO-F-07 para la siguiente revisión. Si el cambio afecta un proceso, se evalúa con ISO-F-06. El ERP conserva cada versión anterior y su resumen de cambios en ISO-F-05.'),
        paragraph('Distribución y uso', 'El personal consulta los documentos vigentes en el ERP. Las copias impresas para piso se identifican como «Copia controlada» con la revisión vigente y se retiran al publicarse una nueva. Los formatos se llenan en el ERP; el PDF impreso sirve para recabar firmas autógrafas y se escanea como evidencia de la captura.'),
        paragraph('Registros', 'ISO-F-02 define para cada registro: responsable, lugar de resguardo, tiempo de conservación y disposición final. Los registros del ERP no se borran: se cancelan con motivo y quedan en la bitácora. El respaldo de la base de datos se hace al menos cada mes y antes de cada cambio importante del sistema.'),
        paragraph('Documentos externos', 'Normas, planos y especificaciones del cliente y manuales de equipo se registran en ISO-F-01 como origen externo, con su edición, y se conservan en la OT o en el módulo Documentos.'),
        paragraph('Documentos obsoletos', 'El ERP marca como obsoleta la versión sustituida y sólo la muestra en el historial. Una copia obsoleta que se conserve por referencia se identifica como «Obsoleta».'),
    ],
});

const internalAudits = doc({
    key: 'procedimiento-auditorias-internas', code: 'ISO-P-03', title: 'Procedimiento de auditorías internas', area: 'ISO', priority: 3,
    description: 'Define cómo se programan, planifican, realizan, informan y siguen las auditorías internas del SGC.',
    relatedCodes: ['ISO-F-17', 'ISO-F-13', 'PGR-ISO-01', 'ISO-F-21', 'ISO-F-10', 'ISO-F-09', 'ISO-F-11', 'ISO-F-12', 'ISO-F-08', 'ISO-F-18'],
    sections: [
        draftNote('la RAC-2026-08 de la auditoría interna AI-2026-01'),
        paragraph('Objetivo', 'Determinar si el SGC es conforme con los requisitos de SMAA y de ISO 9001 y si se implementa y mantiene eficazmente.'),
        paragraph('Programa', 'Coordinación ISO elabora el programa anual (ISO-F-17) y Dirección lo aprueba. Todos los procesos se auditan al menos una vez al año; los procesos con no conformidades, cambios o riesgos altos se auditan con mayor frecuencia.'),
        paragraph('Auditores', 'Los auditores internos acreditan un curso de ISO 9001 y de auditorías conforme a ISO 19011 (RHU-F-03). Ningún auditor audita su propio trabajo; cuando no es posible por el tamaño de la empresa, el plan asigna a otro auditor ese proceso.'),
        paragraph('Planeación', 'Con al menos cinco días hábiles de anticipación, Coordinación ISO comunica la auditoría con ISO-F-13 y distribuye el plan PGR-ISO-01 con horarios, procesos, auditores y auditados.'),
        paragraph('Ejecución', 'La auditoría inicia con una reunión de apertura (ISO-F-21). Los auditores reúnen evidencia por entrevistas, observación y revisión de registros del ERP y la anotan en ISO-F-10. Cada hallazgo se redacta con requisito, evidencia y declaración de la falta.'),
        { title: 'Clasificación de hallazgos', table: { key: 'clasificacion', label: 'Clasificación', columns: [text('clase', 'Clase'), area('criterio', 'Criterio')], initialRows: [
            { clase: 'No conformidad mayor', criterio: 'Ausencia o falla total de un requisito, o situación que pone en riesgo la conformidad del producto entregado o la capacidad del SGC para lograr sus resultados.' },
            { clase: 'No conformidad menor', criterio: 'Incumplimiento parcial o aislado de un requisito que no compromete por sí solo la conformidad del producto.' },
            { clase: 'Observación', criterio: 'Situación que hoy cumple pero que, de no atenderse, puede convertirse en no conformidad.' },
            { clase: 'Oportunidad de mejora', criterio: 'Propuesta para mejorar la eficacia o eficiencia sin que exista incumplimiento.' },
        ] } },
        paragraph('Cierre e informe', 'En la reunión de cierre (ISO-F-21) se presentan los hallazgos. El auditor líder entrega el reporte ISO-F-09 con los resúmenes ISO-F-11 e ISO-F-12 en un máximo de dos días hábiles.'),
        { title: 'Plazos de las acciones', table: { key: 'plazos', label: 'Plazos', columns: [text('clase', 'Clase'), text('analisis', 'Análisis de causa'), text('acciones', 'Implementación'), text('eficacia', 'Verificación de eficacia')], initialRows: [
            { clase: 'No conformidad mayor', analisis: '5 días hábiles', acciones: 'Contención inmediata; acciones en un máximo de 60 días', eficacia: 'En los 90 días siguientes al cierre de acciones' },
            { clase: 'No conformidad menor', analisis: '10 días hábiles', acciones: 'Máximo 90 días', eficacia: 'En la siguiente auditoría o a los 90 días' },
            { clase: 'Observación y oportunidad de mejora', analisis: 'El responsable decide', acciones: 'Según el plan del proceso', eficacia: 'En la siguiente auditoría' },
        ] } },
        paragraph('Seguimiento', 'Cada no conformidad genera una RAC (ISO-F-08) que se controla en ISO-F-18 según ISO-P-04. Los resultados de las auditorías son entrada de la revisión por la Dirección (ISO-P-01).'),
    ],
});

const correctiveProcedure = doc({
    key: 'procedimiento-no-conformidad-accion-correctiva', code: 'ISO-P-04', title: 'Procedimiento de no conformidad y acción correctiva', area: 'ISO', priority: 4,
    description: 'Define cómo se reacciona ante una no conformidad, se analiza su causa raíz, se implementan acciones correctivas y se verifica su eficacia.',
    relatedCodes: ['ISO-F-08', 'ISO-F-18', 'PRD-F-05', 'PRD-01', 'ISO-F-19', 'ISO-P-03'],
    sections: [
        draftNote('la RAC-2026-07 de la auditoría interna AI-2026-01'),
        paragraph('Objetivo', 'Eliminar las causas de las no conformidades para que no vuelvan a ocurrir ni ocurran en otra parte.'),
        paragraph('Fuentes', 'Auditorías internas y externas, quejas y devoluciones de clientes, producto rechazado en inspección, proveedores no conformes, incumplimiento de objetivos y hallazgos de la revisión por la Dirección.'),
        paragraph('Reacción y corrección', 'Quien detecta un producto o servicio no conforme lo identifica y lo separa, y lo registra en PRD-F-05 en el ERP el mismo día, aunque después se cancele la OT. Calidad decide la disposición: retrabajo, reparación, uso con concesión del cliente o desecho.'),
        paragraph('Evaluación de la necesidad de acción', 'Calidad o Coordinación ISO abre una RAC (ISO-F-08) cuando la no conformidad proviene de una auditoría, es repetitiva, llega al cliente o su severidad es alta según ISO-F-19. Las demás se analizan en la revisión mensual de no conformidades.'),
        paragraph('Análisis de causa raíz', 'El responsable aplica los cinco porqués o el diagrama de Ishikawa con las personas que hacen el trabajo. La causa raíz describe la falla del sistema (método, criterio, recurso, competencia o control), no el error de una persona.'),
        paragraph('Acciones y verificación', 'Cada acción tiene responsable, fecha y evidencia esperada. Coordinación ISO verifica la implementación y, después de un periodo suficiente, la eficacia con datos (recurrencia, indicador o nueva auditoría). Si no fue eficaz se abre una nueva RAC.'),
        paragraph('Actualizaciones', 'Cuando la causa lo amerita se actualizan los riesgos (ISO-F-19), los documentos (ISO-P-02) o el SGC. Coordinación ISO informa el estado de las RAC en la revisión por la Dirección.'),
    ],
});

const designProcedure = doc({
    key: 'procedimiento-diseno-desarrollo', code: 'ING-P-01', title: 'Procedimiento de diseño y desarrollo', area: 'Ingeniería', priority: 50,
    description: 'Controla el diseño de fixtures, estaciones de automatización, prototipos y productos propios desde las entradas hasta la liberación y los cambios.',
    relatedCodes: ['ING-F-01', 'VTA-01', 'VTA-F-01', 'PRD-01', 'MAN-SGC-01'],
    sections: [
        draftNote('la RAC-2026-01 de la auditoría interna AI-2026-01'),
        paragraph('Cuándo aplica', 'Siempre que SMAA defina la solución técnica: dispositivos de sujeción, estaciones de automatización, prototipos, productos propios o cambios funcionales a un diseño del cliente. No aplica cuando el cliente entrega planos completos y aprobados; en ese caso basta VTA-F-01.'),
        paragraph('Planificación', 'Ventas registra la OT y el responsable del diseño abre ING-F-01 con etapas, responsables y fechas. La complejidad del proyecto define cuántas revisiones se necesitan; como mínimo hay una revisión antes de comprar material y una validación antes de entregar.'),
        paragraph('Entradas', 'Requisitos funcionales y de desempeño, especificaciones del cliente, normas aplicables, información de diseños anteriores y consecuencias de una falla. Las entradas incompletas o contradictorias se aclaran con el cliente antes de continuar (VTA-F-03).'),
        paragraph('Controles', 'Revisión: se evalúa si el diseño cumple las entradas. Verificación: cálculos, simulaciones, revisión de planos o primera pieza. Validación: prueba funcional con el cliente o en condiciones de uso. Todo se registra en ING-F-01 con evidencia en la OT.'),
        paragraph('Salidas', 'Planos y modelos con revisión, lista de materiales, criterios de aceptación e instrucciones de uso y mantenimiento. Las salidas se aprueban antes de liberar a producción.'),
        paragraph('Cambios', 'Todo cambio después de la liberación se registra en ING-F-01 con motivo, impacto y autorización; si afecta al cliente se requiere su aceptación.'),
    ],
});

export const internalAuditTemplates: DigitalTemplate[] = [
    auditProgram, correctiveLog, contextRisks, objectives, attendance, calibration, competence, maintenance, approvedSuppliers, designPlan,
    manual, documentedInformation, internalAudits, correctiveProcedure, designProcedure,
];
