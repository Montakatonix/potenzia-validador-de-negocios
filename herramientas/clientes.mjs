#!/usr/bin/env node
// Clientes simulados: crea una muestra variada de personas, analiza sus respuestas
// (corrigiendo el optimismo) y estima qué precio aceptan.
// El cálculo está en nucleo/clientes.mjs (lo comparte el panel publicado).
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DIR_PROYECTOS, ErrorValidador, fallo, leerJson, leerJsonSiExiste, escribirJson, escribirTexto, resolverSlug, leerOpciones, entero } from './lib.mjs';
import { crearMuestra, textoMuestra, hashTexto, leerRespuestasDe, analizarRespuestas, precioSimulado } from './nucleo/clientes.mjs';

const AYUDA = `Uso (desde la carpeta del proyecto):
  node herramientas/clientes.mjs muestra <slug> [--n 100] [--semilla 7]
      Lee clientes/segmentos.json y crea clientes/personas.json con personas variadas.
  node herramientas/clientes.mjs analizar <slug>
      Lee clientes/respuestas-*.jsonl y escribe clientes/resultados.json y resultados.md.
  node herramientas/clientes.mjs precio <slug> [--coste 3.5] [--iva 0.10] [--precios 10,12,14]
      Estima con las respuestas qué precio maximiza ingresos y margen (índices relativos).`;

function conErrores(fn) {
  try {
    return fn();
  } catch (e) {
    if (e instanceof ErrorValidador) fallo(e.message);
    throw e;
  }
}

function comandoMuestra(slug, opciones) {
  const dir = join(DIR_PROYECTOS, slug, 'clientes');
  const cfg = leerJson(join(dir, 'segmentos.json'));
  const semilla = opciones.semilla != null ? entero(opciones.semilla, 1) : hashTexto(slug);
  const r = conErrores(() => crearMuestra(slug, cfg, { n: opciones.n, semilla }));
  for (const a of r.avisos) console.log(a);
  escribirJson(join(dir, 'personas.json'), r.salida);
  console.log(textoMuestra(slug, r));
}

function leerRespuestas(slug) {
  const dir = join(DIR_PROYECTOS, slug, 'clientes');
  if (!existsSync(dir)) fallo(`No existe proyectos/${slug}/clientes/`);
  const archivos = readdirSync(dir)
    .filter((f) => /^respuestas.*\.jsonl?$/i.test(f))
    .map((f) => [f, readFileSync(join(dir, f), 'utf8')]);
  const d = conErrores(() => leerRespuestasDe(slug, { cfg: leerJsonSiExiste(join(dir, 'segmentos.json')), muestra: leerJsonSiExiste(join(dir, 'personas.json')), archivos }));
  return { ...d, dir };
}

function comandoAnalizar(slug) {
  const d = leerRespuestas(slug);
  const { resultados, texto } = conErrores(() => analizarRespuestas(d));
  escribirJson(join(d.dir, 'resultados.json'), resultados);
  escribirTexto(join(d.dir, 'resultados.md'), texto + '\n');
  console.log(texto);
  console.log(`\nGuardado en proyectos/${slug}/clientes/resultados.json y resultados.md`);
}

function comandoPrecio(slug, opciones) {
  const d = leerRespuestas(slug);
  const { lineas, json } = conErrores(() => precioSimulado(d, opciones));
  console.log(lineas.join('\n'));
  escribirJson(join(d.dir, 'precio-simulado.json'), json);
}

// ---------- Entrada ----------
const [comando, ...resto] = process.argv.slice(2);
const opciones = leerOpciones(resto);
if (!['muestra', 'analizar', 'precio'].includes(comando)) {
  console.log(AYUDA);
  process.exit(comando && comando !== 'ayuda' && comando !== '--help' ? 1 : 0);
}
const slug = resolverSlug(opciones._[0]);
if (comando === 'muestra') comandoMuestra(slug, opciones);
else if (comando === 'analizar') comandoAnalizar(slug);
else comandoPrecio(slug, opciones);
