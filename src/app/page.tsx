import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import { can, canViewModule, listAccessibleSubCodes } from '@/lib/permissions';
import { supabase } from '@/lib/supabase';
import { ALL_MODULES, moduleEntryHref } from '@/lib/navModules';
import DashboardClient from './DashboardClient';
import { getServerSupabase } from '@/lib/supabaseServer';
import { POLICY_FOLIO, STRATEGY_FOLIO, extractQualityStatements, type StatementDocument } from '@/lib/qualityStatements';

function queryRecentChanges() {
    return supabase.from('change_log').select('changed_at')
        .gte('changed_at', new Date(Date.now() - 7 * 86400000).toISOString());
}

export default async function HomePage() {
    const session = await getSession();
    if (!session) redirect('/login?redirect=/');

    // Filtrar módulos según permisos (master ve todo). canViewModule entiende
    // módulos con sub-módulos: si el usuario puede ver al menos un sub, la
    // tarjeta del módulo padre aparece.
    const visible = ALL_MODULES.filter((m) =>
        canViewModule(session.role, session.permissions, m.moduleCode)
    ).map((m) => ({
        ...m,
        href: moduleEntryHref(
            m,
            session.role === 'master' || can(session.role, session.permissions, m.moduleCode, 'view', null),
            listAccessibleSubCodes(session.role, session.permissions, m.moduleCode),
        ),
    }));

    // Stats rápidas
    const [
        { count: employees },
        { count: otInProgress },
        { count: otInQC },
        { count: docsTotal },
        { data: recentChanges },
        { count: pendingRequisitions },
        { data: statementDocs },
    ] = await Promise.all([
        supabase.from("employees").select("id", { count: "exact", head: true }).eq("is_active", true),
        supabase.from("work_orders").select("id", { count: "exact", head: true }).in("status", ["Open", "In Progress", "Paused"]),
        // Lotes de piezas esperando a Calidad (las OT pueden cerrarse por partes).
        supabase.from("work_order_closures").select("id", { count: "exact", head: true }).eq("qc_status", "pending"),
        can(session.role, session.permissions, 'documents', 'view')
            ? getServerSupabase().from("documents").select("id", { count: "exact", head: true })
            : Promise.resolve({ count: 0 }),
        queryRecentChanges(),
        supabase.from("requisitions").select("id", { count: "exact", head: true }).eq("status", "pending"),
        // La política, misión y visión se comunican a todo el personal, tenga o
        // no permiso de Documentos: se leen con la llave del servidor.
        getServerSupabase().from("documents").select("id, folio, title, version, status, template_schema")
            .in("folio", [POLICY_FOLIO, STRATEGY_FOLIO]).neq("status", "obsolete"),
    ]);

    return (
        <DashboardClient
            user={{
                id: session.employeeId,
                fullName: session.fullName,
                username: session.username,
                role: session.role,
                position: session.position,
                photoUrl: session.photoUrl,
            }}
            visibleModules={visible.map(({ moduleCode, subCode, ...rest }) => rest)}
            statements={extractQualityStatements((statementDocs || []) as StatementDocument[])}
            canViewDocuments={can(session.role, session.permissions, 'documents', 'view')}
            stats={{
                employees: employees || 0,
                otInProgress: otInProgress || 0,
                otInQC: otInQC || 0,
                docsTotal: docsTotal || 0,
                changesLast7d: recentChanges?.length || 0,
                pendingRequisitions: pendingRequisitions || 0,
            }}
        />
    );
}
