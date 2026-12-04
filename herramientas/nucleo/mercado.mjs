// Mercado simulado: de 100.000 a 500.000 personas del mercado real, mes a mes y una a una.
//
// - Cuánta gente hay y de qué grupos: de fuentes reales (clientes/poblacion.json).
// - Cuántas te conocen cada mes: del plan de marketing (marketing.json → alcance).
// - Qué hace cada persona: copia a una de las personas entrevistadas de su grupo (si compraría,
//   cada cuánto y qué precio le parece caro), con la corrección del optimismo de las entrevistas.
// - Todo se repite muchas veces moviendo los supuestos dentro de su rango y remuestreando las
//   entrevistas: de ahí salen el escenario pesimista (percentil 10), el base (50) y el optimista (90).
//
// La cantidad de personas simuladas no hace el resultado más real (si las entrevistas son
// optimistas, lo son igual con 100 que con 500.000): lo que lo ancla a la realidad es la población
// con fuente, el alcance calculado y la corrección del optimismo. Sin Node: lo usan la terminal
// (mercado.mjs) y el panel publicado.
import { ErrorValidador, hoy, num, tasa, entero, redondear, numero, porcentaje, dinero, tablaMd, normalizarClave, recortar } from './util.mjs';
import { PESO_COMPRA, FACTOR_SIMULACION, generador, hashTexto, aceptacion } from './clientes.mjs';
import { origenDe, etiquetaOrigen, esFundado } from './fundamentos.mjs';

export const PERSONAS_SIMULADAS = { rapido: 100000, completo: 500000 };
const MIN_PERSONAS = 10000;
const MAX_PERSONAS = 500000;
export const ITERACIONES = { rapido: 30, completo: 40 };
// Corrección del optimismo de las personas simuladas: entre ×0,5 y ×0,85 (central ×0,7). [SUPUESTO]
export const FACTOR_RANGO = [0.5, FACTOR_SIMULACION, 0.85];
// Compras al mes de quien repite, según lo que dijo en la entrevista ("de vez en cuando" = cada 3 meses).
export const COMPRAS_MES = { ocasional: 1 / 3, mensual: 1, semanal: 4 };
// De quienes se deciden, parte que compra el mismo mes en que te conoce (el resto, después). [SUPUESTO]
export const COMPRA_MISMO_MES = 0.6;
// Si nadie lo ha medido: parte de los clientes habituales que deja de comprar cada mes. [SUPUESTO]
export const ABANDONO_POR_DEFECTO = { unidades: 0.1, suscripcion: 0.06 };

const lista = (x) => (Array.isArray(x) ? x : []);
const valorMes = (v, t) => (Array.isArray(v) ? (v.length ? num(v[Math.min(t, v.length) - 1], 0) : 0) : num(v, 0));

// Triangular (mínimo, más probable, máximo).
function triangular(rng, a, c, b) {
  if (!(b > a)) return c;
  const u = rng();
  const f = (c - a) / (b - a);
  return u < f ? a + Math.sqrt(u * (b - a) * (c - a)) : b - Math.sqrt((1 - u) * (b - a) * (b - c));
}

function poisson(rng, l) {
  if (l <= 0) return 0;
  const L = Math.exp(-l);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= rng();
  } while (p > L);
  return k - 1;
}

function percentil(valores, q) {
  const v = [...valores].sort((a, b) => a - b);
  if (!v.length) return null;
  const i = (v.length - 1) * q;
  const lo = Math.floor(i);
  const hi = Math.ceil(i);
  return v[lo] + (v[hi] - v[lo]) * (i - lo);
}

const tres = (valores) => [percentil(valores, 0.1), percentil(valores, 0.5), percentil(valores, 0.9)];

function coherente(vw) {
  if (!Array.isArray(vw) || vw.length !== 4 || vw.some((x) => x == null || !Number.isFinite(x))) return false;
  const [a, b, c, d] = vw;
  return a > 0 && a <= b && b <= c && c <= d && a < d;
}

// Producto principal (el de más mezcla) y su precio.
function precioPrincipal(precio) {
  const productos = lista(precio?.productos).filter((x) => num(x.precio, 0) > 0);
  if (!productos.length) return null;
  const p = [...productos].sort((a, b) => num(b.mezcla, 0) - num(a.mezcla, 0))[0];
  return { nombre: p.nombre || 'Producto', precio: num(p.precio, null) };
}

// ---------- Entrada ----------

// Junta todo lo que necesita la simulación. respuestas: las de leerRespuestasDe (d.respuestas).
export function prepararMercado({ slug, poblacion = null, cfg = null, respuestas = [], precio = null, mkt = null, sup = null, modo = 'completo', opciones = {}, comprobadas = null } = {}) {
  const avisos = [];
  const pob = poblacion || {};
  const total = num(pob.total, null);
  if (total == null || total <= 0) throw new ErrorValidador('Falta cuánta gente hay en el mercado: clientes/poblacion.json con "total" (personas) y su "fuente".');
  let rango = Array.isArray(pob.rango) && pob.rango.length === 2 ? pob.rango.map((x) => num(x, null)) : null;
  if (rango && (rango[0] == null || rango[1] == null || rango[0] > total || rango[1] < total)) {
    rango = null;
    avisos.push('El rango de la población no incluye el total: se ignora.');
  }
  const oPob = origenDe(pob.fuente, { comprobadas });
  if (!esFundado(oPob)) avisos.push('La población del mercado no tiene una fuente comprobada: es un supuesto.');

  // Grupos: los de la sala de clientes, con el peso que dicen los datos reales (poblacion.json).
  const defs = lista(cfg?.segmentos).length ? lista(cfg.segmentos) : lista(pob.segmentos);
  const pesosPob = new Map(lista(pob.segmentos).flatMap((s) => [[normalizarClave(s.id || ''), s], [normalizarClave(s.nombre || ''), s]]).filter(([k]) => k));
  let grupos = defs.map((s) => {
    const real = pesosPob.get(normalizarClave(s.id || '')) || pesosPob.get(normalizarClave(s.nombre || ''));
    return { id: s.id || normalizarClave(s.nombre), nombre: s.nombre || s.id, peso: Math.max(0, num(real?.peso, num(s.peso, 1))), fuente: real?.fuente || null };
  });
  const rs = lista(respuestas).filter((r) => r && PESO_COMPRA[r.decision] != null);
  if (rs.length < 10) throw new ErrorValidador('Hacen falta al menos 10 respuestas de clientes simulados para simular el mercado.');
  if (!grupos.length) {
    const nombres = [...new Set(rs.map((r) => r.segmento))];
    grupos = nombres.map((n) => ({ id: normalizarClave(n), nombre: n, peso: 1, fuente: null }));
    avisos.push('No hay grupos definidos: todos pesan lo mismo.');
  }
  const totalPeso = grupos.reduce((t, g) => t + g.peso, 0) || 1;
  for (const g of grupos) g.peso = g.peso / totalPeso;
  const indice = new Map(grupos.flatMap((g, i) => [[normalizarClave(g.nombre), i], [normalizarClave(g.id), i]]));

  // Precio al que se vende (el del producto principal) y la moneda.
  const pp = precioPrincipal(precio) || (num(cfg?.precio_referencia, null) != null ? { nombre: cfg.producto || 'Producto', precio: num(cfg.precio_referencia) } : null);
  if (!pp?.precio) avisos.push('No hay precio: no se descarta a quien lo vería caro.');
  const moneda = precio?.moneda || cfg?.moneda || 'EUR';

  // Personas entrevistadas: cada persona simulada copia a una de su grupo.
  const n = rs.length;
  const w = new Float64Array(n);
  const lam = new Float64Array(n);
  const una = new Uint8Array(n);
  const acc = new Float64Array(n);
  const grupo = new Int32Array(n);
  const porGrupo = grupos.map(() => []);
  const sumaAcc = grupos.map(() => [0, 0]);
  const sinPrecio = [];
  rs.forEach((r, j) => {
    w[j] = PESO_COMPRA[r.decision];
    const f = r.frecuencia;
    una[j] = f === 'una_vez' || f === 'nunca' || !COMPRAS_MES[f] ? 1 : 0;
    lam[j] = COMPRAS_MES[f] || 0;
    const g = indice.get(normalizarClave(r.segmento)) ?? -1;
    grupo[j] = g;
    if (g >= 0) porGrupo[g].push(j);
    if (pp?.precio && coherente(r.vw)) {
      acc[j] = aceptacion(pp.precio, r.vw);
      if (g >= 0) {
        sumaAcc[g][0] += acc[j];
        sumaAcc[g][1]++;
      }
    } else sinPrecio.push(j);
  });
  // Sin precios coherentes: la aceptación media de su grupo (o de todos).
  const mediaTodos = (() => {
    const v = rs.map((_, j) => j).filter((j) => !sinPrecio.includes(j));
    return v.length ? v.reduce((t, j) => t + acc[j], 0) / v.length : 1;
  })();
  for (const j of sinPrecio) {
    const g = grupo[j];
    acc[j] = !pp?.precio ? 1 : g >= 0 && sumaAcc[g][1] ? sumaAcc[g][0] / sumaAcc[g][1] : mediaTodos;
  }
  const vacios = grupos.filter((_, i) => !porGrupo[i].length).map((g) => g.nombre);
  if (vacios.length) avisos.push(`Sin entrevistas de ${vacios.join(', ')}: esas personas copian a cualquier entrevistado.`);
  const sinGrupo = rs.filter((_, j) => grupo[j] < 0).length;
  if (sinGrupo) avisos.push(`${sinGrupo} respuestas no encajan en ningún grupo: solo sirven de reserva.`);

  // Alcance: cuántas personas del mercado te conocen cada mes, del plan de marketing.
  const alc = mkt?.alcance || null;
  let nuevas = alc?.nuevas_personas_mes;
  nuevas = Array.isArray(nuevas) ? nuevas.map((x) => Math.max(0, num(x, 0))) : num(nuevas, null) != null ? [Math.max(0, num(nuevas))] : null;
  let alcanceDefecto = false;
  if (!nuevas?.length || nuevas.every((x) => x === 0)) {
    nuevas = [Math.round(total * 0.03)];
    alcanceDefecto = true;
    avisos.push('Marketing no dice cuántas personas te conocerían al mes: se supone un 3 % del mercado cada mes [SUPUESTO].');
  }
  const maximo = Math.min(0.95, Math.max(0.01, tasa(alc?.maximo, 0.5)));
  let rAlc = Array.isArray(alc?.rango) && alc.rango.length === 2 ? alc.rango.map((x) => num(x, null)) : [0.6, 1.4];
  if (rAlc.some((x) => x == null || x <= 0) || rAlc[0] > 1 || rAlc[1] < 1) rAlc = [0.6, 1.4];
  const oAlc = alcanceDefecto ? { tipo: 'supuesto', texto: 'valor por defecto de la calculadora' } : origenDe(lista(alc?.fuentes).join(' ') || alc?.fuente || '', { comprobadas });

  // Tipo de negocio, abandono y horizonte.
  const mSup = sup?.mercado || {};
  const tipo = (mSup.tipo || sup?.demanda?.tipo) === 'suscripcion' ? 'suscripcion' : 'unidades';
  const abBruto = tipo === 'suscripcion' ? mSup.churn_mensual ?? sup?.demanda?.churn_mensual ?? mSup.abandono_mensual : mSup.abandono_mensual;
  const abValor = tasa(typeof abBruto === 'object' && abBruto ? abBruto.valor : abBruto, null);
  const abandono = {
    valor: abValor != null && abValor > 0 && abValor < 1 ? abValor : ABANDONO_POR_DEFECTO[tipo],
    defecto: !(abValor != null && abValor > 0 && abValor < 1),
    fuente: typeof abBruto === 'object' && abBruto ? abBruto.fuente || null : mSup.abandono_fuente || mSup.churn_fuente || null,
  };
  if (abandono.defecto) avisos.push(`Sin dato de ${tipo === 'suscripcion' ? 'bajas al mes' : 'cuántos clientes dejan de comprar'}: se usa un ${porcentaje(abandono.valor)} al mes [SUPUESTO].`);
  const T = Math.min(60, Math.max(6, entero(sup?.meses, 24)));
  const N = Math.min(MAX_PERSONAS, Math.max(MIN_PERSONAS, entero(opciones.personas ?? mSup.personas_simuladas, PERSONAS_SIMULADAS[modo] || PERSONAS_SIMULADAS.completo)));
  const M = Math.min(100, Math.max(10, entero(opciones.iteraciones ?? mSup.iteraciones, ITERACIONES[modo] || ITERACIONES.completo)));
  const semilla = opciones.semilla != null ? entero(opciones.semilla, 1) : hashTexto(`${slug}:mercado`);

  return {
    slug,
    tipo,
    unidad: tipo === 'suscripcion' ? 'suscriptores' : 'compras',
    T,
    N,
    M,
    semilla,
    moneda,
    poblacion: { total, rango, descripcion: String(pob.descripcion || pob.zona || '').trim(), zona: String(pob.zona || '').trim(), fuente: pob.fuente || null, origen: oPob, fecha: pob.fecha_dato || pob.fecha || null },
    grupos,
    plantillas: { n, w, lam, una, acc, grupo, porGrupo },
    nEntrevistas: n,
    precio: pp,
    alcance: { nuevas, maximo, rango: rAlc, defecto: alcanceDefecto, explicacion: String(alc?.explicacion || '').trim(), origen: oAlc },
    abandono: { ...abandono, origen: abandono.defecto ? { tipo: 'supuesto', texto: 'valor por defecto de la calculadora' } : origenDe(abandono.fuente, { comprobadas }) },
    avisos,
  };
}

// Parte del mercado que te conoce al final de cada mes (con saturación: cuantos más te conocen,
// más cuesta llegar a gente nueva).
function curvaAlcance(e, P, multiplicador) {
  const A = new Float64Array(e.T + 1);
  const max = e.alcance.maximo;
  for (let t = 1; t <= e.T; t++) {
    const nuevas = valorMes(e.alcance.nuevas, t) * multiplicador;
    const resto = Math.max(0, max - A[t - 1]);
    A[t] = Math.min(max, A[t - 1] + (nuevas / P) * (resto / max));
  }
  return A;
}

// ---------- Simulación ----------

// Una vuelta de la simulación por cada paso (para ir enseñando el avance en el panel).
export function* pasosMercado(e) {
  const rng = generador(e.semilla);
  const { T, N, M } = e;
  const G = e.grupos.length;
  const acum = new Float64Array(G);
  e.grupos.reduce((t, g, i) => (acum[i] = t + g.peso), 0);
  acum[G - 1] = 1;
  const { n, w, lam, una, acc, porGrupo } = e.plantillas;
  const todos = Int32Array.from({ length: n }, (_, j) => j);
  const sus = e.tipo === 'suscripcion';
  const vueltas = [];
  for (let it = 0; it < M; it++) {
    const k = triangular(rng, ...FACTOR_RANGO);
    const mA = triangular(rng, e.alcance.rango[0], 1, e.alcance.rango[1]);
    const P = e.poblacion.rango ? triangular(rng, e.poblacion.rango[0], e.poblacion.total, e.poblacion.rango[1]) : e.poblacion.total;
    const ab = Math.min(0.9, Math.max(0.005, triangular(rng, e.abandono.valor * 0.7, e.abandono.valor, e.abandono.valor * 1.3)));
    const A = curvaAlcance(e, P, mA);
    const AT = A[T];
    // Las entrevistas se remuestrean en cada vuelta (con 30 o 100 entrevistas, el porcentaje baila).
    const pools = porGrupo.map((l) => {
      const base = l.length ? l : todos;
      const r = new Int32Array(base.length);
      for (let i = 0; i < base.length; i++) r[i] = base[(rng() * base.length) | 0];
      return r;
    });
    const pi = new Float64Array(n);
    for (let j = 0; j < n; j++) pi[j] = w[j] * k * acc[j];
    const ventas = new Float64Array(T);
    const altas = new Float64Array(T);
    const activos = new Float64Array(T);
    const conocenMes = new Float64Array(T);
    const repitenMes = new Float64Array(T);
    const compranGrupo = new Float64Array(G);
    const compranGrupo12 = new Float64Array(G);
    const m12 = Math.min(12, T);
    for (let i = 0; i < N; i++) {
      const ug = rng();
      let g = 0;
      while (g < G - 1 && ug > acum[g]) g++;
      const ua = rng();
      if (ua >= AT) continue;
      let lo = 1;
      let hi = T;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (A[mid] > ua) hi = mid;
        else lo = mid + 1;
      }
      conocenMes[lo - 1]++;
      const pool = pools[g];
      const j = pool[(rng() * pool.length) | 0];
      if (rng() >= pi[j]) continue;
      let t0 = lo;
      while (t0 <= T && rng() >= COMPRA_MISMO_MES) t0++;
      if (t0 > T) continue;
      altas[t0 - 1]++;
      compranGrupo[g]++;
      if (t0 <= m12) compranGrupo12[g]++;
      if (sus) {
        for (let m = t0; m <= T; m++) {
          ventas[m - 1]++;
          activos[m - 1]++;
          if (rng() < ab) break;
        }
        continue;
      }
      if (una[j]) {
        ventas[t0 - 1]++;
        continue;
      }
      let total = 0;
      let repetido = false;
      for (let m = t0; m <= T; m++) {
        let c = poisson(rng, lam[j]);
        if (m === t0 && c < 1) c = 1;
        ventas[m - 1] += c;
        activos[m - 1]++;
        total += c;
        if (!repetido && total >= 2) {
          repetido = true;
          repitenMes[m - 1]++;
        }
        if (rng() < ab) break;
      }
    }
    // Cada persona simulada vale P/N personas reales.
    const f = P / N;
    const escalar = (a) => Array.from(a, (x) => x * f);
    const acumular = (a) => {
      let s = 0;
      return Array.from(a, (x) => (s += x * f));
    };
    vueltas.push({
      factor: k,
      alcance: mA,
      poblacion: P,
      abandono: ab,
      ventas: escalar(ventas),
      altas: escalar(altas),
      activos: escalar(activos),
      conocen: acumular(conocenMes),
      compran: acumular(altas),
      repiten: acumular(repitenMes),
      compranGrupo: escalar(compranGrupo),
      compranGrupo12: escalar(compranGrupo12),
    });
    yield { vuelta: it + 1, de: M };
  }
  return vueltas;
}

function resumir(e, vueltas) {
  const { T } = e;
  const porMes = (campo) => {
    const p10 = [];
    const p50 = [];
    const p90 = [];
    for (let t = 0; t < T; t++) {
      const [a, b, c] = tres(vueltas.map((v) => v[campo][t]));
      p10.push(a);
      p50.push(b);
      p90.push(c);
    }
    return { p10, p50, p90 };
  };
  const series = { ventas: porMes('ventas'), altas: porMes('altas'), activos: porMes('activos'), conocen: porMes('conocen'), compran: porMes('compran'), repiten: porMes('repiten') };
  const enMes = (m) => {
    const i = Math.min(m, T) - 1;
    const x = (campo) => tres(vueltas.map((v) => v[campo][i]));
    return { mes: Math.min(m, T), conocen: x('conocen'), compran: x('compran'), repiten: x('repiten'), activos: x('activos'), ventas: x('ventas') };
  };
  const porGrupo = e.grupos.map((g, i) => ({ nombre: g.nombre, peso: g.peso, compran12: tres(vueltas.map((v) => v.compranGrupo12[i])), compran: tres(vueltas.map((v) => v.compranGrupo[i])) }));
  return { series, embudo12: enMes(12), embudoFinal: enMes(T), porGrupo };
}

// Toda la simulación de una vez (terminal y pruebas).
export function simularMercado(e) {
  const pasos = pasosMercado(e);
  let r = pasos.next();
  while (!r.done) r = pasos.next();
  return { e, vueltas: r.value, ...resumir(e, r.value) };
}

// Igual, dejando respirar al navegador entre vuelta y vuelta. alAvanzar({vuelta, de}).
export async function simularMercadoPoco(e, alAvanzar = () => {}, signal = null) {
  const pasos = pasosMercado(e);
  let r = pasos.next();
  while (!r.done) {
    if (signal?.aborted) throw { code: 'cancelled' };
    alAvanzar(r.value);
    await new Promise((res) => setTimeout(res, 0));
    r = pasos.next();
  }
  return { e, vueltas: r.value, ...resumir(e, r.value) };
}

// ---------- Informe ----------

export function informeMercado(r, { origen = 'con `node herramientas/mercado.mjs`' } = {}) {
  const { e } = r;
  const n0 = (x) => numero(x, 0);
  const rangoTxt = ([a, b, c]) => `${n0(b)} (${n0(a)}–${n0(c)})`;
  const pctMercado = (x) => porcentaje(x / e.poblacion.total, x / e.poblacion.total < 0.1 ? 1 : 0);
  const L = [];
  const u = e.unidad;
  const em = r.embudo12;
  const ef = r.embudoFinal;
  L.push(`# Mercado simulado [SIMULADO]\n`);
  L.push(`Calculado el ${hoy()} ${origen}. **${n0(e.N)} personas simuladas**, ${e.M} veces con supuestos distintos, sobre un mercado real de **${n0(e.poblacion.total)} personas**${e.poblacion.descripcion ? ` (${recortar(e.poblacion.descripcion, 160)})` : ''}. Cada persona simulada copia a una de las ${e.nEntrevistas} entrevistadas de su grupo: si compraría, cada cuánto y qué precio le parece caro. Las cifras son de personas reales (cada simulada cuenta como ${numero(e.poblacion.total / e.N, e.poblacion.total / e.N < 1 ? 2 : 1)}). Entre paréntesis, del escenario pesimista al optimista (percentiles 10 y 90).\n`);
  L.push(`## Lo que pasa en ${em.mes} meses\n`);
  const filas = [
    ['En el mercado', n0(e.poblacion.total), '100 %'],
    ['Te conocen', rangoTxt(em.conocen), pctMercado(em.conocen[1])],
    [e.tipo === 'suscripcion' ? 'Se suscriben alguna vez' : 'Te compran alguna vez', rangoTxt(em.compran), pctMercado(em.compran[1])],
  ];
  if (e.tipo !== 'suscripcion') filas.push(['Repiten (2 compras o más)', rangoTxt(em.repiten), pctMercado(em.repiten[1])]);
  filas.push([e.tipo === 'suscripcion' ? `Suscriptores activos el mes ${em.mes}` : `Clientes activos el mes ${em.mes}`, rangoTxt(em.activos), pctMercado(em.activos[1])]);
  filas.push([e.tipo === 'suscripcion' ? `Pagos el mes ${em.mes}` : `Compras el mes ${em.mes}`, rangoTxt(em.ventas), '']);
  L.push(tablaMd(['', 'Personas', '% del mercado'], filas));
  if (ef.mes !== em.mes) L.push(`\nAl final (mes ${ef.mes}): te conocen ${rangoTxt(ef.conocen)}; ${e.tipo === 'suscripcion' ? 'suscriptores activos' : 'clientes activos'} ${rangoTxt(ef.activos)}; ${e.tipo === 'suscripcion' ? 'pagos' : 'compras'} ese mes ${rangoTxt(ef.ventas)}.`);
  L.push('\n## Mes a mes\n');
  const s = r.series;
  L.push(
    tablaMd(
      ['Mes', 'Te conocen', e.tipo === 'suscripcion' ? 'Altas nuevas' : 'Clientes nuevos', e.tipo === 'suscripcion' ? 'Suscriptores (pesimista · base · optimista)' : 'Compras (pesimista · base · optimista)'],
      s.ventas.p50.map((_, t) => [String(t + 1), n0(s.conocen.p50[t]), n0(s.altas.p50[t]), `${n0(s.ventas.p10[t])} · **${n0(s.ventas.p50[t])}** · ${n0(s.ventas.p90[t])}`]),
    ),
  );
  L.push('\n## Por grupo\n');
  L.push(
    tablaMd(
      ['Grupo', 'Peso en el mercado', `${e.tipo === 'suscripcion' ? 'Se suscriben' : 'Compran'} en ${em.mes} meses`, '% del grupo'],
      r.porGrupo.map((g) => [g.nombre, porcentaje(g.peso), rangoTxt(g.compran12), porcentaje(g.compran12[1] / Math.max(1, e.poblacion.total * g.peso), 1)]),
    ),
  );
  L.push('\n## De dónde sale cada supuesto\n');
  const alcTxt = e.alcance.nuevas.slice(0, 6).map(n0).join(' → ') + (e.alcance.nuevas.length > 6 ? ' …' : '');
  L.push(
    tablaMd(
      ['Supuesto', 'Valor', 'De dónde sale'],
      [
        ['Personas en el mercado', n0(e.poblacion.total) + (e.poblacion.rango ? ` (${n0(e.poblacion.rango[0])}–${n0(e.poblacion.rango[1])})` : ''), etiquetaOrigen(e.poblacion.origen)],
        ['Peso de cada grupo', e.grupos.map((g) => `${recortar(g.nombre, 28)} ${porcentaje(g.peso)}`).join(' · '), e.grupos.every((g) => g.fuente) ? 'Fuentes de la sala de clientes' : '[SUPUESTO] en parte'],
        ['Personas nuevas que te conocen al mes', `${alcTxt} (techo: ${porcentaje(e.alcance.maximo)} del mercado; de ×${numero(e.alcance.rango[0], 1)} a ×${numero(e.alcance.rango[1], 1)})`, etiquetaOrigen(e.alcance.origen)],
        ['Qué hace cada persona', `${e.nEntrevistas} entrevistas`, '[SIMULADO] Sala de clientes'],
        ['Corrección del optimismo', `de ×${numero(FACTOR_RANGO[0], 2)} a ×${numero(FACTOR_RANGO[2], 2)} (central ×${numero(FACTOR_RANGO[1], 1)}), sobre el 75 % de los "seguro que sí", el 25 % de los "probablemente"...`, '[SUPUESTO] Las personas simuladas exageran'],
        ['Compras al mes de quien repite', 'de vez en cuando 1/3 · cada mes 1 · cada semana 4', 'Lo que dijo cada persona entrevistada'],
        [e.tipo === 'suscripcion' ? 'Bajas al mes' : 'Clientes habituales que lo dejan al mes', `${porcentaje(e.abandono.valor, 1)} (±30 %)`, etiquetaOrigen(e.abandono.origen)],
        ['Precio', e.precio?.precio ? `${dinero(e.precio.precio, e.moneda, 2)} (${recortar(e.precio.nombre, 40)})` : 'sin precio', 'Precios (quien lo ve demasiado caro no compra)'],
      ],
    ),
  );
  if (e.alcance.explicacion) L.push(`\nAlcance: ${recortar(e.alcance.explicacion, 600)}`);
  L.push(`\n## Cómo leerlo\n`);
  L.push(`- Cuánta gente hay sale de fuentes reales; lo que hace cada persona sale de las entrevistas simuladas, corregido porque las personas simuladas dicen que sí más que las reales. Simular más personas no lo hace más real: solo hace la cuenta más fina.`);
  L.push(`- La horquilla sale de repetir la simulación ${e.M} veces moviendo la corrección del optimismo, el alcance${e.poblacion.rango ? ', la población' : ''} y el abandono dentro de su rango, y remuestreando las entrevistas.`);
  L.push(`- Lo que más mueve el resultado es cuánta gente te conoce (marketing) y cuántos compran de verdad: compruébalo con la prueba de Lanzamiento antes de gastar el dinero grande.`);
  if (e.avisos.length) {
    L.push('\n## Avisos\n');
    for (const a of e.avisos) L.push(`- ${a}`);
  }
  const texto = L.join('\n') + '\n';
  const red = (a) => a.map((x) => redondear(x, 0));
  const tresRed = (x) => x.map((y) => redondear(y, 0));
  const json = {
    generado: hoy(),
    simulado: true,
    tipo: e.tipo,
    unidad: u,
    moneda: e.moneda,
    personas_simuladas: e.N,
    iteraciones: e.M,
    semilla: e.semilla,
    meses: e.T,
    entrevistas: e.nEntrevistas,
    poblacion: { total: e.poblacion.total, rango: e.poblacion.rango, descripcion: e.poblacion.descripcion, fuente: e.poblacion.fuente, con_fuente: esFundado(e.poblacion.origen) },
    grupos: e.grupos.map((g) => ({ nombre: g.nombre, peso: redondear(g.peso, 3), fuente: g.fuente })),
    precio: e.precio?.precio ?? null,
    alcance: { nuevas_personas_mes: e.alcance.nuevas, maximo: e.alcance.maximo, rango: e.alcance.rango, por_defecto: e.alcance.defecto, con_fuente: esFundado(e.alcance.origen) },
    abandono: { valor: e.abandono.valor, por_defecto: e.abandono.defecto, con_fuente: esFundado(e.abandono.origen) },
    factor_optimismo: FACTOR_RANGO,
    series: Object.fromEntries(Object.entries(r.series).map(([k, v]) => [k, { p10: red(v.p10), p50: red(v.p50), p90: red(v.p90) }])),
    embudo_12: { mes: em.mes, conocen: tresRed(em.conocen), compran: tresRed(em.compran), repiten: tresRed(em.repiten), activos: tresRed(em.activos), ventas: tresRed(em.ventas) },
    embudo_final: { mes: ef.mes, conocen: tresRed(ef.conocen), compran: tresRed(ef.compran), repiten: tresRed(ef.repiten), activos: tresRed(ef.activos), ventas: tresRed(ef.ventas) },
    por_grupo: r.porGrupo.map((g) => ({ nombre: g.nombre, peso: redondear(g.peso, 3), compran_12: tresRed(g.compran12), compran: tresRed(g.compran) })),
    vueltas: { ventas: r.vueltas.map((v) => red(v.ventas)), altas: r.vueltas.map((v) => red(v.altas)) },
    avisos: e.avisos,
  };
  return { texto, json };
}

// Frase corta para el tablón de la oficina y los resúmenes.
export function fraseMercado(json) {
  const em = json.embudo_12;
  const n0 = (x) => numero(x, 0);
  return `${n0(json.personas_simuladas)} personas simuladas ${json.iteraciones} veces sobre un mercado de ${n0(json.poblacion.total)}: en ${em.mes} meses te conocen ${n0(em.conocen[1])}, ${json.tipo === 'suscripcion' ? 'se suscriben' : 'compran'} ${n0(em.compran[1])} (${n0(em.compran[0])}–${n0(em.compran[2])})${json.tipo === 'suscripcion' ? '' : ` y repiten ${n0(em.repiten[1])}`}.`;
}
