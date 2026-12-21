"use client";

import { useEffect, useState } from "react";
import QuotationWorkflowPanel from "@/components/QuotationWorkflowPanel";
import EditHistory from "@/components/EditHistory";
import IsicsaDownloadButton from "./IsicsaDownloadButton";
import { supabase } from "@/lib/supabase";
import { X, RefreshCw, Box, Users } from "lucide-react";
import { commissionersTotal, type Commissioner } from "@/lib/commissioners";

type Item = {
    id: string;
    description: string;
    quantity: number;
    unit_price: number;
    line_total: number;
    extra_note?: string | null;
};

type QuotationDetailsModalProps = {
    quote: {
        id: string;
        quotation_number: string;
        title?: string | null;
        client?: {
            business_name: string;
        };
        created_at: string;
        delivery_date?: string | null;
        delivery_time?: string | null;
        status: string;
        subtotal: number;
        vat_total: number;
        total: number;
        commissioners?: Commissioner[] | null;
    };
    onClose: () => void;
};

export default function QuotationDetailsModal({ quote, onClose }: QuotationDetailsModalProps) {
    const [totals, setTotals] = useState(quote);
    const [items, setItems] = useState<Item[]>([]);
    const [isLoading, setIsLoading] = useState(true);

    const fetchItems = async () => {
        setIsLoading(true);
        try {
            const { data, error } = await supabase
                .from('quotation_items')
                .select('*')
                .eq('quotation_id', quote.id)
                .order('position', { ascending: true, nullsFirst: false });

            if (error) throw error;
            setItems(data || []);
            const { data: fresh } = await supabase.from("quotations").select("subtotal,vat_total,total").eq("id", quote.id).single();
            if (fresh) setTotals(prev => ({ ...prev, ...fresh }));
        } catch (error) {
            console.error("Error fetching items:", error);
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        if (quote.id) {
            fetchItems();
        }
    }, [quote.id]);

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

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            {/* Backdrop */}
            <div 
                className="absolute inset-0 bg-neutral-900/80 backdrop-blur-sm transition-opacity"
                onClick={onClose}
            ></div>
            
            {/* Modal */}
            <div className="relative bg-[#0F172A] w-full max-w-4xl max-h-[90vh] rounded-2xl shadow-2xl border border-neutral-700/50 flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                
                {/* Header */}
                <div className="flex items-center justify-between p-6 border-b border-neutral-800 bg-neutral-800/20">
                    <div>
                        <div className="flex items-center gap-3">
                            <h2 className="text-2xl font-bold text-white flex items-center gap-2">
                                <Box className="w-6 h-6 text-emerald-400" />
                                Detalle de Cotización
                            </h2>
                            <span className="font-mono font-medium text-emerald-300 bg-emerald-500/10 px-2.5 py-1 rounded-md border border-emerald-500/20">
                                {quote.quotation_number}
                            </span>
                            <span className={`px-2.5 py-1 rounded-full text-xs font-semibold border ${getStatusStyle(quote.status)}`}>
                                {quote.status}
                            </span>
                        </div>
                        {quote.title && <p className="mt-2 text-white">{quote.title}</p>}
                        <p className="text-neutral-400 mt-1">
                            Cliente: <span className="text-neutral-200 font-medium">{quote.client?.business_name || 'Desconocido'}</span>  |  Fecha: <span className="text-neutral-200">{new Date(quote.created_at).toLocaleDateString()}</span>
                            {quote.delivery_date && <> | Entrega: <span className="text-neutral-200">{new Date(`${quote.delivery_date}T12:00:00`).toLocaleDateString()}</span></>}
                        </p>
                    </div>
                    
                    <button 
                        onClick={onClose}
                        className="p-2 bg-neutral-800 hover:bg-neutral-700 text-neutral-400 hover:text-white rounded-lg transition-colors border border-neutral-700"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Body (Items Table) */}
                <div className="flex-1 overflow-y-auto p-6 bg-neutral-900/50">
                    <QuotationWorkflowPanel quotationId={quote.id} onChanged={fetchItems} />
                    {isLoading ? (
                        <div className="flex flex-col items-center justify-center py-12 text-neutral-400">
                            <RefreshCw className="w-8 h-8 animate-spin mb-4 text-emerald-400" />
                            <p>Cargando partidas...</p>
                        </div>
                    ) : items.length === 0 ? (
                        <div className="text-center py-12 text-neutral-400">
                            <p>No se encontraron partidas en esta cotización.</p>
                        </div>
                    ) : (
                        <div className="border border-neutral-700/50 rounded-xl overflow-hidden">
                            <table className="w-full text-left text-sm whitespace-nowrap">
                                <thead className="bg-neutral-800 text-neutral-300 uppercase text-xs font-semibold">
                                    <tr>
                                        <th className="px-6 py-4">Descripción</th>
                                        <th className="px-6 py-4 text-center">Cant.</th>
                                        <th className="px-6 py-4 text-right">Precio Unit.</th>
                                        <th className="px-6 py-4 text-right">Total</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-neutral-700/50 bg-neutral-800/20">
                                    {items.map((item) => (
                                        <tr key={item.id} className="hover:bg-neutral-800/40 transition-colors">
                                            <td className="px-6 py-4 whitespace-normal min-w-[300px] text-neutral-200">
                                                {item.description}
                                                {item.extra_note && <p className="text-xs text-amber-300">{item.extra_note}</p>}
                                            </td>
                                            <td className="px-6 py-4 text-center text-neutral-300">
                                                {item.quantity}
                                            </td>
                                            <td className="px-6 py-4 text-right text-neutral-300">
                                                {formatCurrency(item.unit_price)}
                                            </td>
                                            <td className="px-6 py-4 text-right font-medium text-emerald-400">
                                                {formatCurrency(item.line_total)}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}

                    {quote.commissioners && quote.commissioners.length > 0 && (
                        <div className="mt-6 border border-purple-500/20 rounded-xl overflow-hidden">
                            <div className="flex items-center justify-between px-6 py-3 bg-purple-500/10 border-b border-purple-500/20">
                                <h3 className="text-sm font-semibold text-purple-200 flex items-center gap-2">
                                    <Users className="w-4 h-4" /> Comisionados
                                </h3>
                                <span className="text-xs text-neutral-400">Uso interno — no aparece en el PDF</span>
                            </div>
                            <table className="w-full text-left text-sm">
                                <tbody className="divide-y divide-neutral-700/50 bg-neutral-800/20">
                                    {quote.commissioners.map((c, i) => (
                                        <tr key={i}>
                                            <td className="px-6 py-3 text-neutral-200">{c.name || '—'}</td>
                                            <td className="px-6 py-3 text-right font-medium text-purple-300">{formatCurrency(c.amount)}</td>
                                        </tr>
                                    ))}
                                    <tr className="bg-purple-500/5">
                                        <td className="px-6 py-3 font-semibold text-neutral-300">Total comisiones</td>
                                        <td className="px-6 py-3 text-right font-bold text-purple-300">{formatCurrency(commissionersTotal(quote.commissioners))}</td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>
                    )}

                    <div className="mt-6">
                        <EditHistory rootTable="quotations" rootId={quote.id} title="Historial de cambios de la cotización" />
                    </div>
                </div>

                {/* Footer (Totals) */}
                <div className="p-6 border-t border-neutral-800 bg-neutral-800/40 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <IsicsaDownloadButton id={quote.id} />
                    <div className="w-full max-w-sm space-y-3">
                        <div className="flex justify-between text-neutral-400">
                            <span>Subtotal</span>
                            <span className="text-neutral-200">{formatCurrency(totals.subtotal)}</span>
                        </div>
                        <div className="flex justify-between text-neutral-400">
                            <span>IVA (16%)</span>
                            <span className="text-neutral-200">{formatCurrency(totals.vat_total)}</span>
                        </div>
                        <div className="flex justify-between items-center text-lg font-bold border-t border-neutral-700/50 pt-3">
                            <span className="text-neutral-300">Total</span>
                            <span className="text-emerald-400">{formatCurrency(totals.total)}</span>
                        </div>
                    </div>
                </div>

            </div>
        </div>
    );
}
