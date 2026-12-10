/** Datos comunes de la emisión de la versión 1.0 de los documentos del SGC. */
import type { SupabaseClient } from '@supabase/supabase-js';
import { digitalTemplateContent } from '../../src/lib/documents/catalog';
import type { DigitalIssuance, DigitalTemplate } from '../../src/lib/documents/schema';

export const VERSION = '1.0';
export const ACTOR_USERNAME = 'ecastaneda';

export const ISSUANCE: DigitalIssuance = {
    preparedBy: { name: 'Jose Eduardo Castañeda Regalado', role: 'Control de Calidad e ISO' },
    reviewedBy: { name: 'Jose Eduardo Castañeda Regalado', role: 'Control de Calidad e ISO' },
    approvedBy: { name: 'Irving Alberto Cortez Peña', role: 'Director General' },
};

export const SITE = 'Joaquín Terrazas 2519, Col. Obrera, 31350 Chihuahua, Chih., México.';

export const SCOPE = 'Alcance del SGC: fabricación de piezas por maquinado CNC y convencional, estructuras y ensambles soldados, y ensamble y automatización de dispositivos y estaciones de trabajo industriales, conforme a los planos y especificaciones que el cliente proporciona y aprueba, desde la revisión de requisitos y la cotización hasta la entrega y la atención posterior.';

export const EXCLUSION_83 = 'No aplica: SMAA fabrica conforme a planos y especificaciones que el cliente proporciona y aprueba, y no determina las características del producto; el diseño y su aprobación son responsabilidad del cliente. Ingeniería interpreta esos planos y planifica la manufactura (8.1 y 8.5.1). Los productos propios de SMAA (presetter, sistemas de monitoreo de máquinas CNC y ERP) y los pedidos en los que SMAA tendría que diseñar el producto quedan fuera del alcance; Ventas los identifica en VTA-F-01 antes del compromiso. La exclusión no afecta la capacidad de SMAA de entregar productos conformes ni la satisfacción del cliente.';

/** Texto para lo que sólo la Dirección puede decidir; el documento queda en borrador. */
export const PENDING = 'Pendiente de definir por Dirección General.';

/** Emite una versión nueva de un documento con la misma RPC que la app. La versión anterior queda en el historial
 *  (document_versions) como obsoleta, y el número de versión sube (1.0 → 1.1 → 1.2…). Nunca se regresa al número
 *  anterior: cada cambio deja evidencia de la mejora (decisión del usuario, 10-dic-2026). La RPC deja el documento en
 *  borrador; aquí recupera el estado que se indique (por omisión, el que tenía), porque nada de esto estaba firmado. */
function stable(value: unknown): unknown {
    if (Array.isArray(value)) return value.map(stable);
    if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(k => [k, stable((value as Record<string, unknown>)[k])]));
    return value;
}
/** Compara plantillas sin importar el orden de las claves: la base (jsonb) reordena los objetos al guardarlos, así que
 *  comparar con JSON.stringify directo siempre «encuentra» cambios y emitiría versiones nuevas sin motivo. */
export const sameTemplate = (a: unknown, b: unknown) => JSON.stringify(stable(a)) === JSON.stringify(stable(b));

export async function issueNewVersion(db: SupabaseClient, doc: { id: string; folio: string; revision: number; status: string },
    template: DigitalTemplate, options: { actorName: string; summary: string; status?: string; content?: string; extra?: Record<string, unknown> }): Promise<{ version: string; revision: number }> {
    if (['obsolete', 'pending_obsolete', 'approved'].includes(doc.status) && !options.status) throw new Error(`${doc.folio} está ${doc.status}; indica el estado de la versión nueva.`);
    const { data, error } = await db.rpc('update_digital_document_content', {
        p_document_id: doc.id, p_expected_revision: doc.revision, p_template_schema: template,
        p_content: options.content ?? digitalTemplateContent(template), p_actor_name: options.actorName, p_change_summary: options.summary,
    });
    if (error) throw new Error(`${doc.folio}: ${error.message}`);
    const issued = data as { version: string; revision: number };
    const { error: updateError } = await db.from('documents').update({ status: options.status ?? doc.status, ...(options.extra || {}) })
        .eq('id', doc.id).eq('revision', issued.revision);
    if (updateError) throw new Error(`${doc.folio}: ${updateError.message}`);
    return issued;
}
