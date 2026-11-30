"use client";

import { useEffect, useState, Suspense, useRef } from "react";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { matchesSearch } from "@/lib/search";
import { supabase } from "@/lib/supabase";
import PriceTaxToggle from "@/components/PriceTaxToggle";
import { calculatePriceTotals, priceLine, priceWithoutVat, roundMoney } from "@/lib/pricing";
import { createMultiPurchaseOrderAction, createPurchaseOrderAction, type MultiPurchaseGroupInput } from "@/app/actions/purchases";
import { fileExtension } from "@/lib/storageNames";
import { storageErrorMessage } from "@/lib/storageErrors";
import { matchInvoiceLines, normalizeRfc, readPurchaseInvoice, type PurchaseInvoice } from "@/lib/purchaseInvoice";
import { uploadPurchaseInvoiceForNewOrder } from "@/lib/purchaseUploads";
import {
    ArrowLeft, Plus, Trash2, ShoppingCart, Save, AlertCircle, RefreshCw,
    Upload, Layers, FileText, ChevronDown, ChevronUp, Search, X, Receipt, FileCheck
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { twMerge } from "tailwind-merge";

function cn(...inputs: (string | undefined | null | false)[]) {
    return twMerge(clsx(inputs));
}

// Un <input type="file" {...register(...)}> mete un FileList en el form state,
// no un array ni un File suelto. Este helper normaliza los 3 casos.
function getFirstFile(x: any): File | undefined {
    if (!x) return undefined;
    if (x instanceof File) return x;
    if (typeof FileList !== 'undefined' && x instanceof FileList) return x[0] || undefined;
    if (Array.isArray(x)) return x[0] instanceof File ? x[0] : undefined;
    // duck-typing para FileList en SSR/edge donde la clase no existe
    if (typeof x === 'object' && 'length' in x && typeof x[0] !== 'undefined') {
        return x[0] instanceof File ? x[0] : undefined;
    }
    return undefined;
}

// =============================================================================
// Schemas
// =============================================================================
const itemSchema = z.object({
    description: z.string().min(1, "Escribe la descripción"),
    quantity: z.coerce.number().min(0.01, "La cantidad debe ser mayor a 0"),
    unit_price: z.coerce.number().min(0, "El precio no puede ser negativo"),
    price_includes_vat: z.boolean().optional(),
    notes: z.string().optional(),
});

const groupSchema = z.object({
    supplier_id: z.string().min(1, "Selecciona un proveedor"),
    supplier_quote_file: z.any().optional(),
    items: z.array(itemSchema).min(1, "Agrega al menos un artículo"),
});

const poSchema = z.object({
    notes: z.string().optional().nullable(),
    groups: z.array(groupSchema).min(1, "Agrega al menos un proveedor"),
});

type POFormValues = z.infer<typeof poSchema>;

// Proveedor de la factura que todavía no existe: se da de alta al guardar.
const INVOICE_SUPPLIER = "__factura__";

type GroupInvoice = { xml: File; pdf: File | null; data: PurchaseInvoice };

const money = (amount: number) => (amount || 0).toLocaleString("es-MX", { style: "currency", currency: "MXN" });

type Supplier = {
    id: string;
    name: string | null;
    business_name: string;
    rfc: string;
    is_active?: boolean;
};

// =============================================================================
// Component
// =============================================================================
function NewPOForm() {
    const router = useRouter();
    const [suppliers, setSuppliers] = useState<Supplier[]>([]);
    const [isLoadingSuppliers, setIsLoadingSuppliers] = useState(true);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [collapsedGroups, setCollapsedGroups] = useState<Record<number, boolean>>({});
    const [createdGroup, setCreatedGroup] = useState<{ group_id: string; pos: { id: string; po_number: string }[] } | null>(null);
    // Factura cargada por proveedor (clave: id del grupo en el form).
    const [invoices, setInvoices] = useState<Record<string, GroupInvoice>>({});

    const { register, control, handleSubmit, watch, setValue, formState: { errors } } = useForm<POFormValues>({
        resolver: zodResolver(poSchema) as any,
        // Abre en compra única; la multicompra se activa con su botón.
        defaultValues: {
            notes: "",
            groups: [
                { supplier_id: "", items: [{ description: "", quantity: 1, unit_price: 0 }] },
            ],
        }
    });

    const { fields: groupFields, append: appendGroup, remove: removeGroup } = useFieldArray({ control, name: "groups" });
    const watchedGroups = watch("groups");
    const isMulti = groupFields.length >= 2;

    useEffect(() => {
        async function fetch() {
            try {
                const { data, error } = await supabase
                    .from('suppliers')
                    .select('id, name, business_name, rfc, is_active')
                    .order('is_active', { ascending: false })
                    .order('business_name', { ascending: true });
                if (error) throw error;
                setSuppliers(data || []);
            } catch (err) {
                console.error("Failed to load suppliers", err);
            } finally {
                setIsLoadingSuppliers(false);
            }
        }
        fetch();
    }, []);

    const calculateLineTotal = (qty: number, price: number, includesVat = false) => priceLine({ quantity: qty, unit_price: price, price_includes_vat: includesVat }).subtotal;
    const groupSubtotal = (items: any[]) => calculatePriceTotals(items || []).subtotal;
    const formatCurrency = (amt: number) => `$${(amt || 0).toFixed(2)}`;

    // Totales: con factura son los de la factura (su IVA puede no ser 16 % y el total descuenta retenciones).
    const groupTotals = (g: POFormValues["groups"][number] | undefined, idx: number) => {
        const inv = invoices[groupFields[idx]?.id];
        if (inv) return { subtotal: inv.data.subtotal, vat: inv.data.vat, total: inv.data.total };
        return calculatePriceTotals(g?.items || []);
    };
    const totalGlobal = roundMoney(watchedGroups?.reduce((s, g, i) => s + groupTotals(g, i).subtotal, 0) || 0);
    const totalVat = roundMoney(watchedGroups?.reduce((s, g, i) => s + groupTotals(g, i).vat, 0) || 0);
    const totalGrand = roundMoney(watchedGroups?.reduce((s, g, i) => s + groupTotals(g, i).total, 0) || 0);

    const invoiceFilesOf = (inv: GroupInvoice) => [inv.xml, ...(inv.pdf ? [inv.pdf] : [])];

    const onSubmit = async (data: POFormValues) => {
        setIsSubmitting(true);
        setErrorMsg(null);
        try {
            // Si solo hay un grupo Y el usuario no pidió multicompra,
            // creamos una sola PO (camino legacy).
            if (data.groups.length === 1) {
                const g = data.groups[0];
                const { subtotal, vat: vatTotal, total } = calculatePriceTotals(g.items);

                // Subir cotización del proveedor si hay
                let supplierQuoteUrl: string | null = null;
                const f = getFirstFile((g as any).supplier_quote_file);
                if (f) {
                    const fileExt = fileExtension(f.name) || 'pdf';
                    const fileName = `quote_${Date.now()}.${fileExt}`;
                    const filePath = `supplier_quotes/${fileName}`;
                    const { error: uploadError } = await supabase.storage
                        .from('purchase_files')
                        .upload(filePath, f, {
                            cacheControl: '3600',
                            upsert: false,
                            contentType: f.type,
                        });
                    if (uploadError) throw new Error(`No se pudo subir la cotización "${f.name}": ${storageErrorMessage(uploadError.message)}`);
                    const { data: publicUrlData } = supabase.storage.from('purchase_files').getPublicUrl(filePath);
                    supplierQuoteUrl = publicUrlData.publicUrl;
                }

                // Con factura: el servidor lee el XML y de ahí salen proveedor, artículos y totales.
                const inv = invoices[groupFields[0].id];
                if (inv) {
                    const [xml, pdf] = await uploadPurchaseInvoiceForNewOrder(invoiceFilesOf(inv));
                    const created = await createPurchaseOrderAction({
                        supplier_id: null,
                        subtotal: inv.data.subtotal,
                        vat_total: inv.data.vat,
                        total: inv.data.total,
                        supplier_quote_url: supplierQuoteUrl,
                        notes: data.notes?.trim() || null,
                        items: [],
                        invoice: { xml, pdf: pdf || null, lineNotes: g.items.map((item) => item.notes?.trim() || null) },
                    });
                    if ('error' in created) throw new Error(created.error);
                    router.push('/purchases');
                    return;
                }

                // Alta por el servidor: queda en el historial a nombre de quien la captura.
                const created = await createPurchaseOrderAction({
                    supplier_id: g.supplier_id,
                    subtotal,
                    vat_total: vatTotal,
                    total,
                    supplier_quote_url: supplierQuoteUrl,
                    notes: data.notes?.trim() || null,
                    items: g.items.map(item => ({
                        description: item.description,
                        quantity: Number(item.quantity),
                        unit_price: priceWithoutVat(item.unit_price, item.price_includes_vat),
                        line_total: calculateLineTotal(item.quantity, item.unit_price, item.price_includes_vat),
                        notes: item.notes?.trim() || null,
                    })),
                });
                if ('error' in created) throw new Error(created.error);

                router.push('/purchases');
                return;
            }

            // Modo multicompra: subir cotizaciones por grupo, luego crear N POs en el servidor.
            const groups: MultiPurchaseGroupInput[] = [];
            for (let i = 0; i < data.groups.length; i++) {
                const g = data.groups[i];
                let supplierQuoteUrl: string | null = null;
                const f = getFirstFile((g as any).supplier_quote_file);
                if (f) {
                    const fileExt = fileExtension(f.name) || 'pdf';
                    const fileName = `quote_g${i}_${Date.now()}.${fileExt}`;
                    const filePath = `supplier_quotes/${fileName}`;
                    const { error: uploadError } = await supabase.storage
                        .from('purchase_files')
                        .upload(filePath, f, {
                            cacheControl: '3600',
                            upsert: false,
                            contentType: f.type,
                        });
                    if (uploadError) throw new Error(`No se pudo subir la cotización "${f.name}": ${storageErrorMessage(uploadError.message)}`);
                    const { data: publicUrlData } = supabase.storage.from('purchase_files').getPublicUrl(filePath);
                    supplierQuoteUrl = publicUrlData.publicUrl;
                }
                const inv = invoices[groupFields[i].id];
                let invoice: MultiPurchaseGroupInput["invoice"] = null;
                if (inv) {
                    const [xml, pdf] = await uploadPurchaseInvoiceForNewOrder(invoiceFilesOf(inv));
                    invoice = { xml, pdf: pdf || null, lineNotes: g.items.map((item) => item.notes?.trim() || null) };
                }
                groups.push({
                    supplier_id: inv ? null : g.supplier_id,
                    invoice,
                    supplier_quote_url: supplierQuoteUrl,
                    items: g.items.map(item => ({
                        description: item.description,
                        quantity: Number(item.quantity),
                        unit_price: priceWithoutVat(item.unit_price, item.price_includes_vat),
                        line_total: calculateLineTotal(item.quantity, item.unit_price, item.price_includes_vat),
                        notes: item.notes?.trim() || null,
                    })),
                });
            }
            const created = await createMultiPurchaseOrderAction({ notes: data.notes?.trim() || null, groups });
            if ('error' in created) throw new Error(created.error);
            const groupId = created.purchase_group_id;
            const createdPOs = created.pos.map((p: { id: string; po_number: string }) => ({ id: p.id, po_number: p.po_number }));

            setCreatedGroup({ group_id: groupId, pos: createdPOs });
        } catch (error: any) {
            console.error("Error creating PO:", error);
            setErrorMsg(error.message || "Failed to create purchase order.");
        } finally {
            setIsSubmitting(false);
        }
    };

    // =============================================================================
    // Success view (multicompra)
    // =============================================================================
    if (createdGroup) {
        return (
            <div className="min-h-screen bg-[#0a0a0a] text-neutral-200 p-3 sm:p-6 md:p-8 lg:p-10 font-[family-name:var(--font-sans)]">
                <div className="max-w-3xl mx-auto space-y-6">
                    <header className="flex items-center gap-4 bg-neutral-800/40 p-6 rounded-3xl border border-emerald-500/40">
                        <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center">
                            <Layers className="w-6 h-6 text-emerald-300" />
                        </div>
                        <div>
                            <h1 className="text-2xl font-bold text-white">Multicompra creada</h1>
                            <p className="text-sm text-neutral-400 mt-0.5">
                                Se generaron {createdGroup.pos.length} órdenes de compra, una por proveedor.
                            </p>
                        </div>
                    </header>
                    <div className="bg-neutral-800/40 border border-neutral-700/50 rounded-2xl divide-y divide-neutral-700/40">
                        {createdGroup.pos.map((p, idx) => (
                            <div key={p.id} className="p-4 flex items-center justify-between">
                                <div className="flex items-center gap-3">
                                    <span className="text-[10px] font-bold text-neutral-500">PO #{idx + 1}</span>
                                    <span className="font-mono font-medium text-orange-300 bg-orange-500/10 border border-orange-500/20 px-2.5 py-1 rounded-md">
                                        {p.po_number}
                                    </span>
                                </div>
                                <Link
                                    href={`/purchases/${p.id}`}
                                    className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-400 hover:text-cyan-300 bg-cyan-500/10 hover:bg-cyan-500/20 px-3 py-1.5 rounded-lg border border-cyan-500/20"
                                >
                                    Abrir PO
                                </Link>
                            </div>
                        ))}
                    </div>
                    <div className="flex items-center justify-between">
                        <p className="text-xs text-neutral-500">
                            ID de grupo: <code className="font-mono text-neutral-300">{createdGroup.group_id.slice(0, 8)}…</code>
                        </p>
                        <Link
                            href="/purchases"
                            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white text-sm font-semibold"
                        >
                            Ir a Compras
                        </Link>
                    </div>
                </div>
            </div>
        );
    }

    // =============================================================================
    // Form view
    // =============================================================================
    return (
        <div className="min-h-screen bg-[#0a0a0a] text-neutral-200 p-3 sm:p-6 md:p-8 lg:p-10 font-[family-name:var(--font-sans)]">
            <div className="max-w-5xl mx-auto space-y-8">
                <header className="flex items-center gap-4 bg-neutral-800/40 p-6 rounded-3xl border border-neutral-700/50 backdrop-blur-sm">
                    <Link href="/purchases" className="p-3 bg-neutral-800 hover:bg-neutral-700 rounded-xl transition-colors text-neutral-400 hover:text-white border border-neutral-700"><ArrowLeft className="w-5 h-5" /></Link>
                    <div>
                        <h1 className="text-3xl font-bold text-white flex items-center gap-3">
                            <ShoppingCart className="w-8 h-8 text-orange-400" />
                            {isMulti ? "Multicompra" : "Nueva Orden de Compra"}
                        </h1>
                        <p className="text-neutral-400 text-sm mt-1">
                            {isMulti
                                ? "Una PO por proveedor — todas agrupadas en una sola compra."
                                : "Selecciona un proveedor y agrega los artículos."}
                        </p>
                    </div>
                </header>

                {errorMsg && (
                    <div className="p-4 rounded-xl border bg-red-500/10 border-red-500/30 text-red-400 flex items-center gap-3">
                        <AlertCircle className="w-5 h-5 flex-shrink-0" />
                        <span>{errorMsg}</span>
                    </div>
                )}

                <form onSubmit={handleSubmit(onSubmit as any)} className="space-y-6">
                    {/* Toggle / acciones globales */}
                    <div className="bg-neutral-800/40 border border-neutral-700/50 rounded-2xl p-4 flex items-center justify-between flex-wrap gap-3">
                        <div className="flex items-center gap-2 text-sm text-neutral-300">
                            <Layers className="w-4 h-4 text-orange-400" />
                            <span>
                                Modo: <strong className="text-white">{isMulti ? "Multicompra" : "Compra única"}</strong>
                                {isMulti && <span className="ml-2 text-xs text-neutral-500">({groupFields.length} proveedores)</span>}
                            </span>
                        </div>
                        <div className="flex items-center gap-2">
                            {isMulti ? (
                                <button
                                    type="button"
                                    onClick={() => {
                                        // Quitar todos los grupos extra; dejar 1
                                        for (let i = groupFields.length - 1; i >= 1; i--) {
                                            removeGroup(i);
                                        }
                                        setCollapsedGroups({});
                                    }}
                                    className="inline-flex items-center gap-1.5 text-xs text-neutral-300 hover:text-white bg-neutral-800 hover:bg-neutral-700 px-3 py-1.5 rounded-lg border border-neutral-700"
                                >
                                    Cambiar a compra única
                                </button>
                            ) : (
                                <button
                                    type="button"
                                    onClick={() => appendGroup({ supplier_id: "", items: [{ description: "", quantity: 1, unit_price: 0 }] } as any)}
                                    className="inline-flex items-center gap-1.5 text-xs text-orange-300 hover:text-orange-200 bg-orange-500/10 hover:bg-orange-500/20 px-3 py-1.5 rounded-lg border border-orange-500/30"
                                >
                                    <Layers className="w-3.5 h-3.5" /> Activar multicompra
                                </button>
                            )}
                        </div>
                    </div>

                    {/* GRUPOS (proveedor + sus items) */}
                    {groupFields.map((groupField, gIdx) => (
                        <GroupCard
                            key={groupField.id}
                            gIdx={gIdx}
                            register={register}
                            control={control}
                            setValue={setValue}
                            errors={errors}
                            suppliers={suppliers}
                            isLoadingSuppliers={isLoadingSuppliers}
                            canRemove={groupFields.length > 1}
                            onRemove={() => {
                                if (groupFields.length > 1) removeGroup(gIdx);
                            }}
                            isCollapsed={!!collapsedGroups[gIdx]}
                            onToggleCollapse={() => setCollapsedGroups((p) => ({ ...p, [gIdx]: !p[gIdx] }))}
                            watchedGroup={watchedGroups?.[gIdx]}
                            groupSubtotal={groupSubtotal}
                            formatCurrency={formatCurrency}
                            calculateLineTotal={calculateLineTotal}
                            invoice={invoices[groupField.id]}
                            onInvoiceChange={(inv) => setInvoices((prev) => {
                                const next = { ...prev };
                                if (inv) next[groupField.id] = inv;
                                else delete next[groupField.id];
                                return next;
                            })}
                        />
                    ))}

                    {/* Botón agregar proveedor (solo multicompra) */}
                    {isMulti && (
                        <button
                            type="button"
                            onClick={() => appendGroup({ supplier_id: "", items: [{ description: "", quantity: 1, unit_price: 0 }] } as any)}
                            className="w-full flex items-center justify-center gap-2 py-3 rounded-2xl border-2 border-dashed border-orange-500/30 hover:border-orange-500/50 bg-orange-500/5 hover:bg-orange-500/10 text-orange-200 text-sm font-medium transition-colors"
                        >
                            <Plus className="w-4 h-4" /> Agregar otro proveedor
                        </button>
                    )}

                    {/* Notas globales */}
                    <div className="bg-neutral-800/40 border border-neutral-700/50 rounded-2xl p-4">
                        <label className="block text-[11px] font-semibold text-neutral-400 uppercase tracking-wider mb-1.5">
                            Notas {isMulti ? "(se aplican a todas las POs del grupo)" : "(opcional)"}
                        </label>
                        <textarea
                            {...register("notes")}
                            rows={3}
                            className="w-full bg-neutral-900/50 border border-neutral-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-orange-500"
                            placeholder="Condiciones de pago, observaciones, referencia…"
                        />
                    </div>

                    {/* Totales globales */}
                    <div className="bg-neutral-800/40 p-6 rounded-3xl border border-neutral-700/50 backdrop-blur-sm">
                        <div className="max-w-xs ml-auto space-y-3">
                            {isMulti && watchedGroups?.length > 1 && (
                                <div className="text-[11px] text-neutral-400 space-y-0.5">
                                    {watchedGroups.map((g, idx) => (
                                        <div key={idx} className="flex justify-between">
                                            <span className="truncate">Grupo {idx + 1}:</span>
                                            <span className="font-mono">{formatCurrency(groupTotals(g, idx).subtotal)}</span>
                                        </div>
                                    ))}
                                    <div className="border-t border-neutral-700/40 pt-1" />
                                </div>
                            )}
                            <div className="flex justify-between text-sm">
                                <span className="text-neutral-400">Subtotal {isMulti && "total"}</span>
                                <span className="text-white font-medium">{formatCurrency(totalGlobal)}</span>
                            </div>
                            <div className="flex justify-between text-sm">
                                <span className="text-neutral-400">IVA{Object.keys(invoices).length === 0 ? " (16%)" : ""}</span>
                                <span className="text-white font-medium">{formatCurrency(totalVat)}</span>
                            </div>
                            <div className="border-t border-neutral-700 pt-3 flex justify-between">
                                <span className="text-lg font-bold text-white">Total {isMulti && "global"}</span>
                                <span className="text-lg font-bold text-emerald-400">{formatCurrency(totalGrand)}</span>
                            </div>
                        </div>
                    </div>

                    <div className="flex justify-end">
                        <button type="submit" disabled={isSubmitting}
                            className="w-full md:w-auto bg-orange-500 hover:bg-orange-600 disabled:bg-orange-500/50 text-white px-10 py-4 rounded-xl font-bold transition-all shadow-[0_0_15px_rgba(249,115,22,0.2)] hover:shadow-[0_0_20px_rgba(249,115,22,0.4)] flex items-center justify-center gap-2 text-lg">
                            {isSubmitting
                                ? <><RefreshCw className="w-5 h-5 animate-spin" /> Creando…</>
                                : <><Save className="w-5 h-5" /> {isMulti ? `Crear ${groupFields.length} POs` : "Crear Orden de Compra"}</>}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

// =============================================================================
// GroupCard (un proveedor + sus items). Usado tanto en single como en multi.
// =============================================================================
type GroupCardProps = {
    gIdx: number;
    register: any;
    control: any;
    setValue: any;
    errors: any;
    suppliers: Supplier[];
    isLoadingSuppliers: boolean;
    canRemove: boolean;
    onRemove: () => void;
    isCollapsed: boolean;
    onToggleCollapse: () => void;
    watchedGroup: any;
    groupSubtotal: (items: any[]) => number;
    formatCurrency: (n: number) => string;
    calculateLineTotal: (qty: number, price: number, includesVat?: boolean) => number;
    invoice?: GroupInvoice;
    onInvoiceChange: (invoice: GroupInvoice | null) => void;
};

function GroupCard({
    gIdx, register, control, setValue, errors, suppliers, isLoadingSuppliers,
    canRemove, onRemove, isCollapsed, onToggleCollapse,
    watchedGroup, groupSubtotal, formatCurrency, calculateLineTotal,
    invoice, onInvoiceChange,
}: GroupCardProps) {
    const { fields, append, remove, replace } = useFieldArray({ control, name: `groups.${gIdx}.items` as const });
    const watchedItems = watchedGroup?.items || [];
    // Header summary cuando está colapsado
    const total = invoice ? invoice.data.total : calculatePriceTotals(watchedItems).total;
    const selectedSupplier = suppliers.find((s) => s.id === watchedGroup?.supplier_id);
    const [invoiceError, setInvoiceError] = useState<string | null>(null);
    const locked = !!invoice;

    // XML (y PDF opcional): proveedor por RFC, artículos y totales de la factura.
    // Lo que ya se haya escrito en «para qué se requiere» pasa a la línea que corresponde.
    const handleInvoiceFiles = async (list: FileList | null) => {
        setInvoiceError(null);
        const files = Array.from(list || []);
        const xml = files.find((f) => /\.xml$/i.test(f.name));
        const pdf = files.find((f) => /\.pdf$/i.test(f.name)) || null;
        if (!xml) {
            if (pdf && invoice) { onInvoiceChange({ ...invoice, pdf }); return; }
            setInvoiceError("Falta el XML: de ahí salen los datos. Puedes elegir el XML y el PDF juntos.");
            return;
        }
        try {
            const data = readPurchaseInvoice(await xml.text());
            const current = watchedItems.map((it: any, i: number) => ({
                id: String(i), description: it?.description || "", quantity: Number(it?.quantity) || 0, notes: it?.notes || null,
            }));
            const matches = matchInvoiceLines(current, data.lines);
            const sameRfc = suppliers.filter((s) => normalizeRfc(s.rfc) === data.supplierRfc);
            const supplier = sameRfc.find((s) => s.is_active !== false) || sameRfc[0];
            setValue(`groups.${gIdx}.supplier_id`, supplier ? supplier.id : INVOICE_SUPPLIER, { shouldDirty: true, shouldValidate: true });
            replace(data.lines.map((line, i) => ({
                description: line.description,
                quantity: line.quantity,
                unit_price: line.unit_price,
                price_includes_vat: false,
                notes: matches[i]?.notes || "",
            })));
            onInvoiceChange({ xml, pdf: pdf || invoice?.pdf || null, data });
        } catch (e) {
            setInvoiceError(e instanceof Error ? e.message : "No se pudo leer el XML de la factura.");
        }
    };

    const clearInvoice = () => {
        if (watchedGroup?.supplier_id === INVOICE_SUPPLIER) {
            setValue(`groups.${gIdx}.supplier_id`, "", { shouldDirty: true });
        }
        onInvoiceChange(null);
    };

    return (
        <div className="bg-neutral-800/40 border border-neutral-700/50 rounded-3xl backdrop-blur-sm overflow-hidden">
            {/* Header del grupo */}
            <div className="px-5 py-3 border-b border-neutral-700/50 flex items-center justify-between gap-3 flex-wrap bg-neutral-800/20">
                <div className="flex items-center gap-2 min-w-0">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-orange-300 bg-orange-500/10 border border-orange-500/20 px-2 py-0.5 rounded">
                        Proveedor #{gIdx + 1}
                    </span>
                    {selectedSupplier && (
                        <span className="text-sm text-neutral-200 truncate">
                            {selectedSupplier.name || selectedSupplier.business_name}
                            {selectedSupplier.name && <span className="text-neutral-500 ml-1.5">· {selectedSupplier.business_name}</span>}
                            <span className="text-neutral-500 ml-1.5">({selectedSupplier.rfc})</span>
                        </span>
                    )}
                    {!selectedSupplier && invoice && (
                        <span className="text-sm text-neutral-200 truncate">
                            {invoice.data.supplierName}
                            <span className="text-neutral-500 ml-1.5">({invoice.data.supplierRfc})</span>
                        </span>
                    )}
                </div>
                <div className="flex items-center gap-2">
                    <span className="text-xs text-neutral-400 tabular-nums">{formatCurrency(total)}</span>
                    <button
                        type="button"
                        onClick={onToggleCollapse}
                        className="p-1.5 text-neutral-400 hover:text-white rounded-md hover:bg-neutral-700/50"
                        title={isCollapsed ? "Expandir" : "Colapsar"}
                    >
                        {isCollapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
                    </button>
                    {canRemove && (
                        <button
                            type="button"
                            onClick={onRemove}
                            className="p-1.5 text-neutral-400 hover:text-rose-300 rounded-md hover:bg-rose-500/10"
                            title="Quitar este proveedor"
                        >
                            <Trash2 className="w-4 h-4" />
                        </button>
                    )}
                </div>
            </div>

            {!isCollapsed && (
                <div className="p-5 space-y-5">
                    {/* Factura del proveedor: llena proveedor, artículos y totales */}
                    <div className={cn("rounded-2xl border p-4", invoice ? "border-emerald-500/30 bg-emerald-500/5" : "border-dashed border-neutral-600 bg-neutral-900/30")}>
                        {invoice ? (
                            <div className="space-y-2">
                                <div className="flex items-start gap-3 flex-wrap">
                                    <FileCheck className="w-5 h-5 text-emerald-300 mt-0.5 flex-shrink-0" />
                                    <div className="flex-1 min-w-0 space-y-0.5">
                                        <p className="text-sm font-semibold text-white">
                                            Factura {invoice.data.folio || "sin folio"}
                                            {invoice.data.date && <span className="font-normal text-neutral-400"> · {new Date(invoice.data.date).toLocaleDateString("es-MX", { dateStyle: "medium" })}</span>}
                                        </p>
                                        <p className="text-[11px] text-neutral-500 font-mono break-all">UUID {invoice.data.uuid}</p>
                                        <p className="text-xs text-neutral-300">
                                            {invoice.data.supplierName} · {invoice.data.supplierRfc}
                                            {watchedGroup?.supplier_id === INVOICE_SUPPLIER && <span className="text-amber-300"> · proveedor nuevo: se da de alta al guardar</span>}
                                        </p>
                                        <p className="text-xs text-neutral-400 tabular-nums">
                                            Subtotal {money(invoice.data.subtotal)} · IVA {money(invoice.data.vat)}
                                            {invoice.data.retentions > 0 && <> · Retenciones {money(invoice.data.retentions)}</>}
                                            {" "}· Total <span className="text-emerald-300 font-semibold">{money(invoice.data.total)}</span>
                                            {invoice.data.currency !== "MXN" && <> {invoice.data.currency}</>}
                                        </p>
                                        <p className="text-[11px] text-neutral-500">
                                            XML: {invoice.xml.name}{invoice.pdf ? ` · PDF: ${invoice.pdf.name}` : " · sin PDF"}
                                        </p>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        {!invoice.pdf && (
                                            <label className="cursor-pointer text-xs text-emerald-300 hover:text-emerald-200 bg-emerald-500/10 hover:bg-emerald-500/20 px-3 py-1.5 rounded-lg border border-emerald-500/30">
                                                Agregar PDF
                                                <input type="file" accept=".pdf,application/pdf" className="sr-only"
                                                    onChange={(e) => { handleInvoiceFiles(e.target.files); e.target.value = ""; }} />
                                            </label>
                                        )}
                                        <button type="button" onClick={clearInvoice}
                                            className="text-xs text-neutral-300 hover:text-white bg-neutral-800 hover:bg-neutral-700 px-3 py-1.5 rounded-lg border border-neutral-700">
                                            Quitar factura
                                        </button>
                                    </div>
                                </div>
                                {invoice.data.warnings.map((w) => (
                                    <p key={w} className="text-xs text-amber-300 flex items-start gap-1.5"><AlertCircle className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" /> {w}</p>
                                ))}
                                <p className="text-[11px] text-neutral-500">
                                    Los artículos y precios vienen de la factura y no se editan aquí. Sí puedes escribir para qué se requiere cada uno.
                                </p>
                            </div>
                        ) : (
                            <label className="flex flex-col sm:flex-row sm:items-center gap-3 cursor-pointer">
                                <span className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-300 flex items-center justify-center flex-shrink-0">
                                    <Receipt className="w-5 h-5" />
                                </span>
                                <span className="flex-1">
                                    <span className="block text-sm font-medium text-white">¿Ya tienes la factura? Sube el XML y el PDF</span>
                                    <span className="block text-xs text-neutral-400">Se llenan solos el proveedor, los artículos, el IVA y el total.</span>
                                </span>
                                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20 px-3 py-2 rounded-lg border border-emerald-500/30">
                                    <Upload className="w-3.5 h-3.5" /> Elegir XML y PDF
                                </span>
                                <input type="file" multiple accept=".xml,.pdf,text/xml,application/xml,application/pdf" className="sr-only"
                                    onChange={(e) => { handleInvoiceFiles(e.target.files); e.target.value = ""; }} />
                            </label>
                        )}
                        {invoiceError && <p role="alert" className="text-xs text-red-300 mt-2">{invoiceError}</p>}
                    </div>

                    {/* Selector de proveedor + cotización */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                            <label className="text-sm font-medium text-neutral-300 ml-1">Proveedor *</label>
                            <input type="hidden" {...register(`groups.${gIdx}.supplier_id` as const)} />
                            {locked ? (
                                <div className="w-full bg-neutral-900/50 border border-neutral-700 rounded-xl px-4 py-3 text-sm text-neutral-200">
                                    {selectedSupplier ? (selectedSupplier.name || selectedSupplier.business_name) : invoice!.data.supplierName}
                                    <span className="block text-xs text-neutral-500">{invoice!.data.supplierRfc} · tomado de la factura</span>
                                </div>
                            ) : (
                                <SupplierCombobox
                                    suppliers={suppliers}
                                    selectedId={watchedGroup?.supplier_id || ""}
                                    disabled={isLoadingSuppliers}
                                    hasError={!!errors?.groups?.[gIdx]?.supplier_id}
                                    onSelect={(supplierId) => setValue(`groups.${gIdx}.supplier_id`, supplierId, { shouldDirty: true, shouldValidate: true })}
                                />
                            )}
                            {errors?.groups?.[gIdx]?.supplier_id && (
                                <p className="text-red-400 text-xs ml-1">{errors.groups[gIdx].supplier_id.message}</p>
                            )}
                        </div>
                        <div className="space-y-1.5">
                            <label className="text-sm font-medium text-neutral-300 ml-1">
                                Cotización del proveedor (opcional)
                            </label>
                            <input
                                type="file"
                                accept=".pdf,image/*"
                                {...register(`groups.${gIdx}.supplier_quote_file` as const)}
                                className="w-full text-neutral-400 file:mr-4 file:py-2.5 file:px-4 file:rounded-xl file:border-0 file:text-sm file:font-semibold file:bg-orange-500/20 file:text-orange-400 hover:file:bg-orange-500/30 file:transition-colors bg-neutral-900/50 border border-neutral-700 rounded-xl"
                            />
                        </div>
                    </div>

                    {/* Items del grupo */}
                    <div>
                        <div className="flex justify-between items-center mb-3">
                            <h3 className="text-sm font-semibold text-white">Artículos de este proveedor</h3>
                        </div>
                        <div className="space-y-2">
                            <div className="hidden md:grid grid-cols-12 gap-3 text-[10px] font-semibold text-neutral-400 uppercase tracking-wider px-2">
                                <div className="col-span-5">Descripción</div>
                                <div className="col-span-2">Cantidad</div>
                                <div className="col-span-2">Precio Unit.</div>
                                <div className="col-span-2 text-right">Importe sin IVA</div>
                                <div className="col-span-1"></div>
                            </div>
                            {fields.map((field, idx) => {
                                const qty = watchedItems?.[idx]?.quantity || 0;
                                const price = watchedItems?.[idx]?.unit_price || 0;
                                const includesVat = !!watchedItems?.[idx]?.price_includes_vat;
                                const lineTotal = locked ? (invoice!.data.lines[idx]?.line_total ?? 0) : calculateLineTotal(qty, price, includesVat);
                                return (
                                    <div key={field.id} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-start bg-neutral-900/30 p-3 rounded-xl border border-neutral-700/30 md:border-none">
                                        <div className="md:col-span-5 space-y-1">
                                            <label className="md:hidden text-xs text-neutral-400 ml-1">Descripción</label>
                                            <input
                                                {...register(`groups.${gIdx}.items.${idx}.description` as const)}
                                                readOnly={locked}
                                                title={locked ? "Viene de la factura" : undefined}
                                                className={cn(
                                                    locked && "cursor-default text-neutral-300",
                                                    "w-full bg-neutral-900/80 border rounded-lg px-3 py-2 text-white focus:outline-none focus:ring-1 transition-all",
                                                    errors?.groups?.[gIdx]?.items?.[idx]?.description
                                                        ? "border-red-500 focus:ring-red-500"
                                                        : "border-neutral-700 focus:border-orange-500 focus:ring-orange-500"
                                                )}
                                                placeholder="Descripción del artículo"
                                            />
                                            <input {...register(`groups.${gIdx}.items.${idx}.notes` as const)}
                                                aria-label={`Notas del artículo ${idx + 1}`}
                                                placeholder="Para qué se requiere / proyecto (opcional)"
                                                className="w-full bg-neutral-900/50 border border-neutral-700 rounded-lg px-3 py-1.5 text-xs text-neutral-300" />
                                        </div>
                                        <div className="md:col-span-2 space-y-1">
                                            <label className="md:hidden text-xs text-neutral-400 ml-1">Cantidad</label>
                                            <input
                                                type="number" step="any"
                                                {...register(`groups.${gIdx}.items.${idx}.quantity` as const)}
                                                readOnly={locked}
                                                className={cn("w-full bg-neutral-900/80 border border-neutral-700 rounded-lg px-3 py-2 text-white text-center focus:outline-none focus:ring-1 focus:border-orange-500 focus:ring-orange-500 transition-all",
                                                    locked && "cursor-default text-neutral-300")}
                                            />
                                        </div>
                                        <div className="md:col-span-2 space-y-1">
                                            <label className="md:hidden text-xs text-neutral-400 ml-1">Precio Unit.</label>
                                            <input
                                                type="number" step="any"
                                                {...register(`groups.${gIdx}.items.${idx}.unit_price` as const)}
                                                readOnly={locked}
                                                className={cn("w-full bg-neutral-900/80 border border-neutral-700 rounded-lg px-3 py-2 text-white text-right focus:outline-none focus:ring-1 focus:border-orange-500 focus:ring-orange-500 transition-all",
                                                    locked && "cursor-default text-neutral-300")}
                                            />
                                            {!locked && <PriceTaxToggle includesVat={includesVat} onChange={(value) => setValue(`groups.${gIdx}.items.${idx}.price_includes_vat`, value, { shouldDirty: true })} />}
                                        </div>
                                        <div className="md:col-span-2 flex items-center justify-end">
                                            <span className="font-medium text-emerald-400 tabular-nums">{formatCurrency(lineTotal)}</span>
                                        </div>
                                        <div className="md:col-span-1 flex items-center justify-end md:justify-center">
                                            {!locked && (
                                                <button
                                                    type="button"
                                                    onClick={() => remove(idx)}
                                                    disabled={fields.length === 1}
                                                    className="text-neutral-500 hover:text-red-400 disabled:opacity-30 transition-colors p-2 rounded-lg hover:bg-neutral-800"
                                                >
                                                    <Trash2 className="w-4 h-4" />
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                            {/* Abajo de la última línea: para capturar muchas sin regresar hasta arriba.
                                El cursor pasa a la descripción de la línea nueva. */}
                            {!locked && <button
                                type="button"
                                onClick={() => append({ description: "", quantity: 1, unit_price: 0 }, { shouldFocus: true, focusName: `groups.${gIdx}.items.${fields.length}.description` })}
                                className="w-full flex items-center justify-center gap-1.5 text-sm text-orange-300 hover:text-orange-200 bg-orange-500/10 hover:bg-orange-500/20 px-3 py-2.5 rounded-xl border border-dashed border-orange-500/40"
                            >
                                <Plus className="w-4 h-4" /> Agregar línea
                            </button>}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

function SupplierCombobox({
    suppliers, selectedId, disabled, hasError, onSelect,
}: {
    suppliers: Supplier[];
    selectedId: string;
    disabled: boolean;
    hasError: boolean;
    onSelect: (supplierId: string) => void;
}) {
    const rootRef = useRef<HTMLDivElement>(null);
    const selected = suppliers.find((supplier) => supplier.id === selectedId);
    const [query, setQuery] = useState("");
    const [open, setOpen] = useState(false);

    useEffect(() => {
        const closeOnOutsideClick = (event: MouseEvent) => {
            if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
        };
        document.addEventListener("mousedown", closeOnOutsideClick);
        return () => document.removeEventListener("mousedown", closeOnOutsideClick);
    }, []);

    const matches = suppliers.filter(supplier => matchesSearch(query, supplier.name, supplier.business_name, supplier.rfc));

    return (
        <div ref={rootRef} className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500 pointer-events-none" />
            <input
                type="text"
                value={open ? query : (selected ? (selected.name || selected.business_name) : "")}
                onFocus={() => { setOpen(true); setQuery(""); }}
                onChange={(event) => { setQuery(event.target.value); setOpen(true); }}
                disabled={disabled}
                placeholder={disabled ? "Cargando proveedores…" : "Buscar por nombre, razón social o RFC…"}
                autoComplete="off"
                className={cn(
                    "w-full bg-neutral-900/50 border rounded-xl pl-10 pr-10 py-3 text-white focus:outline-none focus:ring-2 transition-all disabled:opacity-60",
                    hasError ? "border-red-500 focus:ring-red-500/20" : "border-neutral-700 focus:border-orange-500 focus:ring-orange-500/20"
                )}
            />
            {selectedId && (
                <button
                    type="button"
                    onClick={() => { onSelect(""); setQuery(""); setOpen(true); }}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-neutral-500 hover:text-white rounded-md hover:bg-neutral-700"
                    aria-label="Quitar proveedor"
                >
                    <X className="w-4 h-4" />
                </button>
            )}
            {open && !disabled && (
                <div className="absolute z-30 mt-2 w-full max-h-64 overflow-y-auto rounded-xl border border-neutral-700 bg-neutral-900 shadow-2xl">
                    {matches.length === 0 ? (
                        <p className="px-4 py-4 text-sm text-neutral-500">No hay proveedores que coincidan.</p>
                    ) : matches.map((supplier) => (
                        <button
                            key={supplier.id}
                            type="button"
                            onClick={() => { onSelect(supplier.id); setQuery(supplier.name || supplier.business_name); setOpen(false); }}
                            className={cn(
                                "w-full px-4 py-3 text-left border-b last:border-b-0 border-neutral-800 hover:bg-orange-500/10 transition-colors",
                                supplier.id === selectedId && "bg-orange-500/10",
                                supplier.is_active === false && "opacity-55"
                            )}
                        >
                            <span className="block text-sm font-medium text-neutral-100">
                                {supplier.name || supplier.business_name}
                                {supplier.is_active === false && <span className="ml-2 text-[10px] uppercase text-amber-400">Obsoleto</span>}
                            </span>
                            <span className="block text-xs text-neutral-500 mt-0.5">
                                {supplier.name ? `${supplier.business_name} · ` : ""}{supplier.rfc}
                            </span>
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}

export default function NewPurchasePage() {
    return (
        <Suspense fallback={
            <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center">
                <RefreshCw className="w-8 h-8 animate-spin text-orange-400" />
            </div>
        }>
            <NewPOForm />
        </Suspense>
    );
}
