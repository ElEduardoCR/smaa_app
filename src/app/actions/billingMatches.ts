'use server';

import { getSession } from '@/lib/session';
import { can } from '@/lib/permissions';
import { getActorSupabase } from '@/lib/supabaseServer';

export type BillingMatchStatus = 'pending' | 'confirmed' | 'rejected';

const STATUSES: BillingMatchStatus[] = ['pending', 'confirmed', 'rejected'];

/**
 * Confirma, rechaza o regresa a pendiente un emparejamiento de la bandeja
 * Ventas → Facturación de cotizaciones. Devuelve `{ error }` en lugar de
 * lanzar: en producción un `throw` llega al navegador sin su texto.
 */
export async function setBillingMatchStatusAction(
    matchId: string,
    status: BillingMatchStatus
): Promise<{ ok: true } | { error: string }> {
    const session = await getSession();
    if (!session) return { error: 'No autenticado.' };
    if (!can(session.role, session.permissions, 'sales', 'edit')) {
        return { error: 'No tienes permiso para editar Ventas.' };
    }
    if (!matchId || !STATUSES.includes(status)) return { error: 'Datos inválidos.' };

    try {
        const { data, error } = await getActorSupabase(session.employeeId)
            .from('quotation_billing_matches')
            .update({ status, updated_at: new Date().toISOString() })
            .eq('id', matchId)
            .select('id');
        if (error) return { error: error.message };
        if (!data?.length) return { error: 'El emparejamiento ya no existe.' };
        return { ok: true };
    } catch (err) {
        return { error: err instanceof Error && err.message ? err.message : 'Ocurrió un error inesperado.' };
    }
}
