import { Zip, ZipDeflate, ZipPassThrough } from "fflate";

export type ZipSource = {
    name: string;
    url: string;
    /** Fecha que llevará el archivo dentro del ZIP. */
    date?: string | null;
};

export type ZipProgress = { done: number; total: number; current: string };

export type ZipResult = { added: number; failed: string[] };

// Formatos que ya vienen comprimidos: se guardan tal cual, comprimirlos otra vez
// sólo gasta tiempo. Lo demás (STEP, IGES, DXF, texto…) sí se reduce bastante.
const ALREADY_COMPRESSED = /\.(pdf|jpe?g|png|gif|webp|heic|heif|avif|zip|rar|7z|gz|tgz|bz2|xz|mp4|mov|m4v|webm|mp3|m4a|docx|xlsx|pptx|odt|ods|dwg|3mf|f3d|f3z)$/i;

// Se comprime en trozos y se cede el hilo entre ellos para que la pantalla no
// se congele con un STEP de 100 MB.
const CHUNK = 1024 * 1024;
const yieldToBrowser = () => new Promise<void>((r) => setTimeout(r, 0));

function cleanName(name: string): string {
    const base = (name || "").split(/[\\/]/).pop() || "";
    const cleaned = base.replace(/[\u0000-\u001f<>:"|?*]/g, "_").trim();
    return cleaned || "archivo";
}

function uniqueName(name: string, used: Set<string>): string {
    let candidate = name;
    const dot = name.lastIndexOf(".");
    const stem = dot > 0 ? name.slice(0, dot) : name;
    const ext = dot > 0 ? name.slice(dot) : "";
    for (let i = 2; used.has(candidate.toLowerCase()); i++) candidate = `${stem} (${i})${ext}`;
    used.add(candidate.toLowerCase());
    return candidate;
}

function zipDate(date?: string | null): number | undefined {
    if (!date) return undefined;
    const t = new Date(date);
    // El formato ZIP sólo acepta fechas entre 1980 y 2099.
    const y = t.getFullYear();
    return Number.isNaN(t.getTime()) || y < 1980 || y > 2099 ? undefined : t.getTime();
}

/**
 * Descarga varios archivos (URLs públicas) y los entrega al navegador en un
 * solo ZIP. Los que no se puedan bajar se omiten y se regresan en `failed`.
 */
export async function downloadFilesAsZip(
    files: ZipSource[],
    zipName: string,
    onProgress?: (p: ZipProgress) => void,
): Promise<ZipResult> {
    const parts: Uint8Array[] = [];
    const state: { error: Error | null } = { error: null };
    let finish!: () => void;
    let fail!: (e: Error) => void;
    const finished = new Promise<void>((resolve, reject) => { finish = resolve; fail = reject; });
    finished.catch(() => { /* se revisa con state.error */ });

    const zip = new Zip((err, chunk, final) => {
        if (err) { state.error = err; fail(err); return; }
        parts.push(chunk);
        if (final) finish();
    });

    const used = new Set<string>();
    const failed: string[] = [];
    let added = 0;

    for (let i = 0; i < files.length; i++) {
        const f = files[i];
        onProgress?.({ done: i, total: files.length, current: f.name });
        let data: Uint8Array;
        try {
            const res = await fetch(f.url, { cache: "no-store" });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            data = new Uint8Array(await res.arrayBuffer());
        } catch {
            failed.push(f.name);
            continue;
        }
        if (state.error) break;

        const name = uniqueName(cleanName(f.name), used);
        const entry = ALREADY_COMPRESSED.test(name) ? new ZipPassThrough(name) : new ZipDeflate(name, { level: 6 });
        const mtime = zipDate(f.date);
        if (mtime !== undefined) entry.mtime = mtime;
        zip.add(entry);

        if (data.length === 0) {
            entry.push(data, true);
        } else {
            for (let off = 0; off < data.length; off += CHUNK) {
                const end = Math.min(off + CHUNK, data.length);
                entry.push(data.subarray(off, end), end === data.length);
                if (end < data.length) await yieldToBrowser();
            }
        }
        added++;
        await yieldToBrowser();
    }

    if (state.error) throw state.error;
    if (added === 0) {
        zip.terminate();
        return { added, failed };
    }

    zip.end();
    await finished;
    onProgress?.({ done: files.length, total: files.length, current: "" });

    const blob = new Blob(parts as BlobPart[], { type: "application/zip" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = zipName.toLowerCase().endsWith(".zip") ? zipName : `${zipName}.zip`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    // Safari necesita que el enlace siga vivo un momento después del clic.
    setTimeout(() => URL.revokeObjectURL(url), 60_000);

    return { added, failed };
}
