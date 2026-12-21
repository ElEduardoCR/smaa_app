import type { BaseSyntheticEvent } from "react";
import { FileSpreadsheet } from "lucide-react";

const ISICSA_SUBMIT = "generateIsicsa";

export default function IsicsaSubmitButton({ disabled }: { disabled: boolean }) {
    return (
        <button
            type="submit"
            name={ISICSA_SUBMIT}
            disabled={disabled}
            className="w-full rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-emerald-300 transition-colors hover:bg-emerald-500/20 disabled:opacity-50"
        >
            <span className="flex items-center justify-center gap-2 font-semibold">
                <FileSpreadsheet className="h-5 w-5" /> Generar plantilla ISICSA
            </span>
            <span className="mt-1 block text-xs text-neutral-300">Guarda la cotización y descarga el Excel</span>
        </button>
    );
}

// Ambos botones usan el mismo envío validado. Guardar normalmente o con Enter
// no genera un Excel, incluso después de un intento con errores de validación.
export async function downloadIfIsicsaRequested(id: string, event?: BaseSyntheticEvent) {
    const submitter = (event?.nativeEvent as SubmitEvent | undefined)?.submitter;
    if (submitter?.getAttribute("name") !== ISICSA_SUBMIT) return;

    try {
        const { downloadIsicsaQuotation } = await import("@/lib/isicsa/download");
        await downloadIsicsaQuotation(id);
    } catch (error) {
        console.error("Error al descargar la plantilla ISICSA", error);
        alert("Se guardó la cotización, pero no se pudo descargar el Excel. Vuelve a intentarlo desde Ventas con el botón ISICSA.");
    }
}
