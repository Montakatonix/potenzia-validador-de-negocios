// El motor de la oficina: lleva una idea por los 11 departamentos con Claude (capacidad "sample"
// del panel publicado), hace las cuentas con el núcleo y guarda cada paso en la base de datos del
// panel, así que el proyecto aparece en el panel y se puede seguir desde el chat.
// Sin Node: se ejecuta en el navegador. db y sample se inyectan (se pueden simular en pruebas).
import { ErrorValidador, hoy, slugify, numero, dinero, porcentaje, recortar, leerFrontmatter, num, tasa } from '../nucleo/util.mjs';
import { analizarArchivos } from '../nucleo/estado.mjs';
import { documentosNube, idArchivo, datosProyectoDe, resumenVersion, RUTA_VERSIONES, carpetaVersion } from '../nucleo/panel.mjs';
import * as F from './fases.mjs';
import { normalizarDecision } from '../nucleo/clientes.mjs';
import { simularMercadoPoco, informeMercado, fraseMercado } from '../nucleo/mercado.mjs';
import { esAntigua, esOficial, fechaEnTexto } from '../nucleo/fundamentos.mjs';

const { DEPARTAMENTOS, departamento } = F;
const MAX_TABLON = 60;

// Los errores de Claude que paran la oficina, con el texto para el usuario.
const ERRORES_SAMPLE = {
  not_granted: 'El panel no tiene permiso para usar Claude. Al empezar te lo pregunta: dale a permitir y vuelve a intentarlo.',
  sampling_disabled: 'Claude no está disponible para esta cuenta desde el panel.',
  not_declared: 'Esta versión del panel no puede usar Claude.',
  capability_disabled: 'Desde aquí el panel no puede usar Claude. Ábrelo en claude.ai o en la app de Claude.',
  capability_removed: 'Desde aquí el panel no puede usar Claude. Ábrelo en claude.ai o en la app de Claude.',
  session_expired: 'Tu sesión de Claude ha caducado: vuelve a iniciar sesión y continúa.',
  refused: 'Claude no ha querido responder a esta parte. Revisa la idea y vuelve a intentarlo.',
  prompt_too_large: 'Este proyecto tiene demasiado texto para enviarlo de una vez.',
  empty_completion: 'Claude no ha devuelto nada en esta parte.',
  upstream_error: 'Ha fallado la conexión con Claude.',
};

export function nuevoIdEjecucion() {
  return `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

function ahora() {
  return new Date().toISOString();
}

function limpiarActividad(texto) {
  const t = String(texto || '')
    .replace(/```[\s\S]*$/, ' ')
    .replace(/[#*_>`|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return t.length > 160 ? `…${t.slice(-159)}` : t;
}

export class Motor {
  // db: el de claude.use('db'); sample: el de claude.use('sample'); avisar(evento, datos): para la vista.
  // web: { buscar({objetivo, consultas}, signal), leer({urls, objetivo}, signal) } o null si no hay internet.
  constructor({ db, sample, web = null, titular, avisar = () => {} }) {
    this.db = db;
    this.sample = sample;
    this.web = web;
    this.webCaida = null;
    this.compacto = false; // resultados de la web más cortos (si no cabían en una llamada)
    this.titular = titular || `t${Math.random().toString(36).slice(2, 10)}`;
    this.avisar = avisar;
    this.run = null; // estado de la ejecución (lo que se guarda en oficina/<id>)
    this.p = null; // el proyecto: slug, nombre, ficha, meta y archivos
    this.controles = new Set();
    this.parar = false;
    this.activo = false;
    this.guardando = null;
    this.sucio = false;
    this.ultimoGuardado = 0;
    this.temporizador = null;
    this.textos = {};
    this.truncada = false; // la última respuesta de Claude se cortó por larga
    this.siguiente = null; // la próxima ronda de una mejora
  }

  // ---------- Estado y guardado ----------

  emitir() {
    this.avisar('estado', this.run);
  }

  apuntar(tipo, texto, { de = null, a = [] } = {}) {
    this.run.tablon.push({ t: ahora(), tipo, de, a, texto: recortar(texto, 300) });
    if (this.run.tablon.length > MAX_TABLON) this.run.tablon.splice(0, this.run.tablon.length - MAX_TABLON);
  }

  dep(id) {
    return this.run.deps[id];
  }

  cambiarDep(id, cambios) {
    Object.assign(this.run.deps[id], cambios);
  }

  // Guarda oficina/<id>, sin solapar escrituras y como mucho cada pocos segundos (salvo "ya").
  async guardar(ya = false) {
    if (!this.run) return;
    this.run.actualizado = ahora();
    this.emitir();
    if (this.guardando) {
      this.sucio = true;
      return this.guardando;
    }
    const espera = ya ? 0 : Math.max(0, 3000 - (Date.now() - this.ultimoGuardado));
    if (espera > 0) {
      if (!this.temporizador) this.temporizador = setTimeout(() => {
        this.temporizador = null;
        this.guardar(true);
      }, espera);
      return;
    }
    clearTimeout(this.temporizador);
    this.temporizador = null;
    const ref = this.db.collection('oficina').doc(this.run.id);
    const cuerpo = JSON.parse(JSON.stringify(this.run));
    delete cuerpo.parar;
    delete cuerpo.creadoEnBd;
    this.guardando = (this.run.creadoEnBd ? ref.update(cuerpo) : ref.set({ ...cuerpo, parar: false }))
      .then(() => {
        this.run.creadoEnBd = true;
      })
      .catch((e) => {
        // Si la base de datos falla, la oficina sigue: se reintenta en el siguiente guardado.
        this.avisar('aviso', `No se pudo guardar el estado de la oficina (${e?.code || e?.message || e}).`);
      })
      .finally(() => {
        this.ultimoGuardado = Date.now();
        this.guardando = null;
        if (this.sucio) {
          this.sucio = false;
          this.guardar();
        }
      });
    return this.guardando;
  }

  async esperarGuardado() {
    while (this.guardando || this.temporizador) {
      if (this.temporizador) await this.guardar(true);
      else await this.guardando;
    }
  }

  // Escribe los archivos nuevos o cambiados del proyecto y el documento que dibuja el panel.
  async guardarArchivos(nuevos) {
    const p = this.p;
    for (const [ruta, contenido] of Object.entries(nuevos)) p.archivos[ruta] = contenido;
    p.meta = { ...p.meta, nombre: p.nombre, slug: p.slug, creado: p.meta?.creado || hoy(), actualizado: hoy() };
    const a = analizarArchivos(p.slug, p.archivos, p.meta);
    const docs = documentosNube(a, p.archivos);
    const rutas = new Set(Object.keys(nuevos));
    const pendientes = docs.archivos.filter((d) => rutas.has(d.cuerpo.ruta));
    for (let i = 0; i < pendientes.length; i += 3) {
      await Promise.all(pendientes.slice(i, i + 3).map((d) => this.escribir('archivos', d.id, d.cuerpo)));
    }
    await this.escribir('proyectos', p.slug, docs.proyecto);
  }

  async escribir(coleccion, id, cuerpo) {
    try {
      await this.db.collection(coleccion).doc(id).set(cuerpo);
    } catch (e) {
      if (e?.code === 'unavailable') {
        await new Promise((r) => setTimeout(r, 800 + Math.random() * 1200));
        await this.db.collection(coleccion).doc(id).set(cuerpo);
      } else if (e?.code === 'quota_exceeded') throw new ErrorValidador('La base de datos del panel está llena. Borra algún proyecto antiguo para seguir.');
      else throw e;
    }
  }

  // ---------- Claude ----------

  async llamar(depId, prompt, { tier = 'default', mostrar = true, actividad: conActividad = true, alTexto = null, herramientas = false } = {}) {
    if (this.parar) throw { code: 'cancelled' };
    const ctl = new AbortController();
    this.controles.add(ctl);
    let tools = herramientas && this.p.web && this.web && !this.webCaida ? this.herramientasWeb(depId) : null;
    try {
      const pedir = () =>
        this.sample(prompt, {
          modelTier: tier,
          cache: false,
          signal: ctl.signal,
          ...(tools ? { tools } : {}),
          onText: ({ text }) => {
            if (!mostrar) return;
            this.textos[depId] = text;
            this.avisar('texto', { dep: depId, text });
            if (alTexto) alTexto(text);
            if (!conActividad) return;
            const actividad = limpiarActividad(text);
            if (actividad && this.dep(depId).actividad !== actividad) {
              this.cambiarDep(depId, { actividad });
              this.guardar();
            }
          },
        });
      let r;
      try {
        r = await pedir();
      } catch (e) {
        // Un fallo de conexión se reintenta una vez; lo demás para la oficina.
        if (this.parar) throw e;
        if (tools && e?.code === 'tools_unavailable') {
          // Desde aquí Claude no puede usar herramientas: la oficina sigue sin internet.
          this.sinWeb('tools_unavailable');
          tools = null;
        } else if (tools && e?.code === 'prompt_too_large') {
          // Lo leído en la web no cabe en una llamada: se repite con resultados más cortos.
          this.compacto = true;
          this.apuntar('aviso', `${departamento(depId).sala}: demasiado texto de la web de una vez. Repite la búsqueda con resultados más cortos.`, { de: depId });
          await this.guardar();
        } else if (e?.code === 'upstream_error') {
          await new Promise((res) => setTimeout(res, 3000));
        } else throw e;
        r = await pedir();
      }
      this.truncada = Boolean(r?.truncated);
      return r.text;
    } finally {
      this.controles.delete(ctl);
    }
  }

  // ---------- Internet ----------

  // Las dos herramientas que la oficina da a los departamentos que investigan. Cada búsqueda y
  // cada lectura se apuntan en el tablón, y las páginas vistas quedan como fuentes del informe.
  herramientasWeb(depId) {
    const sala = departamento(depId).sala;
    const vistas = (this.p.fuentes[depId] ??= new Map());
    const anotar = (payload, leidas = []) => {
      const visitar = (x, nivel = 0) => {
        if (!x || typeof x !== 'object' || nivel > 6) return;
        if (Array.isArray(x)) return x.forEach((y) => visitar(y, nivel + 1));
        if (typeof x.url === 'string') {
          const k = F.normalizarUrl(x.url);
          // Sin fecha del buscador, vale la que lleve la dirección (".../2019/05/...").
          const fecha = (typeof x.publish_date === 'string' && /^\d{4}/.test(x.publish_date) ? x.publish_date.slice(0, 10) : null) || fechaEnTexto(x.url);
          if (k && !vistas.has(k)) vistas.set(k, { url: x.url, titulo: typeof x.title === 'string' ? x.title.slice(0, 120) : '', fecha, leida: false, citada: false });
          else if (k && fecha && !vistas.get(k).fecha) vistas.get(k).fecha = fecha;
        }
        for (const v of Object.values(x)) if (v && typeof v === 'object') visitar(v, nivel + 1);
      };
      visitar(payload);
      const texto = typeof payload === 'string' ? payload : JSON.stringify(payload ?? '');
      for (const m of texto.matchAll(/https?:\/\/[^\s"'<>\\)\]]+/g)) {
        const k = F.normalizarUrl(m[0]);
        if (k && !vistas.has(k)) vistas.set(k, { url: m[0], titulo: '', fecha: fechaEnTexto(m[0]), leida: false, citada: false });
      }
      for (const u of leidas) {
        const k = F.normalizarUrl(u);
        if (!k) continue;
        const f = vistas.get(k) || { url: u, titulo: '', fecha: null, citada: false };
        f.leida = true;
        vistas.set(k, f);
      }
    };
    // Lo que lee Claude de cada página se guarda (en memoria): con eso se comprueba después que las
    // cifras que cita están de verdad en esa página.
    const recordar = (url, t) => {
      const k = F.normalizarUrl(url);
      if (!k || !t) return;
      const f = vistas.get(k) || { url, titulo: '', fecha: null, leida: false, citada: false };
      f.texto = `${f.texto ? `${f.texto}\n` : ''}${t}`.slice(-40000);
      vistas.set(k, f);
    };
    // Parallel Search devuelve {results: [{url, title, publish_date, excerpts: [...]}]}: se resume para
    // que Claude reciba lo útil, gaste menos y quepa en lo que admite una herramienta (32 KB).
    const comoTexto = (payload, porResultado, maxResultados) => {
      const corto = this.compacto ? 0.5 : 1;
      const res = Array.isArray(payload?.results) ? payload.results : null;
      const t = res
        ? JSON.stringify(res.slice(0, maxResultados).map((r) => {
            const fecha = r.publish_date || fechaEnTexto(r.url) || null;
            return {
              url: r.url,
              titulo: String(r.title || '').replace(/\s+/g, ' ').trim().slice(0, 160),
              fecha,
              ...(fecha && esAntigua(fecha) && !esOficial(r.url) ? { antigua: 'de hace más de 2 años: puede estar desactualizada' } : {}),
              extractos: (() => {
                const e = (Array.isArray(r.excerpts) ? r.excerpts.join('\n…\n') : String(r.excerpts || r.full_content || ''))
                  .replace(/[ \t]+/g, ' ')
                  .replace(/\n{3,}/g, '\n\n')
                  .slice(0, Math.round(porResultado * corto));
                recordar(r.url, `${String(r.title || '')}\n${e}`);
                return e;
              })(),
            };
          }))
        : typeof payload === 'string' ? payload : JSON.stringify(payload ?? '');
      return F.ajustarBytes(t, this.compacto ? 14000 : 26000);
    };
    return [
      {
        name: 'buscar_en_la_web',
        description: 'Busca en internet y devuelve resultados con su URL, título, fecha y extractos. Úsala para encontrar datos reales y actuales: competidores, precios, reseñas, normativa oficial, alquileres, comisiones, población o si un nombre está cogido. Pon el año en las búsquedas de precios y cifras.',
        inputSchema: {
          type: 'object',
          properties: {
            objetivo: { type: 'string', description: 'Qué quieres averiguar, en una frase.' },
            consultas: { type: 'array', items: { type: 'string' }, description: '2-3 búsquedas cortas (3-6 palabras), en el idioma del lugar.' },
          },
          required: ['objetivo', 'consultas'],
        },
        execute: async (input, ctx) => {
          // Parallel pide consultas cortas y sin frases entre comillas.
          const consultas = (Array.isArray(input?.consultas) ? input.consultas : [input?.consultas])
            .map((q) => String(q || '').replace(/["«»“”„]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120))
            .filter(Boolean)
            .slice(0, 4);
          if (!consultas.length) throw new Error('Indica al menos una consulta.');
          const objetivo = String(input?.objetivo || consultas.join('; ')).slice(0, 300);
          this.apuntar('busqueda', `${sala} busca: ${consultas.map((q) => `«${q}»`).join(' · ')}`, { de: depId });
          this.cambiarDep(depId, { actividad: `Busca en la web: «${consultas[0]}»` });
          this.guardar();
          try {
            const payload = await this.web.buscar({ objetivo, consultas }, ctx?.signal);
            const max = this.compacto ? 4 : 8;
            // Solo cuentan como vistas las páginas que se le pasan a Claude.
            anotar(Array.isArray(payload?.results) ? { results: payload.results.slice(0, max) } : payload);
            return comoTexto(payload, 1500, max);
          } catch (e) {
            throw new Error(this.falloWeb(e));
          }
        },
      },
      {
        name: 'leer_paginas',
        description: 'Lee en directo páginas web concretas (hasta 5 URLs) y devuelve lo útil para tu objetivo. Úsala para sacar precios, reseñas, cifras o requisitos de una web: un fragmento de búsqueda no es una fuente.',
        inputSchema: {
          type: 'object',
          properties: {
            urls: { type: 'array', items: { type: 'string' }, description: 'URLs completas (https://...).' },
            objetivo: { type: 'string', description: 'Qué buscas en esas páginas.' },
          },
          required: ['urls'],
        },
        execute: async (input, ctx) => {
          const urls = (Array.isArray(input?.urls) ? input.urls : [input?.urls]).map((u) => String(u || '').trim()).filter((u) => /^https?:\/\//i.test(u)).slice(0, 5);
          if (!urls.length) throw new Error('Indica URLs completas que empiecen por https://');
          this.apuntar('lectura', `${sala} lee: ${urls.map(F.dominioDe).join(', ')}`, { de: depId });
          this.cambiarDep(depId, { actividad: `Lee: ${F.dominioDe(urls[0])}` });
          this.guardar();
          try {
            const payload = await this.web.leer({ urls, objetivo: String(input?.objetivo || '').slice(0, 200) }, ctx?.signal);
            anotar(payload, urls);
            return comoTexto(payload, 3500, 5);
          } catch (e) {
            throw new Error(this.falloWeb(e));
          }
        },
      },
    ];
  }

  // Lo que se le dice a Claude cuando falla la web. Si el conector deja de estar disponible, la
  // oficina sigue sin internet (y el veredicto no podrá ser "adelante").
  falloWeb(e) {
    const codigo = e?.code || '';
    const caida = ['server_not_connected', 'not_in_manifest', 'needs_reauth', 'blocked_by_policy', 'approval_required', 'not_granted', 'capability_disabled', 'capability_removed', 'server_not_found', 'selection_required'].includes(codigo);
    if (caida) {
      this.sinWeb(codigo);
      return 'La búsqueda en la web no está disponible ahora. Sigue sin ella y marca [POR VERIFICAR] lo que no hayas podido comprobar.';
    }
    return `La búsqueda ha fallado (${e?.message || codigo || 'error'}). Prueba otra consulta o sigue con lo que tengas.`;
  }

  // Apaga la web para el resto de la validación y lo deja dicho en el tablón (una sola vez).
  sinWeb(codigo) {
    if (this.webCaida) return;
    this.webCaida = codigo;
    const motivo =
      codigo === 'needs_reauth'
        ? 'hay que volver a conectar Parallel Search'
        : codigo === 'approval_required' || codigo === 'not_in_manifest'
          ? 'no se ha dado permiso al panel para usarla'
          : codigo === 'tools_unavailable'
            ? 'desde aquí Claude no puede usar herramientas; prueba en claude.ai o en la app de Claude'
            : 'el conector Parallel Search no está disponible';
    this.apuntar('aviso', `La búsqueda en la web no está disponible (${motivo}). La oficina sigue sin ella: lo que no se haya comprobado queda por verificar y el veredicto no podrá ser «adelante».`);
    this.guardar();
  }

  // Pide y procesa; si la respuesta no se puede leer, lo intenta una vez más avisando a Claude.
  async pedirYProcesar(depId, prompt, procesar, opciones = {}) {
    const texto = await this.llamar(depId, prompt, opciones);
    try {
      return procesar(texto);
    } catch (e) {
      if (!(e instanceof ErrorValidador)) throw e;
      this.cambiarDep(depId, { actividad: 'Repasando el informe…' });
      this.apuntar('aviso', `${departamento(depId).sala}: la respuesta no se pudo leer (${e.message}). Se repite.`, { de: depId });
      await this.guardar();
      const otra = await this.llamar(depId, `${prompt}\n\nIMPORTANTE: tu respuesta anterior no se pudo leer (${e.message}). Sé más breve y termina SIEMPRE con el bloque \`\`\`json completo y válido.`, opciones);
      return procesar(otra);
    }
  }

  // ---------- Ejecución ----------

  estadoInicial(id, { modo, entrada, slug = null, nombre = null, ficha = null }) {
    const deps = {};
    for (const d of DEPARTAMENTOS) deps[d.id] = { estado: 'espera', nota: null, semaforo: null, destacado: '', actividad: '', inicio: null, fin: null };
    return {
      id,
      slug,
      nombre: nombre || 'Nueva idea',
      modo: modo === 'completo' ? 'completo' : 'rapido',
      n: modo === 'completo' ? 100 : 30,
      estado: 'en_marcha',
      fase: null,
      deps,
      tablon: [],
      preguntas: null,
      entrada: entrada || null,
      ficha,
      error: null,
      clientes: null,
      mercado: null,
      paleta: null,
      veredicto: null,
      nota: null,
      titular: this.titular,
      creado: ahora(),
      actualizado: ahora(),
      creadoEnBd: false,
    };
  }

  // Empieza una idea nueva desde el formulario.
  async empezar(entrada) {
    if (this.activo) throw new ErrorValidador('La oficina ya está trabajando en otra idea.');
    // Lo que escribe y los archivos que adjunta, enteros y sin límite de tamaño.
    const { adjuntos: crudos, ...resto } = entrada || {};
    const adjuntos = F.adjuntosLimpios(crudos);
    const escrito = String(resto.idea || '').replace(/\r\n?/g, '\n').trim();
    const doc = F.componerDocumento(escrito, adjuntos);
    if (doc.length < 15) throw new ErrorValidador('Cuéntame la idea con un poco más de detalle (qué vendes, a quién y dónde) o adjunta un archivo .md con el proyecto.');
    const e = { ...resto, idea: F.cambiosCortos(escrito), respuestas: [], respondida: Boolean(resto.sinPreguntas) };
    this.run = this.estadoInicial(nuevoIdEjecucion(), { modo: resto.modo, entrada: e });
    this.run.web = Boolean(this.web);
    this.p = { slug: null, nombre: 'Nueva idea', ficha: null, meta: {}, archivos: {}, web: Boolean(this.web), fuentes: {}, entradaTipo: e.tipo || null };
    this.apuntar('inicio', `Nueva idea en recepción (${this.run.modo === 'completo' ? 'modo completo: 100 entrevistas y 500.000 personas simuladas' : 'modo rápido: 30 entrevistas y 100.000 personas simuladas'}; ${this.web ? 'con búsqueda en la web' : 'sin internet: lo que dependa de la web quedará por verificar'}).`, { a: ['idea'] });
    await this.guardarDocumento(doc, { escrito: Boolean(escrito), adjuntos });
    await this.bloquear();
    return this.ejecutar();
  }

  // Sigue una ejecución guardada (o empieza una para un proyecto que se hizo en el chat).
  async continuar({ id = null, slug = null, modo = 'rapido' } = {}) {
    if (this.activo) throw new ErrorValidador('La oficina ya está trabajando en otra idea.');
    let run = null;
    if (id) {
      const s = await this.db.collection('oficina').doc(id).get();
      if (s.exists) run = JSON.parse(JSON.stringify(s.data()));
    }
    slug = slug || run?.slug || null;
    if (run) {
      run.creadoEnBd = true;
      run.titular = this.titular;
      run.error = null;
      if (run.estado !== 'preguntas') run.estado = 'en_marcha';
      for (const d of DEPARTAMENTOS) if (run.deps?.[d.id]?.estado === 'trabajando' || run.deps?.[d.id]?.estado === 'error') run.deps[d.id].estado = 'espera';
    } else {
      if (!slug) throw new ErrorValidador('No encuentro esa validación.');
      run = this.estadoInicial(nuevoIdEjecucion(), { modo, slug });
    }
    this.run = run;
    this.run.web = Boolean(this.web);
    this.p = { slug, nombre: run.nombre, ficha: run.ficha || null, meta: {}, archivos: {}, versiones: {}, web: Boolean(this.web), fuentes: {}, entradaTipo: run.revalidacion ? null : run.entrada?.tipo || null };
    if (slug) await this.cargarProyecto(slug);
    await this.cargarDocumento();
    if (run.creadoEnBd) await this.db.collection('oficina').doc(run.id).update({ parar: false }).catch(() => {});
    // Si estaba esperando las respuestas de recepción, se queda esperando (no se vuelve a preguntar).
    if (run.estado === 'preguntas') {
      this.emitir();
      return this.run;
    }
    this.apuntar('inicio', 'La oficina retoma el trabajo.', {});
    await this.bloquear();
    return this.ejecutar();
  }

  // ---------- El documento del usuario ----------
  // Lo que escribe y los archivos que adjunta, enteros. Si es largo no cabe dentro de la ejecución
  // (cada documento de la base de datos admite 256 KB): va en trozos a la colección "textos" y se
  // vuelve a leer al continuar. En el proyecto queda en entrada/documento.md o cambios/v<N>.md.
  async guardarDocumento(texto, { escrito = true, adjuntos = [] } = {}) {
    const info = { caracteres: texto.length, escrito, adjuntos: adjuntos.map((a) => ({ nombre: a.nombre, caracteres: a.contenido.length })), trozos: 0 };
    if (texto.length <= F.DOC_EN_EJECUCION) info.texto = texto;
    else {
      const trozos = F.trocearExacto(texto);
      for (let i = 0; i < trozos.length; i += 3) {
        await Promise.all(trozos.slice(i, i + 3).map((t, j) => this.escribir('textos', `${this.run.id}--doc-${i + j + 1}`, { run: this.run.id, i: i + j + 1, total: trozos.length, contenido: t })));
      }
      info.trozos = trozos.length;
    }
    this.run.documento = info;
    this.p.documento = { texto, caracteres: texto.length, escrito, adjuntos: info.adjuntos, lectura: null, lecturaPara: {} };
    if (adjuntos.length || texto.length > F.DOC_DIRECTO) {
      this.apuntar('dato', `Recepción recibe ${F.describirDocumento(info).replace(/^su /, 'tu ')} (${numero(texto.length)} caracteres)${texto.length > F.DOC_DIRECTO ? '. Es largo: lo leerá entero por partes y pasará a cada departamento lo que le sirve' : ''}.`, { de: 'idea' });
    }
  }

  async cargarDocumento() {
    const info = this.run.documento;
    const nuevo = (texto, extra = {}) => ({ texto, caracteres: texto.length, escrito: true, adjuntos: [], lectura: null, lecturaPara: {}, ...extra });
    if (!info) {
      // Ejecuciones de antes: el texto iba dentro.
      const t = String((this.run.revalidacion ? this.run.revalidacion.cambios : this.run.entrada?.idea) || '');
      this.p.documento = t.trim() ? nuevo(t) : null;
      return;
    }
    let texto = typeof info.texto === 'string' ? info.texto : null;
    if (texto == null && info.trozos) {
      const snaps = await Promise.all(Array.from({ length: info.trozos }, (_, i) => this.db.collection('textos').doc(`${this.run.id}--doc-${i + 1}`).get().catch(() => null)));
      if (snaps.every((x) => x?.exists)) texto = snaps.map((x) => String(x.data()?.contenido ?? '')).join('');
    }
    if (texto == null || texto.length !== info.caracteres) {
      // Si ya se guardó en el proyecto, de ahí.
      const rv = this.run.revalidacion;
      const ruta = rv ? (rv.version ? F.rutaCambios(rv.version) : null) : F.RUTA_ENTRADA;
      const guardado = ruta ? F.textoDeArchivoDoc(F.unirPartes(this.p.archivos, ruta)) : null;
      if (guardado != null) texto = guardado;
    }
    if (texto == null) throw new ErrorValidador('No encuentro entero el documento que pasaste. Descarta esta validación y vuelve a empezarla con tu texto o tu archivo.');
    this.p.documento = nuevo(texto, { escrito: info.escrito !== false, adjuntos: Array.isArray(info.adjuntos) ? info.adjuntos : [] });
  }

  // En una revalidación: el documento que pasó el usuario al validar el proyecto la primera vez.
  cargarOriginal() {
    const t = F.textoDeArchivoDoc(F.unirPartes(this.p.archivos, F.RUTA_ENTRADA));
    this.p.original = t && t.trim() ? { texto: t, caracteres: t.length, ...F.adjuntosDeDocumento(t), lectura: null, lecturaPara: {} } : null;
  }

  // Si el documento es largo, recepción lo lee entero por partes y apunta lo que sirve a cada
  // departamento. Cada parte leída se guarda (en "textos") para no repetirla si la oficina se corta,
  // y el resultado queda en el proyecto (ruta) para verlo y para no volver a leerlo.
  async asegurarLectura(d, { clave, titulo, max, ruta = null }) {
    if (!d || d.lectura || d.texto.length <= max) return;
    const huella = F.huellaDocumento(d.texto);
    const guardada = ruta ? F.unirPartes(this.p.archivos, ruta) : null;
    if (guardada && F.huellaDeLectura(guardada) === huella) {
      d.lectura = F.leerLectura(guardada);
      d.partes = F.partirTexto(d.texto).length;
      return;
    }
    const partes = F.partirTexto(d.texto);
    d.partes = partes.length;
    const lecturas = [];
    for (let k = 0; k < partes.length; k++) {
      const id = `${this.run.id}--lectura-${clave}-${k + 1}`;
      const s = await this.db.collection('textos').doc(id).get().catch(() => null);
      const x = s?.exists ? s.data() : null;
      let t = x && x.huella === huella && typeof x.contenido === 'string' ? x.contenido : null;
      if (t == null) {
        if (this.parar) throw { code: 'cancelled' };
        this.cambiarDep('idea', { estado: 'trabajando', actividad: `Leyendo ${titulo}: parte ${k + 1} de ${partes.length}…` });
        await this.guardar();
        t = await this.leerParte(d, partes[k], k + 1, partes.length, titulo);
        await this.escribir('textos', id, { run: this.run.id, clave, k: k + 1, total: partes.length, huella, contenido: t });
      }
      lecturas.push(F.leerLectura(t));
    }
    d.lectura = F.unirLecturas(lecturas);
    this.apuntar('dato', `Recepción ha leído ${titulo} entero (${numero(d.caracteres)} caracteres, en ${partes.length} ${partes.length === 1 ? 'parte' : 'partes'}) y pasa a cada departamento todo lo que le sirve.`, { de: 'idea' });
    if (ruta && this.p.slug) await this.guardarArchivos(F.archivosEnPartes(ruta, F.archivoLectura(titulo, d, d.lectura, huella)));
    await this.guardar();
  }

  async leerParte(d, parte, k, total, titulo) {
    const t = await this.llamar('idea', F.promptLectura(this.p, { titulo, k, total, parte, caracteres: d.caracteres }), { mostrar: false });
    if (!this.truncada || parte.length < 6000) return t;
    // Lo apuntado no cabía en una respuesta: esa parte se lee en dos mitades.
    const mitades = F.partirTexto(parte, Math.ceil(parte.length / 2) + 500);
    const r = [];
    for (const m of mitades) r.push(await this.leerParte(d, m, k, total, titulo));
    return r.join('\n\n');
  }

  // Antes de que trabaje un departamento: lo que le toca del documento del usuario (y, en una
  // revalidación, del documento del principio). Si no cabe, recepción se lo condensa sin perder datos.
  async documentoPara(depId) {
    const p = this.p;
    const dep = departamento(depId);
    const rv = this.run.revalidacion;
    // "lee": desde qué tamaño se lee por partes; "max": desde qué tamaño no le llega entero a este departamento.
    const recepcion = depId === 'idea';
    const docs = rv
      ? [
          { d: p.documento, clave: 'doc', titulo: 'tus cambios', cabecera: 'Lo que ha cambiado el usuario', lee: F.DOC_DIRECTO, max: recepcion ? F.DOC_RECEPCION : F.DOC_DIRECTO, ruta: rv.version ? F.rutaLecturaCambios(rv.version) : null },
          ...(recepcion ? [] : [{ d: p.original, clave: 'original', titulo: 'el documento del principio', cabecera: 'El proyecto que pasó el usuario al principio', lee: F.DOC_ORIGINAL, max: F.DOC_ORIGINAL, ruta: F.RUTA_LECTURA_ENTRADA }]),
        ]
      : [{ d: p.documento, clave: 'doc', titulo: 'tu documento', cabecera: 'Lo que ha pasado el usuario', lee: F.DOC_DIRECTO, max: recepcion ? F.DOC_RECEPCION : F.DOC_DIRECTO, ruta: p.slug ? F.RUTA_LECTURA_ENTRADA : null }];
    for (const { d, clave, titulo, cabecera, lee, max, ruta } of docs) {
      if (!d || d.texto.length <= lee) continue;
      await this.asegurarLectura(d, { clave, titulo, max: lee, ruta });
      if (d.texto.length <= max || d.lecturaPara[depId]) continue;
      const bloqueDe = () => (recepcion ? F.documentoParaRecepcion(d) : F.bloqueDocumento(dep, d, { titulo: cabecera, max }));
      if (bloqueDe().length <= Math.round(max * 1.2)) continue;
      // Lo suyo no cabe: recepción se lo condensa sin perder datos (y se guarda por si la oficina se corta).
      const id = `${this.run.id}--condensado-${clave}-${depId}`;
      const huella = F.huellaDocumento(d.texto);
      const s = await this.db.collection('textos').doc(id).get().catch(() => null);
      const x = s?.exists ? s.data() : null;
      let t = x && x.huella === huella && typeof x.contenido === 'string' ? x.contenido : null;
      if (t == null) {
        this.cambiarDep(depId, { actividad: recepcion ? `Ordenando lo que ha leído de ${titulo}…` : `Recepción le prepara lo suyo de ${titulo}…` });
        await this.guardar();
        t = await this.condensar(dep, titulo, bloqueDe(), Math.round(max * 0.8));
        await this.escribir('textos', id, { run: this.run.id, clave, dep: depId, huella, contenido: t });
      }
      d.lecturaPara[depId] = t;
    }
  }

  // Condensa para un departamento lo que recepción sacó de un documento largo. Si es enorme, por trozos.
  async condensar(dep, titulo, bloque, objetivo) {
    const TROZO = 120000;
    let texto = bloque;
    if (texto.length > TROZO) {
      const trozos = F.partirTexto(texto, TROZO);
      const parciales = [];
      for (const t of trozos) parciales.push(await this.condensar(dep, titulo, t, Math.max(6000, Math.round(objetivo / trozos.length) * 2)));
      texto = parciales.join('\n');
      if (texto.length <= objetivo * 1.2) return texto;
    }
    if (this.parar) throw { code: 'cancelled' };
    return (await this.llamar('idea', F.promptCondensar(this.p, dep, titulo, texto, objetivo), { mostrar: false })).trim();
  }

  // Los trozos y lecturas en "textos" solo sirven mientras dura la ejecución: lo que vale queda en el proyecto.
  async borrarTextos(id = this.run?.id) {
    if (!id) return;
    try {
      const snap = await this.db.collection('textos').where('run', '==', id).limit(1000).get();
      for (let i = 0; i < snap.docs.length; i += 5) await Promise.all(snap.docs.slice(i, i + 5).map((x) => this.borrarDoc('textos', x.id).catch(() => {})));
    } catch {
      // No pasa nada si quedan: se pueden borrar más tarde.
    }
  }

  // ---------- Revalidación ----------
  // El usuario escribe lo que ha cambiado desde la última validación. La oficina guarda la versión
  // actual para compararla, recepción actualiza la ficha y decide qué departamentos rehacen su
  // trabajo, y los demás se quedan como estaban.
  async revalidar({ slug, cambios, adjuntos: crudos = [], modo = null, nombre = null } = {}) {
    if (this.activo) throw new ErrorValidador('La oficina ya está trabajando en otra idea.');
    const adjuntos = F.adjuntosLimpios(crudos);
    const escrito = String(cambios || '').replace(/\r\n?/g, '\n').trim();
    const doc = F.componerDocumento(escrito, adjuntos);
    if (!slug) throw new ErrorValidador('Falta el proyecto que quieres revalidar.');
    if (doc.length < 10) throw new ErrorValidador('Cuenta qué has cambiado con un poco más de detalle o adjunta un archivo .md con los cambios.');
    this.run = this.estadoInicial(nuevoIdEjecucion(), { modo: modo || 'rapido', slug, nombre: nombre ? String(nombre).slice(0, 120) : null, entrada: { tipo: null, revalidar: true } });
    this.run.web = Boolean(this.web);
    // En la ejecución va un extracto; el documento entero, aparte (y en el proyecto: cambios/v<N>.md).
    this.run.revalidacion = { cambios: F.cambiosCortos(doc), modoPedido: modo || null, etapa: 'archivar', desde: null, version: null, rehacer: [], motivos: {}, resumenCambios: '', mercadoCambia: false, antes: null, despues: null };
    this.p = { slug, nombre: this.run.nombre, ficha: null, meta: {}, archivos: {}, versiones: {}, web: Boolean(this.web), fuentes: {}, entradaTipo: null };
    this.apuntar('inicio', `Revalidación con tus cambios (${this.web ? 'con búsqueda en la web' : 'sin internet: lo que dependa de la web quedará por verificar'}).`, { a: ['idea'] });
    await this.guardarDocumento(doc, { escrito: Boolean(escrito), adjuntos });
    await this.bloquear();
    return this.ejecutar();
  }

  leerVersiones() {
    try {
      const v = this.p.archivos[RUTA_VERSIONES] ? JSON.parse(this.p.archivos[RUTA_VERSIONES]) : null;
      return Array.isArray(v?.versiones) ? v.versiones.filter((x) => x && Number.isFinite(Number(x.n))).sort((a, b) => a.n - b.n) : [];
    } catch {
      return [];
    }
  }

  async guardarVersiones(lista) {
    await this.guardarArchivos({ [RUTA_VERSIONES]: JSON.stringify({ versiones: lista }, null, 2) + '\n' });
  }

  // Lo que se compara de la versión de ahora (nota, veredicto, cifras clave...).
  resumenActual() {
    const p = this.p;
    const a = analizarArchivos(p.slug, p.archivos, p.meta);
    return resumenVersion(datosProyectoDe(a, p.archivos));
  }

  async borrarDoc(coleccion, id) {
    try {
      await this.db.collection(coleccion).doc(id).delete();
    } catch (e) {
      if (e?.code === 'not_found') return;
      if (e?.code !== 'unavailable') throw e;
      await new Promise((r) => setTimeout(r, 800 + Math.random() * 1200));
      await this.db.collection(coleccion).doc(id).delete().catch((e2) => {
        if (e2?.code !== 'not_found') throw e2;
      });
    }
  }

  // Lo que necesitan los departamentos para rehacer su parte (va en el encabezado de sus prompts).
  contextoRevalidacion() {
    const rv = this.run.revalidacion;
    const anteriores = {};
    const carpeta = carpetaVersion(rv.desde);
    for (const d of DEPARTAMENTOS) {
      const t = this.p.versiones?.[carpeta + d.archivo];
      if (t != null) anteriores[d.archivo] = t;
    }
    return { version: rv.version, desde: rv.desde, cambios: rv.cambios, resumenCambios: rv.resumenCambios, motivos: rv.motivos || {}, antes: rv.antes || {}, anteriores, mejora: this.run.mejora ? { ronda: this.run.mejora.ronda, rondas: this.run.mejora.rondas } : null };
  }

  async prepararRevalidacion() {
    const rv = this.run.revalidacion;
    const p = this.p;
    if (!Object.keys(p.archivos).length) await this.cargarProyecto(this.run.slug);
    if (!p.archivos['01-idea.md']) throw new ErrorValidador('Este proyecto no tiene ficha: valídalo antes de revalidarlo.');
    if (p.ficha) this.run.ficha = p.ficha;
    if (p.original === undefined) this.cargarOriginal();
    // Una mejora empieza con el taller: si algún camino mejora lo de ahora en la prueba con los simuladores,
    // sus cambios son lo que se revalida (en un proyecto nuevo, la copia se hace después del taller). Las
    // mejoras empezadas antes de este cambio copiaban primero: se respeta su orden.
    if (rv.etapa === 'copiar' && !this.run.mejora?.plan) await this.crearRama();
    if (rv.etapa === 'estrategia') await this.estrategia();
    if (rv.etapa === 'copiar') await this.crearRama();
    if (rv.etapa === 'sin_revalidar') return;
    if (!p.documento) await this.cargarDocumento();
    const doc = p.documento;

    // 1. Guarda la versión actual (archivos y resumen) para poder compararla.
    if (rv.etapa === 'archivar') {
      let lista = this.leerVersiones();
      const ultima = lista[lista.length - 1];
      if (ultima && ultima.estado === 'en_marcha' && ultima.cambios === F.cambiosCortos(doc.texto)) {
        // Ya se guardó antes de cortarse.
        rv.desde = ultima.n - 1;
        rv.version = ultima.n;
      } else {
        const n = ultima ? Number(ultima.n) : 1;
        rv.desde = n;
        rv.version = n + 1;
        this.run.fase = 'idea';
        this.cambiarDep('idea', { estado: 'trabajando', inicio: ahora(), actividad: `Guardando la versión ${n} para compararla…` });
        await this.guardar(true);
        const modoAnterior = F.modoDeArchivos(p.archivos);
        if (!rv.modoPedido && modoAnterior) {
          this.run.modo = modoAnterior;
          this.run.n = modoAnterior === 'completo' ? 100 : 30;
        }
        rv.antes = this.resumenActual();
        const carpeta = carpetaVersion(n);
        // Lo que pasó el usuario (entrada/, cambios/) no cambia entre versiones: no se copia.
        const rutas = Object.keys(p.archivos).filter((r) => r !== RUTA_VERSIONES && r !== 'proyecto.json' && !r.startsWith('cambios/') && !r.startsWith('entrada/') && r !== F.RUTA_MEJORA && r !== F.RUTA_MEJORA_JSON && r !== F.RUTA_ORIGEN);
        for (let i = 0; i < rutas.length; i += 4) {
          await Promise.all(rutas.slice(i, i + 4).map((r) => this.escribir('archivos', idArchivo(p.slug, carpeta + r), { slug: p.slug, ruta: carpeta + r, tipo: 'version', contenido: String(p.archivos[r]) })));
        }
        for (const r of rutas) p.versiones[carpeta + r] = p.archivos[r];
        if (!lista.length) lista = [{ n: 1, fecha: p.meta?.creado || hoy(), cambios: null, modo: modoAnterior }];
        Object.assign(lista[lista.length - 1], { archivos: carpeta, resumen: rv.antes, estado: 'terminada' });
        const mj = this.run.mejora;
        lista.push({ n: n + 1, fecha: hoy(), cambios: F.cambiosCortos(doc.texto), archivo_cambios: F.rutaCambios(n + 1), caracteres: doc.caracteres, adjuntos: doc.adjuntos, ...(mj ? { mejora: { ronda: mj.ronda, rondas: mj.rondas, camino: mj.elegido?.nombre || null, tipo: mj.elegido?.tipo || null } } : {}), resumen_cambios: null, rehechas: null, modo: this.run.modo, archivos: null, resumen: null, estado: 'en_marcha' });
        // El documento entero (en varios archivos si es muy largo).
        await this.guardarArchivos(F.archivosEnPartes(F.rutaCambios(n + 1), F.archivoCambios(p, n + 1, doc.texto, doc)));
        await this.guardarVersiones(lista);
        this.apuntar('dato', `Recepción: la versión ${n} queda guardada para compararla (${numero(rutas.length)} archivos).`, { de: 'idea' });
      }
      if (!rv.antes) rv.antes = lista.find((x) => x.n === rv.desde)?.resumen || null;
      rv.etapa = 'recepcion';
      await this.guardar(true);
    }

    // 2. Recepción actualiza la ficha y decide quién rehace su trabajo.
    if (rv.etapa === 'recepcion') {
      this.run.fase = 'idea';
      this.cambiarDep('idea', { estado: 'trabajando', inicio: this.dep('idea').inicio || ahora(), actividad: 'Leyendo tus cambios…' });
      await this.guardar(true);
      // Si es largo, recepción lo lee entero por partes antes de decidir.
      await this.documentoPara('idea');
      this.cambiarDep('idea', { estado: 'trabajando', actividad: 'Leyendo tus cambios…' });
      const tipoAntes = p.ficha?.tipo || null;
      const r = await this.pedirYProcesar('idea', F.promptRevalidacion(p, { ...rv, antes: rv.antes || {} }), (t) => F.procesarRevalidacion(p, t));
      p.ficha = { ...(p.ficha || {}), ...r.ficha };
      this.run.ficha = p.ficha;
      const nuevos = { '01-idea.md': F.archivoIdea(p, r) };
      const notas = F.notasConCambios(p.archivos['notas.md'], rv.version, doc.texto, doc);
      if (notas) nuevos['notas.md'] = notas;
      await this.guardarArchivos(nuevos);
      const opciones = { mercadoCambia: r.mercadoCambia, tipoCambia: Boolean(tipoAntes && r.ficha.tipo !== tipoAntes) };
      // Si las cuentas no usan el dinero propio o el sueldo que dice la ficha, finanzas las rehace aunque no se pida.
      const desfase = F.finanzasDesfasadas(p, p.ficha);
      if (desfase && !r.rehacer.includes('finanzas')) {
        r.rehacer = [...r.rehacer, 'finanzas'];
        r.motivos = { ...r.motivos, finanzas: desfase };
      }
      const rehacer = F.queRehacer(r.rehacer, opciones);
      const motivos = {};
      for (const id of rehacer) motivos[id] = r.motivos[id] || F.motivoArrastre(id, rehacer, opciones);
      Object.assign(rv, { rehacer, motivos, resumenCambios: r.cambios, mercadoCambia: r.mercadoCambia });
      // Los que rehacen su trabajo empiezan de cero (lo anterior ya está guardado en la versión).
      const borrar = F.archivosARehacer(rehacer, Object.keys(p.archivos), opciones);
      for (const ruta of borrar) delete p.archivos[ruta];
      for (let i = 0; i < borrar.length; i += 4) await Promise.all(borrar.slice(i, i + 4).map((ruta) => this.borrarDoc('archivos', idArchivo(p.slug, ruta))));
      const lista = this.leerVersiones();
      const actual = lista.find((x) => x.n === rv.version);
      if (actual) Object.assign(actual, { resumen_cambios: r.cambios || null, rehechas: rehacer });
      await this.guardarVersiones(lista);
      for (const d of DEPARTAMENTOS) {
        if (d.id === 'idea') continue;
        if (rehacer.includes(d.id)) this.cambiarDep(d.id, { estado: 'espera', nota: null, semaforo: null, destacado: '', actividad: '', inicio: null, fin: null, fuentes: null });
        else if (this.dep(d.id).estado === 'hecho') {
          const fuentes = F.INVESTIGAN.includes(d.id) ? F.contarFuentes(p.archivos[d.archivo], { sinAntiguas: d.id !== 'operaciones' }) : null;
          this.cambiarDep(d.id, { destacado: `Sin cambios (versión ${rv.desde})`, actividad: '', fuentes });
        }
      }
      rv.etapa = 'departamentos';
      const salas = rehacer.map((id) => departamento(id).sala);
      await this.terminarFase('idea', { comun: { ...r.comun, nota: null, resumen: r.cambios || r.comun.resumen, bloqueantes: [] }, destacado: `Versión ${rv.version}` });
      this.apuntar('traspaso', `Recepción: rehacen su trabajo ${salas.join(', ')}. ${rehacer.length < 10 ? `El resto se queda como en la versión ${rv.desde}.` : ''}`.trim(), { de: ['idea'], a: rehacer });
      await this.guardar(true);
    }
    // Si el proyecto tiene muchas versiones, los informes anteriores pueden no haber llegado en la consulta.
    const carpeta = carpetaVersion(rv.desde);
    const faltan = DEPARTAMENTOS.map((d) => carpeta + d.archivo).filter((r) => p.versiones[r] == null);
    if (faltan.length && faltan.length < DEPARTAMENTOS.length + 1) {
      await Promise.all(faltan.map(async (r) => {
        const s = await this.db.collection('archivos').doc(idArchivo(p.slug, r)).get().catch(() => null);
        const x = s?.exists ? s.data() : null;
        if (x && typeof x.contenido === 'string') p.versiones[r] = x.contenido;
      }));
    }
    p.revalidacion = this.contextoRevalidacion();
  }

  // Al terminar: el resumen de la versión nueva queda en versiones.json para compararla.
  async cerrarVersion() {
    const rv = this.run.revalidacion;
    if (!rv || rv.etapa === 'terminada') return;
    rv.despues = this.resumenActual();
    const lista = this.leerVersiones();
    const actual = lista.find((x) => x.n === rv.version);
    if (actual) Object.assign(actual, { resumen: rv.despues, estado: 'terminada', resumen_cambios: rv.resumenCambios || actual.resumen_cambios || null, rehechas: rv.rehacer });
    await this.guardarVersiones(lista);
    rv.etapa = 'terminada';
    const a = rv.antes || {};
    const d = rv.despues || {};
    const nota = (x) => (x == null ? '—' : numero(x, 1));
    this.apuntar('dato', `Versión ${rv.desde} → ${rv.version}: nota ${nota(a.nota)} → ${nota(d.nota)}; ${a.veredicto || '—'} → ${d.veredicto || '—'}.`, { de: 'veredicto' });
    if (this.run.mejora) await this.cerrarRondaMejora();
  }

  // ---------- Mejorar hasta 4,5-5 ----------
  // Un taller como el de una consultora (los departamentos, Espionaje en la web, las cuentas de la
  // oficina, el consejo y Dirección) diseña la mejor versión del negocio y la oficina la revalida entera.
  // Si no llega al objetivo y aún puede subir, otra ronda con lo aprendido. Con destino "nuevo", la
  // mejora se hace en una copia del proyecto y el original no se toca.
  async mejorar({ slug, nombre = null, rondas = 2, camino = 'mejor', limites = '', modo = null, ronda = 1, cadena = null, anterior = null, destino = 'nuevo', origen = null } = {}) {
    if (this.activo) throw new ErrorValidador('La oficina ya está trabajando en otra idea.');
    if (!slug) throw new ErrorValidador('Falta el proyecto que quieres mejorar.');
    const total = Math.min(3, Math.max(1, Math.round(Number(rondas) || 2)));
    const r = Math.min(total, Math.max(1, Math.round(Number(ronda) || 1)));
    const copia = destino === 'nuevo' && !cadena && r === 1;
    this.run = this.estadoInicial(nuevoIdEjecucion(), { modo: modo || 'rapido', slug, nombre: nombre ? String(nombre).slice(0, 120) : null, entrada: { tipo: null, revalidar: true, mejorar: true } });
    this.run.web = Boolean(this.web);
    this.run.mejora = {
      cadena: cadena || this.run.id,
      ronda: r,
      rondas: total,
      objetivo: F.OBJETIVO_MEJORA,
      camino: F.CAMINOS_MEJORA[camino] ? camino : 'mejor',
      limites: String(limites || '').trim().slice(0, 20000),
      anterior,
      elegido: null,
      destino: copia ? 'nuevo' : 'mismo',
      origen: origen && typeof origen === 'object' ? origen : null,
      rama: null,
      taller: null,
    };
    this.run.revalidacion = { cambios: '', modoPedido: modo || null, etapa: 'estrategia', desde: null, version: null, rehacer: [], motivos: {}, resumenCambios: '', mercadoCambia: false, antes: null, despues: null, mejora: { ronda: r, rondas: total } };
    this.p = { slug, nombre: this.run.nombre, ficha: null, meta: {}, archivos: {}, versiones: {}, web: Boolean(this.web), fuentes: {}, entradaTipo: null };
    const mj = this.run.mejora;
    this.apuntar('inicio', `Mejora: ronda ${mj.ronda} de ${mj.rondas}, objetivo ${numero(mj.objetivo, 1)}/5${copia ? ', en un proyecto nuevo (el original no se toca)' : ''} (${this.web ? 'con búsqueda en la web' : 'sin internet: lo que dependa de la web quedará por verificar'}).`, { a: ['veredicto'] });
    await this.bloquear();
    return this.ejecutar();
  }

  // Un slug que no use ningún proyecto (ni archivos sueltos de uno borrado).
  async slugLibre(base) {
    const limpio = slugify(base).slice(0, 70) || 'proyecto-mejora';
    for (let i = 1; i < 60; i++) {
      const s = i === 1 ? limpio : `${limpio}-${i}`;
      const pr = await this.db.collection('proyectos').doc(s).get().catch(() => null);
      if (pr?.exists) continue;
      const a = await this.db.collection('archivos').where('slug', '==', s).limit(1).get().catch(() => null);
      if (a?.docs?.length) continue;
      return { slug: s, n: i };
    }
    throw new ErrorValidador('No encuentro un nombre libre para el proyecto nuevo.');
  }

  // Mejora en un proyecto nuevo: copia el proyecto de ahora (sin sus versiones guardadas) y sigue en la
  // copia. Se hace después del taller, solo si hay un camino que revalidar, y la copia se llama como él.
  // El nombre y el slug se eligen una vez: si la oficina se corta, se reutilizan.
  async crearRama() {
    const rv = this.run.revalidacion;
    const mj = this.run.mejora;
    const p = this.p;
    if (!p.archivos['11-veredicto.md']) throw new ErrorValidador('Para mejorar un proyecto, antes tiene que tener veredicto.');
    this.run.fase = 'idea';
    this.cambiarDep('idea', { estado: 'trabajando', inicio: ahora(), actividad: 'Creando el proyecto nuevo para la mejora…' });
    await this.guardar(true);
    const padre = F.leerOrigen(p.archivos);
    const raiz = padre?.raiz?.slug ? padre.raiz : { slug: p.slug, nombre: p.nombre };
    if (!mj.rama) {
      // Las copias de una copia cuelgan del proyecto original: croqueteria-mejora, -mejora-2...
      const { slug, n } = await this.slugLibre(`${raiz.slug}-mejora`);
      const nombre = mj.elegido?.nombre ? `${raiz.nombre} · ${mj.elegido.nombre}` : `${raiz.nombre} · mejora${n > 1 ? ` ${n}` : ''}`;
      mj.rama = { slug, nombre: nombre.slice(0, 120) };
      await this.guardar(true);
    }
    const antes = this.resumenActual();
    const versiones = this.leerVersiones();
    const version = versiones.length ? Number(versiones[versiones.length - 1].n) || 1 : 1;
    mj.origen = { slug: p.slug, nombre: p.nombre, version, nota: antes?.nota ?? null, veredicto: antes?.veredicto || null, fecha: hoy(), raiz };
    const archivos = F.archivosDeRama(p.archivos, { desde: p.slug, hacia: mj.rama.slug, nombre: mj.rama.nombre, origen: mj.origen, modo: F.modoDeArchivos(p.archivos) });
    // El plan del taller va con la copia: la mejora empieza en ella.
    if (mj.plan?.json) {
      const json = { ...mj.plan.json, origen: mj.origen };
      archivos[F.RUTA_MEJORA_JSON] = JSON.stringify(json, null, 2) + '\n';
      archivos[F.RUTA_MEJORA] = F.archivoMejora(json);
    }
    // Desde aquí todo se guarda en la copia.
    Object.assign(p, { slug: mj.rama.slug, nombre: mj.rama.nombre, meta: { nombre: mj.rama.nombre, slug: mj.rama.slug, creado: hoy() }, archivos: {}, versiones: {} });
    this.run.slug = mj.rama.slug;
    this.run.nombre = mj.rama.nombre;
    await this.guardarArchivos(archivos);
    mj.rama.creada = true;
    this.apuntar('dato', `Recepción: crea «${mj.rama.nombre}», una copia de «${mj.origen.nombre}» (versión ${version}${antes?.nota != null ? `, ${numero(antes.nota, 1)}/5` : ''}) para revalidar el camino elegido. El original no se toca.`, { de: 'idea' });
    this.cambiarDep('idea', { estado: 'hecho', actividad: '', destacado: 'Proyecto nuevo' });
    if (mj.plan) {
      // El plan ya está escrito y su documento guardado: lo que queda es revalidar la copia.
      mj.plan = { hecho: true, json: null };
      rv.etapa = 'archivar';
    } else rv.etapa = 'estrategia';
    await this.guardar(true);
  }

  // Un departamento trabaja en el taller y vuelve a como estaba (su nota no cambia hasta revalidar).
  async enElTaller(id, actividad, trabajo) {
    if (this.parar) throw { code: 'cancelled' };
    const antes = { estado: this.dep(id).estado, destacado: this.dep(id).destacado };
    this.run.fase = id;
    this.cambiarDep(id, { estado: 'trabajando', actividad });
    await this.guardar(true);
    const r = await trabajo();
    this.cambiarDep(id, { estado: antes.estado === 'trabajando' || antes.estado === 'espera' ? (this.p.archivos[departamento(id).archivo] != null ? 'hecho' : 'espera') : antes.estado, actividad: '', destacado: antes.destacado });
    return r;
  }

  // El taller de mejora, paso a paso. Cada paso queda guardado en la ejecución: si la oficina se corta,
  // sigue donde iba sin repetir lo hecho.
  async estrategia() {
    const rv = this.run.revalidacion;
    const mj = this.run.mejora;
    const p = this.p;
    if (!p.archivos['11-veredicto.md']) throw new ErrorValidador('Para mejorar un proyecto, antes tiene que tener veredicto.');
    const previo = F.leerMejoraJson(p.archivos);
    const obj = numero(mj.objetivo, 1);
    const m = p.ficha?.moneda || 'EUR';
    if (!mj.taller || mj.taller.paso === 'hecho') mj.taller = { paso: 'departamentos', antes: this.resumenActualSeguro(), pendientes: F.departamentosTaller(p, mj.objetivo), departamentos: {}, alternativas: [], investigacion: [], diagnostico: [], caminos: [], consejo: null, pruebas: {} };
    const t = mj.taller;

    // 1. Los departamentos que más nota pierden: qué les haría falta para un 4,5.
    if (t.paso === 'departamentos') {
      if (!Object.keys(t.departamentos).length) {
        this.apuntar('traspaso', `Taller de mejora: Dirección pregunta a ${t.pendientes.map((id) => departamento(id).sala).join(', ')} qué les haría falta para poner un ${obj}.`, { de: ['veredicto'], a: t.pendientes });
        await this.guardar(true);
      }
      for (const id of t.pendientes) {
        if (t.departamentos[id]) continue;
        const r = await this.enElTaller(id, `Qué le haría falta para un ${obj}…`, async () => {
          await this.documentoPara(id);
          return this.pedirYProcesar(id, F.promptTallerDepartamento(p, id, mj, previo), (x) => F.procesarTallerDepartamento(p, id, x));
        });
        t.departamentos[id] = r;
        const pruebas = r.bloqueantes.filter((b) => b.tipo === 'prueba').length;
        this.apuntar('dato', `${departamento(id).sala}: para un ${obj} haría falta ${r.para45.slice(0, 2).join('; ') || 'lo que dice en el taller'}. Solo con cambios llegaría a ${r.techo == null ? '—' : numero(r.techo, 1)}${pruebas ? `; ${pruebas === 1 ? 'una cosa solo se cierra' : `${pruebas} cosas solo se cierran`} con una prueba real` : ''}.`, { de: id, a: ['veredicto'] });
        await this.guardar(true);
      }
      t.alternativas = F.alternativasTaller(t.departamentos);
      t.paso = 'investigacion';
      await this.guardar(true);
    }

    // 2. Espionaje comprueba en la web si las alternativas existen y ganan dinero.
    if (t.paso === 'investigacion') {
      if (p.web && this.web && !this.webCaida) {
        t.investigacion = await this.enElTaller('competencia', 'Busca negocios reales que ya hagan cada alternativa…', () =>
          this.pedirYProcesar('competencia', F.promptTallerInvestigacion(p, mj, t.alternativas), (x) => F.procesarTallerInvestigacion(x, t.alternativas, F.enlacesComprobados(p)), { herramientas: true }),
        );
        const existen = t.investigacion.filter((a) => /^existe/i.test(a.conclusion)).length;
        const reales = t.investigacion.reduce((s, a) => s + a.comparables.filter((c) => c.comprobado).length, 0);
        this.apuntar('dato', `Espionaje: de ${t.investigacion.length} alternativas, ${existen} existen de verdad en el mercado (${reales} ${reales === 1 ? 'negocio real' : 'negocios reales'} con enlace comprobado).`, { de: 'competencia', a: ['veredicto'] });
      } else {
        t.investigacion = [];
        this.apuntar('aviso', 'Taller de mejora sin internet: las alternativas no se pueden comprobar en la web y quedan por verificar.', { de: 'competencia' });
      }
      t.paso = 'caminos';
      await this.guardar(true);
    }

    // 3. Dirección diseña tres caminos y la oficina hace sus cuentas por venta.
    if (t.paso === 'caminos') {
      this.run.fase = 'veredicto';
      this.cambiarDep('veredicto', { estado: 'trabajando', inicio: this.dep('veredicto').inicio || ahora(), actividad: 'Diseña tres caminos con lo que dicen los departamentos…' });
      await this.guardar(true);
      await this.documentoPara('veredicto');
      const r = await this.pedirYProcesar('veredicto', F.promptTallerCaminos(p, mj, previo, t), (x) => F.procesarTallerCaminos(p, x, mj));
      const capital = F.capitalDe(p);
      const comprobadas = F.enlacesDelTaller(p, t);
      const { conIva, iva } = F.ivaDe(p);
      t.diagnostico = r.diagnostico;
      t.caminos = r.caminos.map((c) => ({ ...c, r: F.cuentasCamino(c, { capital, comprobadas, conIva, iva }) }));
      this.apuntar('dato', `Dirección: ${t.caminos.length} caminos para probar: ${t.caminos.map((c) => `«${c.nombre}» (${c.r.margen == null ? 'sin precio' : `deja ${dinero(c.r.margen, m)} por venta`})`).join(', ')}.`, { de: 'veredicto', a: ['clientes', 'finanzas'] });
      t.paso = 'prueba';
      this.cambiarDep('veredicto', { estado: 'hecho', actividad: '' });
      await this.guardar(true);
    }

    // 4. La oficina prueba cada camino con sus simuladores, frente a lo de ahora.
    if (t.paso === 'prueba') {
      await this.pruebaTaller(t);
      t.paso = 'consejo';
      await this.guardar(true);
    }

    // 5. El consejo intenta tumbarlos.
    if (t.paso === 'consejo') {
      t.consejo = await this.enElTaller('consejo', 'Los asesores intentan tumbar cada camino…', () => this.pedirYProcesar('consejo', F.promptTallerConsejo(p, mj, t), (x) => F.procesarTallerConsejo(x, t)));
      const resumen = t.caminos.map((c) => `«${c.nombre}» ${t.consejo.votos.filter((v) => v.camino === c.id && v.voto === 'SÍ').length} de ${t.consejo.votos.filter((v) => v.camino === c.id).length} a favor`).join(', ');
      this.apuntar('dato', `Sala del consejo: ${resumen}.`, { de: 'consejo', a: ['veredicto'] });
      t.paso = 'decision';
      await this.guardar(true);
    }

    // 6. Dirección elige (entre los que mejoran lo de ahora en la prueba), dice hasta dónde llega sobre el
    // papel y escribe el plan.
    this.run.fase = 'veredicto';
    this.cambiarDep('veredicto', { estado: 'trabajando', inicio: this.dep('veredicto').inicio || ahora(), actividad: 'Elige el camino y escribe el plan…' });
    await this.guardar(true);
    const r = await this.pedirYProcesar('veredicto', F.promptTallerDecision(p, mj, previo, t), (x) => F.procesarTallerDecision(p, x, t, mj));
    // ¿La mejora se revalida en una copia que aún no existe? (las mejoras de antes copiaban primero)
    const enCopia = Boolean(mj.rama && p.slug === mj.rama.slug);
    const aCopia = r.revalidar && mj.destino === 'nuevo' && mj.ronda === 1 && !enCopia;
    // mejora.json: en una copia nueva empieza de cero; en el proyecto de ahora sigue su historial.
    const json = F.mejoraConRonda(aCopia ? null : previo, mj, r, t.antes, t);
    mj.elegido = r.elegido ? { id: r.elegido.id, nombre: r.elegido.nombre, tipo: r.elegido.tipo } : null;
    mj.llega = r.llega;
    mj.techo = r.techo;
    if (!r.revalidar) {
      // Ninguno mejora lo de ahora: el plan queda como anexo del proyecto (su nota no cambia) y no se revalida.
      json.mejor = this.mejorVersion();
      await this.guardarArchivos({ [F.RUTA_MEJORA_JSON]: JSON.stringify(json, null, 2) + '\n', [F.RUTA_MEJORA]: F.archivoMejora(json) });
      const probados = r.caminos.map((c) => `«${c.nombre}»`).join(', ');
      this.apuntar('dato', `Dirección: en la prueba con los simuladores ningún camino mejora lo de ahora (${probados}). No se revalida: «${p.nombre}» se queda como estaba. El plan de mejora explica por qué y lo que haría falta.`, { de: 'veredicto' });
      this.cambiarDep('veredicto', { estado: 'hecho', actividad: '', destacado: 'Ningún camino mejora' });
      this.limpiarTaller();
      rv.etapa = 'sin_revalidar';
      await this.guardar(true);
      return;
    }
    if (r.corregido) this.apuntar('aviso', `La oficina cambia la elección de Dirección: ${r.corregido === 'ninguno' ? 'no eligió ningún camino' : `el camino ${r.corregido} no mejora lo de ahora en la prueba`}. Se revalida «${r.elegido.nombre}», el que más mejora.`, { de: 'veredicto' });
    const otros = r.caminos.filter((c) => c.id !== r.elegido.id).map((c) => `«${c.nombre}»`).join(' y ');
    const x = t.pruebas?.[r.elegido.id];
    const base = t.pruebas?.ACTUAL;
    const enPrueba = x && !x.error && base && !base.error ? ` En la prueba, resultado del año 1 de ${dinero(x.anio1, m)} frente a ${dinero(base.anio1, m)} de lo de ahora.` : '';
    this.apuntar('dato', `Dirección: elige «${r.elegido.nombre}» (${F.TIPOS_CAMINO[r.elegido.tipo]})${otros ? ` frente a ${otros}` : ''}${r.porQue ? `: ${r.porQue.replace(/\.$/, '')}` : ''}.${enPrueba}${r.techo != null ? ` Sobre el papel llegaría a ${numero(r.techo, 1)}${r.llega ? '' : `; para ${obj} harán falta pruebas reales`}.` : ''}`, { de: 'veredicto' });
    // Los cambios del plan son el documento que se revalida (entero, como si lo escribiera el usuario).
    const doc = F.documentoMejora(mj, r, p);
    await this.guardarDocumento(doc, { escrito: true, adjuntos: [] });
    rv.cambios = F.cambiosCortos(doc);
    this.cambiarDep('veredicto', { estado: 'espera', actividad: '', destacado: `Plan: ${r.elegido.nombre}` });
    if (aCopia) {
      // La copia se crea ahora, con el plan dentro (el original no se toca).
      mj.plan = { json };
      this.limpiarTaller();
      rv.etapa = 'copiar';
      await this.guardar(true);
      return;
    }
    await this.guardarArchivos({ [F.RUTA_MEJORA_JSON]: JSON.stringify(json, null, 2) + '\n', [F.RUTA_MEJORA]: F.archivoMejora(json) });
    // En una copia hecha antes del taller (mejoras de antes), la copia se llama como el camino elegido.
    if (enCopia && mj.ronda === 1 && mj.origen) {
      p.nombre = `${mj.origen.raiz?.nombre || mj.origen.nombre} · ${r.elegido.nombre}`.slice(0, 120);
      this.run.nombre = p.nombre;
    }
    this.limpiarTaller();
    rv.etapa = 'archivar';
    await this.guardar(true);
  }

  // Lo del taller ya está en mejora.json: la ejecución se queda con lo justo. La base de datos mezcla los
  // objetos al guardar, así que lo que sobra se escribe como null.
  limpiarTaller() {
    this.run.mejora.taller = { paso: 'hecho', antes: null, pendientes: null, departamentos: null, alternativas: null, investigacion: null, diagnostico: null, caminos: null, consejo: null, pruebas: null };
  }

  // La oficina prueba cada camino con los simuladores que ponen la nota: las mismas personas simuladas
  // responden a su oferta, el mercado se simula con sus respuestas y la calculadora hace sus cuentas. Lo de
  // ahora pasa por la misma prueba, con lo que esas personas ya respondieron.
  async pruebaTaller(t) {
    const p = this.p;
    const m = p.ficha?.moneda || 'EUR';
    t.pruebas = t.pruebas || {};
    const sup = F.jsonDe(p.archivos, 'finanzas-supuestos.json');
    const cfg = F.jsonDe(p.archivos, 'clientes/segmentos.json');
    const muestra = F.muestraPrueba(p);
    if (!sup || !cfg || muestra.length < 10) {
      t.pruebas.ACTUAL = { error: !sup ? 'faltan los supuestos de las cuentas' : 'faltan las respuestas de la sala de clientes' };
      this.apuntar('aviso', `Taller de mejora: no se pueden probar los caminos con los simuladores (${t.pruebas.ACTUAL.error}). Dirección elegirá sin esa prueba y la revalidación lo medirá todo.`, { de: 'finanzas' });
      return;
    }
    const comprobadas = F.enlacesDelTaller(p, t);
    const probar = async (camino, lineas, lineasAhora = null) => {
      try {
        return await F.probarConSimuladores(p, sup, { camino, lineas, lineasAhora, comprobadas });
      } catch (e) {
        if (e?.code === 'cancelled') throw e;
        return { error: e instanceof ErrorValidador ? e.message : String(e?.message || e?.code || e) };
      }
    };
    if (!t.pruebas.ACTUAL) {
      this.apuntar('traspaso', `Taller de mejora: la oficina prueba los ${t.caminos.length} caminos con sus simuladores (las mismas ${muestra.length} personas, el mismo mercado y la misma calculadora) frente a lo de ahora.`, { de: ['veredicto'], a: ['clientes', 'finanzas'] });
      t.pruebas.ACTUAL = await this.enElTaller('finanzas', 'Prueba lo de ahora con los simuladores…', () => probar(null, F.respuestasDe(p, muestra.map((x) => x.id))));
      await this.guardar(true);
    }
    for (const c of t.caminos) {
      if (t.pruebas[c.id]) continue;
      if (this.parar) throw { code: 'cancelled' };
      const lote = F.muestraPrueba(p, c.publico === 'parte' ? c.segmentos : null);
      let x;
      if (c.publico === 'otro') x = { error: 'es para otro público, que no está en la muestra de clientes' };
      else if (!(Number(c.oferta?.precio) > 0)) x = { error: 'no dice su precio' };
      else if (lote.length < 10) x = { error: `solo hay ${lote.length} personas de su público en la muestra (hacen falta 10)` };
      else {
        const lineas = await this.enElTaller('clientes', `Las mismas personas responden a «${c.nombre}»…`, () => this.respuestasPrueba(F.cfgDeCamino(cfg, c), lote));
        x = lineas.length < 10 ? { error: `solo ${lineas.length} personas respondieron en el formato esperado` } : await this.enElTaller('finanzas', `Simula el mercado y las cuentas de «${c.nombre}»…`, () => probar(c, lineas, c.publico === 'parte' ? F.respuestasDe(p, lote.map((y) => y.id)) : null));
      }
      t.pruebas[c.id] = x;
      const base = t.pruebas.ACTUAL;
      this.apuntar('dato', x.error ? `Prueba de «${c.nombre}»: no se pudo (${x.error}).` : `Prueba de «${c.nombre}»: compra realista ${(x.compra == null ? '—' : porcentaje(x.compra, 1))}, compran ${numero(x.compran12 ?? 0)} en 12 meses y el resultado del año 1 es ${dinero(x.anio1, m)}${base && !base.error ? ` (lo de ahora, en la misma prueba: ${dinero(base.anio1, m)})` : ''}.`, { de: 'finanzas', a: ['veredicto'] });
      await this.guardar(true);
    }
    const mejoran = F.caminosQueMejoran(t);
    const nombre = (id) => `«${t.caminos.find((c) => c.id === id)?.nombre || id}»`;
    this.apuntar('dato', mejoran == null ? 'La prueba no ha podido medir lo de ahora: no hay con qué comparar los caminos.' : mejoran.length ? `La prueba deja ${mejoran.length === 1 ? 'un camino que mejora' : `${mejoran.length} caminos que mejoran`} lo de ahora: ${mejoran.map(nombre).join(', ')}.` : 'La prueba no deja ningún camino que mejore lo de ahora: si es así, no se revalida.', { de: 'finanzas', a: ['veredicto', 'consejo'] });
  }

  // Las respuestas de unas personas de la muestra a la oferta de un camino (como en la sala de clientes).
  async respuestasPrueba(cfg, lote) {
    const prompt = F.promptRespuestas(this.p, cfg, lote);
    let lineas = F.lineasRespuesta(await this.llamar('clientes', prompt, { actividad: false }), lote);
    if (lineas.length < Math.ceil(lote.length * 0.6)) lineas = F.lineasRespuesta(await this.llamar('clientes', `${prompt}\n\nIMPORTANTE: responde con una línea JSON por cada una de las ${lote.length} personas, sin nada más.`, { actividad: false }), lote);
    return lineas;
  }

  // La versión con la nota más alta (si empatan, la más reciente).
  mejorVersion() {
    const versiones = this.leerVersiones().filter((x) => x.resumen?.nota != null);
    const mejor = versiones.reduce((a, x) => (!a || x.resumen.nota >= a.resumen.nota ? x : a), null);
    return mejor ? { version: mejor.n, nota: mejor.resumen.nota, veredicto: mejor.resumen.veredicto || null } : null;
  }

  // resumenActual() no debe tumbar el taller si un archivo viejo no se puede leer.
  resumenActualSeguro() {
    try {
      return this.resumenActual();
    } catch {
      return null;
    }
  }

  // Al cerrar la versión de una ronda: su resultado en mejora.json y, si no llega y aún puede subir, la siguiente.
  async cerrarRondaMejora() {
    const mj = this.run.mejora;
    const rv = this.run.revalidacion;
    const json = F.leerMejoraJson(this.p.archivos) || { historial: [], cadena: mj.cadena, objetivo: mj.objetivo, rondas: mj.rondas, camino: mj.camino };
    let h = json.historial.find((x) => x.cadena === mj.cadena && x.ronda === mj.ronda);
    if (!h) {
      h = { cadena: mj.cadena, ronda: mj.ronda, camino: mj.elegido, antes: rv.antes?.nota ?? null, veredictoAntes: rv.antes?.veredicto || null, techo: mj.techo ?? null };
      json.historial.push(h);
    }
    const d = rv.despues || {};
    Object.assign(h, { desde: rv.desde, version: rv.version, despues: d.nota ?? null, veredictoDespues: d.veredicto || null });
    const llega = d.nota != null && d.nota >= mj.objetivo - 1e-9;
    // Si dos rondas seguidas no suben la nota, no se gasta otra.
    const hechas = json.historial.filter((x) => x.cadena === mj.cadena && x.despues != null);
    const estancada = hechas.length >= 2 && hechas.slice(-2).every((x) => x.antes != null && x.despues <= x.antes + 0.05);
    // Si apenas ha subido y Dirección ya dijo que sobre el papel no llega, lo que falta son pruebas reales.
    const techo = h.techo ?? mj.techo ?? null;
    const subio = d.nota != null && h.antes != null ? d.nota - h.antes : null;
    const sinTecho = !llega && techo != null && techo < mj.objetivo - 1e-9 && (subio == null || subio < 0.2);
    const quedan = mj.ronda < mj.rondas && !estancada && !sinTecho;
    // La mejor versión: la de nota más alta (si empatan, la más reciente).
    json.mejor = this.mejorVersion();
    const mejor = json.mejor;
    json.estado = llega ? 'conseguido' : quedan ? 'en_marcha' : 'sin_llegar';
    json.motivo = llega || quedan ? null : estancada ? 'estancada' : sinTecho ? 'techo' : 'rondas';
    json.actualizado = hoy();
    if (mj.origen && !json.origen) json.origen = mj.origen;
    await this.guardarArchivos({ [F.RUTA_MEJORA_JSON]: JSON.stringify(json, null, 2) + '\n', [F.RUTA_MEJORA]: F.archivoMejora(json) });
    const nota = (x) => (x == null ? '—' : `${numero(x, 1)}/5`);
    const original = mj.origen ? ` El original, «${mj.origen.nombre}», sigue igual.` : '';
    if (llega) this.apuntar('dato', `Mejora: llega a ${nota(d.nota)} en la ronda ${mj.ronda} (versión ${rv.version}, ${d.veredicto || '—'}). Lo tienes en «${this.p.nombre}»: la ficha, los informes y el plan de lanzamiento ya son los de esta versión.${original}`, { de: 'veredicto' });
    else if (quedan) {
      const bajo = subio != null && subio < -0.05;
      this.apuntar('dato', bajo ? `Mejora: la ronda ${mj.ronda} baja la nota de ${nota(rv.antes?.nota)} a ${nota(d.nota)}. Empieza la ronda ${mj.ronda + 1} de ${mj.rondas} con lo aprendido: no repetirá lo que la bajó.${original}` : `Mejora: la ronda ${mj.ronda} deja la nota en ${nota(d.nota)} (antes ${nota(rv.antes?.nota)}). Empieza la ronda ${mj.ronda + 1} de ${mj.rondas} con lo aprendido.`, { de: 'veredicto' });
      this.siguiente = { slug: this.run.slug, nombre: this.run.nombre, rondas: mj.rondas, camino: mj.camino, limites: mj.limites, modo: this.run.modo, ronda: mj.ronda + 1, cadena: mj.cadena, anterior: this.run.id, destino: 'mismo', origen: mj.origen || null };
    } else {
      const porQue = estancada
        ? ' (dos rondas seguidas sin subir la nota: no se gasta otra)'
        : sinTecho
          ? `: sobre el papel no da más (techo estimado ${nota(techo)}). Lo que falta solo se cierra con pruebas reales, así que no se gasta otra ronda`
          : ` en ${mj.rondas} ${mj.rondas === 1 ? 'ronda' : 'rondas'}`;
      const bajo = subio != null && subio < -0.05 ? ` Esta ronda ha bajado la nota (${nota(rv.antes?.nota)} → ${nota(d.nota)}).` : '';
      this.apuntar('dato', `Mejora: no llega a ${numero(mj.objetivo, 1)}${porQue}.${bajo} ${mejor ? `La mejor es la versión ${mejor.version} (${nota(mejor.nota)}). ` : ''}Mira «Lo que tienes que hacer tú» en el plan de mejora.${original}`, { de: 'veredicto' });
    }
  }

  async cargarProyecto(slug) {
    // La base de datos devuelve como mucho 1000 documentos por consulta, ordenados por id: los archivos de
    // ahora ("<slug>--01-idea.md"...) van antes que las versiones guardadas ("<slug>--versiones~v1~...").
    const snap = await this.db.collection('archivos').where('slug', '==', slug).limit(1000).get();
    this.p.versiones = this.p.versiones || {};
    for (const d of snap.docs) {
      const x = d.data();
      if (!x || typeof x.ruta !== 'string' || typeof x.contenido !== 'string') continue;
      // Las versiones guardadas (versiones/v1/...) no son el proyecto de ahora.
      if (x.ruta.startsWith('versiones/')) this.p.versiones[x.ruta] = x.contenido;
      else this.p.archivos[x.ruta] = x.contenido;
    }
    const pr = await this.db.collection('proyectos').doc(slug).get();
    const doc = pr.exists ? pr.data() : {};
    this.p.nombre = doc.nombre || this.p.nombre;
    this.p.meta = { nombre: doc.nombre, slug, creado: doc.creado || hoy() };
    this.run.nombre = this.p.nombre;
    this.run.slug = slug;
    if (!this.p.ficha) {
      const pr2 = this.p.archivos['precio.json'] ? JSON.parse(this.p.archivos['precio.json']) : null;
      const fm = this.p.archivos['01-idea.md'] ? leerFrontmatter(this.p.archivos['01-idea.md']).datos || {} : {};
      this.p.ficha = { nombre: this.p.nombre, tipo: ['fisico', 'online', 'mixto'].includes(fm.tipo) ? fm.tipo : 'fisico', modelo: fm.modelo === 'suscripcion' ? 'suscripcion' : 'venta', mercado: fm.mercado || '', moneda: pr2?.moneda || 'EUR', impuesto: pr2?.iva ?? null, capital: null, ganar: null, precio: null };
    }
    // Lo que ya está hecho en los archivos manda.
    const a = analizarArchivos(slug, this.p.archivos, this.p.meta);
    for (const f of a.fases) {
      if (f.hecha && this.run.deps[f.id].estado !== 'hecho') this.cambiarDep(f.id, { estado: 'hecho', nota: f.nota, semaforo: f.semaforo, fin: this.run.deps[f.id].fin || ahora() });
    }
  }

  // Un solo navegador trabaja en cada ejecución a la vez.
  async bloquear() {
    const ref = this.db.collection('oficina').doc(this.run.id);
    if (typeof ref.acquire !== 'function') return;
    try {
      const r = await ref.acquire({ holder: this.titular, ttlMs: 180000 });
      if (r && r.acquired === false) throw new ErrorValidador('Esta validación está en marcha en otra pestaña o dispositivo. Desde aquí la ves en directo.');
    } catch (e) {
      if (e instanceof ErrorValidador) throw e;
    }
    this.renovar = setInterval(() => {
      ref.acquire({ holder: this.titular, ttlMs: 180000 }).catch(() => {});
    }, 60000);
    // "Detener" desde otro dispositivo: escribe parar: true en el documento de la ejecución.
    try {
      this.dejarDeMirar = ref.onSnapshot((snap) => {
        if (snap.exists && snap.data()?.parar === true && this.activo) this.detener();
      }, () => {});
    } catch {
      this.dejarDeMirar = null;
    }
  }

  soltar() {
    clearInterval(this.renovar);
    this.renovar = null;
    if (this.dejarDeMirar) this.dejarDeMirar();
    this.dejarDeMirar = null;
  }

  detener() {
    this.parar = true;
    for (const c of this.controles) c.abort();
  }

  // Respuestas a las preguntas de recepción ("decide tú": sin respuestas).
  async responder(respuestas = []) {
    if (!this.run || this.run.estado !== 'preguntas') return;
    this.run.entrada.respuestas = (this.run.preguntas || []).map((q, i) => ({ pregunta: q.pregunta, respuesta: String(respuestas[i] || '').trim() }));
    this.run.entrada.respondida = true;
    this.run.preguntas = null;
    this.run.estado = 'en_marcha';
    this.apuntar('respuesta', respuestas.some((r) => String(r || '').trim()) ? 'Has respondido a recepción.' : 'Has dejado que la oficina decida lo que falta.', { de: null, a: ['idea'] });
    if (!this.activo) {
      await this.bloquear();
      return this.ejecutar();
    }
  }

  async ejecutar() {
    this.activo = true;
    this.parar = false;
    this.p.modo = this.run.modo;
    this.run.estado = this.run.estado === 'preguntas' ? 'preguntas' : 'en_marcha';
    await this.guardar(true);
    try {
      if (this.run.revalidacion && !['terminada', 'sin_revalidar'].includes(this.run.revalidacion.etapa)) await this.prepararRevalidacion();
      if (this.run.revalidacion?.etapa === 'sin_revalidar') {
        // El taller no ha encontrado ningún camino que mejore lo de ahora: no se revalida nada.
        this.run.estado = 'terminada';
        this.run.fase = null;
        await this.borrarTextos();
        const mj = this.run.mejora;
        const ahora = this.resumenActualSeguro();
        this.apuntar('fin', `Mejora, ronda ${mj?.ronda ?? 1} de ${mj?.rondas ?? 1}: ningún camino mejora lo de ahora en la prueba con los simuladores, así que no se revalida. «${this.p.nombre || this.run.nombre}» se queda como estaba (${ahora?.veredicto || '—'}, ${ahora?.nota == null ? '—' : numero(ahora.nota, 1)}/5).`, { de: 'veredicto' });
        return this.run;
      }
      for (const d of DEPARTAMENTOS) {
        if (this.parar) throw { code: 'cancelled' };
        if (this.p.archivos[d.archivo] != null && this.dep(d.id).estado === 'hecho') continue;
        if (this.p.archivos[d.archivo] != null) {
          this.cambiarDep(d.id, { estado: 'hecho' });
          continue;
        }
        const seguir = await this.fase(d);
        if (seguir === 'pausa') {
          await this.guardar(true);
          return this.run;
        }
      }
      if (this.run.revalidacion) await this.cerrarVersion();
      this.run.estado = 'terminada';
      this.run.fase = null;
      await this.borrarTextos();
      const que = this.run.mejora ? `Mejora, ronda ${this.run.mejora.ronda} de ${this.run.mejora.rondas} (versión ${this.run.revalidacion.version})` : this.run.revalidacion ? `Revalidación terminada (versión ${this.run.revalidacion.version})` : 'Validación terminada';
      this.apuntar('fin', `${que}: ${this.run.veredicto || '—'} (${this.run.nota == null ? '—' : numero(this.run.nota, 1)}/5).`, { de: 'veredicto' });
    } catch (e) {
      this.manejarError(e);
    } finally {
      this.activo = false;
      this.soltar();
      await this.guardar(true);
      await this.esperarGuardado();
    }
    // Una mejora que no ha llegado sigue sola con la ronda siguiente.
    const siguiente = this.siguiente;
    this.siguiente = null;
    if (siguiente && this.run.estado === 'terminada') return this.mejorar(siguiente);
    return this.run;
  }

  manejarError(e) {
    const fase = this.run.fase;
    if (fase && this.dep(fase)?.estado === 'trabajando') this.cambiarDep(fase, { estado: 'espera', actividad: '' });
    if (e?.code === 'cancelled') {
      this.run.estado = 'detenida';
      this.apuntar('parada', 'Has detenido la oficina. Puedes continuar cuando quieras.', { de: fase });
      return;
    }
    if (e?.code === 'rate_limited') {
      this.run.estado = 'detenida';
      this.run.error = { fase, mensaje: e.reason === 'usage_limit' ? 'Has llegado al límite de uso de tu plan de Claude. Continúa cuando se renueve.' : 'Demasiadas peticiones seguidas a Claude. Espera un poco y continúa.' };
      this.apuntar('error', this.run.error.mensaje, { de: fase });
      return;
    }
    const mensaje = e instanceof ErrorValidador ? e.message : ERRORES_SAMPLE[e?.code] || `Algo ha fallado: ${e?.message || e?.code || e}`;
    this.run.estado = 'error';
    this.run.error = { fase, mensaje };
    if (fase) this.cambiarDep(fase, { estado: 'error', actividad: mensaje });
    this.apuntar('error', `${fase ? `${departamento(fase).sala}: ` : ''}${mensaje}`, { de: fase });
  }

  // ---------- Cada departamento ----------

  async fase(d) {
    this.run.fase = d.id;
    this.run.error = null;
    if (this.webCaida) {
      this.p.web = false;
      this.run.web = false;
    }
    const hechas = d.entradas.filter((id) => this.p.archivos[departamento(id).archivo] != null);
    if (hechas.length) {
      this.cambiarDep(d.id, { estado: 'recibiendo', actividad: `Recibe: ${hechas.map((id) => departamento(id).que.toLowerCase()).join(', ')}` });
      this.apuntar('traspaso', `${hechas.map((id) => departamento(id).sala).join(', ')} → ${d.sala}`, { de: hechas, a: [d.id] });
      this.avisar('traspaso', { de: hechas, a: d.id });
      await this.guardar(true);
      await new Promise((r) => setTimeout(r, 900));
    }
    this.cambiarDep(d.id, { estado: 'trabajando', inicio: ahora(), actividad: 'Pensando…' });
    this.textos[d.id] = '';
    await this.guardar(true);
    if (d.id !== 'idea') await this.documentoPara(d.id);
    const metodo = {
      idea: () => this.faseIdea(),
      consejo: () => this.faseSimple('consejo', F.promptConsejo, F.procesarConsejo),
      competencia: () => this.faseCompetencia(),
      clientes: () => this.faseClientes(),
      precio: () => this.fasePrecio(),
      marca: () => this.faseMarca(),
      marketing: () => this.faseMarketing(),
      operaciones: () => this.faseSimple('operaciones', F.promptOperaciones, F.procesarOperaciones),
      finanzas: () => this.faseFinanzas(),
      lanzamiento: () => this.faseSimple('lanzamiento', F.promptLanzamiento, F.procesarLanzamiento),
      veredicto: () => this.faseVeredicto(),
    }[d.id];
    const r = await metodo();
    if (r === 'pausa') return 'pausa';
    return 'sigue';
  }

  async terminarFase(id, { comun, destacado = '' }) {
    const d = departamento(id);
    // Como en el veredicto: las fuentes antiguas no cuentan (salvo en normativa).
    const fuentes = F.INVESTIGAN.includes(id) ? F.contarFuentes(this.p.archivos[d.archivo], { sinAntiguas: id !== 'operaciones' }) : null;
    this.cambiarDep(id, { estado: 'hecho', nota: comun?.nota ?? null, semaforo: comun?.semaforo ?? null, destacado: destacado || '', actividad: '', fin: ahora(), fuentes });
    if (fuentes != null && this.p.web) this.apuntar('dato', `${d.sala}: ${fuentes === 1 ? '1 fuente actual comprobada' : `${fuentes} fuentes actuales comprobadas`} en la web.`, { de: id });
    const nota = comun?.nota != null ? `${numero(comun.nota, 1)}/5 · ` : '';
    this.apuntar('hecho', `${d.sala}: ${nota}${comun?.resumen || d.que}`, { de: id });
    if (comun?.bloqueantes?.length) this.apuntar('bloqueante', `Bloqueante en ${d.sala}: ${comun.bloqueantes.join('; ')}`, { de: id });
    await this.guardar(true);
  }

  async faseSimple(id, prompt, procesar) {
    const r = await this.pedirYProcesar(id, prompt(this.p), (t) => procesar(this.p, t), { herramientas: F.INVESTIGAN.includes(id) });
    await this.guardarArchivos(r.archivos);
    await this.terminarFase(id, r);
  }

  async faseIdea() {
    const e = this.run.entrada;
    if (!e) throw new ErrorValidador('Falta la descripción de la idea.');
    const doc = this.p.documento;
    // Un documento largo se lee entero por partes antes de nada (lo usan recepción y los demás).
    if (doc) await this.documentoPara('idea');
    if (!e.respondida) {
      this.cambiarDep('idea', { actividad: 'Leyendo tu idea…' });
      const t = await this.llamar('idea', F.promptPreguntas(this.p, e), { mostrar: false });
      const { datos } = F.separarRespuesta(t);
      const preguntas = (Array.isArray(datos?.preguntas) ? datos.preguntas : [])
        .map((q) => ({ pregunta: String(q?.pregunta || '').trim().slice(0, 300), ejemplo: String(q?.ejemplo || '').trim().slice(0, 200) }))
        .filter((q) => q.pregunta)
        .slice(0, 4);
      if (preguntas.length) {
        this.run.estado = 'preguntas';
        this.run.preguntas = preguntas;
        this.cambiarDep('idea', { estado: 'espera', actividad: 'Tiene preguntas para ti' });
        this.apuntar('preguntas', `Recepción tiene ${preguntas.length === 1 ? 'una pregunta' : `${preguntas.length} preguntas`} para ti.`, { de: 'idea' });
        return 'pausa';
      }
      e.respondida = true;
    }
    this.cambiarDep('idea', { estado: 'trabajando', actividad: 'Escribiendo la ficha…' });
    const r = await this.pedirYProcesar('idea', F.promptIdea(this.p, e), (t) => F.procesarIdea(this.p, t));
    // El slug sale del nombre descriptivo; si ya existe otro proyecto con ese nombre, se numera.
    let base = slugify(r.nombre) || 'idea';
    let slug = base;
    for (let i = 2; i < 50; i++) {
      const s = await this.db.collection('proyectos').doc(slug).get();
      if (!s.exists) break;
      slug = `${base.slice(0, 56)}-${i}`;
    }
    this.p.slug = slug;
    this.p.nombre = r.nombre;
    this.p.ficha = r.ficha;
    this.p.meta = { nombre: r.nombre, slug, creado: hoy() };
    this.run.slug = slug;
    this.run.nombre = r.nombre;
    this.run.ficha = r.ficha;
    // Lo que pasó el usuario queda entero en el proyecto (y lo que leyó recepción, si era largo).
    const entrada = doc ? F.archivosEnPartes(F.RUTA_ENTRADA, F.archivoEntrada(doc)) : {};
    if (doc?.lectura) Object.assign(entrada, F.archivosEnPartes(F.RUTA_LECTURA_ENTRADA, F.archivoLectura('tu documento', doc, doc.lectura)));
    await this.guardarArchivos({ '01-idea.md': F.archivoIdea(this.p, r), 'notas.md': F.notasIniciales(r.nombre, e, doc), ...entrada });
    await this.terminarFase('idea', { comun: { ...r.comun, nota: null }, destacado: [r.ficha.ciudad, r.ficha.pais].filter(Boolean).join(', ') });
  }

  async faseCompetencia() {
    const r = await this.pedirYProcesar('competencia', F.promptCompetencia(this.p), (t) => F.procesarCompetencia(this.p, t), { herramientas: true });
    this.alternativas = r.alternativas;
    this.run.alternativas = r.alternativas;
    await this.guardarArchivos(r.archivos);
    await this.terminarFase('competencia', r);
  }

  async faseClientes() {
    const p = this.p;
    const json = (r) => (p.archivos[r] ? JSON.parse(p.archivos[r]) : null);
    let cfg = json('clientes/segmentos.json');
    let poblacion = json('clientes/poblacion.json');
    if (!cfg) {
      this.cambiarDep('clientes', { actividad: 'Buscando cuánta gente hay en el mercado…' });
      let intento = 0;
      const r = await this.pedirYProcesar('clientes', F.promptSegmentos(p, this.run.alternativas || []), (t) => F.procesarSegmentos(p, t, { estricto: intento++ === 0 }), { mostrar: false, herramientas: true });
      cfg = r.cfg;
      poblacion = r.poblacion;
      if (p.revalidacion) cfg.version_oferta = p.revalidacion.version;
      const nuevos = { 'clientes/segmentos.json': JSON.stringify(cfg, null, 2) + '\n' };
      if (poblacion) nuevos['clientes/poblacion.json'] = JSON.stringify(poblacion, null, 2) + '\n';
      await this.guardarArchivos(nuevos);
      if (poblacion) this.apuntar('dato', `Sala de clientes: el mercado son ${numero(poblacion.total)} personas${poblacion.zona ? ` (${poblacion.zona})` : ''}.`, { de: 'clientes' });
      else this.apuntar('aviso', 'Sala de clientes: no ha encontrado cuánta gente hay en el mercado. Las ventas se estimarán a mano y las cuentas quedarán sin fundamento.', { de: 'clientes' });
      this.apuntar('dato', `Sala de clientes: ${cfg.segmentos.length} grupos de personas (${cfg.segmentos.map((s) => s.nombre).join(', ')}).`, { de: 'clientes' });
    }
    // Revalidación sin cambio de mercado: las mismas personas responden a la oferta nueva.
    if (p.revalidacion && cfg.version_oferta !== p.revalidacion.version && !p.archivos['clientes/respuestas-1.jsonl']) {
      this.cambiarDep('clientes', { actividad: 'Actualizando la oferta que verán las personas…' });
      cfg = await this.pedirYProcesar('clientes', F.promptOfertaClientes(p, cfg), (t) => F.procesarOfertaClientes(p, cfg, t), { mostrar: false });
      await this.guardarArchivos({ 'clientes/segmentos.json': JSON.stringify(cfg, null, 2) + '\n' });
      this.apuntar('dato', `Sala de clientes: las mismas personas responden a la oferta nueva (${cfg.producto}${cfg.precio_referencia != null ? `, ${numero(cfg.precio_referencia, 2)} ${cfg.moneda || 'EUR'}` : ''}).`, { de: 'clientes' });
    }
    let muestra = json('clientes/personas.json');
    if (!muestra || muestra.n !== this.run.n) {
      muestra = F.crearPersonas(p, cfg, this.run.n);
      await this.guardarArchivos({ 'clientes/personas.json': JSON.stringify(muestra, null, 2) + '\n' });
    }
    const tam = this.run.n <= 30 ? 15 : 25;
    const lotes = F.lotesDe(muestra.personas, tam);
    const decisiones = {};
    const leerHechas = () => {
      for (const [ruta, t] of Object.entries(p.archivos)) {
        if (!/^clientes\/respuestas-\d+\.jsonl$/.test(ruta)) continue;
        for (const l of t.split('\n')) {
          try {
            const o = JSON.parse(l);
            if (o?.id) decisiones[o.id] = String(o.decision || '');
          } catch {
            // línea vacía
          }
        }
      }
      this.run.clientes = { total: muestra.personas.length, ids: muestra.personas.map((x) => x.id), decisiones: { ...decisiones } };
      this.avisar('personas', this.run.clientes);
    };
    leerHechas();
    const pendientes = lotes.map((lote, i) => ({ lote, i })).filter(({ i }) => p.archivos[`clientes/respuestas-${i + 1}.jsonl`] == null);
    let hechos = lotes.length - pendientes.length;
    this.cambiarDep('clientes', { actividad: `Entrevistando a ${muestra.personas.length} personas (${hechos} de ${lotes.length} grupos)…` });
    await this.guardar(true);
    // Mientras responden, cada persona se enciende en cuanto su línea llega completa.
    const enDirecto = (lote) => {
      const ids = new Set(lote.map((x) => x.id));
      return (texto) => {
        let cambio = false;
        for (const linea of String(texto).split('\n')) {
          const t = linea.trim();
          if (!t.startsWith('{') || !t.endsWith('}')) continue;
          try {
            const o = JSON.parse(t);
            const dec = normalizarDecision(o?.decision);
            if (o && ids.has(o.id) && dec && decisiones[o.id] !== dec) {
              decisiones[o.id] = dec;
              cambio = true;
            }
          } catch {
            // línea a medias
          }
        }
        if (!cambio) return;
        this.run.clientes = { total: muestra.personas.length, ids: muestra.personas.map((x) => x.id), decisiones: { ...decisiones } };
        this.avisar('personas', this.run.clientes);
        this.guardar();
      };
    };
    const entrevistar = async ({ lote, i }) => {
      const prompt = F.promptRespuestas(p, cfg, lote);
      const opciones = { actividad: false, alTexto: enDirecto(lote) };
      let lineas = F.lineasRespuesta(await this.llamar('clientes', prompt, opciones), lote);
      if (lineas.length < Math.ceil(lote.length * 0.6)) lineas = F.lineasRespuesta(await this.llamar('clientes', `${prompt}\n\nIMPORTANTE: responde con una línea JSON por cada una de las ${lote.length} personas, sin nada más.`, opciones), lote);
      if (!lineas.length) throw new ErrorValidador('Las personas simuladas no han respondido en el formato esperado.');
      await this.guardarArchivos({ [`clientes/respuestas-${i + 1}.jsonl`]: lineas.join('\n') + '\n' });
      hechos++;
      leerHechas();
      this.cambiarDep('clientes', { actividad: `Entrevistando a ${muestra.personas.length} personas (${hechos} de ${lotes.length} grupos)…` });
      await this.guardar();
    };
    // Dos grupos a la vez: la oficina va más rápido sin saturar a Claude.
    const cola = [...pendientes];
    try {
      await Promise.all(
        [0, 1].map(async () => {
          while (cola.length) {
            if (this.parar) throw { code: 'cancelled' };
            await entrevistar(cola.shift());
          }
        }),
      );
    } catch (e) {
      // Si un grupo falla, se corta también el otro.
      cola.length = 0;
      for (const c of this.controles) c.abort();
      throw e;
    }
    this.cambiarDep('clientes', { actividad: 'La calculadora analiza las respuestas…' });
    const { d, resultados, md } = F.analizarClientes(p, p.archivos);
    this.respuestas = d;
    await this.guardarArchivos({ 'clientes/resultados.json': JSON.stringify(resultados, null, 2) + '\n', 'clientes/resultados.md': md + '\n' });
    this.apuntar('dato', `Sala de clientes: ${Math.round(resultados.intencion_declarada * resultados.n_respuestas)} de ${resultados.n_respuestas} dicen que comprarían; compra realista ${numero(resultados.compra_estimada * 100)} %.`, { de: 'clientes' });
    this.cambiarDep('clientes', { actividad: 'Escribiendo el informe…' });
    const r = await this.pedirYProcesar('clientes', F.promptInformeClientes(p, cfg, resultados, md, d.respuestas, poblacion), (t) => F.procesarInformeClientes(p, t, md, poblacion));
    await this.guardarArchivos({ '04-clientes.md': r.archivo });
    await this.terminarFase('clientes', { comun: r.comun, destacado: `Compra realista ${numero(resultados.compra_estimada * 100)} %` });
  }

  respuestasClientes() {
    if (this.respuestas) return this.respuestas;
    try {
      return F.analizarClientes(this.p, this.p.archivos).d;
    } catch {
      return null;
    }
  }

  async fasePrecio() {
    const p = this.p;
    const resultados = p.archivos['clientes/resultados.json'] ? JSON.parse(p.archivos['clientes/resultados.json']) : null;
    const d = this.respuestasClientes();
    const r = await this.pedirYProcesar('precio', F.promptPrecio(p, resultados), (t) => F.procesarPrecio(p, t, d), { herramientas: true });
    await this.guardarArchivos(r.archivos);
    await this.terminarFase('precio', r);
  }

  async faseMarca() {
    const r = await this.pedirYProcesar('marca', F.promptMarca(this.p), (t) => F.procesarMarca(this.p, t), { herramientas: true });
    if (r.paleta?.length) this.run.paleta = r.paleta;
    await this.guardarArchivos(r.archivos);
    await this.terminarFase('marca', r);
  }

  async faseMarketing() {
    const p = this.p;
    const pr = p.archivos['precio.json'] ? JSON.parse(p.archivos['precio.json']) : null;
    let margen = null;
    if (pr?.productos?.length) {
      const principal = [...pr.productos].sort((a, b) => (b.mezcla ?? 0) - (a.mezcla ?? 0))[0];
      const neto = pr.precios_con_iva === false ? principal.precio : principal.precio / (1 + (pr.iva || 0));
      if (principal.coste_unitario != null) margen = neto - principal.coste_unitario;
    }
    const resultados = p.archivos['clientes/resultados.json'] ? JSON.parse(p.archivos['clientes/resultados.json']) : null;
    const poblacion = p.archivos['clientes/poblacion.json'] ? JSON.parse(p.archivos['clientes/poblacion.json']) : null;
    const r = await this.pedirYProcesar('marketing', F.promptMarketing(p, margen, resultados, poblacion), (t) => F.procesarMarketing(p, t), { herramientas: true });
    await this.guardarArchivos(r.archivos);
    await this.terminarFase('marketing', r);
  }

  // Busca en la web, una a una, las cifras de las cuentas sin fuente actual y comprobada, y mete lo
  // encontrado (valor, página, fecha y cita) en los datos; lo que no aparece queda [POR VERIFICAR].
  // Cada lote hecho se guarda (con las páginas vistas) para no repetirlo si la oficina se corta.
  async comprobarCifras(sup) {
    const p = this.p;
    const m = sup?.moneda || p.ficha?.moneda || 'EUR';
    const items = F.cifrasAComprobar(p, sup, (url) => this.textoDePagina(url));
    p.comprobacion = null;
    if (!items.length) {
      this.apuntar('dato', 'Finanzas: todas las cifras de las cuentas tienen una fuente actual y comprobada.', { de: 'finanzas' });
      // Queda constancia de que se comprobaron (sin ella, una revalidación rehace las cuentas para comprobarlas).
      await this.guardarArchivos({ [F.RUTA_COMPROBACION]: JSON.stringify({ fecha: hoy(), registro: [] }, null, 2) + '\n' });
      return;
    }
    const conWeb = Boolean(p.web && this.web && !this.webCaida);
    const lotes = [];
    for (let i = 0; i < items.length; i += F.CIFRAS_POR_LOTE) lotes.push(items.slice(i, i + F.CIFRAS_POR_LOTE));
    const respuestas = [];
    if (conWeb) {
      this.apuntar('dato', `Finanzas comprueba en la web, una a una, ${numero(items.length)} cifras de las cuentas sin fuente actual y comprobada.`, { de: 'finanzas' });
      const vistas = (p.fuentes.finanzas ??= new Map());
      for (let k = 0; k < lotes.length; k++) {
        if (this.parar) throw { code: 'cancelled' };
        const id = `${this.run.id}--comprobacion-${k + 1}`;
        const huella = F.huellaDocumento(JSON.stringify(lotes[k].map((x) => [x.id, x.valor, x.fuente ?? ''])));
        const s0 = await this.db.collection('textos').doc(id).get().catch(() => null);
        const x0 = s0?.exists ? s0.data() : null;
        let datos = null;
        if (x0 && x0.huella === huella && typeof x0.contenido === 'string') {
          try {
            datos = JSON.parse(x0.contenido);
            for (const v of Array.isArray(x0.vistas) ? x0.vistas : []) if (v?.url && !vistas.has(F.normalizarUrl(v.url))) vistas.set(F.normalizarUrl(v.url), { url: v.url, titulo: '', fecha: v.fecha || null, leida: true, citada: false });
          } catch {
            datos = null;
          }
        }
        if (!datos) {
          this.cambiarDep('finanzas', { actividad: `Comprobando cifras en la web (${numero(Math.min(items.length, (k + 1) * F.CIFRAS_POR_LOTE))} de ${numero(items.length)})…` });
          await this.guardar();
          const antes = new Set(vistas.keys());
          datos = await this.pedirYProcesar('finanzas', F.promptComprobacion(p, lotes[k], k + 1, lotes.length), (t) => {
            const r = F.separarRespuesta(t);
            if (!r.datos || !Array.isArray(r.datos.cifras)) throw new ErrorValidador(`la comprobación no trae su lista de cifras (${r.error || 'sin "cifras"'})`);
            return r.datos;
          }, { mostrar: false, herramientas: true });
          // Cada cifra "encontrada": ¿está su cita (o su número) en lo que se leyó de esa página?
          for (const c of Array.isArray(datos.cifras) ? datos.cifras : []) {
            if (!c || !c.encontrada || typeof c.url !== 'string') continue;
            const it = lotes[k].find((x) => x.id === String(c.id));
            const porcentual = Boolean(it && String(it.unidad).startsWith('tanto'));
            c.verificacion = F.verificarEnPagina({ cita: c.cita, valor: porcentual ? tasa(c.valor, null) : num(c.valor, null), porcentual, calculo: c.calculo }, this.textoDePagina(c.url));
          }
          const nuevas = [...vistas.entries()].filter(([k2]) => !antes.has(k2)).map(([, v]) => ({ url: v.url, fecha: v.fecha || null })).slice(0, 200);
          await this.escribir('textos', id, { run: this.run.id, clave: 'comprobacion', k: k + 1, huella, contenido: JSON.stringify(datos), vistas: nuevas });
        }
        respuestas.push(...(Array.isArray(datos.cifras) ? datos.cifras : []));
      }
    } else {
      this.apuntar('aviso', `Finanzas: ${numero(items.length)} cifras de las cuentas no tienen fuente comprobada y, sin internet, no se pueden buscar: quedan [POR VERIFICAR].`, { de: 'finanzas' });
    }
    const { archivos, registro } = F.aplicarComprobacion(p, sup, items, { cifras: respuestas }, F.enlacesComprobados(p));
    p.comprobacion = registro;
    await this.guardarArchivos({ ...archivos, [F.RUTA_COMPROBACION]: JSON.stringify({ fecha: hoy(), registro }, null, 2) + '\n', [F.RUTA_COMPROBACION_MD]: F.archivoComprobacion(registro, m) });
    const ok = registro.filter((x) => x.estado === 'comprobada');
    const cambian = ok.filter((x) => x.antes != null && x.ahora != null && Math.abs(x.ahora - x.antes) > Math.max(0.005, Math.abs(x.antes) * 0.02));
    const noEstan = registro.filter((x) => /no aparece en lo que se leyó/.test(x.porque || ''));
    this.apuntar('dato', `Finanzas: ${numero(ok.length)} de ${numero(registro.length)} cifras comprobadas en su página${cambian.length ? ` (${numero(cambian.length)} cambian de valor)` : ''}${registro.length - ok.length ? `; ${numero(registro.length - ok.length)} quedan [POR VERIFICAR]${noEstan.length ? `, ${numero(noEstan.length)} de ellas porque la cifra no estaba en la página que se citaba` : ''}` : ''}.`, { de: 'finanzas' });
  }

  // Lo que se leyó de una página en esta validación (en cualquier departamento).
  textoDePagina(url) {
    const k = F.normalizarUrl(url);
    if (!k) return '';
    return Object.values(this.p.fuentes || {})
      .map((vistas) => vistas?.get?.(k)?.texto || '')
      .filter(Boolean)
      .join('\n');
  }

  async faseFinanzas() {
    const p = this.p;
    this.cambiarDep('finanzas', { actividad: 'Repasando los supuestos de las cuentas…' });
    const { sup, palancas, respaldo } = await this.pedirYProcesar('finanzas', F.promptSupuestos(p), (t) => F.procesarSupuestos(p, t), { mostrar: false, herramientas: true });
    // Como un cirujano: cada cifra sin fuente actual y comprobada se busca en la web antes de las cuentas.
    await this.comprobarCifras(sup);
    // El mercado entero, persona a persona: de aquí salen las ventas de las cuentas.
    let mercado = null;
    let mercadoMd = '';
    try {
      const e = F.entradaMercado(p, sup, this.respuestasClientes(), this.run.modo);
      this.run.mercado = { personas: e.N, vueltas: e.M, vuelta: 0, poblacion: e.poblacion.total, tipo: e.tipo, embudo: null };
      this.apuntar('dato', `Finanzas simula el mercado: ${numero(e.N)} personas, ${e.M} veces, sobre ${numero(e.poblacion.total)} personas reales.`, { de: 'finanzas' });
      this.cambiarDep('finanzas', { actividad: `Simulando ${numero(e.N)} personas del mercado…` });
      await this.guardar(true);
      const motor = this;
      const r = await simularMercadoPoco(
        e,
        ({ vuelta, de }) => {
          if (vuelta % 4 !== 0 && vuelta !== de) return;
          this.run.mercado.vuelta = vuelta;
          this.cambiarDep('finanzas', { actividad: `Simulando ${numero(e.N)} personas del mercado (vuelta ${vuelta} de ${de})…` });
          this.guardar();
        },
        { get aborted() { return motor.parar; } },
      );
      const inf = informeMercado(r, { origen: 'con la calculadora de la oficina' });
      mercado = inf.json;
      mercadoMd = inf.texto;
      this.run.mercado = { ...this.run.mercado, vuelta: e.M, embudo: mercado.embudo_12 };
      await this.guardarArchivos({ 'mercado.json': JSON.stringify(mercado, null, 2) + '\n', 'mercado.md': mercadoMd });
      this.apuntar('dato', `Finanzas: ${fraseMercado(mercado)}`, { de: 'finanzas' });
    } catch (e) {
      if (e?.code === 'cancelled' || !(e instanceof ErrorValidador)) throw e;
      this.run.mercado = null;
      this.apuntar('aviso', `Finanzas: no se puede simular el mercado (${e.message}) Las ventas se estiman a mano y las cuentas quedan sin fundamento.`, { de: 'finanzas' });
    }
    this.cambiarDep('finanzas', { actividad: 'La calculadora hace las cuentas mes a mes…' });
    await this.guardar(true);
    const calc = F.calcularFinanzas(p, sup, palancas, mercado, respaldo);
    const mt = calc.json.escenarios.base.metricas;
    this.apuntar('dato', `Finanzas: inversión ${numero(mt.inversion)} · te faltan ${numero(mt.faltanConColchon)} con colchón · equilibrio ${mt.equilibrioDia == null ? 'imposible' : `${numero(mt.equilibrioDia, 1)} ${calc.c.unidad} al día`}${calc.json.probabilidad ? ` · sale bien en ${numero(calc.json.probabilidad.con_mes_positivo * 100)} % de las simulaciones` : ''}.`, { de: 'finanzas' });
    if (calc.json.fundamentos && !calc.json.fundamentos.fundado) this.apuntar('aviso', `Finanzas: falta fundamento: ${calc.json.fundamentos.faltan.join('; ')}.`, { de: 'finanzas' });
    this.cambiarDep('finanzas', { actividad: 'Escribiendo el informe…' });
    const r = await this.pedirYProcesar('finanzas', F.promptInformeFinanzas(p, calc, mercadoMd), (t) => F.procesarInformeFinanzas(p, t, calc, mercadoMd));
    await this.guardarArchivos(r.archivos);
    await this.terminarFase('finanzas', r);
  }

  async faseVeredicto() {
    const r = await this.pedirYProcesar('veredicto', F.promptVeredicto(this.p), (t) => F.procesarVeredicto(this.p, t), { tier: 'complex' });
    await this.guardarArchivos(r.archivos);
    this.run.veredicto = r.veredicto;
    this.run.nota = r.comun.nota;
    this.run.verificacion = r.verificacion;
    if (r.rebajado) this.apuntar('aviso', `Dirección: el veredicto se queda en VALIDAR PRIMERO porque ${[!r.verificacion.fuentesOk ? 'la competencia o la normativa no están comprobadas en la web' : '', !r.verificacion.cuentasOk ? 'las cuentas no tienen fundamento' : ''].filter(Boolean).join(' y ')}.`, { de: 'veredicto' });
    await this.terminarFase('veredicto', r);
  }
}
