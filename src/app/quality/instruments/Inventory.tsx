'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Ban, CalendarClock, CheckCircle2, ChevronRight, CircleAlert, CircleDashed, List, Plus, RefreshCw, ScanLine, Search } from 'lucide-react';
import { basePath, dateText, dueText, normalize, prefixes, typeOf, types, type Instrument, type Status } from '@/lib/instruments/catalog';
import { button, field, Identity, panel, primary, StatusBadge, useRefreshOnDayChange } from './shared';
import { InstrumentForm } from './Forms';
import Scanner from './Scanner';

const filters = [
    { label: 'Todos', icon: List, color: 'text-neutral-300', states: [] },
    { label: 'Vencidos', icon: CircleAlert, color: 'text-red-300', states: ['overdue'] },
    { label: 'Por vencer', icon: CalendarClock, color: 'text-amber-300', states: ['soon', 'today'] },
    { label: 'Vigentes', icon: CheckCircle2, color: 'text-emerald-300', states: ['current'] },
    { label: 'Pendientes', icon: CircleDashed, color: 'text-neutral-400', states: ['pending', 'planned'] },
    { label: 'Fuera de uso', icon: Ban, color: 'text-red-300', states: ['failed'] },
];
const priority: Record<Status, number> = { failed: 0, overdue: 1, today: 2, soon: 3, pending: 4, planned: 5, current: 6 };

export default function Inventory({ instruments, canEdit, today }: { instruments: Instrument[]; canEdit: boolean; today: string }) {
    const router = useRouter();
    useRefreshOnDayChange(today);
    const [modal, setModal] = useState<'scan' | 'create' | null>(null);
    const [search, setSearch] = useState('');
    const [prefix, setPrefix] = useState('');
    const [filter, setFilter] = useState(0);
    const ids = useMemo(() => instruments.map(i => i.id), [instruments]);
    const matches = instruments.filter(i => i.id.startsWith(prefix) &&
        normalize([i.id, typeOf(i.id).name, i.brand_model, i.factory_serial, i.location].join(' ')).includes(normalize(search)));
    const groups = filters.map(f => f.states.length ? matches.filter(i => f.states.includes(i.state)) : matches);
    const rows = groups[filter].sort((a, b) => priority[a.state] - priority[b.state]
        || (a.days_left ?? 0) - (b.days_left ?? 0) || a.id.localeCompare(b.id));
    const clear = () => { setSearch(''); setPrefix(''); setFilter(0); };

    return (
        <main className="app-page-wide space-y-5 p-3 text-neutral-200 sm:p-6 lg:p-8">
            <Link className="inline-flex items-center gap-1.5 text-sm text-neutral-400 hover:text-white" href="/quality"><ArrowLeft size={16} /> Calidad</Link>
            <header className="flex flex-wrap items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Instrumentos de medición</h1>
                    <p className="mt-1 text-sm text-neutral-400">Inventario y programa de calibración</p>
                </div>
                <div className="flex flex-wrap gap-2">
                    <button className={button} onClick={() => router.refresh()} aria-label="Actualizar" title="Actualizar"><RefreshCw size={16} /></button>
                    <button className={button} onClick={() => setModal('scan')}><ScanLine size={17} /> Escanear QR</button>
                    {canEdit && <button className={primary} onClick={() => setModal('create')}><Plus size={17} /> Nuevo instrumento</button>}
                </div>
            </header>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6" aria-label="Filtrar por estado">
                {filters.map(({ label, color, icon: Icon }, index) => (
                    <button key={label} aria-pressed={index === filter} onClick={() => setFilter(index)}
                        className={`${panel} p-3 text-left hover:bg-neutral-900 sm:p-4 ${filter === index ? 'ring-2 ring-orange-500' : ''}`}>
                        <span className="flex items-center justify-between gap-2 text-sm font-medium text-neutral-300">{label}<Icon size={17} className={color} /></span>
                        <span className="mt-1 block text-2xl font-semibold tabular-nums">{groups[index].length}</span>
                    </button>
                ))}
            </div>
            <section className={`${panel} overflow-hidden`} aria-label="Inventario">
                <div className="flex flex-wrap items-center gap-3 p-4">
                    <form className="relative min-w-0 flex-[1_1_20rem]" onSubmit={e => {
                        e.preventDefault();
                        const serial = normalize(search);
                        if (ids.includes(serial)) router.push(`${basePath}/${serial}`);
                    }}>
                        <Search size={17} className="absolute left-3 top-3 text-neutral-400" />
                        <input type="search" aria-label="Buscar instrumento" className={`${field} pl-10`} placeholder="Buscar serie, marca o ubicación"
                            value={search} onChange={e => setSearch(e.target.value)} />
                    </form>
                    <select className={`${field} sm:max-w-52`} aria-label="Tipo de instrumento" value={prefix} onChange={e => setPrefix(e.target.value)}>
                        <option value="">Todos los tipos</option>
                        {prefixes.map(k => <option key={k} value={k}>{types[k].name}</option>)}
                    </select>
                    <span className="text-sm text-neutral-400" aria-live="polite">{rows.length} de {instruments.length}</span>
                </div>
                <div className="hidden grid-cols-[1.25fr_1.2fr_1fr_1fr_1fr_1.2rem] gap-3 border-y border-neutral-700 bg-neutral-900 px-5 py-3 text-xs font-semibold text-neutral-300 md:grid">
                    <span>Instrumento</span><span>Ubicación o responsable</span><span>Última calibración</span><span>Próxima calibración</span><span>Estado</span>
                </div>
                <ul className="divide-y divide-neutral-700/50">
                    {rows.map(i => <li key={i.id}>
                        <Link prefetch={false} href={`${basePath}/${i.id}`} className="grid grid-cols-2 items-center gap-3 px-4 py-3.5 text-sm hover:bg-neutral-900 md:grid-cols-[1.25fr_1.2fr_1fr_1fr_1fr_1.2rem] md:px-5">
                            <Identity id={i.id} />
                            <span className={`col-span-2 min-w-0 break-words text-neutral-300 md:col-span-1 ${i.location || i.brand_model ? '' : 'hidden md:block'}`}>
                                {i.location || <span className="hidden text-neutral-400 md:inline">—</span>}
                                {i.brand_model && <span className="block text-xs text-neutral-400">{i.brand_model}</span>}
                            </span>
                            <span className="tabular-nums"><span className="block text-xs text-neutral-400 md:hidden">Última calibración</span>
                                {i.calibrated_on ? dateText(i.calibrated_on) : <span className="text-neutral-400">Sin registro</span>}
                                {!i.calibrated_on && i.verified_on && <span className="block text-xs text-neutral-400">Verificación · {dateText(i.verified_on)}</span>}
                            </span>
                            <span className="tabular-nums"><span className="block text-xs text-neutral-400 md:hidden">Próxima calibración</span>
                                {dateText(i.next_due_on)}<span className="block text-xs text-neutral-400">{dueText(i.days_left)}</span></span>
                            <span className="col-start-2 row-start-1 justify-self-end md:col-auto md:row-auto md:justify-self-start"><StatusBadge state={i.state} /></span>
                            <ChevronRight className="hidden text-neutral-400 md:block" size={18} />
                        </Link>
                    </li>)}
                </ul>
                {!rows.length && <div className="p-10 text-center text-neutral-400">Sin instrumentos para este filtro.
                    <button className="ml-2 text-orange-300" onClick={clear}>Ver todos</button>
                </div>}
            </section>
            {modal === 'scan' && <Scanner ids={ids} onClose={() => setModal(null)} />}
            {modal === 'create' && <InstrumentForm ids={ids} today={today} onClose={() => setModal(null)} />}
        </main>
    );
}
