import qrCode from 'qrcode-generator';
import originals from './printed-qr.json';
import { serialPattern } from './catalog';

// Igual que la hoja original: QR versión 1, nivel Q, serie alfanumérica sin URL.
export function labelQr(serial: string) {
    if (!serialPattern.test(serial)) throw new Error('Serie de instrumento inválida.');
    // El generador puede escoger otra máscara igualmente válida. Para una
    // reimpresión idéntica conservamos las 21 filas de bits del PDF original.
    const rows = originals[serial as keyof typeof originals];
    if (rows) return {
        getModuleCount: () => rows.length,
        isDark: (r: number, c: number) => Boolean(rows[r] & (1 << (20 - c))),
    };
    const qr = qrCode(1, 'Q');
    qr.addData(serial, 'Alphanumeric');
    qr.make();
    return qr;
}
