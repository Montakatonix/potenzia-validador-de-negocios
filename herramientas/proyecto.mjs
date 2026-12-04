#!/usr/bin/env node
// Gestión de proyectos: crear, ver el estado, calcular la nota global y el ranking.
// Cada comando deja actualizado el panel visual (panel.html).
import { existsSync, mkdirSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { join, dirname, resolve, basename } from 'node:path';
import {
  FASES,
  DIR_PROYECTOS,
  fallo,
  hoy,
  slugify,
  numero,
  recortar,
  tablaMd,
  escribirJson,
  escribirTexto,
  listarProyectos,
  ordenarRanking,
  resolverSlug,
  proyectoMasReciente,
  leerOpciones,
  leerJsonSiExiste,
} from './lib.mjs';
import { analizar, calcularNota, guardarMeta } from './estado.mjs';
import { generarPanel } from './panel.mjs';
import { datosProyectoDe, resumenVersion, RUTA_VERSIONES, carpetaVersion } from './nucleo/panel.mjs';
import { queRehacer, archivosARehacer, motivoArrastre, notasConCambios, modoDeArchivos, DEPARTAMENTOS, rutaCambios, cambiosCortos, archivoCambios, componerDocumento, adjuntosLimpios, archivosEnPartes, archivoEntrada, RUTA_ENTRADA, archivosDeRama, leerOrigen, procesarTallerCaminos, cuentasCamino, capitalDe, ivaDe, jsonDe, muestraPrueba, respuestasDe, cfgDeCamino, probarConSimuladores, tablaPrueba, caminosQueMejoran, promptRespuestas, lineasRespuesta, enlacesComprobados } from './oficina/fases.mjs';

// Regenera panel.html. Si falla, avisa pero no rompe el comando.
function actualizarPanel(silencioso = false) {
  try {
    const { proyectos } = generarPanel();
    if (!silencioso) console.log(`\nPanel actualizado: panel.html (${proyectos} ${proyectos === 1 ? 'proyecto' : 'proyectos'})`);
    return true;
  } catch (e) {
    if (!silencioso) console.log(`\nAviso: no se pudo actualizar el panel (${e.message})`);
    return false;
  }
}

const AYUDA = `Uso (desde la carpeta del proyecto):
  node herramientas/proyecto.mjs nuevo "Nombre de la idea" [--archivo idea.md]
                                                            Crea proyectos/<slug>/ y dice el slug. Con --archivo, guarda entero el
                                                            documento del usuario en entrada/documento.md (lo leen todas las fases)
  node herramientas/proyecto.mjs ultimo                     Slug del proyecto tocado más recientemente
  node herramientas/proyecto.mjs estado [slug] [--json]     Fases hechas, notas, bloqueantes y siguiente paso
  node herramientas/proyecto.mjs nota [slug] [--json]       Nota global ponderada y veredicto sugerido
  node herramientas/proyecto.mjs indice                     Ranking de todos los proyectos en proyectos/README.md
  node herramientas/proyecto.mjs version <slug> --cambios "lo que has cambiado" [--archivo cambios.md] --rehacer precio,marketing [--mercado-cambia] [--modo rapido|completo]
                                                            Revalidar: guarda la versión actual en versiones/v<N>/, apunta los
                                                            cambios (enteros, con los archivos adjuntos) y borra lo que hay que
                                                            rehacer (con lo que arrastra)
  node herramientas/proyecto.mjs copia <slug> [--nombre "Nombre de la copia"]
                                                            Para mejorarlo sin tocarlo: copia el proyecto de ahora (sin sus
                                                            versiones) en proyectos/<slug>-mejora/ con origen.json; el original
                                                            se queda como está
  node herramientas/proyecto.mjs prueba <slug> --caminos caminos.json
                                                            La prueba de los caminos del plan de mejora con los simuladores de
                                                            la oficina: las mismas personas responden a cada oferta
                                                            (taller/entrevista-<id>.md → taller/respuestas-<id>.jsonl), el
                                                            mercado se simula con sus respuestas y la calculadora hace las
                                                            cuentas frente a lo de ahora. Dice qué caminos mejoran lo de ahora`;

// Los archivos .md o .txt que pasa el usuario (--archivo a.md --archivo b.md, o --archivo a.md,b.md).
function leerAdjuntos(args) {
  const rutas = [].concat(args.archivo ?? []).filter((x) => typeof x === 'string').flatMap((x) => x.split(',')).map((x) => x.trim()).filter(Boolean);
  return adjuntosLimpios(rutas.map((r) => {
    const ruta = resolve(r);
    if (!existsSync(ruta)) fallo(`No encuentro el archivo ${r}.`);
    return { nombre: basename(ruta), contenido: readFileSync(ruta, 'utf8') };
  }));
}
function escribirEnPartes(dir, ruta, contenido) {
  for (const [r, t] of Object.entries(archivosEnPartes(ruta, contenido))) {
    mkdirSync(dirname(join(dir, r)), { recursive: true });
    writeFileSync(join(dir, r), t, 'utf8');
  }
}

function comandoNuevo(args) {
  const nombre = args._.join(' ').trim();
  if (!nombre) fallo('Indica el nombre: node herramientas/proyecto.mjs nuevo "Croquetería en Lavapiés"');
  const slug = slugify(nombre);
  if (!slug) fallo('El nombre no sirve para crear una carpeta. Usa letras o números.');
  const dir = join(DIR_PROYECTOS, slug);
  const existia = existsSync(join(dir, 'proyecto.json')) || existsSync(join(dir, '01-idea.md'));
  mkdirSync(join(dir, 'clientes'), { recursive: true });
  if (!existsSync(join(dir, 'proyecto.json'))) {
    escribirJson(join(dir, 'proyecto.json'), { nombre, slug, creado: hoy(), actualizado: hoy(), fases: {} });
  }
  if (!existsSync(join(dir, 'notas.md'))) {
    escribirTexto(
      join(dir, 'notas.md'),
      `# Notas de ${nombre}\n\nDatos que vas aportando (precios reales, presupuestos, cambios de plan). Todas las fases leen este archivo.\n\n- ${hoy()}: proyecto creado.\n`,
    );
  }
  const adjuntos = leerAdjuntos(args);
  if (adjuntos.length) {
    const texto = componerDocumento('', adjuntos);
    escribirEnPartes(dir, RUTA_ENTRADA, archivoEntrada({ texto, caracteres: texto.length, escrito: false, adjuntos: adjuntos.map((a) => ({ nombre: a.nombre, caracteres: a.contenido.length })) }, { porPartes: false }));
    const rutaNotas = join(dir, 'notas.md');
    const notas = existsSync(rutaNotas) ? readFileSync(rutaNotas, 'utf8') : '';
    if (!notas.includes(RUTA_ENTRADA)) writeFileSync(rutaNotas, `${notas.replace(/\s+$/, '')}\n- ${hoy()}: lo que pasó el usuario (${adjuntos.map((a) => a.nombre).join(', ')} · ${texto.length} caracteres) está entero en ${RUTA_ENTRADA}.\n`, 'utf8');
    console.log(`Documento del usuario guardado entero en proyectos/${slug}/${RUTA_ENTRADA} (${texto.length} caracteres). Léelo entero antes de cada fase.`);
  }
  console.log(existia ? 'YA EXISTÍA (no se ha borrado nada)' : 'OK: proyecto creado');
  console.log(`slug: ${slug}`);
  console.log(`carpeta: proyectos/${slug}/`);
  actualizarPanel();
}

function comandoUltimo() {
  console.log(proyectoMasReciente() || 'NINGUNO');
}

function comandoEstado(args) {
  const slug = resolverSlug(args._[0]);
  cerrarVersionSiToca(slug);
  const a = analizar(slug);
  const n = calcularNota(a);
  const meta = guardarMeta(a, n);
  const panelOk = actualizarPanel(true);
  if (args.json) {
    console.log(JSON.stringify(meta, null, 2));
    return;
  }
  const filas = a.fases.map((f) => [
    f.archivo.slice(0, 2),
    f.nombre,
    f.hecha ? 'hecha' : `pendiente → /${f.skill} ${slug}`,
    f.hecha && f.nota != null ? numero(f.nota, 1) : '—',
    f.hecha ? f.semaforo || '—' : '',
    f.hecha ? recortar(f.resumen, 80) : '',
  ]);
  console.log(`Proyecto: ${a.nombre} (${slug})`);
  console.log(`Carpeta: proyectos/${slug}/\n`);
  console.log(tablaMd(['#', 'Fase', 'Estado', 'Nota', 'Semáforo', 'Resumen'], filas));
  console.log('');
  if (n.nota != null) {
    const prov = n.cobertura < 1 ? ` (provisional: hay fases puntuables sin hacer, ${numero(n.cobertura * 100)} % del peso)` : '';
    console.log(`Nota ponderada: ${numero(n.nota, 1)}/5${prov}`);
    console.log(`Veredicto sugerido por las reglas: ${n.veredicto_sugerido}`);
  }
  if (n.veredicto_final) console.log(`Veredicto final (11-veredicto.md): ${n.veredicto_final}`);
  if (n.bloqueantes.length) {
    console.log(`\nBloqueantes encontrados en las fases (${n.bloqueantes.length}):`);
    for (const b of n.bloqueantes) console.log(`  - [${b.fase}] ${b.texto}`);
  }
  if (n.veredicto_final) {
    console.log(`\nBloqueantes que el veredicto deja abiertos (${n.abiertos.length}):${n.abiertos.length ? '' : ' ninguno'}`);
    for (const t of n.abiertos) console.log(`  - ${t}`);
  }
  const faltan = a.datos.filter((d) => !d.existe);
  if (faltan.length < a.datos.length) {
    console.log('\nArchivos de datos:');
    for (const d of a.datos) console.log(`  ${d.existe ? '✔' : '·'} ${d.archivo} (${d.que})`);
  }
  const avisos = a.fases.filter((f) => f.hecha && f.avisos.length);
  if (avisos.length) {
    console.log('\nAvisos de formato (corrígelos en el frontmatter):');
    for (const f of avisos) for (const av of f.avisos) console.log(`  - ${f.archivo}: ${av}`);
  }
  console.log(a.siguiente ? `\nSiguiente: /${a.siguiente.skill} ${slug}` : '\nTodas las fases están hechas.');
  console.log(panelOk ? 'Panel actualizado: panel.html' : 'Aviso: no se pudo actualizar el panel (prueba con node herramientas/panel.mjs)');
}

// ---------- Versiones (revalidar con cambios) ----------

function leerVersiones(dir) {
  const v = leerJsonSiExiste(join(dir, RUTA_VERSIONES));
  return Array.isArray(v?.versiones) ? v.versiones.filter((x) => x && Number.isFinite(Number(x.n))).sort((x, y) => x.n - y.n) : [];
}
function guardarVersiones(dir, lista) {
  escribirJson(join(dir, RUTA_VERSIONES), { versiones: lista });
}
function resumenDe(slug) {
  const a = analizar(slug);
  return resumenVersion(datosProyectoDe(a, a.archivos));
}

// Cuando la versión en marcha ya tiene veredicto, se guarda su resumen para compararla.
function cerrarVersionSiToca(slug) {
  const dir = join(DIR_PROYECTOS, slug);
  const lista = leerVersiones(dir);
  const ultima = lista[lista.length - 1];
  if (!ultima || ultima.estado !== 'en_marcha' || !existsSync(join(dir, '11-veredicto.md'))) return;
  Object.assign(ultima, { resumen: resumenDe(slug), estado: 'terminada' });
  guardarVersiones(dir, lista);
  console.log(`Versión ${ultima.n} cerrada: queda guardada para compararla con la siguiente.\n`);
}

function comandoVersion(args) {
  const slug = resolverSlug(args._[0]);
  const dir = join(DIR_PROYECTOS, slug);
  // Sin límite: lo escrito y los archivos adjuntos, enteros.
  const adjuntos = leerAdjuntos(args);
  const cambios = componerDocumento(typeof args.cambios === 'string' ? args.cambios : '', adjuntos);
  if (cambios.length < 10) fallo('Indica los cambios: node herramientas/proyecto.mjs version <slug> --cambios "He bajado el precio a 12 €" --rehacer precio (o --archivo cambios.md)');
  const doc = { texto: cambios, caracteres: cambios.length, escrito: typeof args.cambios === 'string' && Boolean(args.cambios.trim()), adjuntos: adjuntos.map((x) => ({ nombre: x.nombre, caracteres: x.contenido.length })) };
  const a = analizar(slug);
  if (!a.archivos['01-idea.md']) fallo(`El proyecto ${slug} no tiene ficha (01-idea.md): valídalo antes de revalidarlo.`);
  let lista = leerVersiones(dir);
  const ultima = lista[lista.length - 1];
  if (ultima && ultima.estado === 'en_marcha') fallo(`La versión ${ultima.n} sigue en marcha: termina sus fases y el veredicto (node herramientas/proyecto.mjs estado ${slug} la cierra).`);
  const n = ultima ? Number(ultima.n) : 1;
  const carpeta = carpetaVersion(n);
  // 1. Guarda la versión actual.
  const rutas = Object.keys(a.archivos).filter((r) => r !== RUTA_VERSIONES && !r.startsWith('versiones/') && !r.startsWith('cambios/') && !r.startsWith('entrada/'));
  for (const r of rutas) {
    const destino = join(dir, carpeta, r);
    mkdirSync(dirname(destino), { recursive: true });
    writeFileSync(destino, a.archivos[r], 'utf8');
  }
  if (!lista.length) lista = [{ n: 1, fecha: leerJsonSiExiste(join(dir, 'proyecto.json'))?.creado || hoy(), cambios: null, modo: modoDeArchivos(a.archivos) }];
  Object.assign(lista[lista.length - 1], { archivos: carpeta, resumen: resumenDe(slug), estado: 'terminada' });
  // 2. Qué se rehace (con lo que arrastra) y se borra.
  const validos = DEPARTAMENTOS.map((d) => d.id).filter((id) => id !== 'idea');
  const pedidos = String(args.rehacer || '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
  const raros = pedidos.filter((x) => !validos.includes(x));
  if (raros.length) fallo(`No conozco estas fases: ${raros.join(', ')}. Usa: ${validos.join(', ')}.`);
  const opciones = { mercadoCambia: Boolean(args['mercado-cambia']) };
  const rehacer = queRehacer(pedidos, opciones);
  const borrar = archivosARehacer(rehacer, rutas, opciones);
  for (const r of borrar) rmSync(join(dir, r), { force: true });
  const modo = args.modo === 'completo' || args.modo === 'rapido' ? args.modo : modoDeArchivos(a.archivos);
  lista.push({ n: n + 1, fecha: hoy(), cambios: cambiosCortos(cambios), archivo_cambios: rutaCambios(n + 1), caracteres: doc.caracteres, adjuntos: doc.adjuntos, resumen_cambios: null, rehechas: rehacer, modo, archivos: null, resumen: null, estado: 'en_marcha' });
  guardarVersiones(dir, lista);
  escribirEnPartes(dir, rutaCambios(n + 1), archivoCambios({ nombre: a.nombre }, n + 1, cambios, doc));
  // 3. Los cambios, en notas.md (los leen todas las fases).
  const notas = notasConCambios(a.archivos['notas.md'], n + 1, cambios, doc);
  if (notas) writeFileSync(join(dir, 'notas.md'), notas, 'utf8');
  actualizarPanel(true);
  const nombres = Object.fromEntries(FASES.map((f) => [f.id, f]));
  console.log(`Versión ${n} guardada en proyectos/${slug}/${carpeta} (${rutas.length} archivos). Empieza la versión ${n + 1}.`);
  console.log(`Los cambios, enteros (${cambios.length} caracteres${doc.adjuntos.length ? `, con ${doc.adjuntos.map((x) => x.nombre).join(', ')}` : ''}), en proyectos/${slug}/${rutaCambios(n + 1)}: léelos enteros antes de rehacer cada fase.`);
  console.log(`\nBorrados para rehacerlos: ${borrar.length ? borrar.join(', ') : 'ninguno'}.`);
  console.log('\nPasos:');
  console.log(`  1. Actualiza 01-idea.md con los cambios (ficha completa) y añade al final "## Cambios de la versión ${n + 1}".`);
  rehacer.forEach((id, i) => console.log(`  ${i + 2}. /${nombres[id].skill} ${slug}  · ${motivoArrastre(id, rehacer, opciones)}`));
  console.log(`\nCada fase rehecha lee sus informes de la versión ${n} en ${carpeta} y termina con "## Qué cambia respecto a la versión ${n}".`);
  if (rehacer.includes('clientes') && !opciones.mercadoCambia) console.log(`La sala de clientes mantiene la muestra (segmentos.json, personas.json): actualiza en segmentos.json "producto", "precio_referencia" y "contexto" con la oferta nueva y vuelve a entrevistar a las mismas personas.`);
  console.log(`Al terminar el veredicto, node herramientas/proyecto.mjs estado ${slug} cierra la versión ${n + 1}. Para el panel publicado: node herramientas/nube.mjs exportar ${slug} --borrar`);
}

// "Llevarla a 4,5" en un proyecto nuevo: la copia sale del proyecto de ahora y el original no se toca.
function comandoCopia(args) {
  const slug = resolverSlug(args._[0]);
  const a = analizar(slug);
  if (!a.archivos['11-veredicto.md']) fallo(`El proyecto ${slug} no tiene veredicto: valídalo antes de mejorarlo.`);
  const n = calcularNota(a);
  const lista = leerVersiones(join(DIR_PROYECTOS, slug));
  const ultima = lista[lista.length - 1];
  if (ultima && ultima.estado === 'en_marcha') fallo(`La versión ${ultima.n} de ${slug} sigue en marcha: termínala antes de copiarlo.`);
  const version = ultima ? Number(ultima.n) || 1 : 1;
  // Las copias de una copia cuelgan del proyecto original: <original>-mejora, -mejora-2...
  const padre = leerOrigen(a.archivos);
  const raiz = padre?.raiz?.slug ? padre.raiz : { slug, nombre: a.nombre };
  let k = 1;
  const slugDe = (i) => (i === 1 ? `${raiz.slug}-mejora` : `${raiz.slug}-mejora-${i}`);
  while (existsSync(join(DIR_PROYECTOS, slugDe(k)))) k++;
  const nuevo = slugDe(k);
  const nombre = typeof args.nombre === 'string' && args.nombre.trim() ? args.nombre.trim().slice(0, 120) : `${raiz.nombre} · mejora${k > 1 ? ` ${k}` : ''}`;
  const origen = { slug, nombre: a.nombre, version, nota: n.nota_final ?? n.nota, veredicto: n.veredicto_final || n.veredicto_sugerido || null, fecha: hoy(), raiz };
  const dir = join(DIR_PROYECTOS, nuevo);
  for (const [r, texto] of Object.entries(archivosDeRama(a.archivos, { desde: slug, hacia: nuevo, nombre, origen, modo: modoDeArchivos(a.archivos) }))) {
    mkdirSync(dirname(join(dir, r)), { recursive: true });
    writeFileSync(join(dir, r), texto, 'utf8');
  }
  escribirJson(join(dir, 'proyecto.json'), { nombre, slug: nuevo, creado: hoy(), actualizado: hoy(), fases: {} });
  actualizarPanel(true);
  console.log(`OK: copia de «${a.nombre}» (versión ${version}${origen.nota != null ? `, ${numero(origen.nota, 1)}/5` : ''}) para mejorarla. El original no se toca.`);
  console.log(`slug: ${nuevo}`);
  console.log(`carpeta: proyectos/${nuevo}/`);
  console.log(`\nTrabaja la mejora en la copia: escribe el plan en proyectos/${nuevo}/mejora.md y revalida con node herramientas/proyecto.mjs version ${nuevo} --cambios "..." --rehacer <fases>.`);
}

// "Llevarla a 4,5": la prueba de los caminos con los simuladores de la oficina, como en el panel. Primero
// deja las entrevistas que faltan (las mismas personas de la muestra, ante la oferta de cada camino); con
// sus respuestas, simula el mercado y hace las cuentas de cada camino frente a lo de ahora.
async function comandoPrueba(args) {
  const slug = resolverSlug(args._[0]);
  const a = analizar(slug);
  if (!a.archivos['11-veredicto.md']) fallo(`El proyecto ${slug} no tiene veredicto: valídalo antes de mejorarlo.`);
  if (typeof args.caminos !== 'string') fallo('Falta --caminos caminos.json: los caminos de Dirección, con su oferta, su público y sus cuentas (el mismo JSON que en el panel).');
  const ruta = resolve(args.caminos);
  if (!existsSync(ruta)) fallo(`No encuentro ${args.caminos}.`);
  const p = { slug, nombre: a.nombre, meta: {}, archivos: a.archivos, versiones: {}, fuentes: {}, ficha: { moneda: jsonDe(a.archivos, 'precio.json')?.moneda || 'EUR' } };
  let caminos;
  try {
    caminos = procesarTallerCaminos(p, '```json\n' + readFileSync(ruta, 'utf8') + '\n```', { camino: 'mejor' }).caminos;
  } catch (e) {
    fallo(`${args.caminos}: ${e.message}`);
  }
  const sup = jsonDe(a.archivos, 'finanzas-supuestos.json');
  const cfg = jsonDe(a.archivos, 'clientes/segmentos.json');
  const muestra = muestraPrueba(p);
  if (!sup || !cfg || muestra.length < 10) fallo('Para la prueba hacen falta las respuestas de la sala de clientes (clientes/) y finanzas-supuestos.json.');
  const dir = join(DIR_PROYECTOS, slug, 'taller');
  mkdirSync(dir, { recursive: true });
  const { conIva, iva } = ivaDe(p);
  const capital = capitalDe(p);
  const comprobadas = enlacesComprobados(p);
  const t = { caminos: caminos.map((c) => ({ ...c, r: cuentasCamino(c, { capital, comprobadas, conIva, iva }) })), pruebas: {} };
  const loteDe = (c) => muestraPrueba(p, c.publico === 'parte' ? c.segmentos : null);
  const probable = (c) => c.publico !== 'otro' && c.oferta?.precio > 0 && loteDe(c).length >= 10;
  // Las entrevistas que faltan: el mismo encargo que hace la oficina del panel.
  const faltan = t.caminos.filter((c) => probable(c) && !existsSync(join(dir, `respuestas-${c.id}.jsonl`)));
  for (const c of faltan) writeFileSync(join(dir, `entrevista-${c.id}.md`), promptRespuestas(p, cfgDeCamino(cfg, c), loteDe(c)) + '\n', 'utf8');
  if (faltan.length) {
    console.log(`Faltan las entrevistas de ${faltan.map((c) => c.id).join(', ')}: las mismas personas de la muestra ante la oferta de cada camino.`);
    for (const c of faltan) console.log(`- Lee proyectos/${slug}/taller/entrevista-${c.id}.md y responde como dice en proyectos/${slug}/taller/respuestas-${c.id}.jsonl (una línea JSON por persona).`);
    console.log(`Después vuelve a ejecutar: node herramientas/proyecto.mjs prueba ${slug} --caminos ${args.caminos}`);
    return;
  }
  const probar = (opciones) => probarConSimuladores(p, sup, { comprobadas, ...opciones }).catch((e) => ({ error: e.message }));
  t.pruebas.ACTUAL = await probar({ lineas: respuestasDe(p, muestra.map((x) => x.id)) });
  for (const c of t.caminos) {
    if (c.publico === 'otro') t.pruebas[c.id] = { error: 'es para otro público, que no está en la muestra de clientes' };
    else if (!(c.oferta?.precio > 0)) t.pruebas[c.id] = { error: 'no dice su precio' };
    else if (!probable(c)) t.pruebas[c.id] = { error: `solo hay ${loteDe(c).length} personas de su público en la muestra (hacen falta 10)` };
    else {
      const lote = loteDe(c);
      const lineas = lineasRespuesta(readFileSync(join(dir, `respuestas-${c.id}.jsonl`), 'utf8'), lote);
      t.pruebas[c.id] = lineas.length < 10 ? { error: `solo ${lineas.length} personas respondieron en el formato esperado` } : await probar({ camino: c, lineas, lineasAhora: c.publico === 'parte' ? respuestasDe(p, lote.map((y) => y.id)) : null });
    }
  }
  const tabla = tablaPrueba(t, p.ficha.moneda);
  const mejoran = caminosQueMejoran(t);
  const conclusion = mejoran == null ? 'No se ha podido probar lo de ahora: no hay con qué comparar los caminos.' : mejoran.length ? `Mejoran lo de ahora: ${mejoran.join(', ')}. Dirección solo puede elegir entre ellos.` : 'Ningún camino mejora lo de ahora: no se revalida. Explica en mejora.md por qué, con estas cifras, y qué haría falta.';
  writeFileSync(join(dir, 'prueba.md'), `# La prueba con los simuladores\n\n${tabla}\n\n${conclusion}\n`, 'utf8');
  escribirJson(join(dir, 'prueba.json'), { fecha: hoy(), caminos: t.caminos.map((c) => ({ id: c.id, nombre: c.nombre, publico: c.publico, cuentas: c.r })), pruebas: t.pruebas, mejoran });
  console.log(tabla);
  console.log(`\n${conclusion}`);
  console.log(`(Guardado en proyectos/${slug}/taller/prueba.md y prueba.json; pon la tabla en mejora.md, en "## La prueba con los simuladores".)`);
}

function comandoNota(args) {
  const slug = resolverSlug(args._[0]);
  const a = analizar(slug);
  const n = calcularNota(a);
  guardarMeta(a, n);
  actualizarPanel(true);
  if (args.json) {
    console.log(JSON.stringify(n, null, 2));
    return;
  }
  console.log(`Nota global de ${a.nombre} (${slug})\n`);
  console.log(
    tablaMd(
      ['Fase', 'Peso', 'Nota', 'Semáforo'],
      n.detalle.map((d) => [d.nombre, `${numero(d.peso * 100)} %`, d.nota == null ? 'sin hacer' : numero(d.nota, 1), d.semaforo || '—']),
    ),
  );
  console.log('');
  if (n.nota == null) {
    console.log('Aún no hay fases puntuadas.');
    return;
  }
  console.log(`Nota ponderada: ${numero(n.nota, 1)}/5 (fases hechas: ${numero(n.cobertura * 100)} % del peso)`);
  console.log(`Fases en rojo: ${n.rojos.length ? n.rojos.join(', ') : 'ninguna'}`);
  console.log(`Bloqueantes: ${n.bloqueantes.length}`);
  for (const b of n.bloqueantes) console.log(`  - [${b.fase}] ${b.texto}`);
  console.log(`\nVeredicto sugerido: ${n.veredicto_sugerido}`);
  console.log(
    'Reglas: ≥3,8 ADELANTE · ≥3,0 ADELANTE CON CAMBIOS · ≥2,0 VALIDAR PRIMERO · <2,0 NO.\n' +
      'Con bloqueantes no puede ser ADELANTE a secas. Si clientes o finanzas están en rojo, como mucho VALIDAR PRIMERO.\n' +
      'Es una sugerencia: el veredicto final lo decide /veredicto razonándolo.',
  );
}

function comandoIndice() {
  const proyectos = listarProyectos();
  const filas = [];
  for (const slug of proyectos) {
    const a = analizar(slug);
    if (!a.fases.some((f) => f.hecha) && !a.meta.nombre) continue;
    const n = calcularNota(a);
    const meta = guardarMeta(a, n);
    const hechas = a.fases.filter((f) => f.hecha).length;
    const nota = n.nota_final ?? n.nota;
    const veredicto = n.veredicto_final || (n.cobertura >= 0.999 && n.veredicto_sugerido ? `${n.veredicto_sugerido} (sugerido)` : 'En curso');
    const enlace = existsSync(join(a.dir, '11-veredicto.md')) ? `${slug}/11-veredicto.md` : `${slug}/01-idea.md`;
    filas.push({ nota, final: Boolean(n.veredicto_final), actualizado: meta.actualizado, celdas: [`[${a.nombre}](${enlace})`, nota == null ? '—' : numero(nota, 1), veredicto, `${hechas}/${FASES.length}`, String(n.abiertos.length), meta.actualizado] });
  }
  filas.sort(ordenarRanking);
  const tabla = filas.length
    ? tablaMd(['#', 'Proyecto', 'Nota', 'Veredicto', 'Fases', 'Bloqueantes', 'Actualizado'], filas.map((f, i) => [i + 1, ...f.celdas]))
    : 'Todavía no hay proyectos. Empieza con `/validar` o `/idea`.';
  const texto =
    `# Mis proyectos\n\nRanking generado el ${hoy()} con \`node herramientas/proyecto.mjs indice\`.\n\n${tabla}\n\n` +
    'Primero, los proyectos con veredicto final; después, los que están en curso. Nota de 0 a 5 (provisional mientras falten fases). "Sugerido": están todas las fases, pero falta /veredicto. Bloqueantes: los que siguen abiertos.\n';
  escribirTexto(join(DIR_PROYECTOS, 'README.md'), texto);
  console.log(texto);
  actualizarPanel();
}

const [comando, ...resto] = process.argv.slice(2);
const opciones = leerOpciones(resto);
switch (comando) {
  case 'nuevo':
    comandoNuevo(opciones);
    break;
  case 'ultimo':
    comandoUltimo();
    break;
  case 'estado':
    comandoEstado(opciones);
    break;
  case 'nota':
    comandoNota(opciones);
    break;
  case 'indice':
    comandoIndice();
    break;
  case 'version':
    comandoVersion(opciones);
    break;
  case 'copia':
    comandoCopia(opciones);
    break;
  case 'prueba':
    await comandoPrueba(opciones);
    break;
  default:
    console.log(AYUDA);
    if (comando && comando !== 'ayuda' && comando !== '--help') process.exit(1);
}
