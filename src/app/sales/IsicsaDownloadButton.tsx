import { useState } from "react";
import { FileSpreadsheet, RefreshCw } from "lucide-react";

export default function IsicsaDownloadButton({ id, compact = false }: { id: string; compact?: boolean }) {
    const [loading, setLoading] = useState(false);

    async function download() {
        setLoading(true);
        try {
            const { downloadIsicsaQuotation } = await import("@/lib/isicsa/download");
            await downloadIsicsaQuotation(id);
        } catch (error) {
            console.error("Error al generar la plantilla ISICSA", error);
            alert(error instanceof Error ? error.message : "No se pudo generar la plantilla ISICSA.");
        } finally {
            setLoading(false);
        }
    }

    return (
        <button
            type="button"
            title="Generar plantilla ISICSA"
            aria-label="Generar plantilla ISICSA"
            disabled={loading}
            onClick={event => { event.stopPropagation(); void download(); }}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-500/20 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-400 transition-colors hover:bg-emerald-500/20 hover:text-emerald-300 disabled:opacity-50"
        >
            {loading ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
            {compact ? "ISICSA" : "Generar plantilla ISICSA"}
        </button>
    );
}
