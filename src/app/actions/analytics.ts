'use server';

import { getSession } from '@/lib/session';
import { can } from '@/lib/permissions';
import { ANALYTICS_MODULE, loadSgcAnalytics } from '@/lib/analytics/server';
import type { SgcAnalytics } from '@/lib/analytics/sgc';

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

/** Indicadores del seguimiento de partes interesadas, calculados con los datos vigentes del ERP. */
export async function loadSgcAnalyticsAction(year?: number): Promise<Result<SgcAnalytics>> {
    try {
        const session = await getSession();
        if (!session) return { ok: false, error: 'Inicia sesión para continuar.' };
        if (!can(session.role, session.permissions, ANALYTICS_MODULE, 'view')) return { ok: false, error: 'No tienes permiso para ver la analítica del SGC.' };
        return { ok: true, data: await loadSgcAnalytics(year) };
    } catch (error) {
        return { ok: false, error: error instanceof Error ? error.message : 'No se pudo calcular la analítica.' };
    }
}
