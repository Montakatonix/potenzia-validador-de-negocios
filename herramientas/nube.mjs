#!/usr/bin/env node
// Sincroniza los proyectos con el panel publicado en Claude, que los guarda en su base de datos.
// Lo usa Claude desde el chat (ver CHAT.md). Las escrituras y lecturas las hace la herramienta
// ArtifactData; este script prepara qué escribir y reconstruye lo que se descarga.
//
// Colecciones: "proyectos" (un documento por proyecto: lo que dibuja el panel) y
// "archivos" (un documento por archivo del proyecto, con su texto completo).
//
// La base de datos pide la versión de un documento para sobrescribirlo. Cada escritura sube la
// versión en 1, así que el script apunta la versión que tendrá cada documento (.nube/estado-<slug>.json)
// y solo envía lo que ha cambiado desde la última vez.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, mkdirSync, writeFileSync, rmSync, utimesSync } from 'node:fs';
import { join, resolve, dirname, relative, basename } from 'node:path';
import { RAIZ, DIR_PROYECTOS, fallo, hoy, resolverSlug, leerOpciones, escribirJson, slugify } from './lib.mjs';
import { analizar, calcularNota, guardarMeta } from './estado.mjs';
import { documentosNube, idArchivo } from './nucleo/panel.mjs';

const AYUDA = `Uso (ver CHAT.md):
  node herramientas/nube.mjs exportar <slug> [--todo] [--borrar]
      Prepara los cambios del proyecto en lotes. Cada lote es la lista "writes" de una llamada
      ArtifactData con action "batch". Solo incluye lo que ha cambiado desde el último envío
      (--todo: todo otra vez; --borrar: borra del panel los archivos que ya no existen aquí).
  node herramientas/nube.mjs confirmar <slug> [--lotes 1,2]
      Después de escribir los lotes sin error: apunta las versiones nuevas. Sin --lotes, todos.
  node herramientas/nube.mjs importar <dir> --texto <archivo> [--slug <slug>] [--solo-estado]
      <dir>: la carpeta out_dir de ArtifactData (con archivos/ y proyectos/ dentro).
      <archivo>: el texto que devolvió ArtifactData al descargar (las líneas con "version N").
      Reconstruye proyectos/<slug>/ y apunta las versiones. --solo-estado: solo las versiones.
  node herramientas/nube.mjs resumen <dir>
      Lista los proyectos descargados de la colección "proyectos" (nota, veredicto, fases).
  node herramientas/nube.mjs borrar <slug> --texto <archivo>
      Prepara el borrado de un proyecto del panel (solo si el usuario lo pide).`;

const LIMITE_DOCUMENTO = 250 * 1024; // la base de datos admite 256 KiB por documento
const LIMITE_LOTE = 900 * 1024; // y 1 MiB por lote
const MAX_LOTE = 50;
const EXTENSIONES = /\.(md|json|jsonl|txt|csv)$/i;
const DIR_NUBE = join(RAIZ, '.nube');
// Solo para pruebas: VALIDADOR_NUBE_PRUEBA=1 usa colecciones aparte que el panel no enseña.
const PREFIJO = process.env.VALIDADOR_NUBE_PRUEBA ? 'prueba-' : '';
const COL_PROYECTOS = `${PREFIJO}proyectos`;
const COL_ARCHIVOS = `${PREFIJO}archivos`;

const rutaDeId = (id) => id.slice(id.indexOf('--') + 2).split('~').join('/');
const plural = (n, palabra) => `${n} ${n === 1 ? palabra : `${palabra}s`}`;
const rutaEstado = (slug) => join(DIR_NUBE, `estado-${slug}.json`);
const rutaPendiente = (slug) => join(DIR_NUBE, slug, 'pendiente.json');

function archivosDe(dir) {
  const lista = [];
  const recorrer = (actual, nivel) => {
    for (const e of readdirSync(actual, { withFileTypes: true })) {
      if (e.name.startsWith('.')) continue;
      const ruta = join(actual, e.name);
      if (e.isDirectory()) {
        if (nivel < 3) recorrer(ruta, nivel + 1);
      } else if (e.name !== 'proyecto.json' && EXTENSIONES.test(e.name)) {
        lista.push(relative(dir, ruta).split('\\').join('/'));
      }
    }
  };
  recorrer(dir, 0);
  return lista.sort();
}

// JSON con las claves ordenadas: la base de datos puede devolver las claves en otro orden.
function canonico(valor) {
  if (Array.isArray(valor)) return `[${valor.map(canonico).join(',')}]`;
  if (valor && typeof valor === 'object') {
    return `{${Object.keys(valor).sort().filter((k) => valor[k] !== undefined).map((k) => `${JSON.stringify(k)}:${canonico(valor[k])}`).join(',')}}`;
  }
  return JSON.stringify(valor ?? null);
}

// Huella del contenido. "sincronizado" (la fecha de envío) no cuenta como cambio.
function huellaDe(cuerpo) {
  const { sincronizado, ...resto } = cuerpo || {};
  return createHash('sha1').update(canonico(resto)).digest('hex');
}

function leerEstado(slug) {
  const ruta = rutaEstado(slug);
  if (!existsSync(ruta)) return { slug, docs: {} };
  try {
    const e = JSON.parse(readFileSync(ruta, 'utf8'));
    return { slug, docs: e.docs && typeof e.docs === 'object' ? e.docs : {} };
  } catch {
    fallo(`${ruta} está dañado. Descarga el proyecto otra vez con "importar --solo-estado".`);
  }
}

function guardarEstado(slug, estado) {
  escribirJson(rutaEstado(slug), { slug, actualizado: new Date().toISOString(), docs: estado.docs });
}

// ---------- exportar ----------

function comandoExportar(opciones) {
  const slug = resolverSlug(opciones._[0]);
  const dir = join(DIR_PROYECTOS, slug);
  const previo = analizar(slug);
  guardarMeta(previo, calcularNota(previo));
  const a = analizar(slug);
  const nube = documentosNube(a, a.archivos);
  if (!nube) fallo(`El proyecto ${slug} no tiene ninguna fase hecha todavía.`);
  const salida = join(DIR_NUBE, slug);
  if (existsSync(salida)) rmSync(salida, { recursive: true, force: true });
  mkdirSync(salida, { recursive: true });
  const estado = leerEstado(slug);

  const documentos = nube.archivos.map((d) => ({ coleccion: COL_ARCHIVOS, ...d }));
  // El del proyecto va el último: cuando aparece en el panel, sus informes ya están.
  const proyecto = { coleccion: COL_PROYECTOS, id: slug, cuerpo: nube.proyecto };

  const escrituras = [];
  const sinVersion = [];
  const preparar = (d) => {
    const clave = `${d.coleccion}/${d.id}`;
    const texto = JSON.stringify(d.cuerpo);
    const bytes = Buffer.byteLength(texto);
    if (bytes > LIMITE_DOCUMENTO) fallo(`${d.coleccion}/${d.id} ocupa ${Math.round(bytes / 1024)} KiB y la base de datos admite 256 KiB por documento. Divide ese archivo.`);
    const huella = huellaDe(d.cuerpo);
    const previo = estado.docs[clave];
    if (previo && previo.huella === huella && !opciones.todo) return;
    if (previo && !previo.version) sinVersion.push(clave);
    const archivo = join(salida, `${d.coleccion}--${d.id}.json`);
    writeFileSync(archivo, texto, 'utf8');
    const entrada = { op: 'set', collection: d.coleccion, doc_id: d.id, file_path: archivo };
    if (previo?.version) entrada.if_version = previo.version;
    escrituras.push({ entrada, bytes, clave, nuevo: { version: (previo?.version || 0) + 1, huella } });
  };
  documentos.forEach(preparar);
  if (opciones.borrar) {
    const locales = new Set(documentos.map((d) => `${COL_ARCHIVOS}/${d.id}`));
    for (const [clave, previo] of Object.entries(estado.docs)) {
      if (!clave.startsWith(`${COL_ARCHIVOS}/${slug}--`) || locales.has(clave)) continue;
      if (!previo.version) { sinVersion.push(clave); continue; }
      escrituras.push({ entrada: { op: 'delete', collection: COL_ARCHIVOS, doc_id: clave.slice(COL_ARCHIVOS.length + 1), if_version: previo.version }, bytes: 100, clave, nuevo: null });
    }
  }
  preparar(proyecto);
  if (sinVersion.length) {
    fallo(`No sé la versión de ${sinVersion.length} documentos del panel (${sinVersion.slice(0, 3).join(', ')}...). Descárgalos y apunta sus versiones con "importar --solo-estado" (CHAT.md, "Si algo falla").`);
  }

  if (!escrituras.length) {
    if (existsSync(rutaPendiente(slug))) rmSync(rutaPendiente(slug));
    console.log(`Nada que enviar: el panel ya tiene la última versión de ${slug}.`);
    return;
  }

  const lotes = [];
  let actual = [];
  let peso = 0;
  for (const e of escrituras) {
    if (actual.length && (actual.length >= MAX_LOTE || peso + e.bytes > LIMITE_LOTE)) {
      lotes.push(actual);
      actual = [];
      peso = 0;
    }
    actual.push(e);
    peso += e.bytes;
  }
  if (actual.length) lotes.push(actual);
  lotes.forEach((l, i) => escribirJson(join(salida, `lote-${i + 1}.json`), l.map((e) => e.entrada)));
  escribirJson(rutaPendiente(slug), { slug, preparado: new Date().toISOString(), lotes: lotes.map((l) => l.map((e) => ({ clave: e.clave, nuevo: e.nuevo }))) });

  const nuevos = escrituras.filter((e) => e.entrada.op === 'set' && !e.entrada.if_version).length;
  const borrados = escrituras.filter((e) => e.entrada.op === 'delete').length;
  const cambiados = escrituras.length - nuevos - borrados;
  const partes = [`${nuevos} nuevos`, `${cambiados} actualizados`];
  if (borrados) partes.push(`${borrados} borrados`);
  console.log(`Cambios para el panel de ${slug}: ${plural(escrituras.length, 'documento')} (${partes.join(', ')}) en ${plural(lotes.length, 'lote')}.`);
  console.log('Escribe cada lote con ArtifactData (action "batch", writes = el contenido del lote) y después: node herramientas/nube.mjs confirmar ' + slug);
  lotes.forEach((l, i) => {
    console.log(`\nLote ${i + 1} (${plural(l.length, 'escritura')}):`);
    console.log(JSON.stringify(l.map((e) => e.entrada)));
  });
}

// ---------- confirmar ----------

function comandoConfirmar(opciones) {
  const slug = resolverSlug(opciones._[0]);
  const ruta = rutaPendiente(slug);
  if (!existsSync(ruta)) fallo(`No hay envíos pendientes de confirmar para ${slug}. Ejecuta antes "exportar".`);
  const pendiente = JSON.parse(readFileSync(ruta, 'utf8'));
  const total = pendiente.lotes.length;
  const numeros = opciones.lotes && opciones.lotes !== true
    ? String(opciones.lotes).split(',').map((x) => Number(x.trim())).filter((n) => Number.isInteger(n) && n >= 1 && n <= total)
    : pendiente.lotes.map((_, i) => i + 1);
  if (!numeros.length) fallo(`Indica lotes entre 1 y ${total}.`);
  const estado = leerEstado(slug);
  let n = 0;
  for (const numero of numeros) {
    for (const { clave, nuevo } of pendiente.lotes[numero - 1] || []) {
      if (nuevo === null) delete estado.docs[clave];
      else estado.docs[clave] = nuevo;
      n++;
    }
    pendiente.lotes[numero - 1] = [];
  }
  guardarEstado(slug, estado);
  const quedan = pendiente.lotes.filter((l) => l.length).length;
  if (quedan) writeFileSync(ruta, JSON.stringify(pendiente, null, 2) + '\n', 'utf8');
  else rmSync(ruta);
  console.log(`Confirmado: ${plural(n, 'documento')} de ${slug}${quedan ? ` (quedan ${plural(quedan, 'lote')} sin confirmar)` : '; el panel está al día'}.`);
}

// ---------- importar ----------

// Lee las versiones del texto que devuelve ArtifactData. Entiende dos formatos:
//   - "<id>"  1234 bytes  version 3  "/ruta/<coleccion>/<id>.json"   (get, list o query con out_dir)
//   - set "<coleccion>"/"<id>" (version 3)                           (resultado de un batch)
export function leerVersionesTexto(texto) {
  const versiones = new Map();
  for (const linea of String(texto).split(/\r?\n/)) {
    let m = linea.match(/^\s*-?\s*"([^"]+)".*?\bversion\s+(\d+)\b.*"([^"]+)"\s*$/);
    if (m) {
      const coleccion = basename(dirname(m[3]));
      versiones.set(`${coleccion}/${m[1]}`, Number(m[2]));
      continue;
    }
    m = linea.match(/^\s*-?\s*(?:set|update)\s+"([^"]+)"\s*\/\s*"([^"]+)"\s*\(version\s+(\d+)\)/);
    if (m) versiones.set(`${m[1]}/${m[2]}`, Number(m[3]));
  }
  return versiones;
}

function leerDocumentos(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => {
      try {
        return { id: f.slice(0, -5), cuerpo: JSON.parse(readFileSync(join(dir, f), 'utf8')) };
      } catch {
        return null;
      }
    })
    .filter((d) => d && d.cuerpo && typeof d.cuerpo === 'object' && !Array.isArray(d.cuerpo));
}

function rutaSegura(ruta) {
  return typeof ruta === 'string' && ruta.length > 0 && !ruta.startsWith('/') && !ruta.includes('\\') &&
    !ruta.split('/').some((p) => p === '' || p === '.' || p === '..' || p.startsWith('.')) &&
    EXTENSIONES.test(ruta) && ruta !== 'proyecto.json';
}

function comandoImportar(opciones) {
  const origen = resolve(String(opciones._[0] || ''));
  if (!opciones._[0] || !existsSync(origen)) fallo('Indica la carpeta out_dir donde ArtifactData guardó lo descargado.');
  const texto = opciones.texto && opciones.texto !== true ? readFileSync(resolve(opciones.texto), 'utf8') : '';
  if (!texto) console.log('Aviso: sin --texto no sé las versiones; podrás leer el proyecto, pero no enviar cambios al panel.');
  const versiones = leerVersionesTexto(texto);
  const soloSlug = opciones.slug && opciones.slug !== true ? slugify(opciones.slug) : null;
  const soloEstado = Boolean(opciones['solo-estado']);
  const proyectos = {};
  const de = (slug) => (proyectos[slug] ??= { docs: {}, archivos: 0, proyecto: null, saltados: [] });

  for (const { id, cuerpo } of leerDocumentos(join(origen, COL_ARCHIVOS))) {
    const slug = typeof cuerpo.slug === 'string' ? cuerpo.slug : id.split('--')[0];
    if (!/^[a-z0-9-]+$/.test(slug) || (soloSlug && slug !== soloSlug)) continue;
    const ruta = typeof cuerpo.ruta === 'string' ? cuerpo.ruta : rutaDeId(id);
    const p = de(slug);
    if (!rutaSegura(ruta) || typeof cuerpo.contenido !== 'string') { p.saltados.push(id); continue; }
    if (!soloEstado) {
      const destino = join(DIR_PROYECTOS, slug, ruta);
      mkdirSync(dirname(destino), { recursive: true });
      writeFileSync(destino, cuerpo.contenido, 'utf8');
    }
    p.archivos++;
    p.docs[`${COL_ARCHIVOS}/${id}`] = { version: versiones.get(`${COL_ARCHIVOS}/${id}`) ?? null, huella: huellaDe(cuerpo) };
  }
  for (const { id, cuerpo } of leerDocumentos(join(origen, COL_PROYECTOS))) {
    const slug = typeof cuerpo.slug === 'string' ? cuerpo.slug : id;
    if (!/^[a-z0-9-]+$/.test(slug) || (soloSlug && slug !== soloSlug)) continue;
    const p = de(slug);
    p.proyecto = cuerpo;
    p.docs[`${COL_PROYECTOS}/${id}`] = { version: versiones.get(`${COL_PROYECTOS}/${id}`) ?? null, huella: huellaDe(cuerpo) };
  }
  if (!Object.keys(proyectos).length) fallo('No había ningún proyecto en esa carpeta.');

  for (const [slug, p] of Object.entries(proyectos)) {
    const dir = join(DIR_PROYECTOS, slug);
    if (!soloEstado) {
      mkdirSync(join(dir, 'clientes'), { recursive: true });
      const previo = existsSync(join(dir, 'proyecto.json')) ? JSON.parse(readFileSync(join(dir, 'proyecto.json'), 'utf8')) : {};
      if (p.proyecto) {
        escribirJson(join(dir, 'proyecto.json'), { ...previo, nombre: p.proyecto.nombre || previo.nombre || slug, slug, creado: p.proyecto.creado || previo.creado || p.proyecto.actualizado || hoy() });
        // Las fechas de los archivos dicen cuándo se tocó el proyecto por última vez: se conservan.
        if (/^\d{4}-\d{2}-\d{2}$/.test(String(p.proyecto.actualizado))) {
          const fecha = new Date(`${p.proyecto.actualizado}T12:00:00`);
          for (const ruta of archivosDe(dir)) utimesSync(join(dir, ruta), fecha, fecha);
        }
      }
    }
    // Con todo importado, el panel y la carpeta coinciden: el estado parte de lo descargado.
    const estado = soloEstado ? leerEstado(slug) : { docs: {} };
    for (const [clave, d] of Object.entries(p.docs)) estado.docs[clave] = d;
    guardarEstado(slug, estado);
    const sin = Object.values(p.docs).filter((d) => !d.version).length;
    const partes = [`${Object.keys(p.docs).length} documentos`];
    if (!soloEstado) partes.unshift(`${p.archivos} archivos en proyectos/${slug}/`);
    if (sin) partes.push(`${sin} sin versión (falta su línea en --texto)`);
    if (p.saltados.length) partes.push(`${p.saltados.length} ignorados por ruta no válida`);
    if (!p.proyecto) partes.push('falta el documento del proyecto (descárgalo de "proyectos")');
    console.log(`${soloEstado ? 'Versiones apuntadas' : 'Importado'} ${slug}: ${partes.join(' · ')}`);
  }
}

// ---------- resumen ----------

function comandoResumen(opciones) {
  const origen = resolve(String(opciones._[0] || ''));
  const dir = join(origen, COL_PROYECTOS);
  if (!opciones._[0] || !existsSync(dir)) fallo(`No encuentro ${dir}. Descarga la colección "${COL_PROYECTOS}" con out_dir.`);
  const proyectos = leerDocumentos(dir).map((d) => d.cuerpo).filter((p) => typeof p.slug === 'string');
  if (!proyectos.length) { console.log('No hay proyectos en el panel.'); return; }
  proyectos.sort((a, b) => (Boolean(b.veredictoFinal) - Boolean(a.veredictoFinal)) || (b.veredictoFinal ? (b.nota ?? -1) - (a.nota ?? -1) : 0) || String(b.actualizado).localeCompare(String(a.actualizado)));
  const fmt = (n) => (typeof n === 'number' ? n.toFixed(1).replace('.', ',') : '—');
  console.log('| Proyecto | Slug | Nota | Veredicto | Fases | Bloqueantes | Actualizado |');
  console.log('| --- | --- | --- | --- | --- | --- | --- |');
  for (const p of proyectos) {
    const fases = Array.isArray(p.fases) ? `${p.fases.filter((f) => f.hecha).length}/${p.fases.length}` : '—';
    const veredicto = p.veredictoFinal ? p.veredicto : `En curso${p.siguiente?.nombre ? ` (sigue: ${p.siguiente.nombre})` : ''}`;
    const celdas = [p.nombre, p.slug, fmt(p.nota), veredicto, fases, Array.isArray(p.bloqueantes) ? p.bloqueantes.length : 0, p.actualizado || '—'];
    console.log(`| ${celdas.map((c) => String(c ?? '').replace(/\|/g, '/').replace(/\s+/g, ' ')).join(' | ')} |`);
  }
}

// ---------- borrar ----------

function comandoBorrar(opciones) {
  const slug = slugify(String(opciones._[0] || ''));
  if (!slug) fallo('Indica el slug del proyecto que quieres borrar del panel.');
  const texto = opciones.texto && opciones.texto !== true ? readFileSync(resolve(opciones.texto), 'utf8') : '';
  const entradas = [];
  for (const [clave, version] of leerVersionesTexto(texto)) {
    const [coleccion, ...resto] = clave.split('/');
    const id = resto.join('/');
    const delProyecto = (coleccion === COL_ARCHIVOS && id.startsWith(`${slug}--`)) || (coleccion === COL_PROYECTOS && id === slug);
    if (delProyecto) entradas.push({ op: 'delete', collection: coleccion, doc_id: id, if_version: version });
  }
  if (!entradas.length) fallo(`En ese texto no hay documentos de ${slug}. Descarga antes sus archivos y su documento de proyecto.`);
  // El documento del proyecto, primero: así desaparece del panel aunque el resto tarde.
  entradas.sort((a, b) => (a.collection === COL_PROYECTOS ? -1 : 0) - (b.collection === COL_PROYECTOS ? -1 : 0));
  console.log(`Borrado de ${slug} del panel: ${plural(entradas.length, 'documento')}. Escribe cada lote con ArtifactData (action "batch"):`);
  for (let i = 0; i < entradas.length; i += MAX_LOTE) {
    console.log(`\nLote ${i / MAX_LOTE + 1}:`);
    console.log(JSON.stringify(entradas.slice(i, i + MAX_LOTE)));
  }
  console.log(`\nDespués, si quieres quitarlo también de aquí: borra proyectos/${slug}/ y .nube/estado-${slug}.json.`);
}

const [comando, ...resto] = process.argv.slice(2);
const opciones = leerOpciones(resto);
if (comando === 'exportar') comandoExportar(opciones);
else if (comando === 'confirmar') comandoConfirmar(opciones);
else if (comando === 'importar') comandoImportar(opciones);
else if (comando === 'resumen') comandoResumen(opciones);
else if (comando === 'borrar') comandoBorrar(opciones);
else {
  console.log(AYUDA);
  process.exit(comando && comando !== 'ayuda' && comando !== '--help' ? 1 : 0);
}
