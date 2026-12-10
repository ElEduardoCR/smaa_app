"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { listControlledDocumentsAction } from '@/app/actions/documentAccess';
import { listCatalogEntriesAction, type CatalogEntry } from '@/app/actions/digitalDocuments';
import { CATALOG_CATEGORIES, documentCategories, recordCategories, type CatalogCategory } from '@/lib/documents/catalogCategories';
import {
    ArrowLeft, FileText, Plus, RefreshCw, Eye, Search, Filter, BookOpen
} from "lucide-react";
import clsx from "clsx";
import { twMerge } from "tailwind-merge";

function cn(...inputs: (string | undefined | null | false)[]) {
    return twMerge(clsx(inputs));
}

type Document = {
    id: string; folio: string; title: string; version: string;
    status: string; effective_date: string | null; next_review_date: string | null;
    created_at: string; updated_at: string;
    type?: { code: string; name: string; prefix: string };
    area: string | null; priority_order: number; digital_kind: string | null; source_key: string | null;
};

const STATUS_STYLES: Record<string, string> = {
    draft: "bg-neutral-500/10 text-neutral-300 border-neutral-500/30",
    in_review: "bg-amber-500/10 text-amber-300 border-amber-500/30",
    approved: "bg-emerald-500/10 text-emerald-300 border-emerald-500/30",
    obsolete: "bg-rose-500/10 text-rose-300 border-rose-500/30",
    pending_obsolete: "bg-violet-500/10 text-violet-300 border-violet-500/30",
    finalized: "bg-sky-500/10 text-sky-300 border-sky-500/30",
};
const STATUS_LABEL: Record<string, string> = {
    draft: "Borrador", in_review: "En revisión", approved: "Vigente",
    obsolete: "Obsoleto", pending_obsolete: "Por obsolescer", finalized: "Finalizado",
};

/** Un renglón del catálogo: documento controlado o registro (captura de un formato). */
type Row =
    | { kind: 'doc'; key: string; doc: Document; categories: CatalogCategory[] }
    | { kind: 'record'; key: string; entry: CatalogEntry; form: Document | undefined; categories: CatalogCategory[] };
type CategoryFilter = 'all' | CatalogCategory;
const CATEGORY_KEYS = new Set<string>(CATALOG_CATEGORIES.map(c => c.key));
const displayDate = (value: string | null) => value ? new Date(value).toLocaleDateString() : "—";

export default function DocumentsIndex({ canCreate }: { canCreate: boolean }) {
    const [docs, setDocs] = useState<Document[]>([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState("");
    const [filterType, setFilterType] = useState("all");
    const [filterStatus, setFilterStatus] = useState("all");
    const [filterArea, setFilterArea] = useState("all");
    const [category, setCategory] = useState<CategoryFilter>("all");
    const [entries, setEntries] = useState<CatalogEntry[]>([]);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);

    const load = async () => {
        setLoading(true);
        setErrorMessage(null);
        try {
            const [documents, records] = await Promise.all([listControlledDocumentsAction(), listCatalogEntriesAction()]);
            setDocs(documents);
            setEntries(records);
        } catch { setErrorMessage('No se pudo cargar el catálogo. Usa Actualizar para intentarlo nuevamente.'); }
        finally { setLoading(false); }
    };
    useEffect(() => {
        // La categoría se guarda en la dirección (?categoria=minutas) para poder compartir el enlace.
        const initial = new URLSearchParams(window.location.search).get('categoria');
        if (initial && CATEGORY_KEYS.has(initial)) setCategory(initial as CatalogCategory);
        load();
    }, []);
    const chooseCategory = (next: CategoryFilter) => {
        setCategory(next);
        const url = new URL(window.location.href);
        if (next === 'all') url.searchParams.delete('categoria'); else url.searchParams.set('categoria', next);
        window.history.replaceState(null, '', url);
    };

    const rows = useMemo<Row[]>(() => {
        const byId = new Map(docs.map(d => [d.id, d]));
        return [
            ...docs.map(doc => ({ kind: 'doc' as const, key: doc.id, doc, categories: documentCategories(doc) })),
            ...entries.map(entry => {
                const form = byId.get(entry.document_id);
                return { kind: 'record' as const, key: entry.id, entry, form, categories: recordCategories(form?.folio || entry.folio.split('/')[0]) };
            }),
        ];
    }, [docs, entries]);

    // Búsqueda, área, tipo y estatus; la categoría se aplica aparte para poder contar cada una.
    const matching = rows.filter(row => {
        const doc = row.kind === 'doc' ? row.doc : row.form;
        const status = row.kind === 'doc' ? row.doc.status : row.entry.status;
        if (filterType !== "all" && doc?.type?.code !== filterType) return false;
        if (filterStatus !== "all" && status !== filterStatus) return false;
        if (filterArea !== "all" && doc?.area !== filterArea) return false;
        if (search) {
            const s = search.toLowerCase();
            const text = row.kind === 'doc'
                ? [row.doc.title, row.doc.folio, row.doc.type?.name, row.doc.area]
                : [row.entry.folio, row.entry.summary, row.entry.created_by_name, row.form?.title, row.form?.folio, row.form?.area];
            return text.some(value => (value || "").toLowerCase().includes(s));
        }
        return true;
    });
    const counts = new Map<CatalogCategory, number>();
    for (const row of matching) for (const c of row.categories) counts.set(c, (counts.get(c) || 0) + 1);
    const filtered = category === 'all' ? matching : matching.filter(row => row.categories.includes(category));

    const types = Array.from(new Set(docs.map(d => d.type?.code).filter(Boolean))) as string[];
    const areas = Array.from(new Set(docs.map(d => d.area).filter(Boolean))) as string[];
    const kindLabel: Record<string, string> = { form: 'Formato digital', document: 'Documento', process_map: 'Mapa de proceso', presentation: 'Presentación', register: 'Registro maestro' };

    return (
        <div className="min-h-screen bg-[#0a0a0a] text-neutral-200 p-3 sm:p-6 md:p-8 lg:p-10 font-[family-name:var(--font-sans)]">
            <div className="app-page-wide space-y-6">
                <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-neutral-800/40 p-6 rounded-3xl border border-neutral-700/50 backdrop-blur-sm">
                    <div className="flex items-center gap-4">
                        <Link href="/" className="p-3 bg-neutral-800 hover:bg-neutral-700 rounded-xl transition-colors text-neutral-400 hover:text-white border border-neutral-700">
                            <ArrowLeft className="w-5 h-5" />
                        </Link>
                        <div>
                            <h1 className="text-3xl font-bold text-white flex items-center gap-3">
                                <BookOpen className="w-8 h-8 text-violet-400" />
                                Control de Documentos
                            </h1>
                            <p className="text-neutral-400 text-sm mt-1">SMAA S.A. de C.V. · {docs.length} documentos y formatos · {entries.length} registros · Ordenados por importancia y proceso.</p>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        <button onClick={load} className="p-2 text-neutral-400 hover:text-white hover:bg-neutral-700 rounded-lg transition-colors flex items-center gap-2 text-sm" disabled={loading}>
                            <RefreshCw className={cn("w-4 h-4", loading && "animate-spin text-violet-400")} /> Actualizar
                        </button>
                        <Link href="/documents/requests" className="flex items-center justify-center gap-2 bg-neutral-800 hover:bg-neutral-700 text-white px-4 py-3 rounded-xl font-medium transition-all border border-neutral-700">
                            <FileText className="w-4 h-4" /> Requisiciones
                        </Link>
                        {canCreate ? <Link href="/documents/new" className="flex items-center justify-center gap-2 bg-violet-500 hover:bg-violet-600 text-white px-5 py-3 rounded-xl font-medium transition-all">
                            <Plus className="w-5 h-5" /> Nuevo documento
                        </Link> : null}
                    </div>
                </header>

                {errorMessage ? <p role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-300">{errorMessage}</p> : null}

                <div className="flex flex-col md:flex-row gap-3">
                    <div className="relative flex-1">
                        <Search className="w-4 h-4 absolute left-3 top-3.5 text-neutral-500" />
                        <input
                            aria-label="Buscar documentos"
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                            placeholder="Buscar por folio, título o tipo…"
                            className="w-full pl-9 pr-3 py-2.5 bg-neutral-900/50 border border-neutral-700 rounded-lg text-white text-sm focus:outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20"
                        />
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                        <Filter className="w-4 h-4 text-neutral-500" />
                        <select aria-label="Área" value={filterArea} onChange={e => setFilterArea(e.target.value)} className="min-h-11 bg-neutral-900/50 border border-neutral-700 rounded-lg px-3 py-1.5 text-white text-sm"><option value="all">Todas las áreas</option>{areas.map(area => <option key={area}>{area}</option>)}</select>
                        <select aria-label="Tipo de documento" value={filterType} onChange={e => setFilterType(e.target.value)} className="min-h-11 bg-neutral-900/50 border border-neutral-700 rounded-lg px-3 py-1.5 text-white text-sm focus:outline-none focus:border-violet-500">
                            <option value="all">Todos los tipos</option>
                            {types.map(t => <option key={t} value={t}>{t}</option>)}
                        </select>
                        <select aria-label="Estado" value={filterStatus} onChange={e => setFilterStatus(e.target.value)} className="min-h-11 bg-neutral-900/50 border border-neutral-700 rounded-lg px-3 py-1.5 text-white text-sm focus:outline-none focus:border-violet-500">
                            <option value="all">Todos los estatus</option>
                            <option value="draft">Borrador</option>
                            <option value="in_review">En revisión</option>
                            <option value="approved">Vigente</option>
                            <option value="pending_obsolete">Por obsolescer</option>
                            <option value="obsolete">Obsoleto</option>
                            <option value="finalized">Finalizado (registros)</option>
                        </select>
                    </div>
                </div>

                <nav aria-label="Categorías del catálogo" className="flex flex-wrap items-center gap-2">
                    <button type="button" aria-pressed={category === 'all'} onClick={() => chooseCategory('all')} className={cn("min-h-10 rounded-full border px-4 py-1.5 text-sm transition-colors", category === 'all' ? "border-violet-400 bg-violet-500/20 text-white" : "border-neutral-700 bg-neutral-900/50 text-neutral-300 hover:border-neutral-500")}>
                        Todo <span className="ml-1 text-xs text-neutral-400">{matching.length}</span>
                    </button>
                    {CATALOG_CATEGORIES.map((c, index) => (
                        <span key={c.key} className="contents">
                            {index === 5 ? <span aria-hidden className="mx-1 h-6 w-px bg-neutral-700" /> : null}
                            <button type="button" title={c.hint} aria-pressed={category === c.key} onClick={() => chooseCategory(c.key)} className={cn("min-h-10 rounded-full border px-4 py-1.5 text-sm transition-colors", category === c.key ? "border-violet-400 bg-violet-500/20 text-white" : "border-neutral-700 bg-neutral-900/50 text-neutral-300 hover:border-neutral-500")}>
                                {c.label} <span className="ml-1 text-xs text-neutral-400">{counts.get(c.key) || 0}</span>
                            </button>
                        </span>
                    ))}
                </nav>
                {category !== 'all' ? <p className="-mt-3 text-sm text-neutral-400">{CATALOG_CATEGORIES.find(c => c.key === category)?.hint}</p> : null}

                <div className="bg-neutral-800/40 border border-neutral-700/50 rounded-3xl overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                            <thead className="bg-neutral-900/50 text-neutral-400 uppercase text-xs font-semibold tracking-wider">
                                <tr>
                                    <th className="px-4 py-3 rounded-tl-xl whitespace-nowrap">Folio</th>
                                    <th className="px-4 py-3 whitespace-nowrap">Tipo</th>
                                    <th className="px-4 py-3 min-w-[14rem]">Título</th>
                                    <th className="px-4 py-3 whitespace-nowrap">Versión</th>
                                    <th className="px-4 py-3 hidden md:table-cell">Vigencia</th>
                                    <th className="px-4 py-3 hidden lg:table-cell">Próx. revisión</th>
                                    <th className="px-4 py-3 whitespace-nowrap">Estatus</th>
                                    <th className="px-4 py-3 rounded-tr-xl text-right whitespace-nowrap">Acciones</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-neutral-700/50">
                                {loading ? (
                                    <tr><td colSpan={8} className="px-6 py-12 text-center text-neutral-400"><RefreshCw className="w-6 h-6 animate-spin mx-auto mb-3 text-violet-500" /> Cargando…</td></tr>
                                ) : filtered.length === 0 ? (
                                    <tr><td colSpan={8} className="px-6 py-12 text-center text-neutral-400">
                                        <FileText className="w-10 h-10 mx-auto mb-3 opacity-40" />
                                        <p className="text-lg text-neutral-300 font-medium">{rows.length ? "Nada coincide con los filtros" : "No hay documentos"}</p>
                                        <p className="text-sm mt-1">{rows.length ? "Cambia la categoría, la búsqueda o los filtros." : "Crea el primero con el botón de arriba."}</p>
                                    </td></tr>
                                ) : filtered.map(row => row.kind === 'doc' ? (
                                    <tr key={row.key} className="hover:bg-neutral-800/80 transition-colors group">
                                        <td className="px-4 py-3 whitespace-nowrap">
                                            <span className="font-mono font-medium text-violet-300 bg-violet-500/10 px-2.5 py-1 rounded-md border border-violet-500/20">
                                                {row.doc.folio}
                                            </span>
                                        </td>
                                        <td className="px-4 py-3 text-xs text-neutral-300 min-w-[9rem]">
                                            <div>{row.categories.includes('instrucciones') ? 'Instrucción de trabajo' : kindLabel[row.doc.digital_kind || ''] || row.doc.type?.name || "—"}</div>
                                            <div className="text-xs text-neutral-400">{row.doc.area || row.doc.type?.code}</div>
                                        </td>
                                        <td className="px-4 py-3 text-neutral-200 min-w-[14rem]">{row.doc.title}</td>
                                        <td className="px-4 py-3 text-neutral-300 font-mono whitespace-nowrap">v{row.doc.version}</td>
                                        <td className="px-4 py-3 text-neutral-400 text-xs hidden md:table-cell whitespace-nowrap">{displayDate(row.doc.effective_date)}</td>
                                        <td className="px-4 py-3 text-neutral-400 text-xs hidden lg:table-cell whitespace-nowrap">{displayDate(row.doc.next_review_date)}</td>
                                        <td className="px-4 py-3 whitespace-nowrap">
                                            <span className={cn("px-2.5 py-1 rounded-full text-xs font-semibold border", STATUS_STYLES[row.doc.status])}>
                                                {STATUS_LABEL[row.doc.status] || row.doc.status}
                                            </span>
                                        </td>
                                        <td className="px-4 py-3 text-right whitespace-nowrap">
                                            <Link href={`/documents/${row.doc.id}`} className="inline-flex items-center gap-1.5 text-xs font-medium text-violet-400 hover:text-violet-300 bg-violet-500/10 hover:bg-violet-500/20 px-3 py-1.5 rounded-lg border border-violet-500/20">
                                                <Eye className="w-3.5 h-3.5" /> Ver
                                            </Link>
                                        </td>
                                    </tr>
                                ) : (
                                    <tr key={row.key} className="hover:bg-neutral-800/80 transition-colors group">
                                        <td className="px-4 py-3 whitespace-nowrap">
                                            <span className="font-mono font-medium text-sky-300 bg-sky-500/10 px-2.5 py-1 rounded-md border border-sky-500/20">
                                                {row.entry.folio}
                                            </span>
                                        </td>
                                        <td className="px-4 py-3 text-xs text-neutral-300 min-w-[9rem]">
                                            <div>{row.categories.includes('minutas') ? 'Minuta / asistencia' : 'Registro'}</div>
                                            <div className="text-xs text-neutral-400">{row.form?.area || row.form?.folio}</div>
                                        </td>
                                        <td className="px-4 py-3 text-neutral-200 min-w-[14rem]">
                                            {row.form?.title || 'Formato'}
                                            {row.entry.summary ? <div className="mt-0.5 text-xs text-neutral-400">{row.entry.summary}</div> : null}
                                            <div className="mt-0.5 text-xs text-neutral-400">{row.entry.created_by_name} · actualizado {displayDate(row.entry.updated_at)}</div>
                                        </td>
                                        <td className="px-4 py-3 text-neutral-300 font-mono whitespace-nowrap">rev. {row.entry.revision}</td>
                                        <td className="px-4 py-3 text-neutral-400 text-xs hidden md:table-cell whitespace-nowrap">—</td>
                                        <td className="px-4 py-3 text-neutral-400 text-xs hidden lg:table-cell whitespace-nowrap">—</td>
                                        <td className="px-4 py-3 whitespace-nowrap">
                                            <span className={cn("px-2.5 py-1 rounded-full text-xs font-semibold border", STATUS_STYLES[row.entry.status])}>
                                                {STATUS_LABEL[row.entry.status] || row.entry.status}
                                            </span>
                                        </td>
                                        <td className="px-4 py-3 text-right whitespace-nowrap">
                                            <Link href={`/documents/${row.entry.document_id}?entry=${row.entry.id}`} className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-300 hover:text-sky-200 bg-sky-500/10 hover:bg-sky-500/20 px-3 py-1.5 rounded-lg border border-sky-500/20">
                                                <Eye className="w-3.5 h-3.5" /> Abrir
                                            </Link>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        </div>
    );
}
