// Utilidades de las herramientas de la terminal. Sin dependencias: solo Node 18 o superior.
// Lo que no depende de Node (números, textos, fases, cabeceras de informes) está en nucleo/util.mjs,
// que también usa el panel publicado; aquí se reexporta para que todo siga importando de lib.mjs.
import { readFileSync, writeFileSync, existsSync, readdirSync, statSync, mkdirSync } from 'node:fs';
import { join, dirname, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { slugify } from './nucleo/util.mjs';

export * from './nucleo/util.mjs';

// La raíz del proyecto es la carpeta que contiene "herramientas/", así que los scripts
// funcionan aunque se lancen desde otra carpeta.
export const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const DIR_PROYECTOS = join(RAIZ, 'proyectos');

// ---------- Errores ----------

export function fallo(mensaje) {
  console.error(`ERROR: ${mensaje}`);
  process.exit(1);
}

// ---------- Archivos ----------

export function rutaRelativa(ruta) {
  return relative(RAIZ, ruta).split('\\').join('/') || '.';
}

export function leerJson(ruta) {
  let texto;
  try {
    texto = readFileSync(ruta, 'utf8');
  } catch {
    fallo(`No encuentro ${rutaRelativa(ruta)}`);
  }
  try {
    return JSON.parse(texto.replace(/^\uFEFF/, ''));
  } catch (e) {
    fallo(`${rutaRelativa(ruta)} no es un JSON válido: ${e.message}`);
  }
}

export function leerJsonSiExiste(ruta) {
  return existsSync(ruta) ? leerJson(ruta) : null;
}

export function escribirJson(ruta, datos) {
  mkdirSync(dirname(ruta), { recursive: true });
  writeFileSync(ruta, JSON.stringify(datos, null, 2) + '\n', 'utf8');
}

export function escribirTexto(ruta, texto) {
  mkdirSync(dirname(ruta), { recursive: true });
  writeFileSync(ruta, texto, 'utf8');
}

// Todos los archivos de texto de un proyecto como { ruta: contenido } (ruta relativa con "/").
// Es la forma en que el núcleo (y el panel publicado) ven un proyecto.
export const EXTENSIONES_PROYECTO = /\.(md|json|jsonl|txt|csv)$/i;
export function leerArchivosProyecto(slug) {
  const raiz = join(DIR_PROYECTOS, slug);
  const archivos = {};
  if (!existsSync(raiz)) return archivos;
  const recorrer = (dir, nivel) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (e.name.startsWith('.')) continue;
      const ruta = join(dir, e.name);
      if (e.isDirectory()) {
        if (nivel < 3) recorrer(ruta, nivel + 1);
      } else if (e.name !== 'proyecto.json' && EXTENSIONES_PROYECTO.test(e.name)) {
        archivos[relative(raiz, ruta).split('\\').join('/')] = readFileSync(ruta, 'utf8');
      }
    }
  };
  recorrer(raiz, 0);
  return archivos;
}

// ---------- Proyectos ----------

export function listarProyectos() {
  if (!existsSync(DIR_PROYECTOS)) return [];
  return readdirSync(DIR_PROYECTOS, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith('.') && !d.name.startsWith('_'))
    .map((d) => d.name)
    .sort();
}

// Última modificación "real" de un proyecto: ignora proyecto.json, que las herramientas reescriben.
export function ultimaModificacion(slug) {
  let max = 0;
  const recorrer = (dir, nivel) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const ruta = join(dir, e.name);
      if (e.isDirectory()) {
        if (nivel < 2) recorrer(ruta, nivel + 1);
      } else if (e.name !== 'proyecto.json') {
        max = Math.max(max, statSync(ruta).mtimeMs);
      }
    }
  };
  recorrer(join(DIR_PROYECTOS, slug), 0);
  return max;
}

export function proyectoMasReciente() {
  let mejor = null;
  let fecha = -1;
  for (const p of listarProyectos()) {
    const m = ultimaModificacion(p);
    if (m > fecha) {
      fecha = m;
      mejor = p;
    }
  }
  return mejor;
}

export function resolverSlug(arg) {
  const proyectos = listarProyectos();
  const texto = String(arg ?? '').trim();
  if (!texto) {
    const ultimo = proyectoMasReciente();
    if (!ultimo) fallo('Todavía no hay proyectos. Empieza con /idea o /validar.');
    return ultimo;
  }
  if (proyectos.includes(texto)) return texto;
  const s = slugify(texto);
  if (proyectos.includes(s)) return s;
  const parecidos = s.length >= 3 ? proyectos.filter((p) => p.includes(s)) : [];
  if (parecidos.length === 1) return parecidos[0];
  if (parecidos.length > 1) fallo(`"${texto}" coincide con varios proyectos: ${parecidos.join(', ')}`);
  fallo(`No existe el proyecto "${texto}". Proyectos: ${proyectos.join(', ') || '(ninguno)'}`);
}

// Separa argumentos sueltos de opciones tipo --n 100 o --n=100.
export function leerOpciones(args) {
  const opciones = { _: [] };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    const m = a.match(/^--([\w-]+)(?:=(.*))?$/);
    if (!m) {
      opciones._.push(a);
      continue;
    }
    const valor = m[2] !== undefined ? m[2] : i + 1 < args.length && !args[i + 1].startsWith('--') ? args[++i] : true;
    // Una opción repetida (--archivo a.md --archivo b.md) junta sus valores en una lista.
    if (typeof opciones[m[1]] === 'string' && typeof valor === 'string') opciones[m[1]] = [opciones[m[1]], valor];
    else if (Array.isArray(opciones[m[1]]) && typeof valor === 'string') opciones[m[1]].push(valor);
    else opciones[m[1]] = valor;
  }
  return opciones;
}
