import { requirePermission } from '@/lib/permissionGate';
import { can } from '@/lib/permissions';
import ClientPage from './page.client';

export const dynamic = 'force-dynamic';

export default async function Page({ params }: { params: Promise<{ entryId: string }> }) {
    const session = await requirePermission({ moduleCode: 'corrective_actions', action: 'view' });
    const { entryId } = await params;
    return <ClientPage entryId={entryId} canOpenDocuments={can(session.role, session.permissions, 'documents', 'view')} />;
}
