"use client";

import { useEffect, useState } from "react";
import { matchesSearch, partyLabel } from "@/lib/search";
import { supabase } from "@/lib/supabase";
import { FileText, Plus, RefreshCw, ArrowLeft, Download, FileSpreadsheet, Edit3, CheckCircle, Upload, Eye, Link2, Zap, Users } from "lucide-react";
import Link from "next/link";
import clsx from "clsx";
import { twMerge } from "tailwind-merge";
import { generateQuotationPDF } from "@/lib/generatePdf";
import QuotationDetailsModal from "./QuotationDetailsModal";
import IsicsaDownloadButton from "./IsicsaDownloadButton";
import ReceivableBadge, { type ReceivableLink } from "./ReceivableBadge";
import HorizontalTableScroll from "@/components/HorizontalTableScroll";
import { commissionersTotal, type Commissioner } from "@/lib/commissioners";
import { setQuotationClientPoAction, setQuotationStatusAction } from "@/app/actions/quotations";

function cn(...inputs: (string | undefined | null | false)[]) {
    return twMerge(clsx(inputs));
}

// Minimal type for listing
type Quotation = {
    id: string;
    quotation_number: string;
    title?: string | null;
    items?: { description: string }[];
    client_id: string;
    status: string;
    subtotal: number;
    vat_total: number;
    total: number;
    seller: string | null;
    delivery_time: string | null;
    delivery_date: string | null;
    receivable?: ReceivableLink;
    terms_conditions: string | null;
    client_po_url: string | null;
    commissioners: Commissioner[] | null;
    created_at: string;
    client?: {
        name?: string | null;
        business_name: string;
        rfc: string;
        email?: string;
        address?: string;
        payment_days?: number | null;
        requires_advance?: boolean | null;
        advance_pct?: number | null;
    };
};

export default function SalesPage() {
    const [search, setSearch] = useState("");
    const [canEdit, setCanEdit] = useState(false);
    const [quotations, setQuotations] = useState<Quotation[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [selectedQuote, setSelectedQuote] = useState<Quotation | null>(null);
    const [pendingMatches, setPendingMatches] = useState(0);

    const fetchPendingMatches = async () => {
        const { count } = await supabase
            .from('quotation_billing_matches')
            .select('id', { count: 'exact', head: true })
            .eq('status', 'pending');
        setPendingMatches(count || 0);
    };

    const fetchQuotations = async () => {
        setIsLoading(true);
        try {
            // El envío se identifica por ar_invoices.quotation_id, no por el estado de la venta.
            const query = (includeReceivable: boolean) => supabase
                .from('quotations')
                .select(`
                    id,
                    quotation_number,
                    title,
                    items:quotation_items(description),
                    client_id,
                    status,
                    subtotal,
                    vat_total,
                    total,
                    seller,
                    delivery_time,
                    delivery_date,
                    ${includeReceivable ? "receivable:ar_invoices!quotation_id(is_active,status)," : ""}
                    terms_conditions,
                    client_po_url,
                    commissioners,
                    created_at,
                    client:clients(name, business_name, rfc, email, address, payment_days, requires_advance, advance_pct)
                `)
                .order('created_at', { ascending: false });

            let result = await query(true);
            if (result.error && ["PGRST200", "PGRST201", "42501", "42P01", "42703"].includes(result.error.code)) {
                // Si la relación no está disponible, mostrar Ventas con CxC sin verificar.
                console.warn("No se pudo comprobar el envío a CxC:", result.error);
                result = await query(false);
            }
            const { data, error } = result;
            if (error) throw error;

            // Format data to match type
            const formattedData = (data as any[]).map(q => ({
                ...q,
                client: Array.isArray(q.client) ? q.client[0] : q.client
            }));

            setQuotations(formattedData || []);
        } catch (error: any) {
            console.error("Error fetching quotations:", error);
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        fetchQuotations();
        fetchPendingMatches();
        fetch('/api/me/permissions?module=sales').then(r => r.ok ? r.json() : null).then(j => setCanEdit(!!j?.permissions?.can_edit)).catch(() => setCanEdit(false));
        // Los avisos de notificaciones llegan con ?q=<folio>.
        const q = new URLSearchParams(window.location.search).get('q');
        if (q) setSearch(q);
    }, []);

    const filteredQuotations = quotations.filter(q => matchesSearch(search, q.title, q.quotation_number, q.client?.name, q.client?.business_name, q.client?.rfc, q.seller, q.items?.map(i => i.description)));

    const formatCurrency = (amount: number) => {
        return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount);
    };

    const getStatusStyle = (status: string) => {
        switch (status) {
            case 'Draft': return "bg-neutral-500/10 text-neutral-400 border-neutral-500/20";
            case 'Sent': return "bg-orange-500/10 text-orange-400 border-orange-500/20";
            case 'Approved': return "bg-emerald-500/10 text-emerald-400 border-emerald-500/20";
            case 'Rejected': return "bg-red-500/10 text-red-400 border-red-500/20";
            default: return "bg-neutral-500/10 text-neutral-400 border-neutral-500/20";
        }
    };

    const handleDownloadPDF = async (quote: Quotation) => {
        setIsLoading(true);
        try {
            // Fetch quotation items for this quote
            const { data: items, error } = await supabase
                .from('quotation_items')
                .select('*')
                .eq('quotation_id', quote.id)
                .order('position', { ascending: true, nullsFirst: false });

            if (error) throw error;

            if (!quote.client) {
                console.error("Client data missing for quotation PDF");
                return;
            }

            // Fetch company settings
            const { data: companySettings, error: companyError } = await supabase
                .from('company_settings')
                .select('*')
                .limit(1)
                .single();

            if (companyError && companyError.code !== 'PGRST116') {
                console.warn("Could not fetch company settings:", companyError);
            }

            // Construct the complete QuotationData
            const pdfData = {
                quotation_number: quote.quotation_number,
                created_at: quote.created_at,
                subtotal: quote.subtotal,
                vat_total: quote.vat_total,
                total: quote.total,
                seller: quote.seller || undefined,
                delivery_time: quote.delivery_time || undefined,
                delivery_date: quote.delivery_date || undefined,
                terms_conditions: quote.terms_conditions || undefined,
                company: companySettings ? {
                    company_name: companySettings.company_name,
                    email: companySettings.email,
                    phone: companySettings.phone,
                    address: companySettings.address,
                    logo_url: companySettings.logo_url
                } : undefined,
                client: {
                    business_name: quote.client.business_name,
                    rfc: quote.client.rfc,
                    email: quote.client.email,
                    address: quote.client.address,
                    payment_days: quote.client.payment_days,
                    requires_advance: quote.client.requires_advance,
                    advance_pct: quote.client.advance_pct
                },
                items: items || []
            };

            await generateQuotationPDF(pdfData);

        } catch (error: any) {
            console.error("Error generating PDF:", error);
        } finally {
            setIsLoading(false);
        }
    };

    const handleConfirmQuote = async (quote: Quotation) => {
        if (!confirm(`¿Estás seguro de que deseas aprobar la cotización ${quote.quotation_number}?`)) return;

        setIsLoading(true);
        try {
            await setQuotationStatusAction(quote.id, 'Approved');
            fetchQuotations();
        } catch (error: any) {
            console.error("Error approving quotation:", error);
            alert(error?.message || "Error al aprobar la cotización.");
        } finally {
            setIsLoading(false);
        }
    };

    const handleUploadClientPO = async (quoteId: string, file: File) => {
        try {
            const fileExt = file.name.split('.').pop();
            const fileName = `client_po_${quoteId}_${Date.now()}.${fileExt}`;
            const { error: uploadError } = await supabase.storage.from('purchase_files').upload(`client_pos/${fileName}`, file, { cacheControl: '3600', upsert: false, contentType: file.type });
            if (uploadError) throw uploadError;
            const { data: publicUrlData } = supabase.storage.from('purchase_files').getPublicUrl(`client_pos/${fileName}`);
            await setQuotationClientPoAction(quoteId, publicUrlData.publicUrl);
            fetchQuotations();
        } catch (error: any) {
            console.error("Error uploading client PO:", error);
            alert(error?.message || "Error al subir la OC del cliente.");
        }
    };

    return (
        <div className="min-h-screen bg-[#0a0a0a] text-neutral-200 p-3 sm:p-6 md:p-8 lg:p-10 font-[family-name:var(--font-sans)]">
            <div className="min-w-0 w-full space-y-8">
                {/* Header */}
                <header className="flex flex-col md:flex-row md:items-center justify-between gap-6 bg-neutral-800/40 p-6 rounded-3xl border border-neutral-700/50 backdrop-blur-sm">
                    <div className="flex items-center gap-4">
                        <Link href="/" className="p-3 bg-neutral-800 hover:bg-neutral-700 rounded-xl transition-colors text-neutral-400 hover:text-white border border-neutral-700">
                            <ArrowLeft className="w-5 h-5" />
                        </Link>
                        <div>
                            <h1 className="text-3xl font-bold text-white flex items-center gap-3">
                                <FileSpreadsheet className="w-8 h-8 text-emerald-400" />
                                Ventas (Cotizaciones)
                            </h1>
                            <p className="text-neutral-400 text-sm mt-1">Manage quotations and generate PDF proposals</p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                        <Link
                            href="/sales/billing-inbox"
                            className="relative flex items-center justify-center gap-2 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 px-4 py-2.5 sm:px-5 sm:py-3 rounded-xl text-sm sm:text-base font-medium transition-all border border-neutral-700 active:scale-95"
                        >
                            <Link2 className="w-5 h-5 text-orange-400" />
                            <span className="hidden sm:inline">Facturación IA</span>
                            <span className="sm:hidden">Fact. IA</span>
                            {pendingMatches > 0 && (
                                <span className="absolute -top-2 -right-2 bg-orange-500 text-white text-xs font-bold rounded-full min-w-[20px] h-5 px-1.5 flex items-center justify-center">
                                    {pendingMatches}
                                </span>
                            )}
                        </Link>
                        <Link
                            href="/sales/quick"
                            className="flex items-center justify-center gap-2 bg-amber-500 hover:bg-amber-600 text-white px-4 py-2.5 sm:px-6 sm:py-3 rounded-xl text-sm sm:text-base font-medium transition-all hover:shadow-[0_0_20px_rgba(245,158,11,0.4)] active:scale-95"
                        >
                            <Zap className="w-5 h-5" />
                            <span className="hidden sm:inline">Cotización Rápida</span>
                            <span className="sm:hidden">Rápida</span>
                        </Link>
                        <Link
                            href="/sales/new"
                            className="flex items-center justify-center gap-2 bg-emerald-500 hover:bg-emerald-600 text-white px-4 py-2.5 sm:px-6 sm:py-3 rounded-xl text-sm sm:text-base font-medium transition-all hover:shadow-[0_0_20px_rgba(16,185,129,0.4)] active:scale-95"
                        >
                            <Plus className="w-5 h-5" />
                            <span> Nueva Cotización </span>
                        </Link>
                    </div>
                </header>

                <input aria-label="Buscar cotizaciones" value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar nombre, descripción, cliente, alias, RFC, folio o vendedor…" className="w-full rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-3 text-white" />
                {/* Quotations Table */}
                <div className="bg-neutral-800/40 border border-neutral-700/50 rounded-3xl overflow-hidden backdrop-blur-sm">
                    <div className="p-6 border-b border-neutral-700/50 flex justify-between items-center bg-neutral-800/20">
                        <h2 className="text-xl font-semibold text-white">Recent Quotations</h2>
                        <button
                            onClick={fetchQuotations}
                            className="p-2 text-neutral-400 hover:text-white hover:bg-neutral-700 rounded-lg transition-colors flex items-center gap-2 text-sm font-medium"
                            disabled={isLoading}
                        >
                            <RefreshCw className={cn("w-4 h-4", isLoading && "animate-spin text-emerald-400")} />
                            Refresh
                        </button>
                    </div>

                    <HorizontalTableScroll label="Cotizaciones">
                        <table className="w-full text-left text-sm whitespace-nowrap">
                            <thead className="bg-neutral-900/50 text-neutral-400 uppercase text-xs font-semibold tracking-wider">
                                <tr>
                                    <th className="px-6 py-4 rounded-tl-xl">Folio</th>
                                    <th className="px-6 py-4">Cliente</th>
                                    <th className="px-6 py-4">Vendedor</th>
                                    <th className="px-6 py-4">Entrega</th>
                                    <th className="px-4 py-4" title="Cuentas por cobrar">CxC</th>
                                    <th className="px-6 py-4">Fecha</th>
                                    <th className="px-6 py-4 text-right">Total</th>
                                    <th className="px-6 py-4">Status</th>
                                    <th className="px-6 py-4">OC Cliente</th>
                                    <th className="px-6 py-4 rounded-tr-xl text-right">Acciones</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-neutral-700/50">
                                {isLoading ? (
                                    <tr>
                                        <td colSpan={10} className="px-6 py-12 text-center text-neutral-400">
                                            <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-3 text-emerald-500" />
                                            Cargando...
                                        </td>
                                    </tr>
                                ) : filteredQuotations.length === 0 ? (
                                    <tr>
                                        <td colSpan={10} className="px-6 py-12 text-center text-neutral-400">
                                            <div className="bg-neutral-800/50 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 border border-neutral-700">
                                                <FileText className="w-8 h-8 text-neutral-500" />
                                            </div>
                                            <p className="text-lg text-neutral-300 font-medium">No se encontraron cotizaciones</p>
                                            <p className="text-sm mt-1">Cambia la búsqueda o crea una cotización.</p>
                                        </td>
                                    </tr>
                                ) : (
                                    filteredQuotations.map((quote) => (
                                        <tr
                                            key={quote.id}
                                            className="hover:bg-neutral-800/80 transition-colors group cursor-pointer"
                                            onClick={() => setSelectedQuote(quote)}
                                        >
                                            <td className="px-6 py-4">
                                                <span className="font-mono font-medium text-emerald-300 bg-emerald-500/10 px-2.5 py-1 rounded-md border border-emerald-500/20">
                                                    {quote.quotation_number}
                                                </span>
                                                <p className="mt-2 min-w-[12rem] max-w-xs whitespace-normal line-clamp-2 text-neutral-300" title={quote.title || quote.items?.[0]?.description}>{quote.title || quote.items?.[0]?.description}</p>
                                            </td>
                                            <td className="px-6 py-4 font-medium text-neutral-200 whitespace-normal min-w-[12rem]">
                                                <div className="flex flex-col gap-1">
                                                    <span>{partyLabel(quote.client) || 'Desconocido'}</span>
                                                    {quote.commissioners && quote.commissioners.length > 0 && (
                                                        <span
                                                            className="inline-flex items-center gap-1 w-fit text-[11px] font-medium text-purple-300 bg-purple-500/10 border border-purple-500/20 px-2 py-0.5 rounded-md"
                                                            title={`Comisionada · ${formatCurrency(commissionersTotal(quote.commissioners))}`}
                                                        >
                                                            <Users className="w-3 h-3" />
                                                            {quote.commissioners.length} comisionado{quote.commissioners.length > 1 ? 's' : ''}
                                                        </span>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="px-6 py-4 text-neutral-400 whitespace-normal min-w-[8rem]">{quote.seller || '—'}</td>
                                            <td className="px-6 py-4 text-neutral-400 text-xs whitespace-normal min-w-[8rem]">
                                                {quote.delivery_date && <span className="block text-neutral-200 font-medium">{new Date(`${quote.delivery_date}T12:00:00`).toLocaleDateString()}</span>}
                                                <span>{quote.delivery_time || (quote.delivery_date ? '' : '—')}</span>
                                            </td>
                                            <td className="px-4 py-4">
                                                <ReceivableBadge receivable={quote.receivable} />
                                            </td>
                                            <td className="px-6 py-4 text-neutral-400">
                                                {new Date(quote.created_at).toLocaleDateString()}
                                            </td>
                                            <td className="px-6 py-4 text-right font-semibold text-neutral-200">
                                                {formatCurrency(quote.total)}
                                            </td>
                                            <td className="px-6 py-4">
                                                <span className={cn("px-2.5 py-1 rounded-full text-xs font-semibold border", getStatusStyle(quote.status))}>
                                                    {quote.status}
                                                </span>
                                            </td>
                                            <td className="px-6 py-4">
                                                {quote.status === 'Approved' ? (
                                                    quote.client_po_url ? (
                                                        <a href={quote.client_po_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400 hover:text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20 px-2.5 py-1.5 rounded-lg border border-emerald-500/20">
                                                            <Eye className="w-3.5 h-3.5" /> Ver OC
                                                        </a>
                                                    ) : (
                                                        <label
                                                            className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-400 hover:text-amber-300 bg-amber-500/10 hover:bg-amber-500/20 px-2.5 py-1.5 rounded-lg border border-amber-500/20 cursor-pointer transition-colors"
                                                            onClick={(e) => e.stopPropagation()}
                                                        >
                                                            <Upload className="w-3.5 h-3.5" /> Subir OC
                                                            <input type="file" accept=".pdf,image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) handleUploadClientPO(quote.id, f); e.target.value = ''; }} />
                                                        </label>
                                                    )
                                                ) : <span className="text-neutral-600 text-xs">—</span>}
                                            </td>
                                            <td className="px-6 py-4 text-right">
                                                <div className="flex items-center justify-end gap-2">
                                                    {quote.status === 'Draft' && canEdit && (
                                                        <button
                                                            onClick={(e) => { e.stopPropagation(); handleConfirmQuote(quote); }}
                                                            className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400 hover:text-emerald-300 transition-colors bg-emerald-500/10 hover:bg-emerald-500/20 px-3 py-1.5 rounded-lg border border-emerald-500/20"
                                                            title="Aprobar cotización"
                                                        >
                                                            <CheckCircle className="w-3.5 h-3.5" /> Confirmar
                                                        </button>
                                                    )}
                                                    {canEdit && (
                                                        <Link
                                                            href={`/sales/new?id=${quote.id}`}
                                                            className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-400 hover:text-amber-300 transition-colors bg-amber-500/10 hover:bg-amber-500/20 px-3 py-1.5 rounded-lg border border-amber-500/20"
                                                            title={quote.status === 'Draft' ? 'Editar cotización' : 'Editar cotización (queda en el historial)'}
                                                            onClick={(e) => e.stopPropagation()}
                                                        >
                                                            <Edit3 className="w-3.5 h-3.5" /> Editar
                                                        </Link>
                                                    )}
                                                    <button
                                                        onClick={(e) => { e.stopPropagation(); handleDownloadPDF(quote); }}
                                                        className="inline-flex items-center gap-1.5 text-xs font-medium text-orange-400 hover:text-orange-300 transition-colors bg-orange-500/10 hover:bg-orange-500/20 px-3 py-1.5 rounded-lg border border-orange-500/20"
                                                        title="Download PDF"
                                                    >
                                                        <Download className="w-3.5 h-3.5" /> PDF
                                                    </button>
                                                    <IsicsaDownloadButton id={quote.id} compact />
                                                </div>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </HorizontalTableScroll>
                </div>
            </div>

            {/* Modal de Detalle */}
            {selectedQuote && (
                <QuotationDetailsModal
                    quote={selectedQuote}
                    onClose={() => { setSelectedQuote(null); fetchQuotations(); }}
                />
            )}
        </div>
    );
}
