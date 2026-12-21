import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { strFromU8, unzipSync } from "fflate";
import * as XLSX from "xlsx";

// Contrato del recurso público con el generador. Las celdas variables deben
// estar vacías, tener estilo y conservar sus coordenadas en la plantilla.
const bytes = readFileSync("public/templates/isicsa.xlsx");
const workbook = XLSX.read(bytes, { type: "array" });
const files = unzipSync(bytes);
const xml = strFromU8(files["xl/worksheets/sheet1.xml"]);
const book = strFromU8(files["xl/workbook.xml"]);
const sheet = workbook.Sheets[workbook.SheetNames[0]];
assert.deepEqual(workbook.SheetNames, ["COTIZACION  (2)", "MATERIALES"]);
assert.equal(workbook.Workbook?.Sheets?.[1].Hidden, 1);
assert.match(book, /\$A\$1:\$G\$58/);
assert.doesNotMatch(book, /#REF!|absPath/);
assert.equal(Object.keys(files).filter(path => path.startsWith("xl/media/")).length, 1);
assert.ok(files["xl/drawings/drawing1.xml"]);
assert.match(xml, /<x:row r="19"/);
assert.match(xml, /<x:mergeCell ref="D8:G8"/);
assert.match(xml, /<x:pageSetup [^>]*fitToWidth="1"/);
for (const ref of ["C8", "D8", "C9", "C10", "G10", "D12", "G12", "C15",
    "B19", "C19", "D19", "E19", "F19", "G19", "G42", "C44", "C49", "C51", "C52", "C58"]) {
    assert.equal(sheet[ref]?.v, undefined, ref);
    assert.match(xml, new RegExp(`<x:c r="${ref}" s="[0-9]+" */>`), ref);
}
assert.equal(XLSX.utils.sheet_to_json(sheet, { range: "B19:G41", header: 1, blankrows: false }).length, 0);
console.log("PASS: plantilla ISICSA sin datos de ejemplo y con formato de impresión.");
