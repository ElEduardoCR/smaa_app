"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { loadSgcAnalyticsAction } from "@/app/actions/analytics";
import { downloadAnalyticsXlsx } from "@/lib/analytics/exportXlsx";
import type { PeriodKey, SgcAnalytics } from "@/lib/analytics/sgc";
import { AnalyticsView } from "./AnalyticsView";

const REFRESH_MS = 60_000;

export default function AnalyticsClient() {
    const [data, setData] = useState<SgcAnalytics | null>(null);
    const [year, setYear] = useState<number | undefined>(undefined);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [downloading, setDownloading] = useState(false);
    const [reloadKey, setReloadKey] = useState(0);
    const busy = useRef(false);

    // Cada cambio de año o recarga vuelve a calcular todo en el servidor con los datos vigentes.
    useEffect(() => {
        let active = true;
        busy.current = true;
        loadSgcAnalyticsAction(year).then((result) => {
            busy.current = false;
            if (!active) return;
            setLoading(false);
            if (result.ok) { setData(result.data); setError(null); } else setError(result.error);
        });
        return () => { active = false; };
    }, [year, reloadKey]);

    const reload = useCallback((quiet = false) => {
        if (busy.current) return;
        if (!quiet) setLoading(true);
        setReloadKey((key) => key + 1);
    }, []);

    // Se recalcula sola cada minuto y al volver a la pestaña.
    useEffect(() => {
        const tick = () => { if (document.visibilityState === "visible") reload(true); };
        const timer = window.setInterval(tick, REFRESH_MS);
        window.addEventListener("focus", tick);
        return () => { window.clearInterval(timer); window.removeEventListener("focus", tick); };
    }, [reload]);

    const download = async (period: PeriodKey) => {
        if (!data) return;
        setDownloading(true);
        try { await downloadAnalyticsXlsx(data, period); } catch (e) { setError(e instanceof Error ? e.message : "No se pudo generar el archivo."); }
        setDownloading(false);
    };

    return (
        <AnalyticsView data={data} loading={loading} error={error} downloading={downloading}
            onRefresh={() => reload()} onYear={(value) => { setLoading(true); setYear(value); }} onDownload={(period) => void download(period)} />
    );
}
