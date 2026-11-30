-- =====================================================
-- COMPRAS: DATOS DE LA FACTURA DEL PROVEEDOR (CFDI)
--
-- Al subir el XML de la factura, la compra toma proveedor, artículos y
-- totales de la factura real. Además del UUID, la fecha y el XML que ya
-- guardaba, ahora guarda el folio, la moneda y el tipo de cambio.
--
-- Los adjuntos de la compra (facturas, evidencia, otros) entran a la
-- bitácora de la compra, junto con los cambios que hace la factura.
-- =====================================================

BEGIN;

ALTER TABLE public.purchase_orders
    ADD COLUMN IF NOT EXISTS invoice_folio text,
    ADD COLUMN IF NOT EXISTS invoice_currency text,
    ADD COLUMN IF NOT EXISTS invoice_exchange_rate numeric;

SELECT public.smaa_attach_audit('purchase_order_attachments', 'purchase_orders', 'purchase_order_id');

COMMIT;
