/* eslint-disable @next/next/no-img-element */
"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import {
    AlertTriangle, ArrowLeft, CheckCircle2, ClipboardCheck, Download, ExternalLink, FileText, History, Loader2, PenLine, Plus,
    Printer, RefreshCw, ShieldCheck, Trash2, X,
} from "lucide-react";
import SignaturePad from "@/components/manufacturing/SignaturePad";
import { cn } from "@/app/manufacturing/shared";
import {
    closeRacAction, getRacAction, getRacPdfAction, registerActionProgressAction, signRacAction, submitAnalysisAction,
    verifyEffectivenessAction, verifyImplementationAction, type RacDetailData,
} from "@/app/actions/correctiveActions";
import { ACTION_TABLES, ACTION_TABLE_LABEL, formatDate, nameMatches, type ActionTable, type RacAction } from "@/lib/rac/tracking";
import { DueBadge, ProgressBar, StageBadge } from "../ui";

type Result = { ok: true } | { ok: false; error: string };
type Panel = "analysis" | "implementation" | "effectiveness" | "close" | "sign-originador" | "sign-asignado" | null;

const input = "w-full bg-neutral-900 border border-neutral-700 rounded-xl px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:ring-2 focus:ring-sky-500/40 disabled:opacity-60";
const btnPrimary = "inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold bg-sky-600 hover:bg-sky-500 text-white disabled:opacity-50";
const btnSecondary = "inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-sm font-medium border border-neutral-700 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 disabled:opacity-50";
const card = "bg-neutral-800/40 border border-neutral-700/50 rounded-3xl p-5 sm:p-6";

function Section({ title, icon, actions, children }: { title: string; icon?: ReactNode; actions?: ReactNode; children: ReactNode }) {
    return (
        <section className={card}>
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <h2 className="text-lg font-semibold text-white flex items-center gap-2">{icon}{title}</h2>
                {actions}
            </div>
            {children}
        </section>
    );
}

function Info({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
    return (
        <div className={wide ? "sm:col-span-2 lg:col-span-3" : ""}>
            <dt className="text-xs text-neutral-400">{label}</dt>
            <dd className="mt-1 text-sm text-neutral-100 whitespace-pre-wrap">{children || <span className="text-neutral-500">—</span>}</dd>
        </div>
    );
}

function Label({ text, htmlFor, children }: { text: string; htmlFor?: string; children: ReactNode }) {
    return <div><label htmlFor={htmlFor} className="block text-sm font-medium text-neutral-200 mb-1.5">{text}</label>{children}</div>;
}

function SignatureField({ label, value, onChange, width = 320 }: { label: string; value: string; onChange: (value: string) => void; width?: number }) {
    return (
        <div className="space-y-2">
            <p className="text-sm font-medium text-neutral-200">{label}</p>
            {value ? (
                <div className="flex flex-wrap items-end gap-3">
                    <div className="rounded-lg border border-neutral-700 p-2" style={{ background: "#fff" }}><img src={value} alt={label} className="h-20 max-w-full object-contain" /></div>
                    <button type="button" className={btnSecondary} onClick={() => onChange("")}>Cambiar firma</button>
                </div>
            ) : (
                <div className="max-w-full overflow-x-auto"><SignaturePad width={width} height={140} color="#0284c7" label="Firma con el dedo, stylus o mouse" saveLabel="Usar esta firma" onSave={onChange} /></div>
            )}
        </div>
    );
}

function Signed({ ok, label }: { ok: boolean; label: string }) {
    return <span className={cn("inline-flex items-center gap-1 text-xs", ok ? "text-emerald-300" : "text-neutral-500")}>{ok ? <CheckCircle2 className="w-3.5 h-3.5" /> : <PenLine className="w-3.5 h-3.5" />}{ok ? `${label}: firmada` : `${label}: sin firma`}</span>;
}

// --------------------------------------------------------------- formularios ----

function ProgressForm({ action, today, canSign, busy, onCancel, onSubmit }: {
    action: RacAction; today: string; canSign: boolean; busy: boolean; onCancel: () => void;
    onSubmit: (value: { fechaReal: string; evidencia: string; signature: string }) => void;
}) {
    const [fechaReal, setFechaReal] = useState(action.fechaReal || today);
    const [evidencia, setEvidencia] = useState(action.evidencia);
    const [signature, setSignature] = useState("");
    const id = `${action.table}-${action.index}`;
    return (
        <form className="grid gap-4 md:grid-cols-[12rem_1fr] bg-neutral-900/60 border border-sky-500/30 rounded-2xl p-4" onSubmit={(e) => { e.preventDefault(); onSubmit({ fechaReal, evidencia, signature }); }}>
            <Label text="Fecha real de implementación" htmlFor={`${id}-fecha`}>
                <input id={`${id}-fecha`} type="date" max={today} className={input} value={fechaReal} onChange={(e) => setFechaReal(e.target.value)} />
                <p className="text-[11px] text-neutral-500 mt-1">Déjala vacía si sólo actualizas la evidencia.</p>
            </Label>
            <Label text="Evidencia de implementación" htmlFor={`${id}-evidencia`}>
                <textarea id={`${id}-evidencia`} rows={3} className={input} value={evidencia} onChange={(e) => setEvidencia(e.target.value)}
                    placeholder="Qué se hizo y dónde está la evidencia (folio, documento, registro del ERP, foto…)" />
            </Label>
            {canSign && !action.firmado && <div className="md:col-span-2"><SignatureField label="Firma del responsable (opcional)" value={signature} onChange={setSignature} /></div>}
            <div className="md:col-span-2 flex flex-wrap justify-end gap-2">
                <button type="button" className={btnSecondary} onClick={onCancel} disabled={busy}>Cancelar</button>
                <button type="submit" className={btnPrimary} disabled={busy}>{busy && <Loader2 className="w-4 h-4 animate-spin" />} Guardar avance</button>
            </div>
        </form>
    );
}

type NewAction = { table: ActionTable; descripcion: string; responsable: string; fechaCompromiso: string };

function AnalysisForm({ data, busy, onCancel, onSubmit }: {
    data: RacDetailData; busy: boolean; onCancel: () => void;
    onSubmit: (value: { metodo: string; causa: string; newActions: NewAction[] }) => void;
}) {
    const [metodo, setMetodo] = useState(data.text["metodo-causa"] || "");
    const [causa, setCausa] = useState(data.text["causa-raiz"] || "");
    const [rows, setRows] = useState<NewAction[]>(() => data.rac.actions.some((a) => a.table === "acciones-correctivas") ? [] :
        [{ table: "acciones-correctivas", descripcion: "", responsable: data.rac.asignado, fechaCompromiso: "" }]);
    const update = (index: number, patch: Partial<NewAction>) => setRows((current) => current.map((row, i) => (i === index ? { ...row, ...patch } : row)));
    return (
        <form className="space-y-4 bg-neutral-900/60 border border-sky-500/30 rounded-2xl p-4" onSubmit={(e) => { e.preventDefault(); onSubmit({ metodo, causa, newActions: rows }); }}>
            <Label text="Método de análisis" htmlFor="metodo"><input id="metodo" className={input} value={metodo} onChange={(e) => setMetodo(e.target.value)} placeholder="Cinco porqués, Ishikawa…" /></Label>
            <Label text="Descripción y sustento de la causa raíz *" htmlFor="causa"><textarea id="causa" rows={6} className={input} value={causa} onChange={(e) => setCausa(e.target.value)} /></Label>
            <div className="space-y-3">
                <p className="text-sm font-medium text-neutral-200">Acciones nuevas {rows.length ? `(${rows.length})` : ""}</p>
                {rows.map((row, index) => (
                    <div key={index} className="grid gap-3 md:grid-cols-[11rem_1fr_14rem_10rem_auto] items-start border border-neutral-700 rounded-xl p-3">
                        <select aria-label="Tipo de acción" className={input} value={row.table} onChange={(e) => update(index, { table: e.target.value as ActionTable })}>
                            {ACTION_TABLES.map((table) => <option key={table} value={table}>{ACTION_TABLE_LABEL[table]}</option>)}
                        </select>
                        <textarea aria-label="Descripción" rows={2} className={input} value={row.descripcion} onChange={(e) => update(index, { descripcion: e.target.value })} placeholder="Descripción de la acción" />
                        <input aria-label="Responsable" className={input} value={row.responsable} onChange={(e) => update(index, { responsable: e.target.value })} placeholder="Responsable" />
                        <input aria-label="Fecha compromiso" type="date" className={input} value={row.fechaCompromiso} onChange={(e) => update(index, { fechaCompromiso: e.target.value })} />
                        <button type="button" aria-label={`Quitar acción nueva ${index + 1}`} className="p-2 rounded-lg text-rose-400 hover:bg-rose-500/10" onClick={() => setRows((current) => current.filter((_, i) => i !== index))}><Trash2 className="w-4 h-4" /></button>
                    </div>
                ))}
                <button type="button" className={btnSecondary} onClick={() => setRows((current) => [...current, { table: "acciones-correctivas", descripcion: "", responsable: "", fechaCompromiso: "" }])}><Plus className="w-4 h-4" /> Agregar acción</button>
                <p className="text-[11px] text-neutral-500">Para cambiar acciones ya registradas, edita la captura en Documentos.</p>
            </div>
            <div className="flex flex-wrap justify-end gap-2">
                <button type="button" className={btnSecondary} onClick={onCancel} disabled={busy}>Cancelar</button>
                <button type="submit" className={btnPrimary} disabled={busy}>{busy && <Loader2 className="w-4 h-4 animate-spin" />} Guardar análisis</button>
            </div>
        </form>
    );
}

function VerifyForm({ kind, data, busy, onCancel, onSubmit }: {
    kind: "implementation" | "effectiveness"; data: RacDetailData; busy: boolean; onCancel: () => void;
    onSubmit: (value: { resultado: "Sí" | "No" | "Pendiente"; comentarios: string; fecha: string; signature: string }) => void;
}) {
    const impl = kind === "implementation";
    const current = impl ? data.rac.implementacion : data.rac.eficacia;
    const [resultado, setResultado] = useState<"Sí" | "No" | "Pendiente">(current === "Sí" || current === "No" ? current : impl ? "Sí" : "Pendiente");
    const [comentarios, setComentarios] = useState(data.text[impl ? "comentarios-implementacion" : "comentarios-eficacia"] || "");
    const scheduled = impl ? "" : data.rac.fechaEficacia;
    const [fecha, setFecha] = useState(data.text[impl ? "fecha-verificacion-implementacion" : "fecha-verificacion-eficacia"] || (impl ? data.today : scheduled));
    const [signature, setSignature] = useState("");
    const decided = resultado !== "Pendiente";
    return (
        <form className="space-y-4 bg-neutral-900/60 border border-sky-500/30 rounded-2xl p-4" onSubmit={(e) => { e.preventDefault(); onSubmit({ resultado, comentarios, fecha, signature }); }}>
            <div className="grid gap-4 md:grid-cols-2">
                <Label text={impl ? "¿Se implementaron las acciones?" : "¿Las acciones fueron eficaces?"} htmlFor={`${kind}-resultado`}>
                    <select id={`${kind}-resultado`} className={input} value={resultado} onChange={(e) => {
                        const next = e.target.value as "Sí" | "No" | "Pendiente";
                        setResultado(next);
                        if (!impl) setFecha(next === "Pendiente" ? scheduled : data.today);
                    }}>
                        <option value="Sí">Sí</option><option value="No">No</option><option value="Pendiente">Pendiente</option>
                    </select>
                </Label>
                <Label text={!impl && !decided ? "Fecha programada de verificación" : "Fecha de verificación"} htmlFor={`${kind}-fecha`}>
                    <input id={`${kind}-fecha`} type="date" className={input} max={decided ? data.today : undefined} value={fecha} onChange={(e) => setFecha(e.target.value)} />
                </Label>
            </div>
            <Label text={impl ? "Comentarios y evidencia de implementación" : "Comentarios y evidencia de eficacia"} htmlFor={`${kind}-comentarios`}>
                <textarea id={`${kind}-comentarios`} rows={5} className={input} value={comentarios} onChange={(e) => setComentarios(e.target.value)}
                    placeholder={impl ? "Qué se revisó para confirmar que cada acción se hizo." : "Resultado medido contra el criterio de eficacia y la evidencia revisada."} />
            </Label>
            {!impl && resultado === "No" && <p className="text-sm text-amber-300 flex items-start gap-2"><AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" /> Si las acciones no fueron eficaces, al cerrar esta RAC abre una nueva para volver a analizar la causa.</p>}
            {decided ? <SignatureField label={`Firma de verificación (${data.userName})`} value={signature} onChange={setSignature} />
                : <p className="text-xs text-neutral-500">Mientras quede pendiente no se pide firma; sólo se guardan los comentarios y la fecha.</p>}
            <div className="flex flex-wrap justify-end gap-2">
                <button type="button" className={btnSecondary} onClick={onCancel} disabled={busy}>Cancelar</button>
                <button type="submit" className={btnPrimary} disabled={busy || (decided && !signature)}>{busy && <Loader2 className="w-4 h-4 animate-spin" />} Guardar verificación</button>
            </div>
        </form>
    );
}

function SignForm({ who, name, busy, onCancel, onSubmit }: { who: string; name: string; busy: boolean; onCancel: () => void; onSubmit: (signature: string) => void }) {
    const [signature, setSignature] = useState("");
    return (
        <div className="space-y-3 bg-neutral-900/60 border border-sky-500/30 rounded-2xl p-4">
            <SignatureField label={`Firma del ${who} (${name})`} value={signature} onChange={setSignature} />
            <div className="flex flex-wrap justify-end gap-2">
                <button type="button" className={btnSecondary} onClick={onCancel} disabled={busy}>Cancelar</button>
                <button type="button" className={btnPrimary} disabled={busy || !signature} onClick={() => onSubmit(signature)}>{busy && <Loader2 className="w-4 h-4 animate-spin" />} Registrar firma</button>
            </div>
        </div>
    );
}

function CloseForm({ data, busy, onCancel, onSubmit }: { data: RacDetailData; busy: boolean; onCancel: () => void; onSubmit: (value: { comentarios: string; signature: string }) => void }) {
    const [comentarios, setComentarios] = useState(data.text["comentarios-generales"] || "");
    const [signature, setSignature] = useState("");
    return (
        <div className="space-y-4 bg-neutral-900/60 border border-emerald-500/30 rounded-2xl p-4">
            <Label text="Comentarios generales del cierre" htmlFor="cierre-comentarios"><textarea id="cierre-comentarios" rows={4} className={input} value={comentarios} onChange={(e) => setComentarios(e.target.value)} /></Label>
            <SignatureField width={250} label={`Firma de cierre de Coordinación ISO (${data.userName})`} value={signature} onChange={setSignature} />
            <p className="text-xs text-neutral-400">Al cerrar, la RAC se finaliza con fecha de hoy ({formatDate(data.today)}). Su registro y su PDF ya no se podrán modificar.</p>
            <div className="flex flex-wrap justify-end gap-2">
                <button type="button" className={btnSecondary} onClick={onCancel} disabled={busy}>Cancelar</button>
                <button type="button" className={cn(btnPrimary, "bg-emerald-600 hover:bg-emerald-500")} disabled={busy || !signature}
                    onClick={() => { if (window.confirm("¿Cerrar la RAC? La captura quedará finalizada y no se podrá modificar.")) onSubmit({ comentarios, signature }); }}>
                    {busy && <Loader2 className="w-4 h-4 animate-spin" />} Cerrar RAC
                </button>
            </div>
        </div>
    );
}

// ------------------------------------------------------------------ página ----

export default function RacDetailClient({ entryId, canOpenDocuments }: { entryId: string; canOpenDocuments: boolean }) {
    const [data, setData] = useState<RacDetailData | null>(null);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [notice, setNotice] = useState<{ error: boolean; text: string } | null>(null);
    const [editingRow, setEditingRow] = useState<string | null>(null);
    const [panel, setPanel] = useState<Panel>(null);

    const load = useCallback(async () => {
        const result = await getRacAction(entryId);
        if (result.ok) setData(result.data);
        else setNotice({ error: true, text: result.error });
        setLoading(false);
    }, [entryId]);
    useEffect(() => { void load(); }, [load]);

    const run = async (task: () => Promise<Result>, success: string) => {
        setBusy(true); setNotice(null);
        try {
            const result = await task();
            if (!result.ok) { setNotice({ error: true, text: result.error }); return; }
            setNotice({ error: false, text: success });
            setEditingRow(null); setPanel(null);
            await load();
        } catch {
            setNotice({ error: true, text: "No se pudo guardar. Revisa tu conexión e intenta de nuevo." });
        } finally { setBusy(false); }
    };

    const openPdf = async (download: boolean) => {
        const popup = download ? null : window.open("about:blank", "_blank");
        if (popup) popup.opener = null;
        const result = await getRacPdfAction(entryId, undefined, download);
        if (!result.ok) { popup?.close(); setNotice({ error: true, text: result.error }); return; }
        if (download) { const link = document.createElement("a"); link.href = result.data; link.rel = "noopener"; link.click(); }
        else if (popup) popup.location.href = result.data;
        else setNotice({ error: false, text: "Permite las ventanas emergentes para abrir el PDF." });
    };

    if (loading && !data) return <div className="min-h-screen bg-[#0a0a0a] p-10 text-center text-neutral-400">Cargando RAC…</div>;
    if (!data) return (
        <div className="min-h-screen bg-[#0a0a0a] p-10 text-center space-y-4">
            <p className="text-rose-300">{notice?.text || "No se pudo cargar la RAC."}</p>
            <Link href="/corrective-actions" className={btnSecondary}>Volver a las RAC</Link>
        </div>
    );

    const { rac, allowed, signed, text } = data;
    const expectedRevision = rac.entryRevision;
    const closed = rac.entryStatus === "finalized";
    const locked = data.templateStale && !closed;
    const can = (flag: boolean) => flag && !locked;
    const docHref = `/documents/${rac.documentId}?entry=${rac.entryId}`;

    return (
        <div className="min-h-screen bg-[#0a0a0a] text-neutral-200 p-3 sm:p-6 md:p-8 lg:p-10 font-[family-name:var(--font-sans)]">
            <div className="max-w-[1400px] mx-auto space-y-6">
                <header className="bg-neutral-800/40 p-6 rounded-3xl border border-neutral-700/50">
                    <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                        <div className="flex items-start gap-4 min-w-0">
                            <Link href="/corrective-actions" aria-label="Volver a las RAC" className="p-3 bg-neutral-800 hover:bg-neutral-700 rounded-xl text-neutral-400 hover:text-white border border-neutral-700 shrink-0"><ArrowLeft className="w-5 h-5" /></Link>
                            <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-3">
                                    <h1 className="text-3xl font-bold text-white font-mono">{rac.numero}</h1>
                                    <StageBadge stage={rac.stage} />
                                    {rac.categoria && <span className={cn("text-xs px-2 py-1 rounded-lg border", rac.categoria === "No conformidad mayor" ? "text-rose-300 border-rose-500/30 bg-rose-500/10" : "text-neutral-300 border-neutral-700")}>{rac.categoria}</span>}
                                </div>
                                <p className="text-neutral-300 mt-1">{rac.proceso}{rac.area ? ` · ${rac.area}` : ""}</p>
                                <p className="text-xs text-neutral-500 mt-1 font-mono">{rac.folio} · revisión {rac.entryRevision} · {closed ? "finalizada" : "borrador"} · última actualización de {rac.updatedByName}</p>
                            </div>
                        </div>
                        <div className="flex flex-wrap gap-2">
                            <button className={btnSecondary} onClick={() => { setLoading(true); void load(); }} disabled={loading}><RefreshCw className={cn("w-4 h-4", loading && "animate-spin")} /> Actualizar</button>
                            <button className={btnSecondary} onClick={() => void openPdf(false)}><Printer className="w-4 h-4" /> Ver / imprimir PDF</button>
                            <button className={btnSecondary} onClick={() => void openPdf(true)}><Download className="w-4 h-4" /> Descargar</button>
                            {canOpenDocuments && <Link href={docHref} className={btnSecondary}><ExternalLink className="w-4 h-4" /> Abrir en Documentos</Link>}
                        </div>
                    </div>
                </header>

                {notice && (
                    <div role={notice.error ? "alert" : "status"} className={cn("rounded-xl border p-3 text-sm flex items-start justify-between gap-3",
                        notice.error ? "border-rose-500/30 bg-rose-500/10 text-rose-300" : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300")}>
                        <span>{notice.text}</span>
                        <button aria-label="Cerrar aviso" onClick={() => setNotice(null)} className="opacity-70 hover:opacity-100"><X className="w-4 h-4" /></button>
                    </div>
                )}
                {locked && (
                    <p role="alert" className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-300">
                        Esta RAC se capturó con una versión anterior del formato ISO-F-08 y ya no se puede actualizar desde aquí. Consulta su PDF y registra el seguimiento en una RAC nueva con el formato vigente.
                    </p>
                )}

                <div className="grid gap-6 xl:grid-cols-[1fr_22rem]">
                    <div className="space-y-6 min-w-0">
                        <Section title="Hallazgo" icon={<FileText className="w-5 h-5 text-neutral-400" />}>
                            <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                                <Info label="Originador o auditor">{rac.originador}</Info>
                                <Info label="Asignado o auditado">{rac.asignado}</Info>
                                <Info label="Origen">{rac.origen}</Info>
                                <Info label="Fecha de origen">{formatDate(rac.fechaApertura)}</Info>
                                <Info label="Fecha de asignación">{formatDate(text["fecha-asignacion"])}</Info>
                                <Info label="Requisito">{rac.requisito}</Info>
                                <Info label="Descripción del hallazgo y sus impactos" wide>{rac.descripcion}</Info>
                                <Info label="Hallazgo escrito contra" wide>{text["hallazgo-contra"]}</Info>
                            </dl>
                            <details className="mt-4 rounded-xl border border-neutral-700 p-3">
                                <summary className="cursor-pointer text-sm font-medium text-neutral-300">Evidencia objetiva</summary>
                                <p className="mt-3 text-sm text-neutral-200 whitespace-pre-wrap">{text["evidencia-hallazgo"] || "—"}</p>
                            </details>
                        </Section>

                        {!closed && (!signed.originador || !signed.asignado) && (
                            <Section title="Firmas de apertura pendientes" icon={<PenLine className="w-5 h-5 text-amber-400" />}>
                                <p className="text-sm text-neutral-400 mb-3">El formato exige estas firmas para cerrar la RAC. Cada persona firma con su propia sesión.</p>
                                <ul className="space-y-3">
                                    {([["originador", "originador", rac.originador, signed.originador, allowed.signOriginador], ["asignado", "asignado", rac.asignado, signed.asignado, allowed.signAsignado]] as const).map(([role, who, name, isSigned, mayAct]) => (
                                        <li key={role} className="space-y-3">
                                            <div className="flex flex-wrap items-center justify-between gap-3">
                                                <span className="text-sm"><span className="text-neutral-400">Firma del {who}:</span> {name || "—"} · <Signed ok={isSigned} label="Firma" /></span>
                                                {!isSigned && can(mayAct) && panel !== `sign-${role}` && <button className={btnPrimary} onClick={() => setPanel(`sign-${role}`)}><PenLine className="w-4 h-4" /> Firmar</button>}
                                                {!isSigned && !mayAct && <span className="text-xs text-neutral-500">La registra {name || "la persona indicada"}.</span>}
                                            </div>
                                            {panel === `sign-${role}` && <SignForm who={who} name={name} busy={busy} onCancel={() => setPanel(null)}
                                                onSubmit={(signature) => void run(() => signRacAction({ entryId, expectedRevision, role, signature }), "Firma registrada.")} />}
                                        </li>
                                    ))}
                                </ul>
                            </Section>
                        )}

                        <Section title="Análisis de causa raíz" icon={<ClipboardCheck className="w-5 h-5 text-sky-400" />}
                            actions={can(allowed.analysis) && panel !== "analysis" ? <button className={btnSecondary} onClick={() => setPanel("analysis")}><PenLine className="w-4 h-4" /> {text["causa-raiz"] ? "Editar análisis o agregar acciones" : "Capturar análisis"}</button> : null}>
                            {panel === "analysis" ? (
                                <AnalysisForm data={data} busy={busy} onCancel={() => setPanel(null)}
                                    onSubmit={(value) => void run(() => submitAnalysisAction({ entryId, expectedRevision, ...value }), "Análisis guardado.")} />
                            ) : (
                                <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                                    <Info label="Método">{text["metodo-causa"]}</Info>
                                    <Info label="Fecha objetivo del análisis">{formatDate(rac.fechaObjetivoAnalisis)}</Info>
                                    <Info label="Fecha real de entrega">{formatDate(rac.fechaRealAnalisis)}</Info>
                                    <Info label="Causa raíz" wide>{text["causa-raiz"]}</Info>
                                </dl>
                            )}
                        </Section>

                        <Section title="Acciones" icon={<ShieldCheck className="w-5 h-5 text-sky-400" />} actions={<ProgressBar done={rac.actionsDone} total={rac.actions.length} />}>
                            <div className="space-y-6">
                                {ACTION_TABLES.map((table) => {
                                    const rows = rac.actions.filter((action) => action.table === table);
                                    return (
                                        <div key={table}>
                                            <h3 className="text-sm font-semibold text-neutral-300 mb-2">{table === "correcciones" ? "Correcciones (eliminan la no conformidad)" : "Acciones correctivas (eliminan la causa raíz)"}</h3>
                                            {rows.length === 0 ? <p className="text-sm text-neutral-500">Sin registros.</p> : (
                                                <ul className="space-y-3">
                                                    {rows.map((action) => {
                                                        const key = `${action.table}:${action.index}`;
                                                        const mayEdit = can(allowed.progressRows.includes(key));
                                                        return (
                                                            <li key={key} className={cn("rounded-2xl border p-4", action.state === "overdue" ? "border-rose-500/30" : "border-neutral-700")}>
                                                                <div className="flex flex-col md:flex-row md:items-start gap-3">
                                                                    <span className="font-mono text-xs text-neutral-500 pt-0.5 shrink-0">{ACTION_TABLE_LABEL[action.table]} {action.number}</span>
                                                                    <div className="flex-1 min-w-0 space-y-2">
                                                                        <p className="text-sm text-neutral-100 whitespace-pre-wrap">{action.descripcion}</p>
                                                                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-neutral-400">
                                                                            <span>Responsable: <span className="text-neutral-200">{action.responsable || "—"}</span></span>
                                                                            <span>Compromiso: <span className="text-neutral-200">{formatDate(action.fechaCompromiso) || "—"}</span></span>
                                                                            {action.fechaReal && <span>Real: <span className="text-emerald-300">{formatDate(action.fechaReal)}</span></span>}
                                                                            <Signed ok={action.firmado} label="Responsable" />
                                                                        </div>
                                                                        {action.evidencia && <p className="text-xs text-neutral-300 whitespace-pre-wrap border-l-2 border-neutral-700 pl-3">{action.evidencia}</p>}
                                                                    </div>
                                                                    <div className="flex md:flex-col items-start md:items-end gap-2 shrink-0">
                                                                        <DueBadge state={action.state} />
                                                                        {mayEdit && editingRow !== key && <button className={btnSecondary} onClick={() => setEditingRow(key)}><PenLine className="w-4 h-4" /> Registrar avance</button>}
                                                                    </div>
                                                                </div>
                                                                {editingRow === key && (
                                                                    <div className="mt-4">
                                                                        <ProgressForm action={action} today={data.today} busy={busy} canSign={nameMatches(data.userName, action.responsable)} onCancel={() => setEditingRow(null)}
                                                                            onSubmit={(value) => void run(() => registerActionProgressAction({ entryId, expectedRevision, table: action.table, index: action.index, ...value }), "Avance guardado.")} />
                                                                    </div>
                                                                )}
                                                            </li>
                                                        );
                                                    })}
                                                </ul>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        </Section>

                        <Section title="Verificación" icon={<CheckCircle2 className="w-5 h-5 text-violet-400" />}>
                            <div className="grid gap-6 lg:grid-cols-2">
                                {(["implementation", "effectiveness"] as const).map((kind) => {
                                    const impl = kind === "implementation";
                                    const value = impl ? rac.implementacion : rac.eficacia;
                                    return (
                                        <div key={kind} className={cn("space-y-3", panel === kind && "lg:col-span-2")}>
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                <h3 className="text-sm font-semibold text-neutral-200">{impl ? "Implementación" : "Eficacia"}</h3>
                                                <span className={cn("text-xs px-2 py-0.5 rounded-md border", value === "Sí" ? "text-emerald-300 border-emerald-500/30" : value === "No" ? "text-rose-300 border-rose-500/30" : "text-amber-300 border-amber-500/30")}>{value}</span>
                                            </div>
                                            {panel === kind ? (
                                                <VerifyForm kind={kind} data={data} busy={busy} onCancel={() => setPanel(null)}
                                                    onSubmit={(input) => void run(() => (impl ? verifyImplementationAction : verifyEffectivenessAction)({ entryId, expectedRevision, ...input }), "Verificación guardada.")} />
                                            ) : (
                                                <>
                                                    <p className="text-sm text-neutral-300 whitespace-pre-wrap">{text[impl ? "comentarios-implementacion" : "comentarios-eficacia"] || <span className="text-neutral-500">Sin comentarios.</span>}</p>
                                                    <p className="text-xs text-neutral-400">
                                                        {text[impl ? "verificador-implementacion" : "verificador-eficacia"] || "Sin verificador"}
                                                        {impl ? (text["fecha-verificacion-implementacion"] ? ` · ${formatDate(text["fecha-verificacion-implementacion"])}` : "")
                                                            : rac.fechaEficacia ? ` · ${value === "Pendiente" ? "programada para el" : ""} ${formatDate(rac.fechaEficacia)}` : ""}
                                                    </p>
                                                    <Signed ok={impl ? signed.implementacion : signed.eficacia} label="Verificación" />
                                                    {can(allowed.verify) && <div><button className={btnSecondary} onClick={() => setPanel(kind)}><PenLine className="w-4 h-4" /> {impl ? "Verificar implementación" : value === "Pendiente" ? "Verificar o reprogramar" : "Actualizar verificación"}</button></div>}
                                                </>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        </Section>
                    </div>

                    <aside className="space-y-6">
                        <section className={card}>
                            <h2 className="text-lg font-semibold text-white mb-3">Fechas</h2>
                            {rac.dues.length === 0 ? <p className="text-sm text-neutral-400">{closed ? `Cerrada el ${formatDate(rac.fechaCierre)}.` : "Sin fechas pendientes."}</p> : (
                                <ul className="space-y-3">
                                    {rac.dues.map((due, index) => (
                                        <li key={index} className="space-y-1">
                                            <DueBadge state={due.state} date={due.date} />
                                            <p className="text-sm text-neutral-200">{due.label}</p>
                                            {due.responsable && <p className="text-xs text-neutral-500">{due.responsable}</p>}
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </section>

                        <section className={card}>
                            <h2 className="text-lg font-semibold text-white mb-3">Cierre</h2>
                            {closed ? (
                                <div className="space-y-2 text-sm">
                                    <p className="flex items-center gap-2 text-emerald-300"><CheckCircle2 className="w-4 h-4" /> {rac.stage === "closed_ineffective" ? "Cerrada no eficaz" : "Cerrada eficaz"} el {formatDate(rac.fechaCierre)}</p>
                                    <p className="text-neutral-400">Coordinación ISO: {text["coordinador-iso"] || "—"}</p>
                                    {text["comentarios-generales"] && <p className="text-neutral-300 whitespace-pre-wrap">{text["comentarios-generales"]}</p>}
                                </div>
                            ) : panel === "close" ? (
                                <CloseForm data={data} busy={busy} onCancel={() => setPanel(null)}
                                    onSubmit={(value) => void run(() => closeRacAction({ entryId, expectedRevision, comentariosGenerales: value.comentarios, signature: value.signature }), "RAC cerrada. Su PDF final quedó archivado.")} />
                            ) : (
                                <div className="space-y-3">
                                    {data.closeBlockers.length ? (
                                        <>
                                            <p className="text-sm text-neutral-400">Para cerrar falta:</p>
                                            <ul className="space-y-1.5 text-sm text-neutral-300 list-disc pl-5">{data.closeBlockers.map((item) => <li key={item}>{item}</li>)}</ul>
                                        </>
                                    ) : <p className="text-sm text-emerald-300">Todo listo para cerrar.</p>}
                                    {can(allowed.close) && <button className={cn(btnPrimary, "w-full bg-emerald-600 hover:bg-emerald-500")} disabled={data.closeBlockers.length > 0} onClick={() => setPanel("close")}><CheckCircle2 className="w-4 h-4" /> Cerrar RAC</button>}
                                    {rac.eficacia === "No" && data.racDocumentId && canOpenDocuments && <Link href={`/documents/${data.racDocumentId}?new=1`} className={cn(btnSecondary, "w-full")}><Plus className="w-4 h-4" /> Abrir nueva RAC</Link>}
                                </div>
                            )}
                        </section>

                        <section className={card}>
                            <h2 className="text-lg font-semibold text-white mb-3 flex items-center gap-2"><History className="w-5 h-5 text-neutral-400" /> Historial</h2>
                            <ol className="space-y-4">
                                {data.timeline.map((item) => (
                                    <li key={item.revision} className="border-l-2 border-neutral-700 pl-3">
                                        <p className="text-xs text-neutral-500">Rev. {item.revision} · {new Date(item.at).toLocaleString("es-MX", { timeZone: "America/Chihuahua", dateStyle: "medium", timeStyle: "short" })}</p>
                                        <p className="text-xs text-neutral-400">{item.by}</p>
                                        <ul className="mt-1 space-y-0.5">{item.changes.map((change, index) => <li key={index} className="text-sm text-neutral-200">{change}</li>)}</ul>
                                    </li>
                                ))}
                            </ol>
                        </section>
                    </aside>
                </div>
            </div>
        </div>
    );
}
