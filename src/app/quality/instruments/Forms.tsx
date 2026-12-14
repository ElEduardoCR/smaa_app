'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent, type ReactNode } from 'react';
import { saveInstrumentAction } from '@/app/actions/instruments';
import { addMonths, basePath, dateText, nextSerial, prefixes, types, type Instrument, type Prefix } from '@/lib/instruments/catalog';
import { button, Dialog, field, primary } from './shared';

type Props = { today: string; onClose: () => void };

function Editor({ title, operation, onClose, children }: {
    title: string; operation: 'create' | 'edit' | 'calibrate'; onClose: () => void; children: ReactNode;
}) {
    const [error, setError] = useState('');
    const [saving, setSaving] = useState(false);
    const router = useRouter();
    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (saving) return;
        setSaving(true);
        setError('');
        try {
            const result = await saveInstrumentAction(operation, new FormData(event.currentTarget));
            if (!result.serial) return setError(result.error || 'Revisa los datos del formulario.');
            if (operation === 'create') router.push(`${basePath}/${result.serial}`);
            onClose();
        } catch {
            setError('No se pudo confirmar el guardado. Actualiza la ficha antes de volver a intentarlo.');
        } finally {
            setSaving(false);
        }
    }
    return <Dialog title={title} onClose={() => { if (!saving) onClose(); }}>
        <form onSubmit={submit} className="space-y-4 text-sm">
            <fieldset disabled={saving} className="grid min-w-0 gap-4 sm:grid-cols-2 [&_label]:min-w-0 [&_label]:space-y-1.5">
                {children}
            </fieldset>
            {error && <p role="alert" className="text-red-300">{error}</p>}
            <div className="flex justify-end gap-2 border-t border-neutral-700 pt-4">
                <button type="button" className={button} disabled={saving} onClick={onClose}>Cancelar</button>
                <button className={primary} disabled={saving}>{saving ? 'Guardando…' : 'Guardar'}</button>
            </div>
        </form>
    </Dialog>;
}

export function InstrumentForm({ instrument, ids = [], today, onClose }: Props & { instrument?: Instrument; ids?: string[] }) {
    const [prefix, setPrefix] = useState<Prefix>('CMT');
    const serial = instrument?.id ?? nextSerial(ids, prefix, today.slice(0, 4));
    return <Editor operation={instrument ? 'edit' : 'create'} title={instrument ? `Editar ${serial}` : 'Nuevo instrumento'} onClose={onClose}>
        {!instrument && <label>Tipo
            <select className={field} value={prefix} onChange={e => setPrefix(e.target.value as Prefix)}>
                {prefixes.map(k => <option key={k} value={k}>{types[k].name}</option>)}
            </select>
        </label>}
        <label className={instrument ? 'sm:col-span-2' : ''}>Serie de la etiqueta
            <input className={`${field} font-mono`} name="id" value={serial} readOnly />
            {!serial && <span role="alert">Se agotaron las series de este año.</span>}
        </label>
        <label>Marca y modelo<input className={field} maxLength={120} name="brand_model" defaultValue={instrument?.brand_model ?? ''} /></label>
        <label>Serie del fabricante<input className={field} maxLength={100} name="factory_serial" defaultValue={instrument?.factory_serial ?? ''} /></label>
        <label>Rango<input className={field} maxLength={80} name="measuring_range" defaultValue={instrument?.measuring_range ?? ''} /></label>
        <label>Resolución<input className={field} maxLength={80} name="resolution" defaultValue={instrument?.resolution ?? ''} /></label>
        <label className="sm:col-span-2">Ubicación o responsable<input className={field} maxLength={160} name="location" defaultValue={instrument?.location ?? ''} /></label>
        <label>Verificación de la etiqueta<input className={field} type="date" name="verified_on" max={today} defaultValue={instrument?.verified_on ?? ''} /></label>
        <label>Días de anticipación del aviso<input className={field} type="number" name="alert_days" min={1} max={365} required defaultValue={instrument?.alert_days ?? 30} /></label>
        {instrument?.calibrated_on ? <input type="hidden" name="first_due_on" value={instrument.first_due_on ?? ''} /> :
            <label className="sm:col-span-2">Primera calibración programada (opcional)
                <input className={field} type="date" name="first_due_on" defaultValue={instrument?.first_due_on ?? ''} />
                <span className="block text-xs text-neutral-400">Activa los avisos mientras no haya una calibración registrada.</span>
            </label>}
    </Editor>;
}

export function CalibrationForm({ instrument, today, onClose }: Props & { instrument: Instrument }) {
    const [date, setDate] = useState(today);
    const [due, setDue] = useState('');
    const [passed, setPassed] = useState('');
    return <Editor title={`Registrar calibración · ${instrument.id}`} operation="calibrate" onClose={onClose}>
        <input type="hidden" name="instrument_id" value={instrument.id} />
        <label>Fecha de calibración
            <input className={field} type="date" name="calibrated_on" max={today} value={date} required onChange={e => { setDate(e.target.value); setDue(''); }} />
        </label>
        <label>Resultado
            <select className={field} name="passed" value={passed} required onChange={e => setPassed(e.target.value)}>
                <option value="">Selecciona…</option><option value="yes">Conforme</option><option value="no">No conforme</option>
            </select>
        </label>
        {instrument.calibrated_on && date && date <= instrument.calibrated_on &&
            <p className="sm:col-span-2 text-amber-300">{date < instrument.calibrated_on
                ? `Se agregará al historial. La última calibración seguirá siendo la del ${dateText(instrument.calibrated_on)}.`
                : 'Ya hay una calibración de este día. Se conservarán ambas y la nueva determinará el estado.'}</p>}
        {passed === 'yes' ? <label className="sm:col-span-2">Próxima calibración
            <input className={field} type="date" name="due_on" value={due} required min={date} onChange={e => setDue(e.target.value)} />
            <span className="flex gap-2">{[6, 12, 24].map(months => <button type="button" key={months}
                disabled={!date} className="rounded-lg border border-neutral-700 px-3 py-1.5 text-xs hover:bg-neutral-900"
                onClick={() => setDue(addMonths(date, months))}>+{months} meses</button>)}</span>
        </label> : <>
            <input type="hidden" name="due_on" value="" />
            {passed === 'no' && <p className="text-red-300 sm:col-span-2">Si es el resultado más reciente, el instrumento quedará fuera de uso. Revisa las mediciones anteriores.</p>}
        </>}
        <label>Laboratorio o responsable<input className={field} required name="provider" maxLength={160} /></label>
        <label>Folio del certificado<input className={field} name="certificate" maxLength={120} /></label>
        <label className="sm:col-span-2">Observaciones<textarea className={field} name="notes" rows={3} maxLength={2000} /></label>
    </Editor>;
}
