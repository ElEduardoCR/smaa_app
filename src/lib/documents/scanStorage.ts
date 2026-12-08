import 'server-only';
import { createHash, randomUUID } from 'node:crypto';
import { getServerSupabase } from '@/lib/supabaseServer';

// ===========================================================================
// Escaneos firmados de documentos controlados. Bucket PRIVADO: el navegador
// sube directo con una URL firmada de carga (los escaneos pasan de los 4.5 MB
// que acepta una función de Vercel) y sólo se abren con URLs de vida corta.
// ===========================================================================

export const SCAN_BUCKET = 'controlled-document-scans';
export const SCAN_MAX_BYTES = 25 * 1024 * 1024;
const TYPES = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png' } as const;
export type ScanContentType = keyof typeof TYPES;
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';

export function scanContentType(contentType: string, fileName: string): ScanContentType {
    const type = (contentType || '').toLowerCase().split(';')[0].trim();
    const normalized = type === 'image/jpg' || type === 'image/pjpeg' ? 'image/jpeg' : type;
    if (normalized in TYPES) return normalized as ScanContentType;
    // Algunos navegadores no informan el tipo de un PDF escaneado.
    if (!normalized && /\.pdf$/i.test(fileName)) return 'application/pdf';
    throw new Error('Sube el escaneo en PDF, JPG o PNG.');
}

export function isScanPath(documentId: string, path: string): boolean {
    return new RegExp(`^${documentId}/${UUID}\\.(pdf|jpg|png)$`).test(path) && path.startsWith(`${documentId}/`);
}

export async function createScanUploadUrl(documentId: string, contentType: ScanContentType, size: number) {
    if (!Number.isFinite(size) || size <= 0) throw new Error('El archivo está vacío.');
    if (size > SCAN_MAX_BYTES) throw new Error(`El archivo pesa ${(size / 1024 / 1024).toFixed(1)} MB y el máximo son 25 MB.`);
    const path = `${documentId}/${randomUUID()}.${TYPES[contentType]}`;
    const { data, error } = await getServerSupabase().storage.from(SCAN_BUCKET).createSignedUploadUrl(path);
    if (error || !data?.token) throw new Error('No se pudo preparar la carga del escaneo.');
    return { path, token: data.token };
}

/** Lee el archivo ya subido y confirma que su contenido es el tipo que dice ser. */
export async function inspectUploadedScan(path: string): Promise<{ contentType: ScanContentType; size: number; sha256: string }> {
    const { data, error } = await getServerSupabase().storage.from(SCAN_BUCKET).download(path);
    if (error || !data) throw new Error('No se encontró el archivo subido. Vuelve a seleccionarlo.');
    const bytes = Buffer.from(await data.arrayBuffer());
    if (!bytes.length) throw new Error('El archivo está vacío.');
    if (bytes.length > SCAN_MAX_BYTES) throw new Error('El escaneo excede 25 MB.');
    const extension = path.slice(path.lastIndexOf('.') + 1);
    const contentType: ScanContentType | null = bytes.subarray(0, 5).toString('latin1') === '%PDF-' ? 'application/pdf'
        : bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff ? 'image/jpeg'
        : bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a' ? 'image/png' : null;
    if (!contentType || TYPES[contentType] !== extension) throw new Error('El archivo no es un PDF, JPG o PNG válido.');
    return { contentType, size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
}

export async function removeUnregisteredScan(path: string) {
    const db = getServerSupabase();
    const { data, error } = await db.from('document_signed_scans').select('id').eq('storage_path', path).limit(1);
    // Nunca borrar evidencia que la base ya registró o que no se pudo comprobar.
    if (error || data?.length) return;
    await db.storage.from(SCAN_BUCKET).remove([path]);
}

export async function signScanUrl(path: string, fileName: string, download: boolean): Promise<string> {
    const { data, error } = await getServerSupabase().storage.from(SCAN_BUCKET)
        .createSignedUrl(path, 300, download ? { download: fileName } : undefined);
    if (error || !data?.signedUrl) throw new Error('No se pudo abrir el escaneo.');
    return data.signedUrl;
}
