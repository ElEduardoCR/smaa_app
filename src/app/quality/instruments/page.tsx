import { requirePermission } from '@/lib/permissionGate';
import { can } from '@/lib/permissions';
import { getServerSupabase } from '@/lib/supabaseServer';
import { todayIso } from '@/lib/rac/tracking';
import type { Instrument } from '@/lib/instruments/catalog';
import Inventory from './Inventory';

export const dynamic = 'force-dynamic';

export default async function InstrumentsPage() {
    const session = await requirePermission({ moduleCode: 'quality', action: 'view' });
    const db = getServerSupabase();
    const instruments: Instrument[] = [];
    const size = 500;
    for (let offset = 0; ; offset += size) {
        const { data, error } = await db.from('quality_instrument_status').select('*')
            .order('id').range(offset, offset + size - 1);
        if (error) throw new Error('No se pudo consultar el inventario de instrumentos.');
        instruments.push(...data);
        if (data.length < size) break;
    }
    return <Inventory instruments={instruments} today={todayIso()} canEdit={can(session.role, session.permissions, 'quality', 'edit')} />;
}
