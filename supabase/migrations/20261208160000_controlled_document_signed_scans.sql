-- Documentos controlados, versión 1:
--   1) Un borrador de captura puede pasar a la revisión vigente de su formato
--      (la app sólo lo pide cuando los campos capturables son los mismos).
--      Sin esto, cualquier revisión del formato dejaba bloqueados sus borradores
--      (por ejemplo, las RAC abiertas de ISO-F-08).
--   2) Escaneo firmado de cada versión de un documento: el PDF se imprime, se
--      firma a mano (elaboró, revisó, aprobó) y el escaneo se conserva privado.
--      Subirlo puede dejar el documento vigente con el nombre de quien aprobó.

-- 1) ------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.save_digital_entry(uuid,uuid,integer,text,text,integer,jsonb,jsonb,text,uuid,text,boolean,text,text,integer,timestamptz);
CREATE FUNCTION public.save_digital_entry(
    p_entry_id uuid, p_document_id uuid, p_expected_revision integer, p_folio text,
    p_template_version text, p_template_revision integer, p_template_snapshot jsonb,
    p_values jsonb, p_status text, p_actor_id uuid, p_actor_name text, p_can_edit boolean,
    p_pdf_path text, p_sha256 text, p_pdf_size integer, p_saved_at timestamptz,
    p_upgrade_template boolean DEFAULT false
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $$
DECLARE
    v_doc public.documents%ROWTYPE;
    v_entry public.document_entries%ROWTYPE;
    v_revision integer;
    v_upgrade boolean := false;
BEGIN
    IF p_status NOT IN ('draft', 'finalized') OR p_actor_id IS NULL OR nullif(btrim(p_actor_name), '') IS NULL THEN
        RAISE EXCEPTION 'Datos de captura no válidos';
    END IF;
    IF jsonb_typeof(p_values) <> 'object' OR octet_length(p_values::text) > 2097152 THEN
        RAISE EXCEPTION 'Contenido de captura no válido';
    END IF;
    IF p_pdf_path NOT LIKE 'entries/' || p_entry_id::text || '/%' OR p_pdf_path LIKE '%..%' THEN
        RAISE EXCEPTION 'Ruta PDF no válida';
    END IF;
    SELECT * INTO v_doc FROM public.documents WHERE id = p_document_id FOR SHARE;
    IF NOT FOUND OR v_doc.template_schema IS NULL THEN RAISE EXCEPTION 'Formato digital no encontrado'; END IF;
    IF v_doc.status IN ('obsolete', 'pending_obsolete') THEN RAISE EXCEPTION 'El formato está obsoleto'; END IF;
    IF v_doc.template_schema IS DISTINCT FROM p_template_snapshot OR v_doc.version IS DISTINCT FROM p_template_version
        OR v_doc.revision IS DISTINCT FROM p_template_revision THEN
        RAISE EXCEPTION 'El formato cambió. Abre una nueva captura con la versión vigente';
    END IF;
    SELECT * INTO v_entry FROM public.document_entries WHERE id = p_entry_id FOR UPDATE;
    IF FOUND THEN
        IF v_entry.document_id <> p_document_id THEN RAISE EXCEPTION 'La captura pertenece a otro documento'; END IF;
        IF v_entry.status = 'finalized' THEN RAISE EXCEPTION 'La captura finalizada es inmutable'; END IF;
        IF v_entry.created_by IS DISTINCT FROM p_actor_id AND NOT p_can_edit THEN RAISE EXCEPTION 'Sin permiso para editar esta captura'; END IF;
        IF p_expected_revision IS DISTINCT FROM v_entry.revision THEN RAISE EXCEPTION 'La captura cambió. Actualiza antes de guardar'; END IF;
        IF v_entry.template_snapshot IS DISTINCT FROM p_template_snapshot OR v_entry.template_version <> p_template_version
            OR v_entry.template_revision <> p_template_revision THEN
            -- Sólo un borrador (los finalizados ya se rechazaron arriba) y sólo
            -- hacia la revisión vigente del formato, validada arriba.
            IF NOT coalesce(p_upgrade_template, false) THEN RAISE EXCEPTION 'La captura utiliza otra versión del formato'; END IF;
            v_upgrade := true;
        END IF;
        v_revision := v_entry.revision + 1;
        UPDATE public.document_entries SET revision = v_revision, values = p_values, status = p_status,
            template_version = p_template_version, template_revision = p_template_revision, template_snapshot = p_template_snapshot,
            updated_by = p_actor_id, updated_by_name = p_actor_name, updated_at = p_saved_at,
            finalized_at = CASE WHEN p_status = 'finalized' THEN p_saved_at ELSE NULL END
        WHERE id = p_entry_id;
    ELSE
        IF coalesce(p_expected_revision, 0) <> 0 OR nullif(p_folio, '') IS NULL THEN RAISE EXCEPTION 'Nueva captura no válida'; END IF;
        v_revision := 1;
        INSERT INTO public.document_entries(id, document_id, folio, revision, template_version, template_revision,
            template_snapshot, values, status, created_by, created_by_name, updated_by, updated_by_name,
            created_at, updated_at, finalized_at)
        VALUES(p_entry_id, p_document_id, p_folio, v_revision, p_template_version, p_template_revision,
            p_template_snapshot, p_values, p_status, p_actor_id, p_actor_name, p_actor_id, p_actor_name,
            p_saved_at, p_saved_at, CASE WHEN p_status = 'finalized' THEN p_saved_at ELSE NULL END);
    END IF;
    INSERT INTO public.document_entry_versions(entry_id, revision, template_version, template_revision,
        template_snapshot, values, status, pdf_path, sha256, pdf_size, created_by, created_by_name, created_at)
    VALUES(p_entry_id, v_revision, p_template_version, p_template_revision, p_template_snapshot, p_values,
        p_status, p_pdf_path, p_sha256, p_pdf_size, p_actor_id, p_actor_name, p_saved_at);
    INSERT INTO public.change_log(entity_type, entity_id, action, description, changed_by, source, metadata)
    VALUES('document_entry', p_entry_id::text, CASE WHEN v_revision = 1 THEN 'create' ELSE 'update' END,
        'Captura ' || coalesce(v_entry.folio, p_folio) || ', revisión ' || v_revision || ' (' || p_status || ')'
            || CASE WHEN v_upgrade THEN ', pasa al formato v' || p_template_version || ' rev. ' || p_template_revision ELSE '' END,
        p_actor_name, 'app', jsonb_build_object('revision', v_revision, 'sha256', p_sha256, 'document_id', p_document_id,
            'template_upgraded', v_upgrade));
    RETURN jsonb_build_object('id', p_entry_id, 'revision', v_revision);
END;
$$;
REVOKE ALL ON FUNCTION public.save_digital_entry(uuid,uuid,integer,text,text,integer,jsonb,jsonb,text,uuid,text,boolean,text,text,integer,timestamptz,boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_digital_entry(uuid,uuid,integer,text,text,integer,jsonb,jsonb,text,uuid,text,boolean,text,text,integer,timestamptz,boolean) TO service_role;

-- 2) ------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.document_signed_scans (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id uuid NOT NULL REFERENCES public.documents(id) ON DELETE RESTRICT,
    version text NOT NULL,
    revision integer NOT NULL,
    storage_path text NOT NULL UNIQUE CHECK (storage_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(pdf|jpg|png)$'),
    file_name text NOT NULL CHECK (length(btrim(file_name)) BETWEEN 1 AND 200),
    content_type text NOT NULL CHECK (content_type IN ('application/pdf', 'image/jpeg', 'image/png')),
    size_bytes integer NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 26214400),
    sha256 text NOT NULL CHECK (sha256 ~ '^[a-f0-9]{64}$'),
    signed_on date NOT NULL,
    approves boolean NOT NULL DEFAULT false,
    approver_name text CHECK (approver_name IS NULL OR length(approver_name) <= 160),
    approver_role text CHECK (approver_role IS NULL OR length(approver_role) <= 160),
    notes text CHECK (notes IS NULL OR length(notes) <= 2000),
    uploaded_by uuid,
    uploaded_by_name text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS document_signed_scans_document_idx ON public.document_signed_scans(document_id, created_at DESC);

ALTER TABLE public.document_signed_scans ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.document_signed_scans FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.document_signed_scans TO service_role;
DROP POLICY IF EXISTS controlled_documents_server_only ON public.document_signed_scans;
CREATE POLICY controlled_documents_server_only ON public.document_signed_scans AS RESTRICTIVE
    FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);

CREATE OR REPLACE FUNCTION public.register_document_signed_scan(
    p_document_id uuid, p_expected_revision integer, p_storage_path text, p_file_name text, p_content_type text,
    p_size_bytes integer, p_sha256 text, p_signed_on date, p_approve boolean, p_approver_name text, p_approver_role text,
    p_notes text, p_actor_id uuid, p_actor_name text
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $$
DECLARE
    v_doc public.documents%ROWTYPE;
    v_id uuid;
    v_today date := (now() AT TIME ZONE 'America/Chihuahua')::date;
BEGIN
    IF nullif(btrim(p_actor_name), '') IS NULL THEN RAISE EXCEPTION 'Usuario no válido'; END IF;
    IF p_signed_on IS NULL OR p_signed_on > v_today OR p_signed_on < v_today - 3650 THEN RAISE EXCEPTION 'Fecha de firma no válida'; END IF;
    IF p_storage_path IS NULL OR p_storage_path NOT LIKE p_document_id::text || '/%' THEN RAISE EXCEPTION 'Archivo no válido'; END IF;
    SELECT * INTO v_doc FROM public.documents WHERE id = p_document_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Documento no encontrado'; END IF;
    IF v_doc.revision IS DISTINCT FROM p_expected_revision THEN RAISE EXCEPTION 'El documento cambió. Actualiza antes de subir el escaneo'; END IF;
    IF v_doc.status IN ('obsolete', 'pending_obsolete') THEN RAISE EXCEPTION 'El documento está obsoleto'; END IF;
    IF coalesce(p_approve, false) THEN
        IF nullif(btrim(p_approver_name), '') IS NULL THEN RAISE EXCEPTION 'Indica quién aprobó el documento'; END IF;
        IF v_doc.status NOT IN ('draft', 'in_review') THEN RAISE EXCEPTION 'El documento ya está vigente'; END IF;
    END IF;
    INSERT INTO public.document_signed_scans(document_id, version, revision, storage_path, file_name, content_type,
        size_bytes, sha256, signed_on, approves, approver_name, approver_role, notes, uploaded_by, uploaded_by_name)
    VALUES(v_doc.id, v_doc.version, v_doc.revision, p_storage_path, btrim(p_file_name), p_content_type,
        p_size_bytes, p_sha256, p_signed_on, coalesce(p_approve, false),
        CASE WHEN p_approve THEN btrim(p_approver_name) END, CASE WHEN p_approve THEN nullif(btrim(p_approver_role), '') END,
        nullif(btrim(p_notes), ''), p_actor_id, btrim(p_actor_name))
    RETURNING id INTO v_id;
    IF coalesce(p_approve, false) THEN
        UPDATE public.documents SET status = 'approved', approval_name = btrim(p_approver_name),
            approval_role = nullif(btrim(p_approver_role), ''), approval_signature_url = NULL,
            approval_signed_at = (p_signed_on + time '12:00') AT TIME ZONE 'America/Chihuahua',
            effective_date = p_signed_on, updated_at = now()
        WHERE id = v_doc.id;
    END IF;
    INSERT INTO public.change_log(entity_type, entity_id, action, description, changed_by, source, metadata)
    VALUES('document', v_doc.id::text, 'update',
        'Escaneo firmado de ' || v_doc.folio || ' v' || v_doc.version
            || CASE WHEN p_approve THEN '; aprobado por ' || btrim(p_approver_name) || ', vigente desde ' || to_char(p_signed_on, 'DD/MM/YYYY') ELSE '' END,
        btrim(p_actor_name), 'app', jsonb_build_object('scan_id', v_id, 'sha256', p_sha256, 'approves', coalesce(p_approve, false)));
    RETURN jsonb_build_object('id', v_id, 'approved', coalesce(p_approve, false));
END;
$$;
REVOKE ALL ON FUNCTION public.register_document_signed_scan(uuid,integer,text,text,text,integer,text,date,boolean,text,text,text,uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.register_document_signed_scan(uuid,integer,text,text,text,integer,text,date,boolean,text,text,text,uuid,text) TO service_role;

INSERT INTO storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
VALUES('controlled-document-scans', 'controlled-document-scans', false, 26214400, ARRAY['application/pdf', 'image/jpeg', 'image/png'])
ON CONFLICT(id) DO UPDATE SET public = false, file_size_limit = 26214400, allowed_mime_types = ARRAY['application/pdf', 'image/jpeg', 'image/png'];
DO $$ BEGIN
    IF to_regclass('storage.objects') IS NOT NULL THEN
        DROP POLICY IF EXISTS controlled_document_scans_private ON storage.objects;
        CREATE POLICY controlled_document_scans_private ON storage.objects AS RESTRICTIVE
        FOR ALL TO anon, authenticated USING (bucket_id <> 'controlled-document-scans')
        WITH CHECK (bucket_id <> 'controlled-document-scans');
    END IF;
END; $$;

NOTIFY pgrst, 'reload schema';
