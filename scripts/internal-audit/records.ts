/** Registros de la auditoría AI-2026-01 en los formatos del ERP. */
import type { DigitalRow, DigitalValues } from '../../src/lib/documents/schema';
import { AUDIT, CONVENTION, P, type Checklist } from './common';
import { accionesCorrectivas, auditoriasInternas, controlCambios, informacionDocumentada } from './checklists-sgc';
import { administracionFinanzas, comunicacion, quejas, recursosHumanos, satisfaccion } from './checklists-apoyo';
import { compras, produccion, revisionDireccion, ventas } from './checklists-direccion';
import { racs, racValues } from './racs';

export type Capture = { code: string; label: string; match: Record<string, string>; values: DigitalValues };

const SIM = 'Simulacro AI-2026-01: confirmar la información con los participantes antes de firmar.';

/** Listas en orden cronológico; `doc` es la referencia corta para ISO-F-12. */
const checklists: { list: Checklist; doc: string }[] = [
    { list: revisionDireccion, doc: 'ISO-P-01, PGR-ISO-02, POL-ISO-01' },
    { list: administracionFinanzas, doc: 'GAD-01, MP-GAD-01' },
    { list: recursosHumanos, doc: 'RHU-01, DOC-RHU-02' },
    { list: ventas, doc: 'VTA-01' },
    { list: satisfaccion, doc: 'ISO-F-14' },
    { list: compras, doc: 'COM-01, DOC-GAD-01' },
    { list: quejas, doc: 'MP-ISO-03' },
    { list: comunicacion, doc: 'MP-ISO-02, SGC-MC-01' },
    { list: produccion, doc: 'PRD-01, ALM-F-01' },
    { list: informacionDocumentada, doc: 'ISO-F-01 a ISO-F-07' },
    { list: controlCambios, doc: 'MP-ISO-01, ISO-F-06' },
    { list: auditoriasInternas, doc: 'ISO-F-09 a ISO-F-13, PGR-ISO-01' },
    { list: accionesCorrectivas, doc: 'ISO-F-08' },
];

const name = (role: string) => role.replace(/ \(.*$/, '');

/* ------------------------------------------------------------ planeación */

const OBJETIVO = 'Determinar si el sistema de gestión de la calidad es conforme con los requisitos de ISO 9001 y con los propios de SMAA, si se implementa y mantiene eficazmente, e identificar no conformidades y oportunidades de mejora antes de la auditoría de certificación.';
const ALCANCE = 'Todos los procesos del SGC: Dirección y planeación, Ventas, Compras, Producción (maquinado, soldadura y automatización), Control de calidad, Almacén y entregas, Administración y finanzas, Recursos humanos, Comunicación, Quejas, Satisfacción del cliente, Información documentada, Control de cambios, Auditorías internas y Acciones correctivas. Periodo revisado: julio a noviembre de 2026, con registros del ERP con corte al 30/11/2026.';
const CRITERIO = 'ISO 9001 (capítulos 4 a 10, con los temas de la transición a ISO 9001:2026), documentos del SGC de SMAA en el módulo Documentos del ERP, requisitos de los clientes y requisitos legales aplicables.';

const memo: Capture = {
    code: 'ISO-F-13', label: 'Memorándum AI-2026-01', match: { asunto: 'Auditoría interna AI-2026-01 al sistema de gestión de la calidad' },
    values: {
        para: `${P.irving} (Director General); responsables de proceso: ${P.paulina}, ${P.ernesto}, ${P.alejandro}`,
        de: `${P.eduardo} (Coordinador ISO)`, fecha: '2026-11-23', asunto: 'Auditoría interna AI-2026-01 al sistema de gestión de la calidad',
        proposito: `${OBJETIVO}\n\n${SIM}`, alcance: ALCANCE, criterio: CRITERIO,
        procesos: 'Día 1 (01/12/2026): Revisiones por la Dirección, Ventas, Satisfacción del cliente, Quejas, Comunicación, Administración y finanzas, Recursos humanos y Compras.\nDía 2 (02/12/2026): Producción, control de calidad, almacén y entregas; Información documentada; Control de cambios.\nDía 3 (03/12/2026): Auditorías internas; Acciones correctivas; reunión de cierre.',
        'procesos-produccion': 'Maquinado CNC, soldadura (WPS-001 a WPS-004), ensamble y automatización, liberación de Calidad, almacén y notas de entrega. Se revisará una muestra de OT de julio a noviembre de 2026 y se observará el trabajo en piso.',
        confidencialidad: 'La información revisada y los resultados son confidenciales y se usan sólo para la mejora del SGC. Los registros de clientes y del personal no salen de las instalaciones ni del ERP.',
        'equipo-auditor': `${P.eduardo} (auditor líder) y ${P.ernesto} (auditor). Ningún auditor revisa su propio trabajo: los procesos de Coordinación ISO los audita ${P.ernesto}; en Producción se excluyen las OT donde participó el auditor.`,
        'auditor-lider': P.eduardo, 'fecha-auditoria': '2026-12-01', 'aprobado-por': P.eduardo, 'fecha-aprobacion': '2026-11-23',
    },
};

const slot = (hora: string, dia: string, proceso: string, actividad: string, auditor: string, auditado: string): DigitalRow =>
    ({ hora, dia, proceso, 'actividad-requisito': actividad, auditor, 'principal-auditado': auditado });
const audit = (hora: string, c: Checklist) => slot(hora, c.fecha, c.proceso, `Requisitos ${c.requisitos}`, name(c.auditor), c.auditado.replace(/ \([^)]*\)/g, ''));
const ALL = 'Dirección y responsables de proceso';

const plan: Capture = {
    code: 'PGR-ISO-01', label: 'Plan AI-2026-01', match: { 'numero-auditoria': AUDIT },
    values: {
        'numero-auditoria': AUDIT, 'fecha-revision': '2026-11-25', revision: '1',
        programa: [
            slot('08:30 a 09:00', '2026-12-01', 'Reunión de apertura', 'Objetivo, alcance, criterios, plan, método y confidencialidad', 'Equipo auditor', ALL),
            audit('09:00 a 11:30', revisionDireccion), audit('09:00 a 10:30', administracionFinanzas), audit('10:30 a 12:30', recursosHumanos),
            audit('11:30 a 13:00', ventas), audit('14:00 a 15:00', satisfaccion), audit('14:00 a 16:00', compras), audit('15:00 a 16:00', quejas),
            audit('16:00 a 17:00', comunicacion),
            slot('17:00 a 17:30', '2026-12-01', 'Reunión de auditores', 'Revisión de avance y evidencias del día', 'Equipo auditor', 'No aplica'),
            audit('08:30 a 12:30', produccion), audit('14:00 a 16:00', informacionDocumentada), audit('16:00 a 17:00', controlCambios),
            audit('08:30 a 10:00', auditoriasInternas), audit('10:00 a 11:30', accionesCorrectivas),
            slot('11:30 a 12:30', '2026-12-03', 'Reunión de consenso', 'Clasificación de hallazgos y conclusiones', 'Equipo auditor', 'No aplica'),
            slot('12:30 a 13:30', '2026-12-03', 'Reunión de cierre', 'Presentación de hallazgos, conclusiones y plazos de las RAC', 'Equipo auditor', ALL),
        ],
        coordinador: P.eduardo, 'fecha-aprobacion': '2026-11-25',
    },
};

const PEOPLE: DigitalRow[] = [
    { nombre: P.irving, puesto: 'Director General', area: 'Dirección' },
    { nombre: P.paulina, puesto: 'Ingeniera Lean Manufacturing', area: 'Compras, Calidad y Administración' },
    { nombre: P.ernesto, puesto: 'Ingeniero Electromecánico (auditor interno)', area: 'Producción' },
    { nombre: P.eduardo, puesto: 'Coordinador ISO (auditor líder)', area: 'Coordinación ISO' },
    { nombre: P.alejandro, puesto: 'Ingeniero de Proyecto', area: 'Ingeniería' },
    { nombre: P.cesar, puesto: 'Ingeniero de Procesos', area: 'Producción' },
    { nombre: P.jorge, puesto: 'Técnico de Soldadura', area: 'Producción' },
].map(row => ({ ...row, firma: '' }));

const opening: Capture = {
    code: 'ISO-F-21', label: 'Apertura AI-2026-01', match: { evento: 'Reunión de apertura de auditoría', referencia: AUDIT },
    values: {
        evento: 'Reunión de apertura de auditoría', tema: 'Apertura de la auditoría interna AI-2026-01', fecha: '2026-12-01', horario: '08:30 a 09:00',
        lugar: 'Oficinas de SMAA', conduce: P.eduardo, referencia: AUDIT, asistentes: PEOPLE,
        agenda: '1. Presentación del equipo auditor.\n2. Objetivo, alcance y criterios (ISO-F-13).\n3. Plan y horarios (PGR-ISO-01).\n4. Método: entrevistas, revisión de registros en el ERP y observación en piso por muestreo.\n5. Clasificación de hallazgos: no conformidad mayor, menor, observación y oportunidad de mejora.\n6. Confidencialidad y canal de comunicación durante la auditoría.\n7. Dudas.',
        acuerdos: '1. Se confirma el plan sin cambios.\n2. Paulina Delgado acompaña la auditoría de Producción y Calidad del 02/12/2026.\n3. Los auditores consultan el ERP con sus usuarios personales, sin modificar registros.\n4. Cualquier cambio de horario se avisa al auditor líder.',
        evaluacion: SIM, responsable: P.eduardo, 'fecha-registro': '2026-12-01',
    },
};

const closing: Capture = {
    code: 'ISO-F-21', label: 'Cierre AI-2026-01', match: { evento: 'Reunión de cierre de auditoría', referencia: AUDIT },
    values: {
        evento: 'Reunión de cierre de auditoría', tema: 'Resultados de la auditoría interna AI-2026-01', fecha: '2026-12-03', horario: '12:30 a 13:30',
        lugar: 'Oficinas de SMAA', conduce: P.eduardo, referencia: AUDIT, asistentes: PEOPLE,
        agenda: '1. Agradecimiento y recordatorio del muestreo.\n2. Puntos fuertes.\n3. Hallazgos: 2 no conformidades mayores, 12 menores, 16 observaciones y 7 oportunidades de mejora.\n4. Conclusiones sobre la preparación para la certificación.\n5. RAC, responsables y plazos.\n6. Aclaraciones.',
        acuerdos: '1. Dirección acepta los hallazgos; no hay hallazgos en disputa.\n2. Coordinación ISO entrega las 14 RAC el 04/12/2026.\n3. Plazo para el análisis de causa y plan: 5 días hábiles para mayores (11/12/2026) y 10 días hábiles para menores (18/12/2026).\n4. Las no conformidades mayores (RAC-2026-01 y RAC-2026-02) deben tener evidencia de implementación antes de la etapa 2 de certificación.\n5. El reporte ISO-F-09 se entrega a Dirección el 04/12/2026.',
        evaluacion: SIM, responsable: P.eduardo, 'fecha-registro': '2026-12-03',
    },
};

/* -------------------------------------------------------------- ejecución */

const checklistCaptures: Capture[] = checklists.map(({ list: c }) => ({
    code: 'ISO-F-10', label: `Lista ${c.proceso}`, match: { 'numero-auditoria': AUDIT, 'proceso-area': c.proceso },
    values: {
        fecha: c.fecha, 'numero-auditoria': AUDIT, 'proceso-area': c.proceso, auditor: c.auditor, auditado: c.auditado,
        'requisitos-iso': `${c.requisitos}\nDocumentos de referencia: ${c.ficha}\nHorario: ${c.horario}\nLista: ${c.origen}\n${SIM}`,
        verificaciones: c.rows.map(([requisito, criterio, resultado, evidencia, categoria]) => ({ resultado, requisito, criterio, evidencia, categoria })),
        ncm: c.resumen.ncm, 'ncm-menor': c.resumen.ncmenor, observaciones: c.resumen.obs, oportunidades: c.resumen.om,
        'total-hallazgos': c.resumen.ncm + c.resumen.ncmenor + c.resumen.obs + c.resumen.om,
        'fecha-firma-auditado': c.fecha, 'fecha-firma-auditor': c.fecha,
    },
}));

const totals = checklists.reduce((t, { list: { resumen: r } }) => ({ ncm: t.ncm + r.ncm, menor: t.menor + r.ncmenor, obs: t.obs + r.obs, om: t.om + r.om }), { ncm: 0, menor: 0, obs: 0, om: 0 });

/* --------------------------------------------------------------- reporte */

const report: Capture = {
    code: 'ISO-F-09', label: 'Reporte AI-2026-01', match: { 'numero-auditoria': AUDIT },
    values: {
        dependencia: 'SMAA S.A. de C.V. — Sistema de gestión de la calidad', 'numero-auditoria': AUDIT, 'fecha-termino': '2026-12-03',
        'copia-direccion': P.irving, 'original-coordinador': P.eduardo, 'auditor-lider': P.eduardo,
        objetivo: OBJETIVO, alcance: ALCANCE, criterio: CRITERIO,
        'equipo-auditor': [
            { auditor: P.eduardo, area: 'Coordinación ISO', puesto: 'Coordinador ISO', lider: 'Sí' },
            { auditor: P.ernesto, area: 'Producción', puesto: 'Ingeniero Electromecánico', lider: 'No' },
        ],
        resumen: `${CONVENTION}\n\nSe auditaron 13 procesos en 3 días con 13 listas de verificación (ISO-F-10): 10 listas de SMAA y 3 elaboradas con su misma estructura para cubrir el capítulo 8 (Ventas, Compras y Producción). Resultado: ${totals.ncm} no conformidades mayores, ${totals.menor} menores, ${totals.obs} observaciones y ${totals.om} oportunidades de mejora. Cada hallazgo se cuenta una sola vez; cuando una lista vuelve a encontrarlo, remite a la RAC que lo registra. Se levantaron 14 RAC (RAC-2026-01 a RAC-2026-14). Ningún auditor auditó su propio trabajo.\n\nNo conformidades mayores: RAC-2026-01 (4.3 y 8.3: alcance del SGC no determinado y diseño sin controles) y RAC-2026-02 (7.1.5: instrumentos de medición sin control ni calibración).\nNo conformidades menores: contexto y riesgos (RAC-03), objetivos e indicadores (RAC-04), información documentada (RAC-05), control de cambios (RAC-06), no conformidades y acción correctiva (RAC-07), auditorías internas (RAC-08), competencia (RAC-09), proveedores (RAC-10), soldadura como proceso especial (RAC-11), liberación del producto (RAC-12), quejas (RAC-13) y satisfacción del cliente (RAC-14).`,
        'puntos-fuertes': '1. Trazabilidad en el ERP: 43 OT con etapas, responsables, fotos, firmas y liberación; 410 cambios de OT registrados en la bitácora.\n2. Módulo Documentos con códigos, versiones, historial inmutable y PDF con huella para cada captura.\n3. Compromiso de Dirección: política firmada y planeación estratégica 2026–2029 con FODA y partes interesadas.\n4. 316 órdenes de compra y 101 proveedores registrados en el sistema.\n5. Procedimientos de soldadura (WPS) registrados y ligados a las OT.\n6. El personal entrevistado conoce la política de calidad y su contribución.',
        'oportunidades-mejora': '1. Definir en el procedimiento de información documentada la frecuencia de respaldo y una prueba semestral de restauración.\n2. Considerar los cambios del ERP como cambios del SGC desde su planeación.\n3. Registrar la gestión del conocimiento técnico (parámetros de maquinado y soldadura).\n4. Publicar la política en el sitio web y en las cotizaciones.\n5. Decidir formalmente la edición de la norma para la certificación (ISO 9001:2015 con enmienda 2024 o ISO 9001:2026).\n6. Registrar en la recepción los certificados de material (MTR) de acero y aluminio.\n7. Registrar el resultado y el instrumento en la liberación de Calidad.',
        conclusiones: 'El SGC está documentado en el ERP y los procesos operativos dejan registros con buena trazabilidad, pero todavía no es conforme ni eficaz para la certificación: los documentos no están aprobados, no se miden objetivos, no se ha hecho la revisión por la Dirección, y hay dos no conformidades mayores. Recomendación del equipo auditor: no programar la etapa 1 antes de abril de 2027; antes de ella, aprobar los documentos, cerrar las correcciones de las mayores, tener al menos tres meses de indicadores y realizar la revisión por la Dirección. La etapa 2 requiere evidencia de implementación de RAC-2026-01 y RAC-2026-02 y de la auditoría AI-2027-01.',
        'fecha-firma-auditor': '2026-12-04', 'coordinador-iso': P.eduardo, 'fecha-firma-coordinador': '2026-12-04',
    },
};

/** Conteo por tema de ISO-F-11 (mismo orden que sus filas fijas). Cada RAC cuenta en su requisito principal. */
const byClause: [mayor: number, menor: number, observacion: number, mejora: number][] = [
    [1, 0, 1, 0], // 4   RAC-01; cambio climático
    [0, 0, 2, 0], // 5   procesos y roles; RxD pendiente
    [0, 0, 0, 0], // 5.1
    [0, 0, 0, 1], // 5.2 política en el sitio web
    [0, 2, 0, 0], // 6   RAC-04, RAC-06
    [0, 1, 0, 0], // 6.1 RAC-03
    [1, 2, 5, 3], // 7   RAC-02; RAC-05, RAC-09
    [0, 0, 1, 0], // 7.3
    [0, 3, 6, 2], // 8   RAC-10, RAC-11, RAC-12
    [0, 2, 1, 0], // 9   RAC-08, RAC-14
    [0, 2, 0, 1], // 10  RAC-07, RAC-13
];

const byRequirement: Capture = {
    code: 'ISO-F-11', label: 'Resultados por requisito AI-2026-01', match: { numero_auditoria: AUDIT },
    values: {
        numero_auditoria: AUDIT, fecha: '2026-12-04', auditor_lider: P.eduardo, coordinador_iso: P.eduardo,
        hallazgos: byClause.map(([mayor, menor, observacion, mejora]) => ({ mayor, menor, observacion, mejora })),
    },
};

const byProcess: Capture = {
    code: 'ISO-F-12', label: 'Resultados por proceso AI-2026-01', match: { numero_auditoria: AUDIT },
    values: {
        numero_auditoria: AUDIT, fecha: '2026-12-04', auditor_lider: P.eduardo, coordinador_iso: P.eduardo,
        hallazgos: checklists.map(({ list: c, doc }) => ({ documento: doc, proceso: c.proceso, mayor: c.resumen.ncm, menor: c.resumen.ncmenor, observacion: c.resumen.obs, mejora: c.resumen.om })),
    },
};

/* ----------------------------------------------------- acciones y control */

const racCaptures: Capture[] = racs.map(rac => ({ code: 'ISO-F-08', label: rac.numero, match: { 'numero-rac': rac.numero }, values: racValues(rac) }));

const isoDate = (text: string) => { const m = /(\d{2})\/(\d{2})\/(\d{4})/.exec(text.slice(text.lastIndexOf('Verificación'))); return m ? `${m[3]}-${m[2]}-${m[1]}` : ''; };
const lastDate = (dates: string[]) => dates.filter(Boolean).sort().at(-1) ?? '';

const log: Capture = {
    code: 'ISO-F-18', label: 'Bitácora de RAC al 08/12/2026', match: { 'fecha-corte': '2026-12-08' },
    values: {
        coordinador: P.eduardo, 'fecha-corte': '2026-12-08', 'origen-general': `Auditoría interna ${AUDIT}`,
        registro: racs.map(rac => ({
            rac: rac.numero, 'fecha-apertura': '2026-12-04', origen: 'Auditoría interna', proceso: rac.proceso,
            clasificacion: rac.mayor ? 'No conformidad mayor' : 'No conformidad menor', requisito: rac.requisito,
            descripcion: rac.descripcion.split('. ')[0].replace(/\.$/, '') + '.', responsable: rac.asignado,
            'fecha-analisis': rac.mayor ? '2026-12-11' : '2026-12-18',
            'fecha-compromiso': lastDate([...rac.correcciones, ...rac.acciones].map(a => a[2])),
            avance: 'Abierta: acciones en proceso', 'fecha-eficacia': isoDate(rac.eficacia), 'fecha-cierre': '',
            comentarios: `Análisis y plan recibidos el ${rac.analisis.split('-').reverse().join('/')}, dentro del plazo. ${rac.implementacion}`,
        })),
        total: racs.length, abiertas: racs.length, implementadas: 0, cerradas: 0, vencidas: 0,
        analisis: `14 RAC abiertas (2 mayores y 12 menores), todas con análisis de causa y plan aceptados dentro del plazo. Correcciones ya implementadas el 08/12/2026: borradores de MAN-SGC-01, ING-P-01, ING-F-01, ISO-P-02, ISO-P-03, ISO-P-04, ISO-F-17 a ISO-F-21, CAL-F-01, RHU-F-03 y COM-F-03. Prioridad: evidencia de las mayores antes de la etapa 2. Próximo corte: 08/01/2027.\n${SIM}`,
        reviso: P.irving,
    },
};

const program: Capture = {
    code: 'ISO-F-17', label: 'Programa de auditorías 2026–2027', match: { periodo: 'Diciembre de 2026 a diciembre de 2027' },
    values: {
        periodo: 'Diciembre de 2026 a diciembre de 2027',
        objetivo: 'Verificar que el SGC cumple ISO 9001 y los requisitos de SMAA, preparar la certificación en 2027 y verificar la eficacia de las acciones correctivas.',
        'criterios-programacion': 'Todos los procesos se auditan al menos una vez al año. Se agrega una auditoría de seguimiento a los procesos con no conformidades mayores (Dirección e Ingeniería; Producción y Calidad). Los procesos de Coordinación ISO los audita alguien distinto del Coordinador ISO.',
        metodos: 'Entrevistas, revisión de registros en el ERP por muestreo y observación en piso, con las listas ISO-F-10 y el banco DOC-ISO-01. Equipo: 2 auditores internos y un tercero en formación (RAC-2026-08).',
        programa: [
            { 'numero-auditoria': AUDIT, tipo: 'Interna completa', procesos: 'Los 13 procesos del SGC', requisitos: 'ISO 9001, capítulos 4 a 10', 'fecha-programada': '2026-12-01',
                'auditor-lider': P.eduardo, equipo: P.ernesto, estado: 'Realizada', referencia: 'ISO-F-13, PGR-ISO-01, ISO-F-10, ISO-F-09, ISO-F-11, ISO-F-12, RAC-2026-01 a 14',
                observaciones: 'Realizada del 01 al 03/12/2026 (simulacro). Se registra en este programa como corrección de RAC-2026-08.' },
            { 'numero-auditoria': 'SEG-2027-01', tipo: 'Seguimiento de acciones', procesos: 'Dirección e Ingeniería; Producción y Calidad', requisitos: '4.3, 8.3, 7.1.5 y 8.6 (RAC-2026-01, 02 y 12)',
                'fecha-programada': '2027-02-26', 'auditor-lider': P.eduardo, equipo: P.ernesto, estado: 'Programada', referencia: 'ISO-F-18', observaciones: '' },
            { 'numero-auditoria': 'EXT-2027-E1', tipo: 'Externa de certificación (etapa 1)', procesos: 'SGC completo', requisitos: 'Revisión documental y preparación', 'fecha-programada': '2027-04-15',
                'auditor-lider': 'Organismo de certificación por definir', equipo: '', estado: 'Programada', referencia: '', observaciones: 'Fecha tentativa; se confirma al contratar al organismo.' },
            { 'numero-auditoria': 'AI-2027-01', tipo: 'Interna completa', procesos: 'Los 13 procesos del SGC', requisitos: 'ISO 9001, capítulos 4 a 10, y eficacia de las RAC de AI-2026-01', 'fecha-programada': '2027-05-17',
                'auditor-lider': P.eduardo, equipo: `${P.ernesto} y tercer auditor (RAC-2026-08)`, estado: 'Programada', referencia: '', observaciones: 'Antes de la etapa 2.' },
            { 'numero-auditoria': 'EXT-2027-E2', tipo: 'Externa de certificación (etapa 2)', procesos: 'SGC completo', requisitos: 'ISO 9001', 'fecha-programada': '2027-06-15',
                'auditor-lider': 'Organismo de certificación por definir', equipo: '', estado: 'Programada', referencia: '', observaciones: 'Fecha tentativa.' },
            { 'numero-auditoria': 'AI-2027-02', tipo: 'Interna completa', procesos: 'Los 13 procesos del SGC', requisitos: 'ISO 9001, capítulos 4 a 10', 'fecha-programada': '2027-11-15',
                'auditor-lider': 'Por designar', equipo: '', estado: 'Programada', referencia: '', observaciones: 'Preparación para la primera vigilancia.' },
        ],
        cumplimiento: 'AI-2026-01 realizada en la fecha programada con los 13 procesos. El programa se formaliza el 08/12/2026 como corrección de RAC-2026-08.',
        eficacia: 'Se evaluará en la revisión por la Dirección con el cumplimiento del programa, el cierre eficaz de las RAC y los resultados de la auditoría externa.',
        elaboro: P.eduardo, 'fecha-elaboracion': '2026-12-08', aprobo: P.irving,
    },
};

/* ------------------------------------------- contexto y riesgos (borrador) */

const FODA: [string, string][] = [
    ['Interna', 'Fortaleza: tres líneas de negocio integradas (maquinados, soldadura y automatización con software).'],
    ['Interna', 'Fortaleza: desarrollo tecnológico propio (prototipos y monitoreo CNC).'],
    ['Interna', 'Fortaleza: equipos de manufactura modernos.'],
    ['Interna', 'Fortaleza: ERP/CRM propio que reduce la dependencia de terceros.'],
    ['Externa', 'Oportunidad: nearshoring industrial en Chihuahua y demanda de proveedores locales.'],
    ['Externa', 'Oportunidad: sectores aeroespacial y médico, que valoran proveedores certificados.'],
    ['Externa', 'Oportunidad: venta de soluciones de automatización propias a talleres de la región.'],
    ['Externa', 'Oportunidad: clientes institucionales que valoran formalidad y trazabilidad.'],
    ['Interna', 'Debilidad: dependencia de pocos clientes de mayor volumen.'],
    ['Interna', 'Debilidad: falta de personal calificado en soldadura especializada y CNC avanzado.'],
    ['Interna', 'Debilidad: procesos no estandarizados, sobre todo en soldadura.'],
    ['Interna', 'Debilidad: capacidad de maquinaria limitada frente al crecimiento de las tres líneas.'],
    ['Externa', 'Amenaza: competencia de talleres certificados en la región.'],
    ['Externa', 'Amenaza: disponibilidad limitada de mano de obra técnica calificada.'],
    ['Externa', 'Amenaza: tipo de cambio en herramienta, insumos y componentes importados.'],
    ['Externa', 'Amenaza: cambios regulatorios y ambientales en soldadura, residuos, seguridad e higiene.'],
];

const PARTES: [string, string][] = [
    ['Clientes industriales', 'Calidad consistente, cumplimiento de tiempos de entrega, trazabilidad y certificación ISO 9001.'],
    ['Clientes institucionales', 'Formalidad, documentación, transparencia y cumplimiento contractual.'],
    ['Proveedores de herramientas e insumos', 'Pagos puntuales, planeación de pedidos y relación de largo plazo.'],
    ['Producción', 'Materiales, herramientas, equipos e información necesarios para realizar el trabajo.'],
    ['Personal y operadores', 'Condiciones de trabajo seguras, capacitación, estabilidad y crecimiento.'],
    ['Autoridades laborales y ambientales', 'Cumplimiento en seguridad e higiene y manejo de residuos de soldadura y maquinado.'],
    ['Organismo certificador', 'Evidencia documental, coherencia entre estrategia y SGC y mejora continua medible.'],
];

/** Riesgos de las fichas ISO-F-15. Los que la auditoría confirmó llevan evaluación preliminar y su RAC. */
const RIESGOS: [proceso: string, descripcion: string, eval?: [number, number, string, string]][] = [
    ['Ventas', 'Información incorrecta del cliente en la propuesta'], ['Ventas', 'Retraso en cotización'], ['Ventas', 'Error en precios o condiciones'],
    ['Ventas', 'Falta de seguimiento a oportunidades'], ['Ventas', 'Incumplimiento de compromisos de tiempo, cantidad o condiciones'], ['Ventas', 'Riesgo de cobranza en ventas a crédito'],
    ['Facturación y cobranza', 'Datos fiscales incorrectos'], ['Facturación y cobranza', 'Facturación tardía'], ['Facturación y cobranza', 'Documentación incompleta para facturar'],
    ['Facturación y cobranza', 'Cartera vencida'], ['Facturación y cobranza', 'Aplicación incorrecta de pagos'],
    ['Producción', 'Falta de materiales'], ['Producción', 'Falla de maquinaria', [4, 3, 'Programa de mantenimiento PRD-F-06 (observación de AI-2026-01).', P.ernesto]],
    ['Producción', 'Producto fuera de especificación'], ['Producción', 'Retraso en producción'], ['Producción', 'Accidente o incidente de trabajo'],
    ['Producción', 'Información técnica desactualizada (planos, modelos, parámetros)'], ['Producción', 'Incendio o quemaduras en soldadura'],
    ['Control de calidad', 'Instrumentos sin calibración', [5, 5, 'RAC-2026-02: inventario, calibración acreditada y verificación con bloques patrón.', P.paulina]],
    ['Control de calidad', 'Criterios de aceptación incorrectos', [4, 3, 'RAC-2026-12: plan de inspección por familia de producto.', P.paulina]],
    ['Control de calidad', 'Producto no conforme liberado', [5, 3, 'RAC-2026-12: resultados obligatorios en la liberación y separación de funciones.', P.paulina]],
    ['Control de calidad', 'Registros de inspección incompletos', [3, 5, 'RAC-2026-12: campos obligatorios en la liberación del ERP.', P.eduardo]],
    ['Control de calidad', 'Reincidencia de no conformidades', [4, 3, 'RAC-2026-07: registro obligatorio en PRD-F-05 y análisis de causa.', P.paulina]],
    ['Logística y entregas', 'Retraso en la entrega'], ['Logística y entregas', 'Producto dañado durante el traslado'], ['Logística y entregas', 'Faltantes o producto incorrecto'],
    ['Logística y entregas', 'Documentación de entrega incompleta'], ['Logística y entregas', 'Pérdida de evidencia de entrega'],
];

const level = (s: number, p: number) => s * p >= 15 ? 'Alta' : s * p >= 8 ? 'Media' : 'Baja';

const context: Capture = {
    code: 'ISO-F-19', label: 'Matriz de contexto y riesgos (borrador)', match: { periodo: '2026–2027' },
    values: {
        periodo: '2026–2027', coordino: P.eduardo, fecha: '2026-12-08', elaboro: P.eduardo, 'fecha-elaboracion': '2026-12-08', aprobo: P.irving,
        participantes: 'Borrador de Coordinación ISO (corrección de RAC-2026-03) para el taller con responsables de proceso de enero de 2027.',
        cuestiones: [
            ...FODA.map(([tipo, cuestion]) => ({ tipo, categoria: tipo === 'Interna' ? 'Operativa' : 'Mercado y clientes', cuestion, efecto: '', proceso: '', seguimiento: 'Revisión por la Dirección' })),
            { tipo: 'Externa', categoria: 'Ambiental y cambio climático', cuestion: 'Pertinencia del cambio climático: calor extremo en la región, disponibilidad de agua y energía, y requisitos ambientales de clientes.',
                efecto: 'Por evaluar en el taller de enero de 2027.', proceso: 'Dirección', seguimiento: 'Revisión por la Dirección' },
        ],
        'partes-interesadas': PARTES.map(([parte, necesidades]) => ({ parte, necesidades, 'requisito-sgc': '', atencion: 'Por determinar en el taller de enero de 2027.', seguimiento: '' })),
        riesgos: RIESGOS.map(([proceso, descripcion, e]) => e
            ? { proceso, tipo: 'Riesgo', descripcion, 'causa-efecto': 'Riesgo confirmado en la auditoría AI-2026-01.', severidad: e[0], probabilidad: e[1], nivel: e[0] * e[1],
                prioridad: level(e[0], e[1]), accion: e[2], responsable: e[3], fecha: '', estado: 'En tratamiento', eficacia: '' }
            : { proceso, tipo: 'Riesgo', descripcion, 'causa-efecto': '', prioridad: 'Por evaluar', accion: '', responsable: '', fecha: '', estado: 'Por evaluar', eficacia: '' }),
    },
};

/* --------------------------------------------- revisión de documentos */

type Proposal = [seccion: string, comentarios: string];
const review = (code: string, nombre: string, revision: string, proponente: string, items: Proposal[]): Capture => ({
    code: 'ISO-F-07', label: `Propuestas ${code}`, match: { 'numero-documento': code },
    values: {
        'numero-documento': code, 'nombre-documento': nombre, 'revision-documento': revision, 'fecha-revision-documento': '2026-11-17',
        propuestas: items.map(([seccion, comentarios], i) => ({ numero: i + 1, seccion, proponente, comentarios })),
    },
});
const V10 = 'Versión 1.0, revisión 1';
const V11 = 'Versión 1.1, revisión 2';
const TEAM = `Equipo auditor ${AUDIT}`;

const documentReview: Capture[] = [
    review('POL-ISO-01', 'Política de calidad', V10, TEAM, [
        ['Identificación y control de la adaptación', 'Sustituir «SMAA S.A. de C.V.» por la razón social completa de la constancia fiscal y registrar el número de revisión, que en el original está en blanco (RAC-2026-01).'],
        ['Comunicación', 'Indicar dónde se publica: planta, sitio web y cotizaciones (oportunidad de mejora de AI-2026-01).'],
    ]),
    review('PGR-ISO-02', 'Planeación estratégica 2026 a 2029', V10, TEAM, [
        ['6 Objetivos de calidad', 'Asignar responsables que existan en DOC-RHU-01 en lugar de «Dirección de operaciones», «Responsable de calidad / taller», «Responsable de soldadura», «Dirección / Recursos Humanos» y «Dirección comercial», y remitir la fórmula y la frecuencia de cada indicador a ISO-F-20 (RAC-2026-04).'],
        ['Control del documento', 'Resolver el domicilio: la portada del original indica Delicias y el alcance indica Chihuahua (RAC-2026-01).'],
        ['4 Análisis del contexto y 4.2 Partes interesadas', 'Remitir el seguimiento a ISO-F-19 e incluir la pertinencia del cambio climático (RAC-2026-03).'],
        ['Control del documento', 'Registrar la decisión de Dirección sobre la edición de la norma para la certificación; el original menciona ISO 9001:2025.'],
    ]),
    review('MP-ISO-04', 'Mapa de interacciones de los procesos del SGC', V10, TEAM, [
        ['I Procesos del cliente y procesos clave', 'Agregar Ingeniería (diseño y desarrollo) entre Ventas y Producción, con referencia a ING-P-01 y MAN-SGC-01 (RAC-2026-01).'],
    ]),
    review('ISO-F-16', 'Matriz de responsabilidades del sistema de gestión de la calidad', V10, TEAM, [
        ['Asignación por actividad y puesto', 'Agregar la columna de Coordinación ISO y reasignar «Gestión de riesgos y oportunidades» y «Acciones correctivas y mejora continua», hoy a cargo de Administración, conforme a ISO-P-04 (RAC-2026-07).'],
    ]),
    review('DOC-RHU-01', 'Organigrama de SMAA', V10, TEAM, [
        ['Estructura organizacional', 'Agregar Coordinación ISO y los puestos operativos: operador CNC, soldador, inspector, almacén y practicante (RAC-2026-09).'],
    ]),
    review('DOC-RHU-02', 'Descripciones de puestos', V10, TEAM, [
        ['Puestos', 'Agregar las descripciones de Coordinador ISO, operador CNC, soldador, inspector de calidad, almacenista y practicante, con su competencia requerida (RAC-2026-09).'],
    ]),
    review('VTA-01', 'Planificación y requisitos del cliente', V10, TEAM, [
        ['Uso y estado documental; Control de aprobación', 'Quitar las notas de elaboración («propuestas R00 pendientes de revisión», «Pendiente de registrar», «deben cotejarse con la edición aplicable») y registrar la aprobación en el ERP (RAC-2026-05).'],
        ['Alcance', 'Sustituir la propuesta de excluir diseño por la referencia a ING-P-01 para los pedidos con diseño de SMAA (RAC-2026-01).'],
        ['Seguimiento', 'Agregar el método de satisfacción del cliente: encuesta semestral e indicador de entregas a tiempo (RAC-2026-14).'],
    ]),
    review('COM-01', 'Control de proveedores externos', V10, TEAM, [
        ['Responsabilidades', 'Sustituir «Se propone que el supervisor de compras…» por la decisión aprobada: Compras decide el estado del proveedor con la revisión técnica de Calidad (RAC-2026-05 y RAC-2026-10).'],
        ['Evaluación de proveedores', 'Incluir los criterios y su peso (calidad 40 %, entrega 30 %, servicio 15 %, precio 15 %) y la clasificación de suministros críticos (RAC-2026-10).'],
    ]),
    review('PRD-01', 'Control de producción, liberación y salidas no conformes', V10, TEAM, [
        ['Alcance', 'Quitar la propuesta de excluir diseño y remitir a ING-P-01 (RAC-2026-01).'],
        ['Recursos de seguimiento y medición', 'Agregar el control de instrumentos: CAL-F-01, calibración acreditada, verificación interna y qué hacer con un instrumento fuera de tolerancia (RAC-2026-02).'],
        ['Liberación', 'Agregar el plan de inspección por familia de producto, la evidencia obligatoria y la regla de que nadie libera su propia OT (RAC-2026-12).'],
        ['Validación de procesos', 'Definir la soldadura como proceso especial con norma de referencia, PQR y WPQ (RAC-2026-11).'],
        ['Conservación de registros', 'Definir custodio, ubicación, respaldo y plazo de conservación, hoy «deben confirmarse en la puesta en uso» (RAC-2026-05).'],
    ]),
    review('ISO-F-02', 'Listado maestro de registros', V11, TEAM, [
        ['Registros por área', 'Capturar los registros del ERP con responsable y retención: OT y etapas, liberaciones de Calidad, notas de entrega, órdenes de compra, requisiciones, RAC y capturas de formatos (RAC-2026-05).'],
    ]),
    review('ISO-F-03', 'Registro de documento nuevo RDN', V11, TEAM, [
        ['Verificación del controlador de documentos', 'Referir «Actividades del procedimiento vigente de control documental» a ISO-P-02 y marcar como automáticas la conversión a PDF y el alta en el listado, que hace el ERP (RAC-2026-05).'],
    ]),
    review('ISO-F-04', 'Requisición de cambio de documento RCD', V11, TEAM, [
        ['Cancelación', 'Referir «Actividades del procedimiento vigente de cancelación» a ISO-P-02 (RAC-2026-05).'],
    ]),
    review('MP-ISO-01', 'Mapa de proceso de control de cambios', V11, TEAM, [
        ['Responsables e interfaces', 'Designar por puesto al responsable del control de cambios y definir qué cambios requieren ISO-F-06, incluidas las actualizaciones del ERP (RAC-2026-06).'],
    ]),
    review('MP-ISO-03', 'Mapa de proceso de quejas de cliente', V11, TEAM, [
        ['Responsables e interfaces', 'Sustituir el «administrador de quejas» y la «base de datos» por Ventas y el módulo de garantías del ERP, con tiempos de respuesta (RAC-2026-13).'],
    ]),
    review('ISO-F-14', 'Encuesta de satisfacción del cliente', V11, TEAM, [
        ['Preguntas', 'Adaptar las preguntas a maquinado, soldadura y automatización: calidad, entrega, comunicación, soporte técnico y precio (RAC-2026-14).'],
        ['Aviso de privacidad', 'Incorporar el aviso de privacidad autorizado, hoy pendiente.'],
    ]),
];

export const auditCaptures: Capture[] = [
    memo, plan, opening, ...checklistCaptures, closing, report, byRequirement, byProcess, ...racCaptures, log, program, context, ...documentReview,
];
