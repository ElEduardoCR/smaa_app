'use server';

import { revalidatePath } from 'next/cache';
import { getSession } from '@/lib/session';
import { can } from '@/lib/permissions';
import { getServerSupabase } from '@/lib/supabaseServer';
import type { DigitalIssuance, DigitalTemplate } from '@/lib/documents/schema';
import { assertDigitalId } from '@/lib/documents/validation';
import { createScanUploadUrl, inspectUploadedScan, isScanPath, removeUnregisteredScan, scanContentType, signScanUrl } from '@/lib/documents/scanStorage';

// Los errores viajan como datos: en producción un `throw` en una server action
// llega al navegador sin su texto.
type Result<T> = { ok: true; data: T } | { ok: false; error: string };
const fail = (error: unknown): { ok: false; error: string } =>
    ({ ok: false, error: error instanceof Error ? error.message : 'No se pudo completar la operación.' });

export type SignedScan = {
    id: string; version: string; revision: number; file_name: string; content_type: string; size_bytes: number;
    signed_on: string; approves: boolean; approver_name: string | null; approver_role: string | null;
    notes: string | null; uploaded_by_name: string; created_at: string;
};
export type SignedScanPanelData = {
    document: { id: string; folio: string; version: string; revision: number; status: string; approval_name: string | null; approval_role: string | null; effective_date: string | null };
    issuance: DigitalIssuance | null;
    scans: SignedScan[];
    canUpload: boolean;
};

async function requireDocuments(action: 'view' | 'edit') {
    const session = await getSession();
    if (!session) throw new Error('Inicia sesión para acceder a los documentos.');
    if (!can(session.role, session.permissions, 'documents', action)) throw new Error('No tienes permiso para esta acción en Documentos.');
    return session;
}

export async function listSignedScansAction(documentId: string): Promise<Result<SignedScanPanelData>> {
    try {
        const session = await requireDocuments('view');
        assertDigitalId(documentId, 'Documento');
        const db = getServerSupabase();
        const [{ data: document, error }, { data: scans, error: scansError }] = await Promise.all([
            db.from('documents').select('id,folio,version,revision,status,approval_name,approval_role,effective_date,template_schema').eq('id', documentId).single(),
            db.from('document_signed_scans').select('id,version,revision,file_name,content_type,size_bytes,signed_on,approves,approver_name,approver_role,notes,uploaded_by_name,created_at')
                .eq('document_id', documentId).order('created_at', { ascending: false }),
        ]);
        if (error || !document) throw new Error('Documento no encontrado.');
        if (scansError) throw new Error('No se pudieron consultar los escaneos firmados.');
        const { template_schema: template, ...info } = document;
        return { ok: true, data: {
            document: info, issuance: (template as DigitalTemplate | null)?.issuance ?? null, scans: (scans || []) as SignedScan[],
            canUpload: can(session.role, session.permissions, 'documents', 'edit') && !['obsolete', 'pending_obsolete'].includes(document.status),
        } };
    } catch (error) { return fail(error); }
}

export async function prepareSignedScanUploadAction(input: { documentId: string; fileName: string; contentType: string; size: number }): Promise<Result<{ path: string; token: string; contentType: string }>> {
    try {
        await requireDocuments('edit');
        assertDigitalId(input?.documentId, 'Documento');
        if (typeof input.fileName !== 'string' || !input.fileName.trim() || input.fileName.length > 200) throw new Error('Nombre de archivo no válido.');
        const { data: document, error } = await getServerSupabase().from('documents').select('status').eq('id', input.documentId).single();
        if (error || !document) throw new Error('Documento no encontrado.');
        if (['obsolete', 'pending_obsolete'].includes(document.status)) throw new Error('El documento está obsoleto.');
        const contentType = scanContentType(input.contentType, input.fileName);
        return { ok: true, data: { ...await createScanUploadUrl(input.documentId, contentType, Number(input.size)), contentType } };
    } catch (error) { return fail(error); }
}

export async function registerSignedScanAction(input: {
    documentId: string; expectedRevision: number; path: string; fileName: string; signedOn: string;
    approve: boolean; approverName?: string; approverRole?: string; notes?: string;
}): Promise<Result<{ approved: boolean }>> {
    let uploaded: string | null = null;
    try {
        const session = await requireDocuments('edit');
        assertDigitalId(input?.documentId, 'Documento');
        if (typeof input.path !== 'string' || !isScanPath(input.documentId, input.path)) throw new Error('Archivo no válido.');
        uploaded = input.path;
        if (!Number.isInteger(input.expectedRevision)) throw new Error('Actualiza la página antes de subir el escaneo.');
        if (typeof input.signedOn !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(input.signedOn)) throw new Error('Indica la fecha de firma.');
        if (typeof input.fileName !== 'string' || !input.fileName.trim() || input.fileName.length > 200) throw new Error('Nombre de archivo no válido.');
        const approverName = String(input.approverName ?? '').trim(), approverRole = String(input.approverRole ?? '').trim(), notes = String(input.notes ?? '').trim();
        if (input.approve && !approverName) throw new Error('Indica quién aprobó el documento.');
        if (approverName.length > 160 || approverRole.length > 160 || notes.length > 2000) throw new Error('Texto demasiado largo.');
        const file = await inspectUploadedScan(input.path);
        const { error } = await getServerSupabase().rpc('register_document_signed_scan', {
            p_document_id: input.documentId, p_expected_revision: input.expectedRevision, p_storage_path: input.path,
            p_file_name: input.fileName.trim(), p_content_type: file.contentType, p_size_bytes: file.size, p_sha256: file.sha256,
            p_signed_on: input.signedOn, p_approve: !!input.approve, p_approver_name: approverName || null, p_approver_role: approverRole || null,
            p_notes: notes || null, p_actor_id: session.employeeId, p_actor_name: session.fullName || session.username,
        });
        if (error) throw new Error(error.message);
        uploaded = null;
        revalidatePath(`/documents/${input.documentId}`);
        revalidatePath('/documents');
        return { ok: true, data: { approved: !!input.approve } };
    } catch (error) {
        if (uploaded) await removeUnregisteredScan(uploaded).catch(() => undefined);
        return fail(error);
    }
}

export async function getSignedScanUrlAction(scanId: string, download = false): Promise<Result<string>> {
    try {
        await requireDocuments('view');
        assertDigitalId(scanId, 'Escaneo');
        const { data, error } = await getServerSupabase().from('document_signed_scans').select('storage_path,file_name').eq('id', scanId).single();
        if (error || !data) throw new Error('Escaneo no encontrado.');
        return { ok: true, data: await signScanUrl(data.storage_path, data.file_name, download) };
    } catch (error) { return fail(error); }
}
