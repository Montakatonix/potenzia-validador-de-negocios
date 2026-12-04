// Estado de un proyecto en disco: lee sus archivos, calcula la nota global y guarda proyecto.json.
// El cálculo está en nucleo/estado.mjs (lo comparte el panel publicado).
// Lo usan proyecto.mjs (comandos), panel.mjs (panel visual) y nube.mjs (sincronización).
import { join } from 'node:path';
import { DIR_PROYECTOS, fechaLocal, leerJsonSiExiste, escribirJson, ultimaModificacion, leerArchivosProyecto } from './lib.mjs';
import { analizarArchivos, metaProyecto } from './nucleo/estado.mjs';

export { DATOS, normalizarSemaforo, semaforoDesdeNota, nombreDesdeIdea, sugerirVeredicto, calcularNota } from './nucleo/estado.mjs';

export function analizar(slug) {
  const dir = join(DIR_PROYECTOS, slug);
  const meta = leerJsonSiExiste(join(dir, 'proyecto.json')) || {};
  const archivos = leerArchivosProyecto(slug);
  return { ...analizarArchivos(slug, archivos, meta), dir, archivos };
}

export function guardarMeta(a, n) {
  const meta = metaProyecto(a, n, fechaLocal(ultimaModificacion(a.slug) || Date.now()));
  escribirJson(join(a.dir, 'proyecto.json'), meta);
  return meta;
}
