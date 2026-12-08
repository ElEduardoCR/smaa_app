import 'server-only';

import type { Session } from '@/lib/session';
import { can } from '@/lib/permissions';
import { getServerSupabase } from '@/lib/supabaseServer';
import { readDigitalTemplate } from '@/lib/documents/validation';
import type { DigitalTemplate } from '@/lib/documents/schema';
import {
    RAC_LOG_SOURCE_KEY, RAC_SOURCE_KEY, deriveRac, formatDate, nameMatches, todayIso,
    type RacDue, type RacEntryInput, type RacSummary,
} from './tracking';

export const RAC_MODULE = 'corrective_actions';

export type RacAccess = {
    /** Ver el tablero y el detalle. */
    view: boolean;
    /** Registrar avance y análisis en cualquier RAC. */
    edit: boolean;
    /** Verificar implementación y eficacia, y cerrar. */
    complete: boolean;
    /** Generar el corte de la bitácora ISO-F-18. */
    create: boolean;
};

export function racAccess(session: Session): RacAccess {
    const check = (action: 'view' | 'edit' | 'complete' | 'create') => can(session.role, session.permissions, RAC_MODULE, action);
    return { view: check('view'), edit: check('edit'), complete: check('complete'), create: check('create') };
}

type DocumentRow = { id: string; folio: string; title: string; version: string; revision: number; status: string; template_schema: unknown; updated_at: string };

/** Documento vigente del formato (por su clave de plantilla) y los ids de todas sus filas. */
export async function findFormDocument(sourceKey: string): Promise<{ current: (DocumentRow & { template: DigitalTemplate }) | null; ids: string[] }> {
    const { data, error } = await getServerSupabase().from('documents')
        .select('id,folio,title,version,revision,status,template_schema,updated_at').eq('source_key', sourceKey);
    if (error) throw new Error(`No se pudo consultar el formato: ${error.message}`);
    const rows = (data || []) as DocumentRow[];
    const usable = rows.filter(row => row.template_schema && !['obsolete', 'pending_obsolete'].includes(row.status))
        .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
    const current = usable[0] ? { ...usable[0], template: readDigitalTemplate(usable[0].template_schema) } : null;
    return { current, ids: rows.map(row => row.id) };
}

export const findRacDocument = () => findFormDocument(RAC_SOURCE_KEY);
export const findRacLogDocument = () => findFormDocument(RAC_LOG_SOURCE_KEY);

const ENTRY_COLUMNS = 'id,document_id,folio,revision,status,values,created_at,updated_at,created_by,created_by_name,updated_by_name';

export async function loadRacEntries(documentIds: string[]): Promise<RacEntryInput[]> {
    if (!documentIds.length) return [];
    const db = getServerSupabase();
    const out: RacEntryInput[] = [];
    for (let offset = 0; ; offset += 200) {
        const { data, error } = await db.from('document_entries').select(ENTRY_COLUMNS)
            .in('document_id', documentIds).order('folio').order('id').range(offset, offset + 199);
        if (error) throw new Error(`No se pudieron consultar las RAC: ${error.message}`);
        out.push(...(data || []) as RacEntryInput[]);
        if (!data || data.length < 200) break;
    }
    return out;
}

export async function loadRacEntry(entryId: string) {
    const { data, error } = await getServerSupabase().from('document_entries').select(`${ENTRY_COLUMNS},template_version,template_revision,template_snapshot`).eq('id', entryId).maybeSingle();
    if (error) throw new Error(`No se pudo consultar la RAC: ${error.message}`);
    return data as (RacEntryInput & { created_by: string | null; template_version: string; template_revision: number; template_snapshot: unknown }) | null;
}

export async function loadActiveEmployees(): Promise<{ id: string; full_name: string }[]> {
    const { data, error } = await getServerSupabase().from('employees').select('id,full_name').eq('is_active', true);
    if (error) throw new Error(`No se pudo consultar el personal: ${error.message}`);
    return (data || []) as { id: string; full_name: string }[];
}

// ---------------------------------------------------------------- avisos ----

const JOB = 'rac';

/**
 * Avisos de vencimiento de RAC, a lo más una vez por hora (la campana lo
 * dispara al consultar). A cada responsable le llega lo suyo, por vencer o
 * vencido; al módulo (sin destinatario) sólo lo vencido o lo que no tiene a
 * nadie identificado. `dedupe_key` evita repetir el mismo aviso.
 */
export async function generateRacNotifications(force = false): Promise<number> {
    const db = getServerSupabase();
    if (!force) {
        await db.from('notification_jobs').upsert({ job: JOB, last_run_at: '1970-01-01T00:00:00Z' }, { onConflict: 'job', ignoreDuplicates: true });
        const cutoff = new Date(Date.now() - 60 * 60 * 1000).toISOString();
        const { data: claimed, error } = await db.from('notification_jobs').update({ last_run_at: new Date().toISOString() })
            .eq('job', JOB).lt('last_run_at', cutoff).select('job');
        if (error || !claimed?.length) return 0;
    }
    const { ids } = await findRacDocument();
    const today = todayIso();
    const racs = (await loadRacEntries(ids)).filter(entry => entry.status === 'draft').map(entry => deriveRac(entry, today));
    const employees = await loadActiveEmployees();
    const rows: Record<string, unknown>[] = [];
    const push = (rac: RacSummary, due: RacDue, recipient: string | null) => {
        const overdue = due.state === 'overdue';
        const what = due.label.toLowerCase();
        rows.push({
            module_code: RAC_MODULE, event: overdue ? 'rac.overdue' : 'rac.due_soon',
            title: `${overdue ? 'Vencida' : 'Por vencer'}: ${rac.numero} · ${what}`,
            body: [rac.proceso, due.responsable ? `Responsable: ${due.responsable}` : null, `${overdue ? 'venció' : 'vence'} el ${formatDate(due.date)}`].filter(Boolean).join(' · '),
            link: `/corrective-actions/${rac.entryId}`, entity_table: 'document_entries', entity_id: rac.entryId, recipient_id: recipient,
            dedupe_key: `rac:${rac.entryId}:${due.kind}:${due.table ?? ''}${due.index ?? ''}:${due.date}:${overdue ? 'vencido' : 'proximo'}:${recipient ?? 'modulo'}`,
        });
    };
    for (const rac of racs) for (const due of rac.dues) {
        if (due.state === 'on_time') continue;
        const recipients = employees.filter(employee => nameMatches(employee.full_name, due.responsable));
        for (const employee of recipients) push(rac, due, employee.id);
        if (due.state === 'overdue' || !recipients.length) push(rac, due, null);
    }
    if (!rows.length) return 0;
    const { error } = await db.from('notifications').upsert(rows, { onConflict: 'dedupe_key', ignoreDuplicates: true });
    if (error) throw new Error(error.message);
    return rows.length;
}
