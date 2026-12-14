import assert from 'node:assert/strict';
import jsQR from 'jsqr';
import { addMonths, dateText, dueText, labelDate, nextSerial, normalize, prefixes, serialPattern } from '../src/lib/instruments/catalog';
import { labelQr } from '../src/lib/instruments/qr';
import { calibrationSchema, instrumentSchema } from '../src/lib/instruments/validation';
import { todayIso } from '../src/lib/rac/tracking';

const ids = prefixes.flatMap(prefix =>
    Array.from({ length: 15 }, (_, i) => `${prefix}-26-${String(i + 1).padStart(3, '0')}`));
assert.equal(new Set(ids).size, 45);
for (const prefix of prefixes) {
    assert.equal(nextSerial(ids, prefix, '2026'), prefix + '-26-016');
    assert.equal(nextSerial(ids, prefix, '2027'), prefix + '-27-001');
    assert.equal(nextSerial([prefix + '-26-999'], prefix, '2026'), '');
}

for (const id of [...ids, 'CMT-26-016', 'VER-27-001', 'MIC-27-009']) {
    const code = labelQr(id);
    assert.equal(code.getModuleCount(), 21);
    const size = 174; // 21 módulos y cuatro de margen a cada lado, 6 px por módulo.
    const img = new Uint8ClampedArray(size * size * 4).fill(255);
    for (let y = 24; y < size - 24; y++) for (let x = 24; x < size - 24; x++) {
        if (code.isDark(Math.floor(y / 6) - 4, Math.floor(x / 6) - 4)) {
            const start = (y * size + x) * 4;
            img.fill(0, start, start + 3);
        }
    }
    assert.equal(jsQR(img, size, size)?.data, id);
}
assert.equal(normalize(' ver-26-002\r\n'), 'VER-26-002');
assert.equal(normalize('Micrómetro'), 'MICROMETRO');
for (const bad of ['VER-26-000', 'M-26-101', 'https://example.org', 'MIC-26-1', 'AAA-26-012']) {
    assert.equal(serialPattern.test(bad), false);
    assert.throws(() => labelQr(bad));
}

const today = '2026-12-14';
assert.equal(todayIso(new Date('2026-12-14T05:59:59Z')), '2026-12-13');
assert.equal(todayIso(new Date('2026-12-14T06:00:00Z')), today);
assert.equal(labelDate(today), '14 DIC 2026');
assert.equal(dateText(today), '14/12/2026');
assert.equal(addMonths('2024-02-29', 12), '2025-02-28');
assert.equal(addMonths('2027-08-31', 6), '2028-02-29');
assert.deepEqual([null, -2, 0, 1].map(dueText), ['', 'Hace 2 días', 'Hoy', 'En 1 día']);

const entry = { id: ids[0], verified_on: today, first_due_on: '', alert_days: '30', brand_model: '', factory_serial: '',
    measuring_range: '', resolution: '', location: '' };
const item = instrumentSchema(today);
assert.equal(item.parse(entry).first_due_on, null);
assert.equal(item.parse(entry).alert_days, 30);
for (const bad of [{ alert_days: 0 }, { alert_days: 366 }, { first_due_on: '2026-02-29' }, { verified_on: '2026-12-15' }]) {
    assert.equal(item.safeParse({ ...entry, ...bad }).success, false);
}

const calibration = calibrationSchema(today);
const valid = { instrument_id: ids[0], calibrated_on: today, due_on: '2027-12-14', passed: 'yes',
    provider: 'Laboratorio de prueba', certificate: 'CAL-1', notes: '' };
assert.equal(calibration.parse(valid).passed, true);
assert.equal(calibration.parse({ ...valid, passed: 'no', due_on: '' }).passed, false);
for (const bad of [{ provider: '  ' }, { passed: 'no' }, { calibrated_on: '2026-12-15' }, { due_on: '' },
    { due_on: today }, { due_on: '2026-12-13' }, { calibrated_on: '2026-11-31' }, { instrument_id: 'VER-26-000' }]) {
    assert.equal(calibration.safeParse({ ...valid, ...bad }).success, false);
}
console.log('OK · 45 QR, seriado, fechas de Chihuahua, validaciones de instrumentos y calibraciones.');
