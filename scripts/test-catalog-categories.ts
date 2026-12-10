/** Categorías del catálogo de Control de Documentos (src/lib/documents/catalogCategories.ts). */
import assert from 'node:assert/strict';
import { documentCategories, processOfCode, recordCategories, recordSummary } from '../src/lib/documents/catalogCategories';

const doc = (folio: string, digital_kind: string) => documentCategories({ folio, digital_kind });

// Qué es cada documento.
assert.deepEqual(doc('MAN-SGC-01', 'document'), ['sgc']);
assert.deepEqual(doc('ISO-P-02', 'document'), ['sgc']);
assert.deepEqual(doc('MP-ISO-04', 'process_map'), ['sgc']);
assert.deepEqual(doc('POL-ISO-01', 'document'), ['sgc', 'direccion']);
assert.deepEqual(doc('PRD-01', 'document'), ['sgc', 'produccion']);
assert.deepEqual(doc('PRD-F-04', 'form'), ['formatos', 'produccion']);
assert.deepEqual(doc('ISO-F-01', 'register'), ['formatos']);
assert.deepEqual(doc('IT-RHU-01', 'document'), ['instrucciones', 'rh']);
assert.deepEqual(doc('IT-PRD-01', 'document'), ['instrucciones', 'produccion']);
assert.deepEqual(doc('IT-COM-02', 'document'), ['instrucciones', 'compras']);
assert.deepEqual(doc('IT-VTA-01', 'document'), ['instrucciones', 'ventas']);
// DOC-DIR-01 y DOC-ISO-01 son del tipo «Instrucción» pero no son instrucciones de trabajo.
assert.deepEqual(doc('DOC-DIR-01', 'document'), ['sgc', 'direccion']);
assert.deepEqual(doc('DOC-ISO-01', 'document'), ['sgc', 'auditorias']);

// Proceso por código.
const processes: [string, string | null][] = [
    ['ISO-F-08', 'acciones'], ['ISO-F-18', 'acciones'], ['ISO-P-04', 'acciones'],
    ['ISO-F-09', 'auditorias'], ['ISO-F-17', 'auditorias'], ['PGR-ISO-01', 'auditorias'], ['ISO-P-03', 'auditorias'],
    ['ISO-P-01', 'direccion'], ['PGR-ISO-02', 'direccion'], ['ISO-F-19', 'direccion'], ['ISO-F-20', 'direccion'],
    ['COM-01', 'compras'], ['COM-F-03', 'compras'], ['GAD-F-03', 'compras'], ['GAD-F-04', 'compras'], ['DOC-GAD-01', 'compras'],
    ['VTA-F-01', 'ventas'], ['CAL-F-01', 'produccion'], ['ALM-F-01', 'produccion'],
    ['RHU-F-03', 'rh'], ['DOC-RHU-02', 'rh'],
    ['GAD-01', 'administracion'], ['GAD-F-01', 'administracion'], ['DOC-GAD-02', 'administracion'], ['MANADM', 'administracion'], ['MP-GAD-01', 'administracion'],
    ['ISO-F-02', null], ['ISO-F-21', null], ['SGC-MC-01', null], ['ISO-F-1', null], ['COMPRAS', null],
];
for (const [code, expected] of processes) assert.equal(processOfCode(code), expected, code);

// Registros: siempre «registros»; las capturas de ISO-F-21 también son minutas.
assert.deepEqual(recordCategories('ISO-F-21'), ['registros', 'minutas']);
assert.deepEqual(recordCategories('ISO-F-08'), ['registros', 'acciones']);
assert.deepEqual(recordCategories('PGR-ISO-01'), ['registros', 'auditorias']);
assert.deepEqual(recordCategories('PRD-F-01'), ['registros', 'produccion']);

// Resumen de la captura.
assert.equal(recordSummary({ tema: 'Capacitación en el ERP', fecha: '2026-12-10' }), 'Capacitación en el ERP');
assert.equal(recordSummary({ 'numero-rac': 'RAC-2026-01', proceso: 'Ventas', area: 'x' }), 'RAC-2026-01 · Ventas');
assert.equal(recordSummary({ 'numero-auditoria': 'AI-2026-01', 'proceso-area': 'Compras' }), 'AI-2026-01 · Compras');
assert.equal(recordSummary({ programa: [] }), '');
assert.equal(recordSummary(null), '');
assert.equal(recordSummary({ tema: 'x'.repeat(300) }).length, 158);

console.log('test-catalog-categories: ok');
