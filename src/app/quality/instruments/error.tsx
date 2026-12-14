'use client';

import Link from 'next/link';

export default function InstrumentError({ reset }: { reset: () => void }) {
    return (
        <div role="alert" className="m-6 space-y-4 rounded-2xl bg-neutral-800 p-6 text-neutral-200">
            <h1 className="text-xl font-semibold">No se pudieron cargar los instrumentos de medición</h1>
            <button className="mr-5 text-orange-300" onClick={reset}>Reintentar</button>
            <Link className="text-neutral-300" href="/quality">Volver a Calidad</Link>
        </div>
    );
}
