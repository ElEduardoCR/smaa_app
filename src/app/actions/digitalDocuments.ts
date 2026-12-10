'use server';

import { getSession } from '@/lib/session';
import { can, type Action } from '@/lib/permissions';
import { getServerSupabase } from '@/lib/supabaseServer';
import type { DigitalTemplate, DigitalValues } from '@/lib/documents/schema';
import { initialDigitalValues } from '@/lib/documents/schema';
import { assertDigitalId, readDigitalTemplate } from '@/lib/documents/validation';
import { generateDigitalPdf } from '@/lib/documents/pdf';
import { signDigitalPdf, uploadDigitalPdf } from '@/lib/documents/storage';
import { loadDigitalDocument, persistDigitalEntry, type PersistDigitalEntryInput } from '@/lib/documents/entryStore';
import { recordSummary } from '@/lib/documents/catalogCategories';

export type DigitalEntrySummary = {
    id: string;
    document_id: string;
    folio: string;
    revision: number;
    template_version: string;
    status: 'draft' | 'finalized';
    created_by: string | null;
    created_by_name: string;
    created_at: string;
    updated_at: string;
    finalized_at: string | null;
};

export type DigitalEntryDetail = DigitalEntrySummary & {
    values: DigitalValues;
    template_snapshot: DigitalTemplate;
    template_revision: number;
    document_title: string;
    pdf_versions: { revision: number; created_at: string; sha256: string }[];
    can_edit: boolean;
};

export type SaveDigitalEntryInput = PersistDigitalEntryInput;

const SUMMARY_COLUMNS = 'id,document_id,folio,revision,template_version,status,created_by,created_by_name,created_at,updated_at,finalized_at';

async function requireDocuments(action: Action = 'view') {
    const session = await getSession();
    if (!session) throw new Error('Inicia sesión para acceder a los documentos.');
    if (!can(session.role, session.permissions, 'documents', action)) throw new Error('No tienes permiso para esta acción en Documentos.');
    return session;
}

export async function listDigitalEntriesAction(documentId: string): Promise<DigitalEntrySummary[]> {
    await requireDocuments();
    assertDigitalId(documentId, 'Documento');
    const db = getServerSupabase();
    const entries: DigitalEntrySummary[] = [];
    for (let offset = 0; ; offset += 200) {
        const { data, error } = await db.from('document_entries').select(SUMMARY_COLUMNS)
            .eq('document_id', documentId).order('updated_at', { ascending: false }).order('id').range(offset, offset + 199);
        if (error) throw new Error(`No se pudieron consultar las capturas: ${error.message}`);
        entries.push(...(data || []) as DigitalEntrySummary[]);
        if (!data || data.length < 200) break;
    }
    return entries;
}

/** Registro (captura) en el catálogo de Control de Documentos, con un texto corto para reconocerlo. */
export type CatalogEntry = Pick<DigitalEntrySummary, 'id' | 'document_id' | 'folio' | 'revision' | 'status' | 'updated_at' | 'created_by_name'> & { summary: string };

/** Todas las capturas, para buscarlas y filtrarlas junto con los documentos. */
export async function listCatalogEntriesAction(): Promise<CatalogEntry[]> {
    await requireDocuments();
    const db = getServerSupabase();
    const entries: CatalogEntry[] = [];
    for (let offset = 0; ; offset += 200) {
        const { data, error } = await db.from('document_entries').select('id,document_id,folio,revision,status,updated_at,created_by_name,values')
            .order('updated_at', { ascending: false }).order('id').range(offset, offset + 199);
        if (error) throw new Error(`No se pudieron consultar los registros: ${error.message}`);
        for (const row of (data || []) as (Omit<CatalogEntry, 'summary'> & { values: DigitalValues | null })[]) {
            const { values, ...rest } = row;
            entries.push({ ...rest, summary: recordSummary(values) });
        }
        if (!data || data.length < 200) break;
    }
    return entries;
}

export async function getDigitalEntryAction(entryId: string): Promise<DigitalEntryDetail> {
    const session = await requireDocuments();
    assertDigitalId(entryId, 'Captura');
    const db = getServerSupabase();
    const { data, error } = await db.from('document_entries').select('*').eq('id', entryId).single();
    if (error || !data) throw new Error('La captura no existe o no se pudo consultar.');
    const [{ data: versions, error: versionError }, { data: document, error: docError }] = await Promise.all([
        db.from('document_entry_versions').select('revision,created_at,sha256').eq('entry_id', entryId).order('revision', { ascending: false }),
        db.from('documents').select('title').eq('id', data.document_id).single(),
    ]);
    if (versionError || docError) throw new Error('No se pudo consultar el historial de la captura.');
    return { ...data, template_snapshot: readDigitalTemplate(data.template_snapshot),
        document_title: document?.title || data.template_snapshot.title,
        pdf_versions: versions || [],
        can_edit: data.status === 'draft' && (data.created_by === session.employeeId || can(session.role, session.permissions, 'documents', 'edit')),
    } as DigitalEntryDetail;
}

export async function saveDigitalEntryAction(input: SaveDigitalEntryInput): Promise<{ id: string; revision: number }> {
    const session = await requireDocuments();
    if (!input || typeof input !== 'object') throw new Error('Estado de captura no válido.');
    if (!input.entryId && !can(session.role, session.permissions, 'documents', 'create')) {
        throw new Error('No tienes permiso para crear capturas.');
    }
    return persistDigitalEntry(session, input, can(session.role, session.permissions, 'documents', 'edit'));
}

export async function getDigitalPdfAction(entryId: string, revision?: number, mode: 'inline' | 'download' = 'inline'): Promise<string> {
    await requireDocuments();
    assertDigitalId(entryId, 'Captura');
    if (revision !== undefined && (!Number.isInteger(revision) || revision < 1)) throw new Error('Revisión no válida.');
    const db = getServerSupabase();
    const { data: entry, error: entryError } = await db.from('document_entries').select('folio,revision').eq('id', entryId).single();
    if (entryError || !entry) throw new Error('La captura no existe.');
    const { data, error } = await db.from('document_entry_versions').select('pdf_path,revision').eq('entry_id', entryId)
        .eq('revision', revision ?? entry.revision).single();
    if (error || !data) throw new Error('No se encontró el PDF archivado de esta revisión.');
    if (!['inline', 'download'].includes(mode)) throw new Error('Modo de PDF no válido.');
    return signDigitalPdf(data.pdf_path, `${entry.folio.replaceAll('/', '-')}_r${data.revision}.pdf`, mode === 'download');
}

export async function getDigitalTemplatePdfAction(documentId: string, mode: 'inline' | 'download' = 'inline'): Promise<string> {
    await requireDocuments();
    const { document, template } = await loadDigitalDocument(documentId);
    const pdf = generateDigitalPdf({ template: { ...template, code: document.folio, title: document.title },
        values: initialDigitalValues(template), folio: template.captureEnabled === false ? document.folio : `${document.folio} · EN BLANCO`,
        templateVersion: document.version, templateRevision: document.revision, revision: 0,
        status: 'blank', documentStatus: document.status, authorName: 'Sin captura', savedAt: document.updated_at });
    const path = `templates/${document.id}/${pdf.sha256}.pdf`;
    await uploadDigitalPdf(path, pdf.bytes, true);
    if (!['inline', 'download'].includes(mode)) throw new Error('Modo de PDF no válido.');
    return signDigitalPdf(path, `${document.folio}_Formato.pdf`, mode === 'download');
}

/** PDF de una versión anterior, generado de su copia guardada en el historial y marcado como obsoleto. */
export async function getDigitalVersionPdfAction(documentId: string, versionId: string, mode: 'inline' | 'download' = 'inline'): Promise<string> {
    await requireDocuments();
    assertDigitalId(documentId, 'Documento');
    assertDigitalId(versionId, 'Versión');
    if (!['inline', 'download'].includes(mode)) throw new Error('Modo de PDF no válido.');
    const db = getServerSupabase();
    const [document, version] = await Promise.all([
        db.from('documents').select('id,folio,version,revision').eq('id', documentId).single(),
        db.from('document_versions').select('id,version,revision,title,template_schema,changed_at').eq('id', versionId).eq('document_id', documentId).single(),
    ]);
    if (document.error || !document.data) throw new Error('El documento no existe.');
    if (version.error || !version.data) throw new Error('La versión no existe.');
    if (!version.data.template_schema) throw new Error('Esta versión no conserva contenido digital para generar su PDF.');
    // La sustituye la siguiente versión del historial o, si es la última, la vigente del documento.
    const { data: next, error: nextError } = await db.from('document_versions').select('version').eq('document_id', documentId)
        .gt('revision', version.data.revision).order('revision', { ascending: true }).limit(1);
    if (nextError) throw new Error('No se pudo consultar el historial del documento.');
    const replacedBy = next?.[0]?.version || document.data.version;
    let template: DigitalTemplate;
    try { template = readDigitalTemplate(version.data.template_schema); } catch { throw new Error('El contenido guardado de esta versión no se puede imprimir.'); }
    const pdf = generateDigitalPdf({ template: { ...template, code: document.data.folio, title: version.data.title },
        values: initialDigitalValues(template), folio: template.captureEnabled === false ? document.data.folio : `${document.data.folio} · EN BLANCO`,
        templateVersion: version.data.version, templateRevision: version.data.revision, revision: 0,
        status: 'blank', documentStatus: 'obsolete', authorName: 'Sin captura', savedAt: version.data.changed_at, obsolete: { replacedBy } });
    const path = `versions/${document.data.id}/${version.data.id}-${pdf.sha256}.pdf`;
    await uploadDigitalPdf(path, pdf.bytes, true);
    return signDigitalPdf(path, `${document.data.folio}_v${version.data.version}_r${version.data.revision}_OBSOLETO.pdf`, mode === 'download');
}

export async function getDigitalSourceEvidenceAction(documentId: string, sha256: string): Promise<string> {
    await requireDocuments();
    const { template } = await loadDigitalDocument(documentId);
    if (!/^[a-f0-9]{64}$/.test(sha256)) throw new Error('Referencia de archivo no válida.');
    const evidence = template.sourceEvidence?.find(source => source.sha256 === sha256);
    if (!evidence || evidence.storagePath !== `sources/${sha256}.pdf`) throw new Error('No se encontró el original de este documento.');
    return signDigitalPdf(evidence.storagePath, evidence.fileName);
}
