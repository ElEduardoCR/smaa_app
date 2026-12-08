"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowLeft, CheckCircle2, ClipboardCheck, Clock, FileSpreadsheet, Plus, RefreshCw, Search, ShieldCheck, User } from "lucide-react";
import { cn } from "@/app/manufacturing/shared";
import { generateLogCutAction, listRacsAction, type RacListData, type RacListItem } from "@/app/actions/correctiveActions";
import { OPEN_STAGES, RAC_STAGE_SHORT, formatDate, type RacStage } from "@/lib/rac/tracking";
import { DueBadge, ProgressBar, StageBadge } from "./ui";

type Quick = "open" | "overdue" | "due_soon" | "implemented" | "closed" | "mine" | "all";

const QUICK: { key: Quick; label: string; Icon: typeof Clock; tone: string }[] = [
    { key: "open", label: "Abiertas", Icon: ClipboardCheck, tone: "text-sky-300" },
    { key: "overdue", label: "Con fechas vencidas", Icon: AlertTriangle, tone: "text-rose-300" },
    { key: "due_soon", label: "Por vencer (7 días)", Icon: Clock, tone: "text-amber-300" },
    { key: "implemented", label: "Eficacia pendiente", Icon: ShieldCheck, tone: "text-violet-300" },
    { key: "closed", label: "Cerradas", Icon: CheckCircle2, tone: "text-emerald-300" },
];

function matchesQuick(rac: RacListItem, quick: Quick): boolean {
    const open = OPEN_STAGES.includes(rac.stage);
    switch (quick) {
        case "open": return open;
        case "overdue": return open && rac.overdueCount > 0;
        case "due_soon": return open && rac.overdueCount === 0 && rac.dueSoonCount > 0;
        case "implemented": return rac.stage === "implemented";
        case "closed": return !open;
        case "mine": return open && rac.mine;
        default: return true;
    }
}

export default function CorrectiveActionsClient() {
    const router = useRouter();
    const [data, setData] = useState<RacListData | null>(null);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [notice, setNotice] = useState<{ error: boolean; text: string; href?: string } | null>(null);
    const [quick, setQuick] = useState<Quick>("open");
    const [stage, setStage] = useState<RacStage | "">("");
    const [process, setProcess] = useState("");
    const [owner, setOwner] = useState("");
    const [category, setCategory] = useState("");
    const [query, setQuery] = useState("");

    const [reloadKey, setReloadKey] = useState(0);
    useEffect(() => {
        let active = true;
        listRacsAction().then((result) => {
            if (!active) return;
            if (result.ok) setData(result.data);
            else setNotice({ error: true, text: result.error });
            setLoading(false);
        });
        return () => { active = false; };
    }, [reloadKey]);
    const refresh = () => { setLoading(true); setReloadKey((key) => key + 1); };

    const racs = useMemo(() => data?.racs ?? [], [data]);
    const options = useMemo(() => ({
        processes: Array.from(new Set(racs.map((r) => r.proceso).filter(Boolean))).sort(),
        owners: Array.from(new Set(racs.map((r) => r.asignado).filter(Boolean))).sort(),
        categories: Array.from(new Set(racs.map((r) => r.categoria).filter(Boolean))).sort(),
    }), [racs]);
    const counts = useMemo(() => Object.fromEntries((["open", "overdue", "due_soon", "implemented", "closed", "mine", "all"] as Quick[])
        .map((key) => [key, racs.filter((r) => matchesQuick(r, key)).length])) as Record<Quick, number>, [racs]);
    const visible = useMemo(() => {
        const text = query.trim().toLowerCase();
        return racs.filter((r) => matchesQuick(r, quick)
            && (!stage || r.stage === stage) && (!process || r.proceso === process) && (!owner || r.asignado === owner)
            && (!category || r.categoria === category)
            && (!text || [r.numero, r.folio, r.proceso, r.area, r.asignado, r.descripcion, r.requisito, ...r.responsables].join(" ").toLowerCase().includes(text)));
    }, [racs, quick, stage, process, owner, category, query]);

    const generateCut = async () => {
        if (!window.confirm("Se creará una nueva captura de la bitácora ISO-F-18 en borrador con el estado actual de todas las RAC. ¿Continuar?")) return;
        setBusy(true); setNotice(null);
        const result = await generateLogCutAction();
        setBusy(false);
        if (!result.ok) { setNotice({ error: true, text: result.error }); return; }
        setNotice({ error: false, text: `Corte ${result.data.folio} guardado en borrador. Revísalo, completa el análisis y fírmalo en Documentos.`, href: `/documents/${result.data.documentId}?entry=${result.data.id}` });
        refresh();
    };

    const filtersActive = !!(stage || process || owner || category || query);
    const selectClass = "bg-neutral-900 border border-neutral-700 rounded-xl px-3 py-2 text-sm text-neutral-200 focus:outline-none focus:ring-2 focus:ring-sky-500/40";

    return (
        <div className="min-h-screen bg-[#0a0a0a] text-neutral-200 p-3 sm:p-6 md:p-8 lg:p-10 font-[family-name:var(--font-sans)]">
            <div className="max-w-[1800px] mx-auto space-y-6">
                <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-neutral-800/40 p-6 rounded-3xl border border-neutral-700/50 backdrop-blur-sm">
                    <div className="flex items-center gap-4">
                        <Link href="/" aria-label="Volver al inicio" className="p-3 bg-neutral-800 hover:bg-neutral-700 rounded-xl transition-colors text-neutral-400 hover:text-white border border-neutral-700"><ArrowLeft className="w-5 h-5" /></Link>
                        <div>
                            <h1 className="text-3xl font-bold text-white flex items-center gap-3"><ClipboardCheck className="w-8 h-8 text-rose-400" /> Acciones correctivas</h1>
                            <p className="text-neutral-400 text-sm mt-1 max-w-3xl">Seguimiento de las RAC registradas en ISO-F-08. Cada avance guarda una nueva revisión de la RAC con su PDF; la RAC se cierra sólo después de verificar la eficacia.</p>
                        </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <button onClick={refresh} className="p-2 text-neutral-400 hover:text-white hover:bg-neutral-700 rounded-lg flex items-center gap-2 text-sm" disabled={loading}>
                            <RefreshCw className={cn("w-4 h-4", loading && "animate-spin text-sky-400")} /> Actualizar
                        </button>
                        {data?.access.create && data.logDocumentId && (
                            <button onClick={() => void generateCut()} disabled={busy || loading} className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium border border-neutral-700 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 disabled:opacity-50">
                                <FileSpreadsheet className="w-4 h-4" /> Generar corte ISO-F-18
                            </button>
                        )}
                        {data?.racDocumentId && (
                            <Link href={`/documents/${data.racDocumentId}?new=1`} className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold bg-sky-600 hover:bg-sky-500 text-white">
                                <Plus className="w-4 h-4" /> Nueva RAC
                            </Link>
                        )}
                    </div>
                </header>

                {notice && (
                    <div role={notice.error ? "alert" : "status"} className={cn("rounded-xl border p-3 text-sm flex flex-wrap items-center justify-between gap-3",
                        notice.error ? "border-rose-500/30 bg-rose-500/10 text-rose-300" : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300")}>
                        <span>{notice.text}</span>
                        {notice.href && <Link href={notice.href} className="underline font-medium">Abrir el corte</Link>}
                    </div>
                )}

                <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">
                    {QUICK.map(({ key, label, Icon, tone }) => (
                        <button key={key} onClick={() => setQuick(quick === key ? "all" : key)} aria-pressed={quick === key}
                            className={cn("text-left p-4 rounded-2xl border transition-colors",
                                quick === key ? "bg-sky-500/10 border-sky-500/40" : "bg-neutral-800/40 border-neutral-700/50 hover:bg-neutral-800")}>
                            <span className={cn("flex items-center gap-2 text-xs font-medium", tone)}><Icon className="w-4 h-4" /> {label}</span>
                            <span className="block text-3xl font-bold text-white mt-2">{loading ? "…" : counts[key]}</span>
                        </button>
                    ))}
                </div>

                <div className="flex flex-wrap items-center gap-2 bg-neutral-800/40 border border-neutral-700/50 rounded-2xl p-3">
                    <label className="relative flex-1 min-w-[14rem]">
                        <span className="sr-only">Buscar</span>
                        <Search className="w-4 h-4 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar por RAC, proceso, hallazgo o responsable"
                            className="w-full bg-neutral-900 border border-neutral-700 rounded-xl pl-9 pr-3 py-2 text-sm text-neutral-200 focus:outline-none focus:ring-2 focus:ring-sky-500/40" />
                    </label>
                    <select aria-label="Etapa" value={stage} onChange={(e) => setStage(e.target.value as RacStage | "")} className={selectClass}>
                        <option value="">Todas las etapas</option>
                        {(Object.keys(RAC_STAGE_SHORT) as RacStage[]).map((key) => <option key={key} value={key}>{RAC_STAGE_SHORT[key]}</option>)}
                    </select>
                    <select aria-label="Proceso" value={process} onChange={(e) => setProcess(e.target.value)} className={cn(selectClass, "max-w-[16rem]")}>
                        <option value="">Todos los procesos</option>
                        {options.processes.map((value) => <option key={value} value={value}>{value}</option>)}
                    </select>
                    <select aria-label="Asignado" value={owner} onChange={(e) => setOwner(e.target.value)} className={cn(selectClass, "max-w-[16rem]")}>
                        <option value="">Todos los asignados</option>
                        {options.owners.map((value) => <option key={value} value={value}>{value}</option>)}
                    </select>
                    <select aria-label="Clasificación" value={category} onChange={(e) => setCategory(e.target.value)} className={selectClass}>
                        <option value="">Toda clasificación</option>
                        {options.categories.map((value) => <option key={value} value={value}>{value}</option>)}
                    </select>
                    {counts.mine > 0 && (
                        <button onClick={() => setQuick(quick === "mine" ? "open" : "mine")} aria-pressed={quick === "mine"}
                            className={cn("inline-flex items-center gap-2 px-3 py-2 rounded-xl text-sm border",
                                quick === "mine" ? "bg-sky-500/15 text-sky-300 border-sky-500/40" : "bg-neutral-900 text-neutral-300 border-neutral-700 hover:bg-neutral-800")}>
                            <User className="w-4 h-4" /> Mis RAC ({counts.mine})
                        </button>
                    )}
                    {(filtersActive || quick !== "open") && (
                        <button onClick={() => { setStage(""); setProcess(""); setOwner(""); setCategory(""); setQuery(""); setQuick("open"); }} className="text-sm text-neutral-400 hover:text-white px-2">Limpiar</button>
                    )}
                </div>

                <div className="bg-neutral-800/40 border border-neutral-700/50 rounded-3xl overflow-hidden">
                    {loading ? (
                        <p className="p-10 text-center text-neutral-400">Cargando RAC…</p>
                    ) : !data?.racDocumentId && racs.length === 0 ? (
                        <p className="p-10 text-center text-neutral-400">No existe el formato ISO-F-08 en Documentos.</p>
                    ) : visible.length === 0 ? (
                        <p className="p-10 text-center text-neutral-400">No hay RAC con estos filtros.</p>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm">
                                <thead className="bg-neutral-900/80 text-neutral-400 text-xs uppercase tracking-wide">
                                    <tr>
                                        <th className="px-4 py-3">RAC</th>
                                        <th className="px-4 py-3 min-w-[16rem]">Proceso y hallazgo</th>
                                        <th className="px-4 py-3">Asignado</th>
                                        <th className="px-4 py-3">Etapa</th>
                                        <th className="px-4 py-3 min-w-[9rem]">Acciones</th>
                                        <th className="px-4 py-3 min-w-[13rem]">Próxima fecha</th>
                                        <th className="px-4 py-3">Actualización</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-neutral-700/60">
                                    {visible.map((rac) => (
                                        <tr key={rac.entryId} onClick={() => router.push(`/corrective-actions/${rac.entryId}`)} className="align-top cursor-pointer hover:bg-neutral-800/60 transition-colors">
                                            <td className="px-4 py-3 whitespace-nowrap">
                                                <Link href={`/corrective-actions/${rac.entryId}`} onClick={(e) => e.stopPropagation()} className="font-mono font-semibold text-sky-300 hover:underline">{rac.numero}</Link>
                                                <p className="text-[11px] text-neutral-500 font-mono mt-0.5">{rac.folio}</p>
                                                {rac.categoria && <p className={cn("text-[11px] mt-1", rac.categoria === "No conformidad mayor" ? "text-rose-300" : "text-neutral-400")}>{rac.categoria}</p>}
                                            </td>
                                            <td className="px-4 py-3">
                                                <p className="text-neutral-100 font-medium">{rac.proceso || "—"}</p>
                                                <p className="text-xs text-neutral-400 mt-1 line-clamp-2 max-w-xl">{rac.descripcion}</p>
                                                {rac.requisito && <p className="text-[11px] text-neutral-500 mt-1">{rac.requisito}</p>}
                                            </td>
                                            <td className="px-4 py-3 min-w-[10rem]">
                                                <span className="text-neutral-200">{rac.asignado || "—"}</span>
                                                {rac.mine && <span className="block text-[11px] text-sky-300 mt-0.5">Participas</span>}
                                            </td>
                                            <td className="px-4 py-3 whitespace-nowrap"><StageBadge stage={rac.stage} /></td>
                                            <td className="px-4 py-3"><ProgressBar done={rac.actionsDone} total={rac.actions.length} /></td>
                                            <td className="px-4 py-3">
                                                {rac.nextDue ? (
                                                    <div>
                                                        <DueBadge state={rac.nextDue.state} date={rac.nextDue.date} />
                                                        <p className="text-xs text-neutral-400 mt-1">{rac.nextDue.label}</p>
                                                        {rac.overdueCount > 1 && <p className="text-[11px] text-rose-300 mt-0.5">{rac.overdueCount} fechas vencidas</p>}
                                                    </div>
                                                ) : rac.fechaCierre ? <span className="text-xs text-neutral-400">Cerrada el {formatDate(rac.fechaCierre)}</span> : <span className="text-xs text-neutral-500">Sin fechas pendientes</span>}
                                            </td>
                                            <td className="px-4 py-3 whitespace-nowrap text-xs text-neutral-400">
                                                {new Date(rac.updatedAt).toLocaleDateString("es-MX", { timeZone: "America/Chihuahua" })}
                                                <span className="block text-neutral-500">{rac.updatedByName}</span>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>

                {data && data.cuts.length > 0 && (
                    <section className="bg-neutral-800/40 border border-neutral-700/50 rounded-3xl p-5">
                        <h2 className="text-sm font-semibold text-white flex items-center gap-2"><FileSpreadsheet className="w-4 h-4 text-neutral-400" /> Cortes de la bitácora ISO-F-18</h2>
                        <ul className="mt-3 flex flex-wrap gap-2">
                            {data.cuts.map((cut) => (
                                <li key={cut.id}>
                                    <Link href={`/documents/${cut.documentId}?entry=${cut.id}`} className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-neutral-700 bg-neutral-900 hover:bg-neutral-800 text-sm">
                                        <span className="font-mono text-neutral-200">{cut.folio}</span>
                                        <span className="text-neutral-400">corte {formatDate(cut.fechaCorte) || "sin fecha"}</span>
                                        <span className={cn("text-[11px]", cut.status === "finalized" ? "text-emerald-300" : "text-amber-300")}>{cut.status === "finalized" ? "Firmado" : "Borrador"}</span>
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    </section>
                )}
            </div>
        </div>
    );
}
