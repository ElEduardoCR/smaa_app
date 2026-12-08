import { cn } from "@/app/manufacturing/shared";
import { RAC_STAGE_SHORT, formatDate, type ActionState, type RacStage } from "@/lib/rac/tracking";

const STAGE_TONE: Record<RacStage, string> = {
    analysis: "bg-amber-500/10 text-amber-300 border-amber-500/30",
    in_progress: "bg-sky-500/10 text-sky-300 border-sky-500/30",
    implemented: "bg-violet-500/10 text-violet-300 border-violet-500/30",
    closed_effective: "bg-emerald-500/10 text-emerald-300 border-emerald-500/30",
    closed_ineffective: "bg-rose-500/10 text-rose-300 border-rose-500/30",
};

export function StageBadge({ stage, className }: { stage: RacStage; className?: string }) {
    return <span className={cn("inline-flex items-center px-2.5 py-1 rounded-lg border text-xs font-medium", STAGE_TONE[stage], className)}>{RAC_STAGE_SHORT[stage]}</span>;
}

const DUE_TEXT: Record<ActionState, string> = {
    overdue: "Vencida",
    due_soon: "Por vencer",
    on_time: "En plazo",
    done: "Hecha",
    no_date: "Sin fecha",
};
const DUE_TONE: Record<ActionState, string> = {
    overdue: "text-rose-300 bg-rose-500/10 border-rose-500/30",
    due_soon: "text-amber-300 bg-amber-500/10 border-amber-500/30",
    on_time: "text-neutral-300 bg-neutral-800 border-neutral-700",
    done: "text-emerald-300 bg-emerald-500/10 border-emerald-500/30",
    no_date: "text-neutral-400 bg-neutral-800 border-neutral-700",
};

export function DueBadge({ state, date }: { state: ActionState; date?: string }) {
    return (
        <span className={cn("inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-xs font-medium whitespace-nowrap", DUE_TONE[state])}>
            {DUE_TEXT[state]}{date ? <span className="font-normal opacity-90">· {formatDate(date)}</span> : null}
        </span>
    );
}

export function ProgressBar({ done, total }: { done: number; total: number }) {
    const pct = total ? Math.round((done / total) * 100) : 0;
    return (
        <div className="min-w-[7rem]">
            <div className="h-2 rounded-full bg-neutral-700/60 overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} aria-label="Acciones con fecha real">
                <div className={cn("h-full rounded-full", pct === 100 ? "bg-emerald-500" : "bg-sky-500")} style={{ width: `${pct}%` }} />
            </div>
            <p className="text-[11px] text-neutral-400 mt-1">{total ? `${done} de ${total} con fecha real` : "Sin acciones"}</p>
        </div>
    );
}
