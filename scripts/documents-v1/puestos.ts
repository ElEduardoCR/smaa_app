/** Descripciones de puestos DOC-RHU-02 alineadas con el organigrama DOC-RHU-01
 *  del 10-dic-2026: una descripción por cada puesto del organigrama, con su
 *  propósito, responsabilidades, autoridad, dependencia, interfaces y requisitos
 *  de competencia. Ventas y Compras quedan dentro de Administración.
 *  Ambos documentos siguen en la versión 1.0 «para firma»: aún no se firman.
 *
 *   Revisión sin tocar la base (PDF y plantilla de los dos documentos):
 *     npx tsx scripts/documents-v1/puestos.ts --check --documents <documents.json> --out <carpeta>
 *
 *   Carga real (misma RPC que la app; la revisión anterior queda en document_versions):
 *     NEXT_PUBLIC_SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… \
 *     npx tsx scripts/documents-v1/puestos.ts --apply --confirm-host <host de Supabase> */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { digitalTemplateContent } from '../../src/lib/documents/catalog';
import { generateDigitalPdf } from '../../src/lib/documents/pdf';
import { initialDigitalValues, type DigitalSection, type DigitalTemplate } from '../../src/lib/documents/schema';
import { readDigitalTemplate } from '../../src/lib/documents/validation';
import { ACTOR_USERNAME, VERSION } from './common';
import { childTitles, ORG_CODE, organigrama, parentTitle, POSITIONS } from './estructura';

const CODE = 'DOC-RHU-02';

const SUMMARIES: Record<string, string> = {
    [ORG_CODE]: 'Ventas (Irving Cortez, con apoyo del auxiliar administrativo) y Compras (a cargo del auxiliar administrativo) se agregan dentro de Administración.',
    [CODE]: 'Descripciones alineadas con el organigrama DOC-RHU-01: una por cada uno de sus 16 puestos. Se agregan Auxiliar administrativo, Ingeniería CNC, Ingeniería de soldadura, Ingeniería de automatización, Producción, automatización y entregas, Operador CNC, Operador de soldadura, Operador multifuncional y Auxiliar operativo; Ventas y Compras dependen de Administración; Calidad e ISO incluye la coordinación del SGC; cada puesto indica su autoridad; los requisitos se limitan a la competencia (educación, formación y experiencia).',
};

type Requirements = {
    escolaridad: string; experiencia: string; conocimientos: string; habilidades: string;
    formacion: string; idiomas: string; otros?: string;
};
type Job = { purpose: string; duties: string[]; authority: string; interfaces: string; requirements: Requirements };

const SGC = 'Cumplir los procedimientos, políticas y disposiciones aplicables del Sistema de Gestión de Calidad.';
const INDUCTION = 'Inducción al SGC (política, objetivos y procedimientos de su proceso) y al uso del ERP en su puesto.';

const JOBS: Record<string, Job> = {
    direccion: {
        purpose: 'Dirigir la organización y establecer su rumbo estratégico, asegurando la disponibilidad de recursos, el cumplimiento de los requisitos del cliente y la eficacia del Sistema de Gestión de Calidad, promoviendo el enfoque al cliente, el pensamiento basado en riesgos y la mejora continua.',
        duties: [
            'Definir la dirección estratégica y los objetivos generales de la organización (PGR-ISO-02).',
            'Asegurar que la Política de Calidad y los Objetivos de Calidad se establezcan, se comuniquen y sean compatibles con el contexto y la dirección estratégica de la empresa.',
            'Demostrar liderazgo y compromiso con el Sistema de Gestión de Calidad y rendir cuentas de su eficacia.',
            'Asegurar que se determinen y cumplan los requisitos del cliente y los legales y reglamentarios aplicables.',
            'Asignar responsabilidades y autoridades a los puestos y procesos, y mantener actualizados el organigrama DOC-RHU-01 y este documento.',
            'Asegurar la disponibilidad de personal, infraestructura, equipos y ambiente necesarios para la operación.',
            'Aprobar el presupuesto anual (GAD-F-01) y autorizar las inversiones y gastos relevantes.',
            'Dar seguimiento al desempeño de los procesos y a los indicadores establecidos (ISO-F-20 y módulo Analítica del SGC).',
            'Presidir la revisión por la Dirección (ISO-P-01) y decidir las acciones que resulten de ella.',
            'Evaluar los resultados de auditorías, satisfacción del cliente, desempeño de proveedores, no conformidades y acciones correctivas.',
            'Tomar decisiones sobre los riesgos y oportunidades que puedan afectar a la organización (ISO-F-19).',
            'Asegurar que se mantenga la integridad del SGC cuando se planifiquen e implementen cambios (ISO-F-06).',
            'Autorizar los cambios significativos en procesos, infraestructura o estructura organizacional.',
            'Aprobar los documentos del SGC con su firma.',
            'Revisar el desempeño financiero y operativo de la organización.',
            'Asegurar que el personal sea competente para las funciones que desempeña.',
            'Promover una cultura de calidad, responsabilidad y cumplimiento.',
            'Atender los asuntos críticos con clientes, proveedores y otras partes interesadas.',
            'Proporcionar los recursos necesarios para las acciones correctivas y los proyectos de mejora.',
            'Representar a la organización ante clientes, organismos de certificación, proveedores, autoridades y demás partes interesadas.',
        ],
        authority: 'Aprueba la política, los objetivos, el presupuesto y los documentos del SGC; asigna responsables y autoridades; autoriza inversiones, cambios significativos y, con registro, las excepciones a la liberación independiente del producto.',
        interfaces: 'Todos los procesos de la organización, clientes, proveedores, organismo de certificación, autoridades y demás partes interesadas.',
        requirements: {
            escolaridad: 'Licenciatura o Ingeniería; experiencia empresarial equivalente puede ser aceptada.',
            experiencia: 'Mínimo 3 años en administración, dirección, manufactura o gestión empresarial.',
            conocimientos: 'Planeación estratégica, administración, finanzas, procesos de manufactura, gestión de la calidad ISO 9001, análisis de riesgos, indicadores y toma de decisiones.',
            habilidades: 'Liderazgo, toma de decisiones, visión estratégica, negociación, comunicación, análisis financiero, solución de problemas, manejo de personal y orientación al cliente.',
            formacion: 'Interpretación de ISO 9001 y liderazgo del SGC.',
            idiomas: 'Inglés deseable.',
            otros: 'Disponibilidad para representar a la empresa y atender situaciones críticas.',
        },
    },
    administracion: {
        purpose: 'Administrar y controlar las actividades financieras, contables, documentales y de apoyo administrativo de la empresa, y coordinar Ventas y Compras, asegurando el adecuado manejo de facturación, cobranza, pagos, expedientes, información y recursos administrativos requeridos para la operación.',
        duties: [
            'Coordinar las actividades de Ventas, Compras y del auxiliar administrativo, y asignarle sus prioridades.',
            'Elaborar y controlar la facturación de los productos y servicios suministrados.',
            'Dar seguimiento a las cuentas por cobrar y a los vencimientos de los clientes (DOC-GAD-02).',
            'Registrar y controlar las cuentas por pagar a proveedores y programar los pagos autorizados.',
            'Mantener organizados los comprobantes, facturas y documentos administrativos.',
            'Preparar y entregar la información que requiera la contabilidad externa.',
            'Mantener actualizados los expedientes administrativos de clientes y proveedores.',
            'Administrar los expedientes del personal y la documentación laboral.',
            'Controlar incidencias, asistencia, vacaciones y la documentación necesaria para la nómina.',
            'Coordinar con Dirección General la detección de necesidades de capacitación (RHU-F-01), el programa de capacitación y su registro (ISO-F-21, RHU-F-03).',
            'Controlar los gastos administrativos e informar a Dirección General.',
            'Elaborar el presupuesto anual y dar seguimiento al presupuesto ejercido y al flujo de efectivo (GAD-F-01).',
            'Proteger la confidencialidad de la información financiera, fiscal, laboral y comercial.',
            'Mantener respaldos y controles adecuados de la información administrativa.',
            'Conservar los registros de su proceso durante los periodos establecidos (ISO-F-02).',
            'Proporcionar la documentación y evidencia que se requiera en auditorías internas o externas.',
            'Participar en la identificación y evaluación de los riesgos del proceso administrativo.',
            'Definir junto con Dirección General los indicadores del desempeño administrativo.',
            'Participar en acciones correctivas y proyectos de mejora relacionados con su proceso.',
            SGC,
        ],
        authority: 'Programa los pagos autorizados, solicita documentación a clientes, proveedores y personal, y asigna las tareas y prioridades de Ventas, Compras y del auxiliar administrativo.',
        interfaces: 'Dirección General, Producción, Ingeniería, Calidad e ISO, contabilidad externa, clientes, proveedores e instituciones financieras.',
        requirements: {
            escolaridad: 'Bachillerato, carrera técnica o licenciatura en Administración, Contabilidad o área afín.',
            experiencia: 'Al menos 1 año en actividades administrativas, facturación, cobranza o cuentas por pagar.',
            conocimientos: 'Facturación electrónica, cobranza, cuentas por pagar, nómina básica, Microsoft Office, manejo de archivos y registros; deseable conocimiento básico fiscal y contable.',
            habilidades: 'Organización, confidencialidad, atención al detalle, seguimiento, comunicación, manejo de prioridades y trabajo en equipo.',
            formacion: INDUCTION,
            idiomas: 'No indispensable.',
            otros: 'Alto sentido de responsabilidad y confidencialidad.',
        },
    },
    ventas: {
        purpose: 'Gestionar el proceso comercial, desde la recepción de solicitudes de cotización hasta la confirmación y seguimiento de los pedidos del cliente, asegurando que los requisitos técnicos, comerciales, de calidad y de entrega se identifiquen, revisen, documenten y comuniquen a las áreas involucradas.',
        duties: [
            'Atender las solicitudes de información, cotización y servicio de clientes actuales y potenciales.',
            'Recabar la información necesaria para cotizar: planos, especificaciones, cantidades, materiales, fechas de entrega y requisitos especiales.',
            'Elaborar y enviar las cotizaciones en el ERP con los precios y condiciones autorizados, incluida la fecha compromiso de entrega.',
            'Revisar los requisitos del cliente antes de aceptar un pedido y registrar la revisión (VTA-F-01).',
            'Identificar los pedidos en los que SMAA tendría que diseñar el producto y registrarlos como fuera del alcance del SGC.',
            'Revisar las órdenes de compra recibidas contra las cotizaciones emitidas y resolver con el cliente cualquier diferencia con la cotización, el plano o la especificación antes de liberar el trabajo.',
            'Confirmar con Producción la capacidad y la fecha de entrega antes de comprometer pedidos cuando sea necesario.',
            'Comunicar a Producción, Ingeniería, Compras, Calidad e ISO y Administración los requisitos de cada pedido (VTA-F-02).',
            'Gestionar las solicitudes de cambio del cliente y comunicarlas a las áreas involucradas (VTA-F-03).',
            'Mantener informado al cliente del avance y la fecha de entrega de sus pedidos.',
            'Mantener actualizada la información comercial y de contacto de los clientes.',
            'Dar seguimiento a clientes nuevos, oportunidades comerciales y cotizaciones pendientes.',
            'Recibir y registrar las quejas, devoluciones o inconformidades de los clientes como garantía en la orden de trabajo del ERP, y canalizarlas a Calidad e ISO.',
            'Dar seguimiento, junto con Calidad e ISO y las áreas correspondientes, a las acciones derivadas de quejas del cliente.',
            'Obtener y analizar la percepción del cliente mediante la encuesta de satisfacción (ISO-F-14).',
            'Indicar al auxiliar administrativo las cotizaciones, registros y seguimientos en que debe apoyar.',
            'Mantener los registros de Ventas legibles, identificables y disponibles en el ERP.',
            'Participar en el análisis de riesgos y oportunidades relacionados con clientes y mercado.',
            'Participar en los programas de mejora continua.',
            SGC,
        ],
        authority: 'Autoriza precios y condiciones de venta, acepta pedidos después de revisar sus requisitos y compromete fechas de entrega confirmadas con Producción.',
        interfaces: 'Clientes, Administración, auxiliar administrativo, Dirección General, Producción, Ingeniería, Compras y Calidad e ISO.',
        requirements: {
            escolaridad: 'Licenciatura; deseable formación comercial, administrativa o técnica.',
            experiencia: 'Al menos 1 año en ventas, atención a clientes o industria de manufactura; deseable experiencia en interpretación de planos y cotizaciones.',
            conocimientos: 'Cotizaciones, atención al cliente, órdenes de compra, conceptos básicos de manufactura, interpretación básica de planos, Microsoft Office y requisitos aplicables del SGC.',
            habilidades: 'Comunicación, negociación, organización, seguimiento, orientación al cliente, trabajo en equipo, análisis y solución de problemas.',
            formacion: `${INDUCTION} Revisión de requisitos del cliente (VTA-01).`,
            idiomas: 'Inglés deseable para la comunicación con clientes extranjeros.',
            otros: 'Disponibilidad para la atención y el seguimiento oportuno de clientes.',
        },
    },
    compras: {
        purpose: 'Gestionar la adquisición de materiales, herramientas, consumibles y servicios necesarios para la operación, asegurando que los productos y servicios suministrados externamente cumplan los requisitos especificados de calidad, costo y tiempo de entrega. El puesto lo desempeña el auxiliar administrativo.',
        duties: [
            'Recibir y revisar las requisiciones de compra de las diferentes áreas.',
            'Solicitar cotizaciones a proveedores y comparar precio, calidad, disponibilidad, condiciones de pago y tiempo de entrega.',
            'Seleccionar proveedores con los criterios establecidos (COM-01 y DOC-GAD-01).',
            'Elaborar y emitir en el ERP órdenes de compra que indiquen claramente materiales, cantidades, especificaciones, planos, certificados y demás requisitos aplicables (COM-F-01).',
            'Dar seguimiento a las órdenes de compra hasta su recepción.',
            'Comunicar oportunamente los retrasos o problemas de suministro a las áreas involucradas.',
            'Coordinar la verificación de los suministros en su recepción (COM-F-02) y, con Producción y Calidad e ISO, la atención de los que no cumplan los requisitos.',
            'Mantener actualizada la lista de proveedores aprobados (COM-F-03).',
            'Evaluar a los proveedores nuevos (GAD-F-03) y reevaluar periódicamente a los proveedores (GAD-F-04).',
            'Dar seguimiento a las acciones requeridas cuando el desempeño de un proveedor sea insatisfactorio.',
            'Buscar y desarrollar nuevas fuentes de suministro cuando sea necesario.',
            'Verificar que los cambios de proveedor, material o especificación estén autorizados antes de comprar.',
            'Conservar en el ERP la evidencia de cotizaciones, órdenes de compra, evaluaciones y comunicaciones relevantes.',
            'Coordinar con Administración la programación de pagos y la documentación de proveedores.',
            'Controlar, cuando aplique, certificados de material, fichas técnicas y la documentación solicitada al proveedor.',
            'Participar en el análisis de riesgos de disponibilidad de materiales y proveedores.',
            'Definir junto con Administración los indicadores del proceso de Compras.',
            'Participar en los programas de mejora continua.',
            SGC,
        ],
        authority: 'Emite órdenes de compra dentro del presupuesto y los montos autorizados por Administración; no compra suministros críticos a proveedores no aprobados; devuelve, junto con Calidad e ISO, los suministros que no cumplen.',
        interfaces: 'Proveedores, Administración, Producción, Ingeniería, Calidad e ISO, Ventas y Dirección General.',
        requirements: {
            escolaridad: 'Bachillerato, carrera técnica o licenciatura en Administración, Ingeniería o carrera afín.',
            experiencia: 'Al menos 1 año en compras, abastecimiento o actividades administrativas relacionadas.',
            conocimientos: 'Órdenes de compra, evaluación de proveedores, materiales y consumibles industriales, negociación, Microsoft Office y control de registros.',
            habilidades: 'Negociación, organización, análisis de costos, seguimiento, comunicación, sentido de urgencia y solución de problemas.',
            formacion: `${INDUCTION} Control de proveedores externos (COM-01).`,
            idiomas: 'Inglés deseable para proveedores extranjeros.',
            otros: 'Capacidad para dar seguimiento a varios requerimientos a la vez.',
        },
    },
    'auxiliar-administrativo': {
        purpose: 'Apoyar a Administración en las actividades administrativas diarias, realizar las compras de la empresa y apoyar a Ventas en cotizaciones, registro y seguimiento de pedidos y atención a clientes.',
        duties: [
            'Desempeñar el puesto de Compras descrito en este documento.',
            'Apoyar a Ventas en la elaboración y envío de cotizaciones, el registro de pedidos y el seguimiento a clientes, con los precios y condiciones que Ventas autorice.',
            'Capturar y mantener actualizada en el ERP la información de clientes, proveedores, cotizaciones, órdenes de compra y facturas.',
            'Apoyar en la facturación, la cobranza, las cuentas por pagar y la programación de los pagos autorizados.',
            'Archivar y conservar comprobantes, expedientes y registros administrativos conforme a ISO-F-02.',
            'Apoyar en el control de asistencia, incidencias y documentación del personal para la nómina.',
            'Recibir y canalizar al área correspondiente las llamadas, correos y mensajes de clientes y proveedores.',
            'Avisar a Ventas y a Calidad e ISO de cualquier queja o inconformidad de un cliente que reciba.',
            'Apoyar en la preparación de la información para auditorías y para la revisión por la Dirección.',
            'Proteger la confidencialidad de la información que maneja.',
            SGC,
        ],
        authority: 'Emite las órdenes de compra autorizadas y solicita cotizaciones a proveedores. No autoriza precios ni condiciones de venta: los autoriza Ventas.',
        interfaces: 'Administración, Ventas, Dirección General, Producción, Calidad e ISO, clientes, proveedores y contabilidad externa.',
        requirements: {
            escolaridad: 'Bachillerato o carrera técnica en Administración, Contabilidad o área afín.',
            experiencia: 'Al menos 6 meses en actividades administrativas, compras o atención a clientes.',
            conocimientos: 'Microsoft Office, facturación electrónica, órdenes de compra, archivo y control de registros; deseable conocimiento básico de materiales y consumibles industriales.',
            habilidades: 'Organización, atención al detalle, comunicación, seguimiento, confidencialidad y trabajo en equipo.',
            formacion: `${INDUCTION} Control de proveedores externos (COM-01) y revisión de requisitos del cliente (VTA-01).`,
            idiomas: 'No indispensable.',
        },
    },
    calidad: {
        purpose: 'Administrar y ejecutar el aseguramiento y control de calidad de los productos y procesos, verificando el cumplimiento de planos, especificaciones, requisitos del cliente y disposiciones del Sistema de Gestión de Calidad, y coordinar el SGC: información documentada, riesgos, auditorías internas, acciones correctivas e indicadores.',
        duties: [
            'Revisar los requisitos de calidad de las órdenes de trabajo, planos, especificaciones y órdenes de compra del cliente.',
            'Definir, aplicar y mantener los criterios, métodos y planes de inspección necesarios para asegurar la conformidad del producto (PRD-01, PRD-F-01).',
            'Realizar o coordinar las inspecciones de recibo, proceso y producto terminado.',
            'Verificar dimensiones, tolerancias y características con instrumentos y equipos de medición apropiados.',
            'Registrar en el ERP la liberación de cada cierre de orden de trabajo con sus resultados y evidencia (PRD-F-04).',
            'No liberar las piezas que haya fabricado quien libera, salvo autorización registrada de Dirección General.',
            'Identificar, separar y controlar el producto no conforme para evitar su uso o entrega no intencionados, y registrar su disposición (PRD-F-05).',
            'Coordinar con Producción e Ingeniería el análisis y la solución de los problemas de calidad.',
            'Atender y dar seguimiento a las quejas, devoluciones y no conformidades reportadas por clientes.',
            'Mantener el inventario y el programa de calibración y verificación de los instrumentos de medición (CAL-F-01), y evaluar el producto ya inspeccionado cuando un instrumento resulte fuera de calibración.',
            'Verificar, cuando aplique, certificados de material, tratamientos, procesos externos y la documentación que requiera el cliente.',
            'Apoyar la evaluación del desempeño de proveedores en cuanto a la calidad de lo suministrado.',
            'Coordinar el Sistema de Gestión de Calidad y mantener informada a Dirección General de su desempeño.',
            'Controlar la información documentada del SGC en el módulo Documentos del ERP (ISO-P-02, ISO-F-01, ISO-F-02).',
            'Registrar las no conformidades y dar seguimiento a las acciones correctivas hasta verificar su eficacia (ISO-P-04, ISO-F-08, ISO-F-18).',
            'Coordinar el programa de auditorías internas y participar en auditorías de clientes y de certificación (ISO-P-03, ISO-F-17).',
            'Mantener actualizadas la matriz de contexto, partes interesadas, riesgos y oportunidades (ISO-F-19) y la matriz de objetivos e indicadores (ISO-F-20), e informar los indicadores del módulo Analítica del SGC.',
            'Registrar los cambios que afectan al SGC (ISO-F-06) y preparar la información de entrada de la revisión por la Dirección (ISO-P-01).',
            'Analizar las tendencias de rechazo, retrabajo, desperdicio, devoluciones y demás indicadores de calidad.',
            'Participar en el análisis de causa raíz y en proyectos de mejora continua y reducción de variación.',
            'Mantener el área de inspección, los instrumentos y los registros en condiciones adecuadas de orden, limpieza y conservación.',
            SGC,
        ],
        authority: 'Libera o rechaza el producto; detiene la fabricación o la entrega de producto no conforme; abre acciones correctivas; solicita a cualquier área la información del SGC; retira los documentos obsoletos y los instrumentos no aptos.',
        interfaces: 'Dirección General, Producción, Ingeniería, Ventas, Compras, Administración, clientes, proveedores, laboratorios de calibración y organismo de certificación.',
        requirements: {
            escolaridad: 'Carrera técnica o Ingeniería Industrial, Mecánica, Manufactura, Calidad o afín; experiencia equivalente puede ser aceptada.',
            experiencia: 'Al menos 1 año en inspección, control de calidad o manufactura; deseable experiencia en maquinado CNC y en sistemas de gestión de la calidad.',
            conocimientos: 'Interpretación de planos y tolerancias geométricas, instrumentos de medición, metrología dimensional, criterios de aceptación, producto no conforme, calibración, análisis de causa raíz, ISO 9001 y Microsoft Office.',
            habilidades: 'Atención al detalle, objetividad, análisis, solución de problemas, comunicación, organización, disciplina documental y toma de decisiones basadas en evidencia.',
            formacion: 'Interpretación de ISO 9001, auditor interno (ISO 19011) y metrología dimensional.',
            idiomas: 'Inglés técnico deseable para planos, especificaciones y documentación de clientes.',
            otros: 'Disponibilidad para inspeccionar en piso y atender las prioridades de producción.',
        },
    },
    ingenieria: {
        purpose: 'Dirigir la ingeniería de manufactura: revisar y controlar la información técnica que proporciona el cliente y definir los procesos, métodos, programas, instrucciones y recursos para fabricar conforme a sus planos y especificaciones aprobados de manera segura, repetible y eficiente. SMAA no diseña el producto: el diseño y su aprobación son del cliente.',
        duties: [
            'Coordinar a Ingeniería CNC, Ingeniería de soldadura e Ingeniería de automatización y asignarles los trabajos.',
            'Revisar los planos, modelos, especificaciones y demás información técnica del cliente antes de definir el proceso de fabricación.',
            'Identificar características críticas, tolerancias, materiales, acabados, tratamientos y requisitos especiales.',
            'Evaluar la factibilidad técnica de los trabajos nuevos y apoyar a Ventas en las cotizaciones.',
            'Avisar a Ventas cuando un pedido requiera que SMAA diseñe el producto, para registrarlo como fuera del alcance del SGC.',
            'Definir la ruta y la secuencia de operaciones de cada trabajo y los recursos que necesita.',
            'Asegurar que la documentación técnica que usa Producción corresponda a la revisión vigente del plano.',
            'Controlar los cambios a programas, métodos, parámetros, dispositivos o documentación técnica; los que modifican el plano o la especificación del cliente requieren su aprobación (VTA-F-03, PRD-F-03).',
            'Validar los procesos nuevos o modificados antes de liberarlos a producción, y los procesos especiales como la soldadura.',
            'Definir con Calidad e ISO las características a inspeccionar, los métodos de medición y los criterios de aceptación.',
            'Dar soporte técnico a Producción en problemas de proceso, herramientas, programación, sujeción, tolerancias o interpretación de planos.',
            'Apoyar a Compras en las especificaciones técnicas de materiales, herramientas y servicios externos, y en la evaluación técnica de proveedores.',
            'Conservar y proteger los programas, modelos, planos y demás información técnica.',
            'Participar en análisis de causa raíz, acciones correctivas y la evaluación de riesgos y oportunidades de manufactura.',
            'Definir junto con Dirección General indicadores de ingeniería, como tiempos de preparación, tiempos de ciclo, incidencias y mejoras implementadas.',
            'Promover la estandarización de procesos y la capacitación técnica del personal de Producción.',
            SGC,
        ],
        authority: 'Aprueba las rutas, programas e instrucciones que se entregan a Producción y autoriza los cambios técnicos internos que no modifican el plano ni la especificación del cliente.',
        interfaces: 'Dirección General, Ventas, Producción, Calidad e ISO, Compras, clientes y proveedores técnicos.',
        requirements: {
            escolaridad: 'Ingeniería Mecánica, Industrial, Mecatrónica, Manufactura o afín; carrera técnica con experiencia comprobable puede ser aceptada.',
            experiencia: 'Al menos 2 años en manufactura, procesos de maquinado o ingeniería.',
            conocimientos: 'Interpretación avanzada de planos, GD&T, procesos de maquinado, soldadura y ensamble, materiales, metrología, CAD/CAM y control de documentación técnica.',
            habilidades: 'Análisis técnico, solución de problemas, pensamiento lógico, organización, comunicación, trabajo en equipo, administración de prioridades y mejora continua.',
            formacion: `${INDUCTION} Control de cambios (MP-ISO-01).`,
            idiomas: 'Inglés técnico deseable para planos, manuales, software y comunicación con clientes y proveedores.',
            otros: 'Disponibilidad para trabajar en piso durante pruebas, arranques y solución de problemas.',
        },
    },
    'ingenieria-cnc': {
        purpose: 'Preparar la manufactura de las piezas maquinadas a partir de los planos y especificaciones aprobados por el cliente: ruta de proceso, programas CNC, herramientas, sujeción y parámetros, para que Producción fabrique piezas conformes de forma repetible.',
        duties: [
            'Interpretar los planos, tolerancias, GD&T y especificaciones del cliente de las piezas maquinadas.',
            'Definir la ruta de operaciones, la máquina, las herramientas de corte, la sujeción y los parámetros de corte.',
            'Elaborar los programas CNC y simularlos o probarlos antes de entregarlos a Producción.',
            'Identificar cada programa con el número de pieza y la revisión del plano, y conservar en la máquina solo la versión vigente.',
            'Preparar la hoja viajera con las operaciones y las características a inspeccionar, junto con Calidad e ISO (PRD-F-01).',
            'Validar con Calidad e ISO la primera pieza antes de producir el lote.',
            'Apoyar a los operadores en el arranque, los ajustes de herramienta y la solución de problemas de maquinado.',
            'Controlar los cambios a programas y parámetros; los que afecten el plano del cliente requieren su aprobación.',
            'Definir con Compras las especificaciones de herramientas de corte, materiales y maquinados externos.',
            'Respaldar los programas CNC y la información técnica de las piezas.',
            'Proponer mejoras de tiempo de ciclo, preparación y vida de herramienta.',
            'Capacitar a los operadores CNC en programas y métodos nuevos.',
            'Participar en el análisis de causa raíz de los problemas de maquinado.',
            SGC,
        ],
        authority: 'Libera los programas CNC a Producción y detiene una operación cuando el programa o el método no garantizan la pieza conforme.',
        interfaces: 'Ingeniería, Producción, automatización y entregas, operadores CNC, Calidad e ISO, Compras y Ventas.',
        requirements: {
            escolaridad: 'Ingeniería Mecánica, Mecatrónica, Industrial o Manufactura, o carrera técnica en máquinas-herramienta con experiencia comprobable.',
            experiencia: 'Al menos 2 años en maquinado CNC, en programación y operación.',
            conocimientos: 'Planos y GD&T, CAD/CAM, código G, fresado y torneado CNC, herramientas de corte, materiales, sujeción y metrología dimensional.',
            habilidades: 'Análisis, pensamiento lógico, atención al detalle, solución de problemas y trabajo en equipo.',
            formacion: `${INDUCTION} Programación y CAM de las máquinas de SMAA.`,
            idiomas: 'Inglés técnico deseable.',
            otros: 'Disponibilidad para trabajar en piso.',
        },
    },
    'ingenieria-soldadura': {
        purpose: 'Definir y controlar los procedimientos de soldadura y la preparación de las estructuras y ensambles soldados conforme a los planos y especificaciones aprobados por el cliente, y asegurar que el proceso de soldadura esté validado y que los soldadores estén calificados.',
        duties: [
            'Interpretar los planos, la simbología de soldadura y las especificaciones del cliente.',
            'Definir la norma de referencia que pida el cliente o, en su defecto, la que adopte SMAA, y los criterios de aceptación de las soldaduras (PRD-01).',
            'Elaborar y mantener las especificaciones de procedimiento de soldadura (WPS) y gestionar su calificación (PQR).',
            'Asignar a cada orden de trabajo de soldadura la WPS aplicable y asegurarse de que esté disponible en el área.',
            'Verificar que cada soldador esté calificado (WPQ) para el proceso y la posición que va a soldar, y registrar sus calificaciones en RHU-F-03.',
            'Definir la secuencia de armado, los dispositivos de sujeción y el control de la distorsión.',
            'Definir con Calidad e ISO la inspección visual de las soldaduras y, cuando el cliente lo pida, otras pruebas.',
            'Especificar con Compras los materiales de aporte, gases y consumibles.',
            'Apoyar al operador de soldadura en arranques y solución de problemas.',
            'Controlar los cambios a las WPS, procesos y consumibles.',
            'Participar en el análisis de causa raíz de los defectos de soldadura.',
            SGC,
        ],
        authority: 'Aprueba las WPS y las instrucciones de soldadura, y detiene los trabajos de soldadura sin WPS aplicable o con un soldador no calificado.',
        interfaces: 'Ingeniería, Producción, automatización y entregas, operador de soldadura, Calidad e ISO, Compras, clientes y laboratorios o inspectores de soldadura.',
        requirements: {
            escolaridad: 'Ingeniería Mecánica, Industrial, Metalúrgica o afín.',
            experiencia: 'Al menos 2 años en fabricación de estructuras o ensambles soldados.',
            conocimientos: 'Procesos de soldadura por arco, simbología de soldadura, normas de soldadura estructural, WPS, PQR y WPQ, inspección visual, discontinuidades y materiales.',
            habilidades: 'Análisis técnico, atención al detalle, solución de problemas, comunicación y liderazgo en piso.',
            formacion: `${INDUCTION} Curso de inspección de soldadura o de interpretación de normas de soldadura.`,
            idiomas: 'Inglés técnico deseable para normas y especificaciones.',
        },
    },
    'ingenieria-automatizacion': {
        purpose: 'Preparar la fabricación, integración y puesta en marcha de las estaciones de automatización y los dispositivos que SMAA fabrica conforme a la especificación aprobada por el cliente (lógica, interfaces y pruebas de aceptación). No define el diseño del producto: si un pedido lo requiere, queda fuera del alcance del SGC.',
        duties: [
            'Revisar con Ventas la especificación del cliente antes de aceptar el pedido (VTA-F-01) y avisar cuando SMAA tendría que diseñar el producto.',
            'Interpretar los planos, diagramas eléctricos, neumáticos y de control, la lista de materiales y la especificación aprobada.',
            'Definir la secuencia de armado, cableado e integración de cada estación.',
            'Programar los controladores (PLC, HMI o robot) conforme a la lógica especificada y aprobada por el cliente.',
            'Definir con Calidad e ISO las pruebas de funcionamiento y de aceptación, y registrar sus resultados.',
            'Especificar con Compras los componentes eléctricos, neumáticos y de control.',
            'Dirigir la puesta en marcha y la prueba de aceptación con el cliente.',
            'Controlar los cambios; los que modifiquen la especificación del cliente requieren su aprobación (VTA-F-03).',
            'Conservar y respaldar los programas, diagramas y la documentación que se entrega al cliente.',
            'Capacitar al personal del cliente en la operación cuando el pedido lo incluya.',
            'Participar en el análisis de causa raíz de las fallas de las estaciones.',
            SGC,
        ],
        authority: 'Libera los programas y los procedimientos de prueba, y detiene la entrega de una estación que no pasó su prueba de aceptación.',
        interfaces: 'Ingeniería, Producción, automatización y entregas, Ventas, Calidad e ISO, Compras, clientes y proveedores de componentes.',
        requirements: {
            escolaridad: 'Ingeniería Mecatrónica, Electrónica, Eléctrica o afín.',
            experiencia: 'Al menos 2 años en automatización industrial o integración de máquinas.',
            conocimientos: 'Controladores lógicos programables, HMI, sensores y actuadores, neumática, diagramas eléctricos, seguridad de maquinaria y pruebas de funcionamiento.',
            habilidades: 'Pensamiento lógico, análisis, solución de problemas, comunicación con el cliente y trabajo en equipo.',
            formacion: `${INDUCTION} Programación de los controladores que se integran y seguridad en trabajos eléctricos.`,
            idiomas: 'Inglés técnico deseable para manuales y software.',
        },
    },
    produccion: {
        purpose: 'Planear, coordinar y controlar la producción para fabricar conforme a planos, especificaciones, órdenes de trabajo y requisitos del cliente, asegurando el uso adecuado de personal, maquinaria, herramientas y materiales, y el cumplimiento de calidad y tiempos de entrega.',
        duties: [
            'Coordinar a Producción, automatización y entregas y definir las prioridades de fabricación.',
            'Revisar las órdenes de trabajo, planos, especificaciones y requisitos antes de iniciar los trabajos.',
            'Planear la secuencia de fabricación y asignar máquinas, operadores, herramientas y recursos.',
            'Asegurar que el personal disponga de la información vigente para cada operación.',
            'Verificar que se usen los materiales, herramientas, programas y parámetros adecuados.',
            'Cumplir y hacer cumplir los planes de inspección y los controles definidos durante la fabricación.',
            'Asegurar la identificación y trazabilidad del producto en las etapas del proceso.',
            'Evitar el uso no intencionado del producto identificado como no conforme y reportar a Calidad e ISO cualquier desviación.',
            'Autorizar los retrabajos o correcciones solo cuando hayan sido aprobados conforme a PRD-01.',
            'Controlar en el ERP el avance de las órdenes de trabajo y comunicar los posibles retrasos a Ventas.',
            'Coordinar con Compras las necesidades de materiales, herramientas y servicios externos.',
            'Programar el mantenimiento preventivo de la maquinaria (PRD-F-06) y atender el correctivo.',
            'Mantener las áreas de producción limpias, ordenadas y seguras.',
            'Asegurar que el personal bajo su responsabilidad sea competente y esté capacitado.',
            'Analizar las causas de los problemas recurrentes y participar en las acciones correctivas.',
            'Participar en el análisis de riesgos y oportunidades del proceso.',
            'Definir y dar seguimiento a los indicadores de productividad, calidad, entrega y eficiencia.',
            'Participar en los programas de mejora continua.',
            SGC,
        ],
        authority: 'Asigna los trabajos y las prioridades de fabricación, autoriza el tiempo extra y detiene la producción ante un riesgo de calidad o de seguridad.',
        interfaces: 'Ventas, Compras, Ingeniería, Calidad e ISO, Administración y Dirección General.',
        requirements: {
            escolaridad: 'Ingeniería Industrial, Mecánica, Manufactura o afín; experiencia equivalente puede ser aceptada.',
            experiencia: 'Mínimo 2 años en procesos de manufactura; deseable experiencia en maquinado CNC y en supervisión de personal.',
            conocimientos: 'Interpretación de planos, tolerancias, instrumentos de medición, procesos de maquinado y soldadura, materiales, seguridad industrial y control de producción.',
            habilidades: 'Liderazgo, planeación, solución de problemas, organización, toma de decisiones, trabajo bajo presión, comunicación y orientación a resultados.',
            formacion: `${INDUCTION} Control de producción y salidas no conformes (PRD-01).`,
            idiomas: 'No indispensable.',
            otros: 'Disponibilidad de horario según las necesidades de producción.',
        },
    },
    'produccion-automatizacion': {
        purpose: 'Coordinar en piso la ejecución de las órdenes de trabajo, el armado de las estaciones de automatización y las entregas a los clientes, supervisando a los operadores para cumplir los requisitos, la calidad y las fechas compromiso.',
        duties: [
            'Programar diariamente las órdenes de trabajo y asignar operadores y máquinas según las prioridades que defina Producción.',
            'Verificar que cada operador tenga el plano, el programa, la WPS o la instrucción vigentes antes de iniciar.',
            'Supervisar la fabricación y el armado y cableado de las estaciones de automatización.',
            'Registrar en el ERP el avance y los cierres de cada orden de trabajo.',
            'Entregar a Calidad e ISO el producto para su liberación y no entregar al cliente producto que no esté liberado.',
            'Identificar y separar el producto no conforme y avisar a Calidad e ISO (PRD-F-05).',
            'Preparar, empacar, identificar y entregar el producto, cuidando también la propiedad del cliente (PRD-F-02).',
            'Registrar cada entrega en el módulo Entregas del ERP con la firma de recibido y su evidencia.',
            'Avisar a Producción y a Ventas de cualquier retraso.',
            'Mantener el orden, la limpieza y la seguridad del área, y supervisar el uso del equipo de protección personal.',
            'Reportar las fallas de maquinaria y apoyar el mantenimiento preventivo (PRD-F-06).',
            'Detectar necesidades de capacitación de los operadores y entrenarlos en su puesto.',
            'Cubrir, junto con el operador multifuncional, las actividades del auxiliar operativo mientras el puesto esté vacante.',
            'Participar en el análisis de causas y en las acciones correctivas.',
            SGC,
        ],
        authority: 'Asigna los operadores y las prioridades del día, detiene una operación ante un riesgo de calidad o de seguridad y retiene la entrega de producto no liberado.',
        interfaces: 'Producción, Ingeniería CNC, Ingeniería de soldadura, Ingeniería de automatización, operadores, Calidad e ISO, Compras, Ventas y clientes en la entrega.',
        requirements: {
            escolaridad: 'Carrera técnica o Ingeniería Mecatrónica, Industrial o afín.',
            experiencia: 'Al menos 2 años en manufactura y 1 año coordinando personal; deseable experiencia en automatización.',
            conocimientos: 'Lectura de planos, procesos de maquinado y soldadura, armado y cableado de estaciones, instrumentos de medición básicos, seguridad industrial, empaque y entregas.',
            habilidades: 'Liderazgo, organización, comunicación, solución de problemas y trabajo bajo presión.',
            formacion: `${INDUCTION} Órdenes de trabajo, cierres y entregas en el ERP; seguridad e higiene en el trabajo.`,
            idiomas: 'No indispensable.',
            otros: 'Licencia de conducir vigente cuando realice entregas.',
        },
    },
    'operador-cnc': {
        purpose: 'Fabricar en las máquinas CNC piezas conformes al plano, la hoja viajera y el programa vigentes, y verificar sus características durante el proceso.',
        duties: [
            'Revisar antes de iniciar el plano y su revisión, el programa, el material, las herramientas y los instrumentos.',
            'Preparar la máquina: montar herramientas y sujeción, cargar el programa vigente y fijar los ceros.',
            'Fabricar la primera pieza, medirla y pedir su validación a Calidad e ISO antes de continuar el lote.',
            'Verificar las características que indica la hoja viajera con la frecuencia definida y registrar las mediciones (PRD-F-01).',
            'Usar solo instrumentos identificados y en condiciones de uso.',
            'Identificar el material y las piezas en proceso para conservar la trazabilidad.',
            'Detener la máquina y avisar si detecta piezas fuera de tolerancia, desgaste de herramienta o fallas, y separar las piezas dudosas.',
            'No modificar programas ni parámetros sin autorización de Ingeniería CNC.',
            'Registrar en el ERP el avance y el cierre de sus operaciones.',
            'Entregar las piezas a Calidad e ISO para su liberación; quien fabricó una pieza no la libera, salvo autorización registrada de Dirección General.',
            'Realizar la limpieza, lubricación y revisión diarias de la máquina y reportar las fallas.',
            'Mantener su área ordenada y limpia y usar el equipo de protección personal.',
            SGC,
        ],
        authority: 'Detiene la operación ante un riesgo de calidad o de seguridad.',
        interfaces: 'Producción, automatización y entregas, Ingeniería CNC, Calidad e ISO y el resto de los operadores.',
        requirements: {
            escolaridad: 'Secundaria o bachillerato; deseable carrera técnica en máquinas-herramienta.',
            experiencia: 'Al menos 1 año operando fresadoras o tornos CNC.',
            conocimientos: 'Lectura de planos y tolerancias, código G básico, montaje de herramientas y sujeción, instrumentos de medición (calibrador, micrómetro, indicador) y seguridad en máquinas.',
            habilidades: 'Atención al detalle, responsabilidad, disciplina y trabajo en equipo.',
            formacion: `${INDUCTION} Entrenamiento en cada máquina CNC que opere, registrado en RHU-F-03.`,
            idiomas: 'No indispensable.',
        },
    },
    'operador-soldadura': {
        purpose: 'Armar y soldar estructuras y ensambles conforme al plano y a la WPS aplicable, con soldaduras y dimensiones verificadas.',
        duties: [
            'Revisar antes de iniciar el plano y su revisión, la WPS, el material y los consumibles.',
            'Preparar el material (corte, biselado y limpieza) y armar conforme al plano.',
            'Ajustar el equipo con los parámetros de la WPS y soldar solo en los procesos y posiciones para los que está calificado.',
            'Controlar la distorsión con la secuencia de soldadura y la sujeción indicadas.',
            'Realizar la inspección visual de sus soldaduras, verificar dimensiones y registrar los resultados.',
            'Identificar el material, las piezas y los consumibles, y conservar los electrodos y el alambre según indica el fabricante.',
            'Detener el trabajo y avisar ante defectos de soldadura o dimensiones fuera de tolerancia, y separar las piezas dudosas.',
            'No cambiar parámetros, procesos ni consumibles sin autorización de Ingeniería de soldadura.',
            'Registrar en el ERP el avance y el cierre de sus operaciones.',
            'Entregar las piezas a Calidad e ISO para su liberación.',
            'Dar mantenimiento básico al equipo de soldadura y reportar las fallas.',
            'Mantener su área ordenada, usar el equipo de protección personal y aplicar las medidas de prevención de incendios.',
            SGC,
        ],
        authority: 'Detiene el trabajo ante un riesgo de calidad o de seguridad.',
        interfaces: 'Producción, automatización y entregas, Ingeniería de soldadura, Calidad e ISO y el resto de los operadores.',
        requirements: {
            escolaridad: 'Secundaria; deseable carrera técnica en soldadura.',
            experiencia: 'Al menos 1 año soldando acero estructural con procesos de arco.',
            conocimientos: 'Lectura de planos y simbología de soldadura, procesos de soldadura por arco, discontinuidades de soldadura, corte y esmerilado, y seguridad en soldadura.',
            habilidades: 'Habilidad manual, atención al detalle, responsabilidad y trabajo en equipo.',
            formacion: `${INDUCTION} Calificación de soldador (WPQ) vigente para los procesos y posiciones de las WPS que aplica, registrada en RHU-F-03.`,
            idiomas: 'No indispensable.',
        },
    },
    'operador-multifuncional': {
        purpose: 'Realizar las operaciones de manufactura que se le asignen y para las que esté entrenado, como preparación de material, corte, armado, acabado, ensamble y preparación de entregas, conforme al plano y las instrucciones vigentes.',
        duties: [
            'Realizar las operaciones asignadas siguiendo el plano, la hoja viajera y la instrucción vigentes.',
            'Preparar materiales y piezas para las operaciones de maquinado, soldadura y armado.',
            'Realizar operaciones de acabado (rebabeo, esmerilado, limpieza y pintura) y de ensamble.',
            'Operar solo los equipos para los que fue entrenado y autorizado, según RHU-F-03.',
            'Verificar las características que se le indiquen, avisar cualquier desviación y separar las piezas dudosas.',
            'Identificar el material y las piezas para conservar la trazabilidad.',
            'Apoyar en la preparación, el empaque y la carga de las entregas cuidando el producto.',
            'Registrar en el ERP el avance de sus operaciones cuando se le indique.',
            'Cubrir, junto con Producción, automatización y entregas, las actividades del auxiliar operativo mientras el puesto esté vacante.',
            'Mantener su área ordenada y limpia y usar el equipo de protección personal.',
            SGC,
        ],
        authority: 'Detiene la operación ante un riesgo de calidad o de seguridad.',
        interfaces: 'Producción, automatización y entregas, ingenierías, Calidad e ISO y el resto de los operadores.',
        requirements: {
            escolaridad: 'Secundaria.',
            experiencia: 'Al menos 6 meses en un taller de manufactura, metalmecánica o herrería.',
            conocimientos: 'Lectura básica de planos, herramientas manuales y eléctricas, instrumentos de medición básicos (flexómetro y calibrador) y seguridad en el taller.',
            habilidades: 'Disposición para aprender, habilidad manual, responsabilidad y trabajo en equipo.',
            formacion: `${INDUCTION} Entrenamiento en cada equipo antes de operarlo, registrado en RHU-F-03.`,
            idiomas: 'No indispensable.',
        },
    },
    'auxiliar-operativo': {
        purpose: 'Apoyar a Producción en la preparación, el manejo de materiales, el almacén, la limpieza y las entregas, para que los operadores cuenten con lo necesario y el producto se conserve en buen estado.',
        duties: [
            'Recibir, acomodar e identificar los materiales y consumibles del almacén (ALM-F-01).',
            'Surtir a los operadores el material, las herramientas y los consumibles que necesiten.',
            'Mover las piezas entre operaciones cuidando su identificación y protección.',
            'Apoyar en el rebabeo, la limpieza, la pintura y el empaque cuando se le indique.',
            'Apoyar en la carga y la entrega del producto.',
            'Mantener limpias y ordenadas las áreas, máquinas y herramientas, y depositar los residuos (rebaba, aceite y desechos) en los contenedores asignados.',
            'Avisar de cualquier daño al material o al producto.',
            'Usar el equipo de protección personal.',
            SGC,
        ],
        authority: 'Detiene una actividad ante un riesgo de seguridad o de daño al producto.',
        interfaces: 'Producción, automatización y entregas, operadores, Compras y Calidad e ISO.',
        requirements: {
            escolaridad: 'Secundaria.',
            experiencia: 'No indispensable; deseable 6 meses en un taller o almacén.',
            conocimientos: 'Herramientas manuales, orden y limpieza, manejo de materiales y seguridad básica.',
            habilidades: 'Disposición, responsabilidad, orden y trabajo en equipo.',
            formacion: `${INDUCTION} Seguridad y manejo de materiales.`,
            idiomas: 'No indispensable.',
        },
    },
};

const REQUIREMENT_ROWS: [keyof Requirements, string][] = [
    ['escolaridad', 'Escolaridad'], ['experiencia', 'Experiencia'], ['conocimientos', 'Conocimientos'], ['habilidades', 'Habilidades'],
    ['formacion', 'Formación y calificaciones'], ['idiomas', 'Idiomas'], ['otros', 'Otros'],
];

function jobSections(id: string): DigitalSection[] {
    const p = POSITIONS.find(x => x.id === id)!;
    const job = JOBS[id];
    const children = childTitles(p);
    return [
        { title: `${p.title} — datos generales`, paragraphs: [`Descripción general del puesto: ${job.purpose}`] },
        { title: `${p.title} — responsabilidades principales`, paragraphs: job.duties },
        { title: `${p.title} — ubicación, autoridad e interfaces`, paragraphs: [
            `Reporta a: ${parentTitle(p) || 'N/A, máxima autoridad de la organización'}.`,
            `Puestos que le reportan: ${children.length ? children.join(', ') : 'ninguno'}.`,
            `Autoridad: ${job.authority}`,
            `Interfaces: ${job.interfaces}`,
        ] },
        { title: `${p.title} — requisitos del puesto`, table: {
            key: `requisitos-${id}`, label: `Requisitos de ${p.title}`, fixedRows: true,
            columns: [
                { key: 'aspecto', type: 'text', label: 'Aspecto', readOnly: true },
                { key: 'requisito', type: 'text', label: 'Requisito', readOnly: true },
            ],
            initialRows: REQUIREMENT_ROWS.filter(([key]) => job.requirements[key]).map(([key, label]) => ({ aspecto: label, requisito: job.requirements[key]! })),
        } },
    ];
}

export function descripciones(current: DigitalTemplate): DigitalTemplate {
    const doc = JSON.parse(JSON.stringify(current)) as DigitalTemplate;
    if (doc.code !== CODE) throw new Error(`Se esperaba ${CODE} y llegó ${doc.code}.`);
    const missing = POSITIONS.filter(p => !JOBS[p.id]).map(p => p.title);
    const extra = Object.keys(JOBS).filter(id => !POSITIONS.some(p => p.id === id));
    if (missing.length || extra.length) throw new Error(`Puestos sin descripción: ${missing.join(', ') || '—'}; descripciones sin puesto: ${extra.join(', ') || '—'}.`);
    doc.sections = [
        { title: 'Propósito', paragraphs: [
            `Describir cada uno de los ${POSITIONS.length} puestos del organigrama DOC-RHU-01: su propósito, responsabilidades, autoridad, a quién reporta, con quién se relaciona y los requisitos de competencia (educación, formación y experiencia).`,
            'La persona que ocupa cada puesto, y quién cubre los puestos vacantes, se indican en DOC-RHU-01. Una persona puede ocupar más de un puesto; en ese caso cumple las responsabilidades de cada uno.',
            'Las responsabilidades y requisitos se complementan con los procedimientos, mapas de proceso, la matriz de responsabilidades ISO-F-16 y demás documentos controlados del SGC. La evaluación de cada persona contra los requisitos de su puesto, sus brechas y las acciones para cerrarlas se registran en RHU-F-03.',
        ] },
        { title: 'Puestos del organigrama', table: {
            key: 'puestos-indice', label: 'Puestos del organigrama', fixedRows: true,
            columns: [
                { key: 'puesto', type: 'text', label: 'Puesto', readOnly: true },
                { key: 'depende', type: 'text', label: 'Reporta a', readOnly: true },
                { key: 'reportan', type: 'text', label: 'Puestos que le reportan', readOnly: true },
            ],
            initialRows: POSITIONS.map(p => ({ puesto: p.title, depende: parentTitle(p) || '—', reportan: childTitles(p).join(', ') || '—' })),
        } },
        ...POSITIONS.flatMap(p => jobSections(p.id)),
    ];
    doc.relatedCodes = [...new Set([...(doc.relatedCodes || []), 'ISO-F-16', 'RHU-F-03'])];
    return readDigitalTemplate(doc);
}

const TRANSFORMS: Record<string, (t: DigitalTemplate) => DigitalTemplate> = { [ORG_CODE]: organigrama, [CODE]: descripciones };

function args() {
    const list = process.argv.slice(2);
    const get = (name: string) => { const i = list.indexOf(name); return i >= 0 ? list[i + 1] : undefined; };
    return { check: list.includes('--check'), apply: list.includes('--apply'), documents: get('--documents'), out: get('--out'), host: get('--confirm-host') };
}

async function main() {
    const options = args();
    if (options.check) {
        if (!options.documents || !options.out) throw new Error('Indica --documents y --out.');
        const rows = JSON.parse(readFileSync(resolve(options.documents), 'utf8')) as { folio: string; revision: number; status: string; template_schema: DigitalTemplate }[];
        mkdirSync(resolve(options.out), { recursive: true });
        for (const code of Object.keys(TRANSFORMS)) {
            const row = rows.find(r => r.folio === code);
            if (!row) throw new Error(`${code}: no está en ${options.documents}.`);
            const template = TRANSFORMS[code](row.template_schema);
            const pdf = generateDigitalPdf({ template, values: initialDigitalValues(template), folio: code, templateVersion: VERSION, templateRevision: row.revision + 1,
                revision: 0, status: 'blank', documentStatus: 'in_review', authorName: 'Sin captura', savedAt: new Date().toISOString() });
            writeFileSync(join(resolve(options.out), `${code}.pdf`), pdf.bytes);
            writeFileSync(join(resolve(options.out), `${code}.json`), JSON.stringify(template, null, 1));
            writeFileSync(join(resolve(options.out), `${code}.txt`), digitalTemplateContent(template));
            console.log(`~ ${code} rev. ${row.revision + 1} · ${pdf.pageCount} páginas · ${template.sections.length} secciones`);
        }
        return;
    }
    if (!options.apply) throw new Error('Usa --check o --apply.');
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) throw new Error('Faltan NEXT_PUBLIC_SUPABASE_URL y la llave de servicio.');
    if (!options.host || new URL(url).host !== options.host) throw new Error(`Confirma el destino con --confirm-host ${new URL(url).host}`);
    const { data: actor, error: actorError } = await createClient(url, key).from('employees').select('id,full_name').eq('username', ACTOR_USERNAME).single();
    if (actorError || !actor) throw new Error(`No se encontró al usuario ${ACTOR_USERNAME}`);
    const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false },
        global: { headers: { 'x-smaa-actor': actor.id, 'x-smaa-reason': Buffer.from('Organigrama y descripciones de puestos: Ventas y Compras en Administración, una descripción por puesto').toString('base64') } } });
    // Primero valida los dos documentos; luego escribe.
    const planned: { id: string; code: string; revision: number; template: DigitalTemplate }[] = [];
    for (const code of Object.keys(TRANSFORMS)) {
        const { data: doc, error } = await db.from('documents').select('id,folio,version,revision,status,template_schema').eq('folio', code).single();
        if (error || !doc) throw new Error(`${code}: ${error?.message || 'no encontrado'}`);
        if (doc.version !== VERSION || doc.status !== 'in_review') throw new Error(`${code} está en v${doc.version} (${doc.status}); se esperaba v${VERSION} para firma.`);
        planned.push({ id: doc.id, code, revision: doc.revision, template: TRANSFORMS[code](doc.template_schema as DigitalTemplate) });
    }
    for (const { id, code, revision, template } of planned) {
        const { error: rpcError } = await db.rpc('update_digital_document_content', {
            p_document_id: id, p_expected_revision: revision, p_template_schema: template,
            p_content: digitalTemplateContent(template), p_actor_name: actor.full_name, p_change_summary: SUMMARIES[code],
        });
        if (rpcError) throw new Error(`${code}: ${rpcError.message}`);
        // La RPC sube a 1.1 y deja borrador; la 1.0 nunca se firmó, así que sigue siendo la 1.0 para firma.
        const { error: updateError } = await db.from('documents').update({ version: VERSION, status: 'in_review' }).eq('id', id).eq('revision', revision + 1);
        if (updateError) throw new Error(`${code}: ${updateError.message}`);
        console.log(`~ ${code} v${VERSION} rev. ${revision + 1} · para firma`);
    }
}

main().catch(error => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; });
