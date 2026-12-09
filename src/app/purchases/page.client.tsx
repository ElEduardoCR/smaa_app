"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { matchesPurchaseSearch } from "@/lib/purchaseSearch";
import { supabase } from "@/lib/supabase";
import { generatePurchaseOrderPDF } from "@/lib/generatePoPdf";
import { receivePurchaseOrderAction, deletePurchaseOrderAction as obsoletePOAction, restorePurchaseOrderAction } from "@/app/actions/purchases";
import { uploadPurchaseFiles } from "@/lib/purchaseUploads";
import { ShoppingCart, Plus, RefreshCw, ArrowLeft, Download, Eye, CheckCircle, Upload, FileText, Camera, Inbox, Search, X, Filter, Edit2, Archive, ArchiveRestore, Layers, Receipt, ChevronDown, ChevronRight } from "lucide-react";
import Link from "next/link";
import clsx from "clsx";
import { twMerge } from "tailwind-merge";

function cn(...inputs: (string | undefined | null | false)[]) {
    return twMerge(clsx(inputs));
}

type PO = {
    id: string;
    po_number: string;
    status: string;
    subtotal: number;
    vat_total: number;
    total: number;
    supplier_quote_url: string | null;
    invoice_url: string | null;
    evidence_photo_url: string | null;
    created_at: string;
    invoice_date: string | null;
    is_active?: boolean;
    purchase_group_id?: string | null;
    notes?: string | null;
    supplier: { name?: string | null; business_name: string; rfc: string; email?: string; address?: string; is_active?: boolean; } | null;
    items: Array<{ id: string; description: string; quantity: number; unit_price: number; line_total: number; notes?: string | null }>;
};

export default function PurchasesPage({ canEdit = true, canDelete = true }: { canEdit?: boolean; canDelete?: boolean }) {
    const [orders, setOrders] = useState<PO[]>([]);
    const [attachmentCounts, setAttachmentCounts] = useState<Record<string, { invoice: number; evidence: number; other: number }>>({});
    const [isLoading, setIsLoading] = useState(true);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [receivingPO, setReceivingPO] = useState<string | null>(null);
    const [receiveFiles, setReceiveFiles] = useState<File[]>([]);
    const [receiveEvidenceFiles, setReceiveEvidenceFiles] = useState<File[]>([]);
    const [uploadingReceive, setUploadingReceive] = useState(false);
    const [pendingInboxCount, setPendingInboxCount] = useState(0);
    const [showObsolete, setShowObsolete] = useState(false);
    const [expandedOrders, setExpandedOrders] = useState<Set<string>>(new Set());

    // Filtros
    const [search, setSearch] = useState("");
    const [minValue, setMinValue] = useState("");
    const [maxValue, setMaxValue] = useState("");
    const [statusFilter, setStatusFilter] = useState("all");

    const fetchOrders = async () => {
        setIsLoading(true);
        try {
            // Fetch every page so historical notes remain searchable beyond the API row limit.
            const pageSize = 500;
            const allOrders: PO[] = [];
            for (let offset = 0; ; offset += pageSize) {
                const { data, error } = await supabase
                    .from('purchase_orders')
                    .select('*, supplier:suppliers(name, business_name, rfc, email, address, is_active), items:purchase_order_items(id, description, quantity, unit_price, line_total, notes)')
                    .order('invoice_date', { ascending: false, nullsFirst: false })
                    .order('created_at', { ascending: false })
                    .order('id')
                    .range(offset, offset + pageSize - 1);
                if (error) throw error;
                allOrders.push(...(data || []).map(po => ({ ...po, supplier: Array.isArray(po.supplier) ? po.supplier[0] : po.supplier })) as PO[]);
                if ((data?.length || 0) < pageSize) break;
            }
            setOrders(allOrders);

            // Traer el conteo de adjuntos por PO en una sola query
            try {
                const { data: attCounts } = await supabase
                    .from('purchase_order_attachments')
                    .select('purchase_order_id, kind');
                const map: Record<string, { invoice: number; evidence: number; other: number }> = {};
                for (const a of (attCounts || []) as any[]) {
                    const pid = a.purchase_order_id;
                    if (!map[pid]) map[pid] = { invoice: 0, evidence: 0, other: 0 };
                    if (a.kind === 'invoice') map[pid].invoice++;
                    else if (a.kind === 'evidence') map[pid].evidence++;
                    else map[pid].other++;
                }
                setAttachmentCounts(map);
            } catch (attErr) {
                // Si la tabla no existe aún (migración pendiente), no rompemos la lista.
                console.warn('No se pudieron cargar conteos de adjuntos:', attErr);
            }
        } catch (error: any) {
            console.error("Error fetching purchase orders:", error);
        } finally {
            setIsLoading(false);
        }
    };

    const fetchPendingInbox = async () => {
        const { count } = await supabase
            .from('invoice_inbox')
            .select('id', { count: 'exact', head: true })
            .eq('status', 'pending');
        setPendingInboxCount(count || 0);
    };

    useEffect(() => { fetchOrders(); fetchPendingInbox(); }, []);

    const handleObsolete = async (po: PO) => {
        if (!confirm(`¿Obsoletar la orden ${po.po_number}?\n\nNo se borrará, solo se ocultará. Se puede restaurar después.`)) return;
        try {
            await obsoletePOAction(po.id);
            fetchOrders();
        } catch (e: any) {
            alert(`Error al obsoletar: ${e.message}`);
        }
    };

    const handleRestore = async (po: PO) => {
        if (!confirm(`¿Restaurar la orden ${po.po_number}?`)) return;
        try {
            await restorePurchaseOrderAction(po.id);
            fetchOrders();
        } catch (e: any) {
            alert(`Error al restaurar: ${e.message}`);
        }
    };

    const handleDownloadPDF = async (po: PO) => {
        try {
            const { data: items, error } = await supabase
                .from('purchase_order_items')
                .select('*')
                .eq('purchase_order_id', po.id);
            if (error) throw error;

            await generatePurchaseOrderPDF({
                po_number: po.po_number,
                created_at: po.created_at,
                subtotal: po.subtotal,
                vat_total: po.vat_total,
                total: po.total,
                notes: po.notes,
                supplier: po.supplier,
                items: items || []
            });
        } catch (error: any) {
            console.error("PDF error:", error);
            alert("Error generating PDF: " + error.message);
        }
    };

    const getStatusStyle = (status: string) => {
        switch (status) {
            case 'Draft': return "bg-neutral-500/10 text-neutral-400 border-neutral-500/20";
            case 'Sent': return "bg-orange-500/10 text-orange-400 border-orange-500/20";
            case 'Approved': return "bg-amber-500/10 text-amber-400 border-amber-500/20";
            case 'Received': return "bg-emerald-500/10 text-emerald-400 border-emerald-500/20";
            default: return "bg-neutral-500/10 text-neutral-400 border-neutral-500/20";
        }
    };

    const handleReceive = async (poId: string) => {
        if (receiveFiles.length === 0) {
            alert("Adjunta al menos una factura (PDF, XML o imagen).");
            return;
        }

        setIsSubmitting(true);
        setUploadingReceive(true);
        try {
            // Los archivos suben directo a Storage; al servidor sólo van las rutas.
            const invoices = await uploadPurchaseFiles(poId, receiveFiles, "invoice");
            const evidences = await uploadPurchaseFiles(poId, receiveEvidenceFiles, "evidence");
            setUploadingReceive(false);

            await receivePurchaseOrderAction(poId, invoices, evidences);

            setReceivingPO(null);
            setReceiveFiles([]);
            setReceiveEvidenceFiles([]);
            fetchOrders();
        } catch (error: any) {
            console.error("Error receiving PO:", error);
            alert("Error al recibir la compra: " + error.message);
        } finally {
            setIsSubmitting(false);
            setUploadingReceive(false);
        }
    };

    const openReceiveModal = (poId: string) => {
        setReceivingPO(poId);
        setReceiveFiles([]);
        setReceiveEvidenceFiles([]);
    };

    const formatCurrency = (amt: number) => `$${Number(amt).toFixed(2)}`;

    const min = minValue.trim() === "" ? null : Number(minValue);
    const max = maxValue.trim() === "" ? null : Number(maxValue);

    const filteredOrders = orders.filter((po) => {
        // Filtro de obsoletos: solo mostrar si el toggle está activo
        if (!showObsolete && po.is_active === false) return false;
        // Busca también el uso/proyecto en notas generales y por artículo.
        if (search.trim()) {
            const hay = matchesPurchaseSearch(search, po);
            if (!hay) return false;
        }
        // Filtro por valor (total)
        const total = Number(po.total) || 0;
        if (min != null && !isNaN(min) && total < min) return false;
        if (max != null && !isNaN(max) && total > max) return false;
        // Filtro por status
        if (statusFilter !== "all" && po.status !== statusFilter) return false;
        return true;
    });

    const hasActiveFilters = search.trim() !== "" || minValue.trim() !== "" || maxValue.trim() !== "" || statusFilter !== "all";

    const clearFilters = () => {
        setSearch(""); setMinValue(""); setMaxValue(""); setStatusFilter("all");
    };

    const toggleOrder = (id: string) => {
        setExpandedOrders((current) => {
            const next = new Set(current);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };

    const handleRowClick = (event: React.MouseEvent<HTMLTableRowElement>, id: string) => {
        if ((event.target as HTMLElement).closest('a, button, input, label')) return;
        toggleOrder(id);
    };

    const STATUS_OPTIONS = [
        { value: "all", label: "Todos los estados" },
        { value: "Draft", label: "Draft" },
        { value: "Sent", label: "Sent" },
        { value: "Approved", label: "Approved" },
        { value: "Received", label: "Received" },
    ];

    return (
        <div className="min-h-screen bg-[#0a0a0a] text-neutral-200 p-3 sm:p-6 md:p-8 lg:p-10 font-[family-name:var(--font-sans)]">
            <div className="w-full space-y-8">
                <header className="flex flex-col md:flex-row md:items-center justify-between gap-6 bg-neutral-800/40 p-6 rounded-3xl border border-neutral-700/50 backdrop-blur-sm">
                    <div className="flex items-center gap-4">
                        <Link href="/" className="p-3 bg-neutral-800 hover:bg-neutral-700 rounded-xl transition-colors text-neutral-400 hover:text-white border border-neutral-700"><ArrowLeft className="w-5 h-5" /></Link>
                        <div>
                            <h1 className="text-3xl font-bold text-white flex items-center gap-3"><ShoppingCart className="w-8 h-8 text-orange-400" />Compras</h1>
                            <p className="text-neutral-400 text-sm mt-1">Órdenes de compra a proveedores</p>
                        </div>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-3">
                        <Link href="/purchases/inbox" className="relative flex items-center justify-center gap-2 bg-neutral-800 hover:bg-neutral-700 text-white px-5 py-3 rounded-xl font-medium transition-all border border-neutral-700">
                            <Inbox className="w-5 h-5 text-orange-400" /> Bandeja IA
                            {pendingInboxCount > 0 && (
                                <span className="ml-1 inline-flex items-center justify-center min-w-[1.5rem] h-6 px-2 text-xs font-bold rounded-full bg-orange-500 text-white">
                                    {pendingInboxCount}
                                </span>
                            )}
                        </Link>
                        <Link href="/purchases/new" className="flex items-center justify-center gap-2 bg-orange-500 hover:bg-orange-600 text-white px-6 py-3 rounded-xl font-medium transition-all hover:shadow-[0_0_20px_rgba(249,115,22,0.4)] active:scale-95">
                            <Plus className="w-5 h-5" /> Nueva Orden de Compra
                        </Link>
                    </div>
                </header>

                {/* Barra de filtros */}
                <div className="bg-neutral-800/40 border border-neutral-700/50 rounded-3xl p-5 backdrop-blur-sm">
                    <div className="flex flex-col xl:flex-row xl:items-center gap-4">
                        <div className="flex items-center gap-2 text-neutral-400 text-sm font-medium flex-shrink-0">
                            <Filter className="w-4 h-4" /> Filtros
                        </div>
                        <div className="flex flex-col sm:flex-row gap-3 flex-1 flex-wrap">
                            {/* Búsqueda por nombre / PO / RFC */}
                            <div className="relative flex-1 min-w-0 min-w-[240px]">
                                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500 pointer-events-none" />
                                <input
                                    type="text"
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                placeholder="Buscar artículo, notas, proyecto, proveedor o # PO..."
                                    aria-label="Buscar compras por artículo, notas, proyecto, proveedor o folio"
                                    className="w-full bg-neutral-900/60 border border-neutral-700/50 rounded-xl pl-10 pr-9 py-2.5 text-sm text-neutral-200 placeholder:text-neutral-500 focus:outline-none focus:border-orange-500/50 focus:ring-2 focus:ring-orange-500/20"
                                />
                                {search && (
                                    <button onClick={() => setSearch("")} className="absolute right-2 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-white p-1 rounded-md hover:bg-neutral-700/50">
                                        <X className="w-3.5 h-3.5" />
                                    </button>
                                )}
                            </div>
                            {/* Rango de valor */}
                            <div className="flex items-center gap-2">
                                <span className="text-neutral-500 text-sm">Valor</span>
                                <input
                                    type="number"
                                    inputMode="decimal"
                                    value={minValue}
                                    onChange={(e) => setMinValue(e.target.value)}
                                    placeholder="Mín"
                                    className="w-24 bg-neutral-900/60 border border-neutral-700/50 rounded-xl px-3 py-2.5 text-sm text-neutral-200 placeholder:text-neutral-500 focus:outline-none focus:border-orange-500/50 focus:ring-2 focus:ring-orange-500/20"
                                />
                                <span className="text-neutral-600">–</span>
                                <input
                                    type="number"
                                    inputMode="decimal"
                                    value={maxValue}
                                    onChange={(e) => setMaxValue(e.target.value)}
                                    placeholder="Máx"
                                    className="w-24 bg-neutral-900/60 border border-neutral-700/50 rounded-xl px-3 py-2.5 text-sm text-neutral-200 placeholder:text-neutral-500 focus:outline-none focus:border-orange-500/50 focus:ring-2 focus:ring-orange-500/20"
                                />
                            </div>
                            {/* Status */}
                            <select
                                value={statusFilter}
                                onChange={(e) => setStatusFilter(e.target.value)}
                                className="bg-neutral-900/60 border border-neutral-700/50 rounded-xl px-3 py-2.5 text-sm text-neutral-200 focus:outline-none focus:border-orange-500/50 focus:ring-2 focus:ring-orange-500/20 [color-scheme:dark]"
                            >
                                {STATUS_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                            </select>
                            {hasActiveFilters && (
                                <button onClick={clearFilters} className="inline-flex items-center gap-1.5 text-sm text-neutral-400 hover:text-white bg-neutral-800/60 hover:bg-neutral-700/60 px-3 py-2.5 rounded-xl border border-neutral-700/50 whitespace-nowrap">
                                    <X className="w-3.5 h-3.5" /> Limpiar
                                </button>
                            )}
                            <label className="flex items-center gap-1.5 text-xs text-neutral-300 cursor-pointer select-none whitespace-nowrap">
                                <input type="checkbox" checked={showObsolete} onChange={(e) => setShowObsolete(e.target.checked)} className="w-4 h-4 accent-orange-500" />
                                <Archive className="w-3.5 h-3.5" /> Mostrar obsoletos
                            </label>
                        </div>
                    </div>
                </div>

                <div className="bg-neutral-800/40 border border-neutral-700/50 rounded-3xl overflow-hidden backdrop-blur-sm">
                    <div className="p-6 border-b border-neutral-700/50 flex justify-between items-center bg-neutral-800/20">
                        <h2 className="text-xl font-semibold text-white">
                            Órdenes de Compra
                            <span className="ml-2 text-sm font-normal text-neutral-400">
                                {hasActiveFilters ? `${filteredOrders.length} de ${orders.length}` : orders.length}
                            </span>
                        </h2>
                        <button onClick={fetchOrders} className="p-2 text-neutral-400 hover:text-white hover:bg-neutral-700 rounded-lg transition-colors flex items-center gap-2 text-sm font-medium" disabled={isLoading}>
                            <RefreshCw className={cn("w-4 h-4", isLoading && "animate-spin text-orange-400")} /> Refresh
                        </button>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm whitespace-nowrap">
                            <thead className="bg-neutral-900/50 text-neutral-400 uppercase text-xs font-semibold tracking-wider">
                                <tr>
                                    <th className="px-6 py-4 rounded-tl-xl">PO #</th>
                                    <th className="px-6 py-4">Proveedor</th>
                                    <th className="px-6 py-4">Fecha Factura</th>
                                    <th className="px-6 py-4">Total</th>
                                    <th className="px-6 py-4">Status</th>
                                    <th className="px-6 py-4">Cotización Prov.</th>
                                    <th className="px-6 py-4 text-center">Archivos</th>
                                    <th className="px-6 py-4 rounded-tr-xl text-right">Acciones</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-neutral-700/50">
                                {isLoading ? (
                                    <tr><td colSpan={8} className="px-6 py-12 text-center text-neutral-400"><RefreshCw className="w-6 h-6 animate-spin mx-auto mb-3 text-orange-500" />Loading...</td></tr>
                                ) : filteredOrders.length === 0 ? (
                                    <tr><td colSpan={8} className="px-6 py-12 text-center text-neutral-400">
                                        <div className="bg-neutral-800/50 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 border border-neutral-700"><ShoppingCart className="w-8 h-8 text-neutral-500" /></div>
                                        {hasActiveFilters ? (
                                            <>
                                                <p className="text-lg text-neutral-300 font-medium">Sin resultados para estos filtros</p>
                                                <p className="text-sm mt-1">Ajusta la búsqueda o limpia los filtros.</p>
                                            </>
                                        ) : (
                                            <>
                                                <p className="text-lg text-neutral-300 font-medium">No hay órdenes de compra</p>
                                                <p className="text-sm mt-1">Crea tu primera orden para verla aquí.</p>
                                            </>
                                        )}
                                    </td></tr>
                                ) : (
                                    (() => {
                                        // Calcular el conteo de POs por grupo (para mostrar "1/3", "2/3", etc.)
                                        const groupCounts: Record<string, number> = {};
                                        for (const p of filteredOrders) {
                                            if (p.purchase_group_id) {
                                                groupCounts[p.purchase_group_id] = (groupCounts[p.purchase_group_id] || 0) + 1;
                                            }
                                        }
                                        // Calcular la posición de cada PO dentro de su grupo (ordenado por po_number)
                                        const groupPosition: Record<string, { idx: number; total: number }> = {};
                                        const byGroup: Record<string, PO[]> = {};
                                        for (const p of filteredOrders) {
                                            if (p.purchase_group_id) {
                                                (byGroup[p.purchase_group_id] = byGroup[p.purchase_group_id] || []).push(p);
                                            }
                                        }
                                        for (const gid of Object.keys(byGroup)) {
                                            byGroup[gid].sort((a, b) => (a.po_number || '').localeCompare(b.po_number || ''));
                                            byGroup[gid].forEach((p, i) => {
                                                groupPosition[p.id] = { idx: i + 1, total: byGroup[gid].length };
                                            });
                                        }
                                        return filteredOrders.map((po) => {
                                        const isObsolete = po.is_active === false;
                                        const supplierObsolete = po.supplier?.is_active === false;
                                        const grpInfo = po.purchase_group_id ? groupPosition[po.id] : null;
                                        const isExpanded = expandedOrders.has(po.id);
                                        return (
                                            <Fragment key={po.id}>
                                            <tr
                                                className={cn(
                                                "transition-colors cursor-pointer focus:outline-none focus:bg-neutral-800/80",
                                                isObsolete
                                                    ? "bg-neutral-900/30 text-neutral-500 hover:bg-neutral-800/40"
                                                    : "hover:bg-neutral-800/80",
                                                isExpanded && "bg-neutral-800/60"
                                                )}
                                                onClick={(event) => handleRowClick(event, po.id)}
                                                onKeyDown={(event) => {
                                                    if (event.key === 'Enter' || event.key === ' ') {
                                                        event.preventDefault();
                                                        toggleOrder(po.id);
                                                    }
                                                }}
                                                tabIndex={0}
                                                aria-expanded={isExpanded}
                                            >
                                                <td className="px-6 py-4">
                                                    <div className="flex flex-col gap-1 items-start">
                                                        <div className="flex items-center gap-2">
                                                            {isExpanded ? <ChevronDown className="w-4 h-4 text-orange-400" /> : <ChevronRight className="w-4 h-4 text-neutral-500" />}
                                                            <span className={cn(
                                                                "font-mono font-medium px-2.5 py-1 rounded-md border",
                                                                isObsolete
                                                                    ? "text-neutral-500 line-through bg-neutral-700/20 border-neutral-700/30"
                                                                    : "text-orange-300 bg-orange-500/10 border-orange-500/20"
                                                            )}>{po.po_number}</span>
                                                        </div>
                                                        {grpInfo && grpInfo.total > 1 && (
                                                            <span
                                                                title={`Multicompra: ${grpInfo.total} proveedores en este grupo`}
                                                                className="inline-flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-violet-500/15 text-violet-300 border border-violet-500/30"
                                                            >
                                                                <Layers className="w-2.5 h-2.5" /> Multi {grpInfo.idx}/{grpInfo.total}
                                                            </span>
                                                        )}
                                                    </div>
                                                </td>
                                                <td className={cn(
                                                    "px-6 py-4 font-medium whitespace-normal min-w-[14rem]",
                                                    isObsolete ? "text-neutral-500" : "text-neutral-200"
                                                )}>
                                                    <span>{po.supplier?.name || po.supplier?.business_name || "Sin proveedor"}</span>
                                                    {po.notes && <span className="block text-xs text-amber-200/80 font-normal mt-1 max-w-sm line-clamp-2" title={po.notes}>{po.notes}</span>}
                                                    {po.supplier?.name && (
                                                        <span className="block text-[11px] text-neutral-500 font-normal mt-0.5">{po.supplier.business_name}</span>
                                                    )}
                                                    {supplierObsolete && po.supplier && (
                                                        <span className="ml-1.5 text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 align-middle">
                                                            prov. obsoleto
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="px-6 py-4 text-neutral-400">{new Date(po.invoice_date || po.created_at).toLocaleDateString()}</td>
                                                <td className={cn("px-6 py-4 font-medium", isObsolete ? "text-neutral-500" : "text-emerald-400")}>{formatCurrency(po.total)}</td>
                                                <td className="px-6 py-4"><span className={cn("px-2.5 py-1 rounded-full text-xs font-semibold border", getStatusStyle(po.status))}>{po.status}</span></td>
                                                <td className="px-6 py-4">
                                                    {po.supplier_quote_url ? (
                                                        <a href={po.supplier_quote_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400 hover:text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20 px-2.5 py-1.5 rounded-lg border border-emerald-500/20"><Eye className="w-3.5 h-3.5" /> Ver</a>
                                                    ) : <span className="text-neutral-600 text-xs">—</span>}
                                                </td>

                                                <td className="px-6 py-4 text-center">
                                                    {(() => {
                                                        const counts = attachmentCounts[po.id] || { invoice: 0, evidence: 0, other: 0 };
                                                        const total = counts.invoice + counts.evidence + counts.other;
                                                        if (total === 0) {
                                                            return <span className="text-neutral-600 text-xs">—</span>;
                                                        }
                                                        return (
                                                            <div className="inline-flex items-center gap-1.5 flex-wrap justify-center">
                                                                {counts.invoice > 0 && (
                                                                    <span
                                                                        title={`${counts.invoice} factura${counts.invoice === 1 ? "" : "s"}`}
                                                                        className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-300 border border-emerald-500/20"
                                                                    >
                                                                        <Receipt className="w-3 h-3" /> {counts.invoice}
                                                                    </span>
                                                                )}
                                                                {counts.evidence > 0 && (
                                                                    <span
                                                                        title={`${counts.evidence} foto${counts.evidence === 1 ? "" : "s"}`}
                                                                        className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md bg-orange-500/10 text-orange-300 border border-orange-500/20"
                                                                    >
                                                                        <Camera className="w-3 h-3" /> {counts.evidence}
                                                                    </span>
                                                                )}
                                                                {counts.other > 0 && (
                                                                    <span
                                                                        title={`${counts.other} otro${counts.other === 1 ? "" : "s"}`}
                                                                        className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md bg-violet-500/10 text-violet-300 border border-violet-500/20"
                                                                    >
                                                                        <FileText className="w-3 h-3" /> {counts.other}
                                                                    </span>
                                                                )}
                                                            </div>
                                                        );
                                                    })()}
                                                </td>

                                                <td className="px-6 py-4 text-right space-x-2 whitespace-nowrap">
                                                    {isObsolete ? (
                                                        canEdit && (
                                                            <button onClick={() => handleRestore(po)} className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400 hover:text-white bg-emerald-500/10 hover:bg-emerald-500 px-3 py-1.5 rounded-lg border border-emerald-500/20 transition-colors" title="Restaurar">
                                                                <ArchiveRestore className="w-3.5 h-3.5" /> Restaurar
                                                            </button>
                                                        )
                                                    ) : (
                                                        <>
                                                            {po.status !== 'Received' ? (
                                                                canEdit && (
                                                                    <button onClick={() => openReceiveModal(po.id)} className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400 hover:text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20 px-3 py-1.5 rounded-lg border border-emerald-500/20 transition-colors">
                                                                        <CheckCircle className="w-3.5 h-3.5" /> Recibir
                                                                    </button>
                                                                )
                                                            ) : po.invoice_url ? (
                                                                <a href={po.invoice_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-xs font-medium text-orange-400 hover:text-orange-300 bg-orange-500/10 hover:bg-orange-500/20 px-3 py-1.5 rounded-lg border border-orange-500/20 transition-colors">
                                                                    <FileText className="w-3.5 h-3.5" /> Factura
                                                                </a>
                                                            ) : null}
                                                            <Link href={`/purchases/${po.id}`} className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-400 hover:text-cyan-300 bg-cyan-500/10 hover:bg-cyan-500/20 px-3 py-1.5 rounded-lg border border-cyan-500/20 transition-colors">
                                                                <Edit2 className="w-3.5 h-3.5" /> Editar
                                                            </Link>
                                                            <button onClick={() => handleDownloadPDF(po)} className="inline-flex items-center gap-1.5 text-xs font-medium text-orange-400 hover:text-orange-300 bg-orange-500/10 hover:bg-orange-500/20 px-3 py-1.5 rounded-lg border border-orange-500/20 transition-colors">
                                                                <Download className="w-3.5 h-3.5" /> PDF
                                                            </button>
                                                            {canDelete && (
                                                                <button onClick={() => handleObsolete(po)} className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-400 hover:text-white bg-amber-500/10 hover:bg-amber-500 px-3 py-1.5 rounded-lg border border-amber-500/20 transition-colors" title="Obsoletar">
                                                                    <Archive className="w-3.5 h-3.5" /> Obsoletar
                                                                </button>
                                                            )}
                                                        </>
                                                    )}
                                                </td>
                                            </tr>
                                            {isExpanded && (
                                                <tr className="bg-neutral-950/45">
                                                    <td colSpan={8} className="px-6 py-4 whitespace-normal">
                                                        {po.notes && (
                                                            <div className="mb-3 ml-0 md:ml-6 text-sm text-neutral-300">
                                                                <p className="text-xs text-amber-300 font-semibold mb-1">Notas / propósito de la compra</p>
                                                                <p className="whitespace-pre-wrap">{po.notes}</p>
                                                            </div>
                                                        )}
                                                        <div className="rounded-xl border border-neutral-700/50 overflow-hidden ml-0 md:ml-6">
                                                            <div className="px-4 py-2.5 bg-neutral-900/70 border-b border-neutral-700/50 flex items-center justify-between gap-3">
                                                                <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-300">Artículos comprados</h3>
                                                                <span className="text-xs text-neutral-500">{po.items?.length || 0} partida{po.items?.length === 1 ? "" : "s"}</span>
                                                            </div>
                                                            {!po.items?.length ? (
                                                                <p className="px-4 py-4 text-sm text-neutral-500">Esta orden no tiene artículos registrados.</p>
                                                            ) : (
                                                                <div className="divide-y divide-neutral-800">
                                                                    {po.items.map((item) => (
                                                                        <div key={item.id} className="grid grid-cols-1 sm:grid-cols-12 gap-2 px-4 py-3 text-sm">
                                                                            <span className="sm:col-span-6 text-neutral-200">
                                                                                {item.description}
                                                                                {item.notes && <span className="block mt-1 text-xs text-amber-200 whitespace-pre-wrap">{item.notes}</span>}
                                                                            </span>
                                                                            <span className="sm:col-span-2 text-neutral-400 sm:text-center">Cant. {Number(item.quantity)}</span>
                                                                            <span className="sm:col-span-2 text-neutral-400 sm:text-right">{formatCurrency(item.unit_price)}</span>
                                                                            <span className="sm:col-span-2 text-emerald-400 font-medium sm:text-right">{formatCurrency(item.line_total)}</span>
                                                                        </div>
                                                                    ))}
                                                                </div>
                                                            )}
                                                        </div>
                                                    </td>
                                                </tr>
                                            )}
                                            </Fragment>
                                        );
                                        });
                                    })()
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>

            {/* Receive Modal — soporta múltiples facturas y múltiples fotos */}
            {receivingPO && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div className="bg-neutral-900 border border-neutral-700/50 rounded-2xl p-6 w-full max-w-lg shadow-2xl max-h-[90vh] overflow-y-auto">
                        <h3 className="text-xl font-bold text-white mb-2">Recibir Orden de Compra</h3>
                        <p className="text-neutral-400 text-sm mb-5">
                            Adjunta una o varias facturas del proveedor (puedes subir varias a la vez) y, opcionalmente,
                            fotos del material recibido.
                        </p>

                        <div className="space-y-5">
                            {/* Facturas (múltiples) */}
                            <div>
                                <div className="flex items-center justify-between mb-1.5">
                                    <label className="text-sm font-medium text-neutral-300">Factura(s) (PDF, XML o imagen) *</label>
                                    <span className="text-[10px] text-neutral-500">{receiveFiles.length} archivo{receiveFiles.length === 1 ? "" : "s"}</span>
                                </div>
                                <FileMultiPicker
                                    files={receiveFiles}
                                    onChange={setReceiveFiles}
                                    accept=".pdf,.xml,image/*"
                                    disabled={isSubmitting}
                                    primary
                                />
                            </div>

                            {/* Evidencia fotográfica (múltiples, opcional) */}
                            <div>
                                <div className="flex items-center justify-between mb-1.5">
                                    <label className="text-sm font-medium text-neutral-300">Fotos del material (opcional)</label>
                                    <span className="text-[10px] text-neutral-500">{receiveEvidenceFiles.length} archivo{receiveEvidenceFiles.length === 1 ? "" : "s"}</span>
                                </div>
                                <FileMultiPicker
                                    files={receiveEvidenceFiles}
                                    onChange={setReceiveEvidenceFiles}
                                    accept="image/*"
                                    disabled={isSubmitting}
                                />
                            </div>

                            <div className="pt-2 flex justify-end gap-3">
                                <button
                                    onClick={() => { setReceivingPO(null); setReceiveFiles([]); setReceiveEvidenceFiles([]); }}
                                    disabled={isSubmitting}
                                    className="px-5 py-2.5 text-sm font-medium text-neutral-300 hover:text-white bg-neutral-800 hover:bg-neutral-700 rounded-xl transition-colors"
                                >
                                    Cancelar
                                </button>
                                <button
                                    onClick={() => handleReceive(receivingPO)}
                                    disabled={receiveFiles.length === 0 || isSubmitting}
                                    className="px-5 py-2.5 text-sm font-medium text-white bg-emerald-500 hover:bg-emerald-600 rounded-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                                >
                                    {isSubmitting
                                        ? <><RefreshCw className="w-4 h-4 animate-spin" /> {uploadingReceive ? "Subiendo…" : "Procesando…"}</>
                                        : <><Upload className="w-4 h-4" /> Finalizar recepción</>}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

// =============================================================================
// FileMultiPicker
// Reutilizable: muestra la lista de archivos seleccionados, permite agregar
// más con un solo click, y quitar individualmente. El input nativo sigue
// aceptando `multiple` para arrastrar/soltar varios a la vez.
// =============================================================================
function FileMultiPicker({
    files,
    onChange,
    accept,
    disabled,
    primary = false,
}: {
    files: File[];
    onChange: (next: File[]) => void;
    accept: string;
    disabled?: boolean;
    primary?: boolean;
}) {
    const inputRef = useRef<HTMLInputElement | null>(null);

    const add = (incoming: FileList | null) => {
        if (!incoming) return;
        const next = [...files];
        for (let i = 0; i < incoming.length; i++) {
            const f = incoming[i];
            if (!f) continue;
            // Evitar duplicados por (name + size + lastModified)
            if (next.some((x) => x.name === f.name && x.size === f.size && x.lastModified === f.lastModified)) continue;
            next.push(f);
        }
        onChange(next);
    };

    const remove = (idx: number) => {
        onChange(files.filter((_, i) => i !== idx));
    };

    const formatSize = (bytes: number) => {
        if (bytes < 1024) return `${bytes} B`;
        if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
        return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    };

    return (
        <div className="space-y-2">
            <label
                onClick={() => !disabled && inputRef.current?.click()}
                onDragOver={(e) => { if (disabled) return; e.preventDefault(); }}
                onDrop={(e) => {
                    if (disabled) return;
                    e.preventDefault();
                    add(e.dataTransfer.files);
                }}
                className={cn(
                    "flex items-center justify-center gap-2 w-full bg-neutral-800/50 border-2 border-dashed rounded-xl px-4 py-4 text-sm cursor-pointer transition-colors",
                    primary
                        ? "border-emerald-500/40 text-emerald-200 hover:border-emerald-500/60 hover:bg-emerald-500/5"
                        : "border-neutral-700 text-neutral-300 hover:border-orange-500/40 hover:bg-neutral-800",
                    disabled && "opacity-50 pointer-events-none"
                )}
            >
                <Upload className="w-4 h-4" />
                <span>Subir archivo{files.length > 0 ? "s" : ""} (puedes arrastrar varios)</span>
                <input
                    ref={inputRef}
                    type="file"
                    multiple
                    accept={accept}
                    className="hidden"
                    disabled={disabled}
                    onChange={(e) => { add(e.target.files); e.target.value = ""; }}
                />
            </label>
            {files.length > 0 && (
                <ul className="space-y-1.5">
                    {files.map((f, idx) => (
                        <li
                            key={`${f.name}-${f.size}-${f.lastModified}-${idx}`}
                            className="flex items-center gap-2 bg-neutral-900/50 border border-neutral-700/60 rounded-lg px-3 py-2 text-sm"
                        >
                            <FileText className={cn("w-4 h-4 flex-shrink-0", primary ? "text-emerald-400" : "text-orange-400")} />
                            <div className="flex-1 min-w-0">
                                <p className="truncate text-neutral-200">{f.name}</p>
                                <p className="text-[10px] text-neutral-500">{formatSize(f.size)}</p>
                            </div>
                            <button
                                type="button"
                                disabled={disabled}
                                onClick={(e) => { e.preventDefault(); remove(idx); }}
                                className="p-1 text-neutral-500 hover:text-rose-300 disabled:opacity-50"
                                title="Quitar"
                            >
                                <X className="w-3.5 h-3.5" />
                            </button>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
