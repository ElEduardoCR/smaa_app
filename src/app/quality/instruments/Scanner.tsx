'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { basePath, normalize, serialPattern } from '@/lib/instruments/catalog';
import { Dialog } from './shared';

export default function Scanner({ ids, onClose }: { ids: string[]; onClose: () => void }) {
    const router = useRouter();
    const video = useRef<HTMLVideoElement>(null);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    useEffect(() => {
        let disposed = false;
        let stream: MediaStream | undefined;
        let timer: ReturnType<typeof setTimeout>;
        const stop = () => stream?.getTracks().forEach(track => track.stop());
        async function start() {
            if (!navigator.mediaDevices?.getUserMedia) throw new Error();
            const { default: decode } = await import('jsqr');
            if (disposed) return;
            stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
            if (disposed) return stop();
            const camera = video.current!;
            camera.srcObject = stream;
            await camera.play();
            const canvas = document.createElement('canvas');
            const context = canvas.getContext('2d', { willReadFrequently: true })!;
            function scan() {
                if (disposed) return;
                if (camera.readyState >= 2 && camera.videoWidth && camera.videoHeight) {
                    const ratio = Math.min(1, 960 / Math.max(camera.videoWidth, camera.videoHeight));
                    canvas.width = Math.round(camera.videoWidth * ratio);
                    canvas.height = Math.round(camera.videoHeight * ratio);
                    context.drawImage(camera, 0, 0, canvas.width, canvas.height);
                    const frame = context.getImageData(0, 0, canvas.width, canvas.height);
                    const result = decode(frame.data, frame.width, frame.height, { inversionAttempts: 'dontInvert' });
                    if (result) {
                        const id = normalize(result.data);
                        if (ids.includes(id)) {
                            stop();
                            router.push(`${basePath}/${id}`);
                            return;
                        }
                        setNotice(serialPattern.test(id) ? `La serie ${id} no está en el inventario.` : 'Este QR no corresponde a un instrumento.');
                    }
                }
                timer = setTimeout(() => {
                    try { scan(); } catch {
                        stop();
                        setError('Se interrumpió la lectura. Abre de nuevo la cámara o busca la serie.');
                    }
                }, 180);
            }
            scan();
        }
        start().catch(() => {
            stop();
            if (!disposed) setError('No se pudo abrir la cámara. Revisa el permiso del navegador o escribe la serie en el buscador.');
        });
        return () => { disposed = true; clearTimeout(timer); stop(); };
    }, [ids, router]);

    return <Dialog title="Escanear QR" onClose={onClose}>
        {error ? <p role="alert" className="text-sm text-red-300">{error}</p> : <>
            <video ref={video} muted playsInline className="max-h-[55dvh] w-full rounded-xl bg-black object-contain" />
            <p role="status" className="mt-3 text-sm">{notice || 'Centra el QR de una sola etiqueta en la cámara.'}</p>
        </>}
    </Dialog>;
}
