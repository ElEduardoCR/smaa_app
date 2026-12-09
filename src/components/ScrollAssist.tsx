"use client";

// ===========================================================================
// Ayuda global para tablas y paneles más anchos que la pantalla.
//
// Se monta una sola vez en el AppShell y funciona con cualquier contenedor con
// desplazamiento horizontal (`overflow-x-auto`, `overflow-auto`, …), sin tocar
// las pantallas:
//
// - Barra horizontal fija: si la barra nativa del contenedor queda fuera de la
//   vista (tabla larga), aparece una barra con ◀ ▶ pegada al borde inferior de
//   la parte visible. Se arrastra, se pica en el riel, o se usa la rueda del
//   ratón encima de ella.
// - Clic con la rueda (botón central) sobre la tabla: modo de
//   autodesplazamiento como el de Windows, también en Mac. Mantener y mover, o
//   picar una vez, mover y volver a picar (o Esc) para salir.
// - Rueda horizontal / Shift + rueda: las resuelve el navegador.
// ===========================================================================

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Move } from "lucide-react";

const CANDIDATES = ".overflow-x-auto, .overflow-auto, .overflow-x-scroll, .overflow-scroll, [data-scroll-x]";
const BAR_H = 36;
// Lo que ocupan relleno, botones y separaciones de la barra (ver .scroll-assist-* en globals.css)
// más el borde del riel: 2×6 + 2×28 + 2×8 + 2.
const BAR_CHROME = 86;
// Desbordes menores (bordes, redondeos) no cuentan.
const MIN_OVERFLOW = 8;

type Bar = { left: number; top: number; width: number; scrollLeft: number; max: number; ratio: number };

function scrollsX(el: Element): el is HTMLElement {
    if (!(el instanceof HTMLElement) || el.dataset.scrollAssist === "off") return false;
    if (el.scrollWidth - el.clientWidth <= MIN_OVERFLOW) return false;
    const ox = getComputedStyle(el).overflowX;
    return ox === "auto" || ox === "scroll";
}

/** Parte de `el` que de verdad se ve: recortada por la ventana y por los ancestros con overflow. */
function visibleRect(el: HTMLElement) {
    const r = el.getBoundingClientRect();
    let top = Math.max(r.top, 0);
    let bottom = Math.min(r.bottom, window.innerHeight);
    let left = Math.max(r.left, 0);
    let right = Math.min(r.right, document.documentElement.clientWidth);
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        const cs = getComputedStyle(p);
        if (cs.overflowX === "visible" && cs.overflowY === "visible") continue;
        const pr = p.getBoundingClientRect();
        top = Math.max(top, pr.top);
        bottom = Math.min(bottom, pr.top + p.clientTop + p.clientHeight);
        left = Math.max(left, pr.left);
        right = Math.min(right, pr.right);
    }
    return { top, bottom, left, right, elBottom: r.bottom };
}

function horizontalScrollerFrom(start: EventTarget | null): HTMLElement | null {
    for (let el = start instanceof Element ? start : null; el && el !== document.body; el = el.parentElement) {
        if (scrollsX(el)) return el;
    }
    return null;
}

function verticalScrollerFrom(start: HTMLElement): HTMLElement {
    for (let el = start.parentElement; el && el !== document.body; el = el.parentElement) {
        if (el.scrollHeight - el.clientHeight > MIN_OVERFLOW) {
            const oy = getComputedStyle(el).overflowY;
            if (oy === "auto" || oy === "scroll") return el;
        }
    }
    return (document.scrollingElement as HTMLElement) || document.documentElement;
}

/** px por cuadro según la distancia al punto donde se picó (zona muerta de 10 px). */
function speed(delta: number) {
    const a = Math.abs(delta) - 10;
    if (a <= 0) return 0;
    return Math.sign(delta) * Math.min(80, a / 8 + (a * a) / 2000);
}

export default function ScrollAssist() {
    const [bar, setBar] = useState<Bar | null>(null);
    const [origin, setOrigin] = useState<{ x: number; y: number } | null>(null);
    const target = useRef<HTMLElement | null>(null);
    const barRef = useRef<HTMLDivElement>(null);
    const trackRef = useRef<HTMLDivElement>(null);
    const lastKey = useRef("");

    // --- Barra fija --------------------------------------------------------
    const measure = useCallback(() => {
        let best: { el: HTMLElement; area: number; v: ReturnType<typeof visibleRect> } | null = null;
        if (window.matchMedia("(pointer: fine)").matches) {
            for (const el of document.querySelectorAll(CANDIDATES)) {
                if (!scrollsX(el) || barRef.current?.contains(el)) continue;
                const v = visibleRect(el);
                const h = v.bottom - v.top, w = v.right - v.left;
                // La barra nativa (borde inferior del contenedor) ya está a la vista.
                if (v.elBottom <= v.bottom + 1) continue;
                if (h < 110 || w < 200) continue;
                // Algo lo tapa (un modal encima): no mostrar.
                const probe = document.elementFromPoint((v.left + v.right) / 2, v.top + Math.min(h / 2, 80));
                if (probe && !el.contains(probe) && !barRef.current?.contains(probe)) continue;
                if (!best || h * w > best.area) best = { el, area: h * w, v };
            }
        }
        if (!best) {
            target.current = null;
            if (lastKey.current !== "") { lastKey.current = ""; setBar(null); }
            return;
        }
        const { el, v } = best;
        target.current = el;
        const next: Bar = {
            left: Math.round(v.left),
            top: Math.round(v.bottom - BAR_H),
            width: Math.round(v.right - v.left),
            scrollLeft: el.scrollLeft,
            max: el.scrollWidth - el.clientWidth,
            ratio: el.clientWidth / el.scrollWidth,
        };
        const key = `${next.left}|${next.top}|${next.width}|${Math.round(next.scrollLeft)}|${next.max}`;
        if (key !== lastKey.current) { lastKey.current = key; setBar(next); }
    }, []);

    useEffect(() => {
        let raf = 0;
        const schedule = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; measure(); }); };
        window.addEventListener("scroll", schedule, { capture: true, passive: true });
        window.addEventListener("resize", schedule);
        const mo = new MutationObserver(schedule);
        mo.observe(document.body, { childList: true, subtree: true });
        // Respaldo para cambios de tamaño que no disparan nada (imágenes, fuentes).
        const timer = window.setInterval(() => { if (!document.hidden) schedule(); }, 1000);
        schedule();
        return () => {
            cancelAnimationFrame(raf);
            window.removeEventListener("scroll", schedule, { capture: true });
            window.removeEventListener("resize", schedule);
            mo.disconnect();
            window.clearInterval(timer);
        };
    }, [measure]);

    const scrollByPage = (dir: -1 | 1) => {
        const el = target.current;
        if (el) el.scrollBy({ left: dir * el.clientWidth * 0.6, behavior: "smooth" });
    };

    // Rueda vertical encima de la barra → desplazamiento horizontal.
    useEffect(() => {
        const node = barRef.current;
        if (!node) return;
        const onWheel = (e: WheelEvent) => {
            const el = target.current;
            if (!el) return;
            e.preventDefault();
            const unit = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? el.clientWidth : 1;
            el.scrollLeft += (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * unit;
        };
        node.addEventListener("wheel", onWheel, { passive: false });
        return () => node.removeEventListener("wheel", onWheel);
    }, [bar !== null]); // eslint-disable-line react-hooks/exhaustive-deps

    const trackWidth = bar ? Math.max(0, bar.width - BAR_CHROME) : 0;
    const thumbWidth = bar ? Math.max(48, trackWidth * bar.ratio) : 0;
    const thumbLeft = bar && bar.max > 0 ? (trackWidth - thumbWidth) * (bar.scrollLeft / bar.max) : 0;

    const onThumbDown = (e: React.PointerEvent<HTMLDivElement>) => {
        const el = target.current;
        if (!el || !bar || e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        const startX = e.clientX, startLeft = el.scrollLeft;
        const perPx = bar.max / Math.max(1, trackWidth - thumbWidth);
        const node = e.currentTarget;
        node.setPointerCapture(e.pointerId);
        const move = (ev: PointerEvent) => { el.scrollLeft = startLeft + (ev.clientX - startX) * perPx; };
        const up = () => {
            node.removeEventListener("pointermove", move);
            node.removeEventListener("pointerup", up);
            node.removeEventListener("pointercancel", up);
        };
        node.addEventListener("pointermove", move);
        node.addEventListener("pointerup", up);
        node.addEventListener("pointercancel", up);
    };

    const onTrackDown = (e: React.PointerEvent<HTMLDivElement>) => {
        if (e.button !== 0 || !trackRef.current) return;
        const x = e.clientX - trackRef.current.getBoundingClientRect().left;
        scrollByPage(x < thumbLeft ? -1 : 1);
    };

    // --- Clic con la rueda: autodesplazamiento -------------------------------
    useEffect(() => {
        type Auto = { x0: number; y0: number; x: number; y: number; h: HTMLElement; v: HTMLElement; t0: number; moved: boolean; raf: number };
        let auto: Auto | null = null;
        let swallowClick = false;

        const stop = () => {
            if (!auto) return;
            cancelAnimationFrame(auto.raf);
            auto = null;
            document.documentElement.classList.remove("scroll-assist-panning");
            setOrigin(null);
        };
        const tick = () => {
            if (!auto) return;
            const vx = speed(auto.x - auto.x0), vy = speed(auto.y - auto.y0);
            if (vx) auto.h.scrollLeft += vx;
            if (vy) {
                if (auto.v === document.scrollingElement || auto.v === document.documentElement) window.scrollBy(0, vy);
                else auto.v.scrollTop += vy;
            }
            auto.raf = requestAnimationFrame(tick);
        };
        const onDown = (e: MouseEvent) => {
            if (auto) {
                // Cualquier clic termina el modo y no se pasa a la página.
                e.preventDefault();
                e.stopPropagation();
                swallowClick = e.button === 0;
                stop();
                return;
            }
            if (e.button !== 1) return;
            const el = e.target as Element | null;
            // En enlaces el clic central abre pestaña nueva: no estorbar.
            if (!el || el.closest("a[href], input, textarea, select, [contenteditable='true']")) return;
            const h = barRef.current?.contains(el) ? target.current : horizontalScrollerFrom(el);
            if (!h) return;
            e.preventDefault();
            auto = { x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, h, v: verticalScrollerFrom(h), t0: Date.now(), moved: false, raf: 0 };
            document.documentElement.classList.add("scroll-assist-panning");
            setOrigin({ x: e.clientX, y: e.clientY });
            auto.raf = requestAnimationFrame(tick);
        };
        const onMove = (e: MouseEvent) => {
            if (!auto) return;
            auto.x = e.clientX;
            auto.y = e.clientY;
            if (Math.abs(auto.x - auto.x0) > 12 || Math.abs(auto.y - auto.y0) > 12) auto.moved = true;
        };
        const onUp = (e: MouseEvent) => {
            if (!auto || e.button !== 1) return;
            e.preventDefault();
            // Mantener y soltar = termina. Picar y soltar rápido = se queda activo.
            if (auto.moved || Date.now() - auto.t0 > 450) stop();
        };
        const onClick = (e: MouseEvent) => {
            if (!swallowClick) return;
            swallowClick = false;
            e.preventDefault();
            e.stopPropagation();
        };
        const onAux = (e: MouseEvent) => { if (e.button === 1 && document.documentElement.classList.contains("scroll-assist-panning")) e.preventDefault(); };
        const onKey = (e: KeyboardEvent) => { if (auto && e.key === "Escape") stop(); };

        document.addEventListener("mousedown", onDown, true);
        document.addEventListener("mousemove", onMove, true);
        document.addEventListener("mouseup", onUp, true);
        document.addEventListener("click", onClick, true);
        document.addEventListener("auxclick", onAux, true);
        document.addEventListener("keydown", onKey, true);
        window.addEventListener("wheel", stop, { passive: true });
        window.addEventListener("blur", stop);
        return () => {
            stop();
            document.removeEventListener("mousedown", onDown, true);
            document.removeEventListener("mousemove", onMove, true);
            document.removeEventListener("mouseup", onUp, true);
            document.removeEventListener("click", onClick, true);
            document.removeEventListener("auxclick", onAux, true);
            document.removeEventListener("keydown", onKey, true);
            window.removeEventListener("wheel", stop);
            window.removeEventListener("blur", stop);
        };
    }, []);

    return <>
        {bar && <div
            ref={barRef}
            className="scroll-assist-bar"
            style={{ left: bar.left, top: bar.top, width: bar.width, height: BAR_H }}
            title="Más columnas a los lados: usa las flechas, arrastra la barra, gira la rueda aquí encima o haz clic con la rueda sobre la tabla"
        >
            <button type="button" className="scroll-assist-btn" aria-label="Desplazar a la izquierda"
                disabled={bar.scrollLeft <= 0} onClick={() => scrollByPage(-1)}>
                <ChevronLeft />
            </button>
            <div ref={trackRef} className="scroll-assist-track" onPointerDown={onTrackDown}>
                <div className="scroll-assist-thumb" style={{ width: thumbWidth, transform: `translateX(${thumbLeft}px)` }}
                    onPointerDown={onThumbDown} />
            </div>
            <button type="button" className="scroll-assist-btn" aria-label="Desplazar a la derecha"
                disabled={bar.scrollLeft >= bar.max - 1} onClick={() => scrollByPage(1)}>
                <ChevronRight />
            </button>
        </div>}
        {origin && <div className="scroll-assist-origin" style={{ left: origin.x, top: origin.y }} aria-hidden="true"><Move /></div>}
    </>;
}
