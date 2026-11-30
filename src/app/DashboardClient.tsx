"use client";

import Link from "next/link";
import clsx from "clsx";
import { twMerge } from "tailwind-merge";
import {
    Users, ShieldCheck, BookOpen, History, Factory, ClipboardList, Target, Telescope, CheckCircle2, ArrowUpRight,
} from "lucide-react";
import type { ModuleCard } from "@/lib/navModules";
import type { QualityStatements, StatementSource } from "@/lib/qualityStatements";

function cn(...inputs: (string | undefined | null | false)[]) {
    return twMerge(clsx(inputs));
}

type UserInfo = {
    id: string;
    fullName: string;
    username: string;
    role: string;
    position: string | null;
    photoUrl: string | null;
};

const ROLE_LABEL: Record<string, string> = {
    master: "Master",
    admin: "Administrador",
    operator: "Operador",
};

// Mismas etiquetas que el módulo de Documentos.
const DOC_STATUS_LABEL: Record<string, string> = {
    draft: "Borrador", in_review: "En revisión", approved: "Vigente", pending_obsolete: "Por obsolescer",
};

export default function DashboardClient({
    user,
    visibleModules,
    stats,
    statements,
    canViewDocuments,
}: {
    user: UserInfo;
    visibleModules: ModuleCard[];
    stats: {
        employees: number;
        otInProgress: number;
        otInQC: number;
        docsTotal: number;
        changesLast7d: number;
        pendingRequisitions: number;
    };
    statements: QualityStatements;
    canViewDocuments: boolean;
}) {
    const { policy, mission, vision } = statements;
    const firstName = user.fullName.split(/\s+/)[0] || user.fullName;

    return (
        <div className="min-h-screen bg-[#0a0a0a] text-neutral-200 font-[family-name:var(--font-sans)]">
            <div className="max-w-[1400px] mx-auto p-3 md:p-5 lg:p-6 space-y-4">
                {/* Los módulos viven en el menú lateral; el inicio comunica la
                    política de calidad, la misión y la visión. */}
                <header className="flex items-end justify-between flex-wrap gap-3 pb-1">
                    <div>
                        <h1 className="text-xl md:text-2xl font-semibold tracking-tight text-white flex items-center gap-2.5">
                            Inicio
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 uppercase tracking-wider">
                                Gestión de calidad
                            </span>
                        </h1>
                        <p className="text-[11px] md:text-xs text-neutral-400 mt-0.5">
                            Hola, {firstName}. Esto es lo que guía nuestro trabajo en SMAA.
                        </p>
                    </div>
                    <p className="text-[11px] text-neutral-500">
                        {user.fullName} · {user.position || ROLE_LABEL[user.role] || user.role}
                    </p>
                </header>

                <section className="bg-neutral-800/40 border border-emerald-500/25 rounded-2xl p-5 md:p-7">
                    <h2 className="text-base md:text-lg font-semibold text-white flex items-center gap-2.5 mb-3">
                        <span className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-300 flex items-center justify-center">
                            <ShieldCheck className="w-5 h-5" />
                        </span>
                        Política de calidad
                    </h2>
                    {policy ? (
                        <>
                            <div className="space-y-2.5 text-sm md:text-[15px] leading-relaxed text-neutral-200 max-w-5xl">
                                {policy.intro.map((p) => <p key={p}>{p}</p>)}
                            </div>
                            {policy.commitments.length > 0 && (
                                <ul className="mt-4 grid gap-x-6 gap-y-2 md:grid-cols-2">
                                    {policy.commitments.map((c) => (
                                        <li key={c} className="flex items-start gap-2 text-sm text-neutral-300 leading-snug">
                                            <CheckCircle2 className="w-4 h-4 text-emerald-300 flex-shrink-0 mt-0.5" />
                                            <span>{c}</span>
                                        </li>
                                    ))}
                                </ul>
                            )}
                            {policy.closing && <p className="mt-4 text-xs text-neutral-400 leading-relaxed max-w-5xl">{policy.closing}</p>}
                            <SourceLine source={policy.source} canViewDocuments={canViewDocuments} />
                        </>
                    ) : (
                        <MissingStatement folio="POL-ISO-01" />
                    )}
                </section>

                <div className="grid gap-4 md:grid-cols-2">
                    <StatementCard title="Misión" Icon={Target} accent="sky" statement={mission} folio="PGR-ISO-02" canViewDocuments={canViewDocuments} />
                    <StatementCard title="Visión" Icon={Telescope} accent="violet" statement={vision} folio="PGR-ISO-02" canViewDocuments={canViewDocuments} />
                </div>

                <section>
                    <h2 className="text-[11px] font-bold uppercase tracking-[0.15em] mb-2 text-neutral-400">Resumen</h2>
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2.5">
                        <StatChip label="Empleados activos" value={stats.employees} Icon={Users} color="emerald" />
                        <StatChip label="OTs en curso" value={stats.otInProgress} Icon={Factory} color="orange" />
                        <StatChip label="Lotes en Calidad" value={stats.otInQC} Icon={ShieldCheck} color="sky" />
                        <StatChip label="Requisiciones pendientes" value={stats.pendingRequisitions} Icon={ClipboardList} color="amber" />
                        <StatChip label="Docs ISO" value={stats.docsTotal} Icon={BookOpen} color="violet" />
                        <StatChip label="Cambios (7d)" value={stats.changesLast7d} Icon={History} color="amber" />
                    </div>
                </section>

                {visibleModules.length === 0 && (
                    <div className="bg-neutral-800/40 border border-amber-500/30 rounded-2xl p-8 text-center">
                        <ShieldCheck className="w-10 h-10 text-amber-400 mx-auto mb-3" />
                        <h2 className="text-lg font-bold text-white mb-2">No tienes módulos asignados</h2>
                        <p className="text-sm text-neutral-400">
                            Pide al administrador que te asigne permisos desde Configuración → Empleados.
                        </p>
                    </div>
                )}
            </div>
        </div>
    );
}

const ACCENTS = {
    sky: { border: "border-sky-500/25", icon: "bg-sky-500/15 text-sky-300" },
    violet: { border: "border-violet-500/25", icon: "bg-violet-500/15 text-violet-300" },
} as const;

function StatementCard({ title, Icon, accent, statement, folio, canViewDocuments }: {
    title: string;
    Icon: typeof Target;
    accent: keyof typeof ACCENTS;
    statement: { text: string; source: StatementSource } | null;
    folio: string;
    canViewDocuments: boolean;
}) {
    const a = ACCENTS[accent];
    return (
        <section className={cn("bg-neutral-800/40 border rounded-2xl p-5 md:p-6 flex flex-col", a.border)}>
            <h2 className="text-base font-semibold text-white flex items-center gap-2.5 mb-3">
                <span className={cn("w-9 h-9 rounded-xl flex items-center justify-center", a.icon)}>
                    <Icon className="w-5 h-5" />
                </span>
                {title}
            </h2>
            {statement ? (
                <>
                    <p className="text-sm md:text-[15px] leading-relaxed text-neutral-200 flex-1">{statement.text}</p>
                    <SourceLine source={statement.source} canViewDocuments={canViewDocuments} />
                </>
            ) : (
                <MissingStatement folio={folio} />
            )}
        </section>
    );
}

function SourceLine({ source, canViewDocuments }: { source: StatementSource; canViewDocuments: boolean }) {
    const status = DOC_STATUS_LABEL[source.status];
    return (
        <p className="mt-4 pt-3 border-t border-neutral-700/40 text-[11px] text-neutral-500 flex items-center gap-x-2 gap-y-1 flex-wrap">
            <span className="font-mono">{source.folio}</span>
            <span>{source.title}</span>
            {source.version && <span>· versión {source.version}</span>}
            {status && source.status !== "approved" && <span className="text-amber-300/80">· {status}</span>}
            {canViewDocuments && (
                <Link href={`/documents/${source.documentId}`} className="ml-auto inline-flex items-center gap-1 text-sky-300 hover:text-sky-200">
                    Ver documento <ArrowUpRight className="w-3 h-3" />
                </Link>
            )}
        </p>
    );
}

function MissingStatement({ folio }: { folio: string }) {
    return (
        <p className="text-sm text-neutral-500">
            Todavía no está capturada en Documentos ({folio}). Cuando se cargue, aparecerá aquí.
        </p>
    );
}

function StatChip({ label, value, Icon, color }: any) {
    const colors: Record<string, string> = {
        emerald: "border-emerald-500/20 bg-emerald-500/5 text-emerald-300",
        orange:  "border-orange-500/20 bg-orange-500/5 text-orange-300",
        sky:     "border-sky-500/20 bg-sky-500/5 text-sky-300",
        violet:  "border-violet-500/20 bg-violet-500/5 text-violet-300",
        amber:   "border-amber-500/20 bg-amber-500/5 text-amber-300",
    };
    return (
        <div className={cn("rounded-2xl border p-3 flex items-center gap-2.5", colors[color] || colors.slate)}>
            <div className="w-9 h-9 rounded-xl bg-neutral-900/40 flex items-center justify-center flex-shrink-0">
                <Icon className="w-4 h-4" />
            </div>
            <div className="min-w-0">
                <p className="text-[9px] uppercase tracking-wider opacity-80 leading-tight">{label}</p>
                <p className="text-xl font-bold text-white leading-tight tabular-nums">{value}</p>
            </div>
        </div>
    );
}
