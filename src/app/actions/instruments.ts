'use server';

import { revalidatePath } from 'next/cache';
import { getSession } from '@/lib/session';
import { can } from '@/lib/permissions';
import { getActorSupabase } from '@/lib/supabaseServer';
import { todayIso } from '@/lib/rac/tracking';
import { basePath } from '@/lib/instruments/catalog';
import { calibrationSchema, instrumentSchema } from '@/lib/instruments/validation';

export async function saveInstrumentAction(operation: 'create' | 'edit' | 'calibrate', form: FormData) {
    const session = await getSession();
    if (!session || !can(session.role, session.permissions, 'quality', 'view')
        || !can(session.role, session.permissions, 'quality', 'edit')) {
        return { error: 'Necesitas permiso de edición de Calidad.' };
    }
    const db = getActorSupabase(session.employeeId);
    const input = Object.fromEntries(form);
    let serial: string;
    if (operation === 'calibrate') {
        const result = calibrationSchema(todayIso()).safeParse(input);
        if (!result.success) return { error: result.error.issues[0].message };
        serial = result.data.instrument_id;
        const { error } = await db.from('instrument_calibrations').insert({
            ...result.data, created_by: session.employeeId, created_by_name: session.fullName,
        });
        if (error) return { error: 'No se pudo guardar la calibración. Revisa los datos e inténtalo de nuevo.' };
    } else {
        if (operation !== 'create' && operation !== 'edit') return { error: 'Operación inválida.' };
        const result = instrumentSchema(todayIso()).safeParse(input);
        if (!result.success) return { error: result.error.issues[0].message };
        const { id, ...fields } = result.data;
        serial = id;
        const table = db.from('quality_instruments');
        const query = operation === 'create' ? table.insert(result.data) : table.update(fields).eq('id', id);
        const { error } = await query.select('id').single();
        if (error?.code === '23505') return { error: 'La serie ya existe. Actualiza la lista para obtener el siguiente número.' };
        if (error) return { error: 'No se pudo guardar el instrumento. Revisa la serie e inténtalo de nuevo.' };
    }
    revalidatePath(basePath);
    revalidatePath(`${basePath}/${serial}`);
    return { serial };
}
