"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Ban, BarChart3, CheckCircle2, ChevronDown, CircleDashed, Download, Info, RefreshCw, XCircle } from "lucide-react";
import { cn } from "@/app/manufacturing/shared";
import { formatDate } from "@/lib/rac/tracking";
import { PERIOD_KEYS, PERIOD_LABEL, PERIOD_SHORT, QUARTER_KEYS, STATUS_LABEL, evidenceFor, type Indicator, type PartyKey, type PartyRow, type PeriodKey, type SgcAnalytics, type Status } from "@/lib/analytics/sgc";

const STATUS_STYLE: Record<Status, { tone: string; Icon: typeof CheckCircle2 }> = {
    cumple: { tone: "text-emerald-300 bg-emerald-500/10 border-emerald-500/30", Icon: CheckCircle2 },
    no_cumple: { tone: "text-rose-300 bg-rose-500/10 border-rose-500/30", Icon: XCircle },
    informativo: { tone: "text-sky-300 bg-sky-500/10 border-sky-500/30", Icon: Info },
    sin_datos: { tone: "text-amber-300 bg-amber-500/10 border-amber-500/30", Icon: CircleDashed },
    sin_fuente: { tone: "text-neutral-300 bg-neutral-800 border-neutral-700", Icon: Ban },
};
const STATUS_ORDER: Status[] = ["cumple", "no_cumple", "informativo", "sin_datos", "sin_fuente"];

function StatusBadge({ status }: { status: Status }) {
    const { tone, Icon } = STATUS_STYLE[status];
    return (
        <span className={cn("inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-xs font-medium whitespace-nowrap", tone)}>
            <Icon className="w-3.5 h-3.5" aria-hidden /> {STATUS_LABEL[status]}
        </span>
    );
}

function timeOf(iso: string) {
    return new Intl.DateTimeFormat("es-MX", { timeZone: "America/Chihuahua", hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(new Date(iso));
}

function currentQuarter(today: string): PeriodKey {
    return `q${Math.ceil(Number(today.slice(5, 7)) / 3)}` as PeriodKey;
}

/** Primer número de la meta («90 % o más» → 90), para escalar las barras. */
function metaNumber(meta: string): number {
    const match = /(\d+(?:[.,]\d+)?)/.exec(meta);
    return match ? Number(match[1].replace(",", ".")) : 0;
}

function QuarterStrip({ indicator, period, onPick }: { indicator: Indicator; period: PeriodKey; onPick: (key: PeriodKey) => void }) {
    const values = QUARTER_KEYS.map((key) => indicator.periods[key].value);
    const max = Math.max(metaNumber(indicator.meta), ...values.map((v) => v ?? 0)) * 1.1 || 1;
    return (
        <div className="grid grid-cols-4 gap-2" role="group" aria-label={`${indicator.name} por trimestre`}>
            {QUARTER_KEYS.map((key) => {
                const measure = indicator.periods[key];
                // Barra anclada a la línea base: un cero no dibuja barra y un periodo sin datos deja la base punteada.
                const height = measure.value ? Math.max(3, Math.round((measure.value / max) * 40)) : 0;
                return (
                    <button key={key} type="button" onClick={() => onPick(key)} title={`${PERIOD_LABEL[key]}: ${measure.display} · ${measure.detail}`}
                        aria-pressed={period === key}
                        className={cn("flex flex-col items-center gap-1 rounded-lg px-1 pt-1 pb-1.5 border transition-colors",
                            period === key ? "border-sky-500/50 bg-sky-500/10" : "border-transparent hover:bg-neutral-800")}>
                        <span className={cn("h-10 w-full flex items-end justify-center border-b", measure.value == null ? "border-dashed border-neutral-700" : "border-neutral-600")}>
                            {height > 0 && <span className="w-5 rounded-t bg-sky-500/70" style={{ height }} aria-hidden />}
                        </span>
                        <span className="text-[11px] text-neutral-200 tabular-nums">{measure.display}</span>
                        <span className="text-[10px] text-neutral-500">{PERIOD_SHORT[key]}</span>
                    </button>
                );
            })}
        </div>
    );
}

function EvidenceTable({ indicator, year, period }: { indicator: Indicator; year: number; period: PeriodKey }) {
    const items = evidenceFor(indicator, year, period);
    if (!items.length) return <p className="text-xs text-neutral-500">Sin registros en el periodo.</p>;
    return (
        <div className="max-h-72 overflow-auto rounded-xl border border-neutral-700/50" data-scroll-assist="off">
            <table className="w-full text-xs">
                <thead className="bg-neutral-800 text-neutral-400 sticky top-0">
                    <tr>{["Fecha", "Referencia", "Descripción", "Valor", "Resultado"].map((h) => <th key={h} className="text-left font-medium px-2 py-1.5">{h}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-neutral-800">
                    {items.map((item, index) => (
                        <tr key={`${item.reference}-${index}`} className="align-top">
                            <td className="px-2 py-1.5 whitespace-nowrap text-neutral-400">{item.date ? formatDate(item.date) : "—"}</td>
                            <td className="px-2 py-1.5 whitespace-nowrap">{item.href ? <Link href={item.href} className="text-sky-400 hover:underline">{item.reference}</Link> : item.reference}</td>
                            <td className="px-2 py-1.5 text-neutral-300 min-w-[12rem]">{item.description}</td>
                            <td className="px-2 py-1.5 text-neutral-300">{item.value}</td>
                            <td className="px-2 py-1.5 whitespace-nowrap text-neutral-200">{item.result}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

function IndicatorCard({ indicator, year, period, onPick }: { indicator: Indicator; year: number; period: PeriodKey; onPick: (key: PeriodKey) => void }) {
    const [open, setOpen] = useState(false);
    const measure = indicator.periods[period];
    const count = evidenceFor(indicator, year, period).length;
    return (
        <article className="bg-neutral-900/60 border border-neutral-700/50 rounded-2xl p-4 flex flex-col gap-3">
            <div className="flex items-start justify-between gap-3">
                <h3 className="text-sm font-semibold text-white leading-snug">{indicator.name}</h3>
                <StatusBadge status={measure.status} />
            </div>
            <div className="flex items-baseline gap-3 flex-wrap">
                <span className="text-3xl font-bold text-white tabular-nums">{measure.display}</span>
                <span className="text-xs text-neutral-400">Meta: {indicator.meta}</span>
            </div>
            <p className="text-xs text-neutral-300">{measure.detail}</p>
            {indicator.mode === "snapshot"
                ? <p className="text-[11px] text-neutral-500">Estado al día de hoy</p>
                : measure.status !== "sin_fuente" && (
                    <div>
                        <QuarterStrip indicator={indicator} period={period} onPick={onPick} />
                        {indicator.mode === "cumulative" && <p className="text-[11px] text-neutral-500 mt-1">Acumulado desde el 1 de enero al cierre de cada trimestre</p>}
                    </div>
                )}
            <dl className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5 text-[11px]">
                <dt className="text-neutral-500">Frecuencia</dt><dd className="text-neutral-300">{indicator.frequency}</dd>
                <dt className="text-neutral-500">Fuente</dt>
                <dd className="text-neutral-300">{indicator.href ? <Link href={indicator.href} className="text-sky-400 hover:underline">{indicator.source}</Link> : indicator.source}</dd>
                {indicator.responsible && <><dt className="text-neutral-500">Responsable</dt><dd className="text-neutral-300">{indicator.responsible}</dd></>}
            </dl>
            {indicator.note && <p className="text-[11px] text-neutral-500">{indicator.note}</p>}
            {indicator.evidence.length > 0 && (
                <div className="mt-auto space-y-2">
                    <button type="button" onClick={() => setOpen(!open)} aria-expanded={open}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-400 hover:text-sky-300">
                        <ChevronDown className={cn("w-3.5 h-3.5 transition-transform", open && "rotate-180")} /> {open ? "Ocultar" : "Ver"} evidencia ({count})
                    </button>
                    {open && <EvidenceTable indicator={indicator} year={year} period={period} />}
                </div>
            )}
        </article>
    );
}

function PartySection({ title, party, indicators, year, period, onPick }: {
    title: string; party: PartyRow | null; indicators: Indicator[]; year: number; period: PeriodKey; onPick: (key: PeriodKey) => void;
}) {
    return (
        <section className="bg-neutral-800/40 border border-neutral-700/50 rounded-3xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h2 className="text-lg font-semibold text-white">{title}</h2>
                    {party?.responsables && <p className="text-xs text-neutral-400 mt-0.5">Responsables: {party.responsables}</p>}
                </div>
                {party?.requisito && <span className="text-xs text-neutral-400">¿Requisito del SGC? <span className="text-neutral-200 font-medium">{party.requisito}</span></span>}
            </div>
            {party && (party.necesidades || party.atencion || party.seguimiento) && (
                <details className="group text-xs text-neutral-300">
                    <summary className="cursor-pointer text-neutral-400 hover:text-neutral-200 select-none">Necesidades, cómo se atiende y seguimiento (ISO-F-19)</summary>
                    <dl className="mt-2 grid md:grid-cols-3 gap-3">
                        {([["Necesidades y expectativas", party.necesidades], ["Cómo se atiende", party.atencion], ["Seguimiento", party.seguimiento]] as const).map(([label, text]) => (
                            <div key={label} className="bg-neutral-900/50 border border-neutral-700/40 rounded-xl p-3">
                                <dt className="text-neutral-500 mb-1">{label}</dt><dd className="whitespace-pre-line">{text || "—"}</dd>
                            </div>
                        ))}
                    </dl>
                </details>
            )}
            {indicators.length
                ? <div className="grid md:grid-cols-2 2xl:grid-cols-3 gap-3">{indicators.map((indicator) => <IndicatorCard key={indicator.key} indicator={indicator} year={year} period={period} onPick={onPick} />)}</div>
                : <p className="text-sm text-neutral-500">Sin indicadores automáticos para esta parte interesada.</p>}
        </section>
    );
}

export type AnalyticsViewProps = {
    data: SgcAnalytics | null;
    loading: boolean;
    error: string | null;
    downloading: boolean;
    onRefresh: () => void;
    onYear: (year: number) => void;
    onDownload: (period: PeriodKey) => void;
};

/** Pantalla de la analítica; los datos y la descarga los maneja quien la usa. */
export function AnalyticsView({ data, loading, error, downloading, onRefresh, onYear, onDownload }: AnalyticsViewProps) {
    const [period, setPeriod] = useState<PeriodKey | null>(null);
    const [statusFilter, setStatusFilter] = useState<Status | null>(null);

    const activePeriod: PeriodKey = period ?? "year";
    const shown = useMemo(() => (data?.indicators ?? []).filter((indicator) => !statusFilter || indicator.periods[activePeriod].status === statusFilter), [data, statusFilter, activePeriod]);
    const counts = useMemo(() => Object.fromEntries(STATUS_ORDER.map((status) => [status, (data?.indicators ?? []).filter((i) => i.periods[activePeriod].status === status).length])) as Record<Status, number>, [data, activePeriod]);

    const sections = useMemo(() => {
        if (!data) return [];
        const seen = new Set<PartyKey>();
        const out: { id: string; title: string; party: PartyRow | null; indicators: Indicator[] }[] = data.parties.map((party, index) => {
            if (party.key) seen.add(party.key);
            return { id: `p${index}`, title: party.parte, party, indicators: party.key ? shown.filter((i) => i.parties.includes(party.key!)) : [] };
        });
        const orphan = shown.filter((i) => !i.parties.some((key) => seen.has(key)));
        if (orphan.length) out.push({ id: "otros", title: data.parties.length ? "Otros indicadores" : "Indicadores", party: null, indicators: orphan });
        return statusFilter ? out.filter((section) => section.indicators.length) : out;
    }, [data, shown, statusFilter]);

    const selectClass = "bg-neutral-900 border border-neutral-700 rounded-xl px-3 py-2 text-sm text-neutral-200 focus:outline-none focus:ring-2 focus:ring-sky-500/40";

    return (
        <div className="min-h-screen bg-[#0a0a0a] text-neutral-200 p-3 sm:p-6 md:p-8 lg:p-10 font-[family-name:var(--font-sans)]">
            <div className="app-page-wide space-y-6">
                <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-neutral-800/40 p-6 rounded-3xl border border-neutral-700/50 backdrop-blur-sm">
                    <div className="flex items-center gap-4">
                        <Link href="/" aria-label="Volver al inicio" className="p-3 bg-neutral-800 hover:bg-neutral-700 rounded-xl transition-colors text-neutral-400 hover:text-white border border-neutral-700"><ArrowLeft className="w-5 h-5" /></Link>
                        <div>
                            <h1 className="text-3xl font-bold text-white flex items-center gap-3"><BarChart3 className="w-8 h-8 text-sky-400" /> Analítica del SGC</h1>
                            <p className="text-neutral-400 text-sm mt-1 max-w-3xl">Seguimiento de las partes interesadas (ISO 9001, 4.2) según la matriz ISO-F-19. Se calcula con los datos vigentes del ERP y se actualiza sola cada minuto.</p>
                        </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <button onClick={onRefresh} className="p-2 text-neutral-400 hover:text-white hover:bg-neutral-700 rounded-lg flex items-center gap-2 text-sm" disabled={loading}>
                            <RefreshCw className={cn("w-4 h-4", loading && "animate-spin text-sky-400")} /> Actualizar
                        </button>
                        <button onClick={() => onDownload(activePeriod)} disabled={!data || downloading}
                            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold bg-sky-600 hover:bg-sky-500 text-white disabled:opacity-50">
                            <Download className="w-4 h-4" /> {downloading ? "Generando…" : "Descargar Excel"}
                        </button>
                    </div>
                </header>

                <div className="flex flex-wrap items-center gap-3 bg-neutral-800/40 border border-neutral-700/50 rounded-2xl p-3">
                    <label className="flex items-center gap-2 text-sm text-neutral-400">
                        Año
                        <select className={selectClass} value={data?.year ?? ""} onChange={(e) => { onYear(Number(e.target.value)); setPeriod(null); }} disabled={!data}>
                            {(data?.years ?? []).map((y) => <option key={y} value={y}>{y}</option>)}
                        </select>
                    </label>
                    <div className="flex flex-wrap gap-1" role="group" aria-label="Periodo">
                        {PERIOD_KEYS.map((key) => (
                            <button key={key} type="button" onClick={() => setPeriod(key)} aria-pressed={activePeriod === key}
                                className={cn("px-3 py-1.5 rounded-lg text-sm border transition-colors",
                                    activePeriod === key ? "bg-sky-500/15 border-sky-500/40 text-sky-300" : "border-neutral-700 text-neutral-300 hover:bg-neutral-800")}>
                                {key === "year" ? `Año ${data?.year ?? ""}` : PERIOD_SHORT[key]}
                                {data && key === currentQuarter(data.today) && data.year === Number(data.today.slice(0, 4)) ? <span className="ml-1 text-[10px] text-neutral-500">(actual)</span> : null}
                            </button>
                        ))}
                    </div>
                    <div className="ml-auto text-xs text-neutral-500 flex flex-wrap items-center gap-x-3 gap-y-1">
                        {data?.matrix && (
                            <span>Matriz <Link href={`/documents/${data.matrix.documentId}?entry=${data.matrix.entryId}`} className="text-sky-400 hover:underline">{data.matrix.folio}</Link>
                                {" "}· rev. {data.matrix.revision} · {data.matrix.status === "finalized" ? "finalizada" : "borrador"}</span>
                        )}
                        {data && <span>Calculado a las {timeOf(data.generatedAt)}</span>}
                    </div>
                </div>

                {error && <div role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-300 p-3 text-sm">{error}</div>}
                {data && !data.matrix && (
                    <div role="status" className="rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-300 p-3 text-sm">
                        No hay captura de la matriz ISO-F-19; los indicadores se muestran sin agrupar por parte interesada.
                    </div>
                )}

                <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">
                    {STATUS_ORDER.map((status) => {
                        const { Icon } = STATUS_STYLE[status];
                        const active = statusFilter === status;
                        return (
                            <button key={status} onClick={() => setStatusFilter(active ? null : status)} aria-pressed={active}
                                className={cn("text-left p-4 rounded-2xl border transition-colors", active ? "bg-sky-500/10 border-sky-500/40" : "bg-neutral-800/40 border-neutral-700/50 hover:bg-neutral-800")}>
                                <span className={cn("inline-flex items-center gap-1.5 text-xs font-medium px-2 py-0.5 rounded-md border", STATUS_STYLE[status].tone)}><Icon className="w-3.5 h-3.5" aria-hidden /> {STATUS_LABEL[status]}</span>
                                <span className="block text-3xl font-bold text-white mt-2 tabular-nums">{loading && !data ? "…" : counts[status]}</span>
                                <span className="block text-[11px] text-neutral-500">indicadores · {PERIOD_LABEL[activePeriod].toLowerCase()}</span>
                            </button>
                        );
                    })}
                </div>

                {loading && !data
                    ? <p className="text-sm text-neutral-400">Calculando indicadores…</p>
                    : sections.map((section) => (
                        <PartySection key={section.id} title={section.title} party={section.party} indicators={section.indicators}
                            year={data!.year} period={activePeriod} onPick={setPeriod} />
                    ))}
                {data && statusFilter && !sections.length && <p className="text-sm text-neutral-500">Ningún indicador con estado «{STATUS_LABEL[statusFilter]}» en este periodo.</p>}
            </div>
        </div>
    );
}
