'use client';

import { useRef, useState } from 'react';
import { Download } from 'lucide-react';
import { labelDate, typeOf } from '@/lib/instruments/catalog';
import { labelQr } from '@/lib/instruments/qr';
import { InstrumentIcon } from './shared';

export default function Label({ serial, verified }: { serial: string; verified: string | null }) {
    const svg = useRef<SVGSVGElement>(null);
    const [error, setError] = useState(false);
    const type = typeOf(serial);
    const qr = labelQr(serial);
    let squares = '';
    for (let r = 0; r < 21; r++) {
        for (let c = 0; c < 21; c++) {
            if (qr.isDark(r, c)) squares += `M${c} ${r}h1v1h-1z`;
        }
    }
    async function download() {
        setError(false);
        try {
            const image = new Image();
            image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg.current!));
            await image.decode();
            const canvas = document.createElement('canvas');
            canvas.width = 1050;
            canvas.height = 480;
            canvas.getContext('2d')!.drawImage(image, 0, 0, 1050, 480);
            const { jsPDF } = await import('jspdf');
            const pdf = new jsPDF({ orientation: 'landscape', unit: 'in', format: 'letter', compress: true });
            pdf.addImage(canvas, 'PNG', 1.125, 0.65, 1.75, 0.8);
            pdf.setLineWidth(0.003);
            pdf.setDrawColor(162, 170, 178);
            pdf.rect(1.125, 0.65, 1.75, 0.8);
            pdf.save(`${serial}.pdf`);
        } catch {
            setError(true);
        }
    }
    return <div className="w-full max-w-sm">
        <svg ref={svg} width="525" height="240" viewBox="0 0 525 240"
            className="h-auto w-full border border-neutral-700" role="img" aria-label={`Etiqueta de ${serial}`}
            fontFamily="'DIN Alternate', 'Arial Narrow', Arial, sans-serif" fontWeight="bold" fill="#000">
            <rect width="525" height="240" fill="#fff" />
            <rect x="19" y="17" width="330" height="62" fill={type.color} />
            <svg x="28" y="24" width="66" height="49.5" color="#fff"><InstrumentIcon id={serial} /></svg>
            <text x="103" y="62" fill="#fff" fontSize="34" textLength={serial.startsWith('VER') ? 117 : 234} lengthAdjust="spacingAndGlyphs">{type.name.toUpperCase()}</text>
            <text x="184" y="146" fontSize="65" textAnchor="middle" textLength="320" lengthAdjust="spacingAndGlyphs">{serial}</text>
            <path d="M19 164H349" stroke="#9DA6AF" strokeWidth="1.7" />
            <text x="19" y="214" fontSize="29" fill="#29313A" textLength="134" lengthAdjust="spacingAndGlyphs">Verificación</text>
            <text x="349" y="214" fontSize="35" textAnchor="end" textLength={verified ? 171 : undefined} lengthAdjust="spacingAndGlyphs">{labelDate(verified)}</text>
            <path transform="translate(373 57) scale(6)" fill="#000" d={squares} />
        </svg>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <button className="flex items-center gap-1.5 font-semibold text-orange-300 hover:underline" onClick={download}><Download size={15} /> Etiqueta PDF</button>
            <span className="text-neutral-400">1.750 × 0.800″ · Imprimir al 100 %</span>
        </div>
        {error && <p role="alert" className="mt-2 text-sm text-red-300">No se pudo generar la etiqueta.</p>}
    </div>;
}
