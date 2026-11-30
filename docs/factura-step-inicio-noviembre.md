# Factura en compras, visor STEP e inicio — 30 de noviembre de 2026

Rama `feat/factura-step-inicio`, sobre `main` (`bae452f`, lo publicado el 24 de noviembre).

## 1. Compras: factura del proveedor (XML y PDF)

- **Alta con factura** (Compras → Nueva): en cada proveedor hay «¿Ya tienes la factura? Sube el XML y el PDF». Con el XML se llenan solos el proveedor (por RFC; si no existe, se da de alta al guardar), los artículos, el IVA y el total. Los artículos de la factura no se editan; sí se escribe para qué se requiere cada uno. Lo que ya se hubiera escrito en «para qué se requiere» pasa a la línea que corresponde.
- **Factura después** (detalle de la compra → «Factura del proveedor»): al subir el XML se muestra cómo quedaría la compra (proveedor, líneas, destino de cada una, total antes → después) y con «Corregir con la factura» se aplica. No cambian el estado, las notas, la requisición ni el grupo de la compra; cada artículo conserva su destino (se empareja por descripción, por posición si la factura trae las mismas líneas, y si toda la compra iba a un solo destino lo heredan las líneas nuevas). Subir un XML como «Factura» en «Agregar archivo(s)» lleva al mismo flujo.
- El servidor vuelve a leer el XML desde Storage: lo que se guarda sale de la factura, no del formulario. Rechaza XML que no son CFDI, sin timbrar, notas de crédito, complementos de pago y facturas ya registradas en otra compra (avisa cuál).
- La compra guarda UUID, folio, fecha, moneda y tipo de cambio de la factura; los totales son los de la factura (su IVA real y las retenciones). Si después sólo se edita el destino de un artículo, esos totales se conservan.
- **Historial**: la corrección queda con el motivo «Corrección con la factura A-123 (UUID …)» y el motivo opcional del usuario; el alta, con «Datos tomados de la factura …». Los adjuntos de la compra (facturas, fotos, otros) también entran al historial.
- El lector de CFDI (`src/lib/cfdiParse.ts`) contaba el IVA dos veces (el de cada partida y el resumen) y no decodificaba `&amp;`, `&quot;`… Ya no; también lee descuentos, retenciones, moneda y método de pago. Lo usan también la bandeja de facturas por correo y la carga de facturas emitidas.

## 2. Visor STEP de fabricación

Se trababa porque la OT abría sola el primer PDF o STEP, el STEP se leía con OpenCascade en el hilo de la pantalla (varios segundos congelada), cada modelo se procesaba dos veces (y otra vez al tocar «auto-rotar» o «pantalla completa»), al cerrarlo se volvía a abrir, y la escena se dibujaba sin parar con sombras y un ambiente HDR descargado de internet.

Ahora la OT sólo abre sola el PDF vigente; el STEP se carga cuando el usuario lo elige. La lectura va en un Web Worker (`public/occt-worker.js`, con `occt-import-js.js` y su `.wasm` 0.0.23 copiados de `node_modules`) que junta todo en una sola malla; reabrir el mismo modelo es inmediato y el lienzo sólo se redibuja al moverlo. Con un STEP real de 9.5 MB (93,502 triángulos) la página no tuvo ninguna tarea de más de 0.15 s mientras se procesaba.

## 3. Inicio: política de calidad, misión y visión

El inicio ya no repite los módulos del menú: muestra la política de calidad (sección «Política de calidad de SMAA…» de `POL-ISO-01`) y la misión y visión (sección 2 de `PGR-ISO-02`), leídas en vivo de esos documentos: si se revisan o aprueban, el inicio cambia solo. Se muestran a todo el personal aunque no tenga permiso de Documentos; el enlace «Ver documento» sólo a quien sí lo tiene. Las cifras rápidas quedan abajo como «Resumen».

## Mensajes de error en producción

En producción, un `throw` dentro de una acción del servidor llega al navegador sin su texto («An error occurred in the Server Components render…»). Las acciones nuevas de compras devuelven `{ error }` y la pantalla lo muestra tal cual. El resto de la app sigue con el patrón anterior.

## Publicación

La migración va **antes** de publicar el código (el código nuevo escribe las columnas nuevas); es compatible con la versión actual:

```sh
npx tsx scripts/apply-migration.ts 20261130120000_purchase_invoice_data.sql
```

Agrega `invoice_folio`, `invoice_currency` e `invoice_exchange_rate` a `purchase_orders` y conecta la bitácora a `purchase_order_attachments`.

## Verificación

- `npx tsx scripts/test-purchase-invoice.ts`: factura normal (IVA sin duplicar, entidades, fecha), descuento y retenciones, dólares, rechazo de pagos / XML no CFDI / sin timbre, y emparejamiento de destinos.
- Base local con todas las migraciones y en el navegador: alta con factura (proveedor nuevo, línea exenta, destino por línea, archivos en la carpeta de la compra, historial con motivo), corrección de una compra existente (vista previa, destinos conservados, historial), factura repetida rechazada (también en la compilación de producción, con el texto del aviso) y limpieza de archivos rechazados; visor STEP (no se abre solo, sin bloqueos, sin reprocesar, se queda cerrado, reabre de caché); inicio en tema claro y oscuro.
- `npx tsc --noEmit` y `next build` con Turbopack.
