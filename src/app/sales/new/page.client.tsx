"use client";

import { useEffect, useState, Suspense, type BaseSyntheticEvent } from "react";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import PartySearchSelect from "@/components/PartySearchSelect";
import { supabase } from "@/lib/supabase";
import PriceTaxToggle from "@/components/PriceTaxToggle";
import { priceWithoutVat, priceLine, calculatePriceTotals } from "@/lib/pricing";
import { ArrowLeft, Save, Plus, Trash2, Calculator, AlertCircle, RefreshCw, Clock, Package, Wrench, CalendarDays } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import clsx from "clsx";
import { twMerge } from "tailwind-merge";
import ServiceConceptsModal, { ServiceConcept } from "@/app/sales/ServiceConceptsModal";
import CommissionersSection from "@/app/sales/CommissionersSection";
import { normalizeCommissioners, rememberCommissionAgents } from "@/lib/commissioners";
import { saveQuotationAction } from "@/app/actions/quotations";
import IsicsaSubmitButton, { downloadIfIsicsaRequested } from "@/app/sales/IsicsaSubmitButton";
import EditHistory from "@/components/EditHistory";

function cn(...inputs: (string | undefined | null | false)[]) {
    return twMerge(clsx(inputs));
}

// Zod Schema
const conceptSchema = z.object({
    concept: z.string(),
    rate: z.coerce.number(),
    hours: z.coerce.number(),
});

const itemSchema = z
    .object({
        // id de la partida al editar: se conserva para que el historial muestre qué cambió.
        id: z.string().optional().nullable(),
        is_extra: z.boolean().optional(),
        extra_note: z.string().optional().nullable(),
        item_type: z.enum(["product", "service"]).default("product"),
        description: z.string().optional().or(z.literal("")),
        quantity: z.coerce.number().optional(),
        unit_price: z.coerce.number().optional(),
        price_includes_vat: z.boolean().optional(),
        margin_pct: z.coerce.number().catch(38),
        service_concepts: z.array(conceptSchema).optional().default([]),
    })
    .superRefine((val, ctx) => {
        // Cantidad aplica a productos y servicios
        if (val.quantity === undefined || isNaN(val.quantity) || val.quantity < 1) {
            ctx.addIssue({ code: "custom", path: ["quantity"], message: "Mínimo 1" });
        }
        if (val.item_type === "service") {
            if (!val.service_concepts || val.service_concepts.length === 0) {
                ctx.addIssue({ code: "custom", path: ["service_concepts"], message: "Agrega al menos un concepto" });
            }
        } else {
            if (!val.description || val.description.trim() === "") {
                ctx.addIssue({ code: "custom", path: ["description"], message: "Descripción requerida" });
            }
            if (val.unit_price === undefined || isNaN(val.unit_price) || val.unit_price < 0) {
                ctx.addIssue({ code: "custom", path: ["unit_price"], message: "Inválido" });
            }
        }
    });

const commissionerSchema = z.object({
    name: z.string().optional().or(z.literal("")),
    amount: z.coerce.number().catch(0),
});

const quotationSchema = z.object({
    title: z.string().optional(),
    client_id: z.string().min(1, "Please select a client"),
    seller: z.string().optional().or(z.literal("")),
    delivery_time: z.string().optional().or(z.literal("")),
    delivery_date: z.string().optional().or(z.literal("")),
    terms_conditions: z.string().optional().or(z.literal("")),
    items: z.array(itemSchema).min(1, "At least one item is required"),
    commissioners: z.array(commissionerSchema).optional().default([]),
});

type QuotationFormValues = z.infer<typeof quotationSchema>;

const DEFAULT_MARGIN = 38; // utilidad por defecto (%)
const emptyProduct = { item_type: "product" as const, description: "", quantity: 1, unit_price: 0, margin_pct: DEFAULT_MARGIN, service_concepts: [] as ServiceConcept[] };

const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

function qtyOf(item: any): number {
    const q = Number(item?.quantity);
    return isNaN(q) || q <= 0 ? 1 : q;
}

// Costo de una línea (cantidad-aware) según su tipo. Servicios y productos usan cantidad.
function lineAmount(item: any): number {
    if (item?.item_type === "service") {
        const unit = (item.service_concepts || []).reduce(
            (acc: number, c: any) => acc + priceWithoutVat(Number(c.rate), !!item.price_includes_vat) * (Number(c.hours) || 0),
            0
        );
        return qtyOf(item) * unit;
    }
    return qtyOf(item) * priceWithoutVat(Number(item?.unit_price), !!item?.price_includes_vat);
}

function marginOf(item: any): number {
    const m = Number(item?.margin_pct);
    return isNaN(m) ? DEFAULT_MARGIN : m;
}

function QuotationForm() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const editId = searchParams.get("id");
    const isEditing = !!editId;

    const [clients, setClients] = useState<{ id: string; name?: string | null; business_name: string; rfc?: string }[]>([]);
    const [isLoadingClients, setIsLoadingClients] = useState(true);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [serviceModalIndex, setServiceModalIndex] = useState<number | null>(null);
    const [marginMode, setMarginMode] = useState<"general" | "specific">("general");
    const [generalMargin, setGeneralMargin] = useState<number>(DEFAULT_MARGIN);
    const [canEdit, setCanEdit] = useState(true);
    const [editContext, setEditContext] = useState<{ status: string; inManufacturing: boolean; receivablePaid: number | null } | null>(null);
    const [reason, setReason] = useState("");

    const {
        register,
        control,
        handleSubmit,
        watch,
        reset,
        setValue,
        formState: { errors },
    } = useForm<QuotationFormValues>({
        resolver: zodResolver(quotationSchema) as any,
        defaultValues: {
            title: "",
            client_id: "",
            seller: "",
            delivery_time: "",
            delivery_date: "",
            terms_conditions: "",
            items: [{ ...emptyProduct }],
            commissioners: [],
        },
    });

    const { fields, append, remove } = useFieldArray({ control, name: "items" });

    const watchItems = watch("items");

    // Utilidad efectiva por línea: general (una para todas) o específica por línea
    const effectiveMargin = (item: any) =>
        marginMode === "general" ? (Number.isFinite(generalMargin) ? generalMargin : 0) : marginOf(item);
    const sellingEntry = (item: any) => ({ quantity: qtyOf(item), unit_price: lineAmount(item) / qtyOf(item) * (1 + effectiveMargin(item) / 100) });
    const lineSelling = (item: any) => priceLine(sellingEntry(item)).subtotal;

    const applyMarginMode = (mode: "general" | "specific") => {
        if (mode === "specific") {
            // arranca cada línea desde la utilidad general
            const n = (watchItems || []).length;
            for (let i = 0; i < n; i++) setValue(`items.${i}.margin_pct`, generalMargin, { shouldDirty: true });
        }
        setMarginMode(mode);
    };

    // Calculations — el subtotal/IVA/total de la cotización son el PRECIO al cliente (con utilidad)
    const costSubtotal = round2((watchItems || []).reduce((acc, item) => acc + lineAmount(item), 0));
    const { subtotal, vat: vatTotal, total } = calculatePriceTotals((watchItems || []).map(sellingEntry));
    const profitTotal = round2(subtotal - costSubtotal);

    const formatCurrency = (amount: number) => {
        return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(amount || 0);
    };

    const setItemType = (index: number, type: "product" | "service") => {
        setValue(`items.${index}.item_type`, type, { shouldDirty: true, shouldValidate: false });
        if (type === "service" && !watchItems?.[index]?.service_concepts) {
            setValue(`items.${index}.service_concepts`, [], { shouldDirty: true });
        }
    };

    useEffect(() => {
        async function fetchClients() {
            try {
                const { data, error } = await supabase
                    .from("clients")
                    .select("id, name, business_name, rfc")
                    .order("business_name", { ascending: true });

                if (error) throw error;
                setClients(data || []);
            } catch (err) {
                console.error("Failed to load clients", err);
            } finally {
                setIsLoadingClients(false);
            }
        }
        fetchClients();
    }, []);

    // Precarga los términos y condiciones genéricos (Configuración) en una cotización nueva
    useEffect(() => {
        if (isEditing) return;
        (async () => {
            const { data } = await supabase
                .from("company_settings")
                .select("default_quotation_terms")
                .limit(1)
                .maybeSingle();
            if (data?.default_quotation_terms) {
                setValue("terms_conditions", data.default_quotation_terms);
            }
        })();
    }, [isEditing, setValue]);

    useEffect(() => {
        async function fetchQuote() {
            if (!editId) return;
            try {
                const { data: quote, error: quoteError } = await supabase
                    .from("quotations")
                    .select("*")
                    .eq("id", editId)
                    .single();

                if (quoteError) throw quoteError;

                const { data: items, error: itemsError } = await supabase
                    .from("quotation_items")
                    .select("*")
                    .eq("quotation_id", editId)
                    .order("position", { ascending: true, nullsFirst: false });

                if (itemsError) throw itemsError;

                const [{ data: orders }, { data: ar }, perms] = await Promise.all([
                    supabase.from("work_orders").select("id").eq("quotation_id", editId).neq("status", "Cancelled").limit(1),
                    supabase.from("ar_invoices").select("paid_amount, status, is_active").eq("quotation_id", editId).maybeSingle(),
                    fetch("/api/me/permissions?module=sales").then((r) => (r.ok ? r.json() : null)).catch(() => null),
                ]);
                setCanEdit(!!perms?.permissions?.can_edit);
                setEditContext({
                    status: quote.status,
                    inManufacturing: !!orders?.length,
                    receivablePaid: ar && ar.is_active && ar.status !== "cancelled" ? Number(ar.paid_amount) : null,
                });

                reset({
                    client_id: String(quote.client_id),
                    title: quote.title || "",
                    seller: quote.seller || "",
                    delivery_time: quote.delivery_time || "",
                    delivery_date: quote.delivery_date || "",
                    terms_conditions: quote.terms_conditions || "",
                    items: (items || []).map((i: any) => ({
                        id: i.id,
                        is_extra: !!i.is_extra,
                        extra_note: i.extra_note || null,
                        item_type: i.item_type === "service" ? "service" : "product",
                        description: i.description || "",
                        quantity: i.quantity,
                        // El form trabaja con COSTOS: usa cost_unit_price (fallback a unit_price para filas viejas)
                        unit_price: i.cost_unit_price != null ? i.cost_unit_price : i.unit_price,
                        margin_pct: i.margin_pct != null ? i.margin_pct : DEFAULT_MARGIN,
                        service_concepts: Array.isArray(i.service_concepts) ? i.service_concepts : [],
                    })),
                    commissioners: normalizeCommissioners(quote.commissioners),
                });

                // Reconstruye el modo de utilidad: si todas las líneas comparten el mismo % => general
                const margins = (items || []).map((i: any) => Number(i.margin_pct ?? DEFAULT_MARGIN));
                if (margins.length > 0 && margins.every((m: number) => m === margins[0])) {
                    setMarginMode("general");
                    setGeneralMargin(margins[0]);
                } else {
                    setMarginMode("specific");
                }
            } catch (err) {
                console.error("Failed to load quotation for editing", err);
                setErrorMsg("Error loading quotation data.");
            }
        }
        fetchQuote();
    }, [editId, reset]);

    const onSubmit = async (data: QuotationFormValues, event?: BaseSyntheticEvent) => {
        if (isSubmitting) return;
        setIsSubmitting(true);
        setErrorMsg(null);
        try {
            const cleanCommissioners = normalizeCommissioners(data.commissioners);
            // El formulario trabaja con COSTOS: el precio al cliente es costo + utilidad.
            const items = data.items.map((item) => {
                const margin = effectiveMargin(item);
                const factor = 1 + margin / 100;
                if (item.item_type === "service") {
                    const concepts = (item.service_concepts || []).map((c) => ({
                        concept: c.concept,
                        rate: priceWithoutVat(Number(c.rate), item.price_includes_vat),
                        hours: Number(c.hours) || 0,
                    }));
                    const unitCost = concepts.reduce((a, c) => a + c.rate * c.hours, 0);
                    const name = item.description && item.description.trim() ? item.description.trim() : "";
                    return {
                        id: item.id || null,
                        description: name || `Servicio: ${concepts.map((c) => c.concept).join(", ")}` || "Servicio",
                        quantity: Number(item.quantity) || 1,
                        unit_price: unitCost * factor,
                        cost_unit_price: unitCost,
                        margin_pct: margin,
                        item_type: "service" as const,
                        service_concepts: concepts,
                    };
                }
                const costUnit = priceWithoutVat(Number(item.unit_price), item.price_includes_vat);
                return {
                    id: item.id || null,
                    description: item.description || "",
                    quantity: Number(item.quantity) || 0,
                    unit_price: costUnit * factor,
                    cost_unit_price: costUnit,
                    margin_pct: margin,
                    item_type: "product" as const,
                    service_concepts: null,
                };
            });

            const { id } = await saveQuotationAction({
                id: editId,
                client_id: data.client_id,
                title: data.title?.trim() || null,
                seller: data.seller || null,
                delivery_time: data.delivery_time || null,
                delivery_date: data.delivery_date || null,
                terms_conditions: data.terms_conditions || null,
                commissioners: cleanCommissioners,
                items,
                reason: isEditing ? reason : null,
            });

            // Recuerda los nombres de comisionados para reusarlos (no bloquea el guardado)
            await rememberCommissionAgents(cleanCommissioners.map((c) => c.name));
            if (!isEditing) await downloadIfIsicsaRequested(id, event);

            router.push("/sales");
        } catch (error: any) {
            console.error("Error saving quotation:", error);
            setErrorMsg(error.message || "No se pudo guardar la cotización");
            setIsSubmitting(false);
        }
    };

    return (
        <div className="min-h-screen bg-[#0a0a0a] text-neutral-200 p-3 sm:p-6 md:p-8 lg:p-10 font-[family-name:var(--font-sans)]">
            <div className="max-w-5xl mx-auto space-y-8">
                {/* Header */}
                <header className="flex items-center gap-4 bg-neutral-800/40 p-6 rounded-3xl border border-neutral-700/50 backdrop-blur-sm">
                    <Link href="/sales" className="p-3 bg-neutral-800 hover:bg-neutral-700 rounded-xl transition-colors text-neutral-400 hover:text-white border border-neutral-700">
                        <ArrowLeft className="w-5 h-5" />
                    </Link>
                    <div>
                        <h1 className="text-3xl font-bold text-white flex items-center gap-3">
                            <Calculator className="w-8 h-8 text-emerald-400" />
                            {isEditing ? "Editar Cotización" : "Nueva Cotización"}
                        </h1>
                        <p className="text-neutral-400 text-sm mt-1">{isEditing ? "Cada cambio queda en el historial de la cotización con tu nombre y el valor anterior." : "Create a new sales quotation with auto-calculated totals"}</p>
                    </div>
                </header>

                {isEditing && !canEdit && (
                    <div className="p-4 rounded-xl border bg-amber-500/10 border-amber-500/30 text-amber-200 text-sm">
                        Solo lectura: necesitas el permiso <strong>Ventas → Editar</strong> para guardar cambios en una cotización.
                    </div>
                )}
                {isEditing && editContext && (editContext.status !== "Draft" || editContext.inManufacturing || editContext.receivablePaid !== null) && (
                    <div className="p-4 rounded-xl border bg-sky-500/10 border-sky-500/30 text-sky-200 text-sm space-y-1">
                        <p className="font-semibold">Estás editando una cotización {editContext.status === "Approved" ? "aprobada" : "enviada"}{editContext.inManufacturing ? " que ya está en fabricación" : ""}.</p>
                        {editContext.receivablePaid !== null && <p>Su cuenta por cobrar se actualizará al nuevo total y conservará lo pagado ({formatCurrency(editContext.receivablePaid)}); el total no puede quedar por debajo de eso.</p>}
                        <p className="text-sky-300/80">El cambio se notifica a Ventas y queda en el historial con el motivo que escribas.</p>
                    </div>
                )}

                {errorMsg && (
                    <div className="p-4 rounded-xl border bg-red-500/10 border-red-500/30 text-red-400 flex items-center gap-3">
                        <AlertCircle className="w-5 h-5 flex-shrink-0" />
                        {errorMsg}
                    </div>
                )}

                <form onSubmit={handleSubmit(onSubmit)} className="space-y-8">
                    <label className="block space-y-2 text-neutral-300">Nombre de la cotización
                        <input {...register("title")} placeholder="Ej. Fabricación de soporte Tigre Blanco" className="w-full rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-3 text-white" />
                    </label>
                    {/* Client Selection */}
                    <div className="bg-neutral-800/40 p-6 rounded-3xl border border-neutral-700/50 backdrop-blur-sm">
                        <h2 className="text-lg font-semibold text-white mb-4">Client Details</h2>
                        <div className="space-y-2 max-w-xl">
                            <label className="text-sm font-medium text-neutral-300 ml-1">Select Client *</label>
                            <div className="relative">
                                <PartySearchSelect parties={clients} value={watch("client_id")} disabled={isLoadingClients}
                                    onChange={id => setValue("client_id", id, { shouldValidate: true, shouldDirty: true })} />

                            </div>
                            {errors.client_id && <p className="text-red-400 text-xs ml-1">{errors.client_id.message}</p>}
                        </div>
                    </div>

                    {/* Seller & Delivery */}
                    <div className="bg-neutral-800/40 p-6 rounded-3xl border border-neutral-700/50 backdrop-blur-sm">
                        <h2 className="text-lg font-semibold text-white mb-4">Información Adicional</h2>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                            <div className="space-y-2">
                                <label className="text-sm font-medium text-neutral-300 ml-1">Vendedor</label>
                                <input
                                    {...register("seller")}
                                    className="w-full bg-neutral-900/50 border border-neutral-700 rounded-xl px-4 py-3 text-white placeholder-neutral-500 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 transition-all"
                                    placeholder="Nombre del vendedor"
                                />
                            </div>
                            <div className="space-y-2">
                                <label className="text-sm font-medium text-neutral-300 ml-1">Tiempo de Entrega</label>
                                <input
                                    {...register("delivery_time")}
                                    className="w-full bg-neutral-900/50 border border-neutral-700 rounded-xl px-4 py-3 text-white placeholder-neutral-500 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 transition-all"
                                    placeholder="Ej: 5 días hábiles, 2 semanas"
                                />
                            </div>
                            <div className="space-y-2">
                                <label className="text-sm font-medium text-neutral-300 ml-1">Fecha de Entrega</label>
                                <div className="relative">
                                    <CalendarDays className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500 pointer-events-none" />
                                    <input
                                        type="date"
                                        {...register("delivery_date")}
                                        className="w-full bg-neutral-900/50 border border-neutral-700 rounded-xl pl-11 pr-4 py-3 text-white focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 transition-all [color-scheme:dark]"
                                    />
                                </div>
                            </div>
                            <div className="space-y-2 md:col-span-3">
                                <label className="text-sm font-medium text-neutral-300 ml-1">Términos y Condiciones</label>
                                <textarea
                                    {...register("terms_conditions")}
                                    className="w-full bg-neutral-900/50 border border-neutral-700 rounded-xl px-4 py-3 text-white placeholder-neutral-500 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 transition-all min-h-[120px]"
                                    placeholder="Ej: Precios en MXN, validez 30 días, pago 50% anticipo..."
                                />
                            </div>
                        </div>
                    </div>

                    {/* Items Array */}
                    <div className="bg-neutral-800/40 p-6 rounded-3xl border border-neutral-700/50 backdrop-blur-sm">
                        <div className="flex flex-wrap justify-between items-center gap-3 mb-6">
                            <h2 className="text-lg font-semibold text-white">Productos / Servicios</h2>
                            <div className="flex flex-wrap items-center gap-3">
                                {/* Switch: utilidad general vs específica */}
                                <div className="inline-flex rounded-lg border border-neutral-700 overflow-hidden text-xs">
                                    <button
                                        type="button"
                                        onClick={() => applyMarginMode("general")}
                                        className={cn("px-3 py-1.5 font-medium transition-colors", marginMode === "general" ? "bg-orange-500/20 text-orange-300" : "text-neutral-400 hover:text-white")}
                                    >
                                        Utilidad general
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => applyMarginMode("specific")}
                                        className={cn("px-3 py-1.5 font-medium transition-colors border-l border-neutral-700", marginMode === "specific" ? "bg-orange-500/20 text-orange-300" : "text-neutral-400 hover:text-white")}
                                    >
                                        Específica por línea
                                    </button>
                                </div>
                                {marginMode === "general" && (
                                    <div className="flex items-center gap-2">
                                        <span className="text-xs text-orange-400 font-medium">Utilidad %</span>
                                        <input
                                            type="number"
                                            step="any"
                                            value={Number.isFinite(generalMargin) ? generalMargin : ""}
                                            onChange={(e) => setGeneralMargin(e.target.value === "" ? NaN : Number(e.target.value))}
                                            className="w-20 bg-neutral-900/80 border border-orange-500/40 rounded-lg px-3 py-1.5 text-orange-300 text-sm focus:outline-none focus:border-orange-500"
                                        />
                                    </div>
                                )}
                            </div>
                        </div>

                        <div className="space-y-4">
                            {fields.map((field, index) => {
                                const item = watchItems?.[index];
                                const isService = item?.item_type === "service";
                                const concepts: ServiceConcept[] = (item?.service_concepts as ServiceConcept[]) || [];
                                const amount = lineAmount(item);
                                const sale = lineSelling(item);

                                return (
                                    <div key={field.id} className="bg-neutral-900/30 p-4 rounded-xl border border-neutral-700/40 space-y-4">
                                        {/* Tipo + eliminar */}
                                        <div className="flex justify-between items-center gap-4">
                                            <div className="inline-flex rounded-lg border border-neutral-700 overflow-hidden text-sm">
                                                <button
                                                    type="button"
                                                    onClick={() => setItemType(index, "product")}
                                                    className={cn(
                                                        "flex items-center gap-1.5 px-3 py-1.5 font-medium transition-colors",
                                                        !isService ? "bg-emerald-500/20 text-emerald-300" : "text-neutral-400 hover:text-white"
                                                    )}
                                                >
                                                    <Package className="w-4 h-4" /> Producto
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setItemType(index, "service")}
                                                    className={cn(
                                                        "flex items-center gap-1.5 px-3 py-1.5 font-medium transition-colors border-l border-neutral-700",
                                                        isService ? "bg-emerald-500/20 text-emerald-300" : "text-neutral-400 hover:text-white"
                                                    )}
                                                >
                                                    <Wrench className="w-4 h-4" /> Servicio
                                                </button>
                                            </div>
                                            {item?.is_extra && <span className="text-[10px] font-bold uppercase text-amber-300 border border-amber-500/40 rounded px-2 py-0.5" title={item.extra_note || undefined}>Extra</span>}
                                            <button
                                                type="button"
                                                onClick={() => remove(index)}
                                                disabled={fields.length === 1}
                                                className="text-neutral-500 hover:text-red-400 disabled:opacity-30 disabled:hover:text-neutral-500 transition-colors p-2 rounded-lg hover:bg-neutral-800"
                                                title="Eliminar línea"
                                            >
                                                <Trash2 className="w-5 h-5" />
                                            </button>
                                        </div>

                                        <div className="flex flex-wrap items-center gap-2">
                                            <PriceTaxToggle includesVat={!!item?.price_includes_vat} label={isService ? "Tarifas incluyen IVA" : "Costo incluye IVA"}
                                                onChange={(value) => setValue(`items.${index}.price_includes_vat`, value, { shouldDirty: true })} />
                                            <span className="text-xs text-neutral-400">Se separa el IVA antes de calcular la utilidad.</span>
                                        </div>
                                        {!isService ? (
                                            /* PRODUCTO */
                                            <div className="space-y-4">
                                                <div className="space-y-1">
                                                    <label className="text-xs text-neutral-400 ml-1">Descripción</label>
                                                    <input
                                                        {...register(`items.${index}.description` as const)}
                                                        className={cn(
                                                            "w-full bg-neutral-900/80 border rounded-lg px-3 py-2 text-white placeholder-neutral-600 focus:outline-none focus:ring-1 transition-all",
                                                            errors.items?.[index]?.description ? "border-red-500 focus:border-red-500 focus:ring-red-500" : "border-neutral-700 focus:border-emerald-500 focus:ring-emerald-500"
                                                        )}
                                                        placeholder="Descripción del producto..."
                                                    />
                                                    {errors.items?.[index]?.description && <p className="text-red-400 text-xs ml-1">{errors.items[index]?.description?.message as string}</p>}
                                                </div>
                                                <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                                                    <div className="space-y-1">
                                                        <label className="text-xs text-neutral-400 ml-1">Cantidad</label>
                                                        <input type="number" step="any"
                                                            {...register(`items.${index}.quantity` as const, { valueAsNumber: true })}
                                                            className={cn("w-full bg-neutral-900/80 border rounded-lg px-3 py-2 text-white focus:outline-none focus:ring-1 transition-all",
                                                                errors.items?.[index]?.quantity ? "border-red-500 focus:border-red-500 focus:ring-red-500" : "border-neutral-700 focus:border-emerald-500 focus:ring-emerald-500")}
                                                        />
                                                        {errors.items?.[index]?.quantity && <p className="text-red-400 text-xs ml-1">{errors.items[index]?.quantity?.message as string}</p>}
                                                    </div>
                                                    <div className="space-y-1">
                                                        <label className="text-xs text-neutral-400 ml-1">Costo unitario ($)</label>
                                                        <input type="number" step="any"
                                                            {...register(`items.${index}.unit_price` as const, { valueAsNumber: true })}
                                                            className={cn("w-full bg-neutral-900/80 border rounded-lg px-3 py-2 text-white focus:outline-none focus:ring-1 transition-all",
                                                                errors.items?.[index]?.unit_price ? "border-red-500 focus:border-red-500 focus:ring-red-500" : "border-neutral-700 focus:border-emerald-500 focus:ring-emerald-500")}
                                                        />
                                                        {errors.items?.[index]?.unit_price && <p className="text-red-400 text-xs ml-1">{errors.items[index]?.unit_price?.message as string}</p>}
                                                    </div>
                                                    <div className="space-y-1">
                                                        <label className="text-xs text-neutral-400 ml-1">Mi costo sin IVA</label>
                                                        <div className="w-full bg-neutral-900/40 border border-neutral-800 rounded-lg px-3 py-2 text-neutral-300 font-medium">{formatCurrency(amount)}</div>
                                                    </div>
                                                    <div className="space-y-1">
                                                        <label className="text-xs text-orange-400 ml-1">Utilidad %</label>
                                                        {marginMode === "specific" ? (
                                                            <input type="number" step="any"
                                                                {...register(`items.${index}.margin_pct` as const, { valueAsNumber: true })}
                                                                className="w-full bg-neutral-900/80 border border-orange-500/40 rounded-lg px-3 py-2 text-orange-300 focus:outline-none focus:ring-1 focus:border-orange-500 focus:ring-orange-500 transition-all"
                                                            />
                                                        ) : (
                                                            <div className="w-full bg-neutral-900/40 border border-neutral-800 rounded-lg px-3 py-2 text-neutral-500" title="Definida por la utilidad general">
                                                                {Number.isFinite(generalMargin) ? generalMargin : 0}%
                                                            </div>
                                                        )}
                                                    </div>
                                                    <div className="space-y-1">
                                                        <label className="text-xs text-orange-400 ml-1">Precio sin IVA</label>
                                                        <div className="w-full bg-orange-500/10 border border-orange-500/40 rounded-lg px-3 py-2 text-orange-300 font-bold">{formatCurrency(sale)}</div>
                                                    </div>
                                                </div>
                                            </div>
                                        ) : (
                                            /* SERVICIO */
                                            <div className="space-y-4">
                                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                    <div className="space-y-1">
                                                        <label className="text-xs text-neutral-400 ml-1">Nombre del servicio (opcional)</label>
                                                        <input
                                                            {...register(`items.${index}.description` as const)}
                                                            className="w-full bg-neutral-900/80 border border-neutral-700 rounded-lg px-3 py-2 text-white placeholder-neutral-600 focus:outline-none focus:ring-1 focus:border-emerald-500 focus:ring-emerald-500 transition-all"
                                                            placeholder="Ej: Fabricación de estructura"
                                                        />
                                                    </div>
                                                    <div className="space-y-1">
                                                        <label className="text-xs text-neutral-400 ml-1">Conceptos / horas</label>
                                                        <button
                                                            type="button"
                                                            onClick={() => setServiceModalIndex(index)}
                                                            className={cn(
                                                                "w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border font-medium transition-colors",
                                                                concepts.length > 0
                                                                    ? "bg-emerald-500/10 border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/20"
                                                                    : "bg-neutral-900/80 border-neutral-700 text-neutral-300 hover:border-emerald-500"
                                                            )}
                                                        >
                                                            <Clock className="w-4 h-4" />
                                                            {concepts.length > 0 ? `${concepts.length} concepto${concepts.length > 1 ? "s" : ""}` : "Agregar conceptos"}
                                                        </button>
                                                        {errors.items?.[index]?.service_concepts && (
                                                            <p className="text-red-400 text-xs ml-1">{(errors.items[index]?.service_concepts as any)?.message || "Agrega al menos un concepto"}</p>
                                                        )}
                                                    </div>
                                                </div>
                                                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                                                    <div className="space-y-1">
                                                        <label className="text-xs text-neutral-400 ml-1">Cantidad</label>
                                                        <input type="number" step="any"
                                                            {...register(`items.${index}.quantity` as const, { valueAsNumber: true })}
                                                            className={cn("w-full bg-neutral-900/80 border rounded-lg px-3 py-2 text-white focus:outline-none focus:ring-1 transition-all",
                                                                errors.items?.[index]?.quantity ? "border-red-500 focus:border-red-500 focus:ring-red-500" : "border-neutral-700 focus:border-emerald-500 focus:ring-emerald-500")}
                                                        />
                                                        {errors.items?.[index]?.quantity && <p className="text-red-400 text-xs ml-1">{errors.items[index]?.quantity?.message as string}</p>}
                                                    </div>
                                                    <div className="space-y-1">
                                                        <label className="text-xs text-neutral-400 ml-1">Mi costo sin IVA</label>
                                                        <div className="w-full bg-neutral-900/40 border border-neutral-800 rounded-lg px-3 py-2 text-neutral-300 font-medium">{formatCurrency(amount)}</div>
                                                    </div>
                                                    <div className="space-y-1">
                                                        <label className="text-xs text-orange-400 ml-1">Utilidad %</label>
                                                        {marginMode === "specific" ? (
                                                            <input type="number" step="any"
                                                                {...register(`items.${index}.margin_pct` as const, { valueAsNumber: true })}
                                                                className="w-full bg-neutral-900/80 border border-orange-500/40 rounded-lg px-3 py-2 text-orange-300 focus:outline-none focus:ring-1 focus:border-orange-500 focus:ring-orange-500 transition-all"
                                                            />
                                                        ) : (
                                                            <div className="w-full bg-neutral-900/40 border border-neutral-800 rounded-lg px-3 py-2 text-neutral-500" title="Definida por la utilidad general">
                                                                {Number.isFinite(generalMargin) ? generalMargin : 0}%
                                                            </div>
                                                        )}
                                                    </div>
                                                    <div className="space-y-1">
                                                        <label className="text-xs text-orange-400 ml-1">Precio sin IVA</label>
                                                        <div className="w-full bg-orange-500/10 border border-orange-500/40 rounded-lg px-3 py-2 text-orange-300 font-bold">{formatCurrency(sale)}</div>
                                                    </div>
                                                </div>

                                                {concepts.length > 0 && (
                                                    <div className="flex flex-wrap gap-2 pt-1">
                                                        {concepts.map((c, ci) => (
                                                            <span key={ci} className="text-xs bg-neutral-800/70 border border-neutral-700 rounded-md px-2 py-1 text-neutral-300">
                                                                {c.concept}: {Number(c.hours) || 0} h × {formatCurrency(Number(c.rate) || 0)}
                                                            </span>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                            {typeof errors.items?.message === "string" && <p className="text-red-400 text-xs ml-1">{errors.items.message}</p>}
                            {/* Abajo de la última línea: para capturar muchas sin regresar hasta arriba. */}
                            <button
                                type="button"
                                onClick={() => append({ ...emptyProduct })}
                                className="w-full flex items-center justify-center gap-2 text-sm text-emerald-400 hover:text-emerald-300 font-medium bg-emerald-500/10 hover:bg-emerald-500/20 px-4 py-3 rounded-xl transition-colors border border-dashed border-emerald-500/40"
                            >
                                <Plus className="w-4 h-4" /> Agregar línea
                            </button>
                        </div>
                    </div>

                    {/* Comisionados */}
                    <CommissionersSection control={control} register={register} />

                    {isEditing && (
                        <label className="block space-y-2 text-neutral-300 bg-neutral-800/40 p-6 rounded-3xl border border-neutral-700/50">
                            <span className="text-sm font-medium">Motivo del cambio <span className="text-neutral-500 font-normal">(queda en el historial)</span></span>
                            <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2}
                                className="w-full bg-neutral-900/50 border border-neutral-700 rounded-xl px-4 py-3 text-white placeholder-neutral-500"
                                placeholder="Ej. el cliente pidió 5 piezas más / ajuste de precio del proveedor" />
                        </label>
                    )}

                    {/* Totals & Submit */}
                    <div className="flex flex-col md:flex-row justify-between items-end gap-6 bg-neutral-800/20 p-6 rounded-3xl border border-neutral-700/30">
                        <div className="w-full space-y-3 md:w-auto">
                            <button
                                type="submit"
                                disabled={isSubmitting || (isEditing && !canEdit)}
                                className="w-full md:w-auto bg-emerald-500 hover:bg-emerald-600 disabled:bg-emerald-500/50 text-white px-10 py-4 rounded-xl font-bold transition-all shadow-[0_0_15px_rgba(16,185,129,0.2)] hover:shadow-[0_0_20px_rgba(16,185,129,0.4)] flex items-center justify-center gap-2 text-lg"
                            >
                                {isSubmitting ? (
                                    <><RefreshCw className="w-5 h-5 animate-spin" /> Guardando...</>
                                ) : (
                                    <><Save className="w-5 h-5" /> {isEditing ? "Actualizar Cotización" : "Guardar Cotización"}</>
                                )}
                            </button>
                            {!isEditing && <IsicsaSubmitButton disabled={isSubmitting} />}
                        </div>

                        <div className="w-full md:w-80 space-y-3 bg-neutral-900/50 p-6 rounded-2xl border border-neutral-700/50">
                            <div className="flex justify-between items-center text-xs text-neutral-500">
                                <span>Tu costo total</span>
                                <span>{formatCurrency(costSubtotal)}</span>
                            </div>
                            <div className="flex justify-between items-center text-xs text-orange-400/80 font-medium pb-3 border-b border-neutral-700/50">
                                <span>Utilidad</span>
                                <span>{formatCurrency(profitTotal)}</span>
                            </div>
                            <div className="flex justify-between items-center text-sm text-neutral-400 font-medium">
                                <span>Subtotal (cliente)</span>
                                <span>{formatCurrency(subtotal)}</span>
                            </div>
                            <div className="flex justify-between items-center text-sm text-neutral-400 font-medium pb-3 border-b border-neutral-700/50">
                                <span>IVA (16%)</span>
                                <span>{formatCurrency(vatTotal)}</span>
                            </div>
                            <div className="flex justify-between items-end text-lg text-white font-bold pt-1">
                                <span>Total Neto</span>
                                <span className="text-emerald-400">{formatCurrency(total)}</span>
                            </div>
                        </div>
                    </div>
                </form>

                {isEditing && editId && <EditHistory rootTable="quotations" rootId={editId} title="Historial de cambios de la cotización" />}
            </div>

            {serviceModalIndex !== null && (
                <ServiceConceptsModal
                    initialConcepts={(watchItems?.[serviceModalIndex]?.service_concepts as ServiceConcept[]) || []}
                    onClose={() => setServiceModalIndex(null)}
                    onSave={(concepts) => {
                        setValue(`items.${serviceModalIndex}.service_concepts`, concepts, { shouldDirty: true, shouldValidate: true });
                        setServiceModalIndex(null);
                    }}
                />
            )}
        </div>
    );
}

export default function NewQuotationPage() {
    return (
        <Suspense
            fallback={
                <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center p-10 font-[family-name:var(--font-sans)]">
                    <RefreshCw className="w-8 h-8 animate-spin text-emerald-400" />
                </div>
            }
        >
            <QuotationForm />
        </Suspense>
    );
}
