// Pruebas del lector de CFDI de compras (sin base de datos).
// Uso: npx tsx scripts/test-purchase-invoice.ts
import assert from 'node:assert/strict';
import { parseCFDI } from '../src/lib/cfdiParse';
import { matchInvoiceLines, readPurchaseInvoice } from '../src/lib/purchaseInvoice';

const NORMAL = `<?xml version="1.0" encoding="UTF-8"?>
<cfdi:Comprobante xmlns:cfdi="http://www.sat.gob.mx/cfd/4" xmlns:tfd="http://www.sat.gob.mx/TimbreFiscalDigital" Version="4.0" Serie="A" Folio="1234" Fecha="2026-11-28T10:15:00" SubTotal="1500.00" Moneda="MXN" Total="1740.00" TipoDeComprobante="I" Exportacion="01" MetodoPago="PPD" FormaPago="99" LugarExpedicion="31000">
  <cfdi:Emisor Rfc="ACE010101AB1" Nombre="ACEROS &amp; TORNILLOS DEL NORTE" RegimenFiscal="601"/>
  <cfdi:Receptor Rfc="SMA200101XYZ" Nombre="SMAA" DomicilioFiscalReceptor="31000" RegimenFiscalReceptor="601" UsoCFDI="G01"/>
  <cfdi:Conceptos>
    <cfdi:Concepto ClaveProdServ="31161500" NoIdentificacion="TOR-12" Cantidad="100" ClaveUnidad="H87" Unidad="Pieza" Descripcion="Tornillo hexagonal 1/2&quot; x 2&quot;" ValorUnitario="5.00" Importe="500.00" ObjetoImp="02">
      <cfdi:Impuestos><cfdi:Traslados><cfdi:Traslado Base="500.00" Impuesto="002" TipoFactor="Tasa" TasaOCuota="0.160000" Importe="80.00"/></cfdi:Traslados></cfdi:Impuestos>
    </cfdi:Concepto>
    <cfdi:Concepto ClaveProdServ="30102200" Cantidad="2" ClaveUnidad="KGM" Unidad="Kilogramo" Descripcion="Placa de acero A36 1/4" ValorUnitario="500.00" Importe="1000.00" ObjetoImp="02">
      <cfdi:Impuestos><cfdi:Traslados><cfdi:Traslado Base="1000.00" Impuesto="002" TipoFactor="Tasa" TasaOCuota="0.160000" Importe="160.00"/></cfdi:Traslados></cfdi:Impuestos>
    </cfdi:Concepto>
  </cfdi:Conceptos>
  <cfdi:Impuestos TotalImpuestosTrasladados="240.00"><cfdi:Traslados><cfdi:Traslado Base="1500.00" Impuesto="002" TipoFactor="Tasa" TasaOCuota="0.160000" Importe="240.00"/></cfdi:Traslados></cfdi:Impuestos>
  <cfdi:Complemento><tfd:TimbreFiscalDigital Version="1.1" UUID="1a2b3c4d-1111-2222-3333-444455556666" FechaTimbrado="2026-11-28T10:16:00"/></cfdi:Complemento>
</cfdi:Comprobante>`;

const DESCUENTO_RETENCION = `<cfdi:Comprobante xmlns:cfdi="http://www.sat.gob.mx/cfd/4" Version="4.0" Folio="77" Fecha="2026-11-30T23:30:00" SubTotal="10000.00" Descuento="1000.00" Moneda="MXN" Total="9360.00" TipoDeComprobante="I" MetodoPago="PUE">
  <cfdi:Emisor Rfc="PEMJ800101AB2" Nombre="JUAN PEREZ MARTINEZ" RegimenFiscal="626"/>
  <cfdi:Receptor Rfc="SMA200101XYZ" Nombre="SMAA" UsoCFDI="G03"/>
  <cfdi:Conceptos>
    <cfdi:Concepto Cantidad="1" Descripcion="Servicio de maquinado de flecha" ValorUnitario="10000.00" Importe="10000.00" Descuento="1000.00">
      <cfdi:Impuestos>
        <cfdi:Traslados><cfdi:Traslado Base="9000.00" Impuesto="002" TipoFactor="Tasa" TasaOCuota="0.160000" Importe="1440.00"/></cfdi:Traslados>
        <cfdi:Retenciones><cfdi:Retencion Base="9000.00" Impuesto="001" TipoFactor="Tasa" TasaOCuota="0.012500" Importe="112.50"/><cfdi:Retencion Base="9000.00" Impuesto="002" TipoFactor="Tasa" TasaOCuota="0.106667" Importe="960.00"/></cfdi:Retenciones>
      </cfdi:Impuestos>
    </cfdi:Concepto>
  </cfdi:Conceptos>
  <cfdi:Impuestos TotalImpuestosRetenidos="1072.50" TotalImpuestosTrasladados="1440.00">
    <cfdi:Retenciones><cfdi:Retencion Impuesto="001" Importe="112.50"/><cfdi:Retencion Impuesto="002" Importe="960.00"/></cfdi:Retenciones>
    <cfdi:Traslados><cfdi:Traslado Base="9000.00" Impuesto="002" TipoFactor="Tasa" TasaOCuota="0.160000" Importe="1440.00"/></cfdi:Traslados>
  </cfdi:Impuestos>
  <cfdi:Complemento><tfd:TimbreFiscalDigital xmlns:tfd="http://www.sat.gob.mx/TimbreFiscalDigital" UUID="AAAAAAAA-BBBB-CCCC-DDDD-EEEEEEEEEEEE"/></cfdi:Complemento>
</cfdi:Comprobante>`;

const USD = NORMAL.replace('Moneda="MXN"', 'Moneda="USD" TipoCambio="17.2500"').replace('1a2b3c4d', '9f9f9f9f');

const PAGO = `<cfdi:Comprobante xmlns:cfdi="http://www.sat.gob.mx/cfd/4" Version="4.0" SubTotal="0" Moneda="XXX" Total="0" TipoDeComprobante="P">
  <cfdi:Emisor Rfc="ACE010101AB1" Nombre="ACEROS"/><cfdi:Receptor Rfc="SMA200101XYZ" Nombre="SMAA"/>
  <cfdi:Conceptos><cfdi:Concepto Cantidad="1" Descripcion="Pago" ValorUnitario="0" Importe="0"/></cfdi:Conceptos>
  <cfdi:Complemento><pago20:Pagos><pago20:Pago><pago20:ImpuestosP><pago20:TrasladosP><pago20:TrasladoP ImpuestoP="002" ImporteP="240.00"/></pago20:TrasladosP></pago20:ImpuestosP></pago20:Pago></pago20:Pagos>
  <tfd:TimbreFiscalDigital UUID="12345678-0000-0000-0000-000000000000"/></cfdi:Complemento>
</cfdi:Comprobante>`;

// 1) Factura normal: el IVA ya no se cuenta dos veces.
const raw = parseCFDI(NORMAL);
assert.equal(raw.iva, 240, 'IVA global sin duplicar');
const n = readPurchaseInvoice(NORMAL);
assert.equal(n.uuid, '1A2B3C4D-1111-2222-3333-444455556666');
assert.equal(n.folio, 'A-1234');
assert.equal(n.supplierName, 'ACEROS & TORNILLOS DEL NORTE');
assert.equal(n.lines[0].description, 'Tornillo hexagonal 1/2" x 2"');
assert.deepEqual([n.subtotal, n.vat, n.total], [1500, 240, 1740]);
assert.equal(n.lines[1].unit_price, 500);
assert.equal(n.paymentMethod, 'PPD');
assert.equal(n.date, '2026-11-28T16:15:00.000Z', 'fecha como hora del centro de México');
assert.equal(n.warnings.length, 0);
console.log('✓ factura normal', JSON.stringify({ subtotal: n.subtotal, iva: n.vat, total: n.total, lineas: n.lines.length }));

// 2) Descuento y retenciones.
const d = readPurchaseInvoice(DESCUENTO_RETENCION);
assert.deepEqual([d.subtotal, d.vat, d.retentions, d.total], [9000, 1440, 1072.5, 9360]);
assert.deepEqual([d.lines[0].line_total, d.lines[0].unit_price], [9000, 9000]);
assert.equal(d.folio, '77');
assert.ok(d.warnings.some((w) => w.includes('retenciones')));
assert.equal(d.date, '2026-12-01T05:30:00.000Z', '23:30 del 30-nov sigue siendo 30-nov en México');
console.log('✓ descuento y retenciones', JSON.stringify({ subtotal: d.subtotal, iva: d.vat, ret: d.retentions, total: d.total }));

// 3) Dólares.
const u = readPurchaseInvoice(USD);
assert.equal(u.currency, 'USD');
assert.equal(u.exchangeRate, 17.25);
assert.ok(u.warnings.some((w) => w.includes('USD')));
console.log('✓ factura en USD con aviso');

// 4) Complemento de pago rechazado.
assert.throws(() => readPurchaseInvoice(PAGO), /complemento de pago/);
assert.throws(() => readPurchaseInvoice('<xml>hola</xml>'), /no es una factura/);
assert.throws(() => readPurchaseInvoice(NORMAL.replace(/<tfd:TimbreFiscalDigital[^>]*\/>/, '')), /UUID/);
console.log('✓ rechaza pagos, XML que no es CFDI y facturas sin timbrar');

// 5) Destino de cada artículo.
const lines = n.lines;
let m = matchInvoiceLines([
    { id: 'a', description: 'Placa acero A36 de 1/4', quantity: 2, notes: 'Proyecto Bridas' },
    { id: 'b', description: 'Tornillos hex 1/2 x 2', quantity: 100, notes: 'Mantenimiento' },
], lines);
assert.deepEqual(m.map((x) => [x.itemId, x.notes]), [['b', 'Mantenimiento'], ['a', 'Proyecto Bridas']]);
console.log('✓ empareja por descripción y conserva el destino de cada artículo');

m = matchInvoiceLines([{ id: 'a', description: 'Material varios', quantity: 1, notes: 'OT-00031 Flechas' }], lines);
assert.deepEqual(m.map((x) => [x.itemId, x.notes]), [[null, 'OT-00031 Flechas'], [null, 'OT-00031 Flechas']]);
console.log('✓ un solo destino en la compra: lo heredan las líneas nuevas');

m = matchInvoiceLines([
    { id: 'a', description: 'Uno', quantity: 1, notes: 'P1' },
    { id: 'b', description: 'Dos', quantity: 1, notes: 'P2' },
], lines);
assert.deepEqual(m.map((x) => [x.itemId, x.notes]), [['a', 'P1'], ['b', 'P2']]);
console.log('✓ mismas líneas sin parecido: por posición');

m = matchInvoiceLines([{ id: '0', description: '', quantity: 1, notes: null }], lines);
assert.deepEqual(m.map((x) => [x.itemId, x.notes]), [[null, null], [null, null]]);
console.log('✓ formulario vacío: líneas nuevas sin destino');
console.log('\nTodas las pruebas pasaron.');
