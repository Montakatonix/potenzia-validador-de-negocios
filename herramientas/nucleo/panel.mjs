// Datos de un proyecto tal como los dibuja el panel, y los documentos que se guardan en su base
// de datos. Sin Node: lo usan la terminal (panel.mjs, nube.mjs) y el panel publicado.
import { num, tasa, redondear, hoy, leerFrontmatter } from './util.mjs';
import { analizarArchivos, calcularNota } from './estado.mjs';
import { prepararModelo } from './finanzas.mjs';

export const ANEXOS = [
  { clave: 'notas', archivo: 'notas.md', titulo: 'Notas' },
  { clave: 'finanzas-tablas', archivo: 'finanzas-resultados.md', titulo: 'Tablas de las cuentas' },
  { clave: 'clientes-tablas', archivo: 'clientes/resultados.md', titulo: 'Tablas de clientes' },
  { clave: 'mercado', archivo: 'mercado.md', titulo: 'Mercado simulado' },
  { clave: 'comprobacion', archivo: 'comprobacion.md', titulo: 'Comprobación de cifras' },
  { clave: 'mejora', archivo: 'mejora.md', titulo: 'Plan de mejora' },
];

// Id del documento de la colección "archivos" para un archivo del proyecto.
export const idArchivo = (slug, ruta) => `${slug}--${ruta.split('/').join('~')}`;

function jsonDe(archivos, slug, ruta, avisos) {
  const texto = archivos[ruta];
  if (texto == null) return null;
  try {
    return JSON.parse(String(texto).replace(/^\uFEFF/, ''));
  } catch {
    avisos.push(`proyectos/${slug}/${ruta} no es un JSON válido`);
    return null;
  }
}

export function datosFinanzas(f) {
  if (!f?.escenarios?.base) return null;
  const escenarios = {};
  for (const [nombre, e] of Object.entries(f.escenarios)) {
    escenarios[nombre] = {
      caja: (e.filas || []).map((x) => num(x.caja, 0)),
      resultado: (e.filas || []).map((x) => num(x.resultado, 0)),
      metricas: e.metricas || {},
    };
  }
  const filasBase = f.escenarios.base.filas || [];
  return {
    moneda: f.moneda || 'EUR',
    unidad: f.unidad || 'ventas',
    tipo: f.tipo || 'unidades',
    diasMes: num(f.dias_mes, 30),
    capital: num(f.capital, null),
    colchonMeses: num(f.colchon_meses, 3),
    abierto: filasBase.map((x) => Boolean(x.abierto)),
    ventas: filasBase.map((x) => num(x.ventas, 0)),
    escenarios,
    unitario: f.unitario || {},
    demandaOrigen: f.demanda_origen || 'manual',
    fundamentos: f.fundamentos || null,
    probabilidad: f.probabilidad || null,
    avisos: f.avisos || [],
  };
}

// Los números del negocio, lo primero que se ve de un proyecto: lo que se vende, entra, cuesta y queda en
// el mes 12 y por años, en los tres escenarios, con el desglose de los gastos. Todo sale de las cuentas de la
// oficina (finanzas-resultados.json) y del mercado simulado: aquí solo se suma y se ordena.
export function datosNumeros(fin, { slug = '', sup = null, precio = null, ops = null, mkt = null, mercado = null, poblacion = null } = {}) {
  const filasBase = fin?.escenarios?.base?.filas;
  if (!Array.isArray(filasBase) || !filasBase.length) return null;
  const tipo = fin.tipo === 'suscripcion' ? 'suscripcion' : 'unidades';
  const apertura = Math.max(0, Math.trunc(num(fin.meses_preparacion, 0))) + 1;
  const PERCENTIL = { pesimista: 'p10', base: 'p50', optimista: 'p90' };
  // Clientes nuevos de cada mes: las altas de las cuentas (suscripción) o las primeras compras del mercado simulado.
  const altasDe = (esc, fs) => {
    if (tipo === 'suscripcion') return fs.map((f) => (f.abierto ? num(f.altas, 0) : 0));
    const s = mercado?.series?.altas?.[PERCENTIL[esc]];
    if (!Array.isArray(s) || !s.length) return null;
    return fs.map((f) => (f.abierto ? Math.max(0, num(s[Math.min(f.mes - apertura + 1, s.length) - 1], 0)) : 0));
  };
  const periodo = (fs, altas) => {
    if (!fs.length) return null;
    const suma = (campo) => fs.reduce((t, f) => t + num(f[campo], 0), 0);
    const sueldo = fs.reduce((t, f) => t + (num(f.resultadoAntesFundador, 0) - num(f.resultado, 0)), 0);
    const r = (x) => redondear(x, 2);
    return {
      meses: fs.length,
      abiertos: fs.filter((f) => f.abierto).length,
      clientes: altas ? r(altas.reduce((t, x) => t + x, 0)) : null,
      ventas: r(suma('ventas')),
      ingresos: r(suma('ingresos')),
      costeVariable: r(suma('costeVariable')),
      fijos: r(suma('fijos') - sueldo),
      sueldo: r(sueldo),
      marketing: r(suma('marketing')),
      antesSueldo: r(suma('resultadoAntesFundador')),
      resultado: r(suma('resultado')),
      cuota: r(suma('cuota')),
    };
  };
  const tramos = (esc) => {
    const fs = fin.escenarios[esc]?.filas;
    if (!Array.isArray(fs) || !fs.length) return null;
    const altas = altasDe(esc, fs);
    const trozo = (a, b) => periodo(fs.slice(a, b), altas ? altas.slice(a, b) : null);
    const i12 = Math.min(11, fs.length - 1);
    const m = fin.escenarios[esc].metricas || {};
    return { mes: i12 + 1, mes12: trozo(i12, i12 + 1), anio1: trozo(0, 12), anio2: fs.length >= 24 ? trozo(12, 24) : null, mesPositivo: num(m.mesPositivo, null), faltan: num(m.faltanConColchon, null) };
  };
  const escenarios = {};
  for (const esc of ['pesimista', 'base', 'optimista']) {
    const x = tramos(esc);
    if (x) escenarios[esc] = x;
  }
  // El desglose de los gastos, como lo usan las cuentas (si los archivos de ahora no lo dan, sin desglose).
  let gastos = null;
  try {
    const c = sup ? prepararModelo(slug, { sup, precio, ops, mkt, mercado, poblacion }) : null;
    if (c) {
      const activo = (f, mes) => {
        const d = f.desde;
        const inicio = d === 'preparacion' || d === 'siempre' ? 1 : d === 'apertura' || d == null ? apertura : Math.max(1, Math.trunc(num(d, apertura)));
        const hasta = f.hasta == null ? Infinity : Math.trunc(num(f.hasta, Infinity));
        return mes >= inicio && mes <= hasta;
      };
      const mes = escenarios.base.mes;
      const enMes = c.fijos.filter((f) => activo(f, mes)).reduce((t, f) => t + f.importe, 0);
      const filaMes = filasBase[mes - 1];
      const mktMes = Array.isArray(c.mktMensual) ? c.mktMensual.map((x) => num(x, 0)) : [num(c.mktMensual, 0)];
      gastos = {
        inversion: c.inversion.map((i) => ({ concepto: String(i.concepto).slice(0, 160), importe: redondear(i.importe, 2) })),
        lanzamiento: redondear(num(c.mktLanzamiento, 0), 2),
        fijos: c.fijos.map((f) => ({ concepto: String(f.concepto).slice(0, 160), importe: redondear(f.importe, 2), fundador: Boolean(f.fundador), desde: f.desde === 'preparacion' || f.desde === 'siempre' ? 1 : f.desde === 'apertura' || f.desde == null ? apertura : Math.max(1, Math.trunc(num(f.desde, apertura))), hasta: f.hasta == null ? null : Math.trunc(num(f.hasta, 0)) || null })),
        marketingVaria: new Set(mktMes).size > 1,
        prestamos: (c.financiacion || []).map((x) => ({ nombre: String(x.nombre).slice(0, 120), importe: redondear(x.importe, 2) })),
        // Si los gastos de ahora no son los que usaron las cuentas (se cambiaron después), se avisa.
        desfasado: Boolean(filaMes) && Math.abs(enMes - num(filaMes.fijos, 0)) > Math.max(1, Math.abs(num(filaMes.fijos, 0)) * 0.01),
      };
    }
  } catch {
    gastos = null;
  }
  const u = fin.unitario || {};
  return {
    moneda: fin.moneda || 'EUR',
    unidad: fin.unidad || 'ventas',
    tipo,
    mesesPreparacion: apertura - 1,
    capital: num(fin.capital, null),
    porVenta: { precio: num(u.ticketNeto, null), producto: num(u.costeProducto, null), comision: num(u.comisionUnidad, null), coste: num(u.costeVariableUnidad, null), margen: num(u.margenUnidad, null) },
    escenarios,
    gastos,
    simulado: Boolean(mercado?.series?.ventas) && fin.demanda_origen !== 'manual',
    // Los que compran alguna vez en los 12 primeros meses abierto (p10, p50, p90), para avisar si el mes típico
    // de las cuentas no tiene ningún cliente.
    compran12: Array.isArray(mercado?.embudo_12?.compran) ? mercado.embudo_12.compran.map((x) => num(x, 0)) : null,
    personas: num(mercado?.personas_simuladas, null),
    vueltas: num(mercado?.iteraciones, null),
  };
}

// El mercado simulado (mercado.json) tal como lo dibuja el panel.
export function datosMercado(m) {
  if (!m?.series?.ventas?.p50 || !m?.embudo_12) return null;
  return {
    tipo: m.tipo || 'unidades',
    unidad: m.unidad || 'compras',
    personas: num(m.personas_simuladas, null),
    vueltas: num(m.iteraciones, null),
    entrevistas: num(m.entrevistas, null),
    poblacion: { total: num(m.poblacion?.total, null), descripcion: m.poblacion?.descripcion || '', fuente: m.poblacion?.fuente || '', conFuente: Boolean(m.poblacion?.con_fuente) },
    embudo: m.embudo_12,
    final: m.embudo_final || null,
    ventas: m.series.ventas,
    conocen: m.series.conocen?.p50 || [],
    activos: m.series.activos?.p50 || [],
    porGrupo: (m.por_grupo || []).map((g) => ({ nombre: g.nombre, peso: num(g.peso, 0), compran: g.compran_12 })),
  };
}

export function datosClientes(c) {
  if (!c?.decisiones) return null;
  return {
    moneda: c.moneda || 'EUR',
    producto: c.producto || '',
    precioReferencia: num(c.precio_referencia, null),
    n: num(c.n_respuestas, 0),
    decisiones: c.decisiones,
    declarada: num(c.intencion_declarada, null),
    estimada: num(c.compra_estimada, null),
    repetirian: num(c.recompra?.repetirian_cada_mes_o_mas, null),
    frecuencias: c.recompra?.frecuencias || {},
    segmentos: (c.segmentos || []).map((s) => ({ nombre: s.nombre, n: s.n, decisiones: s.decisiones || null, declarada: s.declarada, estimada: s.estimada, repetirian: s.repetirian })),
    objeciones: (c.objeciones || []).slice(0, 5).map((o) => ({ etiqueta: o.etiqueta || o.tipo, n: o.n, pct: o.pct, ejemplo: (o.ejemplos || [])[0] || '' })),
    alternativas: (c.alternativas || []).slice(0, 6),
    precio: c.precio || null,
  };
}

export function datosConsejo(c) {
  if (!c?.ronda_1?.votos) return null;
  const r2 = new Map((c.ronda_2?.votos || []).map((v) => [v.asesor, v]));
  return {
    tieneRonda2: Boolean(c.ronda_2?.votos?.length),
    media1: num(c.ronda_1.media, null),
    media2: num(c.ronda_2?.media, null),
    asesores: c.ronda_1.votos.map((v) => {
      const s = r2.get(v.asesor);
      return {
        asesor: v.asesor,
        nota1: num(v.nota, null),
        voto1: v.voto || '',
        razon1: v.razon || '',
        nota2: s ? num(s.nota, null) : null,
        voto2: s?.voto || '',
        razon2: s?.razon || s?.cambio || '',
      };
    }),
  };
}

export function datosPrecio(p) {
  if (!Array.isArray(p?.productos) || !p.productos.length) return null;
  const iva = tasa(p.iva, 0);
  const conIva = p.precios_con_iva ?? true;
  const productos = p.productos.map((x) => {
    const precio = num(x.precio, null);
    const coste = num(x.coste_unitario, null);
    const neto = precio == null ? null : conIva ? precio / (1 + iva) : precio;
    const margen = neto != null && coste != null ? neto - coste : null;
    return { nombre: x.nombre || 'Producto', precio, neto: redondear(neto, 2), coste, margen: redondear(margen, 2), margenPct: margen != null && neto ? redondear(margen / neto, 3) : null, mezcla: num(x.mezcla, null) };
  });
  const principal = [...productos].sort((a, b) => (b.mezcla ?? 0) - (a.mezcla ?? 0))[0];
  return { moneda: p.moneda || 'EUR', iva, conIva, productos, principal: principal?.nombre || null, precioPrincipal: principal?.precio ?? null };
}

// Informes que enseña el panel: las fases hechas y los anexos que existan.
export function listaInformesDe(a, archivos) {
  const lista = [];
  for (const f of a.fases) if (f.hecha) lista.push({ clave: f.id, titulo: f.nombre, numero: f.archivo.slice(0, 2), ruta: f.archivo });
  for (const x of ANEXOS) if (archivos[x.archivo] != null) lista.push({ clave: x.clave, titulo: x.titulo, numero: null, ruta: x.archivo });
  return lista;
}

// ---------- Versiones (revalidaciones) ----------
// Cada revalidación guarda la versión anterior en versiones/v<N>/ y apunta en versiones.json lo que
// se compara: nota, veredicto, nota por fase, cifras clave y bloqueantes.
export const RUTA_VERSIONES = 'versiones.json';
export const carpetaVersion = (n) => `versiones/v${n}/`;

export function resumenVersion(d) {
  if (!d) return null;
  const f = d.finanzas;
  const b = f?.escenarios?.base?.metricas || null;
  const c = d.clientes;
  const m = d.mercado;
  const n = (x) => num(x, null);
  return {
    nota: n(d.nota),
    veredicto: d.veredicto || null,
    veredictoFinal: Boolean(d.veredictoFinal),
    fases: Object.fromEntries((d.fases || []).filter((x) => x.hecha && x.id !== 'idea').map((x) => [x.id, { nota: n(x.nota), semaforo: x.semaforo || null }])),
    cifras: {
      moneda: f?.moneda || c?.moneda || 'EUR',
      unidad: f?.unidad || null,
      cuentas: f?.tipo || null,
      capital: n(f?.capital),
      inversion: n(b?.inversion),
      faltan: n(b?.faltanConColchon),
      equilibrioDia: n(b?.equilibrioDia),
      equilibrioMes: n(b?.equilibrioMes),
      mesPositivo: n(b?.mesPositivo),
      mesRecuperas: n(b?.mesRecuperas),
      saleBien: n(f?.probabilidad?.con_mes_positivo),
      fundado: f?.fundamentos ? Boolean(f.fundamentos.fundado) : null,
      compraRealista: n(c?.estimada),
      repetirian: n(c?.repetirian),
      entrevistas: n(c?.n),
      poblacion: n(m?.poblacion?.total),
      compradores12: n(m?.embudo?.compran?.[1]),
    },
    bloqueantes: (d.bloqueantes || []).map((x) => String(x?.texto ?? x ?? '').slice(0, 300)).filter(Boolean).slice(0, 12),
  };
}

// Lista de versiones para el panel. La última es la actual: sus cifras salen de los archivos de ahora.
export function datosVersiones(v, actual) {
  const lista = (Array.isArray(v?.versiones) ? v.versiones : []).filter((x) => x && Number.isFinite(Number(x.n)));
  if (!lista.length) return null;
  const versiones = lista
    .map((x) => ({
      n: Number(x.n),
      fecha: typeof x.fecha === 'string' ? x.fecha.slice(0, 10) : null,
      modo: x.modo === 'completo' ? 'completo' : x.modo === 'rapido' ? 'rapido' : null,
      cambios: x.cambios ? String(x.cambios).slice(0, 1500) : null,
      // El documento entero de los cambios (lo escrito y los archivos adjuntos) está en su archivo.
      archivoCambios: typeof x.archivo_cambios === 'string' ? x.archivo_cambios : null,
      caracteres: Number.isFinite(Number(x.caracteres)) ? Number(x.caracteres) : null,
      adjuntos: Array.isArray(x.adjuntos) ? x.adjuntos.filter((a) => a && typeof a.nombre === 'string').map((a) => ({ nombre: a.nombre.slice(0, 100), caracteres: Number(a.caracteres) || 0 })).slice(0, 20) : [],
      resumenCambios: x.resumen_cambios ? String(x.resumen_cambios).slice(0, 300) : null,
      rehechas: Array.isArray(x.rehechas) ? x.rehechas.filter((y) => typeof y === 'string') : null,
      archivos: typeof x.archivos === 'string' ? x.archivos : null,
      // Si la versión salió de un plan de mejora: la ronda y el camino elegido.
      mejora: x.mejora && typeof x.mejora === 'object' ? { ronda: Number(x.mejora.ronda) || null, rondas: Number(x.mejora.rondas) || null, camino: typeof x.mejora.camino === 'string' ? x.mejora.camino.slice(0, 120) : null, tipo: typeof x.mejora.tipo === 'string' ? x.mejora.tipo : null } : null,
      enMarcha: x.estado === 'en_marcha',
      resumen: x.resumen && typeof x.resumen === 'object' ? x.resumen : null,
    }))
    .sort((a, b) => a.n - b.n);
  versiones[versiones.length - 1].resumen = actual;
  return versiones;
}

// La mejora en curso o la última (mejora.json): objetivo, estado y el resultado de cada ronda.
export function datosMejora(m) {
  if (!m || !Array.isArray(m.historial)) return null;
  const rondas = m.historial
    .filter((x) => x && x.cadena === m.cadena)
    .map((x) => ({
      ronda: Number(x.ronda) || null,
      version: num(x.version, null),
      desde: num(x.desde, null),
      camino: typeof x.camino?.nombre === 'string' ? x.camino.nombre.slice(0, 120) : null,
      tipo: typeof x.camino?.tipo === 'string' ? x.camino.tipo : null,
      antes: num(x.antes, null),
      despues: num(x.despues, null),
      veredictoAntes: x.veredictoAntes || null,
      veredictoDespues: x.veredictoDespues || null,
      // Lo que dijo el taller: hasta dónde llega sobre el papel y lo que solo puede hacer el usuario.
      techo: num(x.techo, null),
      // La prueba con los simuladores: si se revalidó (algún camino mejoraba lo de ahora) y sus cifras.
      revalidada: x.revalidada !== false,
      prueba: x.prueba && typeof x.prueba === 'object' ? { actual: num(x.prueba.actual?.anio1, null), elegido: num(x.prueba.elegido?.anio1, null) } : null,
      probados: Array.isArray(x.caminos) ? x.caminos.filter((c) => c && typeof c.nombre === 'string').slice(0, 3).map((c) => ({ nombre: c.nombre.slice(0, 120), mejora: typeof c.mejora === 'boolean' ? c.mejora : null })) : [],
      tuParte: Array.isArray(x.tuParte) ? x.tuParte.filter((y) => y && typeof y.accion === 'string').slice(0, 6).map((y) => ({ accion: y.accion.slice(0, 300), coste: typeof y.coste === 'string' ? y.coste.slice(0, 80) : '', plazo: typeof y.plazo === 'string' ? y.plazo.slice(0, 80) : '', resultado: typeof y.resultado === 'string' ? y.resultado.slice(0, 240) : '' })) : [],
    }))
    .sort((a, b) => (a.ronda || 0) - (b.ronda || 0));
  if (!rondas.length) return null;
  return {
    cadena: typeof m.cadena === 'string' ? m.cadena : null,
    objetivo: num(m.objetivo, 4.5),
    rondasMax: Math.min(3, Math.max(1, Number(m.rondas) || 1)),
    camino: ['mejor', 'arreglar', 'simple'].includes(m.camino) ? m.camino : 'mejor',
    limites: typeof m.limites === 'string' ? m.limites.slice(0, 4000) : '',
    estado: ['en_marcha', 'conseguido', 'sin_llegar'].includes(m.estado) ? m.estado : 'en_marcha',
    motivo: ['estancada', 'techo', 'rondas', 'ninguno'].includes(m.motivo) ? m.motivo : null,
    mejor: m.mejor && Number.isFinite(Number(m.mejor.version)) ? { version: Number(m.mejor.version), nota: num(m.mejor.nota, null), veredicto: m.mejor.veredicto || null } : null,
    rondas,
  };
}

// Datos de un proyecto para el panel (sin el texto de los informes). null si aún no tiene nada.
export function datosProyectoDe(a, archivos) {
  if (!a.fases.some((f) => f.hecha) && !a.meta?.nombre) return null;
  const slug = a.slug;
  const n = calcularNota(a);
  const avisos = [];
  const final = a.fases.find((f) => f.id === 'veredicto');
  const idea = a.fases.find((f) => f.id === 'idea');
  const ficha = archivos['01-idea.md'] ? leerFrontmatter(archivos['01-idea.md']).datos || {} : {};
  const finJson = jsonDe(archivos, slug, 'finanzas-resultados.json', avisos);
  const mercadoJson = jsonDe(archivos, slug, 'mercado.json', avisos);
  const datos = {
    slug,
    nombre: a.nombre,
    tipo: ['fisico', 'online', 'mixto'].includes(ficha.tipo) ? ficha.tipo : null,
    modelo: ficha.modelo === 'suscripcion' ? 'suscripcion' : ficha.modelo ? 'venta' : null,
    actualizado: a.meta?.actualizado || null,
    nota: n.nota_final ?? n.nota,
    notaPonderada: n.nota,
    cobertura: n.cobertura,
    veredicto: n.veredicto_final || n.veredicto_sugerido,
    veredictoFinal: Boolean(n.veredicto_final),
    resumen: (final?.hecha && final.resumen) || idea?.resumen || '',
    siguiente: a.siguiente ? { skill: a.siguiente.skill, nombre: a.siguiente.nombre } : null,
    fases: a.fases.map((f) => ({ id: f.id, nombre: f.nombre, numero: f.archivo.slice(0, 2), skill: f.skill, peso: f.peso, hecha: f.hecha, nota: f.nota ?? null, semaforo: f.semaforo || null, resumen: f.resumen || '', bloqueantes: f.bloqueantes?.length || 0 })),
    bloqueantes: n.veredicto_final ? n.abiertos.map((texto) => ({ fase: 'veredicto', texto })) : n.bloqueantes,
    finanzas: datosFinanzas(finJson),
    numeros: datosNumeros(finJson, { slug, sup: jsonDe(archivos, slug, 'finanzas-supuestos.json', avisos), precio: jsonDe(archivos, slug, 'precio.json', avisos), ops: jsonDe(archivos, slug, 'operaciones.json', avisos), mkt: jsonDe(archivos, slug, 'marketing.json', avisos), mercado: mercadoJson, poblacion: jsonDe(archivos, slug, 'clientes/poblacion.json', avisos) }),
    clientes: datosClientes(jsonDe(archivos, slug, 'clientes/resultados.json', avisos)),
    consejo: datosConsejo(jsonDe(archivos, slug, 'consejo.json', avisos)),
    precio: datosPrecio(jsonDe(archivos, slug, 'precio.json', avisos)),
    mercado: datosMercado(mercadoJson),
    avisos,
  };
  const versiones = archivos[RUTA_VERSIONES] != null ? datosVersiones(jsonDe(archivos, slug, RUTA_VERSIONES, avisos), resumenVersion(datos)) : null;
  if (versiones) {
    datos.versiones = versiones;
    datos.version = versiones[versiones.length - 1].n;
  }
  const mejora = archivos['mejora.json'] != null ? datosMejora(jsonDe(archivos, slug, 'mejora.json', avisos)) : null;
  if (mejora) datos.mejora = mejora;
  // Una copia hecha para mejorar otro proyecto: de cuál sale (el original no se toca).
  const origen = archivos['origen.json'] != null ? jsonDe(archivos, slug, 'origen.json', avisos) : null;
  if (origen && typeof origen.slug === 'string') {
    datos.origen = {
      slug: origen.slug.slice(0, 120),
      nombre: typeof origen.nombre === 'string' ? origen.nombre.slice(0, 160) : origen.slug,
      version: num(origen.version, null),
      nota: num(origen.nota, null),
      veredicto: typeof origen.veredicto === 'string' ? origen.veredicto.slice(0, 40) : null,
      fecha: typeof origen.fecha === 'string' ? origen.fecha.slice(0, 10) : null,
      raiz: origen.raiz && typeof origen.raiz.slug === 'string' ? { slug: origen.raiz.slug.slice(0, 120), nombre: typeof origen.raiz.nombre === 'string' ? origen.raiz.nombre.slice(0, 160) : origen.raiz.slug } : null,
    };
  }
  // Las cifras de las cuentas que Finanzas no pudo comprobar en la web: el usuario puede dar las reales.
  const comp = archivos['comprobacion.json'] != null ? jsonDe(archivos, slug, 'comprobacion.json', avisos) : null;
  if (comp && Array.isArray(comp.registro)) {
    const por = comp.registro.filter((x) => x && x.estado !== 'comprobada');
    datos.comprobacion = {
      comprobadas: comp.registro.length - por.length,
      total: comp.registro.length,
      porVerificar: por.slice(0, 40).map((x) => ({ concepto: String(x.concepto || '').slice(0, 140), valor: num(x.antes, null), unidad: String(x.unidad || '').slice(0, 60), pedirA: x.pedirA ? String(x.pedirA).slice(0, 120) : null, porque: String(x.porque || '').slice(0, 160) })),
    };
  }
  return datos;
}

// Los documentos de la base de datos del panel para un proyecto: uno en "proyectos" (lo que dibuja
// el panel, con el índice de informes) y uno en "archivos" por cada archivo, con su texto.
// "a" es analizarArchivos(...) con el meta ya actualizado.
export function documentosNube(a, archivos) {
  const slug = a.slug;
  const panel = datosProyectoDe(a, archivos);
  if (!panel) return null;
  const lista = listaInformesDe(a, archivos);
  const rutasInforme = new Set(lista.map((i) => i.ruta));
  const informes = lista.map((i) => ({ clave: i.clave, titulo: i.titulo, numero: i.numero, ref: idArchivo(slug, i.ruta) }));
  const rutas = Object.keys(archivos).filter((r) => r !== 'proyecto.json').sort();
  return {
    proyecto: { ...panel, creado: a.meta?.creado || null, informes, sincronizado: hoy() },
    archivos: rutas.map((ruta) => ({ id: idArchivo(slug, ruta), cuerpo: { slug, ruta, tipo: rutasInforme.has(ruta) ? 'informe' : 'dato', contenido: String(archivos[ruta]) } })),
  };
}

// Atajo: de los archivos y el meta al documento del panel.
export function panelDesdeArchivos(slug, archivos, meta = {}) {
  return datosProyectoDe(analizarArchivos(slug, archivos, meta), archivos);
}
