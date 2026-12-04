#!/usr/bin/env node
// Modelo financiero: une precio.json, operaciones.json, marketing.json y finanzas-supuestos.json
// y calcula mes a mes ingresos, costes, resultado y caja en tres escenarios.
// El cálculo está en nucleo/finanzas.mjs (lo comparte el panel publicado).
import { join } from 'node:path';
import { DIR_PROYECTOS, ErrorValidador, fallo, leerJsonSiExiste, escribirJson, escribirTexto, resolverSlug, leerOpciones } from './lib.mjs';
import { PLANTILLA, EXPLICACION_PLANTILLA, prepararModelo, informe } from './nucleo/finanzas.mjs';

const AYUDA = `Uso (desde la carpeta del proyecto):
  node herramientas/finanzas.mjs <slug>        Calcula y guarda finanzas-resultados.md y .json
  node herramientas/finanzas.mjs plantilla     Muestra un finanzas-supuestos.json de ejemplo

Lee, si existen: precio.json (productos), operaciones.json (inversión, costes fijos, capacidad),
marketing.json (presupuesto y canales con comisión), finanzas-supuestos.json (demanda, capital,
escenarios, financiación), mercado.json (las ventas del mercado simulado, de mercado.mjs) y
clientes/poblacion.json. Con "demanda": {"origen": "mercado"}, los escenarios son los percentiles
10, 50 y 90 del mercado simulado y sale qué es probable. Cada coste lleva su "fuente": la tabla
"De dónde sale cada número" dice cuáles no la tienen. Lo que pongas en "sustituir" manda.`;

function cargar(slug) {
  const dir = join(DIR_PROYECTOS, slug);
  const sup = leerJsonSiExiste(join(dir, 'finanzas-supuestos.json'));
  if (!sup) fallo(`Falta proyectos/${slug}/finanzas-supuestos.json. Formato: node herramientas/finanzas.mjs plantilla`);
  try {
    const c = prepararModelo(slug, {
      sup,
      precio: leerJsonSiExiste(join(dir, 'precio.json')),
      ops: leerJsonSiExiste(join(dir, 'operaciones.json')),
      mkt: leerJsonSiExiste(join(dir, 'marketing.json')),
      mercado: leerJsonSiExiste(join(dir, 'mercado.json')),
      poblacion: leerJsonSiExiste(join(dir, 'clientes', 'poblacion.json')),
    });
    return { ...c, dir };
  } catch (e) {
    if (e instanceof ErrorValidador) fallo(e.message);
    throw e;
  }
}

// ---------- Entrada ----------
const [primero, ...resto] = process.argv.slice(2);
if (!primero || primero === 'ayuda' || primero === '--help') {
  console.log(AYUDA);
  process.exit(0);
}
if (primero === 'plantilla') {
  console.log(EXPLICACION_PLANTILLA + '\n');
  console.log(JSON.stringify(PLANTILLA, null, 2));
  process.exit(0);
}
const opciones = leerOpciones(primero === 'calcular' ? resto : [primero, ...resto]);
const slug = resolverSlug(opciones._[0]);
const config = cargar(slug);
const { texto, json } = informe(config);
escribirTexto(join(config.dir, 'finanzas-resultados.md'), texto);
escribirJson(join(config.dir, 'finanzas-resultados.json'), json);
console.log(texto);
console.log(`Guardado en proyectos/${slug}/finanzas-resultados.md y finanzas-resultados.json`);
