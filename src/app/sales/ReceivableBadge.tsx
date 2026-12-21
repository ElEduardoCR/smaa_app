import React from "react";
import { CheckCircle, AlertCircle } from "lucide-react";

type Receivable = { is_active: boolean; status: string };
// El índice único de quotation_id es parcial y PostgREST puede devolver una lista.
export type ReceivableLink = Receivable | Receivable[] | null;

export default function ReceivableBadge({ receivable }: { receivable?: ReceivableLink }) {
    if (receivable === undefined) return <span className="text-xs text-amber-300">Sin verificar</span>;
    const invoice = Array.isArray(receivable) ? receivable[0] : receivable;
    if (!invoice) return <span className="text-xs text-neutral-400">Sin enviar</span>;

    const inactive = !invoice.is_active || invoice.status === "cancelled";
    const Icon = inactive ? AlertCircle : CheckCircle;
    const color = inactive
        ? "border-amber-500/20 bg-amber-500/10 text-amber-300"
        : "border-emerald-500/20 bg-emerald-500/10 text-emerald-300";
    return (
        <span className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs font-medium ${color}`}>
            <Icon aria-hidden="true" className="h-3.5 w-3.5" />
            Enviada a CxC{inactive && (invoice.status === "cancelled" ? " · cancelada" : " · inactiva")}
        </span>
    );
}
