import { notFound } from 'next/navigation';
import { requirePermission } from '@/lib/permissionGate';
import { getServerSupabase } from '@/lib/supabaseServer';
import { can } from '@/lib/permissions';
import { todayIso } from '@/lib/rac/tracking';
import { serialPattern } from '@/lib/instruments/catalog';
import InstrumentDetail from './InstrumentDetail';

export const dynamic = 'force-dynamic';

export default async function InstrumentPage({ params }: { params: Promise<{ serial: string }> }) {
    const session = await requirePermission({ moduleCode: 'quality', action: 'view' });
    const serial = (await params).serial.toUpperCase();
    if (!serialPattern.test(serial)) notFound();
    const db = getServerSupabase();
    const [item, history] = await Promise.all([
        db.from('quality_instrument_status').select('*').eq('id', serial).maybeSingle(),
        db.from('instrument_calibrations').select('id, calibrated_on, due_on, passed, provider, certificate, notes, created_by_name, created_at')
            .eq('instrument_id', serial).order('calibrated_on', { ascending: false }).order('id', { ascending: false }),
    ]);
    if (item.error || history.error) throw new Error('No se pudo cargar la ficha.');
    if (!item.data) notFound();
    return <InstrumentDetail instrument={item.data} history={history.data} today={todayIso()}
        canEdit={can(session.role, session.permissions, 'quality', 'edit')} />;
}
