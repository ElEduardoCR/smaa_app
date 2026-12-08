import 'server-only';

import { randomUUID } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import type { Session } from '@/lib/session';
import { getServerSupabase } from '@/lib/supabaseServer';
import { sameCaptureShape, type DigitalValues } from '@/lib/documents/schema';
import { assertDigitalId, readDigitalTemplate, validateDigitalValues } from '@/lib/documents/validation';
import { generateDigitalPdf } from '@/lib/documents/pdf';
import { removeUncommittedDigitalPdf, uploadDigitalPdf } from '@/lib/documents/storage';

// ===========================================================================
// Guardado de capturas digitales (núcleo compartido).
//
// Lo usan el módulo Documentos y los módulos que trabajan sobre capturas de
// un formato (p. ej. el seguimiento de RAC). Cada guardado genera una nueva
// revisión inmutable con su PDF. La autorización la decide quien llama:
// `canEditOthers` permite guardar capturas creadas por otra persona.
// ===========================================================================

export type PersistDigitalEntryInput = {
    documentId: string;
    entryId?: string;
    expectedRevision?: number;
    expectedTemplateVersion?: string;
    expectedTemplateRevision?: number;
    values: DigitalValues;
    status: 'draft' | 'finalized';
};

export async function loadDigitalDocument(documentId: string) {
    assertDigitalId(documentId, 'Documento');
    const { data, error } = await getServerSupabase().from('documents')
        .select('id,folio,title,version,revision,status,source_key,template_schema,updated_at').eq('id', documentId).single();
    if (error || !data) throw new Error('El documento digital no existe o no se pudo consultar.');
    const template = readDigitalTemplate(data.template_schema);
    // Display the controlled identity from the document row, including later
    // approved title/code changes, while retaining the exact stored schema.
    return { document: data, template };
}

export async function persistDigitalEntry(session: Session, input: PersistDigitalEntryInput, canEditOthers: boolean): Promise<{ id: string; revision: number }> {
    if (!input || typeof input !== 'object' || !['draft', 'finalized'].includes(input.status)) throw new Error('Estado de captura no válido.');
    assertDigitalId(input.documentId, 'Documento');
    if (input.entryId !== undefined) assertDigitalId(input.entryId, 'Captura');
    const db = getServerSupabase();
    const { document, template } = await loadDigitalDocument(input.documentId);
    if (['obsolete', 'pending_obsolete'].includes(document.status)) throw new Error('Este formato está obsoleto. Utiliza la versión vigente.');
    if (template.captureEnabled === false || !template.sections.some(s => s.fields?.length || s.table)) throw new Error('Este documento es de consulta y no tiene campos de captura.');
    if ((input.expectedTemplateVersion !== undefined && input.expectedTemplateVersion !== document.version) ||
        (input.expectedTemplateRevision !== undefined && input.expectedTemplateRevision !== document.revision)) {
        throw new Error('El formato cambió. Actualiza antes de iniciar la captura.');
    }
    const values = validateDigitalValues(template, input.values, input.status === 'finalized');
    let entryId = input.entryId;
    let folio: string;
    let revision = 1;
    let upgradeTemplate = false;
    if (entryId) {
        if (!Number.isInteger(input.expectedRevision) || (input.expectedRevision ?? 0) < 1) throw new Error('Actualiza la captura antes de guardar.');
        const { data: current, error } = await db.from('document_entries').select('*').eq('id', entryId).single();
        if (error || !current || current.document_id !== document.id) throw new Error('La captura no pertenece a este documento.');
        if (current.status === 'finalized') throw new Error('La captura finalizada conserva su evidencia y ya no se puede editar.');
        if (current.created_by !== session.employeeId && !canEditOthers) throw new Error('Solo puedes editar tus borradores.');
        if (current.revision !== input.expectedRevision) throw new Error('Otra persona guardó cambios. Actualiza antes de guardar.');
        if (current.template_version !== document.version || current.template_revision !== document.revision ||
            JSON.stringify(current.template_snapshot) !== JSON.stringify(document.template_schema)) {
            // JSONB may reorder keys identically across reads. The transaction
            // also compares JSONB equality to close the concurrent-edit window.
            if (current.template_version !== document.version || current.template_revision !== document.revision ||
                JSON.stringify(sortJson(current.template_snapshot)) !== JSON.stringify(sortJson(document.template_schema))) {
                // A draft moves to the current revision of its form when the
                // captured fields are the same; otherwise its data could be lost.
                if (!sameCaptureShape(current.template_snapshot, document.template_schema)) {
                    throw new Error('Este borrador utiliza una versión anterior con otros campos. Inicia una nueva captura con el formato actualizado.');
                }
                upgradeTemplate = true;
            }
        }
        folio = current.folio;
        revision = current.revision + 1;
    } else {
        if (input.expectedRevision !== undefined && input.expectedRevision !== 0) throw new Error('Revisión inicial no válida.');
        entryId = randomUUID();
        const { data, error } = await db.rpc('digital_next_entry_folio', { p_document_id: document.id });
        if (error || typeof data !== 'string') throw new Error(`No se pudo asignar el folio: ${error?.message || 'respuesta no válida'}`);
        folio = data;
    }
    const savedAt = new Date().toISOString();
    const authorName = session.fullName || session.username;
    const pdfTemplate = { ...template, code: document.folio, title: document.title };
    const pdf = generateDigitalPdf({ template: pdfTemplate, values, folio, templateVersion: document.version,
        templateRevision: document.revision, revision, status: input.status, authorName, savedAt });
    const pdfPath = `entries/${entryId}/r${revision}-${randomUUID()}.pdf`;
    await uploadDigitalPdf(pdfPath, pdf.bytes);
    let committed = false;
    try {
        const { data, error } = await db.rpc('save_digital_entry', {
            p_entry_id: entryId, p_document_id: document.id, p_expected_revision: input.expectedRevision ?? 0, p_folio: folio,
            p_template_version: document.version, p_template_revision: document.revision, p_template_snapshot: document.template_schema,
            p_values: values, p_status: input.status, p_actor_id: session.employeeId, p_actor_name: authorName, p_can_edit: canEditOthers,
            p_pdf_path: pdfPath, p_sha256: pdf.sha256, p_pdf_size: pdf.bytes.length, p_saved_at: savedAt,
            ...(upgradeTemplate ? { p_upgrade_template: true } : {}),
        });
        if (error || !data?.id) throw new Error(error?.message || 'No se pudo confirmar la captura.');
        committed = true;
        revalidatePath(`/documents/${document.id}`);
        revalidatePath(`/documents/${document.id}/entries/${entryId}`);
        return { id: data.id, revision: data.revision };
    } catch (error) {
        // A lost network response can follow a successful commit. Never remove
        // evidence unless a successful DB read confirms this path is unlinked.
        if (!committed) {
            const { data: version, error: checkError } = await db.from('document_entry_versions')
                .select('entry_id,revision').eq('pdf_path', pdfPath).maybeSingle();
            if (version) return { id: version.entry_id, revision: version.revision };
            if (!checkError) await removeUncommittedDigitalPdf(pdfPath).catch(() => undefined);
        }
        throw error;
    }
}

function sortJson(value: unknown): unknown {
    if (Array.isArray(value)) return value.map(sortJson);
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([key, val]) => [key, sortJson(val)]));
    return value;
}
