/** Contenido de las instrucciones de trabajo del ERP. Se escribió leyendo el código de la app (10-dic-2026): los
 *  textos entre «» son los botones, campos y mensajes tal como aparecen en pantalla (algunos están en inglés en el
 *  ERP y así se citan). Los permisos son los de Configuración > Empleados > «Permisos por módulo». */

export type Instruction = {
    code: string;
    title: string;
    area: string;
    priority: number;
    purpose: string;
    scope: string;
    rolesNote?: string;
    /** [actividad, quién la hace, permiso en el ERP] */
    roles: [string, string, string][];
    before?: string[];
    steps: { title: string; intro?: string; items: string[]; table?: { title: string; columns: string[]; rows: string[][] } }[];
    /** [situación o mensaje, qué hacer] */
    problems?: [string, string][];
    records: string[];
    related: string[];
};

const MASTERS = 'Al 10/12/2026 sólo los usuarios de Dirección (Irving Cortez y Eduardo Castañeda, rol «master») tienen estos permisos. Los permisos se asignan en Configuración > Empleados (IT-SGC-01).';
const GENERIC_ERROR: [string, string] = ['Mensaje genérico (p. ej. «An error occurred in the Server Components render…» o «No se pudo…») sin explicar la causa',
    'En algunas pantallas el ERP no muestra el motivo. Revisa los campos obligatorios y tus permisos y vuelve a intentar; si sigue, avisa a Calidad e ISO con una captura de pantalla.'];
const NO_BUTTON: [string, string] = ['No aparece el botón o sale «Sin permiso para…»', 'No tienes el permiso de ese módulo o proceso. Pídelo a Dirección (IT-SGC-01); no uses el usuario de otra persona.'];

export const INSTRUCTIONS: Instruction[] = [
    // ─────────────────────────────────────────────────────────────── IT-SGC-01
    {
        code: 'IT-SGC-01',
        title: 'Responsabilidades y permisos en el ERP: quién crea, inicia, pausa, termina, libera, entrega y firma',
        area: 'ISO', priority: 70,
        purpose: 'Definir quién puede crear, iniciar, pausar, terminar, liberar, entregar y firmar en el ERP de SMAA, y cómo se asignan esos permisos, para que cada registro lo haga y lo firme la persona autorizada.',
        scope: 'Aplica a los módulos del ERP que soportan los procesos del SGC: Clientes, Ventas, Fabricación, Calidad, Entregas, Requisiciones, Compras, Proveedores y Control de Documentos. Complementa las responsabilidades de DOC-RHU-02 y la matriz ISO-F-16.',
        roles: [
            ['Asignar, cambiar o quitar permisos', 'Dirección General', 'Rol «master» (Configuración > Empleados)'],
            ['Revisar que los permisos correspondan al puesto y a la competencia', 'Calidad e ISO', 'Empleados > Ver'],
            ['Pedir un permiso que le falta', 'Cualquier empleado', '—'],
        ],
        steps: [
            { title: 'Cómo funcionan los permisos', items: [
                'Cada persona entra al ERP con su propio usuario. Lo que hace queda con su nombre, fecha y valor anterior en el «Historial de cambios» de cada registro y en la «Bitácora de ediciones»; no se comparten usuarios ni contraseñas.',
                'Los permisos se dan por módulo y acción: Ver, Crear, Editar, Eliminar; en Fabricación además Iniciar, Pausar y Terminar; en Calidad «Liberar/Rechazar»; en Requisiciones «Solicitar insumos» y «Convertir a compra».',
                'En Fabricación los permisos se dan por proceso (Maquinado, Soldadura y Automatización). Cada etapa de una OT sólo la puede iniciar, pausar o cerrar quien tiene el permiso de ese proceso.',
                'El rol «master» (Dirección) puede hacer todo sin necesidad de marcar permisos.',
                'Si un botón no aparece, la persona no tiene ese permiso. Lo pide a Dirección; nunca usa el usuario de otra persona.',
                'Estar en «Operadores asignados» de una OT no da ni quita permisos: sólo indica quién trabaja esa OT.',
            ] },
            { title: 'Asignar o cambiar permisos', items: [
                'Dirección entra a Configuración > Empleados y abre al empleado («Editar empleado»).',
                'En «Permisos por módulo» marca sólo las acciones que corresponden a su puesto (DOC-RHU-02) y a su competencia (RHU-F-03), según la tabla de la sección siguiente.',
                'Guarda. El cambio aplica en cuanto la persona recarga la página.',
                'Cuando alguien cambia de puesto o deja la empresa, ajusta o desactiva su usuario el mismo día.',
                'Cuando cambien los permisos de un puesto, Calidad e ISO actualiza esta instrucción con una versión nueva.',
            ] },
            { title: 'Quién hace qué en el flujo', intro: 'La columna «Firma» indica si el ERP pide firma en pantalla (con el dedo, stylus o mouse). Donde dice «No», el registro queda con el usuario que lo hizo.',
                items: [
                    'Libera Calidad: sólo quien tiene Calidad > «Liberar/Rechazar» libera o rechaza piezas. El cierre de piezas del operador no es una liberación.',
                    'Pausa el operador del proceso, siempre con motivo; reanuda quien tiene el permiso «Iniciar» de ese proceso.',
                    'Termina el operador que hizo el trabajo, con «Cerrar piezas» y su firma; puede cerrar una parte (cierre parcial) y el resto después.',
                    'Firman en el ERP: el operador al cerrar piezas, el inspector de Calidad al liberar y quien recibe al confirmar la entrega. Los documentos del SGC los firman a mano Elaboró, Revisó y Aprobó en el PDF impreso (ISO-P-02).',
                ],
                table: { title: 'Responsables por actividad', columns: ['Momento', 'Acción en el ERP', 'Quién la hace', 'Permiso', 'Firma'], rows: [
                    ['Cotización', 'Crear o editar la cotización', 'Ventas', 'Ventas / Cotizaciones > Crear y Editar', 'No'],
                    ['Cotización', 'Aprobar («Confirmar») con la aceptación del cliente', 'Ventas o Dirección', 'Ventas > Editar, o Fabricación > Crear OT', 'No'],
                    ['OT', 'Crear la OT', 'Producción, automatización y entregas', 'Fabricación > Crear OT (del proceso de cada etapa)', 'No'],
                    ['OT', 'Editar la OT', 'Producción o Dirección', 'Fabricación > Editar OT', 'No (motivo del cambio)'],
                    ['OT', 'Cancelar la OT', 'Producción o Dirección', 'Fabricación > Eliminar', 'No (motivo obligatorio)'],
                    ['Etapa', 'Iniciar', 'Operador del proceso', 'Fabricación > Iniciar', 'No'],
                    ['Etapa', 'Pausar (con motivo)', 'Operador del proceso', 'Fabricación > Pausar', 'No'],
                    ['Etapa', 'Reanudar', 'Operador del proceso', 'Fabricación > Iniciar', 'No'],
                    ['Etapa', 'Terminar: «Cerrar piezas» total o parcial', 'Operador que hizo el trabajo', 'Fabricación > Terminar', 'Sí, del operador'],
                    ['Calidad', 'Liberar o rechazar piezas', 'Calidad (inspector)', 'Calidad > Liberar/Rechazar', 'Sí, del inspector al liberar'],
                    ['Entrega', 'Crear la nota de entrega', 'Producción, automatización y entregas', 'Entregas > Crear', 'No'],
                    ['Entrega', 'Confirmar la entrega', 'Quien recibe (cliente o transportista)', 'Entregas > Ver (en el equipo de SMAA)', 'Sí, de quien recibe'],
                    ['Garantía', 'Abrir garantía o reparación', 'Producción o Calidad', 'Fabricación > Crear OT, o Calidad > Liberar/Rechazar', 'No'],
                    ['Compras', 'Pedir material (requisición)', 'Cualquier empleado', 'Requisiciones > Crear o Solicitar insumos', 'No'],
                    ['Compras', 'Cerrar la requisición y crear la OC', 'Compras', 'Requisiciones > Convertir a compra; Compras > Crear y Editar', 'No'],
                    ['Compras', 'Recibir la OC (con factura)', 'Compras o Almacén', 'Compras > Editar', 'No'],
                    ['Proveedores', 'Alta y cambios de proveedor', 'Compras', 'Proveedores > Crear y Editar', 'No'],
                    ['Documentos', 'Aprobar documentos del SGC', 'Dirección General', 'Documentos > Editar', 'Sí, autógrafa en el impreso'],
                ] } },
            { title: 'Permisos asignados', intro: 'Permisos vigentes en el ERP al 10/12/2026. Se actualizan con una versión nueva de esta instrucción.',
                items: [
                    'Hoy sólo Dirección (rol «master») libera en Calidad, crea notas de entrega, cotiza, compra y da de alta proveedores.',
                    'Los operadores (Jorge Escárcega, Kimberly Madrid y Andrés Lechuga) tienen los mismos permisos: crean OT, inician, pausan y cierran piezas en los tres procesos, y piden material con requisiciones.',
                ],
                table: { title: 'Permisos por persona', columns: ['Persona', 'Puesto', 'Permisos en el ERP'], rows: [
                    ['Irving Alberto Cortez Peña', 'Director General', 'master: todos los módulos'],
                    ['Jose Eduardo Castañeda Regalado', 'Calidad e ISO; Administración; Ingeniería y operación CNC', 'master: todos los módulos'],
                    ['Ernesto Macías Sánchez', 'Producción, automatización y entregas; Ingeniería de automatización', 'Fabricación (Maquinado, Soldadura y Automatización): Ver, Crear OT, Iniciar, Pausar, Terminar. Calidad: Ver. Requisiciones: Ver, Crear, Editar, Solicitar insumos. Documentos: Ver. PFMEA: Ver, Crear, Editar.'],
                    ['Jorge Escárcega', 'Operador de soldadura', 'Fabricación (los tres procesos): Ver, Crear OT, Iniciar, Pausar, Terminar. Requisiciones: Ver, Crear, Solicitar insumos.'],
                    ['Kimberly Yamileth Madrid Saavedra', 'Practicante de automatización', 'Fabricación (los tres procesos): Ver, Crear OT, Iniciar, Pausar, Terminar. Requisiciones: Ver, Crear, Solicitar insumos.'],
                    ['Andrés Lechuga', 'Operador multifuncional', 'Fabricación (los tres procesos): Ver, Crear OT, Iniciar, Pausar, Terminar. Requisiciones: Ver, Crear, Solicitar insumos.'],
                ] } },
        ],
        problems: [
            NO_BUTTON,
            ['Alguien firmó o cerró piezas a nombre de otra persona', 'Es una no conformidad: avisa a Calidad e ISO para registrarla en ISO-F-08.'],
            ['Una persona tiene un permiso que no corresponde a su puesto', 'Dirección lo quita en Configuración > Empleados y Calidad e ISO revisa los registros que hizo.'],
        ],
        records: [
            'Permisos de cada usuario en Configuración > Empleados.',
            'Historial de cambios de cada cotización, OT y compra, y Bitácora de ediciones: usuario, fecha y valor anterior de cada cambio.',
            'Firmas capturadas en el ERP: cierres de piezas, liberaciones de Calidad y entregas.',
        ],
        related: ['DOC-RHU-01', 'DOC-RHU-02', 'ISO-F-16', 'RHU-F-03', 'PRD-01', 'ISO-P-02', 'IT-VTA-01', 'IT-PRD-01', 'IT-PRD-02', 'IT-PRD-03', 'IT-PRD-04', 'IT-COM-01', 'IT-COM-02', 'IT-COM-03'],
    },

    // ─────────────────────────────────────────────────────────────── IT-VTA-01
    {
        code: 'IT-VTA-01',
        title: 'Alta de clientes y cotizaciones en el ERP',
        area: 'Ventas', priority: 71,
        purpose: 'Describir cómo se da de alta un cliente, cómo se elabora, envía y aprueba una cotización en el ERP y cómo se registra la orden de compra del cliente, para que precio, requisitos y entrega queden registrados antes de fabricar.',
        scope: 'Aplica a las cotizaciones de piezas, ensambles y servicios dentro del alcance del SGC (VTA-01). La revisión de requisitos se documenta en VTA-F-01; esta instrucción cubre el registro en el ERP. No se cotizan dentro del SGC trabajos que requieran que SMAA diseñe el producto (8.3 excluido).',
        rolesNote: MASTERS,
        roles: [
            ['Dar de alta o editar clientes', 'Ventas o Administración', 'Clientes > Crear y Editar'],
            ['Crear cotización (normal o rápida)', 'Ventas', 'Ventas / Cotizaciones > Crear'],
            ['Editar una cotización', 'Ventas', 'Ventas > Crear y Editar'],
            ['Aprobar («Confirmar») la cotización', 'Ventas o Dirección, con la aceptación del cliente', 'Ventas > Editar, o Fabricación > Crear OT'],
            ['Subir la OC del cliente', 'Ventas', 'Ventas > Editar'],
            ['Agregar extras', 'Ventas', 'Ventas > Editar'],
            ['Enviar a cuentas por cobrar', 'Administración', 'Cuentas por Cobrar > Crear y Ventas > Ver'],
        ],
        before: [
            'Revisa los requisitos de la solicitud (plano, revisión, material, cantidad, acabado, entrega) con VTA-F-01 antes de comprometer precio y fecha (VTA-01).',
            'El cliente debe estar dado de alta en Clientes. Ten a la mano su Constancia de Situación Fiscal: RFC, razón social, régimen y C.P. fiscal.',
            'Para cotizar servicios, ten las horas estimadas por concepto y la tarifa por hora.',
        ],
        steps: [
            { title: 'Dar de alta al cliente', items: [
                'Entra a Clientes y pulsa «Agregar Cliente». Se abre «Nuevo Cliente».',
                'Captura «RFC *» (12 o 13 caracteres; el ERP lo pasa a mayúsculas), «Razón Social *» tal como aparece en la Constancia, «Régimen Fiscal *» y «C.P. Fiscal *» (5 dígitos). Escríbelos a mano: el ERP guarda la Constancia pero no la lee para clientes.',
                'Opcional: «Alias / nombre comercial» (con él se busca al cliente al cotizar), «Email», «Teléfono» y «Dirección».',
                'Captura los «Días de crédito» (0 si paga de contado); salen en el PDF de la cotización como condiciones de pago.',
                'Si el cliente paga anticipo, marca «Requiere anticipo» (el ERP usa 50 %; si es otro porcentaje, escríbelo en los términos de la cotización).',
                'En «Subir Constancia de Situación Fiscal (PDF)» adjunta la Constancia vigente y pulsa «Guardar». El mensaje «Cliente agregado.» confirma el alta.',
                'Un cliente que ya no se atiende se oculta con «Obsoletar» (no se borra) y se recupera con «Restaurar».',
            ] },
            { title: 'Elaborar la cotización normal (costo más utilidad)', items: [
                'En Ventas pulsa «Nueva Cotización».',
                'Escribe el «Nombre de la cotización» (p. ej. pieza y cliente). No sale en el PDF, pero sirve para buscarla y da el título a la OT.',
                'En «Select Client *» busca por alias, razón social o RFC y elige al cliente. La búsqueda también muestra clientes obsoletos: revisa que sea el correcto.',
                'En «Información Adicional» captura «Vendedor», «Tiempo de Entrega» (p. ej. 10 días hábiles) o «Fecha de Entrega», y revisa los «Términos y Condiciones» (vienen de Configuración): vigencia, moneda, condiciones de pago, anticipo y lo que no incluye.',
                'En «Productos / Servicios» elige el modo de utilidad: «Utilidad general» (un mismo porcentaje para todo; el ERP propone 38 %) o «Específica por línea».',
                'Para material o piezas elige «Producto» y captura «Descripción» (número de parte, revisión del plano, material y acabado), «Cantidad» y «Costo unitario ($)». Si el costo trae IVA activa «Costo incluye IVA: Sí» para que el ERP lo separe antes de calcular la utilidad.',
                'Para mano de obra elige «Servicio», pulsa «Agregar conceptos» y en «Conceptos del servicio» elige los conceptos (Soldadura, Maquinado, Mano de obra, Viáticos, Instalación en planta u «+ Otro»), su «Rate / hora ($)» y sus «Horas». Pulsa «Guardar conceptos».',
                'Agrega las líneas necesarias con «Agregar línea» y revisa en el cuadro de totales «Tu costo total», «Utilidad», «Subtotal (cliente)», «IVA (16%)» y «Total Neto».',
                'Si la venta paga comisión a un tercero, regístrala en «Comisionados (opcional)». Es de uso interno: no cambia el precio ni sale en el PDF.',
                'Pulsa «Guardar Cotización». El ERP asigna el folio (SMAA00001, SMAA00002…) y la deja en estado «Draft» (borrador).',
            ],
            table: { title: 'Cómo calcula el ERP el precio', columns: ['Concepto', 'Cálculo'], rows: [
                ['IVA', '16 % fijo. Si el costo o precio «incluye IVA», el ERP lo divide entre 1.16 antes de calcular.'],
                ['Precio unitario', 'Costo sin IVA × (1 + utilidad % ÷ 100).'],
                ['Costo de un servicio', 'Suma de tarifa por hora × horas de cada concepto, por la cantidad.'],
                ['Importe de la línea', 'Cantidad × precio unitario, redondeado a centavos.'],
                ['Descuentos y moneda', 'No hay campo. Si aplican, se escriben en «Términos y Condiciones».'],
            ] } },
            { title: 'Cotización rápida (sólo precio de venta)', items: [
                'Úsala cuando ya tienes el precio de venta y no necesitas registrar costo ni utilidad: Ventas > «Cotización Rápida».',
                'Captura «Nombre de la cotización», «Seleccionar Cliente *», «Vendedor» y «Tiempo de Entrega» o «Fecha de Entrega».',
                'Por cada producto captura «Descripción», «Cantidad» y «Precio unitario ($)»; marca «Precio incluye IVA: Sí» si el precio ya trae IVA. Pulsa «Guardar Cotización».',
                'Los términos se toman de Configuración. La cotización rápida no guarda costo: si después la editas se abre en el formulario normal con 0 % de utilidad. Si el costo debe quedar registrado, usa la cotización normal.',
            ] },
            { title: 'Enviar la cotización y registrar cambios', items: [
                'En la lista de Ventas pulsa «PDF» en el renglón de la cotización. Se descarga «<folio>_Cotizacion.pdf» con cliente, vendedor, entrega, condiciones de pago, partidas, totales y términos.',
                'Revisa el PDF (cliente, cantidades, precios, entrega) antes de enviarlo por correo. El envío no se registra en el ERP: conserva el correo como evidencia.',
                'Para cambiar una cotización pulsa «Editar», escribe el «Motivo del cambio (queda en el historial)» y pulsa «Actualizar Cotización». Si ya la habías enviado, vuelve a generar el PDF y reenvíalo.',
                'Si el cliente cambia requisitos después de aceptar, registra el cambio en VTA-F-03 y actualiza la cotización.',
            ] },
            { title: 'Aprobar la cotización y subir la OC del cliente', items: [
                'Cuando el cliente acepta (orden de compra, correo o firma), pulsa «Confirmar» en la columna «Acciones» de la cotización y acepta el mensaje «¿Estás seguro de que deseas aprobar la cotización …?». El estado pasa a «Approved» y el ERP avisa a Ventas.',
                'No apruebes sin la aceptación del cliente: la aprobación permite crear la OT y facturar.',
                'En la columna «OC Cliente» pulsa «Subir OC» y adjunta la orden de compra del cliente (PDF o imagen). Después aparece «Ver OC». El ERP no permite reemplazar el archivo: revisa que sea el correcto antes de subirlo.',
                'Compara la OC con la cotización (cantidad, precio, revisión del plano, fecha). Si difieren, aclara con el cliente y corrige la cotización con «Editar» antes de crear la OT.',
                'Con la cotización aprobada, Producción crea la OT (IT-PRD-01).',
            ] },
            { title: 'Extras y cuentas por cobrar', items: [
                'Abre la cotización (clic en su renglón) y ve al panel «Fabricación y cobro».',
                'Si el cliente pide trabajo adicional mientras se fabrica, pulsa «Agregar extra», captura «Descripción del extra», «Cantidad», «Precio unitario de venta» y «Nota del extra», y pulsa «Guardar extra». La línea se agrega como «[Extra] …» y se recalcula el total. Sólo se puede con la OT activa.',
                'Para cobrar, Administración pulsa «Enviar a cuentas por cobrar», elige el origen («Trabajo fabricado», «Venta directa» o «Trabajo ya realizado»), la «Fecha de venta» (no futura) y pulsa «Confirmar envío a cobro». El vencimiento se calcula con los días de crédito del cliente.',
            ] },
        ],
        problems: [
            ['«Please select a client» / «Selecciona un cliente»', 'Elige al cliente en la búsqueda; si no aparece, dalo de alta (sección 4).'],
            ['«Descripción requerida», «Mínimo 1» o «Inválido» en una línea', 'Completa la descripción; la cantidad debe ser 1 o más y el costo o precio 0 o más.'],
            ['«Agrega al menos un concepto»', 'En las líneas de servicio pulsa «Agregar conceptos» y guarda al menos un concepto con horas.'],
            ['«Ya existe un cliente con el RFC …»', 'El cliente ya está dado de alta: búscalo (incluye «Mostrar obsoletos») y úsalo; no crees otro.'],
            ['El formulario de cliente no guarda y marca un campo en rojo', 'Falta el «Régimen Fiscal *» o el «C.P. Fiscal *» (5 dígitos).'],
            ['«La cotización ya está en cuentas por cobrar; no se puede cambiar el cliente»', 'El cliente ya no se cambia; si es un error, habla con Administración.'],
            ['«El total no puede ser menor a lo ya cobrado ($…)»', 'Revisa los cobros con Administración antes de bajar el total.'],
            ['No aparece «Confirmar»', 'Sólo aparece en cotizaciones en «Draft» y para quien tiene Ventas > Editar.'],
            NO_BUTTON,
        ],
        records: [
            'Cotización en el ERP (folio SMAA…) con su estado, partidas, costo, utilidad e historial de cambios.',
            'OC del cliente en la columna «OC Cliente».',
            'Correo con el PDF de la cotización enviado al cliente.',
            'VTA-F-01 (revisión de requisitos) y VTA-F-03 (cambios de requisitos), cuando aplique.',
        ],
        related: ['VTA-01', 'VTA-F-01', 'VTA-F-02', 'VTA-F-03', 'IT-PRD-01', 'IT-SGC-01'],
    },

    // ─────────────────────────────────────────────────────────────── IT-PRD-01
    {
        code: 'IT-PRD-01',
        title: 'Crear órdenes de trabajo (órdenes de fabricación) en el ERP',
        area: 'Producción', priority: 72,
        purpose: 'Describir cómo se crea una orden de trabajo (OT) en el ERP con sus etapas, origen, cantidades, WPS, archivos y operadores, para que el trabajo se fabrique con la información correcta y quede trazable de la cotización a la entrega.',
        scope: 'Aplica a todas las OT de maquinado, soldadura y automatización, con cotización o sin ella. La ejecución en piso está en IT-PRD-02, la liberación en IT-PRD-03 y la entrega en IT-PRD-04.',
        rolesNote: 'Hoy pueden crear OT: Dirección, Ernesto Macías, Jorge Escárcega, Kimberly Madrid y Andrés Lechuga (Fabricación > Crear OT en los tres procesos). La responsabilidad de crearlas es de Producción, automatización y entregas.',
        roles: [
            ['Crear la OT', 'Producción, automatización y entregas', 'Fabricación > Crear OT, en el proceso de cada etapa'],
            ['Aprobar la cotización desde la OT («Confirmar cotización»)', 'Quien crea la OT, con la aceptación del cliente', 'Fabricación > Crear OT, o Ventas > Editar'],
            ['Subir planos, STEP, WPS y archivos', 'Producción o Ingeniería', 'Acceso a la OT'],
            ['Asignar operadores', 'Producción, automatización y entregas', 'Acceso a la OT'],
            ['Editar la OT', 'Producción o Dirección', 'Fabricación > Editar OT'],
            ['Cancelar la OT', 'Producción o Dirección', 'Fabricación > Eliminar'],
        ],
        before: [
            'La cotización debe estar aprobada (IT-VTA-01), con la OC del cliente si la hay. Si el trabajo no tiene cotización (ad-hoc), ten el nombre y el RFC del cliente.',
            'Ten el plano vigente del cliente (revisión correcta), el modelo STEP si existe y, para soldadura, el WPS aplicable registrado en el ERP.',
            'Define las etapas en el orden en que se trabajan (p. ej. Maquinado > Soldadura > Automatización).',
        ],
        steps: [
            { title: 'Crear la OT', items: [
                'Entra a Fabricación y pulsa «Nueva OT». Se abre «Nueva Orden de Trabajo».',
                '«1) Etapas de fabricación»: agrega las etapas en orden con «+ Maquinado», «+ Soldadura» o «+ Automatización»; ordénalas con «Subir» y «Bajar» o quítalas con «Quitar». Cada etapa entrega sus piezas a la siguiente y la última las manda a Calidad.',
                '«2) Origen»: deja «Con cotización», busca por nombre, folio, alias o cliente y elige la cotización. El ERP propone el título y, si la cotización tiene una sola partida, la cantidad.',
                'Si la cotización no está aprobada aparece «Esta cotización aún no está aprobada…». Pulsa «Confirmar cotización» sólo si el cliente ya la aceptó.',
                'Si el trabajo no tiene cotización, elige «Sin cotización (ad-hoc)» y captura «Cliente *» y «RFC (opcional)».',
                '«3) Detalles del trabajo»: revisa el «Título del trabajo *» (pieza, número de parte y revisión), la «Cantidad de piezas *», la «Unidad» (pza, juego, m…), la «Prioridad» (Baja, Normal, Alta, Urgente) y escribe en «Notas (opcional)» material, tolerancias críticas, tratamiento o acabado e indicaciones del cliente.',
                'Si hay etapa de soldadura, en «WPS (Welding Procedure Specification) *» selecciona al menos un WPS calificado para la junta, el material y la posición.',
                'Pulsa «Crear Orden de Trabajo». El ERP asigna el folio (OT-00001…), deja la OT «Abierta» y avisa a Fabricación.',
            ] },
            { title: 'Completar la OT: archivos y operadores', items: [
                'En la OT, panel «Archivos», elige el tipo («Plano / Diseño», «WPS / Procedimiento», «Referencia / Manual», «Foto» u «Otro») y pulsa «Subir archivos». Se aceptan PDF, STEP, IGES, X_T e imágenes de hasta 100 MB cada uno.',
                'Sube siempre el plano vigente del cliente como «Plano / Diseño». El archivo más reciente de cada tipo queda marcado «Actual»; los anteriores se conservan.',
                'Revisa que el plano abra en el visor (los STEP e IGES se ven en 3D) y que la revisión coincida con la de la cotización u OC.',
                'En «Operadores asignados» pulsa «Asignar» y elige a quienes trabajarán la OT. La asignación es informativa: cada operador necesita además el permiso del proceso (IT-SGC-01).',
                'Usa «Notas» para indicaciones que surjan después («Agregar»). Las notas no se borran ni se editan.',
            ] },
            { title: 'Editar o cancelar una OT', items: [
                'Para corregir título, piezas, unidad, prioridad o etapas pulsa «Editar», haz el cambio, escribe el «Motivo del cambio (queda en el historial)» y pulsa «Guardar cambios».',
                'Las etapas con actividad no se pueden quitar ni reordenar, y la cantidad no puede quedar debajo de las piezas ya cerradas. Si se necesita otro proceso después de que la última etapa ya mandó piezas a Calidad, abre otra OT.',
                'El cliente de una OT con cotización se cambia en la cotización, no en la OT.',
                'Para cancelar pulsa «Cancelar OT» (al final de la página) y escribe el motivo. Una OT cancelada no se reabre; una OT con nota de entrega pendiente no se puede cancelar.',
            ] },
        ],
        problems: [
            ['«Agrega al menos una etapa (maquinado, soldadura o automatización).»', 'Agrega las etapas en «1) Etapas de fabricación».'],
            ['«La cotización seleccionada debe estar aprobada. Confírmala primero.»', 'Confirma la cotización (con la aceptación del cliente) o pide a Ventas que la apruebe.'],
            ['«Soldadura requiere al menos un WPS asignado.»', 'Selecciona el WPS; si no existe, pide a Ingeniería de soldadura que lo registre antes de crear la OT.'],
            ['«La cantidad de piezas debe ser mayor a cero.»', 'Captura la cantidad de la OC o la cotización.'],
            ['«Sin permiso para crear OT con estas etapas.»', 'Te falta Crear OT en el proceso de alguna etapa; pídelo a Dirección o que la cree quien tiene el permiso.'],
            ['El plano no se ve en el visor', 'Los X_T se guardan pero no se ven en 3D: descárgalo con «Descargar» o sube también un STEP o PDF.'],
            NO_BUTTON,
        ],
        records: [
            'OT en el ERP (folio OT-…) con etapas, cantidades, WPS, archivos, operadores, notas e historial de cambios.',
            'Plano y archivos del cliente en el panel «Archivos» de la OT, con su versión «Actual».',
        ],
        related: ['PRD-01', 'PRD-F-01', 'VTA-F-02', 'IT-VTA-01', 'IT-PRD-02', 'IT-PRD-03', 'IT-PRD-04', 'IT-SGC-01'],
    },

    // ─────────────────────────────────────────────────────────────── IT-PRD-02
    {
        code: 'IT-PRD-02',
        title: 'Operar la OT en piso: iniciar, pausar, reanudar y cerrar piezas',
        area: 'Producción', priority: 73,
        purpose: 'Describir cómo registra el operador en el ERP el avance de cada etapa de una OT: inicio, pausas con motivo, reanudación y cierre de piezas con firma, total o parcial, hasta enviarlas a Calidad.',
        scope: 'Aplica a los operadores y responsables de Maquinado, Soldadura y Automatización en todas las OT. Se usa en computadora, tableta o celular.',
        rolesNote: 'Hoy pueden iniciar, pausar y cerrar piezas: Dirección, Ernesto Macías, Jorge Escárcega, Kimberly Madrid y Andrés Lechuga (los tres procesos).',
        roles: [
            ['Iniciar una etapa', 'Operador del proceso', 'Fabricación > Iniciar (del proceso de la etapa)'],
            ['Pausar con motivo', 'Operador del proceso', 'Fabricación > Pausar'],
            ['Reanudar', 'Operador del proceso', 'Fabricación > Iniciar'],
            ['Cerrar piezas (terminar) y firmar', 'Operador que hizo el trabajo', 'Fabricación > Terminar'],
            ['Agregar notas', 'Cualquier persona que trabaja la OT', 'Acceso a la OT'],
        ],
        before: [
            'Abre la OT (Fabricación > «Abrir») y revisa en «Archivos» el plano marcado «Actual», el WPS en soldadura y las «Notas».',
            'Verifica que tienes material, herramienta y, cuando aplique, el instrumento de medición calibrado (CAL-F-01).',
        ],
        steps: [
            { title: 'Iniciar la etapa', items: [
                'En «Etapas del proceso» ubica la tarjeta de tu etapa. Muestra su estado y «X de Y cerradas · Z disponibles para cerrar».',
                'Pulsa «Iniciar» al comenzar el trabajo. La etapa pasa a «En curso» y queda la hora de inicio.',
                'Si la etapa anterior todavía no te pasa piezas, puedes iniciar para preparar, pero sólo podrás cerrar las piezas que ya cerró la etapa anterior.',
            ] },
            { title: 'Pausar y reanudar', items: [
                'Si el trabajo se detiene, pulsa «Pausar» y elige el motivo: «Falta de materia prima», «Falta de documentación», «Falta de herramienta / equipo», «Mantenimiento programado», «Falta de personal», «Cambio de prioridad» u «Otro» (en «Otro» escribe el motivo). Agrega notas si ayudan y confirma con «Pausar».',
                'Pausa también al terminar tu turno si la etapa no se cerró. La pausa queda en el «Historial de pausas» con fecha, motivo y quién pausó.',
                'Para continuar pulsa «Reanudar». La etapa vuelve a «En curso».',
                'Si la pausa es por un problema de calidad, material equivocado o plano dudoso, avisa a tu responsable y a Calidad antes de seguir.',
            ] },
            { title: 'Cerrar piezas (terminar) con firma', items: [
                'Al terminar piezas pulsa «Cerrar piezas» (en la última etapa dice «Cerrar piezas > Calidad»).',
                'En «Piezas que cierras ahora» deja el total o escribe sólo las que terminaste: el resto queda pendiente en la etapa (cierre parcial) y se cierra después.',
                'En «Nombre de quien firma» debe quedar tu nombre: firma quien hizo el trabajo, nunca por otra persona.',
                'Agrega «Notas (opcional)» y «Fotos del trabajo (opcional)» con «Tomar foto», «Móvil» o «Subir de galería». Las fotos son evidencia del estado de la pieza.',
                'Firma en el recuadro «Firma» con el dedo, stylus o mouse («Limpiar» para repetir) y pulsa «Firmar y cerrar N» o, en la última etapa, «Firmar y enviar N a Calidad».',
                'Las piezas cerradas pasan a la siguiente etapa; las de la última etapa llegan a Calidad, que recibe un aviso. La etapa queda «Terminada» cuando se cierran todas sus piezas.',
                'Antes de enviar a Calidad, revisa tú mismo las piezas contra el plano (autoinspección) y separa e identifica cualquier pieza dudosa (PRD-01).',
            ] },
            { title: 'Piezas rechazadas por Calidad', items: [
                'Si Calidad rechaza piezas, regresan a la última etapa, que vuelve a «Pendiente». La OT muestra «Último rechazo de Calidad: …» con el motivo.',
                'Corrige o retrabaja según lo que indique Calidad, y ciérralas de nuevo con «Cerrar piezas > Calidad».',
            ] },
        ],
        problems: [
            ['«La etapa está pausada; usa Reanudar»', 'Pulsa «Reanudar» en lugar de «Iniciar».'],
            ['«Solo hay N pieza(s) disponibles para cerrar en esta etapa»', 'La etapa anterior no ha cerrado más piezas; cierra sólo las disponibles.'],
            ['«Falta la firma del operador»', 'Firma en el recuadro antes de confirmar.'],
            ['«Indica el motivo de la pausa» / «Especifica el motivo de la pausa»', 'Elige un motivo; si es «Otro», escríbelo.'],
            ['«La OT está cancelada»', 'No trabajes la OT; confirma con tu responsable.'],
            NO_BUTTON,
        ],
        records: [
            'Por etapa: hora de inicio, pausas (motivo, notas, quién y cuándo), reanudaciones y término.',
            '«Cierres de piezas»: cantidad, quién firmó, firma, notas y fotos de cada cierre.',
            'Historial de cambios de la OT.',
        ],
        related: ['PRD-01', 'PRD-F-01', 'PRD-F-05', 'CAL-F-01', 'IT-PRD-01', 'IT-PRD-03', 'IT-SGC-01'],
    },

    // ─────────────────────────────────────────────────────────────── IT-PRD-03
    {
        code: 'IT-PRD-03',
        title: 'Liberación de Calidad: liberar o rechazar piezas en el ERP',
        area: 'Calidad', priority: 74,
        purpose: 'Describir cómo Calidad revisa los lotes que manda la última etapa de una OT y los libera o rechaza en el ERP con su firma, para que sólo se entreguen piezas conformes.',
        scope: 'Aplica a todos los lotes que llegan a Calidad desde cualquier OT. Los criterios de aceptación son los del plano y los requisitos del cliente; el control de salidas no conformes sigue PRD-01 y PRD-F-05.',
        rolesNote: 'Hoy sólo Dirección (rol «master») tiene Calidad > «Liberar/Rechazar». Ernesto Macías puede ver la cola de Calidad pero no liberar.',
        roles: [
            ['Ver los lotes por revisar', 'Calidad, Producción', 'Calidad > Ver'],
            ['Liberar o rechazar piezas y firmar', 'Calidad (inspector)', 'Calidad > Liberar/Rechazar'],
        ],
        before: [
            'Ten el plano vigente de la OT («Archivos», marcado «Actual»), los requisitos del cliente y los instrumentos de medición calibrados (CAL-F-01).',
        ],
        steps: [
            { title: 'Encontrar los lotes por revisar', items: [
                'Entra a Calidad. La pestaña «Por revisar» muestra cada lote con su OT, cantidad, la etapa que lo cerró y quién lo cerró. Calidad también recibe un aviso cuando llega un lote.',
                'Pulsa «Revisar» para abrir la OT. El panel «Calidad: N lote(s) por revisar» muestra cada lote con quién lo cerró, su nota, firma y fotos.',
            ] },
            { title: 'Inspeccionar', items: [
                'Inspecciona las piezas contra el plano y los requisitos (dimensiones, soldadura, acabado, funcionamiento, cantidad). El ERP no guarda las mediciones: regístralas en la hoja de inspección PRD-F-01 o en el formato que pida el cliente y súbelas como «Foto» u «Otro» en «Archivos».',
                'Separa e identifica cualquier pieza no conforme antes de decidir.',
            ] },
            { title: 'Liberar o rechazar', items: [
                'En «Piezas que se liberan» deja el total del lote si todas son conformes, o escribe sólo las conformes.',
                'En «Inspector» debe quedar tu nombre.',
                'Si liberas todo: escribe comentarios si hace falta, firma y pulsa «Firmar y liberar N».',
                'Si una parte no cumple: escribe en «Motivo del rechazo (obligatorio)» qué falla y qué se debe corregir, firma y pulsa «Firmar: liberar N y rechazar M». Las rechazadas regresan a la última etapa.',
                'Si no se libera ninguna: escribe el motivo y pulsa «Rechazar el lote completo» (sin firma).',
                'Cuando lo liberado alcanza la cantidad de la OT, la OT pasa a «Liberada». Entregas recibe el aviso de piezas listas para nota de entrega.',
                'Si la falla puede repetirse o afecta piezas ya entregadas, registra la salida no conforme (PRD-F-05) y, si corresponde, una RAC (ISO-F-08).',
            ] },
        ],
        problems: [
            ['«Solo Calidad puede liberar o rechazar piezas.» o el panel dice «Solo personal de Calidad puede liberarlos o rechazarlos.»', 'Necesitas Calidad > «Liberar/Rechazar»; pídelo a Dirección.'],
            ['«Escribe el motivo del rechazo»', 'Al liberar menos piezas que el lote, el motivo es obligatorio.'],
            ['«Falta la firma de Calidad»', 'Firma antes de confirmar.'],
            ['«Este lote no está pendiente de Calidad»', 'Otro inspector ya lo decidió; recarga la página.'],
            NO_BUTTON,
        ],
        records: [
            'Por lote: piezas liberadas y rechazadas, fecha, inspector, firma, comentarios o motivo del rechazo.',
            '«Decisiones recientes» en Calidad y estado «Liberada» de la OT.',
            'PRD-F-01, PRD-F-04 y PRD-F-05 cuando aplique.',
        ],
        related: ['PRD-01', 'PRD-F-01', 'PRD-F-04', 'PRD-F-05', 'CAL-F-01', 'ISO-F-08', 'IT-PRD-02', 'IT-PRD-04', 'IT-SGC-01'],
    },

    // ─────────────────────────────────────────────────────────────── IT-PRD-04
    {
        code: 'IT-PRD-04',
        title: 'Notas de entrega, firma de recibido, garantías y reparaciones en el ERP',
        area: 'Producción y Logística', priority: 75,
        purpose: 'Describir cómo se entrega al cliente lo que liberó Calidad: nota de entrega total o parcial, embalaje, evidencia y firma de quien recibe; y cómo se abre una garantía o reparación.',
        scope: 'Aplica a todas las entregas de piezas liberadas por Calidad y a las garantías y reparaciones de OT ya liberadas o entregadas.',
        rolesNote: 'Hoy sólo Dirección (rol «master») tiene el permiso Entregas > Crear.',
        roles: [
            ['Crear la nota de entrega', 'Producción, automatización y entregas', 'Entregas > Crear'],
            ['Registrar embalaje y evidencia', 'Producción, automatización y entregas', 'Entregas > Ver'],
            ['Firmar de recibido', 'Quien recibe (cliente o transportista)', 'Firma en el equipo de SMAA'],
            ['Abrir garantía o reparación', 'Producción o Calidad', 'Fabricación > Crear OT, o Calidad > Liberar/Rechazar'],
        ],
        before: [
            'Sólo se entregan piezas liberadas por Calidad (IT-PRD-03). Revisa cantidad, identificación y embalaje (PRD-F-02).',
        ],
        steps: [
            { title: 'Crear la nota de entrega', items: [
                'Desde la OT, sección «Entregas», pulsa «Nota de entrega (N disponibles)»; o entra a Entregas > «Nueva entrega» y busca la OT.',
                'En «Piezas a entregar» deja el total o escribe una parte (entrega parcial; el resto queda para otra nota).',
                'Escribe «Observaciones» y, si aplica, «Datos de envío»: «Método de envío» (Recolección, Paquetería, Envío propio, Flete u Otro), «Paquetería / Carrier», «No. de guía» y «Dirección de envío».',
                'Pulsa «Crear nota de entrega». El folio es NE-… (las siguientes de la misma OT llevan -2, -3…).',
                'Imprime la nota con «PDF» (NOTA DE ENTREGA) y acompáñala con el material.',
            ] },
            { title: 'Embalaje, evidencia y firma de recibido', items: [
                'En Entregas, pestaña «Listo para embalaje», sube la «Foto del embalaje» y pulsa «Marcar como empacado».',
                'Al entregar, sube en «Evidencia de entrega» la foto de la factura o nota firmada y del paquete («Subir foto de factura / paquete»).',
                'Pulsa «Firmar entrega» y pide a quien recibe que firme en el recuadro; confirma con «Confirmar entrega». La entrega pasa a «Entregados» y el ERP envía el aviso de entrega confirmada.',
                'El ERP no guarda el nombre de quien recibe y el PDF imprime las líneas «Entrega» y «Recibe» en blanco: pide que escriba su nombre y firme también la nota impresa, y sube la foto como evidencia.',
            ] },
            { title: 'Garantías y reparaciones', items: [
                'Si el cliente reporta una falla de piezas ya liberadas o entregadas, abre la OT original y pulsa «Abrir garantía o reparación» (o entra a Fabricación > Garantías y usa «Reabrir como garantía / reparación»).',
                'Elige «Garantía» (defecto atribuible al trabajo de SMAA, sin costo) o «Reparación» (daño o desgaste; se cotiza aparte), escribe el «Motivo», las «Piezas», la «Prioridad» y las «Etapas que se repiten», y pulsa «Abrir garantía» o «Abrir reparación».',
                'El ERP crea una OT nueva ligada (folio original con -G1 o -R1) que sigue sus etapas, Calidad y entrega como cualquier OT. La OT original no cambia.',
                'Una garantía es una queja del cliente: regístrala también según MP-ISO-03 y evalúa si requiere RAC (ISO-F-08).',
            ] },
        ],
        problems: [
            ['«No hay piezas liberadas pendientes de entregar.»', 'Calidad aún no libera piezas de esa OT (IT-PRD-03).'],
            ['«Solo hay N pieza(s) liberadas por Calidad pendientes de entregar»', 'Entrega sólo lo liberado; el resto en otra nota.'],
            ['La OT no se puede cancelar porque tiene una entrega pendiente', 'Termina la entrega; el ERP no permite cancelar notas de entrega.'],
            ['«Solo se abre garantía o reparación de una OT con piezas liberadas o entregadas»', 'La OT aún no tiene piezas liberadas: atiende el problema dentro de la misma OT.'],
            NO_BUTTON,
        ],
        records: [
            'Nota de entrega NE-… con cantidades, envío y su PDF.',
            'Foto del embalaje, evidencia de entrega y firma de quien recibe.',
            'OT de garantía o reparación (-G… / -R…) ligada a la original.',
        ],
        related: ['PRD-01', 'PRD-F-02', 'PRD-F-03', 'MP-ISO-03', 'ISO-F-08', 'IT-PRD-03', 'IT-VTA-01', 'IT-SGC-01'],
    },

    // ─────────────────────────────────────────────────────────────── IT-COM-01
    {
        code: 'IT-COM-01',
        title: 'Alta de proveedores en el ERP',
        area: 'Compras', priority: 76,
        purpose: 'Describir cómo se da de alta y se mantiene un proveedor en el ERP con sus datos fiscales y su Constancia, y cómo se relaciona con la evaluación y aprobación de proveedores del SGC.',
        scope: 'Aplica a los proveedores de materiales, servicios y procesos externos que afectan al producto (COM-01). La evaluación y aprobación se documentan en GAD-F-03, GAD-F-04 y COM-F-03, fuera del catálogo del ERP.',
        rolesNote: MASTERS,
        roles: [
            ['Dar de alta un proveedor', 'Compras', 'Proveedores > Crear'],
            ['Editar datos', 'Compras', 'Proveedores > Editar'],
            ['Obsoletar o restaurar', 'Compras', 'Proveedores > Eliminar / Editar'],
            ['Evaluar y aprobar al proveedor', 'Compras y Calidad', 'Documentos (GAD-F-03, GAD-F-04, COM-F-03)'],
        ],
        before: [
            'Pide al proveedor su Constancia de Situación Fiscal vigente (PDF).',
            'Si el proveedor suministra material o procesos que afectan al producto, evalúalo antes de comprarle (GAD-F-03) y regístralo en la lista de proveedores aprobados (COM-F-03).',
        ],
        steps: [
            { title: 'Dar de alta al proveedor', items: [
                'Entra a Proveedores y pulsa «Agregar Proveedor». Se abre «Nuevo Proveedor».',
                'Primero, en «¿Tienes la Constancia de Situación Fiscal?», pulsa «Subir CSF (auto-rellenar)» y elige el PDF o foto de la Constancia. El ERP llena RFC, razón social, régimen, C.P., correo, teléfono y dirección («✓ Datos extraídos de la CSF…»).',
                'Revisa cada dato contra la Constancia y corrige lo necesario. Escribe el «Alias / nombre comercial» después de subir la Constancia (al leerla, el ERP borra los campos que no encontró).',
                'Si la Constancia no se pudo leer («No pude leer la CSF…»), el archivo se guarda igual: captura a mano «RFC *» (12 o 13 caracteres), «Razón Social *», «Régimen Fiscal», «C.P. Fiscal», «Email», «Teléfono» y «Dirección».',
                'Pulsa «Guardar». En la lista, la columna «Constancia» debe mostrar «Ver PDF».',
                'Los datos bancarios no se capturan en el ERP: van en GAD-F-03.',
            ] },
            { title: 'Mantener el catálogo', items: [
                'Para corregir datos pulsa el lápiz («Editar») en el renglón del proveedor, haz el cambio y pulsa «Actualizar».',
                'Un proveedor que ya no se usa se oculta con «Obsoletar» (no se borra; sus OC siguen ligadas) y se recupera con «Restaurar».',
                'Antes de dar de alta, busca por RFC o nombre para no duplicarlo. Si una factura XML trae un RFC que no existe, el ERP crea el proveedor automáticamente al registrar la compra (IT-COM-03): revisa después sus datos.',
                'Revisa el desempeño de los proveedores con GAD-F-04 según COM-01 y actualiza COM-F-03.',
            ] },
        ],
        problems: [
            ['«RFC must be at least 12 characters» / «RFC cannot exceed 13 characters»', 'El RFC lleva 12 caracteres (persona moral) o 13 (persona física).'],
            ['«Business Name is required»', 'Captura la razón social.'],
            ['El formulario no guarda y no dice por qué', 'Revisa que el correo tenga formato válido o déjalo vacío.'],
            ['«Ya existe un proveedor con el RFC …»', 'Usa el proveedor existente (revisa también los obsoletos).'],
            ['«Upload failed: …» al guardar', 'No se pudo subir la Constancia; revisa el archivo (PDF o imagen) y vuelve a intentar.'],
            GENERIC_ERROR,
            NO_BUTTON,
        ],
        records: [
            'Proveedor en el catálogo del ERP con su Constancia («Ver PDF»).',
            'GAD-F-03 (requisitos y datos bancarios), GAD-F-04 (evaluación) y COM-F-03 (proveedores aprobados).',
        ],
        related: ['COM-01', 'GAD-F-03', 'GAD-F-04', 'COM-F-03', 'DOC-GAD-01', 'IT-COM-02', 'IT-COM-03', 'IT-SGC-01'],
    },

    // ─────────────────────────────────────────────────────────────── IT-COM-02
    {
        code: 'IT-COM-02',
        title: 'Requisiciones y órdenes de compra en el ERP',
        area: 'Compras', priority: 77,
        purpose: 'Describir cómo se pide material con una requisición, cómo Compras genera la orden de compra (OC) en el ERP, la completa, la envía al proveedor y la recibe con factura.',
        scope: 'Aplica a las compras de materiales, consumibles, herramientas y servicios externos. La verificación de lo recibido se registra en COM-F-02 cuando el material afecta al producto (COM-01).',
        rolesNote: 'Cualquier empleado con Requisiciones > Crear o «Solicitar insumos» puede pedir material (hoy Ernesto Macías, Jorge Escárcega, Kimberly Madrid, Andrés Lechuga y Dirección). Convertir a compra, crear, editar y recibir OC: hoy sólo Dirección.',
        roles: [
            ['Pedir material (requisición)', 'Cualquier empleado', 'Requisiciones > Crear o Solicitar insumos'],
            ['Cancelar su requisición pendiente', 'Quien la pidió o Compras', 'Requisiciones > Convertir a compra'],
            ['Cerrar la requisición y crear la OC', 'Compras', 'Requisiciones > Convertir a compra'],
            ['Crear, completar y editar OC', 'Compras', 'Compras > Crear y Editar'],
            ['Recibir la OC', 'Compras o Almacén', 'Compras > Editar'],
            ['Obsoletar (cancelar) una OC', 'Compras', 'Compras > Eliminar'],
        ],
        before: [
            'Revisa que el proveedor esté dado de alta (IT-COM-01) y, si el material afecta al producto, que esté aprobado (COM-F-03).',
            'Para material de una OT, ten el folio de la OT y la especificación (material, medida, norma, certificado requerido).',
        ],
        steps: [
            { title: 'Pedir material con una requisición', items: [
                'Entra a Requisiciones y pulsa «Nueva requisición».',
                'En «Datos generales» elige la «Prioridad», la fecha en «Necesario para (opcional)» y, si lo sabes, el «Proveedor sugerido» (del catálogo o escrito).',
                'Escribe en «¿Para qué se requiere esta compra?» el uso; si es para una OT, escribe su folio (p. ej. «OT-00012 brida 4″»).',
                'En «Artículos a solicitar» pulsa «Agregar» por cada artículo y captura descripción completa (material, medida, especificación), cantidad, unidad y, si son para distintos usos, «¿Para qué se requiere este artículo?».',
                'Si tienes cotizaciones del proveedor, adjúntalas en «Adjuntar cotización».',
                'Pulsa «Crear requisición». El folio es REQ-AAAA-NNNN y queda «Pendiente». Compras recibe un aviso y tú otro cuando se compra o se cancela.',
            ] },
            { title: 'Convertir la requisición en compra', items: [
                'Compras abre la requisición pendiente (pestaña «Pendientes (todas)») y hace la compra con el proveedor.',
                'Con la factura en mano pulsa «Marcar como comprada». En «Cerrar compra» adjunta «Factura (PDF o imagen) *», la «Foto del material / factura (opcional)» y las «Notas finales (opcional)», y pulsa «Confirmar compra».',
                'El ERP crea la OC (folio PO…) en estado «Draft» con los artículos de la requisición y precios en cero. Si no encontró al proveedor lo avisa: hay que asignarlo en la OC.',
                'Abre la OC («Ver PO en módulo de Compras») y completa proveedor, precios y notas (sección siguiente). Lo mejor es aplicar la factura XML: llena artículos, precios e IVA exactos (IT-COM-03).',
            ] },
            { title: 'Crear una OC directa', items: [
                'Entra a Compras y pulsa «Nueva Orden de Compra».',
                'En «Proveedor *» busca por nombre, razón social o RFC. Adjunta la «Cotización del proveedor (opcional)»; después no se puede cambiar.',
                'En «Artículos de este proveedor» captura descripción, cantidad y «Precio Unit.» (activa «Precio incluye IVA: Sí» si el precio trae IVA) y, en cada línea, «Para qué se requiere / proyecto» con el folio de la OT cuando aplique.',
                'Escribe en «Notas (opcional)» condiciones de pago, fecha de entrega comprometida, certificados requeridos y referencia; el ERP no tiene campos para esos datos.',
                'Si compras a varios proveedores a la vez usa «Activar multicompra» (una OC por proveedor).',
                'Si ya tienes la factura, usa «¿Ya tienes la factura? Sube el XML y el PDF» (IT-COM-03). Pulsa «Crear Orden de Compra». El folio es PO… y queda en «Draft».',
                'Para enviarla, pulsa «PDF» en el renglón de la OC (se descarga «PO…_OrdenCompra.pdf»), mándala al proveedor y cambia el «Status» a «Sent». Cuando el proveedor confirma, cámbialo a «Approved». Escribe el «Motivo del cambio» y pulsa «Guardar».',
            ] },
            { title: 'Recibir la OC', items: [
                'Cuando llega el material, revisa cantidad, especificación, certificados y estado contra la OC y la requisición. Si afecta al producto, registra la verificación en COM-F-02.',
                'En la lista de Compras pulsa «Recibir», adjunta «Factura(s) (PDF, XML o imagen) *» y las «Fotos del material (opcional)», y pulsa «Finalizar recepción». La OC pasa a «Received».',
                'El ERP no registra recepciones parciales: si llega una parte, anótalo en «Notas» y recibe la OC cuando llegue todo.',
                'Si el material no cumple, no lo uses: identifícalo, avisa al proveedor y a Calidad y regístralo en COM-F-02.',
                'Para cancelar una OC usa «Obsoletar» (se oculta y se puede «Restaurar»; nada se borra).',
            ] },
        ],
        problems: [
            ['«Indica para qué se requiere la compra en general o en el artículo N.»', 'Escribe el uso general o el de cada artículo.'],
            ['«"…" debe tener cantidad mayor a 0.»', 'Corrige la cantidad del artículo.'],
            ['«La factura es obligatoria para cerrar la compra.»', 'Adjunta la factura en PDF o imagen (en este paso no se acepta XML; el XML se aplica después en la OC).'],
            ['La OC dice «Esta orden fue creada sin proveedor.»', 'Asigna el proveedor en «Proveedor *» y guarda.'],
            ['«Estás viendo esta orden en modo solo lectura…»', 'Necesitas Compras > Editar.'],
            ['«Adjunta al menos una factura (PDF, XML o imagen).»', 'Para recibir hay que subir la factura.'],
            ['«Solo se pueden cancelar requisiciones pendientes.»', 'Una requisición comprada o cancelada ya no cambia.'],
            GENERIC_ERROR,
            NO_BUTTON,
        ],
        records: [
            'Requisición REQ-… con artículos, uso, cotizaciones y estado.',
            'OC PO… con proveedor, artículos, precios, estado, archivos e historial de cambios, y su PDF.',
            'Factura y fotos de recepción; COM-F-02 cuando aplique.',
        ],
        related: ['COM-01', 'COM-F-01', 'COM-F-02', 'COM-F-03', 'IT-COM-01', 'IT-COM-03', 'IT-SGC-01'],
    },

    // ─────────────────────────────────────────────────────────────── IT-COM-03
    {
        code: 'IT-COM-03',
        title: 'Subir archivos y facturas en compras',
        area: 'Compras', priority: 78,
        purpose: 'Describir dónde y cómo se suben en el ERP las cotizaciones de proveedores, facturas (XML y PDF), fotos del material y otros documentos de una compra, y cómo se corrige una OC con su factura.',
        scope: 'Aplica a requisiciones y órdenes de compra. Los archivos de una OT (planos, STEP, WPS) se suben en la OT (IT-PRD-01).',
        rolesNote: 'Subir cotizaciones al pedir material: quien hace la requisición. Lo demás requiere Compras > Editar (hoy sólo Dirección).',
        roles: [
            ['Adjuntar cotización al pedir material', 'Quien hace la requisición', 'Requisiciones > Crear o Solicitar insumos'],
            ['Subir factura, fotos y documentos a la OC', 'Compras', 'Compras > Editar'],
            ['Corregir la OC con la factura XML', 'Compras', 'Compras > Editar'],
            ['Aprobar facturas de la «Bandeja IA»', 'Compras', 'Compras > Editar'],
        ],
        before: [
            'La factura de compra se sube siempre en XML (de ahí salen los datos) y, si se tiene, también su PDF.',
            'Nombra los archivos de forma reconocible (proveedor, folio y fecha).',
        ],
        steps: [
            { title: 'Dónde se sube cada archivo', items: [
                'Revisa en la tabla qué archivo va en cada lugar. Un archivo en el lugar equivocado no se lee (p. ej. un XML subido al recibir se guarda pero no actualiza la OC).',
            ],
            table: { title: 'Lugares para subir archivos', columns: ['Dónde', 'Botón o campo', 'Archivos', 'Límite'], rows: [
                ['Nueva requisición', '«Adjuntar cotización»', 'PDF, imagen, Word o Excel', '20 MB'],
                ['Requisición > «Cerrar compra»', '«Factura (PDF o imagen) *» y «Foto del material / factura (opcional)»', 'Factura: PDF o imagen (no XML). Foto: imagen', '20 MB'],
                ['Nueva OC', '«Cotización del proveedor (opcional)»', 'PDF o imagen; no se cambia después', '100 MB'],
                ['Nueva OC', '«¿Ya tienes la factura? Sube el XML y el PDF» > «Elegir XML y PDF»', 'XML y PDF', '50 MB'],
                ['OC > «Factura del proveedor»', '«Subir factura (XML y PDF)» o «Subir otra factura»', 'XML obligatorio y PDF opcional', '50 MB'],
                ['OC > «Archivos adjuntos»', 'Tipo «Factura (PDF, XML o foto)», «Foto del material» u «Otro documento» > «Agregar archivo(s)» > «Subir N archivo(s)»', 'PDF, XML, imagen, Word o Excel', '50 MB'],
                ['Lista de Compras > «Recibir»', '«Factura(s) (PDF, XML o imagen) *» y «Fotos del material (opcional)»', 'Factura: PDF, XML o imagen. Fotos: imagen', '50 MB'],
            ] } },
            { title: 'Subir la factura XML y corregir la OC', items: [
                'En la OC, sección «Factura del proveedor», pulsa «Subir factura (XML y PDF)» y elige el XML y el PDF juntos.',
                'El ERP lee el XML y muestra «Así quedaría la compra con la factura …»: cada línea con su valor anterior o «línea nueva», lo que «Se quitan de la compra» y «Total: $anterior > $nuevo».',
                'Revisa que el proveedor (RFC), los artículos, cantidades y el total correspondan a lo comprado, y que el receptor sea SMAA. Si hay diferencias con lo pedido, aclara con el proveedor antes de aceptar.',
                'Escribe el «Motivo» (p. ej. «precio final del proveedor») y pulsa «Corregir con la factura». Artículos, precios, IVA, total, UUID, folio, fecha y moneda quedan como en la factura, y el cambio queda en el historial. El «para qué» de cada línea se conserva.',
                'En una OC nueva con factura, los artículos y precios vienen del XML y no se editan; sólo se escribe para qué se requiere cada uno.',
                'Si el XML trae un RFC que no está en el catálogo, el ERP da de alta al proveedor al guardar («proveedor nuevo: se da de alta al guardar»). Revisa sus datos después (IT-COM-01).',
            ] },
            { title: 'Fotos, otros documentos y archivos equivocados', items: [
                'Para fotos del material, certificados de calidad del proveedor, comprobantes de pago u otros documentos usa «Archivos adjuntos», elige el tipo («Foto del material» u «Otro documento») y súbelos.',
                'Para quitar un archivo equivocado pulsa el bote de basura y confirma «¿Eliminar este adjunto?». Se borra definitivamente: sube primero el correcto y después elimina el equivocado.',
            ] },
            { title: 'Facturas que llegan por correo («Bandeja IA»)', items: [
                'Cada día el ERP revisa el correo de facturas del día anterior y pone las que encuentra en Compras > «Bandeja IA · Facturas detectadas», pestaña «Pendientes». El origen dice «CFDI» si leyó el XML o «IA nn%» si leyó sólo el PDF.',
                'Revisa cada factura: si es una compra de SMAA que no tiene OC, pulsa «Aprobar» (crea la OC ya en «Received»); si no corresponde, pulsa «Descartar». Las repetidas aparecen en «Duplicadas».',
                'Si la compra ya tiene OC, no la apruebes en la bandeja: descártala y sube la factura en esa OC para no duplicarla.',
            ] },
        ],
        problems: [
            ['«El archivo no es una factura electrónica (CFDI del SAT).» o «La factura no está timbrada…»', 'Pide al proveedor el XML timbrado correcto.'],
            ['«El XML es una nota de crédito…» / «un complemento de pago…»', 'Ese XML no es una factura de compra; súbelo como «Otro documento».'],
            ['«Esta factura ya está registrada en la compra PO…»', 'La factura ya está en otra OC; revisa esa OC y no la dupliques.'],
            ['«Falta el XML: de ahí salen los datos…»', 'Elige el XML junto con el PDF.'],
            ['Aviso en ámbar: factura en USD, retenciones o suma que no cuadra', 'No bloquea; revisa los importes con Administración antes de pagar.'],
            ['«"…" excede el límite de 50 MB.»', 'Reduce el archivo (p. ej. escanea a menor resolución).'],
            GENERIC_ERROR,
            NO_BUTTON,
        ],
        records: [
            'Archivos de cada OC en «Factura del proveedor» y «Archivos adjuntos»; historial de cambios con folio y UUID de la factura aplicada.',
            'Cotizaciones y facturas adjuntas a las requisiciones.',
            'Bandeja IA con las facturas aprobadas, descartadas y duplicadas.',
        ],
        related: ['COM-01', 'COM-F-02', 'IT-COM-01', 'IT-COM-02', 'IT-SGC-01'],
    },
];
