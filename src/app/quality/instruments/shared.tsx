'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { X } from 'lucide-react';
import { states, type Status, typeOf } from '@/lib/instruments/catalog';
import { todayIso } from '@/lib/rac/tracking';

export const field = 'block w-full min-w-0 rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2.5 text-sm text-neutral-200';
export const button = 'inline-flex items-center justify-center gap-2 rounded-xl border border-neutral-700 bg-neutral-800 hover:bg-neutral-900 px-3.5 py-2.5 text-sm font-medium text-neutral-200 disabled:opacity-50';
export const primary = 'inline-flex items-center justify-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-[#fff] hover:bg-orange-700 disabled:opacity-50';
export const panel = 'rounded-2xl border border-neutral-700 bg-neutral-800 shadow-sm';

const tone: Record<Status, string> = {
    pending: 'text-neutral-300 bg-neutral-900 border-neutral-700',
    planned: 'text-sky-300 bg-sky-500/10 border-sky-500/25',
    current: 'text-emerald-300 bg-emerald-500/10 border-emerald-500/25',
    soon: 'text-amber-300 bg-amber-500/10 border-amber-500/25',
    today: 'text-orange-300 bg-orange-500/10 border-orange-500/25',
    overdue: 'text-red-300 bg-red-500/10 border-red-500/25',
    failed: 'text-red-300 bg-red-500/10 border-red-500/25',
};

export function StatusBadge({ state }: { state: Status }) {
    return <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-2 py-1 text-xs font-semibold ${tone[state]}`}>
        <span className="h-1.5 w-1.5 rounded-full bg-current" />{states[state]}
    </span>;
}

// Contornos de las tres etiquetas originales.
export function InstrumentIcon({ id, className }: { id: string; className?: string }) {
    return (
        <svg viewBox="0 0 16 12" fill="none" stroke="currentColor" strokeWidth=".85" strokeLinecap="round"
            strokeLinejoin="round" className={className} aria-hidden="true">
            <g transform="translate(.25 11.5) scale(1 -1)">
                {id.startsWith('CMT') ? <>
                    <path d="M2 1H8.2Q9.5 1 9.5 2.3V5.5a4.46 4.46 0 1 1 -8.92 0V2.35Q.58 1 2 1Z M9.5 3.12H14.4V.28M9 1.18H14.4M11 3V2.3M12.7 3V2.3" />
                    <circle cx="5" cy="5.63" r="2.16" />
                </> : id.startsWith('VER') ? (
                    <path d="M.42 8H14.1V5.87H8.45M.42 8V2.55L2.51.47V5.87H6.4M6.4 8V.47L8.45 2.55V8M2.51 8V10.62L.42 8M6.4 8V10.62L8.45 8M14.1 6.9H15.16M3.8 8V7.2M5.1 8V7.2M9.9 8V7.2M11.25 8V7.2M12.6 8V7.2" />
                ) : <>
                    <path strokeWidth="1.5" d="M1.07 7.11V4.56C1.07-.36 8.41-.36 8.41 4.56V5.94" />
                    <path d="M.4 6.28H2.51V8.41H.4ZM4.7 6.67H7.71V8.03H4.7ZM7.71 6.05H10.19V8.65H7.71ZM10.19 5.47H13.89V9.23H10.19ZM13.9 7.35H15.05M11.39 5.5V9.18M12.68 5.5V9.18" />
                </>}
            </g>
        </svg>
    );
}

export function Identity({ id }: { id: string }) {
    const type = typeOf(id);
    return <span className="flex items-center gap-3">
        <span className="rounded-lg p-2 text-[#fff]" style={{ backgroundColor: type.color }}><InstrumentIcon id={id} className="h-5 w-6" /></span>
        <span><span className="block whitespace-nowrap font-mono text-[13px] font-semibold tracking-tight sm:text-[15px]">{id}</span>
            <span className="block text-xs text-neutral-400">{type.name}</span></span>
    </span>;
}

export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
    const ref = useRef<HTMLDialogElement>(null);
    useEffect(() => {
        const dialog = ref.current!;
        dialog.showModal();
        return () => dialog.close();
    }, []);
    return (
        <dialog ref={ref} aria-label={title} onCancel={event => { event.preventDefault(); onClose(); }}
            className="m-auto max-h-[90dvh] w-[min(94vw,36rem)] overflow-y-auto rounded-2xl bg-neutral-800 p-5 text-neutral-200 shadow-xl backdrop:bg-black/60 sm:p-6">
            <header className="mb-5 flex items-center justify-between gap-3">
                <h2 className="text-xl font-semibold">{title}</h2>
                <button type="button" className="rounded-lg p-2 hover:bg-neutral-900" onClick={onClose} aria-label="Cerrar"><X size={18} /></button>
            </header>
            {children}
        </dialog>
    );
}

export function useRefreshOnDayChange(today: string) {
    const router = useRouter();
    useEffect(() => {
        const refresh = () => { if (!document.hidden && todayIso() !== today) router.refresh(); };
        const timer = setInterval(refresh, 60_000);
        window.addEventListener('focus', refresh);
        return () => { clearInterval(timer); window.removeEventListener('focus', refresh); };
    }, [router, today]);
}
