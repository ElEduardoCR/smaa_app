'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ArrowLeft, Bell, ClipboardPlus, History, Pencil } from 'lucide-react';
import EditHistory from '@/components/EditHistory';
import { basePath, dateText, dueText, typeOf, type Calibration, type Instrument } from '@/lib/instruments/catalog';
import { button, panel, primary, StatusBadge, useRefreshOnDayChange } from '../shared';
import { CalibrationForm, InstrumentForm } from '../Forms';
import Label from '../Label';

type Props = { instrument: Instrument; history: Calibration[]; canEdit: boolean; today: string };

export default function InstrumentDetail({ instrument: item, history, canEdit, today }: Props) {
    const [modal, setModal] = useState<'edit' | 'calibrate' | null>(null);
    useRefreshOnDayChange(today);
    const close = () => setModal(null);
    const data = [
        ['Marca y modelo', item.brand_model], ['Serie del fabricante', item.factory_serial],
        ['Rango', item.measuring_range], ['Resolución', item.resolution],
        ['Ubicación o responsable', item.location], ['Verificación en la etiqueta', dateText(item.verified_on)],
    ];
    return <main className="mx-auto max-w-6xl space-y-5 p-3 text-neutral-200 sm:p-6 lg:p-8">
        <Link href={basePath} className="inline-flex items-center gap-1.5 text-sm text-neutral-400 hover:text-white"><ArrowLeft size={16} /> Instrumentos de medición</Link>
        <header className="flex flex-wrap items-center justify-between gap-4">
            <div>
                <p className="text-sm font-medium text-neutral-400">{typeOf(item.id).name}</p>
                <div className="mt-1 flex flex-wrap items-center gap-3">
                    <h1 className="font-mono text-2xl font-bold sm:text-3xl">{item.id}</h1>
                    <StatusBadge state={item.state} />
                </div>
            </div>
            {canEdit && <div className="flex flex-wrap gap-2">
                <button className={button} onClick={() => setModal('edit')}><Pencil size={16} /> Editar ficha</button>
                <button className={primary} onClick={() => setModal('calibrate')}><ClipboardPlus size={17} /> Registrar calibración</button>
            </div>}
        </header>
        <section className={`${panel} grid gap-6 p-5 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] md:p-6`} aria-label="Ficha">
            <div className="flex items-center justify-center rounded-xl bg-neutral-900 p-3 sm:p-6"><Label serial={item.id} verified={item.verified_on} /></div>
            <div className="space-y-5">
                <dl className="grid grid-cols-2 gap-4 border-b border-neutral-700 pb-4">
                    <div><dt className="text-sm text-neutral-400">Última calibración</dt>
                        <dd className="mt-1 text-lg font-semibold">{item.calibrated_on ? dateText(item.calibrated_on) : 'Sin registro'}</dd></div>
                    <div><dt className="text-sm text-neutral-400">Próxima calibración</dt>
                        <dd className="mt-1 text-lg font-semibold">{dateText(item.next_due_on)}</dd>
                        {item.next_due_on && <dd className="text-xs text-neutral-400">{dueText(item.days_left)}</dd>}</div>
                </dl>
                <dl className="grid gap-4 text-sm sm:grid-cols-2">
                    {data.map(([label, value]) => <div key={label}><dt className="text-xs text-neutral-400">{label}</dt>
                        <dd className="mt-1 break-words font-medium">{value || '—'}</dd></div>)}
                </dl>
                <p className="flex gap-2 text-xs text-neutral-400"><Bell size={15} className="shrink-0" />
                    {item.state === 'failed' ? 'Resultado no conforme. Retirar de uso y revisar las mediciones anteriores.'
                        : item.state === 'pending' ? 'Sin avisos activos. Programa la primera calibración en la ficha o registra una ya realizada.'
                        : `Avisos ${item.alert_days} ${item.alert_days === 1 ? 'día' : 'días'} antes, al vencer y al día siguiente si sigue pendiente.`}</p>
            </div>
        </section>
        <section className={panel}>
            <h2 className="flex items-center gap-2 border-b border-neutral-700 p-5 text-lg font-semibold"><History size={19} className="text-neutral-400" /> Historial de calibraciones</h2>
            {!history.length && <p className="p-5 text-sm text-neutral-400">Sin calibraciones registradas. La fecha de verificación de la etiqueta se conserva por separado.</p>}
            <ol className="divide-y divide-neutral-700/50">
                {history.map(c => <li key={c.id} className="space-y-3 p-5 text-sm">
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                        <strong className="tabular-nums">{dateText(c.calibrated_on)}</strong>
                        <span className={c.passed ? 'text-emerald-300' : 'text-red-300'}>{c.passed ? 'Conforme' : 'No conforme'}</span>
                        {c.due_on && <span className="text-neutral-300">Vencimiento · {dateText(c.due_on)}</span>}
                    </div>
                    <p className="break-words">{c.provider}{c.certificate && ` · Certificado ${c.certificate}`}</p>
                    {c.notes && <p className="whitespace-pre-wrap break-words text-neutral-300">{c.notes}</p>}
                    <p className="text-xs text-neutral-400">Registró {c.created_by_name} · {new Date(c.created_at).toLocaleString('es-MX', { timeZone: 'America/Chihuahua', dateStyle: 'medium', timeStyle: 'short' })}</p>
                </li>)}
            </ol>
        </section>
        <EditHistory rootTable="quality_instruments" rootId={item.id} refreshKey={item} />
        {modal === 'edit' && <InstrumentForm today={today} instrument={item} onClose={close} />}
        {modal === 'calibrate' && <CalibrationForm today={today} instrument={item} onClose={close} />}
    </main>;
}
