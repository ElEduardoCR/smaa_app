import { z } from 'zod';
import { serialPattern } from './catalog';

const serial = z.string().trim().toUpperCase().regex(serialPattern, 'Revisa la serie de la etiqueta.');
const optionalText = (length: number) => z.string().trim().max(length, 'El texto es demasiado largo.').transform(s => s || null);
const date = z.iso.date('Usa una fecha válida.');
const past = (today: string) => date.refine(s => s <= today, 'La fecha no puede ser futura.');
const optionalDate = (schema = date) => z.union([z.literal(''), schema]).transform(s => s || null);

export const instrumentSchema = (today: string) => z.object({
    id: serial,
    verified_on: optionalDate(past(today)),
    first_due_on: optionalDate(),
    alert_days: z.coerce.number().int('Usa días completos.').min(1, 'Indica al menos un día de aviso.').max(365, 'El máximo es de 365 días.'),
    brand_model: optionalText(120),
    factory_serial: optionalText(100),
    measuring_range: optionalText(80),
    resolution: optionalText(80),
    location: optionalText(160),
});

export const calibrationSchema = (today: string) => z.object({
    instrument_id: serial,
    calibrated_on: past(today),
    due_on: optionalDate(),
    passed: z.enum(['yes', 'no']).transform(s => s === 'yes'),
    provider: z.string().trim().min(1, 'Indica el laboratorio o responsable.').max(160),
    certificate: optionalText(120),
    notes: optionalText(2000),
}).refine(c => c.passed ? !!c.due_on && c.due_on > c.calibrated_on : !c.due_on, {
    message: 'El vencimiento debe ser posterior a la calibración y solo aplica a resultados conformes.',
});
