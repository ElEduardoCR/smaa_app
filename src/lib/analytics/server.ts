import 'server-only';

import { getServerSupabase } from '@/lib/supabaseServer';
import { todayIso } from '@/lib/rac/tracking';
import { FORM_KEYS, buildAnalytics, type AnalyticsInput, type EntryRow, type FormData, type FormKey, type SgcAnalytics } from './sgc';

export const ANALYTICS_MODULE = 'analytics';

const PAGE = 1000;

/** Lee todas las filas de una consulta, de mil en mil. */
async function readAll<T>(label: string, query: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
    const out: T[] = [];
    for (let from = 0; ; from += PAGE) {
        const { data, error } = await query(from, from + PAGE - 1);
        if (error) throw new Error(`No se pudo consultar ${label}: ${error.message}`);
        const rows = (data || []) as T[];
        out.push(...rows);
        if (rows.length < PAGE) return out;
    }
}

type DocumentRow = { id: string; folio: string; title: string; status: string; source_key: string | null; template_schema: unknown; updated_at: string };

async function loadForms(documents: DocumentRow[]): Promise<Record<FormKey, FormData>> {
    const db = getServerSupabase();
    const keys = Object.keys(FORM_KEYS) as FormKey[];
    const byKey = new Map<FormKey, DocumentRow[]>();
    for (const key of keys) {
        byKey.set(key, documents.filter(doc => doc.source_key === FORM_KEYS[key]));
    }
    const ids = [...byKey.values()].flat().map(doc => doc.id);
    const entries = ids.length ? await readAll<EntryRow>('las capturas', (from, to) => db.from('document_entries')
        .select('id,document_id,folio,revision,status,values,created_at,updated_at,created_by_name,updated_by_name')
        .in('document_id', ids).order('id').range(from, to)) : [];
    return Object.fromEntries(keys.map(key => {
        const docs = byKey.get(key) || [];
        const usable = docs.filter(doc => !['obsolete', 'pending_obsolete'].includes(doc.status)).sort((a, b) => b.updated_at.localeCompare(a.updated_at));
        const current = usable[0] ?? docs[0] ?? null;
        const docIds = new Set(docs.map(doc => doc.id));
        return [key, { documentId: current?.id ?? null, template: current?.template_schema ?? null, entries: entries.filter(entry => docIds.has(entry.document_id)) }];
    })) as Record<FormKey, FormData>;
}

export async function loadSgcAnalytics(requestedYear?: number): Promise<SgcAnalytics> {
    const db = getServerSupabase();
    const today = todayIso();
    const currentYear = Number(today.slice(0, 4));
    const year = requestedYear && requestedYear >= 2000 && requestedYear <= currentYear + 1 ? requestedYear : currentYear;

    const [documents, workOrders, quotations, deliveries, deliveryPhotos, closures, warranty, purchaseOrders, suppliers, employees] = await Promise.all([
        readAll<DocumentRow>('los documentos', (from, to) => db.from('documents').select('id,folio,title,status,source_key,template_schema,updated_at').order('id').range(from, to)),
        readAll<AnalyticsInput['workOrders'][number] & { created_at: string }>('las OT', (from, to) => db.from('work_orders')
            .select('id,order_number,client_name,quotation_id,status,qc_released_at,cancelled_at,created_at').order('id').range(from, to)),
        readAll<AnalyticsInput['quotations'][number]>('las cotizaciones', (from, to) => db.from('quotations').select('id,quotation_number,delivery_date').order('id').range(from, to)),
        readAll<AnalyticsInput['deliveries'][number]>('las entregas', (from, to) => db.from('deliveries')
            .select('id,delivery_number,work_order_id,stage,delivered_at,quantity,delivery_signature_url,evidence_photo_url,evidence_signed_url').order('id').range(from, to)),
        readAll<AnalyticsInput['deliveryPhotos'][number]>('las fotos de entrega', (from, to) => db.from('delivery_photos').select('delivery_id,kind').order('id').range(from, to)),
        readAll<AnalyticsInput['closures'][number]>('las liberaciones', (from, to) => db.from('work_order_closures')
            .select('id,work_order_id,qc_status,qc_released_qty,qc_rejected_qty,qc_decided_at').not('qc_decided_at', 'is', null).order('id').range(from, to)),
        readAll<AnalyticsInput['warranty'][number]>('las garantías', (from, to) => db.from('work_order_warranty_events')
            .select('id,work_order_id,reopened_at,quantity,kind,reason').order('id').range(from, to)),
        readAll<AnalyticsInput['purchaseOrders'][number]>('las compras', (from, to) => db.from('purchase_orders')
            .select('id,po_number,supplier_id,status,created_at,is_active').order('id').range(from, to)),
        readAll<AnalyticsInput['suppliers'][number]>('los proveedores', (from, to) => db.from('suppliers').select('id,name,business_name').order('id').range(from, to)),
        readAll<AnalyticsInput['employees'][number]>('el personal', (from, to) => db.from('employees').select('id,full_name,role,is_active').order('id').range(from, to)),
    ]);
    const forms = await loadForms(documents);

    const years = new Set<number>([currentYear]);
    for (const order of workOrders) {
        const y = Number((order.qc_released_at || order.created_at || '').slice(0, 4));
        if (y >= 2000) years.add(y);
    }
    years.add(year);

    const input: AnalyticsInput = {
        year, today, generatedAt: new Date().toISOString(), forms,
        workOrders, quotations, deliveries, deliveryPhotos, closures, warranty, purchaseOrders, suppliers, employees,
        documents: documents.map(doc => ({ id: doc.id, folio: doc.folio, title: doc.title, status: doc.status })),
    };
    return buildAnalytics(input, [...years].sort((a, b) => b - a));
}
