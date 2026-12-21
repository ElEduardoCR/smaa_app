// Ejecutar con node --import tsx scripts/test-quotation-receivable.tsx
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ReceivableBadge, { type ReceivableLink } from "../src/app/sales/ReceivableBadge";

function label(receivable?: ReceivableLink) {
    return renderToStaticMarkup(<ReceivableBadge receivable={receivable} />).replace(/<[^>]+>/g, "");
}

assert.equal(label(undefined), "Sin verificar");
assert.equal(label(null), "Sin enviar");
assert.equal(label([]), "Sin enviar");
for (const status of ["pending", "partial", "paid"]) {
    const invoice = { status, is_active: true };
    assert.equal(label([invoice]), "Enviada a CxC");
    assert.equal(label(invoice), "Enviada a CxC");
}
assert.equal(label([{ status: "cancelled", is_active: true }]), "Enviada a CxC · cancelada");
assert.equal(label([{ status: "pending", is_active: false }]), "Enviada a CxC · inactiva");
console.log("PASS: indicador de envío de cotizaciones a cuentas por cobrar.");
