"use client";

import { supabase } from "@/lib/supabase";
import { storageErrorMessage } from "@/lib/storageErrors";
import {
    createPurchaseInvoiceUploadAction,
    createPurchaseUploadAction,
    type PurchaseFileKind,
    type UploadedPurchaseFile,
} from "@/app/actions/purchases";

function contentTypeOf(file: File) {
    if (file.type) return file.type;
    return /\.xml$/i.test(file.name) ? "application/xml" : "application/octet-stream";
}

/**
 * Sube la factura (XML y, si hay, PDF) antes de que exista la compra. Al darla
 * de alta, el servidor lee el XML desde Storage y la pasa a la carpeta de la PO.
 */
export async function uploadPurchaseInvoiceForNewOrder(files: File[]): Promise<UploadedPurchaseFile[]> {
    const uploaded: UploadedPurchaseFile[] = [];
    for (const file of files) {
        const contentType = contentTypeOf(file);
        const signed = await createPurchaseInvoiceUploadAction(file.name, contentType, file.size);
        if ("error" in signed) throw new Error(signed.error);
        const { path, token } = signed;
        const { error } = await supabase.storage
            .from("purchase_files")
            .uploadToSignedUrl(path, token, file, { contentType });
        if (error) throw new Error(`No se pudo subir "${file.name}": ${storageErrorMessage(error.message)}`);
        uploaded.push({ path, fileName: file.name, contentType });
    }
    return uploaded;
}

/**
 * Sube los archivos de una PO directo del navegador a Storage (con URL
 * firmada por el servidor) y devuelve las rutas para registrarlas con
 * receivePurchaseOrderAction / addPurchaseAttachmentAction.
 */
export async function uploadPurchaseFiles(
    poId: string,
    files: File[],
    kind: PurchaseFileKind,
): Promise<UploadedPurchaseFile[]> {
    const uploaded: UploadedPurchaseFile[] = [];
    for (const file of files) {
        const contentType = contentTypeOf(file);
        const signed = await createPurchaseUploadAction(poId, file.name, contentType, file.size, kind);
        if ("error" in signed) throw new Error(signed.error);
        const { path, token } = signed;
        const { error } = await supabase.storage
            .from("purchase_files")
            .uploadToSignedUrl(path, token, file, { contentType });
        if (error) throw new Error(`No se pudo subir "${file.name}": ${storageErrorMessage(error.message)}`);
        uploaded.push({ path, fileName: file.name, contentType });
    }
    return uploaded;
}
