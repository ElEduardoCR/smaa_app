'use server';

import { randomUUID } from 'crypto';
import { revalidatePath } from 'next/cache';
import { supabase } from '@/lib/supabase';
import { getActorSupabase, getServerSupabase } from '@/lib/supabaseServer';
import { getSession } from '@/lib/session';
import { can } from '@/lib/permissions';
import { fileExtension, safeStorageName } from '@/lib/storageNames';
import { storageErrorMessage } from '@/lib/storageErrors';
import { calculatePriceTotals, priceLine } from '@/lib/pricing';
import { matchInvoiceLines, readPurchaseInvoice, type PurchaseInvoice } from '@/lib/purchaseInvoice';

async function requireSession() {
    const s = await getSession();
    if (!s) throw new Error('No autenticado.');
    return s;
}

const ACTION_LABEL = { view: 'ver', create: 'crear', edit: 'editar', delete: 'eliminar' } as const;

async function requireCan(action: 'view' | 'create' | 'edit' | 'delete') {
    const s = await requireSession();
    if (!can(s.role, s.permissions, 'purchases', action) && s.role !== 'master') {
        throw new Error(`No tienes permisos para ${ACTION_LABEL[action]} compras.`);
    }
    return s;
}

/**
 * Error que la pantalla debe mostrar tal cual. En producción, un `throw` dentro
 * de una acción llega al navegador sin su texto (React lo reemplaza por un
 * mensaje genérico), así que estas acciones devuelven `{ error }` y la
 * pantalla lo vuelve a lanzar del lado del navegador.
 */
export type ActionError = { error: string };

function actionError(err: unknown): ActionError {
    return { error: err instanceof Error && err.message ? err.message : 'Ocurrió un error inesperado.' };
}

// =============================================================================
// Crear PO (también usado para el alta manual desde el form en /purchases/new)
// =============================================================================
export type CreatePOInput = {
    supplier_id: string | null;
    subtotal: number;
    vat_total: number;
    total: number;
    supplier_quote_url?: string | null;
    notes?: string | null;
    items: Array<{ description: string; quantity: number; unit_price: number; line_total: number; notes?: string | null }>;
    purchase_group_id?: string | null;
    /** Factura ya subida con createPurchaseInvoiceUploadAction: de ella salen proveedor, artículos y totales. */
    invoice?: PurchaseInvoiceInput | null;
};

export async function createPurchaseOrderAction(input: CreatePOInput) {
    try { return await createPurchaseOrder(input); } catch (err) { return actionError(err); }
}

async function createPurchaseOrder(input: CreatePOInput) {
    const session = await requireCan('create');
    if (input.invoice) {
        const created = await createInvoicePurchase(session, {
            notes: input.notes,
            supplier_quote_url: input.supplier_quote_url,
            purchase_group_id: input.purchase_group_id,
        }, input.invoice);
        revalidatePath('/purchases');
        return created;
    }
    const db = getActorSupabase(session.employeeId);
    if (!input.items || input.items.length === 0) {
        throw new Error('Agrega al menos un artículo.');
    }
    for (const it of input.items) {
        if (!it.description?.trim()) throw new Error('Cada artículo debe tener descripción.');
        if (!Number.isFinite(it.quantity) || it.quantity <= 0) throw new Error('La cantidad debe ser mayor a 0.');
        if (!Number.isFinite(it.unit_price) || it.unit_price < 0) throw new Error('El precio unitario no puede ser negativo.');
    }
    if (input.supplier_id) {
        const { data: sup } = await db.from('suppliers').select('id').eq('id', input.supplier_id).maybeSingle();
        if (!sup) throw new Error('El proveedor seleccionado no existe.');
    }

    const totals = calculatePriceTotals(input.items);
    const { data: po, error: poErr } = await db
        .from('purchase_orders')
        .insert({
            supplier_id: input.supplier_id,
            status: 'Draft',
            subtotal: totals.subtotal,
            vat_total: totals.vat,
            total: totals.total,
            supplier_quote_url: input.supplier_quote_url?.trim() || null,
            notes: input.notes?.trim() || null,
            purchase_group_id: input.purchase_group_id ?? null,
        })
        .select('id, po_number')
        .single();
    if (poErr) throw new Error('Error al crear PO: ' + poErr.message);

    const items = input.items.map((it) => ({
        purchase_order_id: po.id,
        description: it.description.trim(),
        quantity: it.quantity,
        unit_price: it.unit_price,
        line_total: priceLine(it).subtotal,
        notes: it.notes?.trim() || null,
    }));
    const { error: itemsErr } = await db.from('purchase_order_items').insert(items);
    if (itemsErr) throw new Error('Error al crear items: ' + itemsErr.message);

    revalidatePath('/purchases');
    return { id: po.id, po_number: po.po_number };
}

// =============================================================================
// MULTICOMPRA: crear N POs en una sola transacción, una por proveedor,
// todas compartiendo un mismo `purchase_group_id`.
//
// Cada grupo debe tener al menos 1 item con descripción y cantidad > 0.
// Si una sola falla, hacemos rollback conceptual borrando las POs creadas.
// =============================================================================
export type MultiPurchaseGroupInput = {
    supplier_id: string | null;
    items: Array<{ description: string; quantity: number; unit_price: number; line_total: number; notes?: string | null }>;
    supplier_quote_url?: string | null;
    /** Con factura, el proveedor y los artículos salen del XML. */
    invoice?: PurchaseInvoiceInput | null;
};

export type CreateMultiPOInput = {
    notes?: string | null;
    groups: MultiPurchaseGroupInput[];
};

export async function createMultiPurchaseOrderAction(input: CreateMultiPOInput) {
    try { return await createMultiPurchaseOrder(input); } catch (err) { return actionError(err); }
}

async function createMultiPurchaseOrder(input: CreateMultiPOInput) {
    const session = await requireCan('create');
    const db = getActorSupabase(session.employeeId);

    if (!input.groups || input.groups.length < 2) {
        throw new Error('La multicompra requiere al menos 2 proveedores.');
    }

    // Validación por grupo
    for (let g = 0; g < input.groups.length; g++) {
        const group = input.groups[g];
        if (group.invoice) continue;
        if (!group.supplier_id) throw new Error(`Grupo ${g + 1}: selecciona un proveedor.`);
        if (!group.items || group.items.length === 0) {
            throw new Error(`Grupo ${g + 1}: agrega al menos un artículo.`);
        }
        for (const it of group.items) {
            if (!it.description?.trim()) throw new Error(`Grupo ${g + 1}: cada artículo debe tener descripción.`);
            if (!Number.isFinite(it.quantity) || it.quantity <= 0) throw new Error(`Grupo ${g + 1}: la cantidad debe ser mayor a 0.`);
            if (!Number.isFinite(it.unit_price) || it.unit_price < 0) throw new Error(`Grupo ${g + 1}: el precio unitario no puede ser negativo.`);
        }
        // Validar proveedor
        const { data: sup } = await db.from('suppliers').select('id').eq('id', group.supplier_id).maybeSingle();
        if (!sup) throw new Error(`Grupo ${g + 1}: el proveedor seleccionado no existe.`);
    }

    // Un único UUID para el grupo (Postgres lo genera en la primera PO y lo
    // propagamos a las siguientes). En la primera usamos gen_random_uuid()
    // explícitamente para tener un valor conocido desde el cliente.
    const groupId = (await import('crypto')).randomUUID();

    const createdPOs: { id: string; po_number: string; supplier_id: string; subtotal: number; vat_total: number; total: number }[] = [];

    try {
        for (const group of input.groups) {
            if (group.invoice) {
                const created = await createInvoicePurchase(session, {
                    notes: input.notes,
                    supplier_quote_url: group.supplier_quote_url,
                    purchase_group_id: groupId,
                }, group.invoice);
                createdPOs.push({
                    id: created.id, po_number: created.po_number, supplier_id: created.supplier_id,
                    subtotal: created.subtotal, vat_total: created.vat_total, total: created.total,
                });
                continue;
            }
            const { subtotal, vat: vat_total, total } = calculatePriceTotals(group.items);

            const { data: po, error: poErr } = await db
                .from('purchase_orders')
                .insert({
                    supplier_id: group.supplier_id,
                    status: 'Draft',
                    subtotal,
                    vat_total,
                    total,
                    supplier_quote_url: group.supplier_quote_url?.trim() || null,
                    notes: input.notes?.trim() || null,
                    purchase_group_id: groupId,
                })
                .select('id, po_number')
                .single();

            if (poErr) throw new Error(`Error creando PO del grupo: ${poErr.message}`);

            const items = group.items.map((it) => ({
                purchase_order_id: po.id,
                description: it.description.trim(),
                quantity: it.quantity,
                unit_price: it.unit_price,
                line_total: priceLine(it).subtotal,
                notes: it.notes?.trim() || null,
            }));
            const { error: itemsErr } = await db.from('purchase_order_items').insert(items);
            if (itemsErr) throw new Error('Error creando items: ' + itemsErr.message);

            createdPOs.push({
                id: po.id,
                po_number: po.po_number,
                supplier_id: group.supplier_id!,
                subtotal,
                vat_total,
                total,
            });
        }
    } catch (err) {
        // Rollback: borrar las POs que sí se crearon. Si esto también
        // falla, las POs huérfanas quedan — admin las limpia con el
        // botón "Obsoletar" (que ya existe en la lista).
        for (const p of createdPOs) {
            await db.from('purchase_orders').delete().eq('id', p.id);
        }
        throw err;
    }

    revalidatePath('/purchases');

    return {
        purchase_group_id: groupId,
        pos: createdPOs,
    };
}

// =============================================================================
// Update PO (usado por la página de edición /purchases/[id])
// =============================================================================
export type UpdatePOInput = {
    id: string;
    supplier_id: string | null;
    status: 'Draft' | 'Sent' | 'Approved' | 'Received';
    notes?: string | null;
    /** Queda en la bitácora junto con el cambio. */
    reason?: string | null;
    /** `id` de los artículos existentes: se actualizan en su lugar para que el historial muestre qué cambió. */
    items: Array<{ id?: string | null; description: string; quantity: number; unit_price: number; line_total: number; notes?: string | null }>;
};

export async function updatePurchaseOrderAction(input: UpdatePOInput) {
    const session = await requireCan('edit');
    const db = getActorSupabase(session.employeeId, input.reason);
    if (!input.id) throw new Error('Falta el ID de la PO.');
    if (!input.items || input.items.length === 0) {
        throw new Error('Agrega al menos un artículo con descripción.');
    }
    if (input.supplier_id) {
        const { data: sup } = await db.from('suppliers').select('id').eq('id', input.supplier_id).maybeSingle();
        if (!sup) throw new Error('El proveedor seleccionado no existe.');
    }

    for (const item of input.items) {
        if (!item.description?.trim()) throw new Error('Cada artículo debe tener descripción.');
        if (!Number.isFinite(item.quantity) || item.quantity <= 0) throw new Error('La cantidad debe ser mayor a 0.');
        if (!Number.isFinite(item.unit_price) || item.unit_price < 0) throw new Error('El precio unitario debe ser un número no negativo.');
    }
    // Recalcular en el servidor a partir del precio sin IVA.
    const computed = calculatePriceTotals(input.items);
    const { data: current, error: currentErr } = await db.from('purchase_orders')
        .select('invoice_uuid, subtotal, vat_total, total').eq('id', input.id).maybeSingle();
    if (currentErr || !current) throw new Error('La orden de compra no existe.');
    const { data: existing, error: existingErr } = await db.from('purchase_order_items')
        .select('id, quantity, unit_price').eq('purchase_order_id', input.id);
    if (existingErr) throw new Error('Error al leer artículos: ' + existingErr.message);
    const existingById = new Map((existing || []).map((row) => [row.id as string, row]));
    // Con factura, si no cambian cantidades ni precios (p. ej. sólo el destino),
    // se conservan los importes de la factura: su IVA puede no ser 16 % y el
    // total ya descuenta retenciones.
    const keepInvoiceAmounts = !!current.invoice_uuid && input.items.length === existingById.size
        && input.items.every((it) => {
            const row = it.id ? existingById.get(it.id) : undefined;
            return !!row && Math.abs(Number(row.quantity) - it.quantity) < 1e-9 && Math.abs(Number(row.unit_price) - it.unit_price) < 1e-6;
        });
    const subtotal = keepInvoiceAmounts ? Number(current.subtotal) : computed.subtotal;
    const vat_total = keepInvoiceAmounts ? Number(current.vat_total) : computed.vat;
    const total = keepInvoiceAmounts ? Number(current.total) : computed.total;

    // 1. Update header
    const { error: poErr } = await db
        .from('purchase_orders')
        .update({
            supplier_id: input.supplier_id,
            status: input.status,
            subtotal,
            vat_total,
            total,
            notes: input.notes?.trim() || null,
            updated_at: new Date().toISOString(),
        })
        .eq('id', input.id);
    if (poErr) throw new Error('Error al actualizar PO: ' + poErr.message);

    // 2. Artículos: actualizar los existentes, agregar los nuevos y quitar los que ya no están.
    const existingIds = new Set(existingById.keys());
    const keep = new Set<string>();
    for (const it of input.items) {
        const row = {
            description: it.description.trim(),
            quantity: it.quantity,
            unit_price: it.unit_price,
            notes: it.notes?.trim() || null,
        };
        if (it.id && existingIds.has(it.id)) {
            keep.add(it.id);
            // Con los importes de la factura, el de cada línea tampoco se recalcula.
            const patch = keepInvoiceAmounts ? row : { ...row, line_total: priceLine(it).subtotal };
            const { error } = await db.from('purchase_order_items').update(patch).eq('id', it.id);
            if (error) throw new Error('Error al guardar artículos: ' + error.message);
        } else {
            const { error } = await db.from('purchase_order_items').insert({ ...row, line_total: priceLine(it).subtotal, purchase_order_id: input.id });
            if (error) throw new Error('Error al guardar artículos: ' + error.message);
        }
    }
    const removed = Array.from(existingIds).filter((id) => !keep.has(id));
    if (removed.length) {
        const { error: delErr } = await db.from('purchase_order_items').delete().in('id', removed);
        if (delErr) throw new Error('Error al quitar artículos: ' + delErr.message);
    }

    revalidatePath('/purchases');
    revalidatePath(`/purchases/${input.id}`);
}

// =============================================================================
// Delete PO (en realidad obsoleta — soft delete)
// =============================================================================
export async function deletePurchaseOrderAction(id: string) {
    const session = await requireCan('delete');
    const db = getActorSupabase(session.employeeId);
    if (!id) throw new Error('Falta el ID de la PO.');

    // Soft-delete: marcar como obsoleto en vez de borrar.
    // Las POs son registros contables — no deben borrarse físicamente.
    const { error } = await db
        .from('purchase_orders')
        .update({ is_active: false })
        .eq('id', id);
    if (error) throw new Error('Error al obsoletar: ' + error.message);

    revalidatePath('/purchases');
    revalidatePath(`/purchases/${id}`);
}

/** Restaura una PO que fue marcada como obsoleto. */
export async function restorePurchaseOrderAction(id: string) {
    const session = await requireCan('edit');
    const db = getActorSupabase(session.employeeId);
    if (!id) throw new Error('Falta el ID de la PO.');

    const { error } = await db
        .from('purchase_orders')
        .update({ is_active: true })
        .eq('id', id);
    if (error) throw new Error('Error al restaurar: ' + error.message);

    revalidatePath('/purchases');
    revalidatePath(`/purchases/${id}`);
}

// =============================================================================
// Archivos de la PO (facturas, fotos, otros).
//
// Los archivos NO pasan por el servidor: en Vercel el cuerpo de una request
// a una función (y por lo tanto a una server action) topa en 4.5 MB, y una
// foto de celular en base64 ya lo rebasa. El flujo es:
//   1) createPurchaseUploadAction → valida permiso/tipo/tamaño y devuelve
//      una URL firmada de subida para una ruta dentro de la carpeta de la PO.
//   2) El navegador sube directo a Storage con uploadToSignedUrl.
//   3) receivePurchaseOrderAction / addPurchaseAttachmentAction registran
//      las rutas ya subidas (sólo se aceptan rutas de la carpeta de esa PO).
// =============================================================================
export type PurchaseFileKind = 'invoice' | 'evidence' | 'other';

export type UploadedPurchaseFile = {
    path: string;
    fileName: string;
    contentType: string;
};

const PURCHASE_FILE_LIMIT_BYTES = 50 * 1024 * 1024;
const OFFICE_EXTENSIONS = ['doc', 'docx', 'xls', 'xlsx'];

function purchaseFolder(poId: string, kind: PurchaseFileKind) {
    return `${kind === 'invoice' ? 'invoices' : kind}/${poId}/`;
}

function validatePurchaseFile(fileName: string, contentType: string, fileSize: number, kind: PurchaseFileKind) {
    if (!fileName?.trim()) throw new Error('El archivo no tiene nombre.');
    if (!Number.isFinite(fileSize) || fileSize <= 0) throw new Error(`"${fileName}" está vacío.`);
    if (fileSize > PURCHASE_FILE_LIMIT_BYTES) throw new Error(`"${fileName}" excede el límite de 50 MB.`);

    const type = (contentType || '').toLowerCase();
    const ext = fileExtension(fileName);
    const isImage = type.startsWith('image/') || ['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif'].includes(ext);
    const isPdf = type === 'application/pdf' || ext === 'pdf';
    const isXml = type.endsWith('/xml') || ext === 'xml';

    if (kind === 'evidence' && !isImage) throw new Error(`"${fileName}": la evidencia debe ser una imagen.`);
    if (kind === 'invoice' && !isPdf && !isImage && !isXml) {
        throw new Error(`"${fileName}": la factura debe ser PDF, XML o imagen.`);
    }
    if (kind === 'other' && !isPdf && !isImage && !isXml && !OFFICE_EXTENSIONS.includes(ext)) {
        throw new Error(`"${fileName}": sólo se aceptan PDF, XML, imágenes, Word o Excel.`);
    }
}

export async function createPurchaseUploadAction(
    poId: string,
    fileName: string,
    contentType: string,
    fileSize: number,
    kind: PurchaseFileKind,
): Promise<{ path: string; token: string } | ActionError> {
    try { return await createPurchaseUpload(poId, fileName, contentType, fileSize, kind); } catch (err) { return actionError(err); }
}

async function createPurchaseUpload(
    poId: string,
    fileName: string,
    contentType: string,
    fileSize: number,
    kind: PurchaseFileKind,
): Promise<{ path: string; token: string }> {
    const session = await requireCan('edit');
    const db = getActorSupabase(session.employeeId);
    if (!poId) throw new Error('Falta el ID de la PO.');
    validatePurchaseFile(fileName, contentType, fileSize, kind);

    const { data: po } = await db.from('purchase_orders').select('id').eq('id', poId).maybeSingle();
    if (!po) throw new Error('La orden de compra no existe.');

    const path = `${purchaseFolder(poId, kind)}${Date.now()}-${safeStorageName(fileName)}`;
    const { data, error } = await supabase.storage.from('purchase_files').createSignedUploadUrl(path);
    if (error || !data?.token) {
        throw new Error('No se pudo preparar la carga: ' + storageErrorMessage(error?.message || 'token no generado.'));
    }
    return { path, token: data.token };
}

function attachmentRows(
    poId: string,
    files: UploadedPurchaseFile[],
    kind: PurchaseFileKind,
    employeeId: string,
) {
    const folder = purchaseFolder(poId, kind);
    return files.map((f) => {
        if (!f.path?.startsWith(folder) || f.path.includes('..')) {
            throw new Error(`Ruta de archivo inválida para esta orden: ${f.fileName}`);
        }
        return {
            purchase_order_id: poId,
            kind,
            file_url: supabase.storage.from('purchase_files').getPublicUrl(f.path).data.publicUrl,
            file_name: f.fileName,
            content_type: f.contentType,
            uploaded_by: employeeId,
        };
    });
}

// Recibir PO: registra 1..N facturas (+ fotos opcionales) ya subidas y
// cambia el status a Received.
export async function receivePurchaseOrderAction(
    poId: string,
    invoices: UploadedPurchaseFile[],
    evidences: UploadedPurchaseFile[] = []
) {
    const session = await requireCan('edit');
    const db = getActorSupabase(session.employeeId);
    if (!poId) throw new Error('Falta el ID de la PO.');
    if (!invoices || invoices.length === 0) {
        throw new Error('Sube al menos una factura (PDF, XML o imagen) para recibir la compra.');
    }

    const invoiceRows = attachmentRows(poId, invoices, 'invoice', session.employeeId);
    const evidenceRows = attachmentRows(poId, evidences, 'evidence', session.employeeId);
    const { error: attErr } = await db
        .from('purchase_order_attachments')
        .insert([...invoiceRows, ...evidenceRows]);
    if (attErr) throw new Error('Error al registrar los archivos: ' + attErr.message);

    // invoice_url / evidence_photo_url conservan la primera de cada tipo
    // (retrocompatibilidad). Si no llegó evidencia nueva, no se borra la previa.
    const patch: Record<string, string> = {
        status: 'Received',
        invoice_url: invoiceRows[0].file_url,
    };
    if (evidenceRows.length > 0) patch.evidence_photo_url = evidenceRows[0].file_url;
    const { error: updateErr } = await db
        .from('purchase_orders')
        .update(patch)
        .eq('id', poId);
    if (updateErr) throw new Error('Error al actualizar status: ' + updateErr.message);

    revalidatePath('/purchases');
    revalidatePath(`/purchases/${poId}`);
    return {
        invoice_url: invoiceRows[0].file_url,
        attachment_count: invoiceRows.length,
        evidence_count: evidenceRows.length,
    };
}

// =============================================================================
// Agregar N adjuntos (ya subidos) a una PO existente sin cambiar status.
// Útil para "agregar otra factura" o "subir más evidencia" sin
// reabrir el flujo de "Recibir".
// =============================================================================
export async function addPurchaseAttachmentAction(
    poId: string,
    files: UploadedPurchaseFile[],
    kind: PurchaseFileKind = 'other'
) {
    const session = await requireCan('edit');
    const db = getActorSupabase(session.employeeId);
    if (!poId) throw new Error('Falta el ID de la PO.');
    if (!files || files.length === 0) throw new Error('Selecciona al menos un archivo.');

    const rows = attachmentRows(poId, files, kind, session.employeeId);
    const { error: insErr } = await db
        .from('purchase_order_attachments')
        .insert(rows);
    if (insErr) throw new Error('Error al registrar adjuntos: ' + insErr.message);

    // Si era la primera factura y la PO no tenía invoice_url, la llenamos
    if (kind === 'invoice') {
        const { data: po } = await db
            .from('purchase_orders')
            .select('invoice_url')
            .eq('id', poId)
            .maybeSingle();
        if (po && !po.invoice_url) {
            await db
                .from('purchase_orders')
                .update({ invoice_url: rows[0].file_url })
                .eq('id', poId);
        }
    }

    revalidatePath('/purchases');
    revalidatePath(`/purchases/${poId}`);
    return { count: rows.length, files: rows.map((r) => ({ url: r.file_url, name: r.file_name })) };
}

// =============================================================================
// Eliminar un adjunto (storage + BD)
// =============================================================================
export async function deletePurchaseAttachmentAction(attachmentId: string) {
    const session = await requireCan('edit');
    const db = getActorSupabase(session.employeeId);
    if (!attachmentId) throw new Error('Falta el ID del adjunto.');

    const { data: att } = await db
        .from('purchase_order_attachments')
        .select('*')
        .eq('id', attachmentId)
        .maybeSingle();
    if (!att) throw new Error('Adjunto no encontrado.');

    // Borrar del storage
    try {
        const path = (att as any).file_url.split('/purchase_files/').pop();
        if (path) {
            await supabase.storage.from('purchase_files').remove([decodeURIComponent(path)]);
        }
    } catch (storageErr) {
        console.warn('[deletePurchaseAttachmentAction] storage delete warning:', storageErr);
    }

    const { error } = await db
        .from('purchase_order_attachments')
        .delete()
        .eq('id', attachmentId);
    if (error) throw new Error('Error al eliminar: ' + error.message);

    revalidatePath('/purchases');
    revalidatePath(`/purchases/${(att as any).purchase_order_id}`);
    return { ok: true };
}

export async function viewPurchasesAction() {
    return await requireCan('view');
}

// =============================================================================
// Factura del proveedor (CFDI).
//
// El XML se sube directo a Storage y aquí se vuelve a leer desde ahí: lo que
// se guarda (proveedor, artículos, totales, UUID, folio, fecha) sale de la
// factura real, no de lo que mande el formulario. Al corregir una compra ya
// capturada no se tocan su destino (notas generales, requisición, grupo) ni su
// estado, y cada artículo conserva su nota de «para qué se requiere / proyecto».
// =============================================================================
export type PurchaseInvoiceInput = {
    xml: UploadedPurchaseFile;
    pdf?: UploadedPurchaseFile | null;
    /** Destino por línea de la factura (alta con factura). */
    lineNotes?: (string | null)[];
};

type Session = Awaited<ReturnType<typeof requireSession>>;
type Db = ReturnType<typeof getActorSupabase>;

function invoiceStagingFolder(employeeId: string) {
    return `invoices/staging/${employeeId}/`;
}

function publicFileUrl(path: string) {
    return supabase.storage.from('purchase_files').getPublicUrl(path).data.publicUrl;
}

function invoiceLabel(invoice: PurchaseInvoice) {
    return `factura ${invoice.folio ? `${invoice.folio} ` : ''}(UUID ${invoice.uuid})`;
}

function invoiceFields(invoice: PurchaseInvoice, xmlUrl: string) {
    return {
        subtotal: invoice.subtotal,
        vat_total: invoice.vat,
        total: invoice.total,
        invoice_uuid: invoice.uuid,
        invoice_folio: invoice.folio,
        invoice_date: invoice.date,
        invoice_currency: invoice.currency,
        invoice_exchange_rate: invoice.exchangeRate,
        xml_url: xmlUrl,
    };
}

async function readInvoiceFile(path: string): Promise<PurchaseInvoice> {
    const { data, error } = await getServerSupabase().storage.from('purchase_files').download(path);
    if (error || !data) throw new Error('No se pudo leer el XML de la factura: ' + storageErrorMessage(error?.message || 'archivo vacío.'));
    return readPurchaseInvoice(await data.text());
}

async function assertInvoiceUnused(db: Db, uuid: string, exceptPoId?: string) {
    const { data, error } = await db.from('purchase_orders').select('id, po_number, is_active').ilike('invoice_uuid', uuid);
    if (error) throw new Error('No se pudo revisar si la factura ya está registrada: ' + error.message);
    const other = (data || []).find((row) => row.id !== exceptPoId && row.is_active !== false);
    if (other) throw new Error(`Esta factura ya está registrada en la compra ${other.po_number}.`);
}

/** Proveedor por RFC; si no existe se da de alta con los datos de la factura. */
async function resolveInvoiceSupplier(db: Db, invoice: PurchaseInvoice) {
    const { data: found, error } = await db.from('suppliers').select('id, name, business_name, is_active')
        .ilike('rfc', invoice.supplierRfc).order('is_active', { ascending: false }).limit(1);
    if (error) throw new Error('No se pudo buscar al proveedor: ' + error.message);
    if (found && found.length > 0) {
        return { id: found[0].id as string, name: (found[0].name || found[0].business_name) as string, created: false };
    }
    const { data: created, error: insErr } = await db.from('suppliers')
        .insert({ rfc: invoice.supplierRfc, business_name: invoice.supplierName, fiscal_regime: invoice.supplierRegime })
        .select('id, business_name').single();
    if (insErr) throw new Error('No se pudo dar de alta al proveedor de la factura: ' + insErr.message);
    revalidatePath('/suppliers');
    return { id: created.id as string, name: created.business_name as string, created: true };
}

/** Sube la factura antes de que exista la compra (alta con factura). */
export async function createPurchaseInvoiceUploadAction(
    fileName: string,
    contentType: string,
    fileSize: number,
): Promise<{ path: string; token: string } | ActionError> {
    try { return await createPurchaseInvoiceUpload(fileName, contentType, fileSize); } catch (err) { return actionError(err); }
}

async function createPurchaseInvoiceUpload(
    fileName: string,
    contentType: string,
    fileSize: number,
): Promise<{ path: string; token: string }> {
    const session = await requireCan('create');
    validatePurchaseFile(fileName, contentType, fileSize, 'invoice');
    if (!['xml', 'pdf'].includes(fileExtension(fileName))) {
        throw new Error(`"${fileName}": la factura se sube en XML (y, si quieres, su PDF).`);
    }
    const path = `${invoiceStagingFolder(session.employeeId)}${Date.now()}-${safeStorageName(fileName)}`;
    const { data, error } = await getServerSupabase().storage.from('purchase_files').createSignedUploadUrl(path);
    if (error || !data?.token) {
        throw new Error('No se pudo preparar la carga: ' + storageErrorMessage(error?.message || 'token no generado.'));
    }
    return { path, token: data.token };
}

async function createInvoicePurchase(
    session: Session,
    header: { notes?: string | null; supplier_quote_url?: string | null; purchase_group_id?: string | null },
    files: PurchaseInvoiceInput,
) {
    const staging = invoiceStagingFolder(session.employeeId);
    const staged = [files.xml, ...(files.pdf ? [files.pdf] : [])];
    for (const f of staged) {
        if (!f.path?.startsWith(staging) || f.path.includes('..')) throw new Error(`Ruta de archivo inválida: ${f.fileName}`);
    }
    if (fileExtension(files.xml.fileName) !== 'xml') throw new Error('Falta el XML de la factura.');

    const storage = getServerSupabase().storage.from('purchase_files');
    let invoice: PurchaseInvoice;
    let db: Db;
    let supplier: Awaited<ReturnType<typeof resolveInvoiceSupplier>>;
    try {
        invoice = await readInvoiceFile(files.xml.path);
        db = getActorSupabase(session.employeeId, `Datos tomados de la ${invoiceLabel(invoice)}`);
        await assertInvoiceUnused(db, invoice.uuid);
        supplier = await resolveInvoiceSupplier(db, invoice);
    } catch (err) {
        // Factura que no sirve (repetida, no es CFDI…): no se queda en Storage.
        await storage.remove(staged.map((f) => f.path));
        throw err;
    }

    // La compra nace con su id para dejar la factura en su carpeta antes del alta.
    const poId = randomUUID();
    const folder = purchaseFolder(poId, 'invoice');
    const moved: UploadedPurchaseFile[] = [];
    let po: { po_number: string };
    try {
        for (const f of staged) {
            const target = `${folder}${f.path.slice(staging.length)}`;
            const { error } = await storage.move(f.path, target);
            if (error) throw new Error(`No se pudo guardar "${f.fileName}": ${storageErrorMessage(error.message)}`);
            moved.push({ ...f, path: target });
        }
        const xmlUrl = publicFileUrl(moved[0].path);
        const pdfUrl = moved[1] ? publicFileUrl(moved[1].path) : null;

        const { data, error: poErr } = await db
            .from('purchase_orders')
            .insert({
                id: poId,
                supplier_id: supplier.id,
                status: 'Draft',
                ...invoiceFields(invoice, xmlUrl),
                invoice_url: pdfUrl || xmlUrl,
                supplier_quote_url: header.supplier_quote_url?.trim() || null,
                notes: header.notes?.trim() || null,
                purchase_group_id: header.purchase_group_id ?? null,
            })
            .select('id, po_number')
            .single();
        if (poErr) throw new Error('Error al crear PO: ' + poErr.message);
        po = data;

        const notes = files.lineNotes || [];
        const { error: itemsErr } = await db.from('purchase_order_items').insert(invoice.lines.map((line, i) => ({
            purchase_order_id: poId,
            description: line.description,
            quantity: line.quantity,
            unit_price: line.unit_price,
            line_total: line.line_total,
            notes: notes[i]?.trim() || null,
        })));
        const { error: attErr } = itemsErr ? { error: null } : await db
            .from('purchase_order_attachments')
            .insert(attachmentRows(poId, moved, 'invoice', session.employeeId));
        if (itemsErr || attErr) {
            await db.from('purchase_orders').delete().eq('id', poId);
            throw new Error('Error al guardar la compra: ' + (itemsErr || attErr)!.message);
        }
    } catch (err) {
        await storage.remove([...staged, ...moved].map((f) => f.path));
        throw err;
    }

    return {
        id: poId,
        po_number: po.po_number as string,
        supplier_id: supplier.id,
        supplierName: supplier.name,
        supplierCreated: supplier.created,
        subtotal: invoice.subtotal,
        vat_total: invoice.vat,
        total: invoice.total,
    };
}

/**
 * Corrige una compra ya capturada con su factura real (XML y PDF ya subidos con
 * createPurchaseUploadAction en la carpeta de la compra). Queda en el historial
 * con el folio y UUID de la factura como motivo.
 */
export async function applyPurchaseInvoiceAction(poId: string, files: PurchaseInvoiceInput, reason?: string | null) {
    try { return await applyPurchaseInvoice(poId, files, reason); } catch (err) { return actionError(err); }
}

async function applyPurchaseInvoice(poId: string, files: PurchaseInvoiceInput, reason?: string | null) {
    const session = await requireCan('edit');
    if (!poId) throw new Error('Falta el ID de la PO.');
    const folder = purchaseFolder(poId, 'invoice');
    const uploaded = [files.xml, ...(files.pdf ? [files.pdf] : [])];
    for (const f of uploaded) {
        if (!f.path?.startsWith(folder) || f.path.includes('..')) throw new Error(`Ruta de archivo inválida para esta orden: ${f.fileName}`);
    }
    if (fileExtension(files.xml.fileName) !== 'xml') throw new Error('Falta el XML de la factura.');

    let invoice: PurchaseInvoice;
    let db: Db;
    let po: { id: string; invoice_url: string | null; total: number };
    let supplier: Awaited<ReturnType<typeof resolveInvoiceSupplier>>;
    try {
        invoice = await readInvoiceFile(files.xml.path);
        const extra = reason?.trim() ? `: ${reason.trim()}` : '';
        db = getActorSupabase(session.employeeId, `Corrección con la ${invoiceLabel(invoice)}${extra}`);
        const { data, error: poErr } = await db.from('purchase_orders').select('id, invoice_url, total').eq('id', poId).maybeSingle();
        if (poErr || !data) throw new Error('La orden de compra no existe.');
        po = data;
        await assertInvoiceUnused(db, invoice.uuid, poId);
        supplier = await resolveInvoiceSupplier(db, invoice);
    } catch (err) {
        // Factura que no sirve (repetida, no es CFDI…): no se queda en Storage.
        await getServerSupabase().storage.from('purchase_files').remove(uploaded.map((f) => f.path));
        throw err;
    }

    const { data: existing, error: exErr } = await db.from('purchase_order_items')
        .select('id, description, quantity, notes').eq('purchase_order_id', poId).order('created_at');
    if (exErr) throw new Error('Error al leer artículos: ' + exErr.message);
    const current = (existing || []).map((row) => ({ ...row, quantity: Number(row.quantity) }));
    const matches = matchInvoiceLines(current, invoice.lines);

    const xmlUrl = publicFileUrl(files.xml.path);
    const pdfUrl = files.pdf ? publicFileUrl(files.pdf.path) : null;
    const { error: upErr } = await db.from('purchase_orders').update({
        supplier_id: supplier.id,
        ...invoiceFields(invoice, xmlUrl),
        invoice_url: pdfUrl || po.invoice_url || xmlUrl,
        updated_at: new Date().toISOString(),
    }).eq('id', poId);
    if (upErr) throw new Error('Error al actualizar la compra: ' + upErr.message);

    const keep = new Set<string>();
    for (const [i, line] of invoice.lines.entries()) {
        const match = matches[i];
        const row = {
            description: line.description,
            quantity: line.quantity,
            unit_price: line.unit_price,
            line_total: line.line_total,
            notes: match.notes?.trim() || null,
        };
        if (match.itemId) {
            keep.add(match.itemId);
            const { error } = await db.from('purchase_order_items').update(row).eq('id', match.itemId);
            if (error) throw new Error('Error al guardar artículos: ' + error.message);
        } else {
            const { error } = await db.from('purchase_order_items').insert({ ...row, purchase_order_id: poId });
            if (error) throw new Error('Error al guardar artículos: ' + error.message);
        }
    }
    const removed = current.map((row) => row.id as string).filter((id) => !keep.has(id));
    if (removed.length) {
        const { error } = await db.from('purchase_order_items').delete().in('id', removed);
        if (error) throw new Error('Error al quitar artículos: ' + error.message);
    }

    const { error: attErr } = await db.from('purchase_order_attachments')
        .insert(attachmentRows(poId, uploaded, 'invoice', session.employeeId));
    if (attErr) throw new Error('Error al registrar la factura: ' + attErr.message);

    const { data: items } = await db.from('purchase_order_items')
        .select('id, description, quantity, unit_price, line_total, notes').eq('purchase_order_id', poId).order('created_at');

    revalidatePath('/purchases');
    revalidatePath(`/purchases/${poId}`);
    return {
        supplierId: supplier.id,
        supplierName: supplier.name,
        supplierCreated: supplier.created,
        previousTotal: Number(po.total),
        total: invoice.total,
        removed: removed.length,
        items: (items || []).map((it) => ({
            id: it.id as string,
            description: it.description as string,
            quantity: Number(it.quantity),
            unit_price: Number(it.unit_price),
            line_total: Number(it.line_total),
            notes: (it.notes as string | null) ?? null,
        })),
    };
}
