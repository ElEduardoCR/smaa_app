-- La serie impresa es la llave estable y el contenido completo del QR.
BEGIN;

CREATE TABLE public.quality_instruments (
    id text PRIMARY KEY CHECK (id ~ '^(CMT|VER|MIC)-[0-9]{2}-[0-9]{3}$' AND right(id,3) <> '000'),
    verified_on date,
    first_due_on date,
    alert_days integer NOT NULL DEFAULT 30 CHECK (alert_days BETWEEN 1 AND 365),
    brand_model text,
    factory_serial text,
    measuring_range text,
    resolution text,
    location text,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.instrument_calibrations (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    instrument_id text NOT NULL REFERENCES public.quality_instruments(id),
    calibrated_on date NOT NULL CHECK (calibrated_on <= (now() AT TIME ZONE 'America/Chihuahua')::date),
    due_on date,
    passed boolean NOT NULL,
    provider text NOT NULL CHECK (length(trim(provider)) BETWEEN 1 AND 160),
    certificate text,
    notes text,
    created_by uuid NOT NULL REFERENCES public.employees(id),
    created_by_name text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    CHECK ((passed AND due_on IS NOT NULL AND due_on > calibrated_on)
        OR (NOT passed AND due_on IS NULL))
);
CREATE INDEX instrument_calibrations_latest ON public.instrument_calibrations(instrument_id, calibrated_on DESC, id DESC);

ALTER TABLE public.quality_instruments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.instrument_calibrations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.quality_instruments, public.instrument_calibrations FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON SEQUENCE public.instrument_calibrations_id_seq FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE (verified_on, first_due_on, alert_days, brand_model, factory_serial, measuring_range, resolution, location)
    ON public.quality_instruments TO service_role;
GRANT SELECT, INSERT ON public.instrument_calibrations TO service_role;
GRANT USAGE ON SEQUENCE public.instrument_calibrations_id_seq TO service_role;

-- Etiquetas_metrologia_2026-12-14.pdf. La verificación impresa no acredita una calibración.
INSERT INTO public.quality_instruments (id, verified_on)
SELECT prefix || '-26-' || lpad(n::text, 3, '0'), DATE '2026-12-14'
FROM unnest(ARRAY['CMT','VER','MIC']) AS prefix CROSS JOIN generate_series(1,15) AS n
ON CONFLICT (id) DO NOTHING;

SELECT public.smaa_attach_audit('quality_instruments', 'quality_instruments', 'id');
SELECT public.smaa_attach_audit('instrument_calibrations', 'quality_instruments', 'instrument_id');

-- Un criterio común para la pantalla y la campana. Una captura histórica no
-- sustituye a una calibración posterior. A igual fecha manda la última captura.
CREATE VIEW public.quality_instrument_status WITH (security_invoker = true) AS
WITH latest AS (
    SELECT i.*, c.calibrated_on, c.passed,
        CASE WHEN c.id IS NULL THEN i.first_due_on ELSE c.due_on END AS next_due_on
    FROM public.quality_instruments i
    LEFT JOIN LATERAL (
        SELECT id, calibrated_on, due_on, passed FROM public.instrument_calibrations
        WHERE instrument_id = i.id ORDER BY calibrated_on DESC, id DESC LIMIT 1
    ) c ON true
), calendar AS (
    SELECT *, next_due_on - (now() AT TIME ZONE 'America/Chihuahua')::date AS days_left FROM latest
)
SELECT *, CASE
    WHEN passed IS FALSE THEN 'failed'
    WHEN days_left IS NULL THEN 'pending'
    WHEN days_left < 0 THEN 'overdue'
    WHEN days_left = 0 THEN 'today'
    WHEN days_left <= alert_days THEN 'soon'
    WHEN calibrated_on IS NULL THEN 'planned'
    ELSE 'current'
END AS state FROM calendar;
REVOKE ALL ON public.quality_instrument_status FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.quality_instrument_status TO service_role;

-- Como los avisos de vehículos, se calculan al consultar la campana.
-- Recalcular tras una captura o al cambiar el día en Chihuahua.
INSERT INTO public.notification_jobs(job) VALUES ('instruments') ON CONFLICT (job) DO NOTHING;
CREATE FUNCTION public.smaa_invalidate_instrument_alerts() RETURNS trigger
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
    UPDATE public.notification_jobs SET last_run_at = '-infinity' WHERE job = 'instruments';
    RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.smaa_invalidate_instrument_alerts() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER refresh_instrument_dates AFTER INSERT OR UPDATE OF first_due_on, alert_days ON public.quality_instruments
    FOR EACH STATEMENT EXECUTE FUNCTION public.smaa_invalidate_instrument_alerts();
CREATE TRIGGER refresh_calibration_dates AFTER INSERT ON public.instrument_calibrations
    FOR EACH STATEMENT EXECUTE FUNCTION public.smaa_invalidate_instrument_alerts();

CREATE FUNCTION public.smaa_generate_instrument_alerts() RETURNS void
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
    UPDATE public.notification_jobs SET last_run_at = now()
    WHERE job = 'instruments' AND last_run_at < date_trunc('day', now(), 'America/Chihuahua');
    IF NOT FOUND THEN RETURN; END IF;

    -- Mantener un único aviso activo por equipo y no conservar un pendiente
    -- si ya cambió el vencimiento o el equipo salió de uso.
    DELETE FROM public.notifications n WHERE n.entity_table = 'quality_instruments'
        AND n.module_code = 'quality' AND n.event IN ('calibration.soon','calibration.today','calibration.overdue')
        AND NOT EXISTS (SELECT FROM public.quality_instrument_status s WHERE s.id = n.entity_id
            AND n.dedupe_key = concat_ws(':','calibration',s.id,s.next_due_on,s.state));

    INSERT INTO public.notifications(module_code, event, title, body, link, entity_table, entity_id, dedupe_key)
    SELECT 'quality', 'calibration.' || state,
        id || ' · ' || CASE state WHEN 'overdue' THEN 'Calibración vencida'
            WHEN 'today' THEN 'La calibración vence hoy' ELSE 'Calibración por vencer' END,
        CASE WHEN calibrated_on IS NULL THEN 'Primera calibración' ELSE 'Próxima calibración' END
            || ' · ' || to_char(next_due_on,'DD/MM/YYYY') || coalesce(' · ' || location,''),
        '/quality/instruments/' || id, 'quality_instruments', id,
        concat_ws(':','calibration',id,next_due_on,state)
    FROM public.quality_instrument_status WHERE state IN ('soon','today','overdue')
    ORDER BY days_left DESC, id
    ON CONFLICT (dedupe_key) DO NOTHING;
END;
$$;
REVOKE ALL ON FUNCTION public.smaa_generate_instrument_alerts() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.smaa_generate_instrument_alerts() TO service_role;
COMMIT;
