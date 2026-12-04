// De dónde sale cada número de las cuentas. Cada supuesto lleva su "fuente": un enlace (que la
// oficina comprueba que haya visto en la web), "usuario: ..." (un dato tuyo), "cálculo: ..." (una
// fórmula con datos que tienen fuente), "decisión: ..." (algo que eliges tú, como tu sueldo) o
// "[SUPUESTO] ..." (una estimación sin base). Sin Node: lo usan la terminal y el panel publicado.
import { hoy, num, tasa, redondear, dinero, numero, porcentaje, tablaMd, normalizarClave, recortar } from './util.mjs';

// ---------- Enlaces ----------

// La misma página con http o https, con o sin "www." y con o sin barra final cuenta como una.
export function normalizarUrl(url) {
  try {
    const u = new URL(String(url).trim());
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    return `${u.host.toLowerCase().replace(/^www\./, '')}${u.pathname.replace(/\/+$/, '')}${u.search}`;
  } catch {
    return null;
  }
}

export function dominioDe(url) {
  try {
    return new URL(url).host.replace(/^www\./, '');
  } catch {
    return String(url || '').slice(0, 40);
  }
}

const RE_URL = /https?:\/\/[^\s<>()[\]"'«»“”*`|]+/g;
export function urlsDe(texto) {
  return [...String(texto ?? '').matchAll(RE_URL)].map((m) => m[0].replace(/[.,;:!?]+$/, ''));
}

// ---------- Fechas de las fuentes ----------

// Más de 24 meses: puede estar desactualizada (precios, negocios abiertos, alquileres...).
export const MESES_ANTIGUA = 24;

export function mesesDesde(fecha, desde = hoy()) {
  const a = String(fecha ?? '').match(/^(\d{4})(?:-(\d{1,2}))?/);
  const b = String(desde).match(/^(\d{4})-(\d{1,2})/);
  if (!a || !b) return null;
  return (Number(b[1]) - Number(a[1])) * 12 + (Number(b[2]) - Number(a[2] || 6));
}

export function esAntigua(fecha, desde = hoy()) {
  const m = mesesDesde(fecha, desde);
  return m != null && m > MESES_ANTIGUA;
}

// En la terminal no hay buscador que diga la fecha de cada página: vale la fecha del dato que se
// escriba junto al enlace ("(2026-03)", "(dato de 2025)", "(2025)") o la que lleve la dirección
// (".../2019/05/..."). Si hay varias, manda la más antigua.
export function fechaEnTexto(texto) {
  const t = String(texto ?? '');
  const fechas = [];
  for (const m of t.matchAll(/(?<!\d)((?:19|20)\d{2})[-/](0[1-9]|1[0-2])(?:[-/](0[1-9]|[12]\d|3[01]))?(?!\d)/g)) fechas.push(`${m[1]}-${m[2]}`);
  for (const m of t.matchAll(/\b(?:dato|datos|publicad[oa]|actualizad[oa]|fecha)\s*(?:de|del|en|:)?\s*((?:19|20)\d{2})(?![-/]?\d)/gi)) fechas.push(m[1]);
  for (const m of t.matchAll(/\(((?:19|20)\d{2})\)/g)) fechas.push(m[1]);
  if (!fechas.length) return null;
  return fechas.sort((a, b) => (mesesDesde(b) ?? 0) - (mesesDesde(a) ?? 0))[0];
}

export function anioDe(fecha) {
  return String(fecha ?? '').match(/^(\d{4})/)?.[1] || null;
}

// Webs oficiales (boletines, administraciones, estadística): sus leyes y datos siguen valiendo
// aunque la página sea antigua, así que no se marcan como desactualizadas.
export function esOficial(url) {
  const h = dominioDe(url).toLowerCase();
  return (
    /(^|\.)gob\.[a-z]{2,3}$/.test(h) ||
    /(^|\.)(gov|gouv|govt|gv)\.[a-z]{2}$/.test(h) ||
    /(^|\.)gov$/.test(h) ||
    /(^|\.)(boe\.es|europa\.eu|overheid\.nl|rijksoverheid\.nl|belastingdienst\.nl|kvk\.nl|cbs\.nl|ine\.es|seg-social\.es|agenciatributaria\.es|sede\.agenciatributaria\.gob\.es|madrid\.es|bcn\.cat|gencat\.cat|juntadeandalucia\.es|euipo\.europa\.eu|oepm\.es|boip\.int|ec\.europa\.eu|eur-lex\.europa\.eu|insee\.fr|destatis\.de|statbel\.fgov\.be|ons\.gov\.uk)$/.test(h)
  );
}

// ---------- Origen de un supuesto ----------

export const TIPOS_FUNDADOS = new Set(['web', 'usuario', 'calculo', 'decision']);

// "comprobadas": Map(url normalizada → { fecha }) de las páginas que la oficina ha visto en la web, o
// null en la terminal (ahí no se puede comprobar: un enlace cuenta como fuente).
export function origenDe(valor, { comprobadas = null, desde = hoy() } = {}) {
  const t = String(valor ?? '').replace(/\s+/g, ' ').trim();
  if (!t) return { tipo: 'sin_fuente', texto: '' };
  const urls = urlsDe(t);
  const k0 = normalizarClave(t);
  // Un cálculo con enlaces vale si sus datos están comprobados; sin enlaces, es una fórmula a la vista.
  const esCalculo = /^(calculo|calculado|derivado|formula)/.test(k0);
  if (urls.length) {
    if (!comprobadas) {
      const fecha = fechaEnTexto(t);
      if (fecha && esAntigua(fecha, desde) && !urls.some(esOficial)) return { tipo: 'web_antigua', url: urls[0], fecha, texto: t };
      return { tipo: esCalculo ? 'calculo' : 'web', url: urls[0], comprobada: null, fecha, texto: t };
    }
    let antigua = null;
    for (const u of urls) {
      const info = comprobadas.get(normalizarUrl(u));
      if (!info) continue;
      // Sin fecha del buscador, vale la que lleve la dirección (".../2019/05/...").
      const fecha = info.fecha || fechaEnTexto(u);
      if (fecha && esAntigua(fecha, desde) && !esOficial(u)) {
        antigua = antigua || { url: u, fecha };
        continue;
      }
      return { tipo: esCalculo ? 'calculo' : 'web', url: u, comprobada: true, fecha: fecha || null, texto: t };
    }
    if (antigua) return { tipo: 'web_antigua', url: antigua.url, fecha: antigua.fecha, texto: t };
    return { tipo: 'web_sin_comprobar', url: urls[0], texto: t };
  }
  const k = normalizarClave(t);
  if (/^(usuario|dato_tuyo|dato_del_usuario|tu_dato|notas|lo_dice_el_usuario)/.test(k)) return { tipo: 'usuario', texto: t };
  // Un cálculo sin enlaces solo vale si sale de datos del usuario: con datos sin fuente, es un supuesto.
  if (/^(calculo|calculado|derivado|formula)/.test(k)) return /usuario|dato_tuyo|tus_datos|del_usuario|ficha|notas_md|lo_dijo|lo_dice/.test(k) ? { tipo: 'calculo', texto: t } : { tipo: 'calculo_sin_datos', texto: t };
  if (/^(decision|eleccion|lo_decides)/.test(k)) return { tipo: 'decision', texto: t };
  return { tipo: 'supuesto', texto: t };
}

export const esFundado = (o) => TIPOS_FUNDADOS.has(o?.tipo);

// Texto para las tablas (Markdown).
export function etiquetaOrigen(o) {
  const quitar = (re) => recortar(String(o.texto || '').replace(re, '').replace(/^[\s:–-]+/, ''), 110);
  switch (o?.tipo) {
    case 'web':
      return `Fuente: [${dominioDe(o.url)}](${o.url})${o.fecha ? ` (${o.fecha})` : ''}`;
    case 'web_antigua':
      return `Fuente antigua (${anioDe(o.fecha) || o.fecha}): ${dominioDe(o.url)}. Puede estar desactualizada`;
    case 'web_sin_comprobar':
      return `Enlace no comprobado (${dominioDe(o.url)})`;
    case 'usuario':
      return `Dato tuyo${quitar(/^(usuario|dato tuyo|dato del usuario|tu dato|notas)/i) ? `: ${quitar(/^(usuario|dato tuyo|dato del usuario|tu dato|notas)/i)}` : ''}`;
    case 'calculo': {
      const sinUrl = recortar(String(o.texto || '').replace(RE_URL, '').replace(/\(\s*\)/g, '').replace(/^(c[aá]lculo|calculado|derivado|f[oó]rmula)[\s:–-]*/i, ''), 100);
      return `Cálculo: ${sinUrl || 'sin detallar'}${o.url ? ` · [${dominioDe(o.url)}](${o.url})` : ''}`;
    }
    case 'calculo_sin_datos': {
      const sinUrl = recortar(String(o.texto || '').replace(/^(c[aá]lculo|calculado|derivado|f[oó]rmula)[\s:–-]*/i, ''), 100);
      return `Cálculo sin datos con fuente: ${sinUrl || 'sin detallar'}`;
    }
    case 'decision':
      return `Decisión tuya${quitar(/^(decisi[oó]n|elecci[oó]n)/i) ? `: ${quitar(/^(decisi[oó]n|elecci[oó]n)/i)}` : ''}`;
    case 'supuesto':
      return `[SUPUESTO] ${quitar(/^\[?supuesto\]?/i) || 'sin base'}`;
    default:
      return '**Sin fuente**';
  }
}

// ---------- Fundamento de todas las cuentas ----------

// Parte del importe que tiene fundamento (1 si no hay nada que fundamentar).
function parteFundada(items, peso) {
  const total = items.reduce((t, x) => t + Math.max(0, peso(x)), 0);
  if (total <= 0) return 1;
  return items.filter((x) => esFundado(x.origen)).reduce((t, x) => t + Math.max(0, peso(x)), 0) / total;
}

// Lo mínimo para dar las cuentas por fundamentadas (parte del importe con fuente).
export const MINIMO_FUNDADO = 0.8;

// Recorre todos los supuestos que usan las cuentas y dice de dónde sale cada uno.
// mercado: el resultado de prepararMercado (o null si la demanda la puso alguien a mano).
export function evaluarFundamentos({ precio = null, ops = null, mkt = null, sup = null, poblacion = null, mercado = null, demandaDeMercado = false, moneda = 'EUR' } = {}, opciones = {}) {
  const o = (v) => origenDe(v, opciones);
  const filas = [];
  const d = (x, dec = 0) => dinero(x, moneda, dec);
  const lista = (x) => (Array.isArray(x) ? x : []);

  // Mercado
  const pob = poblacion || {};
  const oPob = o(pob.fuente);
  if (pob.total != null) filas.push({ bloque: 'Mercado', concepto: 'Personas en el mercado', valor: numero(num(pob.total, 0)), origen: oPob, clave: true });
  const grupos = lista(pob.segmentos);
  const oGrupos = grupos.length ? grupos.map((g) => o(g.fuente)) : [];
  const gruposFundados = oGrupos.length ? oGrupos.filter(esFundado).length / oGrupos.length : 0;
  if (grupos.length) filas.push({ bloque: 'Mercado', concepto: 'Peso de cada grupo de personas', valor: `${grupos.length} grupos`, origen: oGrupos.find((x) => !esFundado(x)) || oGrupos[0], clave: false, nota: `${numero(gruposFundados * 100)} % con fuente` });
  const alc = mkt?.alcance || null;
  const oAlc = o(lista(alc?.fuentes).join(' ') || alc?.fuente || '');
  if (alc) filas.push({ bloque: 'Mercado', concepto: 'Personas nuevas que te conocen al mes', valor: Array.isArray(alc.nuevas_personas_mes) ? alc.nuevas_personas_mes.slice(0, 4).map((x) => numero(num(x, 0))).join(' → ') : numero(num(alc.nuevas_personas_mes, 0)), origen: oAlc, clave: true });
  const mSup = sup?.mercado || {};
  const ab = mSup.churn_mensual ?? mSup.abandono_mensual ?? null;
  const oAb = o(typeof ab === 'object' && ab ? ab.fuente : mSup.abandono_fuente || mSup.churn_fuente || '');
  if (mercado) filas.push({ bloque: 'Mercado', concepto: mercado.tipo === 'suscripcion' ? 'Bajas de suscriptores al mes' : 'Clientes habituales que dejan de comprar al mes', valor: porcentaje(mercado.abandono.valor, 1), origen: mercado.abandono.defecto ? { tipo: 'supuesto', texto: 'valor por defecto de la calculadora' } : oAb, clave: false });

  // Precio y costes por venta
  const productos = lista(precio?.productos).filter((x) => num(x.precio, 0) > 0);
  const oProd = productos.map((x) => ({ ...x, origen: o(x.fuente_coste || x.fuente) }));
  for (const x of oProd) filas.push({ bloque: 'Coste por venta', concepto: `Coste de "${recortar(x.nombre, 40)}"`, valor: d(num(x.coste_unitario, 0), 2), origen: x.origen, clave: (num(x.mezcla, 0) || 0) >= 0.3 });
  if (precio) filas.push({ bloque: 'Coste por venta', concepto: 'Impuesto de venta (IVA)', valor: porcentaje(tasa(precio.iva, 0)), origen: o(precio.iva_fuente || precio.fuente_iva), clave: false });
  const canales = lista(mkt?.canales_venta).filter((c) => tasa(c.comision, 0) > 0);
  const oCan = canales.map((c) => ({ ...c, origen: o(c.fuente) }));
  for (const c of oCan) filas.push({ bloque: 'Coste por venta', concepto: `Comisión de "${recortar(c.nombre, 40)}"`, valor: porcentaje(tasa(c.comision, 0), 1), origen: c.origen, clave: num(c.peso, 0) >= 0.3 });

  // Inversión y costes fijos
  const inversion = [...lista(ops?.inversion_inicial), ...lista(sup?.otra_inversion)].map((x) => ({ ...x, origen: o(x.fuente) }));
  for (const x of inversion) filas.push({ bloque: 'Inversión', concepto: recortar(x.concepto, 60), valor: d(num(x.importe, 0)), origen: x.origen, clave: false });
  const fijos = [...lista(ops?.costes_fijos_mensuales), ...lista(sup?.otros_costes_fijos)].map((x) => ({ ...x, origen: x.fundador ? { tipo: 'decision', texto: x.fuente || 'lo que necesitas ganar' } : o(x.fuente) }));
  for (const x of fijos) filas.push({ bloque: 'Costes fijos al mes', concepto: recortar(x.concepto, 60), valor: d(num(x.importe, 0)), origen: x.origen, clave: false });
  const prestamos = lista(sup?.financiacion).filter((f) => num(f.importe, 0) > 0).map((f) => ({ ...f, origen: o(f.fuente) }));
  for (const f of prestamos) filas.push({ bloque: 'Financiación', concepto: `Interés de "${recortar(f.nombre || 'préstamo', 40)}"`, valor: porcentaje(tasa(f.interes_anual, 0), 1), origen: f.origen, clave: false });
  if (!demandaDeMercado && sup?.demanda) filas.push({ bloque: 'Mercado', concepto: 'Ventas al mes', valor: 'estimadas a mano', origen: { tipo: 'supuesto', texto: recortar(sup.demanda.explicacion || 'sin explicación', 100) }, clave: true });

  const resumen = {
    poblacion: pob.total != null && esFundado(oPob),
    grupos: redondear(gruposFundados, 2),
    alcance: Boolean(alc) && esFundado(oAlc),
    abandono: Boolean(mercado) && !mercado.abandono.defecto && esFundado(oAb),
    coste: redondear(parteFundada(oProd, (x) => num(x.mezcla, 1 / Math.max(1, oProd.length)) * num(x.coste_unitario, 0)), 2),
    comisiones: redondear(parteFundada(oCan, (c) => Math.max(0.01, num(c.peso, 0)) * tasa(c.comision, 0)), 2),
    inversion: redondear(parteFundada(inversion, (x) => num(x.importe, 0)), 2),
    fijos: redondear(parteFundada(fijos.filter((x) => !x.fundador), (x) => num(x.importe, 0)), 2),
    demanda: demandaDeMercado ? 'mercado' : 'manual',
  };
  const faltan = [];
  if (!resumen.poblacion) faltan.push('cuánta gente hay en el mercado no tiene fuente');
  if (!resumen.alcance) faltan.push('cuántas personas te conocerían al mes no tiene fuente ni cálculo');
  if (resumen.demanda !== 'mercado') faltan.push('las ventas están estimadas a mano, no salen del mercado simulado');
  const sinFuente = (items, nombre, valor) => {
    const malos = items.filter((x) => !esFundado(x.origen)).sort((a, b) => valor(b) - valor(a)).slice(0, 3);
    return malos.length ? `${nombre}: ${malos.map((x) => `${recortar(x.concepto || x.nombre, 40)} (${d(valor(x))})`).join(', ')}` : nombre;
  };
  if (resumen.coste < MINIMO_FUNDADO) faltan.push(`el coste por venta sin fuente (${numero((1 - resumen.coste) * 100)} %)`);
  if (resumen.comisiones < MINIMO_FUNDADO) faltan.push('las comisiones de venta sin fuente');
  if (resumen.inversion < MINIMO_FUNDADO) faltan.push(`la inversión sin fuente (${numero((1 - resumen.inversion) * 100)} % del importe; ${sinFuente(inversion, 'sobre todo', (x) => num(x.importe, 0))})`);
  if (resumen.fijos < MINIMO_FUNDADO) faltan.push(`los costes fijos sin fuente (${numero((1 - resumen.fijos) * 100)} % del importe; ${sinFuente(fijos.filter((x) => !x.fundador), 'sobre todo', (x) => num(x.importe, 0))})`);
  const fundado = faltan.length === 0;
  const conFuente = filas.filter((f) => esFundado(f.origen)).length;
  return { filas, resumen, fundado, faltan, conFuente, total: filas.length };
}

// Tabla de fundamentos para los informes.
export function tablaFundamentos(fu) {
  if (!fu?.filas?.length) return 'No hay supuestos que revisar.';
  return tablaMd(
    ['Bloque', 'Supuesto', 'Valor', 'De dónde sale'],
    fu.filas.map((f) => [f.bloque, f.concepto, f.valor, `${esFundado(f.origen) ? '' : '⚠ '}${etiquetaOrigen(f.origen)}${f.nota ? ` · ${f.nota}` : ''}`]),
  );
}

export function textoFundamentos(fu) {
  if (!fu) return '';
  const r = fu.resumen;
  const partes = [
    `${fu.conFuente} de ${fu.total} supuestos con fuente, dato tuyo, cálculo o decisión tuya.`,
    `Con fundamento: coste por venta ${porcentaje(r.coste)}, inversión ${porcentaje(r.inversion)}, costes fijos ${porcentaje(r.fijos)} (del importe); población del mercado ${r.poblacion ? 'sí' : 'no'}; alcance del marketing ${r.alcance ? 'sí' : 'no'}; ventas ${r.demanda === 'mercado' ? 'del mercado simulado' : 'estimadas a mano'}.`,
  ];
  partes.push(fu.fundado ? 'Las cuentas tienen fundamento.' : `**Falta fundamento**: ${fu.faltan.join('; ')}. Mientras falte, el veredicto no puede pasar de VALIDAR PRIMERO.`);
  return partes.join(' ');
}
