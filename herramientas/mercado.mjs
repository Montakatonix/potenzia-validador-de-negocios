#!/usr/bin/env node
// Mercado simulado: de 100.000 a 500.000 personas del mercado real, mes a mes y una a una, con
// la población de fuentes reales, el alcance del marketing y lo que respondió cada entrevistado.
// El cálculo está en nucleo/mercado.mjs (lo comparte el panel publicado).
import { join } from 'node:path';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { DIR_PROYECTOS, ErrorValidador, fallo, leerJsonSiExiste, escribirJson, escribirTexto, resolverSlug, leerOpciones } from './lib.mjs';
import { leerRespuestasDe } from './nucleo/clientes.mjs';
import { prepararMercado, simularMercado, informeMercado, fraseMercado } from './nucleo/mercado.mjs';

const AYUDA = `Uso (desde la carpeta del proyecto):
  node herramientas/mercado.mjs <slug> [--modo completo|rapido] [--personas 500000] [--iteraciones 40]

Simula de 100.000 (rápido) a 500.000 (completo) personas del mercado real, mes a mes, repitiendo la
simulación de 30 a 40 veces con los supuestos dentro de su rango. Lee:
  clientes/poblacion.json    cuánta gente hay en el mercado y de qué grupos, con su fuente:
                             {"total": 46000, "rango": [42000, 50000], "descripcion": "...", "fuente": "https://...",
                              "segmentos": [{"id": "vecinos", "peso": 0.4, "fuente": "https://..."}]}
  clientes/respuestas-*.jsonl lo que respondió cada persona entrevistada (/clientes)
  precio.json                el precio del producto principal (quien lo ve demasiado caro no compra)
  marketing.json             "alcance": {"nuevas_personas_mes": [3000, 2500, 2000], "maximo": 0.5,
                              "rango": [0.6, 1.4], "explicacion": "...", "fuentes": ["https://..."]}
  finanzas-supuestos.json    "meses" y "mercado": {"tipo": "unidades" | "suscripcion",
                              "abandono_mensual": {"valor": 0.1, "fuente": "..."} o "churn_mensual": {...}}
Guarda mercado.json y mercado.md. Después: node herramientas/finanzas.mjs <slug> (con "demanda": {"origen": "mercado"}).`;

const [primero, ...resto] = process.argv.slice(2);
if (!primero || primero === 'ayuda' || primero === '--help') {
  console.log(AYUDA);
  process.exit(0);
}
const opciones = leerOpciones([primero, ...resto]);
const slug = resolverSlug(opciones._[0]);
const dir = join(DIR_PROYECTOS, slug);
const dirClientes = join(dir, 'clientes');
if (!existsSync(dirClientes)) fallo(`No existe proyectos/${slug}/clientes/: haz antes /clientes.`);
const poblacion = leerJsonSiExiste(join(dirClientes, 'poblacion.json'));
if (!poblacion) fallo(`Falta proyectos/${slug}/clientes/poblacion.json (cuánta gente hay en el mercado, con fuente). Formato: node herramientas/mercado.mjs ayuda`);
const archivos = readdirSync(dirClientes)
  .filter((f) => /^respuestas.*\.jsonl?$/i.test(f))
  .map((f) => [f, readFileSync(join(dirClientes, f), 'utf8')]);
try {
  const cfg = leerJsonSiExiste(join(dirClientes, 'segmentos.json'));
  const d = leerRespuestasDe(slug, { cfg, muestra: leerJsonSiExiste(join(dirClientes, 'personas.json')), archivos });
  const sup = leerJsonSiExiste(join(dir, 'finanzas-supuestos.json'));
  const e = prepararMercado({
    slug,
    poblacion,
    cfg,
    respuestas: d.respuestas,
    precio: leerJsonSiExiste(join(dir, 'precio.json')),
    mkt: leerJsonSiExiste(join(dir, 'marketing.json')),
    sup,
    modo: opciones.modo === 'rapido' ? 'rapido' : 'completo',
    opciones: { personas: opciones.personas, iteraciones: opciones.iteraciones, semilla: opciones.semilla },
  });
  const inicio = Date.now();
  const r = simularMercado(e);
  const { texto, json } = informeMercado(r);
  escribirTexto(join(dir, 'mercado.md'), texto);
  escribirJson(join(dir, 'mercado.json'), json);
  console.log(texto);
  console.log(`${fraseMercado(json)} (${((Date.now() - inicio) / 1000).toFixed(1)} s)`);
  console.log(`Guardado en proyectos/${slug}/mercado.md y mercado.json`);
} catch (e) {
  if (e instanceof ErrorValidador) fallo(e.message);
  throw e;
}
