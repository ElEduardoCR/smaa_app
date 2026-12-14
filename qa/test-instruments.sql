-- Ejecutar en la base local recién migrada. No conserva los datos de prueba.
BEGIN;
INSERT INTO public.employees (id, username, full_name, password_hash)
VALUES ('27276623-4554-48de-9401-98bdf153fd1e','qa_instrumentos','QA Calidad','no-login');

SET LOCAL ROLE service_role;
DO $$
DECLARE
    d date := (now() AT TIME ZONE 'America/Chihuahua')::date;
    actor uuid := '27276623-4554-48de-9401-98bdf153fd1e';
    first_alert bigint;
BEGIN
    ASSERT NOT has_table_privilege('anon','quality_instruments','SELECT');
    ASSERT NOT has_table_privilege('authenticated','quality_instrument_status','SELECT');
    ASSERT NOT has_table_privilege('service_role','instrument_calibrations','UPDATE');
    ASSERT NOT has_function_privilege('authenticated','smaa_generate_instrument_alerts()','EXECUTE');
    ASSERT (SELECT count(*) = 45 FROM quality_instrument_status WHERE verified_on = '2026-12-14'
        AND calibrated_on IS NULL AND state = 'pending' AND next_due_on IS NULL);
    ASSERT (SELECT count(*) = 45 FROM quality_instruments WHERE id ~ '^(CMT|VER|MIC)-26-0(0[1-9]|1[0-5])$');

    INSERT INTO quality_instruments (id, first_due_on, alert_days) VALUES ('VER-26-016',d+8,7);
    ASSERT (SELECT state = 'planned' FROM quality_instrument_status WHERE id = 'VER-26-016');
    PERFORM smaa_generate_instrument_alerts();
    ASSERT NOT EXISTS (SELECT FROM notifications WHERE entity_table = 'quality_instruments');

    UPDATE quality_instruments SET first_due_on = d+7 WHERE id = 'VER-26-016';
    PERFORM smaa_generate_instrument_alerts();
    SELECT id INTO STRICT first_alert FROM notifications WHERE event = 'calibration.soon'
        AND module_code = 'quality' AND link = '/quality/instruments/VER-26-016';
    PERFORM smaa_generate_instrument_alerts();
    UPDATE notification_jobs SET last_run_at = now() - interval '1 day' WHERE job = 'instruments';
    PERFORM smaa_generate_instrument_alerts();
    ASSERT (SELECT count(*) = 1 AND min(id) = first_alert FROM notifications WHERE entity_table = 'quality_instruments');

    INSERT INTO instrument_calibrations (instrument_id, calibrated_on, passed, due_on, provider, created_by, created_by_name)
    VALUES ('VER-26-016',d-70,true,d+30,'QA',actor,'QA'),
           ('MIC-26-001',d-80,true,d,'QA',actor,'QA'),
           ('CMT-26-001',d-18,true,d-1,'QA',actor,'QA'),
           ('CMT-26-002',d-8,true,d+30,'QA',actor,'QA');
    PERFORM smaa_generate_instrument_alerts();
    ASSERT (SELECT state = 'current' AND days_left = 30 FROM quality_instrument_status WHERE id = 'VER-26-016');
    ASSERT (SELECT state = 'soon' FROM quality_instrument_status WHERE id = 'CMT-26-002');
    ASSERT (SELECT state = 'today' FROM quality_instrument_status WHERE id = 'MIC-26-001');
    ASSERT (SELECT state = 'overdue' AND days_left = -1 FROM quality_instrument_status WHERE id = 'CMT-26-001');
    ASSERT (SELECT count(DISTINCT event) = 3 FROM notifications WHERE entity_table = 'quality_instruments');
    ASSERT NOT EXISTS (SELECT FROM notifications WHERE id = first_alert);

    INSERT INTO instrument_calibrations (instrument_id, calibrated_on, passed, due_on, provider, created_by, created_by_name)
    VALUES ('CMT-26-001',d-30,true,d+120,'QA',actor,'QA'),
           ('MIC-26-001',d,false,NULL,'QA',actor,'QA'),
           ('CMT-26-002',d,true,d+365,'QA',actor,'QA');
    PERFORM smaa_generate_instrument_alerts();
    ASSERT (SELECT state = 'failed' AND next_due_on IS NULL FROM quality_instrument_status WHERE id = 'MIC-26-001');
    ASSERT (SELECT state = 'overdue' FROM quality_instrument_status WHERE id = 'CMT-26-001');
    ASSERT (SELECT state = 'current' FROM quality_instrument_status WHERE id = 'CMT-26-002');
    ASSERT (SELECT count(*) = 1 FROM notifications WHERE entity_table = 'quality_instruments');
    ASSERT (SELECT count(*) = 2 FROM audit_log WHERE root_table = 'quality_instruments' AND root_id = 'CMT-26-001');
END;
$$;
ROLLBACK;
