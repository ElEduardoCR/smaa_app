// Lee modelos STEP/IGES con OpenCascade (occt-import-js 0.0.23) fuera del hilo
// de la pantalla: la lectura es WebAssembly síncrono y con un modelo grande
// congelaba la página varios segundos. `occt-import-js.js` y su `.wasm` están
// copiados en /public desde node_modules/occt-import-js/dist (misma versión).
//
// Mensajes: entra { url, format: 'step' | 'iges' }; sale primero
// { stage: 'parsing', bytes } y al final { positions, normals, indices,
// triangles } (búferes transferidos, todas las mallas en una sola) o { error }.
importScripts('/occt-import-js.js');

self.onmessage = async (event) => {
    const { url, format } = event.data || {};
    try {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`No se pudo descargar el modelo (HTTP ${response.status}).`);
        const buffer = new Uint8Array(await response.arrayBuffer());
        self.postMessage({ stage: 'parsing', bytes: buffer.byteLength });

        const occt = await occtimportjs({
            locateFile: (path) => (path.endsWith('.wasm') ? '/occt-import-js.wasm' : path),
        });
        const result = format === 'iges' ? occt.ReadIgesFile(buffer, null) : occt.ReadStepFile(buffer, null);
        if (!result || result.success === false) throw new Error('OpenCascade no pudo leer el archivo.');

        const meshes = (result.meshes || []).filter((m) => m.attributes?.position?.array && m.index?.array);
        if (meshes.length === 0) throw new Error('El archivo no trae geometría que se pueda mostrar.');

        let vertexCount = 0;
        let indexCount = 0;
        let allNormals = true;
        for (const m of meshes) {
            vertexCount += m.attributes.position.array.length / 3;
            indexCount += m.index.array.length;
            if (!m.attributes.normal?.array) allNormals = false;
        }

        // Una sola malla: un draw call en lugar de cientos en ensambles grandes.
        const positions = new Float32Array(vertexCount * 3);
        const normals = allNormals ? new Float32Array(vertexCount * 3) : null;
        const indices = new Uint32Array(indexCount);
        let vOffset = 0;
        let iOffset = 0;
        for (const m of meshes) {
            const pos = m.attributes.position.array;
            positions.set(pos, vOffset * 3);
            if (normals) normals.set(m.attributes.normal.array, vOffset * 3);
            const idx = m.index.array;
            for (let i = 0; i < idx.length; i++) indices[iOffset + i] = idx[i] + vOffset;
            vOffset += pos.length / 3;
            iOffset += idx.length;
        }

        const transfer = [positions.buffer, indices.buffer];
        if (normals) transfer.push(normals.buffer);
        self.postMessage({ positions, normals, indices, triangles: indexCount / 3 }, transfer);
    } catch (error) {
        self.postMessage({ error: (error && error.message) || String(error) });
    }
};
