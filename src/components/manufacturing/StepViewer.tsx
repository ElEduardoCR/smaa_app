"use client";

// Visor de modelos STEP / IGES.
//
// Lo que lo trababa antes: el archivo se leía con OpenCascade (WebAssembly
// síncrono) en el hilo de la pantalla, cada modelo se procesaba dos veces
// (y otra vez al tocar "auto-rotar" o "pantalla completa") y la escena se
// dibujaba sin parar con sombras, ambiente HDR descargado de internet y una
// malla por pieza. Ahora la lectura va en un Web Worker (/occt-worker.js) que
// junta todo en una sola malla, el resultado se guarda para reabrir al
// instante, y el lienzo sólo se redibuja cuando el usuario lo mueve.

import { useEffect, useMemo, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls, Grid } from "@react-three/drei";
import * as THREE from "three";
import { Maximize2, Minimize2, X, RefreshCw, Loader2, Cpu, Move3d } from "lucide-react";
import clsx from "clsx";

// Elementos de R3F como `any`: los tipos de R3F chocan con los de React 19.
const Mesh: any = "mesh";
const MeshStandardMaterial: any = "meshStandardMaterial";
const Color: any = "color";
const AmbientLight: any = "ambientLight";
const HemisphereLight: any = "hemisphereLight";
const DirectionalLight: any = "directionalLight";

type ParsedModel = {
    positions: Float32Array;
    normals: Float32Array | null;
    indices: Uint32Array;
    triangles: number;
    bytes: number;
};

// Modelos ya leídos en esta pestaña (los últimos tres).
const MODEL_CACHE = new Map<string, ParsedModel>();
const CACHE_LIMIT = 3;

function remember(url: string, model: ParsedModel) {
    MODEL_CACHE.delete(url);
    MODEL_CACHE.set(url, model);
    while (MODEL_CACHE.size > CACHE_LIMIT) {
        const oldest = MODEL_CACHE.keys().next().value;
        if (oldest === undefined) break;
        MODEL_CACHE.delete(oldest);
    }
}

function formatOf(url: string): "step" | "iges" {
    const path = url.split("?")[0].toLowerCase();
    return path.endsWith(".igs") || path.endsWith(".iges") ? "iges" : "step";
}

const megabytes = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(bytes < 10 * 1024 * 1024 ? 1 : 0)} MB`;

/** Lee el modelo en un Web Worker. Al cerrar el visor se cancela y se libera la memoria de OpenCascade. */
function useStepModel(fileUrl: string) {
    const [model, setModel] = useState<ParsedModel | null>(() => MODEL_CACHE.get(fileUrl) ?? null);
    const [stage, setStage] = useState<{ step: "downloading" | "parsing"; bytes: number }>({ step: "downloading", bytes: 0 });
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (MODEL_CACHE.has(fileUrl)) return;
        const worker = new Worker("/occt-worker.js");
        let bytes = 0;
        worker.onmessage = (event: MessageEvent) => {
            const data = event.data || {};
            if (data.stage) {
                bytes = data.bytes || 0;
                setStage({ step: data.stage, bytes });
                return;
            }
            worker.terminate();
            if (data.error) {
                setError(data.error);
                return;
            }
            const parsed: ParsedModel = { positions: data.positions, normals: data.normals, indices: data.indices, triangles: data.triangles, bytes };
            remember(fileUrl, parsed);
            setModel(parsed);
        };
        worker.onerror = (event: ErrorEvent) => {
            worker.terminate();
            setError(event.message || "No se pudo leer el modelo.");
        };
        worker.postMessage({ url: fileUrl, format: formatOf(fileUrl) });
        return () => worker.terminate();
    }, [fileUrl]);

    return { model, stage, error };
}

function useGeometry(model: ParsedModel | null) {
    const geometry = useMemo(() => {
        if (!model) return null;
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.BufferAttribute(model.positions, 3));
        if (model.normals) g.setAttribute("normal", new THREE.BufferAttribute(model.normals, 3));
        g.setIndex(new THREE.BufferAttribute(model.indices, 1));
        if (!model.normals) g.computeVertexNormals();
        g.computeBoundingBox();
        return g;
    }, [model]);
    useEffect(() => () => geometry?.dispose(), [geometry]);
    return geometry;
}

type Props = {
    fileUrl: string;
    fileName?: string;
    onClose?: () => void;
};

export default function StepViewer(props: Props) {
    // Otro archivo = otro visor: el estado no se arrastra entre modelos.
    return <StepViewerPanel key={props.fileUrl} {...props} />;
}

function StepViewerPanel({ fileUrl, fileName, onClose }: Props) {
    const { model, stage, error } = useStepModel(fileUrl);
    const geometry = useGeometry(model);
    const [autoRotate, setAutoRotate] = useState(false);
    const [isFullscreen, setIsFullscreen] = useState(false);

    const frame = useMemo(() => {
        const box = geometry?.boundingBox;
        if (!box) return null;
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());
        const radius = Math.max(size.length() / 2, 1e-3);
        const cell = Math.pow(10, Math.floor(Math.log10(radius / 2)));
        return { size, center, radius, cell };
    }, [geometry]);

    return (
        <div
            className={clsx(
                "flex flex-col bg-neutral-900/60 rounded-2xl border border-neutral-700/50 overflow-hidden",
                isFullscreen ? "fixed inset-4 z-50" : "h-full w-full"
            )}
        >
            {/* Toolbar */}
            <div className="flex items-center gap-2 px-3 py-2 bg-neutral-800/60 border-b border-neutral-700/50 text-sm">
                <Cpu className="w-4 h-4 text-cyan-400 flex-shrink-0" />
                <span className="text-neutral-200 truncate flex-1 font-medium" title={fileName || fileUrl}>
                    {fileName || "Modelo 3D"}
                </span>
                {model && (
                    <span className="text-[10px] text-neutral-500 hidden sm:inline">
                        {model.triangles.toLocaleString("es-MX")} triángulos{model.bytes ? ` · ${megabytes(model.bytes)}` : ""}
                    </span>
                )}
                <button
                    onClick={() => setAutoRotate((r) => !r)}
                    className={clsx(
                        "p-1.5 rounded-lg transition-colors",
                        autoRotate ? "bg-cyan-500/20 text-cyan-300" : "hover:bg-neutral-700 text-neutral-300"
                    )}
                    title="Auto-rotar"
                >
                    <RefreshCw className="w-4 h-4" />
                </button>
                <button
                    onClick={() => setIsFullscreen((f) => !f)}
                    className="p-1.5 rounded-lg hover:bg-neutral-700 text-neutral-300 transition-colors"
                    title="Pantalla completa"
                >
                    {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                </button>
                {onClose && (
                    <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-red-500/20 text-neutral-300 hover:text-red-400 transition-colors" title="Cerrar">
                        <X className="w-4 h-4" />
                    </button>
                )}
            </div>

            {/* Canvas */}
            <div className="relative flex-1 bg-gradient-to-br from-neutral-900 to-neutral-950 min-h-0">
                {(!geometry || error) && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-neutral-400 z-10 pointer-events-none">
                        {error ? (
                            <>
                                <X className="w-7 h-7 text-red-400 mb-2" />
                                <span className="text-xs text-red-300 max-w-md text-center px-4">{error}</span>
                            </>
                        ) : (
                            <>
                                <Loader2 className="w-7 h-7 animate-spin text-cyan-400 mb-2" />
                                <span className="text-xs">
                                    {stage.step === "downloading" ? "Descargando modelo…" : `Procesando geometría${stage.bytes ? ` (${megabytes(stage.bytes)})` : ""}…`}
                                </span>
                                <span className="text-[10px] text-neutral-500 mt-1">Puedes seguir usando la página mientras tanto.</span>
                            </>
                        )}
                    </div>
                )}
                {geometry && frame && !error && (
                    <>
                        <div className="absolute top-2 left-2 z-10 text-[10px] text-neutral-500 bg-neutral-900/70 backdrop-blur px-2 py-1 rounded-lg border border-neutral-700/50 pointer-events-none flex items-center gap-1">
                            <Move3d className="w-3 h-3" /> Arrastra para girar · rueda para zoom · clic derecho para mover
                        </div>
                        <Canvas
                            frameloop={autoRotate ? "always" : "demand"}
                            dpr={[1, 1.5]}
                            camera={{
                                position: [frame.radius * 1.9, frame.radius * 1.4, frame.radius * 1.9],
                                fov: 45,
                                near: frame.radius / 200,
                                far: frame.radius * 60,
                            }}
                            gl={{ antialias: true, powerPreference: "high-performance" }}
                        >
                            <Color attach="background" args={["#0a0a0a"]} />
                            <AmbientLight intensity={0.45} />
                            <HemisphereLight args={["#e2e8f0", "#1e293b", 0.7]} />
                            <DirectionalLight position={[frame.radius * 2, frame.radius * 3, frame.radius * 2]} intensity={1.1} />
                            <DirectionalLight position={[-frame.radius * 2, frame.radius, -frame.radius * 2]} intensity={0.35} color="#7dd3fc" />
                            {/* El modelo se dibuja centrado en el origen, que es adonde mira la cámara. */}
                            <Mesh geometry={geometry} position={[-frame.center.x, -frame.center.y, -frame.center.z]}>
                                <MeshStandardMaterial color="#cbd5e1" metalness={0.15} roughness={0.55} />
                            </Mesh>
                            <Grid
                                args={[frame.radius * 6, frame.radius * 6]}
                                cellSize={frame.cell}
                                cellThickness={0.5}
                                cellColor="#334155"
                                sectionSize={frame.cell * 5}
                                sectionThickness={1}
                                sectionColor="#475569"
                                fadeDistance={frame.radius * 8}
                                fadeStrength={1}
                                infiniteGrid
                                position={[0, -frame.size.y / 2 - frame.radius * 0.001, 0]}
                            />
                            <OrbitControls
                                makeDefault
                                enableDamping
                                dampingFactor={0.08}
                                rotateSpeed={0.8}
                                panSpeed={0.6}
                                screenSpacePanning
                                autoRotate={autoRotate}
                                autoRotateSpeed={1.2}
                                minDistance={frame.radius * 0.2}
                                maxDistance={frame.radius * 20}
                            />
                        </Canvas>
                    </>
                )}
            </div>
        </div>
    );
}
