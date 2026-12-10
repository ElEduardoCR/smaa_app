import { NextRequest, NextResponse } from 'next/server';
import { reconcileBilling } from '@/lib/reconcileBilling';
import { hasCronSecret } from '@/lib/cronAuth';
import { requireApiPermission } from '@/lib/permissionGate';

export const dynamic = 'force-dynamic';
export const maxDuration = 300; // 5 min en Vercel

// Disparo manual desde Ventas → Facturación de cotizaciones ("Detectar ahora").
// El middleware no protege /api: aquí se exige el secreto del cron o una
// sesión con permiso de editar Ventas (cada corrida llama a la IA).
export async function POST(req: NextRequest) {
    if (!hasCronSecret(req)) {
        const auth = await requireApiPermission({ moduleCode: 'sales', action: 'edit' });
        if (!auth.ok) return auth.error;
    }
    try {
        const summary = await reconcileBilling();
        return NextResponse.json({ ok: true, ...summary });
    } catch (e: unknown) {
        const message = e instanceof Error ? e.message : 'Error inesperado.';
        return NextResponse.json({ ok: false, error: message }, { status: 500 });
    }
}
