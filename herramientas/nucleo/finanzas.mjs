// Modelo financiero: ingresos, costes, resultado y caja mes a mes en varios escenarios.
// Sin Node: lo usan la terminal (finanzas.mjs) y el panel publicado.
import { ErrorValidador, hoy, num, tasa, entero, redondear, dinero, numero, porcentaje, tablaMd } from './util.mjs';
import { evaluarFundamentos, tablaFundamentos, textoFundamentos } from './fundamentos.mjs';

export const PLANTILLA = {
  moneda: 'EUR',
  meses: 24,
  unidad: 'cajas',
  capital_disponible: 15000,
  colchon_meses_fijos: 3,
  meses_preparacion: 2,
  dias_apertura_mes: 26,
  demanda: {
    origen: 'mercado',
    estacionalidad: [1, 1, 1, 1, 0.9, 0.8, 0.6, 0.6, 1, 1.1, 1.2, 1.4],
    mes_inicio_calendario: 3,
  },
  mercado: { tipo: 'unidades', abandono_mensual: { valor: 0.1, fuente: '[SUPUESTO] sin datos del sector' } },
  otros_costes_fijos: [{ concepto: 'Tu sueldo (lo mínimo que necesitas)', importe: 1400, desde: 'apertura', fundador: true, fuente: 'decisión: lo que necesitas ganar' }],
  otra_inversion: [],
  financiacion: [{ nombre: 'Préstamo', importe: 0, interes_anual: 0.07, meses: 48, carencia_meses: 0, mes: 0, fuente: 'https://... (oferta del banco)' }],
  sustituir: {},
};

export const EXPLICACION_PLANTILLA = `Campos de finanzas-supuestos.json:
  moneda, meses (6-60), unidad (palabra para las ventas: "cajas", "clientes", "pedidos"...)
  capital_disponible: dinero propio que pones al principio
  colchon_meses_fijos: meses de costes fijos que quieres tener de reserva (por defecto 3)
  meses_preparacion: meses desde que empiezas a pagar (alquiler, obra...) hasta que vendes
  dias_apertura_mes: días que abres al mes (para traducir ventas a "al día")
  demanda.origen: "mercado" para usar las ventas del mercado simulado (mercado.json, de node herramientas/mercado.mjs):
     los escenarios pesimista, base y optimista son sus percentiles 10, 50 y 90. Es lo recomendado.
  demanda.tipo: "unidades" (ventas al mes) o "suscripcion" (altas nuevas al mes + churn_mensual)
  demanda.base: { inicio, objetivo, meses_rampa } rampa lineal desde la apertura; o demanda.serie: [mes1, mes2, ...]
     (a mano solo si no hay mercado simulado: las cuentas quedan sin fundamento)
  mercado: { tipo: "unidades" | "suscripcion", abandono_mensual: { valor, fuente } o churn_mensual: { valor, fuente } }
  Cada coste, inversión y comisión lleva "fuente": un enlace, "usuario: ...", "cálculo: ...", "decisión: ..." o "[SUPUESTO] ...".
  demanda.estacionalidad: 12 factores (ene-dic se cuentan desde mes_inicio_calendario); se normalizan a media 1
  escenarios: multiplicadores de la demanda
  otros_costes_fijos / otra_inversion: se suman a los de operaciones.json
     desde: "preparacion" (desde el mes 1), "apertura" (por defecto) o un número de mes; hasta: mes final opcional
     fundador: true marca tu sueldo, para ver el resultado antes y después de pagarte
  financiacion: préstamos { importe, interes_anual, meses, carencia_meses, mes (0 = al principio) }
  sustituir: { productos, iva, precios_con_iva, inversion_inicial, costes_fijos_mensuales,
               presupuesto_mensual, inversion_lanzamiento, canales_venta, capacidad_maxima_mensual }`;

// ---------- Preparación de datos ----------
// Une los supuestos (finanzas-supuestos.json) con precio.json, operaciones.json y marketing.json.
// Recibe los objetos ya leídos; lanza ErrorValidador si falta algo imprescindible.
export function prepararModelo(slug, { sup, precio = null, ops = null, mkt = null, mercado = null, poblacion = null, comprobadas = null } = {}) {
  if (!sup || typeof sup !== 'object') throw new ErrorValidador('Faltan los supuestos de las cuentas (finanzas-supuestos.json).');
  const s = sup.sustituir || {};
  const origen = {};
  const avisos = [];
  const elegir = (campo, opciones) => {
    for (const [fuente, valor] of opciones) {
      if (valor !== undefined && valor !== null) {
        origen[campo] = fuente;
        return valor;
      }
    }
    origen[campo] = 'por defecto';
    return undefined;
  };

  const productos = (elegir('productos', [['sustituir', s.productos], ['precio.json', precio?.productos], ['finanzas-supuestos.json', sup.productos]]) || [])
    .map((p) => ({ nombre: p.nombre || 'Producto', precio: num(p.precio, 0), coste_unitario: num(p.coste_unitario, 0), mezcla: Math.max(0, num(p.mezcla, 0)) }))
    .filter((p) => p.precio > 0);
  if (!productos.length) throw new ErrorValidador('No hay productos con precio. Crea precio.json (fase /precio) o pon "productos" en finanzas-supuestos.json.');
  const totalMezcla = productos.reduce((t, p) => t + p.mezcla, 0);
  for (const p of productos) p.mezcla = totalMezcla > 0 ? p.mezcla / totalMezcla : 1 / productos.length;
  if (totalMezcla <= 0) avisos.push('Ningún producto tiene "mezcla": se reparte a partes iguales.');

  const preciosConIva = elegir('precios_con_iva', [['sustituir', s.precios_con_iva], ['finanzas-supuestos.json', sup.precios_con_iva], ['precio.json', precio?.precios_con_iva]]) ?? true;
  const iva = tasa(elegir('iva', [['sustituir', s.iva], ['finanzas-supuestos.json', sup.iva], ['precio.json', precio?.iva]]), 0);
  if (preciosConIva && iva === 0) avisos.push('Los precios incluyen IVA pero el IVA es 0: revisa "iva" en precio.json.');

  const lista = (x) => (Array.isArray(x) ? x : []);
  const inversion = [
    ...lista(elegir('inversion_inicial', [['sustituir', s.inversion_inicial], ['operaciones.json', ops?.inversion_inicial]])),
    ...lista(sup.otra_inversion),
  ].map((i) => ({ concepto: i.concepto || 'Inversión', importe: num(i.importe, 0), recuperable: Boolean(i.recuperable) }));
  const fijos = [
    ...lista(elegir('costes_fijos_mensuales', [['sustituir', s.costes_fijos_mensuales], ['operaciones.json', ops?.costes_fijos_mensuales]])),
    ...lista(sup.otros_costes_fijos),
  ].map((f) => ({ concepto: f.concepto || 'Coste fijo', importe: num(f.importe, 0), desde: f.desde ?? 'apertura', hasta: f.hasta ?? null, fundador: Boolean(f.fundador) }));
  if (!fijos.length) avisos.push('No hay costes fijos: ¿seguro que no pagas alquiler, sueldos, cuotas o seguros?');
  if (!fijos.some((f) => f.fundador)) avisos.push('No hay ningún coste marcado como tu sueldo ("fundador": true): el resultado incluye lo que tú cobrarías.');

  const mktLanzamiento = num(elegir('inversion_lanzamiento', [['sustituir', s.inversion_lanzamiento], ['finanzas-supuestos.json', sup.inversion_lanzamiento], ['marketing.json', mkt?.inversion_lanzamiento]]), 0);
  const mktMensual = elegir('presupuesto_mensual', [['sustituir', s.presupuesto_mensual], ['finanzas-supuestos.json', sup.presupuesto_marketing_mensual], ['marketing.json', mkt?.presupuesto_mensual]]) ?? 0;
  const canales = lista(elegir('canales_venta', [['sustituir', s.canales_venta], ['finanzas-supuestos.json', sup.canales_venta], ['marketing.json', mkt?.canales_venta]]));
  const pesoCanales = canales.reduce((t, c) => t + Math.max(0, num(c.peso, 0)), 0);
  const comision = pesoCanales > 0 ? canales.reduce((t, c) => t + (Math.max(0, num(c.peso, 0)) / pesoCanales) * tasa(c.comision, 0), 0) : 0;

  // La demanda sale del mercado simulado (lo recomendado) o, si no lo hay, de una estimación a mano.
  const usarMercado = Boolean(mercado?.series?.ventas) && (sup.demanda?.origen === 'mercado' || !sup.demanda);
  if (sup.demanda?.origen === 'mercado' && !mercado?.series?.ventas) throw new ErrorValidador('La demanda dice "origen": "mercado" pero no hay mercado.json: ejecuta antes node herramientas/mercado.mjs <slug>.');
  const demanda = usarMercado ? { ...(sup.demanda || {}), origen: 'mercado', tipo: mercado.tipo } : sup.demanda;
  if (!usarMercado && (!demanda || (!demanda.base && !Array.isArray(demanda.serie)))) throw new ErrorValidador('finanzas-supuestos.json necesita "demanda" con "origen": "mercado" (y mercado.json), o con "base" ({inicio, objetivo, meses_rampa}) o "serie".');
  if (!usarMercado) avisos.push('Las ventas están estimadas a mano, no salen del mercado simulado: las cuentas no tienen fundamento hasta simularlo.');
  const tipo = demanda.tipo === 'suscripcion' ? 'suscripcion' : 'unidades';
  let estacionalidad = null;
  if (Array.isArray(demanda.estacionalidad) && demanda.estacionalidad.length === 12) {
    const valores = demanda.estacionalidad.map((x) => Math.max(0, num(x, 1)));
    const media = valores.reduce((t, x) => t + x, 0) / 12;
    if (media > 0) estacionalidad = valores.map((x) => x / media);
  } else if (demanda.estacionalidad) avisos.push('"estacionalidad" debe tener 12 valores: se ignora.');

  const capitalDado = sup.capital_disponible !== undefined && sup.capital_disponible !== null;
  if (!capitalDado) avisos.push('No has indicado "capital_disponible": se asume 0 € propios.');
  const capacidad = num(elegir('capacidad_maxima_mensual', [['sustituir', s.capacidad_maxima_mensual], ['finanzas-supuestos.json', sup.capacidad_maxima_mensual], ['operaciones.json', ops?.capacidad_maxima_mensual]]), null);

  let escenarios = Object.entries(sup.escenarios || { pesimista: 0.6, base: 1, optimista: 1.3 })
    .map(([nombre, f]) => [nombre, num(f, 1)])
    .filter(([, f]) => f > 0);
  if (!escenarios.some(([nombre]) => nombre === 'base')) escenarios.push(['base', 1]);
  // Con el mercado simulado, cada escenario es un percentil de la simulación (no un multiplicador).
  let series = null;
  if (usarMercado) {
    const sv = mercado.series.ventas;
    const sa = mercado.series.altas || sv;
    series = {
      ventas: { pesimista: sv.p10, base: sv.p50, optimista: sv.p90 },
      altas: { pesimista: sa.p10, base: sa.p50, optimista: sa.p90 },
      vueltas: (mercado.vueltas?.ventas || []).map((v, i) => ({ ventas: v, altas: mercado.vueltas?.altas?.[i] || v })),
    };
    escenarios = [['pesimista', 1], ['base', 1], ['optimista', 1]];
  }
  const fundamentos = evaluarFundamentos({ precio, ops, mkt, sup, poblacion, mercado: usarMercado ? { tipo: mercado.tipo, abandono: { valor: num(mercado.abandono?.valor, 0), defecto: Boolean(mercado.abandono?.por_defecto) } } : null, demandaDeMercado: usarMercado, moneda: sup.moneda || precio?.moneda || ops?.moneda || 'EUR' }, { comprobadas });

  return {
    slug,
    moneda: sup.moneda || precio?.moneda || ops?.moneda || 'EUR',
    unidad: sup.unidad || (usarMercado ? mercado.unidad || (tipo === 'suscripcion' ? 'suscriptores' : 'compras') : tipo === 'suscripcion' ? 'clientes' : 'ventas'),
    meses: Math.min(60, Math.max(6, entero(sup.meses, 24))),
    capital: num(sup.capital_disponible, 0),
    colchonMeses: Math.max(0, num(sup.colchon_meses_fijos, 3)),
    mesesPreparacion: Math.max(0, entero(sup.meses_preparacion ?? ops?.meses_preparacion, 0)),
    diasMes: Math.max(1, num(sup.dias_apertura_mes ?? ops?.dias_apertura_mes, 30)),
    productos,
    preciosConIva,
    iva,
    inversion,
    fijos,
    mktLanzamiento,
    mktMensual,
    comision,
    canales,
    tipo,
    demanda,
    churn: usarMercado ? num(mercado.abandono?.valor, 0) : tasa(demanda.churn_mensual, 0),
    series,
    mercado: usarMercado ? mercado : null,
    fundamentos,
    estacionalidad,
    mesInicioCalendario: Math.min(12, Math.max(1, entero(demanda.mes_inicio_calendario, 1))),
    capacidad: capacidad != null && capacidad > 0 ? capacidad : null,
    escenarios,
    financiacion: lista(sup.financiacion)
      .map((f) => ({ nombre: f.nombre || 'Préstamo', importe: num(f.importe, 0), r: tasa(f.interes_anual, 0) / 12, meses: Math.max(1, entero(f.meses, 12)), carencia: Math.max(0, entero(f.carencia_meses, 0)), mes: Math.max(0, entero(f.mes, 0)) }))
      .filter((f) => f.importe > 0),
    origen,
    avisos,
    explicacionDemanda: usarMercado ? explicacionMercado(mercado) : demanda.explicacion || '',
  };
}

function explicacionMercado(m) {
  const em = m.embudo_12 || {};
  const n0 = (x) => numero(x, 0);
  const r = (x) => (Array.isArray(x) ? `${n0(x[1])} (${n0(x[0])}–${n0(x[2])})` : '—');
  return `Mercado simulado: ${n0(m.personas_simuladas)} personas, ${m.iteraciones} veces, sobre un mercado real de ${n0(m.poblacion?.total)}${m.poblacion?.descripcion ? ` (${m.poblacion.descripcion})` : ''}. En ${em.mes || 12} meses te conocen ${r(em.conocen)} y ${m.tipo === 'suscripcion' ? 'se suscriben' : 'compran'} ${r(em.compran)}. Pesimista, base y optimista son los percentiles 10, 50 y 90 de la simulación.`;
}

// ---------- Modelo ----------
function valorMes(v, k) {
  if (k < 1) return 0;
  if (Array.isArray(v)) return v.length ? num(v[Math.min(k, v.length) - 1], 0) : 0;
  return num(v, 0);
}

function demandaBase(d, k) {
  if (Array.isArray(d.serie) && d.serie.length) return Math.max(0, num(d.serie[Math.min(k, d.serie.length) - 1], 0));
  const b = d.base || {};
  const inicio = Math.max(0, num(b.inicio, 0));
  const objetivo = Math.max(0, num(b.objetivo, inicio));
  const rampa = Math.max(1, entero(b.meses_rampa, 1));
  if (k >= rampa) return objetivo;
  return inicio + ((objetivo - inicio) * (k - 1)) / (rampa - 1);
}

function costeActivo(f, m, apertura) {
  const d = f.desde;
  const inicio = d === 'preparacion' || d === 'siempre' ? 1 : d === 'apertura' || d == null ? apertura : Math.max(1, entero(d, apertura));
  const fin = f.hasta == null ? Infinity : entero(f.hasta, Infinity);
  return m >= inicio && m <= fin;
}

function cuotaPrestamo(p) {
  return p.r > 0 ? (p.importe * p.r) / (1 - (1 + p.r) ** -p.meses) : p.importe / p.meses;
}

function flujoPrestamos(prestamos, m) {
  let cuota = 0;
  let intereses = 0;
  let recibido = 0;
  for (const p of prestamos) {
    if (m === p.mes) recibido += p.importe;
    const t = m - p.mes; // meses desde que se recibió
    if (t >= 1 && t <= p.carencia) {
      cuota += p.importe * p.r;
      intereses += p.importe * p.r;
    } else if (t > p.carencia && t <= p.carencia + p.meses) {
      const c = cuotaPrestamo(p);
      const n = t - p.carencia - 1; // cuotas ya pagadas
      const pendiente = p.r > 0 ? p.importe * (1 + p.r) ** n - c * (((1 + p.r) ** n - 1) / p.r) : p.importe - c * n;
      cuota += c;
      intereses += pendiente * p.r;
    }
  }
  return { cuota, intereses, recibido };
}

const deSerie = (v, k) => (Array.isArray(v) && v.length ? Math.max(0, num(v[Math.min(k, v.length) - 1], 0)) : 0);

// escenario: con el mercado simulado, qué percentil usar; mod.serie/mod.altas: una vuelta concreta.
export function simular(c, factorVentas = 1, mod = {}, escenario = 'base') {
  const serie = mod.serie || c.series?.ventas?.[escenario] || null;
  const serieAltas = mod.altas || c.series?.altas?.[escenario] || null;
  const fPrecio = mod.precio ?? 1;
  const fCoste = mod.coste ?? 1;
  const fFijos = mod.fijos ?? 1;
  const ticketBruto = c.productos.reduce((t, p) => t + p.precio * fPrecio * p.mezcla, 0);
  const ticketNeto = c.preciosConIva ? ticketBruto / (1 + c.iva) : ticketBruto;
  const costeProducto = c.productos.reduce((t, p) => t + p.coste_unitario * fCoste * p.mezcla, 0);
  const comisionUnidad = c.comision * ticketBruto; // las comisiones se cobran sobre lo que paga el cliente
  const costeVariableUnidad = costeProducto + comisionUnidad;
  const margenUnidad = ticketNeto - costeVariableUnidad;
  const apertura = c.mesesPreparacion + 1;

  const inversion = c.inversion.reduce((t, i) => t + i.importe, 0);
  let caja = c.capital - inversion + c.financiacion.filter((p) => p.mes === 0).reduce((t, p) => t + p.importe, 0);
  const cajaInicial = caja;
  let acumulado = -inversion; // flujo del negocio sin tu capital ni préstamos
  let minCaja = caja;
  let mesMinCaja = 0;
  let minAcumulado = acumulado;
  let activos = 0;
  let mesPositivo = null;
  let mesRecuperas = null;
  let mesesCapados = 0;
  const filas = [];
  for (let m = 1; m <= c.meses; m++) {
    const abierto = m >= apertura;
    const k = m - apertura + 1;
    let ventas = 0;
    let altas = 0;
    if (abierto) {
      let factorMes = factorVentas;
      if (c.estacionalidad) factorMes *= c.estacionalidad[(c.mesInicioCalendario - 1 + m - 1) % 12];
      const base = (serie ? deSerie(serie, k) : demandaBase(c.demanda, k)) * factorMes;
      if (serie && c.tipo === 'suscripcion') {
        // El mercado simulado ya da los suscriptores activos (con sus bajas).
        altas = deSerie(serieAltas, k) * factorMes;
        activos = base;
        if (c.capacidad != null && activos > c.capacidad) {
          activos = c.capacidad;
          mesesCapados++;
        }
        ventas = activos;
      } else if (c.tipo === 'suscripcion') {
        altas = base;
        activos = activos * (1 - c.churn) + altas;
        if (c.capacidad != null && activos > c.capacidad) {
          activos = c.capacidad;
          mesesCapados++;
        }
        ventas = activos;
      } else {
        ventas = base;
        if (c.capacidad != null && ventas > c.capacidad) {
          ventas = c.capacidad;
          mesesCapados++;
        }
      }
    }
    const ingresos = ventas * ticketNeto;
    const costeVariable = ventas * costeVariableUnidad;
    const margen = ingresos - costeVariable;
    let fijos = 0;
    let fundador = 0;
    for (const f of c.fijos) {
      if (!costeActivo(f, m, apertura)) continue;
      const v = f.importe * fFijos;
      fijos += v;
      if (f.fundador) fundador += v;
    }
    const marketing = abierto ? valorMes(c.mktMensual, k) + (k === 1 ? c.mktLanzamiento : 0) : 0;
    const resultado = margen - fijos - marketing;
    const { cuota, intereses, recibido } = flujoPrestamos(c.financiacion, m);
    caja += resultado - cuota + (m > 0 ? recibido : 0);
    acumulado += resultado;
    if (caja < minCaja) {
      minCaja = caja;
      mesMinCaja = m;
    }
    minAcumulado = Math.min(minAcumulado, acumulado);
    if (abierto && mesPositivo == null && resultado >= 0 && ventas > 0) mesPositivo = m;
    if (mesRecuperas == null && acumulado >= 0) mesRecuperas = m;
    filas.push({ mes: m, abierto, ventas, altas, ingresos, costeVariable, margen, fijos, marketing, resultado, resultadoAntesFundador: resultado + fundador, cuota, intereses, caja });
  }
  const ultimo = filas[filas.length - 1];
  const fijosEnMarcha = ultimo.fijos + valorMes(c.mktMensual, c.meses - apertura + 1);
  const equilibrio = margenUnidad > 0 ? fijosEnMarcha / margenUnidad : null;
  const colchon = c.colchonMeses * fijosEnMarcha;
  const sumar = (desde, hasta, campo) => filas.slice(desde, hasta).reduce((t, f) => t + f[campo], 0);
  const anios = [];
  for (let a = 0; a * 12 < filas.length; a++) {
    anios.push({
      anio: a + 1,
      ventas: sumar(a * 12, a * 12 + 12, 'ventas'),
      ingresos: sumar(a * 12, a * 12 + 12, 'ingresos'),
      resultado: sumar(a * 12, a * 12 + 12, 'resultado'),
      resultadoAntesFundador: sumar(a * 12, a * 12 + 12, 'resultadoAntesFundador'),
    });
  }
  return {
    unitario: { ticketBruto, ticketNeto, costeProducto, comisionUnidad, costeVariableUnidad, margenUnidad, margenPct: ticketNeto > 0 ? margenUnidad / ticketNeto : null },
    filas,
    metricas: {
      inversion,
      cajaInicial,
      fijosEnMarcha,
      equilibrioMes: equilibrio,
      equilibrioDia: equilibrio == null ? null : equilibrio / c.diasMes,
      mesPositivo,
      mesRecuperas,
      minCaja,
      mesMinCaja,
      necesidadTotal: Math.max(0, -minAcumulado),
      faltan: Math.max(0, -minCaja),
      colchon,
      faltanConColchon: Math.max(0, colchon - minCaja),
      cajaFinal: ultimo.caja,
      mesesCapados,
      anios,
    },
  };
}

// ---------- Informe ----------
// "origen": cómo se cita la calculadora en el informe (la terminal o la oficina del panel).
export function informe(c, { origen = 'con `node herramientas/finanzas.mjs`' } = {}) {
  const m = c.moneda;
  const d = (x, dec = 0) => dinero(x, m, dec);
  const mesTxt = (x) => (x == null ? `no llega en ${c.meses} meses` : `mes ${x}`);
  const resultados = Object.fromEntries(c.escenarios.map(([nombre, f]) => [nombre, simular(c, f, {}, nombre)]));
  const base = resultados.base;
  const u = base.unitario;
  const mt = base.metricas;
  const avisos = [...c.avisos];
  if (u.margenUnidad <= 0) avisos.push(`Cada unidad vendida pierde dinero: el precio sin IVA (${d(u.ticketNeto, 2)}) no cubre el coste variable (${d(u.costeVariableUnidad, 2)}).`);
  if (mt.mesesCapados) avisos.push(`La demanda supera tu capacidad (${numero(c.capacidad)} ${c.unidad}/mes) en ${mt.mesesCapados} meses del escenario base: se ha limitado a la capacidad.`);
  if (c.capacidad != null && mt.equilibrioMes != null && mt.equilibrioMes > c.capacidad) avisos.push(`Para cubrir costes necesitas ${numero(mt.equilibrioMes)} ${c.unidad}/mes y tu capacidad es ${numero(c.capacidad)}: con esta estructura no puedes llegar al equilibrio.`);
  if (mt.mesPositivo == null) avisos.push(`En el escenario base no hay ningún mes en positivo en ${c.meses} meses.`);
  if (c.tipo === 'suscripcion' && c.churn === 0) avisos.push('Suscripción sin "churn_mensual": nadie se da de baja, es muy optimista.');
  if (c.fundamentos && !c.fundamentos.fundado) avisos.push(`Falta fundamento: ${c.fundamentos.faltan.join('; ')}.`);

  // Con el mercado simulado: las cuentas de cada vuelta de la simulación, para ver qué es probable.
  let probabilidad = null;
  const vueltas = c.series?.vueltas || [];
  if (vueltas.length >= 10) {
    const rs = vueltas.map((v) => simular(c, 1, { serie: v.ventas, altas: v.altas }).metricas);
    const cuantos = (f) => rs.filter(f).length;
    const pct = (lista, q) => {
      const v = [...lista].sort((a, b) => a - b);
      const i = (v.length - 1) * q;
      return v[Math.floor(i)] + (v[Math.ceil(i)] - v[Math.floor(i)]) * (i - Math.floor(i));
    };
    const tresDe = (campo) => [pct(rs.map(campo), 0.1), pct(rs.map(campo), 0.5), pct(rs.map(campo), 0.9)];
    probabilidad = {
      vueltas: rs.length,
      con_mes_positivo: cuantos((x) => x.mesPositivo != null) / rs.length,
      recupera: cuantos((x) => x.mesRecuperas != null) / rs.length,
      alcanza_sin_colchon: cuantos((x) => x.faltan <= 0) / rs.length,
      alcanza_con_colchon: cuantos((x) => x.faltanConColchon <= 0) / rs.length,
      faltan_con_colchon: tresDe((x) => x.faltanConColchon),
      resultado_anio_1: tresDe((x) => x.anios[0]?.resultado ?? 0),
      mes_positivo: tresDe((x) => x.mesPositivo ?? c.meses + 1),
    };
  }

  const sensibilidad = [
    ['Escenario base', 1, {}],
    ['Ventas −25 %', 0.75, {}],
    ['Precio −10 %', 1, { precio: 0.9 }],
    ['Coste de producto +15 %', 1, { coste: 1.15 }],
    ['Costes fijos +15 %', 1, { fijos: 1.15 }],
  ].map(([nombre, f, mod]) => {
    const r = simular(c, f, mod);
    return { nombre, mesPositivo: r.metricas.mesPositivo, equilibrioDia: r.metricas.equilibrioDia, faltan: r.metricas.faltan, resultadoAnio1: r.metricas.anios[0]?.resultado ?? null };
  });

  const L = [];
  L.push(`# Cuentas: ${c.slug}\n`);
  L.push(`Calculado el ${hoy()} ${origen}. Importes en ${m}${c.preciosConIva ? ', sin IVA (los precios de venta lo incluyen y se descuenta)' : ''}. Resultado antes de intereses e impuestos.\n`);
  L.push('## Lo esencial (escenario base)\n');
  const tuSueldo = c.fijos.filter((f) => f.fundador).reduce((t, f) => t + f.importe, 0);
  const filasClave = [
    ['Inversión inicial', d(mt.inversion)],
    ['Capital propio', d(c.capital)],
    ['Préstamos', d(c.financiacion.reduce((t, p) => t + p.importe, 0))],
    ['Dinero total que se come el negocio antes de pagarse solo', d(mt.necesidadTotal)],
    ['Caja mínima', `${d(mt.minCaja)} (mes ${mt.mesMinCaja})`],
    ['**Te faltan** para no quedarte en negativo', `**${d(mt.faltan)}**`],
    [`Te faltan con colchón de ${numero(c.colchonMeses)} meses de costes fijos (${d(mt.colchon)})`, `**${d(mt.faltanConColchon)}**`],
    ['Primer mes con beneficio', mesTxt(mt.mesPositivo)],
    ['Mes en que recuperas lo invertido', mesTxt(mt.mesRecuperas)],
    ['Costes fijos al mes en marcha (con marketing)', d(mt.fijosEnMarcha)],
    [`Precio medio por ${c.unidad.replace(/s$/, '')} (con / sin IVA)`, `${d(u.ticketBruto, 2)} / ${d(u.ticketNeto, 2)}`],
    ['Coste variable por unidad (producto + comisiones)', `${d(u.costeProducto, 2)} + ${d(u.comisionUnidad, 2)} = ${d(u.costeVariableUnidad, 2)}`],
    ['Margen de contribución por unidad', `${d(u.margenUnidad, 2)} (${porcentaje(u.margenPct)})`],
    [
      'Punto de equilibrio',
      mt.equilibrioMes == null
        ? 'imposible: el margen por unidad no es positivo'
        : c.tipo === 'suscripcion'
          ? `${numero(mt.equilibrioMes)} ${c.unidad} activos pagando cada mes`
          : `${numero(mt.equilibrioMes)} ${c.unidad}/mes ≈ ${numero(mt.equilibrioDia, 1)} al día (${numero(c.diasMes)} días/mes)`,
    ],
  ];
  if (tuSueldo) filasClave.push(['Tu sueldo incluido en los costes', `${d(tuSueldo)}/mes`]);
  L.push(tablaMd(['Indicador', 'Valor'], filasClave));
  L.push('\n## Escenarios\n');
  const etiquetaDemanda = { pesimista: 'mercado P10', base: 'mercado P50', optimista: 'mercado P90' };
  L.push(
    tablaMd(
      ['Escenario', 'Demanda', `${c.tipo === 'suscripcion' ? 'Clientes-mes' : 'Ventas'} año 1`, 'Ingresos año 1', 'Resultado año 1', 'Resultado año 2', 'Primer mes +', 'Te faltan', 'Con colchón'],
      c.escenarios.map(([nombre, f]) => {
        const r = resultados[nombre].metricas;
        return [nombre, c.series ? etiquetaDemanda[nombre] || nombre : `×${numero(f, 2)}`, numero(r.anios[0]?.ventas), d(r.anios[0]?.ingresos), d(r.anios[0]?.resultado), r.anios[1] ? d(r.anios[1].resultado) : '—', mesTxt(r.mesPositivo), d(r.faltan), d(r.faltanConColchon)];
      }),
    ),
  );
  if (probabilidad) {
    const pr = probabilidad;
    const r3 = (x, f) => `${f(x[1])} (${f(x[0])} – ${f(x[2])})`;
    L.push(`\n## Qué es probable (${pr.vueltas} simulaciones del mercado)\n`);
    L.push(
      tablaMd(
        ['Pregunta', 'Resultado'],
        [
          [`¿Algún mes con beneficio en ${c.meses} meses?`, `en ${porcentaje(pr.con_mes_positivo)} de las simulaciones`],
          [`¿Recuperas lo invertido en ${c.meses} meses?`, `en ${porcentaje(pr.recupera)}`],
          ['¿Te llega tu dinero sin quedarte en negativo?', `en ${porcentaje(pr.alcanza_sin_colchon)}`],
          [`¿Y con colchón de ${numero(c.colchonMeses)} meses?`, `en ${porcentaje(pr.alcanza_con_colchon)}`],
          ['Te faltan con colchón (mediana y de 10 a 90 %)', r3(pr.faltan_con_colchon, (x) => d(x))],
          ['Resultado del año 1', r3(pr.resultado_anio_1, (x) => d(x))],
          ['Primer mes con beneficio', r3(pr.mes_positivo, (x) => (x > c.meses ? 'nunca' : `mes ${numero(x)}`))],
        ],
      ),
    );
  }
  L.push('\n## Sensibilidad (qué pasa si algo sale peor)\n');
  L.push(
    tablaMd(
      ['Cambio', 'Primer mes +', c.tipo === 'suscripcion' ? 'Equilibrio (activos)' : 'Equilibrio al día', 'Resultado año 1', 'Te faltan'],
      sensibilidad.map((s) => [
        s.nombre,
        mesTxt(s.mesPositivo),
        s.equilibrioDia == null ? 'imposible' : c.tipo === 'suscripcion' ? numero(s.equilibrioDia * c.diasMes) : numero(s.equilibrioDia, 1),
        d(s.resultadoAnio1),
        d(s.faltan),
      ]),
    ),
  );
  L.push('\n## Mes a mes (escenario base)\n');
  const cab = ['Mes', c.tipo === 'suscripcion' ? 'Clientes (altas)' : c.unidad[0].toUpperCase() + c.unidad.slice(1), 'Ingresos', 'Coste variable', 'Margen', 'Fijos', 'Marketing', 'Resultado'];
  if (c.financiacion.length) cab.push('Cuota préstamo');
  cab.push('Caja');
  L.push(
    tablaMd(
      cab,
      base.filas.map((f) => {
        const fila = [
          f.abierto ? String(f.mes) : `${f.mes} (prep.)`,
          c.tipo === 'suscripcion' ? `${numero(f.ventas)} (+${numero(f.altas)})` : numero(f.ventas),
          d(f.ingresos),
          d(f.costeVariable),
          d(f.margen),
          d(f.fijos),
          d(f.marketing),
          d(f.resultado),
        ];
        if (c.financiacion.length) fila.push(d(f.cuota));
        fila.push(d(f.caja));
        return fila;
      }),
    ),
  );
  L.push(`\nMes 0: inversión de ${d(mt.inversion)}${c.financiacion.length ? ' y entrada de préstamos' : ''}. La caja empieza en ${d(c.capital - mt.inversion + c.financiacion.filter((p) => p.mes === 0).reduce((t, p) => t + p.importe, 0))}.`);
  const recuperable = c.inversion.filter((i) => i.recuperable).reduce((t, i) => t + i.importe, 0);
  if (recuperable) L.push(`De la inversión, ${d(recuperable)} son recuperables (fianzas o depósitos).`);
  if (c.fundamentos) {
    L.push('\n## De dónde sale cada número\n');
    L.push(textoFundamentos(c.fundamentos) + '\n');
    L.push(tablaFundamentos(c.fundamentos));
  }
  L.push('\n## Qué archivo da cada bloque\n');
  L.push(tablaMd(['Bloque', 'Origen'], Object.entries(c.origen).map(([k, v]) => [k, v])));
  if (c.canales.length) L.push(`\nComisión media de venta: ${porcentaje(c.comision, 1)} (${c.canales.map((x) => `${x.nombre || 'canal'} ${porcentaje(tasa(x.comision, 0), 1)} × ${numero(num(x.peso, 0) * 100)} %`).join(', ')}).`);
  if (c.explicacionDemanda) L.push(`\nDemanda: ${c.explicacionDemanda}`);
  if (avisos.length) {
    L.push('\n## Avisos\n');
    for (const a of avisos) L.push(`- ${a}`);
  }
  const texto = L.join('\n') + '\n';

  const json = {
    generado: hoy(),
    moneda: m,
    unidad: c.unidad,
    tipo: c.tipo,
    dias_mes: c.diasMes,
    meses_preparacion: c.mesesPreparacion,
    capital: c.capital,
    colchon_meses: c.colchonMeses,
    origen: c.origen,
    demanda_origen: c.series ? 'mercado' : 'manual',
    fundamentos: c.fundamentos ? { fundado: c.fundamentos.fundado, resumen: c.fundamentos.resumen, faltan: c.fundamentos.faltan, con_fuente: c.fundamentos.conFuente, total: c.fundamentos.total } : null,
    probabilidad: probabilidad ? Object.fromEntries(Object.entries(probabilidad).map(([k, v]) => [k, Array.isArray(v) ? v.map((x) => redondear(x, 2)) : redondear(v, 3)])) : null,
    unitario: Object.fromEntries(Object.entries(u).map(([k, v]) => [k, v == null ? null : redondear(v, 4)])),
    escenarios: Object.fromEntries(
      Object.entries(resultados).map(([nombre, r]) => [
        nombre,
        {
          metricas: Object.fromEntries(Object.entries(r.metricas).map(([k, v]) => [k, Array.isArray(v) ? v.map((a) => Object.fromEntries(Object.entries(a).map(([x, y]) => [x, redondear(y, 2)]))) : v == null ? null : redondear(v, 2)])),
          filas: r.filas.map((f) => Object.fromEntries(Object.entries(f).map(([x, y]) => [x, typeof y === 'number' ? redondear(y, 2) : y]))),
        },
      ]),
    ),
    sensibilidad: sensibilidad.map((s) => ({ ...s, equilibrioDia: s.equilibrioDia == null ? null : redondear(s.equilibrioDia, 2), faltan: redondear(s.faltan, 2), resultadoAnio1: redondear(s.resultadoAnio1, 2) })),
    avisos,
  };
  return { texto, json };
}
