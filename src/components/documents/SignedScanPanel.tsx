'use client';

import { useEffect, useId, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Download, Eye, FileSignature, Loader2, Upload } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { storageErrorMessage } from '@/lib/storageErrors';
import {
    getSignedScanUrlAction, listSignedScansAction, prepareSignedScanUploadAction, registerSignedScanAction,
    type SignedScanPanelData,
} from '@/app/actions/documentScans';

const BUCKET = 'controlled-document-scans';
const control = 'w-full min-h-11 rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-orange-500/40 disabled:opacity-60';
const secondary = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-neutral-700 bg-neutral-800 px-4 py-2 text-sm font-medium text-neutral-200 hover:bg-neutral-700 disabled:opacity-50';
const primary = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-50';

const todayIso = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chihuahua' }).format(new Date());
const shortDate = (iso: string | null) => iso ? new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(`${iso.slice(0, 10)}T00:00:00Z`)) : '—';
const stamp = (iso: string) => new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Chihuahua' }).format(new Date(iso));
const megabytes = (bytes: number) => bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
const contentTypeOf = (file: File) => file.type || (/\.pdf$/i.test(file.name) ? 'application/pdf' : /\.jpe?g$/i.test(file.name) ? 'image/jpeg' : /\.png$/i.test(file.name) ? 'image/png' : '');

/** Apartado de cada documento para subir su versión firmada a mano y escaneada. */
export default function SignedScanPanel({ documentId, onChanged }: { documentId: string; onChanged?: () => void }) {
    const router = useRouter();
    const ids = useId();
    const [data, setData] = useState<SignedScanPanelData | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [reloadKey, setReloadKey] = useState(0);
    const [busy, setBusy] = useState(false);
    const [notice, setNotice] = useState<{ error: boolean; text: string } | null>(null);
    const [file, setFile] = useState<File | null>(null);
    const [fileKey, setFileKey] = useState(0);
    const [signedOn, setSignedOn] = useState(todayIso);
    const [approve, setApprove] = useState(true);
    const [approverName, setApproverName] = useState('');
    const [approverRole, setApproverRole] = useState('');
    const [notes, setNotes] = useState('');
    const [formOpen, setFormOpen] = useState(false);

    useEffect(() => {
        let active = true;
        listSignedScansAction(documentId).then(result => {
            if (!active) return;
            if (!result.ok) { setLoadError(result.error); return; }
            setLoadError(null);
            setData(result.data);
            setApproverName(current => current || result.data.issuance?.approvedBy.name || '');
            setApproverRole(current => current || result.data.issuance?.approvedBy.role || '');
        });
        return () => { active = false; };
    }, [documentId, reloadKey]);

    const pending = !!data && ['draft', 'in_review'].includes(data.document.status);
    const currentScans = data?.scans.filter(scan => scan.version === data.document.version && scan.revision === data.document.revision) ?? [];

    const open = async (scanId: string, download: boolean) => {
        const popup = download ? null : window.open('about:blank', '_blank');
        if (popup) popup.opener = null;
        const result = await getSignedScanUrlAction(scanId, download);
        if (!result.ok) { popup?.close(); setNotice({ error: true, text: result.error }); return; }
        if (download) { const link = window.document.createElement('a'); link.href = result.data; link.rel = 'noopener'; link.click(); }
        else if (popup) popup.location.href = result.data;
        else setNotice({ error: false, text: 'Permite las ventanas emergentes para abrir el escaneo.' });
    };

    const upload = async () => {
        if (!data || !file) { setNotice({ error: true, text: 'Selecciona el archivo escaneado.' }); return; }
        const willApprove = pending && approve;
        if (willApprove && !approverName.trim()) { setNotice({ error: true, text: 'Indica quién aprobó el documento.' }); return; }
        setBusy(true); setNotice(null);
        try {
            const prep = await prepareSignedScanUploadAction({ documentId, fileName: file.name, contentType: contentTypeOf(file), size: file.size });
            if (!prep.ok) throw new Error(prep.error);
            const { error } = await supabase.storage.from(BUCKET).uploadToSignedUrl(prep.data.path, prep.data.token, file, { contentType: prep.data.contentType });
            if (error) throw new Error(`No se pudo subir «${file.name}»: ${storageErrorMessage(error.message)}`);
            const saved = await registerSignedScanAction({
                documentId, expectedRevision: data.document.revision, path: prep.data.path, fileName: file.name, signedOn,
                approve: willApprove, approverName: willApprove ? approverName : undefined, approverRole: willApprove ? approverRole : undefined, notes,
            });
            if (!saved.ok) throw new Error(saved.error);
            setFile(null); setFileKey(key => key + 1); setNotes('');
            setNotice({ error: false, text: saved.data.approved ? `Escaneo guardado. ${data.document.folio} v${data.document.version} quedó vigente.` : 'Escaneo guardado.' });
            setReloadKey(key => key + 1); setFormOpen(false);
            router.refresh();
            onChanged?.();
        } catch (error) {
            setNotice({ error: true, text: error instanceof Error ? error.message : 'No se pudo subir el escaneo.' });
        } finally { setBusy(false); }
    };

    if (loadError) return <section className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-300">{loadError}</section>;
    if (!data) return <section className="rounded-xl border border-neutral-700 bg-neutral-800 p-5 text-sm text-neutral-400"><Loader2 className="mr-2 inline h-4 w-4 animate-spin" />Cargando documento firmado…</section>;
    const { document, issuance } = data;

    return <section aria-labelledby={`${ids}-title`} className="rounded-xl border border-neutral-700 bg-neutral-800 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
                <h2 id={`${ids}-title`} className="flex items-center gap-2 text-lg font-semibold text-white"><FileSignature className="h-5 w-5 text-orange-400" /> Documento firmado</h2>
                {document.status === 'approved'
                    ? <p className="mt-1 flex items-center gap-1.5 text-sm text-emerald-300"><CheckCircle2 className="h-4 w-4" /> Vigente desde {shortDate(document.effective_date)}{document.approval_name ? ` · Aprobó ${document.approval_name}${document.approval_role ? ` (${document.approval_role})` : ''}` : ''}</p>
                    : pending ? <p className="mt-1 text-sm text-amber-300">Pendiente de firma. Descarga el PDF, fírmalo a mano, escanéalo y súbelo aquí.</p>
                    : <p className="mt-1 text-sm text-neutral-400">Documento obsoleto: se conservan sus escaneos.</p>}
            </div>
            <span className="rounded-lg border border-neutral-700 px-3 py-1.5 font-mono text-xs text-neutral-300">{document.folio} · v{document.version}</span>
        </div>

        {issuance ? <dl className="mt-4 grid gap-3 sm:grid-cols-3">
            {([['Elaboró', issuance.preparedBy], ['Revisó', issuance.reviewedBy], ['Aprobó', issuance.approvedBy]] as const).map(([label, person]) =>
                <div key={label} className="rounded-lg border border-neutral-700 bg-neutral-900/60 p-3">
                    <dt className="text-xs uppercase tracking-wide text-neutral-400">{label}</dt>
                    <dd className="mt-1 text-sm font-medium text-white">{person.name}</dd>
                    <dd className="text-xs text-neutral-400">{person.role}</dd>
                </div>)}
        </dl> : null}

        {notice ? <p role={notice.error ? 'alert' : 'status'} className={`mt-4 rounded-lg border px-4 py-3 text-sm ${notice.error ? 'border-rose-500/30 bg-rose-500/10 text-rose-300' : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'}`}>{notice.text}</p> : null}

        <div className="mt-5">
            <h3 className="text-sm font-medium text-neutral-200">Escaneos guardados ({data.scans.length})</h3>
            {data.scans.length === 0 ? <p className="mt-2 text-sm text-neutral-400">Todavía no se sube la versión firmada de este documento.</p> :
                <ul className="mt-3 divide-y divide-neutral-700 rounded-lg border border-neutral-700">
                    {data.scans.map(scan => {
                        const current = scan.version === document.version && scan.revision === document.revision;
                        return <li key={scan.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
                            <div className="min-w-0">
                                <p className="truncate text-sm font-medium text-white">{scan.file_name}</p>
                                <p className="mt-0.5 text-xs text-neutral-400">v{scan.version} · firmado el {shortDate(scan.signed_on)} · {megabytes(scan.size_bytes)} · subió {scan.uploaded_by_name}, {stamp(scan.created_at)}</p>
                                <p className="mt-1 flex flex-wrap gap-1.5 text-xs">
                                    {scan.approves ? <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-emerald-300">Aprobación{scan.approver_name ? `: ${scan.approver_name}` : ''}</span> : null}
                                    {!current ? <span className="rounded border border-neutral-600 px-1.5 py-0.5 text-neutral-400">Versión anterior</span> : null}
                                </p>
                                {scan.notes ? <p className="mt-1 text-xs text-neutral-300">{scan.notes}</p> : null}
                            </div>
                            <div className="flex gap-2">
                                <button type="button" className={secondary} onClick={() => void open(scan.id, false)}><Eye className="h-4 w-4" /> Ver</button>
                                <button type="button" className={secondary} onClick={() => void open(scan.id, true)} aria-label={`Descargar ${scan.file_name}`}><Download className="h-4 w-4" /></button>
                            </div>
                        </li>;
                    })}
                </ul>}
        </div>

        {data.canUpload && !pending && !formOpen ? <button type="button" className={`${secondary} mt-4`} onClick={() => setFormOpen(true)}><Upload className="h-4 w-4" /> Subir otro escaneo</button> : null}
        {data.canUpload && (pending || formOpen) ? <form className="mt-5 grid gap-4 border-t border-neutral-700 pt-5 sm:grid-cols-2" onSubmit={event => { event.preventDefault(); void upload(); }}>
            <p className="text-sm text-neutral-300 sm:col-span-2">{currentScans.length ? 'Puedes subir otro escaneo de esta versión (por ejemplo, con más firmas).' : `Sube el escaneo firmado de la versión ${document.version}.`} PDF, JPG o PNG de hasta 25 MB.</p>
            <div className="sm:col-span-2">
                <label htmlFor={`${ids}-file`} className="mb-2 block text-sm font-medium text-neutral-200">Archivo escaneado <span className="text-orange-400">*</span></label>
                <input key={fileKey} id={`${ids}-file`} type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" disabled={busy}
                    onChange={event => setFile(event.target.files?.[0] ?? null)}
                    className="block w-full text-sm text-neutral-300 file:mr-3 file:min-h-11 file:rounded-lg file:border-0 file:bg-neutral-700 file:px-4 file:text-sm file:font-medium file:text-white hover:file:bg-neutral-600" />
            </div>
            <div>
                <label htmlFor={`${ids}-date`} className="mb-2 block text-sm font-medium text-neutral-200">Fecha de firma <span className="text-orange-400">*</span></label>
                <input id={`${ids}-date`} type="date" max={todayIso()} className={control} value={signedOn} disabled={busy} onChange={event => setSignedOn(event.target.value)} />
            </div>
            <div>
                <label htmlFor={`${ids}-notes`} className="mb-2 block text-sm font-medium text-neutral-200">Notas</label>
                <input id={`${ids}-notes`} className={control} value={notes} maxLength={2000} disabled={busy} placeholder="Opcional" onChange={event => setNotes(event.target.value)} />
            </div>
            {pending ? <>
                <label className="flex min-h-11 items-start gap-3 text-sm text-neutral-200 sm:col-span-2">
                    <input type="checkbox" className="mt-1 h-5 w-5 accent-orange-600" checked={approve} disabled={busy} onChange={event => setApprove(event.target.checked)} />
                    <span>Este escaneo trae la firma de aprobación: dejar el documento vigente desde la fecha de firma.</span>
                </label>
                {approve ? <>
                    <div>
                        <label htmlFor={`${ids}-approver`} className="mb-2 block text-sm font-medium text-neutral-200">Aprobó <span className="text-orange-400">*</span></label>
                        <input id={`${ids}-approver`} className={control} value={approverName} maxLength={160} disabled={busy} onChange={event => setApproverName(event.target.value)} />
                    </div>
                    <div>
                        <label htmlFor={`${ids}-role`} className="mb-2 block text-sm font-medium text-neutral-200">Puesto de quien aprobó</label>
                        <input id={`${ids}-role`} className={control} value={approverRole} maxLength={160} disabled={busy} onChange={event => setApproverRole(event.target.value)} />
                    </div>
                </> : null}
            </> : null}
            <div className="sm:col-span-2">
                <button type="submit" className={primary} disabled={busy || !file}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />} Subir escaneo firmado</button>
            </div>
        </form> : null}
    </section>;
}
