// Clientes simulados: muestra variada de personas, análisis de sus respuestas (corrigiendo el
// optimismo) y precio que aceptan. Sin Node: lo usan la terminal (clientes.mjs) y el panel publicado.
import { ErrorValidador, hoy, num, tasa, entero, redondear, dinero, numero, porcentaje, tablaMd, slugify, normalizarClave, recortar } from './util.mjs';

// ---------- Corrección del optimismo ----------
// Qué parte de cada respuesta acaba comprando de verdad. Es la regla habitual en estudios de
// intención de compra (≈75 % de los "seguro que sí", ≈25 % de los "probablemente sí"), con un
// descuento extra porque las personas simuladas son más optimistas que las reales.
export const PESO_COMPRA = { definitivamente_si: 0.75, probablemente_si: 0.25, quizas: 0.1, probablemente_no: 0.03, definitivamente_no: 0 };
export const FACTOR_SIMULACION = 0.7;

export const DECISIONES = ['definitivamente_si', 'probablemente_si', 'quizas', 'probablemente_no', 'definitivamente_no'];
export const ETIQUETA_DECISION = {
  definitivamente_si: 'Definitivamente sí',
  probablemente_si: 'Probablemente sí',
  quizas: 'Quizás',
  probablemente_no: 'Probablemente no',
  definitivamente_no: 'Definitivamente no',
};
export const FRECUENCIAS = ['nunca', 'una_vez', 'ocasional', 'mensual', 'semanal'];
export const ETIQUETA_FRECUENCIA = { nunca: 'Nunca', una_vez: 'Una vez (para probar)', ocasional: 'De vez en cuando', mensual: 'Cada mes', semanal: 'Cada semana o más' };
export const OBJECIONES = ['precio', 'calidad_confianza', 'comodidad_acceso', 'no_lo_necesita', 'prefiere_alternativa', 'otro', 'ninguna'];
export const ETIQUETA_OBJECION = {
  precio: 'Precio',
  calidad_confianza: 'Calidad o confianza',
  comodidad_acceso: 'Comodidad o acceso',
  no_lo_necesita: 'No lo necesita',
  prefiere_alternativa: 'Prefiere su alternativa',
  otro: 'Otra',
  ninguna: 'Ninguna',
};

// ---------- Distribuciones para crear personas variadas ----------
// Adopción de novedades (curva de Rogers): pocos innovadores, muchos que esperan a ver.
export const ADOPCION = [
  ['innovador', 0.025],
  ['pionero', 0.135],
  ['mayoria_temprana', 0.34],
  ['mayoria_tardia', 0.34],
  ['rezagado', 0.16],
];
export const ETIQUETA_ADOPCION = { innovador: 'innovador', pionero: 'pionero', mayoria_temprana: 'mayoría temprana', mayoria_tardia: 'mayoría tardía', rezagado: 'rezagado' };
const SENSIBILIDAD = {
  baja: [['baja', 0.45], ['media', 0.4], ['alta', 0.15]],
  media: [['baja', 0.25], ['media', 0.45], ['alta', 0.3]],
  alta: [['baja', 0.1], ['media', 0.4], ['alta', 0.5]],
};
const ESCEPTICISMO = [[1, 0.1], [2, 0.2], [3, 0.35], [4, 0.25], [5, 0.1]];
const USO = {
  bajo: [['nunca', 0.35], ['rara_vez', 0.4], ['mensual', 0.2], ['semanal', 0.05]],
  medio: [['nunca', 0.15], ['rara_vez', 0.3], ['mensual', 0.35], ['semanal', 0.2]],
  alto: [['nunca', 0.05], ['rara_vez', 0.2], ['mensual', 0.4], ['semanal', 0.35]],
};
export const ETIQUETA_USO = { nunca: 'nunca', rara_vez: 'rara vez', mensual: 'cada mes', semanal: 'cada semana' };


// ---------- Aleatoriedad reproducible ----------
export function generador(semilla) {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashTexto(texto) {
  let h = 2166136261;
  for (const c of String(texto)) {
    h ^= c.codePointAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function barajar(lista, rng) {
  const l = [...lista];
  for (let i = l.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [l[i], l[j]] = [l[j], l[i]];
  }
  return l;
}

// Reparte n unidades según pesos (método del mayor resto): los totales cuadran siempre.
function repartir(pesos, n) {
  const total = pesos.reduce((s, p) => s + p, 0);
  if (total <= 0) return pesos.map((_, i) => (i === 0 ? n : 0));
  const exactos = pesos.map((p) => (p / total) * n);
  const cuentas = exactos.map(Math.floor);
  let resto = n - cuentas.reduce((s, c) => s + c, 0);
  const orden = exactos.map((e, i) => [e - Math.floor(e), i]).sort((x, y) => y[0] - x[0]);
  for (let k = 0; resto > 0; k = (k + 1) % orden.length, resto--) cuentas[orden[k][1]]++;
  return cuentas;
}

// Lista de k valores con las proporciones exactas de la distribución.
function estratificar(distribucion, k) {
  const cuentas = repartir(distribucion.map(([, p]) => p), k);
  return distribucion.flatMap(([valor], i) => Array(cuentas[i]).fill(valor));
}

function nivel(valor, porDefecto) {
  const t = normalizarClave(valor ?? '');
  if (['baja', 'bajo', 'low'].includes(t)) return porDefecto === 'media' ? 'baja' : 'bajo';
  if (['alta', 'alto', 'high'].includes(t)) return porDefecto === 'media' ? 'alta' : 'alto';
  return porDefecto;
}

// ---------- Normalización de respuestas ----------
export function normalizarDecision(v) {
  const t = normalizarClave(v ?? '');
  const mapa = {
    definitivamente_si: ['definitivamente_si', 'def_si', 'seguro_que_si', 'seguro', 'si', 'yes', 'definitely_yes'],
    probablemente_si: ['probablemente_si', 'prob_si', 'creo_que_si', 'probably_yes'],
    quizas: ['quizas', 'quiza', 'tal_vez', 'no_se', 'puede', 'puede_que', 'maybe'],
    probablemente_no: ['probablemente_no', 'prob_no', 'creo_que_no', 'probably_no'],
    definitivamente_no: ['definitivamente_no', 'def_no', 'no', 'nunca', 'definitely_no'],
  };
  for (const [clave, sinonimos] of Object.entries(mapa)) if (sinonimos.includes(t)) return clave;
  return null;
}

export function normalizarFrecuencia(v) {
  const t = normalizarClave(v ?? '');
  if (!t) return null;
  if (['nunca', 'ninguna', 'no', 'never'].includes(t)) return 'nunca';
  if (['una_vez', 'solo_una_vez', 'probar', 'para_probar', 'once'].includes(t)) return 'una_vez';
  if (['ocasional', 'a_veces', 'de_vez_en_cuando', 'trimestral', 'cada_2_3_meses', 'ocasionalmente'].includes(t)) return 'ocasional';
  if (['mensual', 'cada_mes', 'al_mes', 'monthly', 'quincenal'].includes(t)) return 'mensual';
  if (['semanal', 'cada_semana', 'varias_veces_por_semana', 'diaria', 'diario', 'weekly'].includes(t)) return 'semanal';
  return null;
}

export function normalizarObjecion(v) {
  const t = normalizarClave(v ?? '');
  if (!t) return 'ninguna';
  if (OBJECIONES.includes(t)) return t;
  if (['caro', 'precio_alto', 'price'].includes(t)) return 'precio';
  if (['calidad', 'confianza', 'desconfianza'].includes(t)) return 'calidad_confianza';
  if (['comodidad', 'acceso', 'ubicacion', 'distancia', 'horario'].includes(t)) return 'comodidad_acceso';
  if (['necesidad', 'no_necesita', 'no_le_interesa', 'no_lo_necesito'].includes(t)) return 'no_lo_necesita';
  if (['alternativa', 'competencia', 'prefiere_otra'].includes(t)) return 'prefiere_alternativa';
  if (['ninguno', 'nada', 'no'].includes(t)) return 'ninguna';
  return 'otro';
}

function emparejarAlternativa(v, alternativas) {
  const t = normalizarClave(v ?? '');
  if (!t || ['ninguna', 'ninguno', 'este', 'este_producto', 'nada'].includes(t)) return 'ninguna';
  for (const alt of alternativas) {
    const a = normalizarClave(alt);
    if (a === t || (t.length >= 4 && a.includes(t)) || (a.length >= 4 && t.includes(a))) return alt;
  }
  return 'otra';
}

// ---------- Muestra ----------
// Crea una muestra variada de personas a partir de segmentos.json (cfg). Devuelve lo que se guarda
// en personas.json ("salida") y los avisos. Reproducible: la misma semilla da las mismas personas.
export function crearMuestra(slug, cfg, opciones = {}) {
  const avisos = [];
  const segmentos = (cfg?.segmentos || []).filter((s) => s && (s.id || s.nombre));
  if (segmentos.length < 2) throw new ErrorValidador('segmentos.json necesita al menos 2 segmentos (incluye uno que no sea tu cliente ideal).');
  let n = entero(opciones.n, 100);
  if (n < 10) n = 10;
  if (n > 200) {
    avisos.push('Aviso: máximo 200 personas; se usan 200.');
    n = 200;
  }
  const semilla = opciones.semilla != null ? entero(opciones.semilla, 1) : hashTexto(slug);
  const rng = generador(semilla);
  const cuentas = repartir(segmentos.map((s) => Math.max(0, num(s.peso, 1))), n);
  let personas = [];
  segmentos.forEach((s, i) => {
    const k = cuentas[i];
    if (!k) return;
    const adopcion = barajar(estratificar(ADOPCION, k), rng);
    const sensibilidad = barajar(estratificar(SENSIBILIDAD[nivel(s.sensibilidad_precio, 'media')], k), rng);
    const escepticismo = barajar(estratificar(ESCEPTICISMO, k), rng);
    const uso = barajar(estratificar(USO[nivel(s.uso_categoria, 'medio')], k), rng);
    const situaciones = Array.isArray(s.situaciones) && s.situaciones.length ? barajar(s.situaciones, rng) : null;
    const edad = Array.isArray(s.edad) && s.edad.length === 2 ? s.edad.map((x) => entero(x, null)) : null;
    for (let j = 0; j < k; j++) {
      personas.push({
        segmento: s.id || slugify(s.nombre),
        segmento_nombre: s.nombre || s.id,
        edad: edad && edad[0] != null && edad[1] != null ? edad[0] + Math.floor(rng() * (edad[1] - edad[0] + 1)) : null,
        adopcion: adopcion[j],
        sensibilidad_precio: sensibilidad[j],
        escepticismo: escepticismo[j],
        uso_categoria: uso[j],
        situacion: situaciones ? situaciones[j % situaciones.length] : null,
      });
    }
  });
  // Se mezclan para que cada lote de respuestas tenga personas de todos los segmentos.
  personas = barajar(personas, rng).map((p, i) => ({ id: 'C' + String(i + 1).padStart(3, '0'), ...p }));
  const salida = {
    generado: hoy(),
    semilla,
    n,
    producto: cfg.producto || '',
    precio_referencia: num(cfg.precio_referencia, null),
    moneda: cfg.moneda || 'EUR',
    alternativas: cfg.alternativas || [],
    personas,
  };
  return { salida, segmentos, cuentas, avisos };
}

// Texto que enseña la terminal al crear la muestra (y que sirve de guion para las respuestas).
export function textoMuestra(slug, { salida, segmentos, cuentas }) {
  const { personas, n, semilla, moneda } = salida;
  const lineas = [];
  lineas.push(`Muestra creada: ${n} personas · semilla ${semilla} · proyectos/${slug}/clientes/personas.json`);
  lineas.push(`Producto: ${salida.producto || '(sin describir)'}${salida.precio_referencia != null ? ` · precio de referencia ${dinero(salida.precio_referencia, moneda, 2)}` : ''}`);
  lineas.push(`Alternativas: ${(salida.alternativas || []).join(' | ') || '(ninguna definida)'}\n`);
  lineas.push(tablaMd(['Segmento', 'Personas'], segmentos.map((s, i) => [s.nombre || s.id, cuentas[i]])));
  lineas.push('\nPersonas (id · segmento · edad · adopción · sensibilidad al precio · escepticismo 1-5 · compra la categoría · situación):');
  for (const p of personas) {
    const partes = [
      p.id,
      p.segmento,
      p.edad != null ? `${p.edad} años` : null,
      ETIQUETA_ADOPCION[p.adopcion],
      `precio: ${p.sensibilidad_precio}`,
      `escepticismo ${p.escepticismo}`,
      `categoría: ${ETIQUETA_USO[p.uso_categoria]}`,
      p.situacion,
    ].filter(Boolean);
    lineas.push(partes.join(' · '));
  }
  lineas.push(`
Formato de respuesta: una línea JSON por persona en clientes/respuestas-1.jsonl, respuestas-2.jsonl...
{"id":"C001","nombre":"Lucía","perfil":"31 años, comparte piso","decision":"probablemente_no","frecuencia":"nunca","alternativa":"${(salida.alternativas[0] || 'una de las alternativas')}","objecion_tipo":"precio","objecion":"...","gusta":"...","cita":"...","vw_demasiado_barato":6,"vw_barato":9,"vw_caro":13,"vw_demasiado_caro":17}
  decision: ${DECISIONES.join(' | ')}
  frecuencia: ${FRECUENCIAS.join(' | ')}
  alternativa: lo que elegiría en su lugar (una de las alternativas, exacta) o "ninguna" si elige este producto
  objecion_tipo: ${OBJECIONES.join(' | ')}
  vw_*: precios del producto de referencia (demasiado barato < barato < caro < demasiado caro)`);
  return lineas.join('\n');
}

// ---------- Lectura de respuestas ----------
// Lee las respuestas de los clientes simulados. "archivos": lista de [nombre, texto] de los
// respuestas-*.jsonl (o .json) de la carpeta clientes/, en cualquier orden.
export function leerRespuestasDe(slug, { cfg = null, muestra = null, archivos: entradas = [] } = {}) {
  cfg = cfg || {};
  const personas = muestra?.personas || [];
  const porId = new Map(personas.map((p) => [p.id, p]));
  const alternativas = muestra?.alternativas || cfg.alternativas || [];
  const ordenadas = entradas
    .filter(([f]) => /^respuestas.*\.jsonl?$/i.test(f))
    .sort(([a], [b]) => a.localeCompare(b, 'es', { numeric: true }));
  const textos = new Map(ordenadas);
  const archivos = ordenadas.map(([f]) => f);
  if (!archivos.length) throw new ErrorValidador(`No hay respuestas: crea proyectos/${slug}/clientes/respuestas-1.jsonl (una línea JSON por persona).`);
  const brutas = [];
  const errores = [];
  for (const archivo of archivos) {
    const texto = String(textos.get(archivo) ?? '').replace(/^\uFEFF/, '');
    if (archivo.toLowerCase().endsWith('.json') && texto.trim().startsWith('[')) {
      try {
        for (const o of JSON.parse(texto)) brutas.push([o, `${archivo}`]);
      } catch (e) {
        errores.push(`${archivo}: no es un JSON válido (${e.message})`);
      }
      continue;
    }
    texto.split(/\r?\n/).forEach((linea, i) => {
      const t = linea.trim().replace(/,\s*$/, '');
      if (!t || t.startsWith('//') || t === '[' || t === ']') return;
      try {
        brutas.push([JSON.parse(t), `${archivo}:${i + 1}`]);
      } catch {
        errores.push(`${archivo}:${i + 1} no es JSON válido`);
      }
    });
  }
  const respuestas = new Map();
  for (const [o, donde] of brutas) {
    if (!o || typeof o !== 'object' || !o.id) {
      errores.push(`${donde}: falta "id"`);
      continue;
    }
    const decision = normalizarDecision(o.decision);
    if (!decision) {
      errores.push(`${donde}: decisión no reconocida (${o.decision})`);
      continue;
    }
    const positiva = decision === 'definitivamente_si' || decision === 'probablemente_si';
    let frecuencia = normalizarFrecuencia(o.frecuencia);
    if (!frecuencia) frecuencia = positiva ? 'una_vez' : 'nunca';
    const persona = porId.get(o.id);
    respuestas.set(o.id, {
      id: o.id,
      nombre: o.nombre || '',
      perfil: o.perfil || '',
      segmento: persona?.segmento_nombre || o.segmento || 'Sin segmento',
      decision,
      frecuencia,
      alternativa: emparejarAlternativa(o.alternativa, alternativas),
      objecion_tipo: normalizarObjecion(o.objecion_tipo),
      objecion: o.objecion || '',
      gusta: o.gusta || '',
      cita: o.cita || '',
      vw: [num(o.vw_demasiado_barato, null), num(o.vw_barato, null), num(o.vw_caro, null), num(o.vw_demasiado_caro, null)],
      conocida: Boolean(persona),
    });
  }
  return {
    cfg,
    muestra,
    personas,
    alternativas,
    respuestas: [...respuestas.values()],
    errores,
    moneda: muestra?.moneda || cfg.moneda || 'EUR',
    producto: muestra?.producto || cfg.producto || '',
    precioRef: num(muestra?.precio_referencia ?? cfg.precio_referencia, null),
  };
}

// ---------- Van Westendorp ----------
export function vwCoherentes(respuestas) {
  const ok = [];
  let incoherentes = 0;
  for (const r of respuestas) {
    const [a, b, c, d] = r.vw;
    if ([a, b, c, d].some((x) => x == null)) continue;
    if (a > 0 && a <= b && b <= c && c <= d && a < d) ok.push(r);
    else incoherentes++;
  }
  return { ok, incoherentes };
}

export function mediana(valores) {
  const v = valores.filter((x) => x != null).sort((x, y) => x - y);
  if (!v.length) return null;
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}

// Punto donde una curva descendente (f) cruza a una ascendente (g).
function cruce(f, g, desde, hasta, pasos = 600) {
  const paso = (hasta - desde) / pasos;
  let previo = null;
  for (let i = 0; i <= pasos; i++) {
    const p = desde + i * paso;
    const diferencia = f(p) - g(p);
    if (diferencia <= 0) {
      if (!previo || diferencia === 0) return p;
      const [pp, dp] = previo;
      return pp + (dp / (dp - diferencia)) * (p - pp);
    }
    previo = [p, diferencia];
  }
  return null;
}

export function vanWestendorp(respuestas) {
  const { ok, incoherentes } = vwCoherentes(respuestas);
  const resultado = { n_coherentes: ok.length, n_incoherentes: incoherentes, medianas: null, pmc: null, opp: null, ipp: null, pme: null };
  if (ok.length < 5) return resultado;
  const col = (i) => ok.map((r) => r.vw[i]);
  const [dBarato, barato, caro, dCaro] = [col(0), col(1), col(2), col(3)];
  const n = ok.length;
  const proporcion = (lista, cond) => lista.filter(cond).length / n;
  const demasiadoBarato = (p) => proporcion(dBarato, (x) => x >= p);
  const noBarato = (p) => 1 - proporcion(barato, (x) => x >= p);
  const caroC = (p) => proporcion(caro, (x) => x <= p);
  const noCaro = (p) => 1 - caroC(p);
  const demasiadoCaro = (p) => proporcion(dCaro, (x) => x <= p);
  const todos = [...dBarato, ...barato, ...caro, ...dCaro];
  const desde = Math.min(...todos) * 0.9;
  const hasta = Math.max(...todos) * 1.1;
  resultado.medianas = { demasiado_barato: mediana(dBarato), barato: mediana(barato), caro: mediana(caro), demasiado_caro: mediana(dCaro) };
  // Definiciones clásicas de Van Westendorp (curvas "no barato" y "no caro").
  resultado.pmc = cruce(demasiadoBarato, noBarato, desde, hasta); // límite inferior del rango aceptable
  resultado.pme = cruce(noCaro, demasiadoCaro, desde, hasta); // límite superior del rango aceptable
  resultado.opp = cruce(demasiadoBarato, demasiadoCaro, desde, hasta); // precio óptimo (menos rechazo)
  resultado.ipp = cruce(noCaro, noBarato, desde, hasta); // precio de indiferencia
  for (const k of ['pmc', 'pme', 'opp', 'ipp']) resultado[k] = resultado[k] == null ? null : redondear(resultado[k], 2);
  return resultado;
}

// ---------- Análisis ----------
function contar(lista, clave) {
  const mapa = new Map();
  for (const x of lista) mapa.set(clave(x), (mapa.get(clave(x)) || 0) + 1);
  return mapa;
}

export function compraEstimada(lista) {
  if (!lista.length) return 0;
  return (lista.reduce((s, r) => s + PESO_COMPRA[r.decision], 0) / lista.length) * FACTOR_SIMULACION;
}

function esPositiva(r) {
  return r.decision === 'definitivamente_si' || r.decision === 'probablemente_si';
}

function repiten(lista) {
  const pos = lista.filter(esPositiva);
  if (!pos.length) return null;
  return pos.filter((r) => r.frecuencia === 'mensual' || r.frecuencia === 'semanal').length / pos.length;
}

// Analiza las respuestas (corrige el optimismo, repetición, objeciones, segmentos y precio).
// Devuelve lo que va a resultados.json y el texto de resultados.md.
export function analizarRespuestas(d) {
  const rs = d.respuestas;
  const n = rs.length;
  if (!n) throw new ErrorValidador('No hay ninguna respuesta válida.');
  const avisos = [];
  const sinRespuesta = d.personas.filter((p) => !rs.some((r) => r.id === p.id)).map((p) => p.id);
  if (sinRespuesta.length) avisos.push(`${sinRespuesta.length === 1 ? '1 persona de la muestra no tiene' : `${sinRespuesta.length} personas de la muestra no tienen`} respuesta (${sinRespuesta.slice(0, 10).join(', ')}${sinRespuesta.length > 10 ? '…' : ''}).`);
  const desconocidas = rs.filter((r) => !r.conocida).length;
  if (d.personas.length && desconocidas) avisos.push(`${desconocidas} respuestas tienen un id que no está en personas.json.`);
  if (d.errores.length) avisos.push(`${d.errores.length === 1 ? '1 línea con errores' : `${d.errores.length} líneas con errores`}: ${d.errores.slice(0, 5).join('; ')}${d.errores.length > 5 ? '…' : ''}`);

  const porDecision = contar(rs, (r) => r.decision);
  const declarada = rs.filter(esPositiva).length / n;
  const estimada = compraEstimada(rs);
  if (declarada > 0.7) avisos.push(`El ${numero(declarada * 100)} % dice que sí: sospechosamente alto. Revisa que las personas escépticas y las que no compran la categoría respondan como tales.`);
  if (n < 20) avisos.push('Menos de 20 respuestas: los porcentajes bailan mucho.');

  const positivos = rs.filter(esPositiva);
  const porFrecuencia = contar(positivos, (r) => r.frecuencia);
  const repetirian = repiten(rs);

  const porAlternativa = contar(rs, (r) => r.alternativa);
  const alternativas = [...porAlternativa.entries()]
    .map(([nombre, k]) => ({ nombre: nombre === 'ninguna' ? 'Elegiría este producto' : nombre === 'otra' ? 'Otra' : nombre, n: k, pct: k / n }))
    .sort((a, b) => b.n - a.n);

  const objeciones = OBJECIONES.filter((o) => o !== 'ninguna')
    .map((tipo) => {
      const lista = rs.filter((r) => r.objecion_tipo === tipo);
      return { tipo, etiqueta: ETIQUETA_OBJECION[tipo], n: lista.length, pct: lista.length / n, ejemplos: lista.map((r) => r.objecion || r.cita).filter(Boolean).slice(0, 3) };
    })
    .filter((o) => o.n > 0)
    .sort((a, b) => b.n - a.n);

  const segmentos = [...new Set(rs.map((r) => r.segmento))].map((nombre) => {
    const lista = rs.filter((r) => r.segmento === nombre);
    const decisiones = Object.fromEntries(DECISIONES.map((k) => [k, lista.filter((r) => r.decision === k).length]));
    return { nombre, n: lista.length, decisiones, declarada: lista.filter(esPositiva).length / lista.length, estimada: compraEstimada(lista), repetirian: repiten(lista) };
  });
  segmentos.sort((a, b) => b.estimada - a.estimada);

  const vw = vanWestendorp(rs);
  if (vw.n_coherentes < 5) avisos.push('Menos de 5 respuestas de precio coherentes: no se puede calcular el rango de precios.');
  if (vw.n_incoherentes) avisos.push(`${vw.n_incoherentes === 1 ? '1 respuesta de precio incoherente' : `${vw.n_incoherentes} respuestas de precio incoherentes`} (no cumplen demasiado barato ≤ barato ≤ caro ≤ demasiado caro) ${vw.n_incoherentes === 1 ? 'se ha descartado' : 'se han descartado'} para el precio.`);
  const vwPrecios = rs.filter((r) => r.vw.every((x) => x != null)).map((r) => r.vw.join('|'));
  if (vwPrecios.length >= 10 && new Set(vwPrecios).size <= vwPrecios.length / 3) avisos.push('Muchas personas dan exactamente los mismos precios: poca variedad, revisa la simulación.');
  let enRango = null;
  if (d.precioRef != null && vw.pmc != null && vw.pme != null) {
    enRango = d.precioRef < vw.pmc ? 'por debajo del rango' : d.precioRef > vw.pme ? 'por encima del rango' : 'dentro del rango';
  }

  const resultados = {
    generado: hoy(),
    simulado: true,
    producto: d.producto,
    moneda: d.moneda,
    precio_referencia: d.precioRef,
    n_muestra: d.personas.length || null,
    n_respuestas: n,
    decisiones: Object.fromEntries(DECISIONES.map((k) => [k, porDecision.get(k) || 0])),
    intencion_declarada: redondear(declarada, 3),
    compra_estimada: redondear(estimada, 3),
    correccion: { pesos: PESO_COMPRA, factor_simulacion: FACTOR_SIMULACION },
    recompra: {
      base_positivos: positivos.length,
      frecuencias: Object.fromEntries(FRECUENCIAS.filter((f) => f !== 'nunca').map((f) => [f, porFrecuencia.get(f) || 0])),
      repetirian_cada_mes_o_mas: repetirian == null ? null : redondear(repetirian, 3),
    },
    alternativas: alternativas.map((a) => ({ ...a, pct: redondear(a.pct, 3) })),
    objeciones: objeciones.map((o) => ({ ...o, pct: redondear(o.pct, 3) })),
    segmentos: segmentos.map((s) => ({ ...s, declarada: redondear(s.declarada, 3), estimada: redondear(s.estimada, 3), repetirian: s.repetirian == null ? null : redondear(s.repetirian, 3) })),
    precio: { ...vw, referencia_en_rango: enRango },
    avisos,
  };

  const m = d.moneda;
  const lineas = [];
  lineas.push(`# Resultados de la simulación de clientes [SIMULADO]\n`);
  lineas.push(`Respuestas válidas: ${n}${d.personas.length ? ` de ${d.personas.length} personas` : ''} · Producto: ${d.producto || '—'}${d.precioRef != null ? ` · Precio planteado: ${dinero(d.precioRef, m, 2)}` : ''}\n`);
  lineas.push('## Intención de compra\n');
  lineas.push(tablaMd(['Respuesta', 'Personas', '%'], DECISIONES.map((k) => [ETIQUETA_DECISION[k], porDecision.get(k) || 0, porcentaje((porDecision.get(k) || 0) / n)])));
  lineas.push(`\n- Dicen que comprarían (sí + probablemente sí): **${porcentaje(declarada)}**`);
  lineas.push(`- Estimación realista de compra: **${porcentaje(estimada)}** (cuenta el 75 % de los "definitivamente sí", el 25 % de los "probablemente sí", el 10 % de los "quizás" y el 3 % de los "probablemente no", y después ×${numero(FACTOR_SIMULACION, 1)} por ser personas simuladas)\n`);
  lineas.push('## Repetición (entre los que comprarían)\n');
  if (positivos.length) {
    lineas.push(tablaMd(['Frecuencia', 'Personas', '%'], ['una_vez', 'ocasional', 'mensual', 'semanal'].map((f) => [ETIQUETA_FRECUENCIA[f], porFrecuencia.get(f) || 0, porcentaje((porFrecuencia.get(f) || 0) / positivos.length)])));
    lineas.push(`\nRepetirían cada mes o más: **${porcentaje(repetirian)}** de los que comprarían.\n`);
  } else lineas.push('Nadie compraría: no hay repetición que medir.\n');
  lineas.push('## Qué elegirían en su lugar\n');
  lineas.push(tablaMd(['Opción', 'Personas', '%'], alternativas.map((a) => [a.nombre, a.n, porcentaje(a.pct)])));
  lineas.push('\n## Objeciones\n');
  lineas.push(objeciones.length ? tablaMd(['Objeción', 'Personas', '%', 'Ejemplo'], objeciones.map((o) => [o.etiqueta, o.n, porcentaje(o.pct), recortar(o.ejemplos[0] || '', 90)])) : 'Ninguna objeción registrada.');
  lineas.push('\n## Por segmento\n');
  lineas.push(tablaMd(['Segmento', 'Personas', 'Dicen sí', 'Compra realista', 'Repetirían'], segmentos.map((s) => [s.nombre, s.n, porcentaje(s.declarada), porcentaje(s.estimada), s.repetirian == null ? '—' : porcentaje(s.repetirian)])));
  lineas.push('\n## Precio (método Van Westendorp)\n');
  if (vw.pmc != null || vw.pme != null) {
    lineas.push(`Respuestas de precio coherentes: ${vw.n_coherentes}\n`);
    lineas.push(
      tablaMd(
        ['Punto', 'Precio', 'Qué significa'],
        [
          ['Barato marginal (PMC)', dinero(vw.pmc, m, 2), 'Por debajo, más gente sospecha de la calidad que la que lo ve barato'],
          ['Precio óptimo (OPP)', dinero(vw.opp, m, 2), 'Donde menos gente lo rechaza por barato o por caro'],
          ['Indiferencia (IPP)', dinero(vw.ipp, m, 2), 'Tantos lo ven barato como caro: el precio "normal"'],
          ['Caro marginal (PME)', dinero(vw.pme, m, 2), 'Por encima, más gente lo ve demasiado caro que no caro'],
        ],
      ),
    );
    lineas.push(`\nRango aceptable: **${dinero(vw.pmc, m, 2)} – ${dinero(vw.pme, m, 2)}**.${enRango ? ` El precio planteado (${dinero(d.precioRef, m, 2)}) está ${enRango}.` : ''}`);
    const md = vw.medianas;
    lineas.push(`Medianas: demasiado barato ${dinero(md.demasiado_barato, m, 2)} · ganga ${dinero(md.barato, m, 2)} · caro ${dinero(md.caro, m, 2)} · demasiado caro ${dinero(md.demasiado_caro, m, 2)}\n`);
  } else lineas.push('No hay suficientes respuestas de precio coherentes.\n');
  if (avisos.length) {
    lineas.push('## Avisos\n');
    for (const a of avisos) lineas.push(`- ${a}`);
    lineas.push('');
  }
  const texto = lineas.join('\n');
  return { resultados, texto };
}

// ---------- Precio que maximiza ingresos o margen ----------
// Parte de la intención que se mantiene a un precio p, según los 4 precios de una persona.
export function aceptacion(p, [dBarato, , caro, dCaro]) {
  if (p >= dCaro) return 0;
  if (p > caro) return dCaro > caro ? (dCaro - p) / (dCaro - caro) : 0;
  if (p >= dBarato) return 1;
  return 0.5; // tan barato que algunos dudan de la calidad
}

// Prueba precios con las respuestas: qué precio da más ingresos o más margen (índices relativos).
export function precioSimulado(d, opciones = {}) {
  const { ok } = vwCoherentes(d.respuestas);
  if (ok.length < 5) throw new ErrorValidador('Hacen falta al menos 5 respuestas de precio coherentes. Ejecuta antes la simulación de clientes.');
  const coste = num(opciones.coste, null);
  const iva = tasa(opciones.iva, 0);
  const vw = vanWestendorp(d.respuestas);
  let precios;
  if (opciones.precios && opciones.precios !== true) {
    precios = String(opciones.precios)
      .split(/[;,\s]+/)
      .map((x) => num(x, null))
      .filter((x) => x != null && x > 0);
  } else {
    const bajo = (vw.pmc ?? mediana(ok.map((r) => r.vw[1]))) * 0.8;
    const alto = (vw.pme ?? mediana(ok.map((r) => r.vw[2]))) * 1.2;
    const paso = Math.max(0.5, Math.round(((alto - bajo) / 12) * 2) / 2);
    precios = [];
    for (let p = Math.max(paso, Math.round(bajo / paso) * paso); p <= alto + 1e-9; p += paso) precios.push(redondear(p, 2));
  }
  if (!precios.length) throw new ErrorValidador('No hay precios que probar.');
  const filas = precios.map((p) => {
    const demanda = ok.reduce((s, r) => s + PESO_COMPRA[r.decision] * FACTOR_SIMULACION * aceptacion(p, r.vw), 0) / ok.length;
    const neto = p / (1 + iva);
    return { precio: p, demanda, ingresos: p * demanda, margen: coste != null ? (neto - coste) * demanda : null };
  });
  const maxIngresos = Math.max(...filas.map((f) => f.ingresos));
  const maxMargen = coste != null ? Math.max(...filas.map((f) => f.margen)) : null;
  const m = d.moneda;
  const lineas = [];
  lineas.push(`Precio según los clientes simulados [SIMULADO] · ${ok.length} respuestas coherentes`);
  lineas.push(`Rango aceptable (Van Westendorp): ${dinero(vw.pmc, m, 2)} – ${dinero(vw.pme, m, 2)} · óptimo ${dinero(vw.opp, m, 2)} · indiferencia ${dinero(vw.ipp, m, 2)}`);
  if (coste != null) lineas.push(`Coste variable por unidad: ${dinero(coste, m, 2)}${iva ? ` · IVA ${porcentaje(iva)} incluido en los precios` : ''}`);
  lineas.push('');
  const cab = ['Precio', 'Compraría (estimado)', 'Ingresos (índice)'];
  if (coste != null) cab.push('Margen (índice)');
  cab.push('');
  lineas.push(
    tablaMd(
      cab,
      filas.map((f) => {
        const fila = [dinero(f.precio, m, 2), porcentaje(f.demanda, 1), maxIngresos > 0 ? numero((f.ingresos / maxIngresos) * 100) : '0'];
        if (coste != null) fila.push(maxMargen > 0 ? numero((f.margen / maxMargen) * 100) : numero(f.margen, 2));
        const marcas = [];
        if (f.ingresos === maxIngresos) marcas.push('← más ingresos');
        if (coste != null && f.margen === maxMargen && maxMargen > 0) marcas.push('← más margen');
        if (coste != null && f.precio / (1 + iva) <= coste) marcas.push('pierde dinero');
        fila.push(marcas.join(' '));
        return fila;
      }),
    ),
  );
  lineas.push('\nLos índices son relativos (100 = el mejor precio de la tabla). Sirven para comparar precios, no para prever ventas.');
  const json = {
    generado: hoy(),
    simulado: true,
    coste_unitario: coste,
    iva,
    van_westendorp: vw,
    filas: filas.map((f) => ({ precio: f.precio, demanda: redondear(f.demanda, 4), indice_ingresos: maxIngresos > 0 ? redondear((f.ingresos / maxIngresos) * 100, 1) : 0, indice_margen: coste != null && maxMargen > 0 ? redondear((f.margen / maxMargen) * 100, 1) : null })),
  };
  return { lineas, json };
}
