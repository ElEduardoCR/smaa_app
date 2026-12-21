import { supabase } from "@/lib/supabase";
import { buildIsicsaWorkbook, type IsicsaQuotation } from "./workbook";

export async function downloadIsicsaQuotation(id: string) {
    // Volver a leer por id permite exportar la última edición y sus extras.
    // Se seleccionan exclusivamente los datos de cara al cliente.
    const [template, { data, error }] = await Promise.all([
        fetch("/templates/isicsa.xlsx"),
        supabase.from("quotations")
            .select(`
                quotation_number, title, created_at, seller, delivery_time, delivery_date, terms_conditions, subtotal,
                client:clients(business_name, phone, email, payment_days, requires_advance, advance_pct),
                items:quotation_items(description, extra_note, quantity, item_type, unit_price, line_total)
            `)
            .eq("id", id)
            .order("position", { referencedTable: "items", ascending: true, nullsFirst: false })
            .order("id", { referencedTable: "items" })
            .single()
            .overrideTypes<IsicsaQuotation, { merge: false }>(),
    ]);
    if (error || !data) throw new Error("No se pudo consultar la cotización. Actualiza Ventas e intenta de nuevo.");
    if (!template.ok) throw new Error("No se pudo descargar la plantilla de ISICSA.");

    const bytes = buildIsicsaWorkbook(new Uint8Array(await template.arrayBuffer()), data);
    const file = new Blob([new Uint8Array(bytes)], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const link = document.createElement("a");
    const name = [data.quotation_number, data.title].filter(Boolean).join(" ").replace(/[\\/:*?"<>|]/g, "-");
    link.download = `ISICSA ${name.slice(0, 100).trim()}.xlsx`;
    link.href = URL.createObjectURL(file);
    document.body.appendChild(link);
    try {
        link.click();
    } finally {
        link.remove();
        setTimeout(() => URL.revokeObjectURL(link.href), 30_000);
    }
}
