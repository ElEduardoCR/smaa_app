import 'server-only';
import { timingSafeEqual } from 'crypto';

/**
 * ¿La petición trae `Authorization: Bearer <CRON_SECRET>`? Es el encabezado
 * que manda Vercel Cron. Sin CRON_SECRET configurado, nunca pasa.
 */
export function hasCronSecret(req: Request): boolean {
    const secret = process.env.CRON_SECRET;
    if (!secret) return false;
    const expected = Buffer.from(`Bearer ${secret}`);
    const received = Buffer.from(req.headers.get('authorization') ?? '');
    return received.length === expected.length && timingSafeEqual(received, expected);
}
