"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
    getControlledDocumentAction, changeControlledDocumentStatusAction, obsoleteControlledDocumentAction,
    signControlledDocumentAction, deleteControlledDocumentAction,
} from '@/app/actions/documentAccess';
import { getDigitalVersionPdfAction } from '@/app/actions/digitalDocuments';
import {
    ArrowLeft, BookOpen, Save, RefreshCw, Edit2, CheckCircle2, X, Lock, History,
    Shield, ShieldCheck, FileText, Loader2, AlertCircle, ChevronDown, ChevronUp, Printer
} from "lucide-react";
import clsx from "clsx";
import { twMerge } from "tailwind-merge";
import SignaturePad from "@/components/manufacturing/SignaturePad";
import SignedScanPanel from "@/components/documents/SignedScanPanel";

function cn(...inputs: (string | undefined | null | false)[]) {
    return twMerge(clsx(inputs));
}

const STATUS_STYLES: Record<string, string> = {
    draft: "bg-neutral-500/10 text-neutral-300 border-neutral-500/30",
    in_review: "bg-amber-500/10 text-amber-300 border-amber-500/30",
    approved: "bg-emerald-500/10 text-emerald-300 border-emerald-500/30",
    obsolete: "bg-rose-500/10 text-rose-300 border-rose-500/30",
    pending_obsolete: "bg-violet-500/10 text-violet-300 border-violet-500/30",
};
const STATUS_LABEL: Record<string, string> = {
    draft: "Borrador", in_review: "En revisión", approved: "Vigente",
    obsolete: "Obsoleto", pending_obsolete: "Por obsolescer",
};

type Document = {
    id: string; folio: string; type_id: string; title: string;
    objective: string | null; scope: string | null; definitions: string | null;
    responsibilities: string | null; content: string; document_references: string | null;
    records: string | null; keywords: string | null;
    version: string; revision: number; status: string;
    effective_date: string | null; next_review_date: string | null;
    approval_name: string | null; approval_role: string | null;
    approval_signature_url: string | null; approval_signed_at: string | null;
    created_by: string | null; created_at: string; updated_at: string;
    type?: { code: string; name: string; prefix: string };
};
type Version = { id: string; version: string; revision: number; title: string; change_summary: string | null; changed_by: string | null; changed_at: string };
type Sig = { id: string; version: string; signer_name: string; signer_role: string | null; signature_url: string; signed_at: string; purpose: string };

export default function DocumentDetailPage({
    id: idProp,
    canEdit,
    canDelete,
}: {
    id: string;
    canEdit: boolean;
    canDelete: boolean;
}) {
    const router = useRouter();
    const id = idProp;

    const [doc, setDoc] = useState<Document | null>(null);
    const [versions, setVersions] = useState<Version[]>([]);
    const [signatures, setSignatures] = useState<Sig[]>([]);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [msg, setMsg] = useState<{ type: "error" | "success" | "info"; text: string } | null>(null);
    const [tab, setTab] = useState<"content" | "history" | "signatures">("content");
    const [showSignModal, setShowSignModal] = useState(false);
    const [signerName, setSignerName] = useState("");
    const [signerRole, setSignerRole] = useState("");

    const load = async () => {
        setLoading(true);
        try {
            const result = await getControlledDocumentAction(id);
            setDoc(result.document); setVersions(result.versions); setSignatures(result.signatures);
            setSignerName(result.viewer.fullName); setSignerRole(result.viewer.position);
        } catch (e: any) { setMsg({ type: "error", text: e?.message || "Error" }); }
        finally { setLoading(false); }
    };
    useEffect(() => { if (id) load(); }, [id]);

    const flash = (type: "error" | "success" | "info", text: string) => {
        setMsg({ type, text });
        setTimeout(() => setMsg(null), 4000);
    };
    const openVersionPdf = async (versionId: string) => {
        const popup = window.open('about:blank', '_blank');
        if (popup) popup.opener = null;
        try {
            const url = await getDigitalVersionPdfAction(doc!.id, versionId);
            if (popup) popup.location.href = url;
            else flash("info", "El PDF está listo. Permite las ventanas emergentes para abrirlo.");
        } catch (e) { popup?.close(); flash("error", e instanceof Error ? e.message : "No se pudo generar el PDF de la versión."); }
    };

    const changeStatus = async (newStatus: string) => {
        if (!canEdit) {
            flash("error", "No tienes permisos para cambiar el estatus del documento.");
            return;
        }
        if (!doc) return;
        setBusy(true);
        try {
            await changeControlledDocumentStatusAction({ documentId: doc.id, expectedRevision: doc.revision, status: newStatus });
            flash("success", `Estatus cambiado a ${STATUS_LABEL[newStatus]}.`);
            load();
        } catch (e: any) { flash("error", e?.message || "Error."); }
        finally { setBusy(false); }
    };

    const obsolete = async () => {
        if (!canEdit) {
            flash("error", "No tienes permisos para cambiar el estatus del documento.");
            return;
        }
        if (!doc) return;
        const reason = prompt("Motivo de obsolescencia:");
        if (reason === null) return;
        setBusy(true);
        try {
            await obsoleteControlledDocumentAction({ documentId: doc.id, expectedRevision: doc.revision, reason });
            flash("info", "Documento marcado como obsoleto.");
            load();
        } catch (e: any) { flash("error", e?.message || "Error."); }
        finally { setBusy(false); }
    };

    const handleSign = async (signatureDataUrl: string) => {
        if (!doc) return;
        if (!signerName.trim()) { flash("error", "Captura el nombre del firmante."); return; }
        setBusy(true);
        try {
            await signControlledDocumentAction({ documentId: doc.id, expectedRevision: doc.revision, signatureDataUrl });
            setShowSignModal(false);
            setSignerName(""); setSignerRole("");
            flash("success", "Firma registrada. Documento ahora vigente.");
            load();
        } catch (e: any) { flash("error", e?.message || "Error al firmar."); }
        finally { setBusy(false); }
    };

    const del = async () => {
        if (!canDelete) {
            flash("error", "No tienes permisos para eliminar documentos.");
            return;
        }
        if (!doc) return;
        if (!confirm("¿Eliminar este documento y todo su historial? Esta acción no se puede deshacer.")) return;
        try { await deleteControlledDocumentAction(doc.id); router.push('/documents'); }
        catch (error) { flash('error', error instanceof Error ? error.message : 'No se pudo eliminar el documento.'); }
    };

    if (loading) return <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center"><RefreshCw className="w-8 h-8 animate-spin text-violet-400" /></div>;
    if (!doc) return <div className="min-h-screen bg-[#0a0a0a] text-neutral-200 flex items-center justify-center">Documento no encontrado.</div>;

    return (
        <div className="min-h-screen bg-[#0a0a0a] text-neutral-200 p-3 sm:p-6 md:p-8 lg:p-10 font-[family-name:var(--font-sans)]">
            <div className="max-w-5xl mx-auto space-y-6">
                <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-neutral-800/40 p-6 rounded-3xl border border-neutral-700/50">
                    <div className="flex items-center gap-4">
                        <Link href="/documents" className="p-3 bg-neutral-800 hover:bg-neutral-700 rounded-xl text-neutral-400 hover:text-white border border-neutral-700">
                            <ArrowLeft className="w-5 h-5" />
                        </Link>
                        <div>
                            <div className="flex items-center gap-2 flex-wrap">
                                <h1 className="text-2xl font-bold text-white">{doc.title}</h1>
                                <span className="font-mono text-violet-300 text-xs bg-violet-500/10 px-2 py-0.5 rounded border border-violet-500/20">{doc.folio}</span>
                                <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-neutral-700 text-neutral-300 font-mono">v{doc.version}</span>
                                <span className={cn("text-[10px] font-semibold px-2 py-0.5 rounded-full border uppercase", STATUS_STYLES[doc.status])}>{STATUS_LABEL[doc.status]}</span>
                            </div>
                            <p className="text-xs text-neutral-500 mt-0.5">{doc.type?.name} · rev. {doc.revision} · autor: {doc.created_by || "—"}</p>
                        </div>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                        <Link href={`/documents/requests/new?target=${doc.id}`} className="text-sm flex items-center gap-1.5 bg-violet-500/10 hover:bg-violet-500/20 text-violet-200 border border-violet-500/30 px-3 py-2 rounded-lg">
                            <FileText className="w-4 h-4" /> Solicitar cambio
                        </Link>
                        {canEdit && (
                            <Link href={`/documents/new?id=${doc.id}`} className="text-sm flex items-center gap-1.5 bg-neutral-800 hover:bg-neutral-700 text-white px-3 py-2 rounded-lg border border-neutral-700">
                                <Edit2 className="w-4 h-4" /> Editar
                            </Link>
                        )}
                        {canEdit && doc.status === "draft" && (
                            <button onClick={() => changeStatus("in_review")} disabled={busy} className="text-sm bg-amber-500 hover:bg-amber-600 text-white px-3 py-2 rounded-lg font-semibold flex items-center gap-1.5">
                                Pasar a revisión
                            </button>
                        )}
                        {canEdit && (doc.status === "draft" || doc.status === "in_review") && (
                            <button onClick={() => setShowSignModal(true)} className="text-sm bg-emerald-500 hover:bg-emerald-600 text-white px-3 py-2 rounded-lg font-semibold flex items-center gap-1.5">
                                <ShieldCheck className="w-4 h-4" /> Firmar y aprobar
                            </button>
                        )}
                        {canEdit && doc.status === "approved" && (
                            <>
                                <button onClick={() => changeStatus("pending_obsolete")} className="text-sm bg-violet-500 hover:bg-violet-600 text-white px-3 py-2 rounded-lg font-semibold flex items-center gap-1.5">
                                    Marcar como a obsolescer
                                </button>
                                <button onClick={obsolete} className="text-sm bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 hover:text-white px-3 py-2 rounded-lg border border-rose-500/30 flex items-center gap-1.5">
                                    <X className="w-4 h-4" /> Obsoletar
                                </button>
                            </>
                        )}
                        {canDelete && (
                            <button onClick={del} className="text-sm text-red-300 hover:text-white bg-red-500/10 hover:bg-red-500/30 px-3 py-2 rounded-lg border border-red-500/30">
                                Eliminar
                            </button>
                        )}
                        {!canEdit && !canDelete && (
                            <span className="text-xs text-neutral-500 italic">Solo lectura — no tienes permisos de edición.</span>
                        )}
                    </div>
                </header>

                {msg && (
                    <div className={cn("p-3 rounded-xl border flex items-center gap-2",
                        msg.type === "error" ? "bg-red-500/10 border-red-500/30 text-red-300" :
                        msg.type === "success" ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300" :
                        "bg-sky-500/10 border-sky-500/30 text-sky-300"
                    )}>
                        {msg.type === "error" ? <AlertCircle className="w-4 h-4" /> : msg.type === "success" ? <CheckCircle2 className="w-4 h-4" /> : <History className="w-4 h-4" />} {msg.text}
                    </div>
                )}

                {/* Approval banner */}
                {doc.status === "approved" && (
                    <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-2xl p-4 flex items-center gap-4">
                        {doc.approval_signature_url ? <img src={doc.approval_signature_url} alt="firma" className="h-14 bg-neutral-900/50 rounded-lg p-1 border border-emerald-500/30" /> : null}
                        <div className="flex-1">
                            <p className="text-sm text-emerald-200 font-medium flex items-center gap-1.5">
                                <ShieldCheck className="w-4 h-4" /> Aprobado por {doc.approval_name} {doc.approval_role && `(${doc.approval_role})`}
                            </p>
                            <p className="text-xs text-emerald-300/80">Vigente desde {doc.effective_date ? new Date(doc.effective_date).toLocaleDateString() : "—"} {doc.next_review_date && `· próxima revisión: ${new Date(doc.next_review_date).toLocaleDateString()}`}</p>
                        </div>
                    </div>
                )}

                <SignedScanPanel documentId={doc.id} onChanged={load} />

                {/* Tabs */}
                <div className="flex flex-wrap gap-2">
                    {[
                        { k: "content", label: "Contenido" },
                        { k: "history", label: `Historial (${versions.length})` },
                        { k: "signatures", label: `Firmas (${signatures.length})` },
                    ].map(t => (
                        <button key={t.k} onClick={() => setTab(t.k as any)}
                            className={cn("text-sm px-4 py-2 rounded-xl border transition-colors",
                                tab === t.k ? "bg-violet-500/15 text-violet-300 border-violet-500/40" :
                                "bg-neutral-800/40 text-neutral-400 border-neutral-700/50 hover:bg-neutral-800"
                            )}>
                            {t.label}
                        </button>
                    ))}
                </div>

                {tab === "content" && (
                    <div className="space-y-3">
                        <DocSection title="Objetivo" content={doc.objective} />
                        <DocSection title="Alcance" content={doc.scope} />
                        <DocSection title="Definiciones" content={doc.definitions} />
                        <DocSection title="Responsabilidades" content={doc.responsibilities} />
                        <div className="bg-neutral-800/40 p-5 rounded-2xl border-2 border-violet-500/30">
                            <h3 className="text-sm font-bold text-violet-200 mb-2 flex items-center gap-2"><FileText className="w-4 h-4" /> Desarrollo / Procedimiento</h3>
                            <pre className="whitespace-pre-wrap text-sm text-neutral-200 font-mono">{doc.content}</pre>
                        </div>
                        <DocSection title="Referencias documentales" content={doc.document_references} />
                        <DocSection title="Registros asociados" content={doc.records} />
                    </div>
                )}

                {tab === "history" && (
                    <div className="bg-neutral-800/40 border border-neutral-700/50 rounded-2xl p-5">
                        <h3 className="text-sm font-semibold text-white flex items-center gap-2 mb-3">
                            <History className="w-4 h-4 text-violet-400" /> Historial de versiones
                        </h3>
                        {versions.length === 0 ? (
                            <p className="text-sm text-neutral-500 text-center py-6">Sin versiones anteriores. Cada cambio guarda aquí la versión que sustituye, marcada como obsoleta.</p>
                        ) : (
                            <ul className="space-y-2">
                                {versions.map(v => (
                                    <li key={v.id} className="bg-neutral-900/40 p-3 rounded-xl border border-neutral-700/30">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <span className="font-mono text-violet-300 text-xs">v{v.version} · rev. {v.revision}</span>
                                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded border bg-rose-500/10 text-rose-300 border-rose-500/30">Obsoleta</span>
                                            <span className="text-sm text-white font-medium">{v.title}</span>
                                            <span className="text-[10px] text-neutral-500 ml-auto">Sustituida el {new Date(v.changed_at).toLocaleString()}</span>
                                            <button onClick={() => void openVersionPdf(v.id)} className="text-xs bg-neutral-700/60 hover:bg-neutral-700 text-neutral-200 px-2 py-1 rounded-lg flex items-center gap-1"><Printer className="w-3.5 h-3.5" /> PDF</button>
                                        </div>
                                        {v.change_summary && <p className="text-xs text-neutral-400 mt-1">{v.change_summary}</p>}
                                        {v.changed_by && <p className="text-[10px] text-neutral-500">por {v.changed_by}</p>}
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                )}

                {tab === "signatures" && (
                    <div className="bg-neutral-800/40 border border-neutral-700/50 rounded-2xl p-5">
                        <h3 className="text-sm font-semibold text-white flex items-center gap-2 mb-3">
                            <ShieldCheck className="w-4 h-4 text-emerald-400" /> Firmas registradas
                        </h3>
                        {signatures.length === 0 ? (
                            <p className="text-sm text-neutral-500 text-center py-6">Sin firmas aún. Cambia el documento a "En revisión" o "Borrador" y firma desde los botones de arriba.</p>
                        ) : (
                            <ul className="space-y-3">
                                {signatures.map(s => (
                                    <li key={s.id} className="bg-neutral-900/40 p-3 rounded-xl border border-neutral-700/30 flex items-center gap-3">
                                        <img src={s.signature_url} alt="firma" className="h-12 bg-neutral-900 rounded-lg p-1 border border-neutral-700" />
                                        <div className="flex-1 min-w-0 min-w-0">
                                            <p className="text-sm text-white font-medium">{s.signer_name} {s.signer_role && <span className="text-neutral-500">· {s.signer_role}</span>}</p>
                                            <p className="text-[10px] text-neutral-500">v{s.version} · {new Date(s.signed_at).toLocaleString()} · {s.purpose}</p>
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                )}
            </div>

            {showSignModal && (
                <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setShowSignModal(false)}>
                    <div className="bg-neutral-900 border border-neutral-700 rounded-2xl p-6 max-w-2xl w-full max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
                        <h3 className="text-lg font-bold text-white flex items-center gap-2 mb-3">
                            <ShieldCheck className="w-5 h-5 text-emerald-400" /> Firmar y aprobar
                        </h3>
                        <p className="text-sm text-neutral-400 mb-3">
                            Vas a firmar <strong>{doc.folio} v{doc.version}</strong>: {doc.title}
                        </p>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-3">
                            <div>
                                <label className="text-xs text-neutral-400">Nombre del firmante *</label>
                                <input value={signerName} readOnly className="w-full mt-1 bg-neutral-900/50 border border-neutral-700 rounded-lg px-3 py-2 text-white text-sm" />
                            </div>
                            <div>
                                <label className="text-xs text-neutral-400">Cargo / Rol</label>
                                <input value={signerRole} readOnly className="w-full mt-1 bg-neutral-900/50 border border-neutral-700 rounded-lg px-3 py-2 text-white text-sm" />
                            </div>
                        </div>
                        <SignaturePad
                            onSave={handleSign}
                            saving={busy}
                            color="#10b981"
                            savingLabel="Firmando…"
                            saveLabel="Firmar y aprobar"
                        />
                        <button onClick={() => setShowSignModal(false)} className="text-xs text-neutral-500 hover:text-white mt-3">Cancelar</button>
                    </div>
                </div>
            )}
        </div>
    );
}

function DocSection({ title, content }: { title: string; content: string | null | undefined }) {
    if (!content) return null;
    return (
        <div className="bg-neutral-800/40 p-4 rounded-2xl border border-neutral-700/50">
            <h3 className="text-xs uppercase tracking-wider text-violet-300 mb-1.5 font-semibold">{title}</h3>
            <p className="text-sm text-neutral-200 whitespace-pre-wrap">{content}</p>
        </div>
    );
}
