// Los 11 departamentos de la oficina del panel: qué lee cada uno, qué le pide a Claude y qué
// archivos deja. Son los mismos archivos que escriben las skills de Claude Code, así que un
// proyecto hecho en la oficina se puede seguir desde el chat y al revés.
// Sin Node: se ejecuta en el navegador (panel publicado) y se puede probar con Node.
import { FASES, ErrorValidador, hoy, num, tasa, entero, redondear, dinero, numero, porcentaje, tablaMd, slugify, leerFrontmatter, escribirFrontmatter } from '../nucleo/util.mjs';
import { analizarArchivos, calcularNota, semaforoDesdeNota, normalizarSemaforo } from '../nucleo/estado.mjs';
import { crearMuestra, hashTexto, leerRespuestasDe, analizarRespuestas, precioSimulado, DECISIONES, ETIQUETA_ADOPCION, ETIQUETA_USO, FRECUENCIAS, OBJECIONES } from '../nucleo/clientes.mjs';
import { prepararModelo, informe as informeFinanzas, simular } from '../nucleo/finanzas.mjs';
import { datosPrecio } from '../nucleo/panel.mjs';
import { normalizarUrl as normalizarUrlNucleo, dominioDe as dominioDeNucleo, esAntigua, esOficial, anioDe, origenDe, esFundado, etiquetaOrigen, fechaEnTexto } from '../nucleo/fundamentos.mjs';
import { fraseMercado, prepararMercado, simularMercadoPoco, informeMercado } from '../nucleo/mercado.mjs';

// ---------- Los departamentos ----------

export const DEPARTAMENTOS = [
  { id: 'idea', sala: 'Recepción', personal: 'Recepción', que: 'Ficha de la idea', entradas: [] },
  { id: 'consejo', sala: 'Sala del consejo', personal: '5 asesores', que: 'Votación del consejo', entradas: ['idea'] },
  { id: 'competencia', sala: 'Espionaje', personal: 'El espía', que: 'Informe de competencia', entradas: ['idea', 'consejo'] },
  { id: 'clientes', sala: 'Sala de clientes', personal: 'Clientes simulados', que: 'Resultados de clientes', entradas: ['idea', 'competencia'] },
  { id: 'precio', sala: 'Precios', personal: 'Pricing', que: 'Precios y márgenes', entradas: ['idea', 'competencia', 'clientes'] },
  { id: 'marca', sala: 'Estudio de marca', personal: 'Marca', que: 'Marca y nombre', entradas: ['idea', 'competencia', 'clientes', 'precio'] },
  { id: 'marketing', sala: 'Marketing', personal: 'Marketing', que: 'Plan de marketing', entradas: ['idea', 'clientes', 'precio', 'marca'] },
  { id: 'operaciones', sala: 'Operaciones', personal: 'Operaciones', que: 'Inversión y costes fijos', entradas: ['idea', 'consejo', 'precio', 'marketing'] },
  { id: 'finanzas', sala: 'Finanzas', personal: 'Financiero', que: 'Cuentas en 3 escenarios', entradas: ['idea', 'clientes', 'precio', 'marketing', 'operaciones'] },
  { id: 'lanzamiento', sala: 'Lanzamiento', personal: 'Lanzamiento', que: 'Prueba y plan de apertura', entradas: ['idea', 'clientes', 'marketing', 'operaciones', 'finanzas'] },
  { id: 'veredicto', sala: 'Dirección', personal: 'Dirección', que: 'Veredicto final', entradas: ['idea', 'consejo', 'competencia', 'clientes', 'precio', 'marca', 'marketing', 'operaciones', 'finanzas', 'lanzamiento'] },
].map((d) => ({ ...d, ...FASES.find((f) => f.id === d.id) }));

export const departamento = (id) => DEPARTAMENTOS.find((d) => d.id === id);

// ---------- Texto común ----------

// Departamentos que investigan en la web cuando la oficina tiene internet.
export const INVESTIGAN = ['competencia', 'clientes', 'precio', 'marca', 'marketing', 'operaciones', 'finanzas'];
// Los que tienen que llegar a un mínimo de fuentes para que el veredicto pueda ser "adelante".
export const VERIFICAN = ['competencia', 'operaciones'];

// Tipo de negocio de la ficha: físico (local, puesto o servicio en persona), online (sin tienda
// física) o mixto (las dos cosas).
export const TIPOS = { fisico: 'Físico (local o servicio en persona)', online: 'Online (sin tienda física)', mixto: 'Mixto (físico y online)' };
export function tipoDe(p) {
  const t = String(p?.ficha?.tipo || '').toLowerCase();
  return t === 'online' || t === 'mixto' ? t : 'fisico';
}
const conLocal = (p) => tipoDe(p) !== 'online';
const conOnline = (p) => tipoDe(p) !== 'fisico';
export const esSuscripcion = (p) => String(p?.ficha?.modelo || '').toLowerCase() === 'suscripcion';

const REGLA_SIN_WEB = `2. En esta oficina no hay internet. Usa conocimiento general fiable. Nunca inventes negocios concretos, personas, precios exactos de terceros, reseñas ni normas con número de artículo. Lo que dependa de datos actuales o locales (competidores concretos, precios de mercado, alquileres, comisiones, normativa, población) va marcado [POR VERIFICAR]; tus estimaciones, [SUPUESTO]; lo que sale de los clientes simulados, [SIMULADO]. Solo puedes nombrar cadenas o marcas muy conocidas, y también con [POR VERIFICAR]. En los datos (JSON), la "fuente" de lo que no has podido comprobar es "[SUPUESTO] ...".`;
const REGLA_INVESTIGA = () => `2. Tienes internet: las herramientas buscar_en_la_web y leer_paginas. Úsalas para comprobar los datos reales de esta idea (competidores con nombre, precios, reseñas, normativa oficial, alquileres, comisiones, población, si un nombre está cogido). Cita cada dato real con su enlace en Markdown, [texto](url), y usa solo enlaces que te hayan devuelto las herramientas. Lo que no encuentres, márcalo [POR VERIFICAR]; tus estimaciones, [SUPUESTO]; lo de los clientes simulados, [SIMULADO]. Nunca inventes negocios, personas, precios, reseñas ni normas.
   Datos actuales: hoy es ${hoy()}. Pon el año (${hoy().slice(0, 4)}) en las búsquedas de precios, alquileres, sueldos, comisiones y población, y abre con leer_paginas las páginas de las que saques cifras (se leen en directo). Di de qué fecha es cada dato. Lo de hace más de 2 años no vale como prueba de precios, costes ni competencia (puede haber cambiado o cerrado): busca uno actual o márcalo [ANTIGUO]. Las leyes de boletines oficiales valen si siguen vigentes.`;
const REGLA_USA_FUENTES = `2. Tú no buscas en internet: usa los datos con fuente que te pasan los demás departamentos (cítalos con su enlace) y marca lo demás como [SUPUESTO] o [POR VERIFICAR]; lo de los clientes simulados, [SIMULADO]. Nunca inventes negocios, personas, precios, reseñas ni normas.`;
// Cada cifra que va a las cuentas dice de dónde sale.
const REGLA_FUENTE = `7. Cada cifra que pongas en los datos (JSON) lleva su "fuente": el enlace de donde sale; si la calculas, "cálculo: ..." con la fórmula y los enlaces de sus datos; si la ha dado el usuario, "usuario: ..."; si la eliges tú o el usuario, "decisión: ..."; y si no hay base, "[SUPUESTO] ..." con el porqué. Sin fuente, una cifra no cuenta como comprobada. Un cálculo sin enlaces solo vale si sus datos los ha dado el usuario; si no, cada dato del cálculo lleva su enlace. "decisión:" es solo para lo que elige el usuario (su sueldo, su horario, su presupuesto), nunca para precios o costes de terceros. Antes de las cuentas, Finanzas buscará en la web, una a una, las cifras que no tengan una fuente actual comprobada: lo que no aparezca quedará [POR VERIFICAR].`;

function reglas(p, depId) {
  const regla2 = !p.web ? REGLA_SIN_WEB : INVESTIGAN.includes(depId) ? REGLA_INVESTIGA() : REGLA_USA_FUENTES;
  const conFuente = ['clientes', 'precio', 'marketing', 'operaciones', 'finanzas'].includes(depId);
  return REGLAS.replace('{{REGLA_2}}', regla2).replace('{{REGLA_7}}', conFuente ? `\n${REGLA_FUENTE}` : '');
}

const REGLAS = `Reglas de la oficina:
1. Busca por qué no funcionaría. El objetivo es encontrar el problema antes de que cueste dinero. No animes por animar ni suavices las malas noticias; di también qué lo arreglaría.
{{REGLA_2}}
3. Las cuentas las hace la calculadora de la oficina: usa las cifras que te damos y no sumes totales de cabeza. Donde el formato pida un marcador como {{ASI}}, escríbelo tal cual en su propia línea: la oficina pone ahí la tabla calculada.
4. Adapta todo al lugar de la idea: país, ciudad, moneda, impuestos y normativa.
5. No es asesoría profesional: señala lo que debe confirmar un gestor, un abogado o el ayuntamiento.
6. Español claro, frases cortas, cifras con unidad y moneda.{{REGLA_7}}

Escala de notas: 5 excelente · 4 bueno, con riesgos manejables · 3 dudoso, depende de cambios · 2 débil, con problemas serios · 1 muy malo · 0 inviable o ilegal. Semáforo: verde (3,5 o más) · amarillo (2,5 a 3,4) · rojo (menos de 2,5).
Bloqueante: algo que impide abrir o lanzar tal como está planteado (un permiso imposible, un nombre registrado por otro del sector, un dinero que no llega). Un riesgo normal no es un bloqueante.`;

function formatoRespuesta(titulo, palabras, json) {
  return `Formato de tu respuesta:
1. Primero el informe en Markdown. Empieza por "# ${titulo}" y la conclusión en 2-3 frases. Sin bloque --- de cabecera (lo pone la oficina). Unas ${palabras} palabras como mucho.
2. Al final, un único bloque \`\`\`json con este contenido, y nada después:
${json}`;
}

const JSON_BASE = `"nota": 3.2,                // de 0 a 5, con un decimal
  "semaforo": "amarillo",     // verde, amarillo o rojo
  "bloqueantes": [],          // textos cortos; [] si no hay
  "resumen": "La conclusión en una frase."`;

// ---------- Contexto: lo que le llega a cada departamento ----------

export function cuerpoDe(texto) {
  return texto == null ? '' : leerFrontmatter(texto).cuerpo.trim();
}

export function recortarTexto(texto, max) {
  const t = String(texto || '').trim();
  if (t.length <= max) return t;
  const corte = t.lastIndexOf('\n', max);
  return `${t.slice(0, corte > max * 0.6 ? corte : max).trim()}\n\n[…recortado]`;
}

function lugarDe(p) {
  if (!p.ficha) return '';
  if (tipoDe(p) === 'online') return p.ficha.mercado || [p.ficha.pais, 'online'].filter(Boolean).join(', ');
  return [p.ficha.ciudad, p.ficha.pais].filter(Boolean).join(', ');
}

function tipoTexto(p) {
  return `${TIPOS[tipoDe(p)]}${esSuscripcion(p) ? ', con suscripción' : ''}`;
}

// Resumen de una línea de cada fase hecha (nota, semáforo, resumen y bloqueantes).
function resumenFases(p, excepto = []) {
  const a = analizarArchivos(p.slug, p.archivos, p.meta);
  const lineas = a.fases
    .filter((f) => f.hecha && f.id !== 'idea' && !excepto.includes(f.id))
    .map((f) => `- ${f.nombre}${f.nota != null ? ` (${numero(f.nota, 1)}/5, ${f.semaforo})` : ''}: ${f.resumen}${f.bloqueantes.length ? ` Bloqueantes: ${f.bloqueantes.join('; ')}.` : ''}`);
  return lineas.length ? lineas.join('\n') : '(ninguno todavía)';
}

function contexto(p, ids, max = 5000) {
  const partes = [];
  partes.push(`## La idea (ficha de recepción)\n\n${recortarTexto(cuerpoDe(p.archivos['01-idea.md']), 6000)}`);
  const notas = cuerpoDe(p.archivos['notas.md']).split('\n').filter((l) => l.startsWith('- ')).join('\n');
  if (notas) partes.push(`## Notas del usuario\n\n${notas}`);
  const otros = ids.filter((id) => id !== 'idea');
  if (otros.length) partes.push(`## Lo que han concluido los demás departamentos\n\n${resumenFases(p)}`);
  for (const id of otros) {
    const d = departamento(id);
    const texto = p.archivos[d.archivo];
    if (texto) partes.push(`## Informe de ${d.sala}\n\n${recortarTexto(cuerpoDe(texto), max)}`);
  }
  return partes.join('\n\n');
}

// informe: false en las llamadas que solo devuelven datos (sin informe que escribir).
function encabezado(dep, p, { informe = true } = {}) {
  return `Eres el departamento de ${dep.sala} de una oficina que valida ideas de negocio antes de gastar dinero. Proyecto: "${p.nombre}"${lugarDe(p) ? ` (${lugarDe(p)})` : ''}. Tipo de negocio: ${tipoTexto(p)}${p.ficha?.mercado ? `; mercado: ${p.ficha.mercado}` : ''}. Fecha: ${hoy()}.

${reglas(p, dep.id)}${bloqueEntrada(dep, p)}${bloqueRevalidacion(dep, p, informe)}`;
}

// En una revalidación, el documento del principio va en corto (los cambios van en su bloque).
export const DOC_ORIGINAL = 12000;
const docDe = (p, texto) => p.documento || { texto: String(texto || ''), caracteres: String(texto || '').length, adjuntos: [], escrito: true };

// Lo que pasó el usuario al pedir la validación (su texto y sus archivos), para cada departamento.
function bloqueEntrada(dep, p) {
  if (dep.id === 'idea') return '';
  if (p.revalidacion) {
    const b = p.original ? bloqueDocumento(dep, p.original, { titulo: 'El proyecto que pasó el usuario al principio', max: DOC_ORIGINAL }) : '';
    return b ? `\n\n${b}` : '';
  }
  const b = p.documento ? bloqueDocumento(dep, p.documento, { titulo: 'Lo que ha pasado el usuario' }) : '';
  return b ? `\n\n${b}\n\nLa ficha de recepción lo resume; aquí está todo. Úsalo y, si algo contradice a la ficha, manda lo que dice el usuario.` : '';
}

// En una revalidación, cada departamento que rehace su trabajo sabe qué ha cambiado, por qué le
// afecta y qué dijo en la versión anterior, y explica qué cambia respecto a ella.
function bloqueRevalidacion(dep, p, informe) {
  const rv = p.revalidacion;
  if (!rv || dep.id === 'idea') return '';
  const antes = rv.antes || {};
  const anterior = informe ? rv.anteriores?.[dep.archivo] : null;
  const motivo = rv.motivos?.[dep.id];
  const bloq = (antes.bloqueantes || []).slice(0, 8);
  const partes = [
    `## Revalidación: versión ${rv.version}`,
    rv.mejora
      ? `Este proyecto ya se validó (versión ${rv.desde}: ${antes.veredicto || 'sin veredicto'}, ${antes.nota != null ? `${numero(antes.nota, 1)}/5` : 'sin nota'}). Ahora el usuario quiere probar un plan de mejora que ha propuesto Dirección. Es una propuesta, no un dato: evalúala con el mismo rigor que lo demás y, si algo no se sostiene (un precio que nadie paga, un coste que no cuadra, una norma que lo impide), dilo y puntúa lo que hay.`
      : `Este proyecto ya se validó (versión ${rv.desde}: ${antes.veredicto || 'sin veredicto'}, ${antes.nota != null ? `${numero(antes.nota, 1)}/5` : 'sin nota'}). Después, el usuario ha cambiado cosas:`,
    bloqueDocumento(dep, docDe(p, rv.cambios), { titulo: rv.mejora ? 'Los cambios del plan de mejora' : 'Lo que ha cambiado el usuario', nivel: 3 }),
  ];
  if (motivo) partes.push(`Te toca rehacer tu parte porque: ${motivo}`);
  if (bloq.length) partes.push(`Lo que bloqueaba la versión ${rv.desde}:\n${bloq.map((b) => `- ${b}`).join('\n')}`);
  partes.push(`Rehaz tu trabajo con los cambios y con el mismo rigor que la primera vez: si un cambio no arregla un problema, dilo; si crea uno nuevo, también. Mantén lo que siga valiendo; las fuentes de tu informe anterior que sigan siendo actuales puedes citarlas otra vez sin volver a buscarlas.${informe ? ` Antes de "## Fuentes", añade "## Qué cambia respecto a la versión ${rv.desde}": lo que mejora, lo que empeora y lo que sigue igual, con cifras.` : ''}`);
  if (anterior) partes.push(`Tu informe de la versión ${rv.desde}:\n"""\n${recortarTexto(cuerpoDe(anterior), 6000)}\n"""`);
  return `\n\n${partes.join('\n\n')}`;
}

// Qué investiga cada departamento cuando hay internet, según el tipo de negocio (sale de las guías
// de Claude Code).
const INVESTIGAR = {
  competencia: {
    fisico: 'competidores directos en esa zona ("<producto> <barrio o ciudad>", Google Maps, reseñas, directorios, apps de reparto), las alternativas que usa hoy el cliente, referentes que funcionan o que cerraron y por qué, el nombre de la ficha (si lo usa otro negocio del sector) y datos del mercado.',
    online: 'competidores directos que venden lo mismo online en ese país o idioma: webs y tiendas online, apps (App Store, Google Play), marketplaces (Amazon, Etsy, Bol.com...), software parecido (G2, Capterra) y quien lo ofrece gratis; con precio, valoraciones y número de reseñas (Trustpilot, tiendas de apps), envío y devoluciones; las alternativas que usa hoy el cliente; si el nombre lo usa otra marca del sector; y datos del tamaño del mercado.',
    comun: 'Lee las páginas de las que saques precios o reseñas: un fragmento de búsqueda no es una fuente.',
  },
  clientes: {
    fisico: 'cuánta gente hay de verdad en el mercado de esta idea: población de la zona por edades y hogares (padrón municipal o del distrito, estadística oficial: INE, CBS, Eurostat...) y quién más pasa por allí (trabajadores, estudiantes, turistas), con su fuente.',
    online: 'cuánta gente hay de verdad en el mercado de esta idea en esos países: población por edad (INE, CBS, Eurostat), qué parte compra online o usa este tipo de servicio (Eurostat, ONTSI, CBS, estudios del sector) y qué parte compra la categoría, con su fuente.',
    comun: 'De esos datos salen el total del mercado y el peso de cada grupo de personas.',
  },
  precio: {
    fisico: 'precios reales de proveedor o mayorista para las partidas grandes del coste, el impuesto de venta oficial de esta actividad en este país y, si el espía no los encontró, precios actuales de la competencia.',
    online: 'precios reales de proveedor, fabricación o mayorista para el coste del producto; tarifas actuales de envío por paquete (Correos, SEUR, PostNL, DHL...) si el envío corre de tu cuenta; comisiones de pago (Stripe, PayPal...) y de marketplace si vendes ahí; el impuesto de venta oficial (y el IVA del país del comprador en las ventas a distancia en la UE); y, si el espía no los encontró, los precios de la competencia online.',
  },
  marca: {
    fisico: 'para cada finalista y para el nombre de la ficha: busca el nombre junto al sector y la ciudad (las búsquedas no admiten comillas); intenta leer https://<nombre>.com y el dominio del país (si carga una web, está cogido); y la oficina de marcas del país y EUIPO o TMview si sus páginas se pueden leer (si no, deja el enlace para comprobarlo a mano, con la clase de Niza).',
    online: 'para cada finalista y para el nombre de la ficha: busca el nombre junto al sector (las búsquedas no admiten comillas); intenta leer https://<nombre>.com y el dominio del país (si carga una web, está cogido); el nombre en Instagram y TikTok y, si es una app, en App Store y Google Play; y la oficina de marcas del país, EUIPO o TMview (si no se pueden leer, deja el enlace para comprobarlo a mano, con la clase de Niza).',
  },
  marketing: {
    fisico: 'comisiones actuales de apps de reparto o marketplaces en este país, precios de publicidad local, cuánta gente pasa por la calle o la zona si hay datos (aforos, estudios de paso) y mercados, ferias o eventos de la zona con sus fechas.',
    online: 'coste por mil impresiones (CPM) y por clic (CPC) actuales de anuncios en Meta, Google y TikTok en ese país y sector, tasa de conversión media de tiendas online o apps del sector, volumen de búsquedas si aparece, comisiones de marketplaces y precios de colaboraciones con creadores o newsletters del nicho.',
  },
  operaciones: {
    fisico: 'en fuentes oficiales (ayuntamiento, comunidad, agencia tributaria, seguridad social, sanidad): licencia o comunicación de actividad y si el uso está permitido, requisitos técnicos del local, sanidad y formación obligatoria; el alquiler de mercado en la zona; precios de obra y equipamiento; y el coste para la empresa de un empleado (cotizaciones actuales).',
    online: 'en fuentes oficiales: alta como autónomo o empresa en ese país; obligaciones de la venta online (protección de datos RGPD/AVG, cookies, aviso legal, condiciones, desistimiento de 14 días, garantías); el IVA de las ventas a distancia en la UE (ventanilla única OSS) y, si se importa, aduanas; y precios actuales de la plataforma (Shopify, WooCommerce, alojamiento, dominio, herramientas), del almacén o la logística externa y del envío; y el coste para la empresa de un empleado si hace falta.',
    comun: 'Lo que no encuentres en una fuente oficial: "VERIFICAR con un gestor o un abogado" (o con el ayuntamiento, si es del local).',
  },
  finanzas: {
    todos: 'solo lo que falte y no hayan encontrado los demás departamentos: cuántos clientes habituales dejan de comprar al mes o, en suscripciones, la tasa de bajas mensual típica del sector (churn); el interés actual de los préstamos a pequeños negocios si hay financiación; y cualquier coste fijo o inversión de los datos que no tenga fuente.',
  },
};

function queInvestigar(p, depId) {
  const x = INVESTIGAR[depId];
  if (!x) return '';
  if (x.todos) return x.todos;
  const t = tipoDe(p);
  const partes = t === 'mixto' ? [`Del local: ${x.fisico}`, `De la parte online: ${x.online}`] : [x[t] || x.fisico];
  if (x.comun) partes.push(x.comun);
  return partes.join(' ');
}

function investigacion(p, depId) {
  if (!p.web || !INVESTIGAR[depId]) return '';
  // En modo completo se investiga más a fondo.
  const llamadas = p.modo === 'completo' ? 6 : 4;
  return `Investiga primero con las herramientas (como mucho ${llamadas} llamadas: 2-3 consultas cortas por búsqueda, en el idioma del lugar, y hasta 5 páginas por lectura): ${queInvestigar(p, depId)} Cada cifra que vayas a usar (precio, coste, tarifa, comisión, sueldo, alquiler, tasa) tiene que salir de una página de estas búsquedas, con su fecha; la que no encuentres, escríbela [POR VERIFICAR], nunca la inventes.
No escribas nada antes de terminar de investigar: tu respuesta empieza por "# ". Al final del informe, "## Fuentes" con los enlaces que has usado y la fecha de cada dato.

`;
}

// ---------- Lectura de la respuesta de Claude ----------

// Separa el informe (Markdown) del bloque ```json final. Tolera que falte la etiqueta "json",
// comentarios // en el JSON y comas finales.
export function separarRespuesta(texto) {
  const t = String(texto || '');
  const vallas = [...t.matchAll(/```[ \t]*(json|JSON)?[ \t]*\r?\n([\s\S]*?)\r?\n?[ \t]*```/g)];
  let elegido = null;
  for (let i = vallas.length - 1; i >= 0; i--) {
    const contenido = vallas[i][2].trim();
    if (contenido.startsWith('{') || contenido.startsWith('[')) {
      elegido = vallas[i];
      break;
    }
  }
  let informe = elegido ? t.slice(0, elegido.index) : t;
  informe = informe.replace(/^\s*```(?:markdown|md)?\s*\n/, '').replace(/\n```\s*$/, '').trim();
  let datos = null;
  let error = null;
  const crudo = elegido ? elegido[2] : (t.match(/\{[\s\S]*\}\s*$/) || [null])[0];
  if (crudo) {
    try {
      datos = JSON.parse(limpiarJson(crudo));
    } catch (e) {
      error = e.message;
    }
  } else error = 'no hay bloque JSON';
  return { informe, datos, error, crudo };
}

export function limpiarJson(texto) {
  let fuera = '';
  let enCadena = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (enCadena) {
      fuera += c;
      if (c === '\\') fuera += texto[++i] ?? '';
      else if (c === '"') enCadena = false;
      continue;
    }
    if (c === '"') {
      enCadena = true;
      fuera += c;
    } else if (c === '/' && texto[i + 1] === '/') {
      while (i < texto.length && texto[i] !== '\n') i++;
      fuera += '\n';
    } else fuera += c;
  }
  return fuera.replace(/,(\s*[}\]])/g, '$1').trim();
}

// Comprueba lo común (nota, semáforo, bloqueantes, resumen) y pone valores por defecto razonables.
function normalizarComun(datos, { conNota = true } = {}) {
  const d = datos && typeof datos === 'object' ? datos : {};
  let nota = num(d.nota, null);
  if (nota != null) nota = Math.min(5, Math.max(0, redondear(nota, 1)));
  const semaforo = normalizarSemaforo(d.semaforo) || semaforoDesdeNota(nota);
  const bloqueantes = (Array.isArray(d.bloqueantes) ? d.bloqueantes : d.bloqueantes ? [d.bloqueantes] : []).map((x) => String(x).trim()).filter(Boolean);
  const resumen = String(d.resumen || '').replace(/\s+/g, ' ').trim();
  if (conNota && nota == null) throw new ErrorValidador('La respuesta no trae "nota".');
  if (!resumen) throw new ErrorValidador('La respuesta no trae "resumen".');
  return { nota, semaforo, bloqueantes, resumen };
}

// Si Claude se olvida de un marcador, la tabla va al final con su título.
const TITULO_SI_FALTA = {
  RESULTADO: 'Resultado',
  TABLA_VOTOS: 'Votos',
  RESULTADOS: 'Resultados',
  MERCADO_REAL: 'El mercado',
  TABLA_PRECIOS: 'Precios y márgenes',
  PRECIO_SIMULADO: 'Lo que aceptan los clientes',
  TABLA_INVERSION: 'Inversión inicial',
  TABLA_FIJOS: 'Costes fijos al mes',
  CIFRAS_CLAVE: 'Las cifras clave',
  ESCENARIOS: 'Escenarios',
  SENSIBILIDAD: 'Sensibilidad',
  PALANCAS: 'Cómo mejorar las cuentas',
  NUMEROS: 'Los números que importan',
  MERCADO: 'El mercado simulado',
  PROBABLE: 'Qué es probable',
  FUNDAMENTOS: 'De dónde sale cada número',
  VERIFICACION: 'Qué está comprobado',
  CONSEJO: 'El consejo vuelve a votar',
  NOTAS_FASES: 'Nota por fase',
};

// Dónde acaba la sección "## <titulo>" del informe (-1 si no la hay).
function finDeSeccion(cuerpo, titulo) {
  const esc = titulo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = new RegExp(`^##\\s+${esc}\\s*$`, 'im').exec(cuerpo);
  if (!m) return -1;
  const desde = m.index + m[0].length;
  const siguiente = cuerpo.slice(desde).search(/^#{1,2}\s/m);
  return siguiente < 0 ? cuerpo.length : desde + siguiente;
}

// Monta el archivo de la fase: cabecera + informe, con los marcadores sustituidos.
function componerInforme(dep, p, comun, informe, marcadores = {}, extra = {}) {
  let cuerpo = String(informe || '').trim();
  // Lo que Claude escriba antes del título (mientras investiga) no es parte del informe.
  const titulo = cuerpo.search(/^#\s/m);
  if (titulo > 0) cuerpo = cuerpo.slice(titulo);
  if (!/^#\s/m.test(cuerpo.split('\n')[0] || '')) cuerpo = `# ${dep.sala}\n\n${cuerpo}`;
  for (const [clave, valor] of Object.entries(marcadores)) {
    const re = new RegExp(`\\{\\{\\s*${clave}\\s*\\}\\}`, 'g');
    if (re.test(cuerpo)) cuerpo = cuerpo.replace(re, () => valor);
    else if (valor) {
      // Si Claude ya escribió esa sección sin el marcador, la tabla va dentro de ella (no se repite el título).
      const seccion = TITULO_SI_FALTA[clave];
      const fin = seccion ? finDeSeccion(cuerpo, seccion) : -1;
      if (fin >= 0) cuerpo = `${cuerpo.slice(0, fin).replace(/\s+$/, '')}\n\n${valor}${fin < cuerpo.length ? `\n\n${cuerpo.slice(fin).replace(/^\s+/, '')}` : ''}`;
      else cuerpo += `\n\n${seccion ? `## ${seccion}\n\n` : ''}${valor}`;
    }
  }
  cuerpo = cuerpo.replace(/\{\{\s*[A-Z_]+\s*\}\}/g, '');
  // Solo valen los enlaces que ha visto la oficina en la web (en esta validación o ya comprobados en
  // informes anteriores): cualquier otro, aunque parezca real, se marca como no comprobado.
  const vistas = p.fuentes?.[dep.id];
  cuerpo = marcarEnlaces(cuerpo, vistas, enlacesComprobados(p));
  if (vistas && vistas.size) {
    const usadas = [...vistas.values()].filter((f) => f.leida || f.citada).slice(0, 30);
    const cuando = (f) => [f.fecha ? `${esAntigua(f.fecha) && !esOficial(f.url) ? 'antigua, ' : ''}del ${f.fecha}` : 'sin fecha', f.leida ? 'leída en directo' : 'vista en el buscador'].join(' · ');
    if (usadas.length) cuerpo += `\n\n## Fuentes consultadas en la web\n\nComprobadas por la oficina el ${hoy()}.\n\n${usadas.map((f) => `- [${String(f.titulo || dominioDe(f.url)).replace(/[[\]]/g, '')}](${f.url}) · ${cuando(f)}`).join('\n')}`;
  }
  const cabecera = escribirFrontmatter({
    fase: dep.id,
    proyecto: p.slug,
    fecha: hoy(),
    ...(dep.id === 'idea' ? {} : { nota: comun.nota, semaforo: comun.semaforo }),
    ...extra,
    bloqueantes: comun.bloqueantes,
    resumen: comun.resumen,
  });
  return `${cabecera}${cuerpo}\n`;
}

const lista = (x) => (Array.isArray(x) ? x : []);

// ---------- Fuentes de la web ----------

// La misma página con http o https, con o sin "www." y con o sin barra final cuenta como una.
export const normalizarUrl = normalizarUrlNucleo;
export const dominioDe = dominioDeNucleo;

// Recorta un texto para que no pase de cierto tamaño en bytes (UTF-8).
export function ajustarBytes(texto, maxBytes) {
  const t = String(texto ?? '');
  const bytes = (s) => new TextEncoder().encode(s).length;
  if (bytes(t) <= maxBytes) return t;
  let s = t.slice(0, maxBytes);
  while (s && bytes(s) > maxBytes - 20) s = s.slice(0, Math.floor(s.length * 0.9));
  return `${s}… [recortado]`;
}

const MARCA_NO_COMPROBADO = '*(enlace no comprobado)*';
const marcaAntigua = (fecha) => `*(fuente de ${anioDe(fecha) || fecha}: puede estar desactualizada)*`;
// Detrás de un enlace puede ir una de las dos marcas de la oficina.
const MARCAS = '(\\s*\\*\\((?:enlace no comprobado|fuente de \\d{4}: puede estar desactualizada)\\)\\*)?';
const RE_ENLACE_MD = new RegExp(`\\[[^\\]]*\\]\\((https?:\\/\\/[^)\\s]+)\\)${MARCAS}`, 'g');
const RE_URL_SUELTA = /https?:\/\/[^\s<>()[\]"'«»“”*`|]+/;
// Una URL suelta o entre <>, con la marca detrás si ya la tiene.
const reSuelta = () => new RegExp(`(<)?(${RE_URL_SUELTA.source})(>)?${MARCAS}`, 'g');

// Recorre un texto separando los enlaces [texto](url) del resto (donde puede haber URLs sueltas).
function porTrozos(texto, enEnlace, fuera) {
  let salida = '';
  let ultimo = 0;
  for (const m of texto.matchAll(RE_ENLACE_MD)) {
    salida += fuera(texto.slice(ultimo, m.index)) + enEnlace(m[0], m[1], m[2] || '');
    ultimo = m.index + m[0].length;
  }
  return salida + fuera(texto.slice(ultimo));
}

function separarPuntuacion(url) {
  const m = url.match(/[.,;:!?]+$/);
  return m ? [url.slice(0, -m[0].length), m[0]] : [url, ''];
}

// Todas las páginas que la oficina sabe que existen, con su fecha si se conoce: las que han
// devuelto las herramientas en esta ejecución y las que ya estaban comprobadas en los informes que
// investigan (de antes o del chat). Map(url normalizada → { fecha }).
export function enlacesComprobados(p) {
  const claves = new Map();
  for (const id of INVESTIGAN) {
    const t = p.archivos?.[departamento(id).archivo];
    if (t) for (const k of enlacesConFuente(t)) claves.set(k, { fecha: null });
    // En una revalidación también valen las fuentes que ese departamento comprobó en la versión anterior.
    const antes = p.revalidacion?.anteriores?.[departamento(id).archivo];
    if (antes) for (const k of enlacesConFuente(antes, { sinAntiguas: true })) if (!claves.has(k)) claves.set(k, { fecha: null });
  }
  for (const vistas of Object.values(p.fuentes || {})) for (const [k, f] of vistas) claves.set(k, { fecha: f.fecha || null });
  return claves;
}

// Marca los enlaces (también las URLs sueltas) que no salieron de la web, y los que salieron pero son
// de hace más de 2 años; apunta los citados.
function marcarEnlaces(texto, vistas, conocidas) {
  const marcar = (url) => {
    const k = normalizarUrl(url);
    if (!k) return ` ${MARCA_NO_COMPROBADO}`;
    const f = vistas?.get(k);
    if (f) f.citada = true;
    const info = f || conocidas.get(k);
    if (!info) return ` ${MARCA_NO_COMPROBADO}`;
    return info.fecha && esAntigua(info.fecha) && !esOficial(url) ? ` ${marcaAntigua(info.fecha)}` : '';
  };
  return porTrozos(
    texto,
    (enlace, url, marca) => (marca ? enlace : `${enlace}${marcar(url)}`),
    (resto) =>
      resto.replace(reSuelta(), (todo, abre, suelta, cierra, marca) => {
        if (marca) return todo;
        if (abre && cierra) return `${todo}${marcar(suelta)}`;
        const [url, puntuacion] = separarPuntuacion(suelta);
        return `${abre || ''}${url}${marcar(url)}${puntuacion}${cierra || ''}`;
      }),
  );
}

// Las páginas con fuente que cita un informe: enlaces sin la marca de no comprobado (y, con
// sinAntiguas, sin la de desactualizada), sin contar la lista de páginas que añade la oficina al final.
function enlacesConFuente(texto, { sinAntiguas = false } = {}) {
  const cuerpo = String(texto || '').split(/\n## Fuentes consultadas en la web\b/)[0];
  const claves = new Set();
  const vale = (marca) => !marca || (!/no comprobado/.test(marca) && !sinAntiguas);
  const anotar = (url) => {
    const k = normalizarUrl(separarPuntuacion(url)[0]);
    if (k) claves.add(k);
  };
  porTrozos(
    cuerpo,
    (enlace, url, marca) => {
      if (vale(marca)) anotar(url);
      return '';
    },
    (resto) => {
      for (const m of resto.matchAll(reSuelta())) if (vale(m[4])) anotar(m[2]);
      return '';
    },
  );
  return claves;
}

// Cuántas fuentes distintas cita un informe (los enlaces marcados como no comprobados no cuentan).
export function contarFuentes(texto, opciones = {}) {
  return enlacesConFuente(texto, opciones).size;
}

// Fuentes distintas que hacen falta para dar por comprobadas la competencia y la normativa.
export const MINIMO_FUENTES = { competencia: 3, operaciones: 2 };

// Qué está comprobado: enlaces con fuente por departamento que investiga (las fuentes antiguas no
// cuentan, salvo en normativa, donde una ley vigente vale) y si las cuentas tienen fundamento.
export function verificacion(p) {
  const por = {};
  for (const id of INVESTIGAN) {
    const t = p.archivos[departamento(id).archivo];
    por[id] = t == null ? null : contarFuentes(t, { sinAntiguas: id !== 'operaciones' });
  }
  let cuentas = null;
  try {
    cuentas = p.archivos['finanzas-resultados.json'] ? JSON.parse(p.archivos['finanzas-resultados.json']).fundamentos || null : null;
  } catch {
    cuentas = null;
  }
  const fuentesOk = Object.entries(MINIMO_FUENTES).every(([id, min]) => (por[id] ?? 0) >= min);
  const cuentasOk = Boolean(cuentas?.fundado);
  return { por, cuentas, fuentesOk, cuentasOk, verificado: fuentesOk && cuentasOk };
}

const texto = (x, max = 400) => String(x ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

// ---------- 1. Recepción: la ficha de la idea ----------

export function promptPreguntas(p, entrada) {
  return `Eres la recepción de una oficina que valida ideas de negocio. Lee lo que ha escrito el usuario y decide si falta algún dato crítico.

Lo que ha pasado (${describirDocumento(docDe(p, entrada.idea))}):
${documentoParaRecepcion(docDe(p, entrada.idea))}
${datosFormulario(entrada)}

Datos críticos: si es un negocio físico (local, puesto o servicio en persona), online (sin tienda física) o las dos cosas; dónde (si es físico: país, ciudad y barrio; si es online: países e idioma en los que vendería); el dinero propio que puede poner para arrancar y lo que necesita ganar al mes para que le merezca la pena. Pregunta SOLO los críticos que falten y, como mucho, otro dato que cambie mucho el resultado y no se pueda suponer con sensatez. Máximo 4 preguntas, cada una con un ejemplo de respuesta para que contestar sea rápido.

Responde solo con un bloque \`\`\`json:
{"preguntas": [{"pregunta": "¿En qué ciudad y barrio abrirías?", "ejemplo": "Madrid, barrio de Lavapiés"}]}
Si no falta nada crítico: {"preguntas": []}`;
}

function datosFormulario(e) {
  const filas = [
    ['Tipo de negocio', e.tipo && TIPOS[e.tipo] ? TIPOS[e.tipo] : ''],
    ['Dónde', e.lugar],
    ['Dinero propio para arrancar', e.capital],
    ['Necesita ganar al mes', e.ganar],
    ['Sueldo que se pagará al principio (al mes)', e.sueldo],
    ['Precio pensado', e.precio],
    ['Nombre que tiene pensado', e.nombre],
  ].filter(([, v]) => String(v ?? '').trim());
  const respuestas = lista(e.respuestas).filter((r) => String(r.respuesta || '').trim());
  // Lo que escribe el usuario no se corta (solo se juntan los espacios).
  let t = filas.length ? `\nDatos del formulario:\n${filas.map(([k, v]) => `- ${k}: ${texto(v, 4000)}`).join('\n')}\n` : '';
  if (respuestas.length) t += `\nRespuestas a las preguntas de recepción:\n${respuestas.map((r) => `- ${texto(r.pregunta, 300)} → ${texto(r.respuesta, 20000)}`).join('\n')}\n`;
  if (e.sinPreguntas || lista(e.respuestas).some((r) => !String(r.respuesta || '').trim())) t += '\nLo que falte, supónlo con sensatez y márcalo [SUPUESTO].\n';
  return t;
}

export function promptIdea(p, entrada) {
  return `Eres la recepción de una oficina que valida ideas de negocio antes de gastar dinero. Escribe la ficha de la idea: es la base de todos los departamentos. Fecha: ${hoy()}.

${reglas(p, 'idea')}

Lo que ha pasado el usuario (${describirDocumento(docDe(p, entrada.idea))}):
${documentoParaRecepcion(docDe(p, entrada.idea))}
${datosFormulario(entrada)}
Saca de ahí: qué vende y en qué formato; a quién (cliente principal); el tipo de negocio (físico: local, puesto o servicio en persona en un sitio; online: sin tienda física, como una tienda online, una app, un software, un servicio digital o contenido; mixto: las dos cosas); dónde están sus clientes (barrio y ciudad si es físico; países e idioma si es online); cómo cobra (cada compra o una cuota periódica, que es una suscripción); el precio pensado; el dinero propio para arrancar; el sueldo que se pagará él cada mes (si dice que al principio no se pagará nada, 0); lo que necesita o quiere ganar al mes; su dedicación y experiencia; y el nombre, si lo tiene. Lo que no esté, supónlo con sensatez y márcalo [SUPUESTO]. Para el impuesto de venta, usa el que corresponda a ese país y actividad, marcado [SUPUESTO].

${formatoRespuesta('<Nombre descriptivo de la idea>', 600, `{
  "nombre": "Croquetería en Lavapiés",   // descriptivo (no el nombre comercial), 2-6 palabras
  "resumen": "La idea en una frase.",
  "tipo": "fisico",                     // fisico, online o mixto
  "modelo": "venta",                    // venta (cada compra se paga) o suscripcion (cuota periódica)
  "mercado": "Lavapiés y alrededores (Madrid)",   // dónde están los clientes: zona, o países e idioma si es online
  "pais": "España", "ciudad": "Madrid", "moneda": "EUR", "impuesto_venta": 0.10,   // ciudad: null si es solo online
  "capital": 15000,                     // número o null si no se sabe
  "ganar_mes": 1400,                    // lo que necesita o quiere ganar al mes (si da un objetivo de beneficio, ese); número o null
  "sueldo_fundador": null,              // lo que se pagará él al mes como coste fijo: 0 si dice que al principio no cobrará; null si no lo dice
  "precio_pensado": 14,                 // número o null
  "nombre_comercial": null,             // el que tenga pensado, o null
  "hipotesis": [{"texto": "Al menos 40 personas al día compran una caja de 12 €", "fase": "clientes"}]
}`)}

Secciones del informe:
- "# <Nombre descriptivo>" y la idea en 2-3 frases, como se la contarías a un amigo.
- "## Datos clave": tabla Dato | Valor con: Qué vendes, Cliente principal, Tipo de negocio (físico, online o mixto), Mercado (dónde están los clientes), Canal de venta, Cómo cobras (por compra o suscripción), Precio pensado, Dinero propio disponible, Tu sueldo (lo que te pagas al mes), Necesitas ganar al mes, Dedicación y equipo, Nombre provisional, Moneda e impuesto de venta.
- "## Por qué podría funcionar": 2-4 puntos (ventajas reales, no deseos).
- "## Hipótesis que hay que comprobar": las 5 suposiciones de las que depende todo, de la más arriesgada a la menos, cada una con el departamento que la comprueba (clientes, precio, operaciones, finanzas...).
- "## Supuestos": lo que has supuesto, cada línea con [SUPUESTO].`;
}

export function procesarIdea(p, respuesta) {
  const { informe, datos, error } = separarRespuesta(respuesta);
  if (!datos) throw new ErrorValidador(`La ficha no trae sus datos (${error}).`);
  const comun = normalizarComun({ ...datos, nota: null }, { conNota: false });
  const nombre = texto(datos.nombre, 80) || 'Idea sin nombre';
  const tipoDicho = String(datos.tipo || '').toLowerCase().trim();
  const ficha = {
    nombre,
    // Lo que eligió el usuario en el formulario manda sobre lo que deduce recepción.
    tipo: ['fisico', 'online', 'mixto'].includes(p.entradaTipo) ? p.entradaTipo : ['fisico', 'online', 'mixto'].includes(tipoDicho) ? tipoDicho : 'fisico',
    modelo: /^suscrip/i.test(String(datos.modelo || '')) ? 'suscripcion' : 'venta',
    mercado: texto(datos.mercado, 120),
    pais: texto(datos.pais, 60),
    ciudad: texto(datos.ciudad, 80),
    moneda: /^[A-Z]{3}$/.test(String(datos.moneda || '').trim()) ? String(datos.moneda).trim() : 'EUR',
    impuesto: tasa(datos.impuesto_venta, null),
    capital: num(datos.capital, null),
    ganar: num(datos.ganar_mes, null),
    sueldo: num(datos.sueldo_fundador, null),
    precio: num(datos.precio_pensado, null),
    nombreComercial: datos.nombre_comercial ? texto(datos.nombre_comercial, 60) : null,
  };
  return { nombre, ficha, comun, informe };
}

export function archivoIdea(p, { comun, informe, ficha }) {
  const f = ficha || p.ficha || {};
  return componerInforme(departamento('idea'), p, comun, informe, {}, { tipo: f.tipo || 'fisico', modelo: f.modelo || 'venta', ...(f.mercado ? { mercado: f.mercado } : {}) });
}

export function notasIniciales(nombre, entrada, doc = null) {
  const lineas = [`# Notas de ${nombre}`, '', 'Datos que vas aportando (precios reales, presupuestos, cambios de plan). Todas las fases leen este archivo.', '', `- ${hoy()}: proyecto creado desde la oficina del panel.`];
  if (doc && (lista(doc.adjuntos).length || doc.caracteres > 1500)) lineas.push(`- ${hoy()}: lo que pasó el usuario (${describirDocumento(doc)} · ${numero(doc.caracteres)} caracteres) está entero en ${RUTA_ENTRADA}.`);
  for (const r of lista(entrada.respuestas)) if (String(r.respuesta || '').trim()) lineas.push(`- ${hoy()}: ${texto(r.pregunta, 160)} → ${texto(r.respuesta, 20000)}`);
  return lineas.join('\n') + '\n';
}

// ---------- El documento del usuario: lo que escribe y los archivos (.md, .txt) que adjunta ----------
// No tiene límite. Si es corto, cada departamento lo lee entero. Si es largo, recepción lo lee entero
// por partes y pasa a cada departamento el resumen, todos los datos y lo que le toca; el original
// queda guardado en el proyecto, tal cual.

export const DOC_DIRECTO = 30000; // hasta aquí lo lee entero cada departamento
export const DOC_RECEPCION = 100000; // hasta aquí lo lee entero recepción en una sola llamada
export const DOC_PARTE = 30000; // al leerlo por partes, cada parte
export const DOC_EN_EJECUCION = 20000; // hasta aquí va dentro de la ejecución; si no, en trozos aparte

export const nombreAdjunto = (n) => String(n || '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100) || 'documento.md';

// Los archivos que llegan del formulario: nombre y texto, sin vacíos.
export function adjuntosLimpios(adjuntos) {
  return lista(adjuntos)
    .map((a) => ({ nombre: nombreAdjunto(a?.nombre), contenido: String(a?.contenido ?? '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n') }))
    .filter((a) => a.contenido.trim());
}

// Lo que ha escrito y cada archivo adjunto, enteros y en orden, con su nombre.
export function componerDocumento(texto, adjuntos = []) {
  const partes = [];
  const t = String(texto || '').replace(/\r\n?/g, '\n').trim();
  if (t) partes.push(t);
  for (const a of adjuntosLimpios(adjuntos)) partes.push(`===== Archivo adjunto: ${a.nombre} =====\n\n${a.contenido.trim()}\n\n===== Fin de ${a.nombre} =====`);
  return partes.join('\n\n');
}

// Cómo se describe el documento ("tu texto y 2 archivos: plan.md, local.md").
export function describirDocumento(d) {
  const adj = lista(d?.adjuntos);
  const archivos = adj.length ? `${adj.length === 1 ? 'un archivo' : `${adj.length} archivos`}: ${adj.map((a) => a.nombre).join(', ')}` : '';
  const escrito = d?.escrito ? 'su texto' : '';
  return [escrito, archivos].filter(Boolean).join(' y ') || 'su texto';
}

// Partes para leer un texto largo: se corta por un título, un párrafo, una línea o una frase.
export function partirTexto(t, max = DOC_PARTE) {
  const partes = [];
  let resto = String(t || '').trim();
  while (resto.length > max) {
    const ventana = resto.slice(0, max + 1);
    const desde = Math.floor(max * 0.6);
    let corte = 0;
    for (const re of [/\n#{1,6} /g, /\n=====/g, /\n[ \t]*\n/g, /\n/g, /[.!?…](?=[ \t])/g, /[ \t]/g]) {
      let m;
      let ultimo = 0;
      while ((m = re.exec(ventana))) if (m.index >= desde && m.index <= max) ultimo = m.index + (/^[.!?…]$/.test(m[0]) ? 1 : 0);
      if (ultimo) {
        corte = ultimo;
        break;
      }
    }
    if (!corte) corte = max;
    partes.push(resto.slice(0, corte).trim());
    resto = resto.slice(corte).trim();
  }
  if (resto) partes.push(resto);
  return partes;
}

// Trozos para guardar un texto largo en la base de datos (cada documento admite 256 KB): unidos
// con '' dan el texto exacto.
const bytesJson = (s) => new TextEncoder().encode(JSON.stringify(s)).length;
export function trocearExacto(t, maxBytes = 150000) {
  const s = String(t ?? '');
  for (let tam = 60000; ; tam = Math.floor(tam / 2)) {
    const trozos = [];
    let i = 0;
    while (i < s.length) {
      let j = Math.min(s.length, i + tam);
      if (j < s.length) {
        const nl = s.lastIndexOf('\n', j);
        if (nl > i + tam * 0.8) j = nl + 1;
        else if (/[\uD800-\uDBFF]/.test(s[j - 1])) j -= 1;
      }
      trozos.push(s.slice(i, j));
      i = j;
    }
    if (!trozos.length) return [''];
    if (tam < 2000 || trozos.every((x) => bytesJson(x) <= maxBytes)) return trozos;
  }
}

// Un archivo largo del proyecto va en varios: ruta.md, ruta-parte-2.md, ruta-parte-3.md...
export const rutaParte = (ruta, i) => (i <= 1 ? ruta : ruta.replace(/(\.[a-z]+)?$/i, (ext) => `-parte-${i}${ext || ''}`));
export function archivosEnPartes(ruta, contenido) {
  const trozos = trocearExacto(contenido);
  return Object.fromEntries(trozos.map((t, i) => [rutaParte(ruta, i + 1), t]));
}
export function unirPartes(archivos, ruta) {
  if (archivos?.[ruta] == null) return null;
  let t = String(archivos[ruta]);
  for (let i = 2; archivos[rutaParte(ruta, i)] != null; i++) t += String(archivos[rutaParte(ruta, i)]);
  return t;
}

// Recepción lee una parte y apunta todo lo que sirve, repartido por departamentos.
export function promptLectura(p, { titulo, k, total, parte, caracteres }) {
  const salas = DEPARTAMENTOS.map((d) => `- ${d.id}: ${d.sala} (${d.que.toLowerCase()})`).join('\n');
  return `Eres la recepción de una oficina que valida ideas de negocio antes de gastar dinero. El usuario ha pasado ${titulo} (${numero(caracteres)} caracteres). Como es largo, lo lees entero por partes y pasas a cada departamento lo que le sirve, para que ninguno pierda nada de lo que ha escrito. Esta es la parte ${k} de ${total}. Fecha: ${hoy()}.

Apunta TODO lo que dice esta parte y sirva para validar la idea:
- En "Datos", cada dato concreto, uno por línea: cifras con su unidad y moneda (precios, costes, dinero propio, sueldos, alquileres, superficies, cantidades, plazos, fechas), decisiones que ya ha tomado, proveedores, locales, canales, clientes, competidores, nombres, enlaces y normas. Copia las cifras, los nombres y los enlaces tal cual. Lo de "Datos" lo leen todos los departamentos: no lo repitas abajo.
- En "Para <departamento>", lo que solo le sirve a ese departamento: el contexto, las razones, los planes, las dudas y lo que el usuario pide que se mire. Solo los departamentos que tengan algo en esta parte.
- En "Resumen", qué cuenta esta parte, en 2-5 frases.
No inventes, no completes y no juzgues: eso lo hacen los departamentos. Si algo no está claro, apúntalo tal cual y di que no está claro.

Los departamentos:
${salas}

## Parte ${k} de ${total}
"""
${parte}
"""

Responde solo con estas secciones en Markdown, con estos títulos exactos y viñetas:
## Resumen
## Datos
## Para <id del departamento>   (una por departamento que tenga algo: "## Para precio", "## Para operaciones"...)`;
}

const sinAcentos = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function departamentoDeTitulo(t) {
  const x = sinAcentos(t);
  for (const d of DEPARTAMENTOS) if (new RegExp(`\\b${d.id}\\b`).test(x)) return d.id;
  for (const d of DEPARTAMENTOS) if (x.includes(sinAcentos(d.sala))) return d.id;
  if (/espia|espionaje/.test(x)) return 'competencia';
  if (/direccion/.test(x)) return 'veredicto';
  return null;
}

// Lo que escribe recepción al leer (o el archivo de lectura del proyecto): {resumen, datos, dep}.
export function leerLectura(texto) {
  const r = { resumen: '', datos: '', dep: {} };
  const t = String(texto || '').replace(/\r\n?/g, '\n');
  const marcas = [...t.matchAll(/^#{2,3}\s+(Resumen|Datos|Para\s+.+?)\s*:?\s*$/gim)];
  const unir = (a, b) => [a, b].filter(Boolean).join('\n');
  if (!marcas.length) {
    r.datos = t.trim();
    return r;
  }
  marcas.forEach((m, i) => {
    const fin = i + 1 < marcas.length ? marcas[i + 1].index : t.length;
    const cuerpo = t.slice(m.index + m[0].length, fin).trim();
    if (!cuerpo) return;
    const clave = sinAcentos(m[1]);
    if (clave === 'resumen') r.resumen = unir(r.resumen, cuerpo);
    else if (clave === 'datos') r.datos = unir(r.datos, cuerpo);
    else {
      const id = departamentoDeTitulo(m[1].replace(/^para\s+/i, ''));
      if (id) r.dep[id] = unir(r.dep[id], cuerpo);
      else r.datos = unir(r.datos, cuerpo);
    }
  });
  return r;
}

export function unirLecturas(lecturas) {
  const r = { resumen: '', datos: '', dep: {} };
  const n = lecturas.length;
  lecturas.forEach((l, i) => {
    const res = String(l.resumen || '').replace(/^\s*[-*]\s*/gm, '').replace(/\s*\n\s*/g, ' ').trim();
    if (res) r.resumen += `${r.resumen ? '\n' : ''}${n > 1 ? `- Parte ${i + 1}: ` : ''}${res}`;
    if (l.datos) r.datos += `${r.datos ? '\n' : ''}${l.datos.trim()}`;
    for (const [id, x] of Object.entries(l.dep || {})) r.dep[id] = [r.dep[id], String(x).trim()].filter(Boolean).join('\n');
  });
  return r;
}

// El archivo del proyecto con lo que ha leído recepción (se puede volver a leer con leerLectura).
export function archivoLectura(titulo, d, lectura, huella = huellaDocumento(d.texto)) {
  const secciones = DEPARTAMENTOS.filter((x) => lectura.dep[x.id]).map((x) => `## Para ${x.id}\n${lectura.dep[x.id]}`);
  return `# Lo que ha leído recepción\n\n<!-- huella: ${huella} -->\n\n${titulo.charAt(0).toUpperCase()}${titulo.slice(1)}: ${describirDocumento(d)} · ${numero(d.caracteres)} caracteres, leído entero en ${numero(d.partes || 1)} ${d.partes === 1 ? 'parte' : 'partes'} el ${hoy()}. Cada departamento recibe el resumen, todos los datos y lo suyo. El original está guardado entero en el proyecto.\n\n## Resumen\n${lectura.resumen || '—'}\n\n## Datos\n${lectura.datos || '—'}\n\n${secciones.join('\n\n')}\n`;
}

// Lo que ve un departamento del documento: entero si cabe; si no, lo que recepción ha sacado para él.
export function bloqueDocumento(dep, d, { titulo: nombre, max = DOC_DIRECTO, nivel = 2 } = {}) {
  if (!d || !String(d.texto || '').trim()) return '';
  const de = describirDocumento(d);
  const cab = `${'#'.repeat(nivel)} ${nombre}`;
  if (d.texto.length <= max) return `${cab}\n(${de} · ${numero(d.caracteres)} caracteres, entero)\n"""\n${d.texto.trim()}\n"""`;
  if (d.lecturaPara?.[dep.id]) return `${cab}\nEs largo (${de} · ${numero(d.caracteres)} caracteres). Recepción lo ha leído entero y esto es todo lo que te sirve, con todas sus cifras:\n\n${d.lecturaPara[dep.id]}`;
  const l = d.lectura;
  if (l) {
    const propio = l.dep?.[dep.id];
    return `${cab}\nEs largo (${de} · ${numero(d.caracteres)} caracteres). Recepción lo ha leído entero y te pasa el resumen, todos los datos que da el usuario y lo que es para ti:\n\nResumen:\n${l.resumen || '—'}\n\nDatos que da el usuario:\n${l.datos || '—'}${propio ? `\n\nPara ${dep.sala.toLowerCase()}:\n${propio}` : ''}`;
  }
  return `${cab}\n(${de} · ${numero(d.caracteres)} caracteres; aquí van los primeros ${numero(max)}.)\n"""\n${d.texto.slice(0, max).trim()}\n"""`;
}

// Lo que lee recepción para escribir o actualizar la ficha.
export function documentoParaRecepcion(d) {
  if (!d) return '';
  if (d.texto.length <= DOC_RECEPCION || !d.lectura) return `"""\n${d.texto.trim()}\n"""`;
  if (d.lecturaPara?.idea) return `Es un documento largo (${describirDocumento(d)} · ${numero(d.caracteres)} caracteres). Ya lo has leído entero por partes; esto es todo lo que sacaste para la ficha, con todas sus cifras:\n\n${d.lecturaPara.idea}`;
  const l = d.lectura;
  return `Es un documento largo (${describirDocumento(d)} · ${numero(d.caracteres)} caracteres). Ya lo has leído entero por partes; esto es lo que sacaste:\n\nResumen:\n${l.resumen || '—'}\n\nDatos:\n${l.datos || '—'}${l.dep?.idea ? `\n\nPara la ficha:\n${l.dep.idea}` : ''}`;
}

// Si lo que le toca a un departamento es demasiado largo, recepción lo condensa sin perder ningún dato.
export function promptCondensar(p, dep, titulo, bloque, max) {
  return `Eres la recepción de una oficina que valida ideas de negocio. Del documento largo que ha pasado el usuario (${titulo}) has sacado todo esto para ${dep.sala} (${dep.que.toLowerCase()}), pero no cabe entero en su encargo. Condénsalo en ${numero(max)} caracteres como mucho sin perder nada que le sirva: todas las cifras con su unidad y moneda, las decisiones del usuario, los nombres, los enlaces y lo que pide que se mire. Quita solo lo repetido y lo que no le sirve a ${dep.sala}. No inventes nada.

${bloque}

Responde solo con el texto condensado, en viñetas.`;
}

// ---------- Revalidación: el usuario cambia el proyecto y la oficina lo vuelve a validar ----------

// Los archivos que escribe cada departamento (lo que se borra cuando lo rehace).
export const ARCHIVOS_DEPARTAMENTO = {
  consejo: ['02-consejo.md', 'consejo.json'],
  competencia: ['03-competencia.md'],
  clientes: ['04-clientes.md', 'clientes/resultados.json', 'clientes/resultados.md', /^clientes\/respuestas-\d+\.jsonl$/],
  precio: ['05-precio.md', 'precio.json', 'clientes/precio-simulado.json'],
  marca: ['06-marca.md'],
  marketing: ['07-marketing.md', 'marketing.json'],
  operaciones: ['08-operaciones.md', 'operaciones.json'],
  finanzas: ['09-finanzas.md', 'finanzas-supuestos.json', 'finanzas-resultados.json', 'finanzas-resultados.md', 'mercado.json', 'mercado.md', 'comprobacion.json', 'comprobacion.md'],
  lanzamiento: ['10-lanzamiento.md'],
  veredicto: ['11-veredicto.md'],
};
// Si cambia el mercado, la sala de clientes vuelve a medirlo y entrevista a personas nuevas.
const ARCHIVOS_MERCADO = ['clientes/segmentos.json', 'clientes/poblacion.json', 'clientes/personas.json'];

// Quien rehace su trabajo obliga a rehacerlo a quien usa sus cifras.
export const ARRASTRA = {
  clientes: ['precio', 'marketing', 'finanzas'],
  precio: ['marketing', 'finanzas'],
  marketing: ['finanzas'],
  operaciones: ['finanzas'],
  finanzas: ['lanzamiento'],
};

// Los departamentos que rehacen su trabajo, en el orden de la oficina. Dirección, siempre.
export function queRehacer(ids, { mercadoCambia = false, tipoCambia = false } = {}) {
  const todos = DEPARTAMENTOS.map((d) => d.id).filter((id) => id !== 'idea');
  const elegidos = new Set(lista(ids).filter((id) => todos.includes(id)));
  if (tipoCambia) todos.forEach((id) => elegidos.add(id));
  if (mercadoCambia) ['competencia', 'clientes'].forEach((id) => elegidos.add(id));
  let otra = true;
  while (otra) {
    otra = false;
    for (const id of [...elegidos]) for (const x of ARRASTRA[id] || []) if (!elegidos.has(x)) { elegidos.add(x); otra = true; }
  }
  elegidos.add('veredicto');
  return todos.filter((id) => elegidos.has(id));
}

// Por qué rehace su trabajo un departamento que no eligió recepción.
export function motivoArrastre(id, rehacer, { mercadoCambia = false, tipoCambia = false } = {}) {
  if (id === 'veredicto') return 'Dirección da el veredicto de la versión nueva.';
  if (tipoCambia) return 'Ha cambiado el tipo de negocio.';
  if (mercadoCambia && (id === 'competencia' || id === 'clientes')) return 'Ha cambiado el mercado (la zona, los países o el público).';
  const de = rehacer.filter((x) => (ARRASTRA[x] || []).includes(id)).map((x) => departamento(x).sala);
  return de.length ? `Usa las cifras de ${de.join(' y ')}, que cambian.` : 'Le afectan los cambios.';
}

// Las rutas que se borran para rehacer esos departamentos (ya están guardadas en la versión anterior).
export function archivosARehacer(ids, rutas, { mercadoCambia = false } = {}) {
  const patrones = ids.flatMap((id) => ARCHIVOS_DEPARTAMENTO[id] || []);
  if (mercadoCambia && ids.includes('clientes')) patrones.push(...ARCHIVOS_MERCADO);
  return rutas.filter((r) => patrones.some((x) => (x instanceof RegExp ? x.test(r) : x === r)));
}

// El modo en que se hizo una versión: 100 entrevistas es "completo".
export function modoDeArchivos(archivos) {
  try {
    const m = archivos['clientes/personas.json'] ? JSON.parse(archivos['clientes/personas.json']) : null;
    if (m?.n) return m.n >= 100 ? 'completo' : 'rapido';
  } catch {
    // sin muestra
  }
  return null;
}

// El texto completo de los cambios de cada versión (lo escrito y los archivos adjuntos) va en su
// archivo; versiones.json y notas.md llevan un extracto.
export const rutaCambios = (n) => `cambios/v${n}.md`;
export const rutaLecturaCambios = (n) => `cambios/v${n}-lectura.md`;
export const RUTA_ENTRADA = 'entrada/documento.md';
export const RUTA_LECTURA_ENTRADA = 'entrada/lectura.md';
export const cambiosCortos = (cambios) => {
  const t = String(cambios || '').trim();
  return t.length > 4000 ? `${t.slice(0, 3990).replace(/\s+\S*$/, '')}…` : t;
};
// En el archivo, el texto del usuario va tal cual detrás de esta marca (así se puede volver a leer).
export const MARCA_DOC = '<!-- Desde aquí, lo que pasó el usuario, tal cual -->';
export function archivoCambios(p, version, cambios, d = null) {
  const de = d ? ` (${describirDocumento(d)} · ${numero(d.caracteres)} caracteres)` : '';
  return `# Cambios de la versión ${version}\n\nLo que pasó el usuario el ${hoy()} para revalidar «${p.nombre}»${de}.\n\n${MARCA_DOC}\n\n${String(cambios || '').trim()}\n`;
}
export function archivoEntrada(d, { porPartes = d.caracteres > DOC_DIRECTO } = {}) {
  return `# Lo que pasó el usuario\n\nPara validar la idea, el ${hoy()} (${describirDocumento(d)} · ${numero(d.caracteres)} caracteres). ${porPartes ? 'Recepción lo leyó entero por partes (lo que pasó a cada departamento está en entrada/lectura.md).' : 'Lo leen entero todas las fases.'}\n\n${MARCA_DOC}\n\n${String(d.texto || '').trim()}\n`;
}
// El texto del usuario dentro de uno de esos archivos (también los de antes, sin marca).
export function textoDeArchivoDoc(t) {
  if (t == null) return null;
  const s = String(t);
  const i = s.indexOf(MARCA_DOC);
  if (i >= 0) return s.slice(i + MARCA_DOC.length).replace(/^\n+/, '').replace(/\n$/, '');
  const partes = s.split('\n\n');
  return partes.length > 2 ? partes.slice(2).join('\n\n').replace(/\n$/, '') : s;
}
// Lo que escribió (sin los archivos adjuntos) y qué archivos adjuntó, de un documento ya compuesto.
const RE_ADJUNTO = /^===== Archivo adjunto: (.+?) =====$/gm;
export function escritoDe(doc) {
  const t = String(doc || '');
  const i = t.search(/^===== Archivo adjunto: /m);
  return (i < 0 ? t : t.slice(0, i)).trim();
}
export function adjuntosDeDocumento(doc) {
  const t = String(doc || '');
  const adjuntos = [...t.matchAll(RE_ADJUNTO)].map((m) => {
    const fin = t.indexOf(`===== Fin de ${m[1]} =====`, m.index);
    return { nombre: m[1], caracteres: t.slice(m.index + m[0].length, fin > 0 ? fin : t.length).trim().length };
  });
  return { escrito: Boolean(escritoDe(t)), adjuntos };
}
// Para saber si una lectura guardada es de este mismo documento.
export const huellaDocumento = (t) => `${hashTexto(String(t || '')).toString(36)}-${String(t || '').length.toString(36)}`;
export const huellaDeLectura = (md) => (String(md || '').match(/<!-- huella: ([a-z0-9-]+) -->/) || [])[1] || null;

// Los cambios quedan apuntados en notas.md: así los leen todos los departamentos.
export function notasConCambios(notas, version, cambios, d = null) {
  const marca = `cambios para la versión ${version}`;
  const base = String(notas || '').replace(/\s+$/, '');
  if (base.includes(marca)) return null;
  const adjuntos = lista(d?.adjuntos);
  const t = texto(adjuntos.length ? escritoDe(cambios) : cambios, 100000);
  const largo = t.length > 700 || adjuntos.length;
  const extracto = t.length > 700 ? `${t.slice(0, 690).replace(/\s+\S*$/, '')}…` : t;
  const archivos = adjuntos.length ? `${extracto ? ' ' : ''}Archivos adjuntos: ${adjuntos.map((a) => `${a.nombre} (${numero(a.caracteres)} caracteres)`).join(', ')}.` : '';
  return `${base || '# Notas'}\n- ${hoy()}: ${marca}: ${extracto}${archivos}${largo ? ` (todo en ${rutaCambios(version)})` : ''}\n`;
}

export function promptRevalidacion(p, rv) {
  const salas = DEPARTAMENTOS.filter((d) => d.id !== 'idea' && d.id !== 'veredicto').map((d) => `- ${d.id}: ${d.sala} (${d.que.toLowerCase()})`).join('\n');
  const antes = rv.antes || {};
  return `Eres la recepción de una oficina que valida ideas de negocio antes de gastar dinero. Este proyecto ya se validó (versión ${rv.desde}) y el usuario ha cambiado cosas después. Tu trabajo: actualizar la ficha de la idea con los cambios y decidir qué departamentos tienen que rehacer su trabajo. Fecha: ${hoy()}.

${reglas(p, 'idea')}

## Lo que ha cambiado el usuario (${describirDocumento(docDe(p, rv.cambios))})
${documentoParaRecepcion(docDe(p, rv.cambios))}

## Cómo quedó la versión ${rv.desde}
Veredicto: ${antes.veredicto || '—'} · nota ${antes.nota != null ? numero(antes.nota, 1) : '—'}/5.
${(antes.bloqueantes || []).length ? `Bloqueantes:\n${antes.bloqueantes.map((b) => `- ${b}`).join('\n')}` : 'Sin bloqueantes.'}

Lo que concluyó cada departamento:
${resumenFases(p)}

## La ficha actual (versión ${rv.desde})
${recortarTexto(cuerpoDe(p.archivos['01-idea.md']), 6000)}

## Los departamentos
${salas}

Decide qué departamentos rehacen su trabajo: los que se ven afectados por los cambios. Los demás se quedan como están, para que la comparación entre versiones sea justa. Si dudas, inclúyelo. Dirección (el veredicto) se rehace siempre, y la oficina añade sola a quien use las cifras de otro que cambie (por ejemplo, finanzas si cambian precio, marketing u operaciones). Guía: un cambio de precio o de producto afecta a clientes (las mismas personas responden a la oferta nueva) y a precio; uno de canal o de presupuesto, a marketing; uno de local, equipo, permisos o costes fijos, a operaciones; un nombre nuevo, a marca; uno de zona, países o público, a casi todo. Si cambia el mercado (la zona, los países o el público), pon "mercado_cambia": true: la sala de clientes volverá a medir cuánta gente hay y entrevistará a personas nuevas.

Escribe la ficha completa actualizada (no solo los cambios), con el mismo formato que la anterior. El nombre descriptivo sigue siendo "${p.nombre}". Lo que no cambie, déjalo igual. Lo nuevo que no esté claro, supónlo con sensatez y márcalo [SUPUESTO].

${formatoRespuesta(p.nombre, 650, `{
  "nombre": "${p.nombre}",
  "resumen": "La idea en una frase, ya con los cambios.",
  "tipo": "fisico",                     // fisico, online o mixto
  "modelo": "venta",                    // venta o suscripcion
  "mercado": "Lavapiés y alrededores (Madrid)",
  "pais": "España", "ciudad": "Madrid", "moneda": "EUR", "impuesto_venta": 0.10,
  "capital": 15000, "ganar_mes": 1400, "sueldo_fundador": null, "precio_pensado": 12, "nombre_comercial": null,
  // sueldo_fundador: lo que se paga él al mes (0 si dice que al principio no cobrará; null si no lo dice); ganar_mes: lo que necesita o quiere ganar
  "hipotesis": [{"texto": "...", "fase": "clientes"}],
  "cambios": "Los cambios en una frase",
  "rehacer": [{"id": "precio", "motivo": "El precio baja de 14 € a 12 €: cambian los márgenes"}],
  "mercado_cambia": false
}`)}

Secciones del informe: las de la ficha ("# ${p.nombre}" y la idea en 2-3 frases, "## Datos clave", "## Por qué podría funcionar", "## Hipótesis que hay que comprobar", "## Supuestos") y, al final, "## Cambios de la versión ${rv.version}": qué ha cambiado respecto a la versión ${rv.desde} y a qué departamentos afecta.`;
}

// ¿Usan las cuentas de ahora el dinero propio y el sueldo que dice la ficha? Si no, por qué hay que rehacerlas.
export function finanzasDesfasadas(p, ficha) {
  let sup = null;
  try {
    sup = p.archivos['finanzas-supuestos.json'] ? JSON.parse(p.archivos['finanzas-supuestos.json']) : null;
  } catch {
    return null;
  }
  if (!sup || typeof sup !== 'object') return null;
  const m = ficha?.moneda || sup.moneda || 'EUR';
  const motivos = [];
  const capital = num(ficha?.capital, null);
  const enCuentas = num(sup.capital_disponible, null);
  if (capital != null && (enCuentas == null || Math.abs(enCuentas - capital) > 0.5)) motivos.push(`las cuentas usan ${enCuentas == null ? 'un dinero propio sin indicar' : dinero(enCuentas, m)} de dinero propio y la ficha dice ${dinero(capital, m)}`);
  const sueldo = num(ficha?.sueldo, null);
  if (sueldo != null) {
    const fijos = lista(sup.otros_costes_fijos).filter((f) => f && f.fundador && !/aut[oó]nomo|cuota|seguridad social|cotizaci|seguro|mutua/i.test(String(f.concepto || '')));
    const suyo = fijos.reduce((t, f) => t + num(f.importe, 0), 0);
    if (Math.abs(suyo - sueldo) > 0.5) motivos.push(`las cuentas incluyen un sueldo tuyo de ${dinero(suyo, m)} al mes y la ficha dice ${dinero(sueldo, m)}`);
  }
  // Cuentas de antes de la comprobación una a una (no hay comprobacion.json): se rehacen comprobando cada cifra.
  if (p.archivos['comprobacion.json'] == null) motivos.push('sus cifras no se han comprobado una a una en la web (son de antes de que la oficina lo hiciera)');
  return motivos.length ? `Hay que rehacer las cuentas: ${motivos.join('; ')}.` : null;
}

export function procesarRevalidacion(p, respuesta) {
  const r = procesarIdea({ ...p, entradaTipo: null }, respuesta);
  const { datos } = separarRespuesta(respuesta);
  const validos = DEPARTAMENTOS.map((d) => d.id).filter((id) => id !== 'idea' && id !== 'veredicto');
  const rehacer = [];
  const motivos = {};
  for (const x of lista(datos?.rehacer)) {
    const id = String(typeof x === 'string' ? x : x?.id || '').trim().toLowerCase();
    if (!validos.includes(id) || rehacer.includes(id)) continue;
    rehacer.push(id);
    motivos[id] = typeof x === 'string' ? '' : texto(x?.motivo, 300);
  }
  return {
    ...r,
    nombre: p.nombre,
    ficha: { ...r.ficha, nombre: p.nombre },
    cambios: texto(datos?.cambios, 300),
    rehacer,
    motivos,
    mercadoCambia: datos?.mercado_cambia === true || String(datos?.mercado_cambia).toLowerCase() === 'true',
  };
}

// Las mismas personas de la versión anterior responden a la oferta nueva: solo se actualiza lo que ven.
export function promptOfertaClientes(p, cfg) {
  const dep = departamento('clientes');
  const m = cfg.moneda || 'EUR';
  return `${encabezado(dep, p, { informe: false })}

Las personas simuladas de la versión anterior van a responder otra vez, ahora a la oferta nueva. Actualiza solo la descripción de la oferta que verán, con los cambios y la ficha actual. Los grupos de personas no cambian.

## La ficha actual
${recortarTexto(cuerpoDe(p.archivos['01-idea.md']), 5000)}

## La oferta que vieron en la versión anterior
- Producto: ${cfg.producto || '—'}
- Precio: ${cfg.precio_referencia != null ? dinero(cfg.precio_referencia, m, 2) : 'sin decidir'}
- Contexto: ${cfg.contexto || '—'}
- Lo que hacen hoy en su lugar: ${lista(cfg.alternativas).join(' | ') || '—'}

Responde solo con este bloque, con la oferta nueva (lo que no cambie, igual):
\`\`\`json
{
  "producto": "Caja de 12 croquetas artesanas para llevar",
  "precio_referencia": 12,
  "contexto": "Local pequeño en Lavapiés (Madrid), recogida en tienda",
  "alternativas": ["Croquetas en el bar con una caña", "Croquetas congeladas del súper", "Hacerlas en casa"]
}
\`\`\``;
}

export function procesarOfertaClientes(p, cfg, respuesta) {
  const { datos, error } = separarRespuesta(respuesta);
  if (!datos) throw new ErrorValidador(`La oferta nueva no trae sus datos (${error}).`);
  const alternativas = lista(datos.alternativas).map((a) => texto(a, 80)).filter(Boolean).slice(0, 6);
  return {
    ...cfg,
    producto: texto(datos.producto, 160) || cfg.producto,
    precio_referencia: num(datos.precio_referencia, cfg.precio_referencia ?? null),
    contexto: texto(datos.contexto, 300) || cfg.contexto,
    alternativas: alternativas.length ? alternativas : cfg.alternativas,
    version_oferta: p.revalidacion?.version ?? null,
  };
}

// ---------- Mejorar: el taller de mejora (objetivo 4,5-5) ----------
// Trabaja como un equipo de consultoría, con el mismo rigor que la validación:
// 1. Los departamentos que más nota pierden dicen qué les haría falta para poner un 4,5, qué se arregla
//    cambiando el negocio y qué solo se cierra con pruebas reales, y hasta dónde llegarían sin ellas.
// 2. Espionaje busca en la web negocios reales que ya ganan dinero con cada alternativa.
// 3. Dirección diseña tres caminos con sus cifras (cada una con su fuente) y la oficina hace sus cuentas.
// 4. La oficina prueba cada camino con los mismos simuladores que ponen la nota: las mismas personas
//    simuladas responden a su oferta, el mercado se simula con sus respuestas y la calculadora hace las
//    cuentas. Lo de ahora se prueba igual, con las mismas personas, para comparar en igualdad.
// 5. El consejo intenta tumbarlos.
// 6. Dirección elige entre los que mejoran lo de ahora en la prueba (la oficina lo hace cumplir) y escribe
//    el plan. Si ninguno mejora, no se revalida nada. Si alguno mejora, la oficina revalida el proyecto
//    entero con el mismo rigor: la nota la ponen los departamentos, no el plan.

export const OBJETIVO_MEJORA = 4.5;
export const RUTA_MEJORA = 'mejora.md';
export const RUTA_MEJORA_JSON = 'mejora.json';
export const RUTA_ORIGEN = 'origen.json';
export const CAMINOS_MEJORA = {
  mejor: 'la mejor opción, sea cual sea',
  arreglar: 'arreglar la idea tal como es',
  simple: 'algo pequeño y simple que dé dinero pronto',
};
export const TIPOS_CAMINO = { arreglar: 'arreglar la idea', simple: 'pequeño y simple', giro: 'giro' };
export const TIPOS_BLOQUEO = { diseno: 'se arregla cambiando el negocio', prueba: 'solo se cierra con una prueba real', limite: 'depende de la situación del usuario' };
const ETIQUETA_BLOQUEO = { diseno: 'diseño', prueba: 'prueba', limite: 'límite' };
const MAX_TALLER = 5;
// La prueba con los simuladores: cuántas personas de la muestra responden a cada camino y el tamaño de la
// simulación rápida del mercado (la revalidación lo vuelve a medir todo con la muestra entera).
export const PRUEBA_PERSONAS = 25;
export const PRUEBA_MERCADO = { personas: 20000, iteraciones: 12 };
const notaTexto = (x) => (x == null ? '—' : `${numero(x, 1)}/5`);
const dineroO = (x, m) => (x == null ? '—' : dinero(x, m));
const escRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const tipoBloqueo = (x) => {
  const k = sinAcentos(x);
  return k.startsWith('prueba') ? 'prueba' : k.startsWith('limit') ? 'limite' : 'diseno';
};
const tarea = (t) => (typeof t === 'string' ? { accion: texto(t, 300) } : { accion: texto(t?.accion, 300), coste: texto(t?.coste, 80), plazo: texto(t?.plazo, 80), resultado: texto(t?.resultado, 240) });
const tareas = (xs, max = 8) => lista(xs).filter(Boolean).slice(0, max).map(tarea).filter((t) => t.accion);

// Un JSON del proyecto, o null si no está o no se puede leer.
export function jsonDe(archivos, ruta) {
  try {
    return archivos?.[ruta] ? JSON.parse(archivos[ruta]) : null;
  } catch {
    return null;
  }
}

// Si los precios llevan IVA, como en las cuentas: lo que diga finanzas-supuestos.json y, si no, precio.json.
export function ivaDe(p) {
  const sup = jsonDe(p.archivos, 'finanzas-supuestos.json');
  const pr = jsonDe(p.archivos, 'precio.json');
  const conIva = sup?.sustituir?.precios_con_iva ?? sup?.precios_con_iva ?? pr?.precios_con_iva ?? true;
  return { conIva: Boolean(conIva), iva: tasa(sup?.sustituir?.iva ?? sup?.iva ?? pr?.iva, 0) };
}

// Lo que quiere ganar el usuario al mes: el de la ficha o, si no, la fila "Necesitas ganar al mes" de la ficha
// de la idea (la primera cifra; si es 0 o no hay, null).
export function ganarDe(p) {
  const f = num(p.ficha?.ganar, null);
  if (f > 0) return f;
  const fila = String(p.archivos?.['01-idea.md'] || '').match(/^\|\s*Necesitas? ganar al mes\s*\|([^|\n]*)\|/im);
  const x = fila ? fila[1].match(/\d{1,3}(?:[.\s]\d{3})+(?:,\d+)?|\d+(?:,\d+)?/) : null;
  if (!x) return null;
  const n = Number(x[0].replace(/[.\s](?=\d{3})/g, '').replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? n : null;
}

// Las páginas que la oficina sabe que existen, más las que ha comprobado Espionaje en el taller.
export function enlacesDelTaller(p, t) {
  const m = new Map(enlacesComprobados(p));
  for (const a of lista(t?.investigacion)) {
    for (const o of [...lista(a.comparables), ...lista(a.demanda), ...lista(a.costes)]) {
      const k = o?.url && o.comprobado ? normalizarUrl(o.url) : null;
      if (k && !m.has(k)) m.set(k, { fecha: o.fecha || null });
    }
  }
  return m;
}

// Dónde se pierde la nota: cada fase con su peso y lo que le falta para el 5.
export function dondeSePierde(p) {
  const a = analizarArchivos(p.slug, p.archivos, p.meta);
  const n = calcularNota(a);
  const filas = a.fases
    .filter((f) => f.hecha && f.peso > 0)
    .map((f) => ({ id: f.id, nombre: f.nombre, nota: f.nota ?? null, peso: f.peso, pierde: f.nota == null ? null : redondear((5 - f.nota) * f.peso, 2), semaforo: f.semaforo || null, bloqueantes: lista(f.bloqueantes).map((b) => String(b?.texto ?? b)) }))
    .sort((x, y) => (y.pierde ?? 0) - (x.pierde ?? 0));
  return { filas, nota: n.nota, notaFinal: n.nota_final ?? null, veredicto: n.veredicto_final || n.veredicto_sugerido || null };
}

export function leerMejoraJson(archivos) {
  try {
    const x = archivos?.[RUTA_MEJORA_JSON] ? JSON.parse(archivos[RUTA_MEJORA_JSON]) : null;
    return x && Array.isArray(x.historial) ? x : null;
  } catch {
    return null;
  }
}

// De qué proyecto sale una copia hecha para mejorarlo (origen.json), o null.
export function leerOrigen(archivos) {
  try {
    const x = archivos?.[RUTA_ORIGEN] ? JSON.parse(archivos[RUTA_ORIGEN]) : null;
    return x && typeof x.slug === 'string' ? x : null;
  } catch {
    return null;
  }
}

// El dinero propio con el que cuentan las cuentas (o el de la ficha).
export function capitalDe(p) {
  try {
    const f = p.archivos?.['finanzas-resultados.json'] ? JSON.parse(p.archivos['finanzas-resultados.json']) : null;
    const c = num(f?.capital, null);
    if (c != null) return c;
  } catch {
    // sin cuentas legibles: vale la ficha
  }
  return num(p.ficha?.capital, null);
}

// Los departamentos del taller: los que más nota pierden por debajo del objetivo (el consejo revisa
// después). Si todos llegan ya, los tres que más pierden.
export function departamentosTaller(p, objetivo = OBJETIVO_MEJORA) {
  const filas = dondeSePierde(p).filas.filter((f) => !['idea', 'consejo', 'veredicto', 'lanzamiento'].includes(f.id) && f.nota != null && p.archivos[departamento(f.id).archivo] != null);
  const bajo = filas.filter((f) => f.nota < objetivo - 1e-9);
  return (bajo.length ? bajo.slice(0, MAX_TALLER) : filas.slice(0, 3)).map((f) => f.id);
}

// Los archivos de la copia de un proyecto (mejora en un proyecto nuevo): todo lo de ahora menos las
// versiones guardadas y la mejora anterior, con el slug nuevo en las cabeceras, una nota y su origen.
export function archivosDeRama(archivos, { desde, hacia, nombre, origen, modo = null }) {
  const fuera = new Set([RUTA_MEJORA, RUTA_MEJORA_JSON, RUTA_ORIGEN, 'versiones.json', 'proyecto.json']);
  const salida = {};
  const cabecera = new RegExp(`^(---[\\s\\S]*?\\nproyecto:[ \\t]*)${escRe(desde)}([ \\t]*\\r?\\n)`);
  for (const [ruta, contenido] of Object.entries(archivos || {})) {
    if (fuera.has(ruta) || ruta.startsWith('versiones/') || ruta.startsWith('taller/')) continue;
    const t = String(contenido);
    salida[ruta] = ruta.endsWith('.md') ? t.replace(cabecera, `$1${hacia}$2`) : t;
  }
  const v = origen?.version ?? 1;
  const deDonde = `«${origen?.nombre || desde}» (versión ${v}${origen?.nota != null ? `, ${numero(origen.nota, 1)}/5` : ''}${origen?.veredicto ? `, ${origen.veredicto}` : ''})`;
  const linea = `- ${hoy()}: proyecto creado a partir de ${deDonde} para buscar su mejor versión. El original sigue igual.`;
  salida['notas.md'] = salida['notas.md'] ? `${salida['notas.md'].replace(/\s+$/, '')}\n${linea}\n` : `# Notas de ${nombre}\n\n${linea}\n`;
  salida[RUTA_ORIGEN] = `${JSON.stringify({ ...origen, slug: origen?.slug || desde }, null, 2)}\n`;
  salida['versiones.json'] = `${JSON.stringify({ versiones: [{ n: 1, fecha: hoy(), cambios: `Copia de ${deDonde} para buscar su mejor versión.`, modo, estado: 'terminada', origen: { slug: origen?.slug || desde, version: v } }] }, null, 2)}\n`;
  return salida;
}

// ----- Lo que comparten las llamadas del taller -----

function tablaPerdida(d) {
  return tablaMd(['Fase', 'Nota', 'Peso', 'Lo que pierde', 'Bloqueantes'], d.filas.map((f) => [f.nombre, f.nota == null ? '—' : numero(f.nota, 1), porcentaje(f.peso), f.pierde == null ? '—' : numero(f.pierde, 2), f.bloqueantes.slice(0, 3).join(' · ') || '—']));
}

function bloquePerdida(p, d) {
  const ver = verificacion(p);
  const puertas = [
    ver.fuentesOk ? null : 'la competencia o la normativa no están comprobadas en la web',
    ver.cuentasOk ? null : `las cuentas no tienen fundamento (${lista(ver.cuentas?.faltan).join('; ') || 'faltan fuentes'})`,
    ...['clientes', 'finanzas'].filter((id) => d.filas.find((f) => f.id === id)?.semaforo === 'rojo').map((id) => `${departamento(id).sala} está en rojo`),
  ].filter(Boolean);
  return `## Dónde se pierde la nota (ahora: ${d.veredicto || 'sin veredicto'}, ${notaTexto(d.notaFinal ?? d.nota)})
Nota global ponderada: ${notaTexto(d.nota)}. "Lo que pierde" es (5 − nota) × peso: lo que más sube la nota si se arregla.
${tablaPerdida(d)}
${puertas.length ? `Con esto el veredicto no puede pasar de VALIDAR PRIMERO: ${puertas.join('; ')}.` : 'Las reglas permiten un veredicto ADELANTE si las fases suben.'}`;
}

// Lo que ya se ha probado: las rondas de esta mejora y las de mejoras anteriores del mismo proyecto.
function bloqueProbado(previo, mj) {
  const ant = lista(previo?.historial).filter((x) => !(x.cadena === mj.cadena && x.ronda >= mj.ronda));
  if (!ant.length) return '';
  const linea = (x) => {
    const que = x.cadena === mj.cadena ? `Ronda ${x.ronda} de esta mejora` : `Mejora anterior (${x.fecha || 'sin fecha'}), ronda ${x.ronda}`;
    if (x.revalidada === false) return `- ${que}: ningún camino mejoraba lo de ahora en la prueba con los simuladores y no se revalidó.${lista(x.caminos).length ? ` Se probaron: ${x.caminos.map((c) => `«${c.nombre}»`).join(', ')}.` : ''}`;
    const pr = x.prueba?.elegido && x.prueba?.actual ? ` En la prueba: resultado del año 1 ${dineroO(x.prueba.elegido.anio1, 'EUR')} frente a ${dineroO(x.prueba.actual.anio1, 'EUR')}.` : '';
    return `- ${que}: camino «${x.camino?.nombre || '—'}» (${TIPOS_CAMINO[x.camino?.tipo] || '—'}). Nota ${notaTexto(x.antes)} → ${notaTexto(x.despues)}; ${x.veredictoAntes || '—'} → ${x.veredictoDespues || '—'}.${x.techo != null ? ` Techo sobre el papel que se estimó: ${notaTexto(x.techo)}.` : ''}${pr}${x.cambios ? ` Cambió: ${texto(x.cambios, 600)}` : ''}`;
  };
  const deEsta = ant.some((x) => x.cadena === mj.cadena && x.revalidada !== false);
  return `\n## Lo que ya se ha probado para mejorar este proyecto\n${ant.slice(-6).map(linea).join('\n')}\n${deEsta ? 'La versión de ahora ya lleva los cambios de las rondas de esta mejora. ' : ''}Aprende de lo que pasó: lo que no subió la nota no lo repitas y lo que la bajó no lo vuelvas a proponer.\n`;
}

function bloqueLimites(mj) {
  return mj.limites ? `\n## Lo que el usuario no quiere o no puede cambiar\n"""\n${mj.limites}\n"""\nRespétalo. Si para llegar a ${numero(mj.objetivo, 1)} hiciera falta saltarse algo de esto, dilo como condición; no lo cambies tú.\n` : '';
}

function bloqueOriginal(dep, p, max = DOC_ORIGINAL) {
  return p.original ? `\n${bloqueDocumento(dep, p.original, { titulo: 'El proyecto que pasó el usuario al principio', max })}\n` : '';
}

function encargoMejora(p, mj) {
  const ganar = ganarDe(p);
  const m = p.ficha?.moneda || 'EUR';
  return `El usuario quiere llevar «${p.nombre}» a una nota de ${numero(mj.objetivo, 1)} o más y ganar más dinero${ganar > 0 ? ` (quiere ganar ${dinero(ganar, m)} al mes)` : ''}. Busca ${CAMINOS_MEJORA[mj.camino] || CAMINOS_MEJORA.mejor}. Vale cualquier camino honrado: arreglar lo que falla; cambiar el producto, el precio, el formato, el público o el canal; o convertirlo en algo pequeño y simple, con poco coste fijo, que dé un buen flujo de caja desde el principio (no hace falta escalar). Lo que no vale es maquillar: antes de elegir, cada camino se prueba con los mismos simuladores de la oficina (las mismas personas simuladas, el mismo mercado y la misma calculadora) y solo sigue el que mejore lo de ahora; después, los departamentos vuelven a validar el proyecto entero buscando por qué no funcionaría, y la nota la ponen ellos.`;
}

// El motor del negocio con los datos de ahora (lo calcula la oficina): a cuántos llega, cuántos compran,
// a qué precio, cuánto deja cada venta y cuántas ventas harían falta para lo que quiere ganar el usuario.
export function motorDelNegocio(p) {
  const merc = jsonDe(p.archivos, 'mercado.json');
  const fin = jsonDe(p.archivos, 'finanzas-resultados.json');
  const cli = jsonDe(p.archivos, 'clientes/resultados.json');
  if (!merc && !fin && !cli) return null;
  const v = (x) => (Array.isArray(x) ? num(x[1], null) : num(x, null));
  const em = merc?.embudo_12;
  const ventas12 = Array.isArray(merc?.series?.ventas?.p50) ? merc.series.ventas.p50.slice(0, 12).reduce((s, x) => s + num(x, 0), 0) : null;
  const ganar = ganarDe(p);
  const margen = num(fin?.unitario?.margenUnidad, null);
  const fijos = num(fin?.escenarios?.base?.metricas?.fijosEnMarcha, null);
  return {
    moneda: fin?.moneda || p.ficha?.moneda || 'EUR',
    unidad: fin?.unidad || merc?.unidad || 'ventas',
    poblacion: num(merc?.poblacion?.total, null),
    conocen: v(em?.conocen),
    compran: v(em?.compran),
    repiten: v(em?.repiten),
    ventas12: ventas12 == null ? null : redondear(ventas12, 1),
    compra: num(cli?.compra_estimada, null),
    ticket: num(fin?.unitario?.ticketNeto, null),
    margen,
    fijos,
    anio1: num(fin?.escenarios?.base?.metricas?.anios?.[0]?.resultado, null),
    faltan: num(fin?.escenarios?.base?.metricas?.faltanConColchon, null),
    ganar: ganar > 0 ? ganar : null,
    // Ventas al mes que harían falta para cubrir los fijos y dejar lo que quiere ganar el usuario.
    hacenFalta: margen > 0 && (fijos > 0 || ganar > 0) ? redondear(((fijos || 0) + (ganar > 0 ? ganar : 0)) / margen, 1) : null,
  };
}

function bloqueMotor(p) {
  const x = motorDelNegocio(p);
  if (!x) return '';
  const m = x.moneda;
  const u = x.unidad;
  const pct = (a, b) => (a != null && b > 0 ? ` (${porcentaje(a / b, 1)})` : '');
  const lineas = [
    x.poblacion != null ? `- Mercado: ${numero(x.poblacion)} personas o empresas.` : null,
    x.conocen != null ? `- En 12 meses te conocen ${numero(x.conocen)}${pct(x.conocen, x.poblacion)}, compran ${numero(x.compran ?? 0)}${pct(x.compran, x.conocen)} y repiten ${numero(x.repiten ?? 0)} [SIMULADO].` : null,
    x.compra != null ? `- Compra realista en las entrevistas: ${porcentaje(x.compra, 1)} [SIMULADO].` : null,
    x.ventas12 != null ? `- Ventas del primer año en el escenario base: ${numero(x.ventas12, 1)} ${u}${x.ticket != null ? ` a ${dinero(x.ticket, m, 2)} sin IVA` : ''}${x.margen != null ? `; cada una deja ${dinero(x.margen, m, 2)} después de su coste` : ''}.` : null,
    x.fijos != null ? `- Costes fijos en marcha, con el marketing: ${dinero(x.fijos, m)} al mes.` : null,
    x.anio1 != null ? `- Resultado del año 1: ${dinero(x.anio1, m)}${x.faltan != null ? `; te faltan ${dinero(x.faltan, m)} con colchón` : ''}.` : null,
    x.hacenFalta != null ? `- Para cubrir los fijos${x.ganar ? ` y ganar ${dinero(x.ganar, m)} al mes` : ''} harían falta unas ${numero(x.hacenFalta, 1)} ${u} al mes con el margen de ahora; la simulación da ${x.ventas12 != null ? numero(x.ventas12 / 12, 2) : '—'} al mes de media en el primer año.` : null,
  ].filter(Boolean);
  return lineas.length ? `\n## El motor del negocio (lo calcula la oficina con los datos de ahora)\n${lineas.join('\n')}\nLa nota y el dinero dependen de estos factores: a cuánta gente llega, cuántos compran, a qué precio, cuánto deja cada venta y si repiten. Ataca el que más limita.\n` : '';
}

function bloqueDepartamentosTaller(t) {
  const deps = Object.values(t?.departamentos || {});
  if (!deps.length) return '(ningún departamento)';
  return deps
    .map((x) => {
      const b = lista(x.bloqueantes).map((y) => `  - [${ETIQUETA_BLOQUEO[y.tipo] || 'diseño'}] ${y.texto}${y.queHacer ? ` → ${y.queHacer}${y.coste ? `, ${y.coste}` : ''}${y.plazo ? `, ${y.plazo}` : ''}` : ''}`).join('\n');
      return `### ${departamento(x.id).sala} (nota ${notaTexto(x.nota)}; techo sin pruebas reales: ${notaTexto(x.techo)})\nPara un 4,5: ${lista(x.para45).join(' · ') || '—'}\nLo que le baja la nota:\n${b || '  - nada concreto'}\nCambios que más suben su nota: ${lista(x.cambios).map((c) => `${c.cambio}${c.sube ? ` (${c.sube})` : ''}`).join(' · ') || '—'}${x.techoPorQue ? `\nPor qué ese techo: ${x.techoPorQue}` : ''}`;
    })
    .join('\n\n');
}

function enlaceTaller(o) {
  return o?.url ? ` [${dominioDe(o.url)}](${o.url})${o.comprobado ? '' : ' (enlace no comprobado)'}` : '';
}

function bloqueInvestigacionTaller(t) {
  const inv = lista(t?.investigacion);
  if (!inv.length) return 'No se ha podido investigar en la web: lo que dependa de negocios reales va [POR VERIFICAR].';
  return inv
    .map((a) => [
      `### [${a.id}] ${a.nombre}: ${a.conclusion}`,
      a.resumen || '',
      ...a.comparables.map((c) => `- ${c.nombre}${c.precio ? `: ${c.precio}` : ''}${c.queHace ? ` (${c.queHace})` : ''}${enlaceTaller(c)}${c.fecha ? ` (${c.fecha})` : ''}`),
      a.demanda.length ? `Demanda: ${a.demanda.map((s) => `${s.senal}${enlaceTaller(s)}`).join(' · ')}` : '',
      a.costes.length ? `Costes: ${a.costes.map((c) => `${c.concepto}${c.importe != null ? ` ${numero(c.importe, 2)}${c.unidad ? ` ${c.unidad}` : ''}` : ''}${enlaceTaller(c)}`).join(' · ')}` : '',
      a.complica.length ? `Lo complica: ${a.complica.join(' · ')}` : '',
    ].filter(Boolean).join('\n'))
    .join('\n\n');
}

function textoPublico(c, cfg = null) {
  if (c.publico === 'otro') return 'otro (no está en la muestra de clientes)';
  if (c.publico !== 'parte') return 'el mismo de ahora';
  const nombres = new Map(lista(cfg?.segmentos).map((s) => [s.id, s.nombre]));
  return `solo una parte: ${c.segmentos.map((id) => nombres.get(id) || id).join(', ')}`;
}

function bloqueCaminosTaller(t, p) {
  const m = p.ficha?.moneda || 'EUR';
  const cfg = jsonDe(p.archivos, 'clientes/segmentos.json');
  const { conIva } = ivaDe(p);
  return lista(t?.caminos)
    .map((c) => {
      const r = c.r || {};
      const u = c.cuentas?.unidad || 'ventas';
      const x = t?.pruebas?.[c.id];
      const al = c.cuentas?.alcance;
      return [
        `### [${c.id}] ${c.nombre} (${TIPOS_CAMINO[c.tipo] || c.tipo})`,
        c.resumen,
        `Cambios: ${c.cambios.join(' · ') || '—'}`,
        c.oferta ? `Oferta: ${c.oferta.producto}${c.oferta.precio != null ? `, ${dinero(c.oferta.precio, m, 2)} ${conIva ? 'con' : 'sin'} IVA` : ''}${c.oferta.contexto ? ` (${c.oferta.contexto})` : ''}. Público: ${textoPublico(c, cfg)}.` : null,
        al ? `Alcance que propone: ${al.nuevas_personas_mes.slice(0, 6).map((n) => numero(n)).join(', ')} personas nuevas al mes (fuente: ${al.fuente || 'sin fuente'}).` : null,
        `Cumple: ${c.cumple.join(' · ') || '—'}`,
        `No cumple: ${c.noCumple.join(' · ') || '—'}`,
        `Bloqueantes que quedan: ${c.quedan.map((q) => `${q.texto} (${TIPOS_BLOQUEO[q.tipo]})`).join(' · ') || 'ninguno'}`,
        `Cuentas por venta (oficina): deja ${dineroO(r.margen, m)} por ${u.replace(/s$/, '')}; costes fijos ${dineroO(r.fijos, m)} al mes${r.marketing ? ` y ${dinero(r.marketing, m)} de marketing` : ''}; inversión ${dineroO(r.inversion, m)}; cubre los fijos con ${r.equilibrio == null ? 'ninguna cifra de ventas (con ese margen es imposible)' : `${numero(r.equilibrio, 1)} ${u} al mes`}; te faltan ${dineroO(r.faltan, m)} para empezar; cifras de dinero con fuente: ${r.conFuente ?? 0} de ${r.total ?? 0}.${lista(r.avisos).length ? ` Avisos: ${r.avisos.join('; ')}.` : ''}`,
        x ? (x.error ? `Prueba con los simuladores: no se pudo (${x.error}).` : `Prueba con los simuladores: compra realista ${x.compra == null ? '—' : porcentaje(x.compra, 1)}, compran ${x.compran12 == null ? '—' : numero(x.compran12)} en 12 meses, resultado del año 1 ${dineroO(x.anio1, m)} (lo de ahora, en la misma prueba: ${dineroO(t.pruebas?.ACTUAL?.anio1, m)}).`) : null,
        `Lo que tiene que hacer el usuario: ${c.tuParte.map((y) => y.accion).join(' · ') || '—'}`,
        `Riesgos: ${c.riesgos || '—'}`,
      ].filter(Boolean).join('\n');
    })
    .join('\n\n');
}

function bloqueConsejoTaller(t) {
  const votos = lista(t?.consejo?.votos);
  if (!votos.length) return '(sin consejo)';
  const cam = lista(t?.caminos);
  const pref = lista(t?.consejo?.preferido);
  return cam
    .map((c) => {
      const vs = votos.filter((v) => v.camino === c.id);
      const si = vs.filter((v) => v.voto === 'SÍ').length;
      const media = vs.length ? redondear(vs.reduce((s, v) => s + v.nota, 0) / vs.length, 1) : null;
      return `### [${c.id}] ${c.nombre}: ${si} de ${vs.length} votan SÍ (media ${media == null ? '—' : numero(media, 1)}); lo eligen ${pref.filter((x) => x.camino === c.id).length}\n${vs.map((v) => `- ${v.asesor}: ${v.voto}, ${numero(v.nota, 1)}. Lo tumba: ${v.tumba || '—'}${v.cambiariaSi ? `. Cambiaría si: ${v.cambiariaSi}` : ''}`).join('\n')}`;
    })
    .join('\n\n');
}

// ----- 1. Cada departamento que pierde nota: qué le haría falta para un 4,5 -----

export function promptTallerDepartamento(p, depId, mj, previo) {
  const dep = departamento(depId);
  const d = dondeSePierde(p);
  const fila = d.filas.find((f) => f.id === depId);
  const obj = numero(mj.objetivo, 1);
  return `${encabezado(dep, p, { informe: false })}

Tu trabajo ahora: el taller de mejora (ronda ${mj.ronda} de ${mj.rondas}). ${encargoMejora(p, mj)}
Tú le pusiste ${fila?.nota != null ? `${numero(fila.nota, 1)}/5` : 'tu nota'}. Dirección necesita tu criterio de especialista, con los datos de tu informe: qué tendría que ser verdad para que tú pusieras ${obj} o más, qué se consigue cambiando el negocio y qué solo con pruebas reales. Sé exigente: lo que digas aquí es lo que vas a exigir cuando revalides.
En este paso no buscas en internet: trabaja con tu informe (y sus fuentes) y con lo que saben los demás departamentos. Después Espionaje comprobará en la web las alternativas que propongas.

${bloquePerdida(p, d)}
${bloqueMotor(p)}
## Números clave (calculados)
${numerosClave(p)}

## Tu informe
"""
${recortarTexto(cuerpoDe(p.archivos[dep.archivo]), 14000)}
"""

## Lo que han concluido los demás departamentos
${resumenFases(p, [depId])}
${bloqueOriginal(dep, p, 8000)}${bloqueProbado(previo, mj)}${bloqueLimites(mj)}
Responde:
1. "para_4_5": 2-5 condiciones medibles, con cifras, que tendrían que cumplirse para que pusieras ${obj} o más (bien: "compra realista de al menos el 12 % con la caja a 14 €"; mal: "más demanda").
2. "bloqueantes": cada cosa que hoy te baja la nota, con su tipo: "diseño" si se arregla cambiando el negocio (precio, producto, público, canal, formato, costes, local, proveedores), "prueba" si solo se cierra con algo del mundo real (una carta de intención, una preventa cobrada, un presupuesto firmado, una respuesta por escrito de un organismo) o "límite" si depende de la situación del usuario (su dinero, su tiempo, su contrato). Para "prueba" y "límite": qué tiene que hacer el usuario, cuánto cuesta y cuánto tarda.
3. "cambios": los 2-4 cambios concretos del negocio que más subirían tu nota, con cifras, y hasta cuánto. Ten en cuenta todo el motor del negocio: un precio que sube el margen pero que sus clientes no aceptan, o un público más pequeño que nadie ha contado, baja la nota de otros departamentos.
4. "techo": la nota más alta que pondrías solo con cambios de diseño (sin pruebas reales), y por qué.
5. "alternativas": 1-3 formas de ganar dinero con lo que ya tiene el usuario (lo que sabe hacer, sus contactos, su zona, su dinero) que existan de verdad en este sector y que puntuarían más en tu departamento. Tienen que ser distintas de verdad del negocio de ahora (otro cliente, otro producto u otra forma de cobrar o de llegar a la gente), no el mismo negocio con otro precio. Di qué es, a quién se vende, cómo cobra y qué factor del motor del negocio mejora ("ataca": a cuánta gente llega, cuántos compran, el precio, lo que deja cada venta o si repiten). Nada de ideas de papel: si das un ejemplo concreto, que esté en tu informe o márcalo [POR VERIFICAR].

No inventes cifras: lo que no esté en tu informe ni en los datos del usuario va como [SUPUESTO] o [POR VERIFICAR].

Responde solo con este bloque:
\`\`\`json
{
  "para_4_5": ["Compra realista de al menos el 12 % con la caja a 14 €", "Al menos 30 encargos pagados por adelantado antes de abrir"],
  "bloqueantes": [{"texto": "Nadie ha pagado todavía por adelantado", "tipo": "prueba", "que_hacer": "Preventa de 30 cajas a vecinos y oficinas", "coste": "50 € en carteles", "plazo": "3 semanas"}],
  "cambios": [{"cambio": "Vender por encargo con recogida en lugar de tienda abierta", "sube": "de 2,7 a 3,6", "por_que": "Quita la demanda que no está probada del local"}],
  "techo": 3.6,
  "techo_por_que": "Sin ventas reales no puedo dar por probado que repitan",
  "alternativas": [{"nombre": "Bandejas para oficinas", "que_es": "Croquetas para reuniones y eventos de empresa", "a_quien": "Oficinas del barrio con más de 20 empleados", "como_cobra": "Por bandeja, pago al encargar", "ataca": "el precio y si repiten", "por_que": "Ticket más alto y pedidos repetidos"}]
}
\`\`\``;
}

export function procesarTallerDepartamento(p, depId, respuesta) {
  const { datos, error } = separarRespuesta(respuesta);
  const sala = departamento(depId).sala;
  if (!datos) throw new ErrorValidador(`${sala} no trae sus datos (${error}).`);
  const techo = num(datos.techo, null);
  const fila = dondeSePierde(p).filas.find((f) => f.id === depId);
  const r = {
    id: depId,
    nota: fila?.nota ?? null,
    para45: lista(datos.para_4_5).map((x) => texto(x, 240)).filter(Boolean).slice(0, 5),
    bloqueantes: lista(datos.bloqueantes)
      .filter(Boolean)
      .slice(0, 8)
      .map((b) => (typeof b === 'string' ? { texto: texto(b, 240), tipo: 'diseno' } : { texto: texto(b.texto, 240), tipo: tipoBloqueo(b.tipo), queHacer: texto(b.que_hacer, 240), coste: texto(b.coste, 80), plazo: texto(b.plazo, 80) }))
      .filter((b) => b.texto),
    cambios: lista(datos.cambios)
      .filter(Boolean)
      .slice(0, 4)
      .map((c) => (typeof c === 'string' ? { cambio: texto(c, 300) } : { cambio: texto(c.cambio, 300), sube: texto(c.sube, 60), porQue: texto(c.por_que, 240) }))
      .filter((c) => c.cambio),
    techo: techo == null ? null : Math.min(5, Math.max(0, redondear(techo, 1))),
    techoPorQue: texto(datos.techo_por_que, 300),
    alternativas: lista(datos.alternativas)
      .filter((a) => a && (a.nombre || a.que_es))
      .slice(0, 3)
      .map((a) => ({ nombre: texto(a.nombre || a.que_es, 100), queEs: texto(a.que_es, 300), aQuien: texto(a.a_quien, 160), comoCobra: texto(a.como_cobra, 160), ataca: texto(a.ataca, 120), porQue: texto(a.por_que, 240), de: depId })),
  };
  if (!r.para45.length && !r.cambios.length) throw new ErrorValidador(`${sala} no dice qué le haría falta.`);
  return r;
}

// Las alternativas que se investigan: por turnos (la primera de cada departamento, luego la segunda...),
// sin repetir, hasta 5.
export function alternativasTaller(departamentos, max = 5) {
  const porDep = Object.values(departamentos || {}).map((d) => lista(d?.alternativas));
  const vistas = new Set();
  const salida = [];
  for (let i = 0; i < 3 && salida.length < max; i++) {
    for (const xs of porDep) {
      const a = xs[i];
      const k = a ? slugify(a.nombre).slice(0, 40) : '';
      if (!a || !k || vistas.has(k)) continue;
      vistas.add(k);
      salida.push(a);
      if (salida.length >= max) break;
    }
  }
  return salida.map((a, i) => ({ ...a, id: `A${i + 1}` }));
}

// ----- 2. Espionaje comprueba en la web si las alternativas existen y ganan dinero -----

export function promptTallerInvestigacion(p, mj, alternativas) {
  const dep = departamento('competencia');
  const lugar = lugarDe(p) || p.ficha?.mercado || 'su mercado';
  return `${encabezado(dep, p, { informe: false })}

Tu trabajo ahora: investigar en la web para el taller de mejora (ronda ${mj.ronda} de ${mj.rondas}). ${encargoMejora(p, mj)}
Dirección va a elegir cómo cambiar el negocio y no quiere ideas de papel: quiere ver negocios reales que ya lo hacen, a qué precio, con qué costes y con qué demanda.

## Las alternativas que proponen los departamentos
${alternativas.map((a) => `- [${a.id}] ${a.nombre}: ${a.queEs || '—'}${a.aQuien ? ` Para: ${a.aQuien}.` : ''}${a.comoCobra ? ` Cobra: ${a.comoCobra}.` : ''}${a.ataca ? ` Mejora: ${a.ataca}.` : ''} (la propone ${departamento(a.de)?.sala || 'un departamento'})`).join('\n') || '- (ninguna)'}
- [ACTUAL] El negocio de ahora, arreglado: quién lo hace ya y cómo gana dinero.

## Lo que ya sabe la oficina
${contexto(p, ['competencia'], 3000)}

Para cada alternativa (y para [ACTUAL]):
- 2-3 negocios reales que ya lo hagan en ${lugar} (o, si no hay, en un mercado parecido, y dilo): nombre, enlace, fecha, qué venden y a qué precio. Abre con leer_paginas las páginas de las que saques precios.
- Señales de demanda, con su enlace: clientes con nombre, reseñas, ofertas de empleo, licitaciones, foros; y, si lo encuentras, cuántos clientes posibles hay en ${lugar} (con su fuente).
- Lo que cuesta montarlo (herramientas, licencias, seguros, permisos) y lo que cuesta llegar a los clientes (anuncios, comisiones, ferias), si lo encuentras, con su enlace y su fecha.
- Lo que lo complica: normas, permisos, competidores grandes.
- La conclusión: "existe y gana dinero", "existe pero no se ve si gana" o "no encuentro a nadie que lo haga".
Si no encuentras algo, dilo: no rellenes. Cada dato con su enlace (solo enlaces que te hayan devuelto las herramientas) y su fecha; lo de hace más de 2 años no vale como prueba de precios. Céntrate en lo que decide: mejor 3 datos comprobados que 10 dudosos.

Responde solo con este bloque, sin informe:
\`\`\`json
{
  "alternativas": [{
    "id": "A1",
    "conclusion": "existe y gana dinero",
    "comparables": [{"nombre": "Obrador La Masa", "url": "https://...", "fecha": "2026-09", "que_hace": "Cajas por encargo para oficinas", "precio": "18 € la caja de 12"}],
    "demanda": [{"senal": "120 reseñas en Google en 2026", "url": "https://..."}],
    "costes": [{"concepto": "Obrador compartido por horas", "importe": 15, "unidad": "€/hora", "url": "https://...", "fecha": "2026-10"}],
    "complica": ["Registro sanitario del obrador"],
    "resumen": "Dos obradores lo hacen en Madrid a 16-18 € la caja y tienen pedidos de oficinas."
  }]
}
\`\`\``;
}

// Solo cuentan como comprobados los enlaces que ha visto la oficina (conocidas: Map de enlacesComprobados).
export function procesarTallerInvestigacion(respuesta, alternativas, conocidas) {
  const { datos, error } = separarRespuesta(respuesta);
  if (!datos) throw new ErrorValidador(`La investigación no trae sus datos (${error}).`);
  const enlace = (o) => {
    const u = typeof o?.url === 'string' && /^https?:\/\//i.test(o.url.trim()) ? o.url.trim().slice(0, 400) : null;
    const k = u ? normalizarUrl(u) : null;
    return { url: u, comprobado: Boolean(k && conocidas?.has(k)) };
  };
  const porId = new Map(lista(datos.alternativas).filter(Boolean).map((x) => [String(x.id || '').trim().toUpperCase(), x]));
  const todas = [...alternativas, { id: 'ACTUAL', nombre: 'El negocio de ahora, arreglado', de: null }];
  return todas.map((a) => {
    const x = porId.get(a.id) || {};
    return {
      id: a.id,
      nombre: a.nombre,
      de: a.de || null,
      conclusion: texto(x.conclusion, 60) || 'sin investigar',
      comparables: lista(x.comparables).filter((c) => c && c.nombre).slice(0, 4).map((c) => ({ nombre: texto(c.nombre, 80), ...enlace(c), fecha: texto(c.fecha, 20) || null, queHace: texto(c.que_hace, 200), precio: texto(c.precio, 100) })),
      demanda: lista(x.demanda).filter((s) => s && s.senal).slice(0, 4).map((s) => ({ senal: texto(s.senal, 200), ...enlace(s) })),
      costes: lista(x.costes).filter((c) => c && c.concepto).slice(0, 5).map((c) => ({ concepto: texto(c.concepto, 120), importe: num(c.importe, null), unidad: texto(c.unidad, 30), ...enlace(c), fecha: texto(c.fecha, 20) || null })),
      complica: lista(x.complica).map((c) => texto(c, 200)).filter(Boolean).slice(0, 4),
      resumen: texto(x.resumen, 400),
    };
  });
}

// ----- 3. Dirección diseña tres caminos con sus cifras; las cuentas las hace la oficina -----

export function promptTallerCaminos(p, mj, previo, t) {
  const dep = departamento('veredicto');
  const d = dondeSePierde(p);
  const m = p.ficha?.moneda || 'EUR';
  const obj = numero(mj.objetivo, 1);
  const { conIva } = ivaDe(p);
  const cfg = jsonDe(p.archivos, 'clientes/segmentos.json');
  const pob = jsonDe(p.archivos, 'clientes/poblacion.json');
  const segmentos = lista(cfg?.segmentos).map((s) => `- [${s.id}] ${s.nombre}${s.descripcion ? `: ${texto(s.descripcion, 160)}` : ''}`).join('\n');
  const tipos =
    mj.camino === 'arreglar'
      ? 'tres formas distintas de arreglar la idea tal como es (el mismo negocio para el mismo cliente), todas con "tipo": "arreglar"'
      : mj.camino === 'simple'
        ? 'tres formas distintas de hacerlo pequeño y simple, con poco coste fijo y dinero pronto (sin local o con el mínimo, poca gama, venta por adelantado o por encargo), todas con "tipo": "simple"'
        : 'tres caminos distintos: uno que arregla la idea tal como es ("tipo": "arreglar"); uno pequeño y simple que dé dinero pronto con poco riesgo ("simple"); y el giro que mejor aproveche lo que ya tiene el usuario ("giro")';
  return `${encabezado(dep, p, { informe: false })}

Tu trabajo ahora: diseñar los caminos del taller de mejora (ronda ${mj.ronda} de ${mj.rondas}). ${encargoMejora(p, mj)}
Los departamentos han dicho qué les haría falta para poner ${obj} y Espionaje ha buscado en la web negocios reales que ya hacen cada alternativa. Con eso, diseña ${tipos}. Tienen que ser distintos de verdad entre sí (otro cliente, otro producto, otra forma de cobrar o de llegar a la gente), no tres variantes del mismo. Si una alternativa no existe de verdad en el mercado, no la elijas sin decirlo.
Después la oficina probará cada camino con sus simuladores: las mismas personas simuladas verán tu oferta y tu precio, el mercado se simulará con sus respuestas y la calculadora hará las cuentas con tus cifras. Lo de ahora se prueba igual. Solo podrá seguir un camino que en esa prueba mejore lo de ahora: más resultado en el año 1, sin que compren menos, con un precio dentro de lo que aceptan sus clientes y sin necesitar bastante más dinero. Diseña para mejorar de verdad lo que mide el motor del negocio, sobre todo el factor que más limita.

${bloquePerdida(p, d)}
${bloqueMotor(p)}
## Lo que pide cada departamento para un ${obj}
${bloqueDepartamentosTaller(t)}

## Lo que ha encontrado Espionaje en la web
${bloqueInvestigacionTaller(t)}

## Números clave (calculados)
${numerosClave(p)}

## Los grupos de clientes de ahora (la muestra simulada)
${segmentos || '(no hay grupos)'}${pob?.total != null ? `\nEn total: ${numero(pob.total)} personas o empresas.` : ''}

## Lo que han concluido los departamentos
${resumenFases(p)}
${bloqueOriginal(dep, p)}${bloqueProbado(previo, mj)}${bloqueLimites(mj)}
Para cada camino:
- Qué cambia exactamente, con cifras: producto, precio, público, canal, formato, local o sin local, equipo, proveedores, dinero. Apóyate en lo que ha encontrado Espionaje (con sus enlaces) y en los datos de los departamentos.
- "oferta": lo que verán las personas simuladas, como lo vería un cliente: el producto en una frase, el precio que paga el cliente (${conIva ? 'con IVA' : 'sin IVA'}, como en precio.json) y el contexto (cómo, dónde y cuándo se compra).
- "publico": "el mismo" (los mismos clientes de ahora), "una parte" (solo algunos de los grupos de arriba: pon sus ids en "segmentos") u "otro" (clientes que no están en la muestra: no se puede probar con ella y no podrá seguir en esta ronda). Al menos dos de los tres caminos tienen que poderse probar con la muestra de ahora.
- Qué condiciones de los departamentos cumple y cuáles no ("cumple", "no_cumple"): copia las condiciones tal cual, con el nombre del departamento delante.
- Qué bloqueantes resuelve y cuáles quedan, con su tipo ("diseño", "prueba" o "límite"). Uno de tipo "prueba" no se resuelve sobre el papel.
- Las cifras para las cuentas (las hace la oficina en código: tú no sumes): coste directo por venta, comisión por venta (fracción del precio, como 0.03, o importe), todos los costes fijos al mes del camino (también los que no cambian; sin el marketing ni el sueldo del usuario) e inversión inicial; si cambia, "marketing_mes" (lo que se gasta al mes en captar clientes) y "alcance" (a cuántas personas nuevas llega cada mes). No quites costes obligatorios (seguros, altas, licencias, impuestos) para que salgan mejor las cuentas. Cada cifra con su "fuente": un enlace de los departamentos o de Espionaje, "usuario: ...", "cálculo: ..." (con los enlaces de sus datos) o "[SUPUESTO] por qué". Un alcance sin fuente no cuenta en la prueba: se usa el de ahora. Las ventas no las pongas: salen de la simulación.
- Lo que tiene que hacer el usuario en el mundo real: qué, cuánto cuesta, cuánto tarda y qué resultado hace falta para seguir.
- Los riesgos y tu nota estimada (tu apuesta, no una nota).
No inventes datos: un local, un proveedor, un precio o una norma que no estén en los informes ni en la investigación van como "por confirmar" o [SUPUESTO]. Moneda: ${m}.

Responde solo con este bloque:
\`\`\`json
{
  "diagnostico": ["Finanzas en rojo: faltan 30.000 € para abrir el local", "..."],
  "caminos": [{
    "id": "A", "tipo": "simple", "nombre": "Por encargo desde un obrador compartido", "resumen": "Una frase.",
    "cambios": ["Sin local: obrador compartido por horas", "Caja de 12 a 15 €, pago al encargar"],
    "oferta": {"producto": "Caja de 12 croquetas caseras por encargo, recogida en el obrador o envío en el barrio", "precio": 15, "fuente_precio": "decisión: cerca del precio de la competencia (https://...)", "contexto": "Se encarga por WhatsApp o web con 24 h de antelación y se paga al encargar"},
    "publico": "una parte", "segmentos": ["vecinos_jovenes", "oficinas"],
    "cumple": ["Finanzas: inversión por debajo de 2.000 €"], "no_cumple": ["Sala de clientes: demanda probada con preventas"],
    "resuelve": ["Faltan 30.000 € para abrir"], "quedan": [{"texto": "Nadie ha pagado todavía por adelantado", "tipo": "prueba"}],
    "cuentas": {
      "unidad": "cajas",
      "coste_venta": {"valor": 4.5, "fuente": "https://..."},
      "comision": {"valor": 0.012, "fuente": "https://..."},
      "fijos_mes": [{"concepto": "Obrador 20 h al mes", "importe": 300, "fuente": "https://..."}, {"concepto": "Seguro de responsabilidad civil", "importe": 25, "fuente": "https://..."}],
      "inversion": [{"concepto": "Envases y registro sanitario", "importe": 900, "fuente": "[SUPUESTO] por confirmar con el ayuntamiento"}],
      "marketing_mes": {"valor": 100, "fuente": "decisión: carteles y redes del barrio"},
      "alcance": {"nuevas_personas_mes": [800, 600, 400], "fuente": "cálculo: 2.000 buzones al mes con una respuesta del 40 % (https://...)"}
    },
    "tu_parte": [{"accion": "Reserva dos turnos de prueba en un obrador", "coste": "60 €", "plazo": "1 semana", "resultado": "Sacar 40 cajas en 4 horas"}],
    "riesgos": "...", "nota_estimada": 3.9
  }]
}
\`\`\``;
}

export function procesarTallerCaminos(p, respuesta, mj) {
  const { datos, error } = separarRespuesta(respuesta);
  if (!datos) throw new ErrorValidador(`Los caminos no traen sus datos (${error}).`);
  const cifra = (x) => (x && typeof x === 'object' ? { valor: num(x.valor ?? x.importe, null), fuente: texto(x.fuente, 300) } : { valor: num(x, null), fuente: '' });
  const partidas = (xs) => lista(xs).filter((x) => x && (x.concepto || x.importe != null)).slice(0, 12).map((x) => ({ concepto: texto(x.concepto, 120) || 'Sin nombre', importe: num(x.importe ?? x.valor, 0), fuente: texto(x.fuente, 300) }));
  const ids = new Set(lista(jsonDe(p.archivos, 'clientes/segmentos.json')?.segmentos).map((s) => s.id));
  const porDefecto = mj?.camino === 'simple' ? 'simple' : 'arreglar';
  const usados = new Set();
  const caminos = lista(datos.caminos)
    .filter((c) => c && (c.nombre || c.resumen))
    .slice(0, 3)
    .map((c, i) => {
      const k = c.cuentas || {};
      const o = c.oferta && typeof c.oferta === 'object' ? c.oferta : {};
      const n = num(c.nota_estimada, null);
      let id = texto(c.id, 4).toUpperCase() || String.fromCharCode(65 + i);
      if (usados.has(id)) id = String.fromCharCode(65 + i);
      usados.add(id);
      const segmentos = [...new Set(lista(c.segmentos).map((x) => String(x)).filter((x) => ids.has(x)))];
      const pub = sinAcentos(c.publico);
      const publico = pub.startsWith('otro') ? 'otro' : (pub.includes('parte') || pub.includes('algun')) && segmentos.length && segmentos.length < ids.size ? 'parte' : 'mismo';
      const precio = num(o.precio, null) != null ? { valor: num(o.precio), fuente: texto(o.fuente_precio, 300) || cifra(k.precio).fuente } : cifra(k.precio);
      const nuevas = k.alcance && typeof k.alcance === 'object' ? k.alcance.nuevas_personas_mes : null;
      const lista24 = (Array.isArray(nuevas) ? nuevas : num(nuevas, null) != null ? [nuevas] : []).slice(0, 24).map((x) => Math.max(0, num(x, 0)));
      const alcance = lista24.length && lista24.some((x) => x > 0) ? { nuevas_personas_mes: lista24, fuente: texto(k.alcance.fuente, 300) } : null;
      return {
        id,
        tipo: ['arreglar', 'simple', 'giro'].includes(c.tipo) ? c.tipo : porDefecto,
        nombre: texto(c.nombre || c.resumen, 120),
        resumen: texto(c.resumen, 400),
        cambios: lista(c.cambios).map((x) => texto(x, 400)).filter(Boolean).slice(0, 25),
        oferta: { producto: texto(o.producto, 300) || texto(c.nombre, 120), precio: precio.valor, contexto: texto(o.contexto, 600) },
        publico,
        segmentos: publico === 'parte' ? segmentos : [],
        cumple: lista(c.cumple).map((x) => texto(x, 240)).filter(Boolean).slice(0, 12),
        noCumple: lista(c.no_cumple).map((x) => texto(x, 240)).filter(Boolean).slice(0, 12),
        resuelve: lista(c.resuelve).map((x) => texto(x, 240)).filter(Boolean).slice(0, 10),
        quedan: lista(c.quedan)
          .filter(Boolean)
          .slice(0, 10)
          .map((q) => (typeof q === 'string' ? { texto: texto(q, 240), tipo: 'diseno' } : { texto: texto(q.texto, 240), tipo: tipoBloqueo(q.tipo) }))
          .filter((q) => q.texto),
        cuentas: {
          unidad: texto(k.unidad, 40) || 'ventas',
          precio,
          costeVenta: cifra(k.coste_venta),
          comision: cifra(k.comision),
          fijosMes: partidas(k.fijos_mes),
          fijosDados: Array.isArray(k.fijos_mes),
          inversion: partidas(k.inversion),
          inversionDada: Array.isArray(k.inversion),
          marketingMes: k.marketing_mes != null ? cifra(k.marketing_mes) : null,
          alcance,
        },
        tuParte: tareas(c.tu_parte),
        riesgos: texto(c.riesgos, 500),
        notaEstimada: n == null ? null : Math.min(5, Math.max(0, redondear(n, 1))),
      };
    });
  if (!caminos.length) throw new ErrorValidador('El taller no trae ningún camino.');
  return { diagnostico: lista(datos.diagnostico).map((x) => texto(x, 300)).filter(Boolean).slice(0, 8), caminos };
}

// Las cuentas por venta de un camino, en código: lo que deja cada venta (sin IVA y después de su coste y
// comisión), cuántas ventas al mes cubren los fijos, lo que falta de dinero propio y cuántas de sus cifras
// de dinero tienen fuente. Lo que vende lo dice la prueba con los simuladores, no el camino.
export function cuentasCamino(c, { capital = null, comprobadas = null, conIva = false, iva = 0 } = {}) {
  const k = c?.cuentas || {};
  const bruto = k.precio?.valor ?? null;
  const neto = bruto == null ? null : conIva ? bruto / (1 + (iva || 0)) : bruto;
  const coste = k.costeVenta?.valor ?? 0;
  const com = k.comision?.valor ?? 0;
  // Como en la calculadora: la comisión se cobra sobre lo que paga el cliente.
  const comision = bruto != null && com > 0 && com < 1 ? bruto * com : com;
  // Sin redondear hasta el final: un céntimo por venta son euros al mes.
  const margenExacto = neto == null ? null : neto - coste - comision;
  const margen = margenExacto == null ? null : redondear(margenExacto, 2);
  const marketing = k.marketingMes?.valor ?? 0;
  const fijos = redondear(lista(k.fijosMes).reduce((s, x) => s + (x.importe || 0), 0), 2);
  const inversion = redondear(lista(k.inversion).reduce((s, x) => s + (x.importe || 0), 0), 2);
  const equilibrio = margenExacto != null && margenExacto > 0 ? redondear((fijos + marketing) / margenExacto, 1) : null;
  const faltan = capital != null ? redondear(Math.max(0, inversion - capital), 2) : null;
  // Como en las cuentas del proyecto: tienen que tener fuente el dinero de la inversión, los costes fijos,
  // el coste por venta y las comisiones (el precio es una decisión y las ventas salen de la simulación).
  const cifras = [k.costeVenta, ...(k.comision?.valor ? [k.comision] : []), ...lista(k.fijosMes), ...lista(k.inversion)].filter((x) => x && (x.valor != null || x.importe != null));
  const conFuente = cifras.filter((x) => esFundado(origenDe(x.fuente, { comprobadas }))).length;
  const avisos = [];
  if (bruto == null) avisos.push('sin precio: no se pueden hacer las cuentas');
  if (margen != null && margen <= 0) avisos.push('cada venta pierde dinero');
  if (faltan != null && faltan > 0) avisos.push(`faltan ${numero(faltan, 0)} de dinero propio para empezar`);
  if (cifras.length && conFuente / cifras.length < 0.8) avisos.push('menos del 80 % de sus cifras de dinero tiene fuente');
  return { margen, fijos, marketing, inversion, equilibrio, faltan, conFuente, total: cifras.length, avisos };
}

// ----- 4. La prueba con los simuladores de la oficina -----
// Cada camino se prueba con los mismos instrumentos que luego lo puntúan: las mismas personas simuladas
// responden a su oferta, el mercado se simula con esas respuestas y la calculadora hace las cuentas con sus
// cifras. Lo de ahora se prueba igual, con lo que esas mismas personas ya respondieron.

// Los ids de las personas que ya respondieron a la oferta de ahora.
function idsConRespuesta(p) {
  const ids = new Set();
  for (const [ruta, t] of Object.entries(p.archivos || {})) {
    if (!/^clientes\/respuestas-\d+\.jsonl$/.test(ruta)) continue;
    for (const l of String(t).split('\n')) {
      try {
        const o = JSON.parse(l);
        if (o?.id) ids.add(o.id);
      } catch {
        // línea vacía o a medias
      }
    }
  }
  return ids;
}

// Hasta 25 personas de la muestra de clientes que ya respondieron, repartidas por toda ella (o solo las
// de unos grupos).
export function muestraPrueba(p, segmentos = null, max = PRUEBA_PERSONAS) {
  const conRespuesta = idsConRespuesta(p);
  const todas = lista(jsonDe(p.archivos, 'clientes/personas.json')?.personas).filter((x) => x && x.id && conRespuesta.has(x.id));
  const xs = lista(segmentos).length ? todas.filter((x) => segmentos.includes(x.segmento)) : todas;
  if (xs.length <= max) return xs;
  const paso = xs.length / max;
  return Array.from({ length: max }, (_, i) => xs[Math.floor(i * paso)]);
}

// Lo que esas personas ya respondieron a la oferta de ahora (las líneas de clientes/respuestas-*.jsonl).
export function respuestasDe(p, ids) {
  const quiero = new Set(ids);
  const vistas = new Set();
  const lineas = [];
  for (const [ruta, t] of Object.entries(p.archivos || {})) {
    if (!/^clientes\/respuestas-\d+\.jsonl$/.test(ruta)) continue;
    for (const l of String(t).split('\n')) {
      const s = l.trim();
      if (!s) continue;
      try {
        const o = JSON.parse(s);
        if (o && quiero.has(o.id) && !vistas.has(o.id)) {
          vistas.add(o.id);
          lineas.push(s);
        }
      } catch {
        // línea a medias
      }
    }
  }
  return lineas;
}

// La oferta que verán las personas con un camino.
export function cfgDeCamino(cfg, c) {
  const segs = lista(c?.segmentos);
  return {
    ...cfg,
    producto: c?.oferta?.producto || c?.nombre || cfg.producto,
    precio_referencia: c?.oferta?.precio ?? c?.cuentas?.precio?.valor ?? cfg.precio_referencia ?? null,
    contexto: c?.oferta?.contexto || cfg.contexto,
    segmentos: c?.publico === 'parte' && segs.length ? lista(cfg.segmentos).filter((s) => segs.includes(s.id)) : cfg.segmentos,
    version_oferta: `taller-${c?.id || 'x'}`,
  };
}

// Con un público más pequeño (solo unos grupos), el mercado es solo su parte, con los pesos de los datos reales.
export function poblacionDeCamino(pob, cfg, segs) {
  if (!pob || !lista(segs).length) return pob;
  const clave = (x) => sinAcentos(x).replace(/[^a-z0-9]+/g, '');
  const real = (s) => lista(pob.segmentos).find((x) => (x.id && s.id && clave(x.id) === clave(s.id)) || (x.nombre && s.nombre && clave(x.nombre) === clave(s.nombre)));
  const peso = (s) => Math.max(0, num(real(s)?.peso, num(s.peso, 1)));
  const todos = lista(cfg?.segmentos);
  const total = todos.reduce((t, s) => t + peso(s), 0);
  const parte = todos.filter((s) => segs.includes(s.id)).reduce((t, s) => t + peso(s), 0);
  if (!(total > 0) || !(parte > 0)) return pob;
  const f = parte / total;
  return {
    ...pob,
    total: Math.max(1, Math.round(num(pob.total, 0) * f)),
    rango: Array.isArray(pob.rango) ? pob.rango.map((x) => Math.max(1, Math.round(num(x, 0) * f))) : pob.rango,
    descripcion: `${pob.descripcion || ''} (solo los grupos del camino: el ${numero(f * 100, 0)} %)`.trim(),
  };
}

// El precio principal de precio.json (el de más peso en la mezcla), como lo usa el mercado.
function precioPrincipalDe(precio) {
  const xs = lista(precio?.productos).filter((x) => num(x.precio, 0) > 0);
  if (!xs.length) return null;
  return num([...xs].sort((a, b) => num(b.mezcla, 0) - num(a.mezcla, 0))[0].precio, null);
}

// La sala de clientes con solo unas respuestas (las de la prueba) y, si se da, otra oferta.
function clientesDe(p, lineas, cfg = null) {
  const archivos = { ...p.archivos };
  for (const r of Object.keys(archivos)) if (/^clientes\/respuestas.*\.jsonl?$/i.test(r)) delete archivos[r];
  archivos['clientes/respuestas-1.jsonl'] = `${lista(lineas).join('\n')}\n`;
  if (cfg) archivos['clientes/segmentos.json'] = JSON.stringify(cfg);
  return { archivos, ...analizarClientes(p, archivos) };
}

// Prueba un camino (o lo de ahora, sin camino) con los simuladores de la oficina: clientes, mercado y cuentas.
// lineas: las respuestas de las personas de la prueba (una línea JSON por persona). lineasAhora: lo que esas
// mismas personas respondieron a la oferta de ahora (para comparar la compra con el mismo público).
export async function probarConSimuladores(p, sup, { camino = null, lineas = [], lineasAhora = null, comprobadas = null, signal = null } = {}) {
  const cfg0 = jsonDe(p.archivos, 'clientes/segmentos.json');
  if (!cfg0) throw new ErrorValidador('no hay grupos de clientes con los que probar');
  if (!sup) throw new ErrorValidador('no hay supuestos de las cuentas (finanzas-supuestos.json)');
  const c = camino;
  const conocidas = comprobadas || enlacesComprobados(p);
  const cfg = c ? cfgDeCamino(cfg0, c) : cfg0;
  const precio0 = jsonDe(p.archivos, 'precio.json');
  const mkt0 = jsonDe(p.archivos, 'marketing.json');
  const pob0 = jsonDe(p.archivos, 'clientes/poblacion.json');
  const ops = jsonDe(p.archivos, 'operaciones.json');
  const k = c?.cuentas || {};
  const precioCamino = c ? num(c.oferta?.precio ?? k.precio?.valor, null) : null;
  if (c && !(precioCamino > 0)) throw new ErrorValidador('el camino no dice su precio');
  const producto = c ? { nombre: cfg.producto, precio: precioCamino, coste_unitario: k.costeVenta?.valor ?? 0, mezcla: 1 } : null;
  const precio = c ? { ...(precio0 || { moneda: p.ficha?.moneda || 'EUR' }), productos: [producto] } : precio0;
  // El alcance que propone el camino solo cuenta si tiene fuente; si no, se usa el de ahora.
  const alcanceOk = Boolean(c && k.alcance && esFundado(origenDe(k.alcance.fuente, { comprobadas: conocidas })));
  const mkt = c && mkt0
    ? {
        ...mkt0,
        ...(k.marketingMes?.valor != null ? { presupuesto_mensual: [k.marketingMes.valor] } : {}),
        ...(alcanceOk ? { alcance: { ...(mkt0.alcance || {}), nuevas_personas_mes: k.alcance.nuevas_personas_mes, fuentes: [k.alcance.fuente] } } : {}),
      }
    : mkt0;
  const pob = c && c.publico === 'parte' ? poblacionDeCamino(pob0, cfg0, c.segmentos) : pob0;
  const cli = clientesDe(p, lineas, c ? cfg : null);
  const n = lista(cli.d.respuestas).length;
  if (n < 10) throw new ErrorValidador(`solo ${n} respuestas válidas (hacen falta 10)`);
  const archivos = cli.archivos;
  if (precio) archivos['precio.json'] = JSON.stringify(precio);
  if (mkt) archivos['marketing.json'] = JSON.stringify(mkt);
  if (pob) archivos['clientes/poblacion.json'] = JSON.stringify(pob);
  const pp = { ...p, archivos };
  // Las cuentas del camino: sus precios, costes e inversión en lugar de los de ahora (el sueldo del usuario se queda).
  const sustituir = { ...(sup.sustituir || {}) };
  const supP = { ...sup, demanda: { ...(sup.demanda || {}), origen: 'mercado' } };
  if (c) {
    sustituir.productos = [producto];
    if (k.inversionDada || lista(k.inversion).length) {
      sustituir.inversion_inicial = lista(k.inversion).map((x) => ({ concepto: x.concepto, importe: x.importe }));
      supP.otra_inversion = [];
    }
    if (k.fijosDados || lista(k.fijosMes).length) {
      sustituir.costes_fijos_mensuales = [...lista(k.fijosMes).map((x) => ({ concepto: x.concepto, importe: x.importe, desde: 'apertura' })), ...lista(ops?.costes_fijos_mensuales).filter((f) => f && f.fundador)];
      supP.otros_costes_fijos = lista(sup.otros_costes_fijos).filter((f) => f && f.fundador);
    }
    if (k.comision?.valor != null) sustituir.canales_venta = [{ nombre: 'Cobro', peso: 1, comision: k.comision.valor < 1 ? k.comision.valor : precioCamino > 0 ? k.comision.valor / precioCamino : 0 }];
    if (k.marketingMes?.valor != null) sustituir.presupuesto_mensual = [k.marketingMes.valor];
  }
  supP.sustituir = sustituir;
  const e = prepararMercado({ slug: p.slug, poblacion: pob, cfg, respuestas: cli.d.respuestas, precio, mkt, sup: supP, modo: 'rapido', opciones: PRUEBA_MERCADO, comprobadas: conocidas });
  const merc = informeMercado(await simularMercadoPoco(e, () => {}, signal)).json;
  const calc = calcularFinanzas(pp, supP, [], merc, null);
  const mt = calc.json.escenarios?.base?.metricas || {};
  const abiertas = lista(calc.json.escenarios?.base?.filas).filter((f) => f.abierto !== false);
  const f12 = abiertas.length ? abiertas[Math.min(11, abiertas.length - 1)] : null;
  const pr = calc.json.probabilidad;
  const ventas = Array.isArray(merc.series?.ventas?.p50) ? merc.series.ventas.p50.slice(0, 12).reduce((s, x) => s + num(x, 0), 0) : null;
  const vw = cli.resultados.precio || {};
  const rango = num(vw.pmc, null) != null && num(vw.pme, null) != null ? [redondear(vw.pmc, 2), redondear(vw.pme, 2)] : null;
  const precioOferta = c ? precioCamino : precioPrincipalDe(precio0) ?? num(cfg0.precio_referencia, null);
  const ref = c && lineasAhora ? clientesDe(p, lineasAhora) : null;
  return {
    personas: n,
    compra: num(cli.resultados.compra_estimada, null),
    compraAhora: ref && lista(ref.d.respuestas).length >= 10 ? num(ref.resultados.compra_estimada, null) : null,
    precio: precioOferta,
    rango,
    enRango: rango && precioOferta != null ? (precioOferta < rango[0] - 1e-9 ? 'por debajo' : precioOferta > rango[1] + 1e-9 ? 'por encima' : 'dentro') : null,
    poblacion: num(pob?.total, null),
    alcanceSinFuente: Boolean(c && k.alcance && !alcanceOk),
    conocen12: num(merc.embudo_12?.conocen?.[1], null),
    compran12: num(merc.embudo_12?.compran?.[1], null),
    repiten12: num(merc.embudo_12?.repiten?.[1], null),
    ventas12: ventas == null ? null : redondear(ventas, 1),
    margen: num(calc.json.unitario?.margenUnidad, null),
    anio1: num(mt.anios?.[0]?.resultado, null),
    anio1Rango: Array.isArray(pr?.resultado_anio_1) ? pr.resultado_anio_1 : null,
    faltan: num(mt.faltanConColchon, null),
    mesPositivo: mt.mesPositivo ?? null,
    saleBien: pr?.con_mes_positivo ?? null,
    alMes12: num(f12?.resultadoAntesFundador ?? f12?.resultado, null),
  };
}

// Lo que tiene que cumplir un camino en la prueba para mejorar lo de ahora (base: lo de ahora en la
// misma prueba). Cada condición es lo que miran los departamentos al poner la nota.
export function juicioPrueba(x, base, m = 'EUR') {
  if (!x) return { mejora: false, motivos: ['no se ha probado'] };
  if (x.error) return { mejora: false, motivos: [`no se pudo probar: ${x.error}`] };
  const motivos = [];
  if (x.anio1 == null) motivos.push('no salen las cuentas');
  if (x.enRango && x.enRango !== 'dentro' && x.rango) motivos.push(`el precio (${dinero(x.precio, m, 2)}) está ${x.enRango} de lo que aceptan sus clientes (${dinero(x.rango[0], m)}–${dinero(x.rango[1], m)})`);
  const ref = x.compraAhora ?? base?.compra ?? null;
  if (ref != null && x.compra != null && x.compra < ref - Math.max(0.01, ref * 0.15)) motivos.push(`compran menos: compra realista del ${porcentaje(x.compra, 1)} frente al ${porcentaje(ref, 1)} de ahora`);
  if (base && !base.error && base.anio1 != null && x.anio1 != null) {
    const minimo = base.anio1 + Math.max(100, Math.abs(base.anio1) * 0.1);
    if (x.anio1 < minimo) motivos.push(`el resultado del año 1 (${dinero(x.anio1, m)}) no mejora lo bastante el de ahora (${dinero(base.anio1, m)}): haría falta al menos ${dinero(minimo, m)}`);
  }
  if (base && !base.error && base.faltan != null && x.faltan != null && x.faltan > base.faltan + Math.max(250, Math.abs(base.faltan) * 0.1)) motivos.push(`hace falta más dinero: ${dinero(x.faltan, m)} frente a ${dinero(base.faltan, m)} ahora`);
  return { mejora: !motivos.length, motivos };
}

// Los caminos que mejoran lo de ahora en la prueba, del que más gana al que menos; null si no se pudo
// probar lo de ahora (entonces no hay con qué comparar).
export function caminosQueMejoran(t) {
  const pr = t?.pruebas || {};
  const base = pr.ACTUAL && !pr.ACTUAL.error ? pr.ACTUAL : null;
  if (!base) return null;
  return lista(t?.caminos)
    .filter((c) => juicioPrueba(pr[c.id], base).mejora)
    .sort((a, b) => pr[b.id].anio1 - pr[a.id].anio1)
    .map((c) => c.id);
}

export function tablaPrueba(t, m = 'EUR') {
  const pr = t?.pruebas || {};
  const cols = [{ id: 'ACTUAL', nombre: 'Ahora' }, ...lista(t?.caminos).map((c) => ({ id: c.id, nombre: `${c.id}. ${c.nombre}` }))];
  if (!cols.some((c) => pr[c.id] && !pr[c.id].error)) return '';
  const celda = (x, f) => (!x ? '—' : x.error ? 'no se pudo probar' : f(x));
  const filas = [
    ['Personas que responden', (x) => numero(x.personas)],
    ['Precio', (x) => (x.precio == null ? '—' : dinero(x.precio, m, 2))],
    ['Lo que aceptan sus clientes', (x) => (x.rango ? `${dinero(x.rango[0], m)}–${dinero(x.rango[1], m)}${x.enRango && x.enRango !== 'dentro' ? ` (el precio queda ${x.enRango})` : ''}` : '—')],
    ['Compra realista', (x) => (x.compra == null ? '—' : porcentaje(x.compra, 1))],
    ['Mercado', (x) => (x.poblacion == null ? '—' : numero(x.poblacion))],
    ['Compran en 12 meses', (x) => (x.compran12 == null ? '—' : numero(x.compran12))],
    ['Ventas del año 1', (x) => (x.ventas12 == null ? '—' : numero(x.ventas12, x.ventas12 < 100 ? 1 : 0))],
    ['Deja cada venta', (x) => dineroO(x.margen, m)],
    ['Resultado del año 1', (x) => dineroO(x.anio1, m)],
    ['Te queda al mes en el mes 12', (x) => dineroO(x.alMes12, m)],
    ['Te faltan (con colchón)', (x) => dineroO(x.faltan, m)],
  ];
  const base = pr.ACTUAL && !pr.ACTUAL.error ? pr.ACTUAL : null;
  const juicios = lista(t?.caminos).map((c) => {
    const j = juicioPrueba(pr[c.id], base, m);
    const extra = pr[c.id]?.alcanceSinFuente ? ' El alcance que proponía no tiene fuente: la prueba usa el de ahora.' : '';
    return `- **${c.id}**: ${!base ? 'no se puede comparar (no se pudo probar lo de ahora)' : j.mejora ? 'mejora lo de ahora' : `no mejora lo de ahora: ${j.motivos.join('; ')}`}.${extra}`;
  });
  return `${tablaMd(['', ...cols.map((c) => c.nombre)], filas.map(([nombre, f]) => [nombre, ...cols.map((c) => celda(pr[c.id], f))]))}\n\nCada oferta la ven las mismas personas simuladas (hasta ${PRUEBA_PERSONAS} de la muestra) y la calculadora de la oficina simula el mercado (${numero(PRUEBA_MERCADO.personas)} personas, ${PRUEBA_MERCADO.iteraciones} veces) y hace las cuentas con las cifras de cada camino [SIMULADO]. "Ahora" pasa por la misma prueba, con lo que esas personas ya respondieron, para comparar en igualdad: por eso sus cifras no son exactamente las del informe de finanzas.\n\n${juicios.join('\n')}`;
}

function bloquePrueba(t, p) {
  const tabla = tablaPrueba(t, p.ficha?.moneda || 'EUR');
  if (!tabla) return '\n## La prueba con los simuladores\nNo se ha podido probar ningún camino con los simuladores (faltan la muestra de clientes o los supuestos de las cuentas). Decide con más cuidado todavía y dilo.\n';
  const mejoran = caminosQueMejoran(t);
  return `\n## La prueba con los simuladores (la ha hecho la oficina)\n${tabla}\n\n${mejoran == null ? 'No se pudo probar lo de ahora: no hay con qué comparar.' : mejoran.length ? `Mejoran lo de ahora: ${mejoran.join(', ')}.` : 'Ningún camino mejora lo de ahora en la prueba.'}\n`;
}

// ----- 5. El consejo intenta tumbar los caminos -----

function asesoresDe(p) {
  try {
    const c = p.archivos['consejo.json'] ? JSON.parse(p.archivos['consejo.json']) : null;
    const xs = lista(c?.ronda_1?.votos).map((v) => texto(v.asesor, 80)).filter(Boolean);
    if (xs.length >= 3) return xs;
  } catch {
    // sin consejo legible: los cinco de siempre
  }
  return ['La inversora escéptica', 'El veterano del sector', 'La clienta objetivo', 'La experta en operaciones y normativa', 'El competidor'];
}

export function promptTallerConsejo(p, mj, t) {
  const dep = departamento('consejo');
  const nombres = asesoresDe(p);
  return `${encabezado(dep, p, { informe: false })}

Tu trabajo ahora: el consejo revisa los caminos del taller de mejora (ronda ${mj.ronda} de ${mj.rondas}) antes de gastar una ronda en revalidarlos. ${encargoMejora(p, mj)}
Los asesores son los de la primera votación: ${nombres.join(', ')}. Cada uno con su mirada y por separado. Vuestro papel es encontrar lo que tumba cada camino, no animar: si un camino depende de algo que nadie ha probado, decidlo. Un camino que gana menos que lo de ahora no es una mejora aunque arriesgue menos.
${bloqueMotor(p)}${bloquePrueba(t, p)}
## Los caminos (las cuentas las ha hecho la oficina)
${bloqueCaminosTaller(t, p)}

## Lo que pide cada departamento para un ${numero(mj.objetivo, 1)}
${bloqueDepartamentosTaller(t)}

Para cada camino, cada asesor: voto SÍ (lo haría o lo financiaría así) o NO, nota de 0 a 5, lo que lo tumba (con una cifra o un hecho de esta idea) y qué tendría que pasar para cambiar su voto. Al final, cada asesor dice qué camino elegiría y por qué.

Responde solo con este bloque:
\`\`\`json
{
  "votos": [{"asesor": "${nombres[0]}", "camino": "A", "voto": "NO", "nota": 2.8, "tumba": "Con 260 cajas al mes deja 420 €: no paga ni el tiempo del fundador", "cambiaria_si": "30 encargos pagados en la preventa"}],
  "preferido": [{"asesor": "${nombres[0]}", "camino": "B", "por_que": "..."}]
}
\`\`\``;
}

export function procesarTallerConsejo(respuesta, t) {
  const { datos, error } = separarRespuesta(respuesta);
  if (!datos) throw new ErrorValidador(`El consejo no trae sus datos (${error}).`);
  const ids = new Set(lista(t?.caminos).map((c) => c.id));
  const camino = (v) => String(v?.camino ?? '').trim().toUpperCase();
  const votos = lista(datos.votos)
    .filter((v) => v && ids.has(camino(v)))
    .slice(0, 40)
    .map((v) => ({ asesor: texto(v.asesor, 80), camino: camino(v), voto: /^s/i.test(String(v.voto || '')) ? 'SÍ' : 'NO', nota: Math.min(5, Math.max(0, redondear(num(v.nota, 0), 1))), tumba: texto(v.tumba, 300), cambiariaSi: texto(v.cambiaria_si, 240) }));
  const preferido = lista(datos.preferido)
    .filter((v) => v && ids.has(camino(v)))
    .slice(0, 8)
    .map((v) => ({ asesor: texto(v.asesor, 80), camino: camino(v), porQue: texto(v.por_que, 300) }));
  if (!votos.length) throw new ErrorValidador('El consejo no trae votos.');
  return { votos, preferido };
}

// ----- 6. Dirección elige, dice hasta dónde llega sobre el papel y escribe el plan -----

export function promptTallerDecision(p, mj, previo, t) {
  const dep = departamento('veredicto');
  const d = dondeSePierde(p);
  const obj = numero(mj.objetivo, 1);
  const mejoran = caminosQueMejoran(t);
  const regla =
    mejoran == null
      ? 'No se ha podido probar lo de ahora con los simuladores: elige con más cuidado todavía y dilo en el plan.'
      : mejoran.length
        ? `Solo puedes elegir entre los caminos que mejoran lo de ahora en la prueba: ${mejoran.join(', ')}. Un camino que no mejora en la prueba dejaría el negocio peor: no se revalida.`
        : 'Ningún camino mejora lo de ahora en la prueba: no elijas ninguno ("elegido": "ninguno"). La oficina no gastará una revalidación en algo que lo deja peor. Explica con las cifras de la prueba por qué no mejoran y qué haría falta (cambios o pruebas reales).';
  return `${encabezado(dep, p, { informe: false })}

Tu trabajo ahora: decidir qué camino se revalida y escribir el plan de mejora (ronda ${mj.ronda} de ${mj.rondas}). ${encargoMejora(p, mj)}

${bloquePerdida(p, d)}
${bloqueMotor(p)}${bloquePrueba(t, p)}
## Lo que pide cada departamento para un ${obj}
${bloqueDepartamentosTaller(t)}

## Lo que ha encontrado Espionaje en la web
${bloqueInvestigacionTaller(t)}

## Los caminos (las cuentas las ha hecho la oficina)
${bloqueCaminosTaller(t, p)}

## Lo que dice el consejo
${bloqueConsejoTaller(t)}
${bloqueProbado(previo, mj)}${bloqueLimites(mj)}
${regla}
Elige con estos criterios, en este orden:
1. Lo que mide la prueba con los simuladores frente a lo de ahora: el resultado del año 1, lo que compran, el precio que aceptan y el dinero que falta.
2. Cuánto puede subir la nota de verdad: las condiciones de los departamentos que cumple y los bloqueantes que cierra. Los de tipo "prueba" no se cierran sobre el papel.
3. Lo que tumba cada camino según el consejo.
4. Los límites del usuario${mj.camino !== 'mejor' && CAMINOS_MEJORA[mj.camino] ? ` y el tipo que ha pedido (${CAMINOS_MEJORA[mj.camino]})` : ''}${ganarDe(p) > 0 ? ' y lo que quiere ganar' : ''}.
5. Lo pronto que entra dinero.
Sé honesto con el techo: di la nota más alta a la que puede llegar el camino elegido solo con cambios de diseño (sin pruebas reales) y qué pruebas reales harían falta para pasar de ahí, en orden, con coste y plazo. Si ningún camino puede llegar a ${obj} sobre el papel, dilo claro: el usuario prefiere saberlo a gastar rondas.

Responde así:
1. Primero el plan en Markdown. Empieza por "# Plan de mejora: ronda ${mj.ronda}" y la conclusión en 2-3 frases. Sin bloque --- de cabecera. Unas 1.200 palabras como mucho. Secciones:
- "## Diagnóstico": las 3-5 causas que más bajan la nota y el factor del motor del negocio que más limita, con cifras.
- "## Lo que pide cada departamento": escribe {{DEPARTAMENTOS}} y explica en 2-3 frases qué se arregla cambiando el negocio y qué solo con pruebas reales.
- "## Lo que hay en el mercado": escribe {{INVESTIGACION}} y di qué alternativas existen de verdad (con sus enlaces).
- "## Los tres caminos": cada uno en 3-5 líneas; después escribe {{CUENTAS}}.
- "## La prueba con los simuladores": escribe {{PRUEBA}} y explica en 2-4 frases qué camino mejora lo de ahora y por qué, con sus cifras.
- "## Lo que dice el consejo": escribe {{CONSEJO}} y resume lo que tumba cada camino.
- "## El camino elegido": por qué, con cifras (o, si ninguno mejora, por qué no y qué haría falta).
- "## Hasta dónde llega sobre el papel": el techo y por qué.
- "## Lo que tienes que hacer tú": las pruebas reales en orden, con coste, plazo y el resultado que hace falta para seguir.
2. Después, un bloque \`\`\`json:
{
  "elegido": "${mejoran?.[0] || 'B'}",
  "por_que": "Una o dos frases con cifras.",
  "techo": 3.8,
  "techo_por_que": "...",
  "llega": false,
  "cambios_para_revalidar": "Todos los cambios del camino elegido, escritos como los escribiría el usuario para revalidar: concretos, con cifras y sus fuentes, lo que cambia y lo que se queda igual.",
  "tu_parte": [{"accion": "...", "coste": "...", "plazo": "...", "resultado": "..."}]
}
"llega" dice si crees que el camino elegido puede llegar a ${obj} en la revalidación; "techo" es tu estimación honrada, no una nota.`;
}

// Las tablas del plan, hechas por la oficina con los datos del taller.
export function tablasTaller(t, m = 'EUR') {
  const deps = Object.values(t?.departamentos || {});
  const DEPARTAMENTOS = deps.length ? tablaMd(['Departamento', 'Nota', 'Para un 4,5', 'Techo sin pruebas'], deps.map((x) => [departamento(x.id).sala, notaTexto(x.nota), lista(x.para45).join(' · ') || '—', notaTexto(x.techo)])) : '';
  const inv = lista(t?.investigacion);
  const enl = (c) => (c.url ? `[${String(c.nombre || dominioDe(c.url)).replace(/[[\]|]/g, ' ')}](${c.url})` : c.nombre || '');
  const INVESTIGACION = inv.length
    ? tablaMd(['Alternativa', 'Conclusión', 'Quién lo hace ya', 'Precios'], inv.map((a) => [a.nombre, a.conclusion, a.comparables.map(enl).join(' · ') || '—', a.comparables.map((c) => c.precio).filter(Boolean).join(' · ') || '—']))
    : 'Sin internet: las alternativas no se han comprobado en la web [POR VERIFICAR].';
  const cam = lista(t?.caminos);
  const CUENTAS = cam.length
    ? `${tablaMd(['Camino', 'Deja cada venta', 'Fijos al mes (con marketing)', 'Inversión', 'Ventas al mes para cubrir los fijos', 'Te faltan para empezar', 'Cifras de dinero con fuente'], cam.map((c) => {
        const r = c.r || {};
        return [`${c.id}. ${c.nombre}`, dineroO(r.margen, m), dineroO((r.fijos || 0) + (r.marketing || 0), m), dineroO(r.inversion, m), r.equilibrio == null ? 'imposible' : `${numero(r.equilibrio, 1)} ${c.cuentas?.unidad || 'ventas'}`, dineroO(r.faltan, m), `${r.conFuente ?? 0} de ${r.total ?? 0}`];
      }))}\n\nCuentas por venta de la oficina, con las cifras de cada camino. Lo que vende cada uno lo dice la prueba con los simuladores.`
    : '';
  const votos = lista(t?.consejo?.votos);
  const asesores = [...new Set(votos.map((v) => v.asesor))];
  const CONSEJO = votos.length
    ? tablaMd(['Asesor', ...cam.map((c) => c.id), 'Elegiría'], asesores.map((a) => [a, ...cam.map((c) => {
        const v = votos.find((x) => x.asesor === a && x.camino === c.id);
        return v ? `${numero(v.nota, 1)} ${v.voto}` : '—';
      }), lista(t?.consejo?.preferido).find((x) => x.asesor === a)?.camino || '—']))
    : '';
  const PRUEBA = tablaPrueba(t, m) || 'No se ha podido probar ningún camino con los simuladores.';
  return { DEPARTAMENTOS, INVESTIGACION, CUENTAS, PRUEBA, CONSEJO };
}

const TITULOS_TALLER = { DEPARTAMENTOS: 'Lo que pide cada departamento', INVESTIGACION: 'Lo que hay en el mercado', CUENTAS: 'Los tres caminos', PRUEBA: 'La prueba con los simuladores', CONSEJO: 'Lo que dice el consejo' };

export function procesarTallerDecision(p, respuesta, t, mj) {
  const { informe, datos, error } = separarRespuesta(respuesta);
  if (!datos) throw new ErrorValidador(`El plan de mejora no trae sus datos (${error}).`);
  const caminos = lista(t?.caminos);
  if (!caminos.length) throw new ErrorValidador('El plan de mejora no trae ningún camino.');
  const pedido = String(datos.elegido ?? '').trim().toUpperCase();
  let elegido = caminos.find((c) => c.id === pedido) || null;
  // La prueba manda: solo se revalida un camino que mejore lo de ahora.
  const mejoran = caminosQueMejoran(t);
  let revalidar = true;
  let corregido = null;
  if (mejoran != null) {
    if (!mejoran.length) {
      revalidar = false;
      elegido = null;
    } else if (!elegido || !mejoran.includes(elegido.id)) {
      corregido = elegido ? elegido.id : 'ninguno';
      elegido = caminos.find((c) => c.id === mejoran[0]);
    }
  } else if (!elegido) elegido = caminos[0];
  const techo = num(datos.techo, null);
  let cambios = String(datos.cambios_para_revalidar || '').trim();
  if (elegido && (cambios.length < 60 || corregido)) cambios = [elegido.resumen, ...elegido.cambios.map((x) => `- ${x}`)].filter(Boolean).join('\n');
  if (!elegido) cambios = '';
  const tuParte = tareas(datos.tu_parte, 10);
  let cuerpo = String(informe || '').trim();
  const inicio = cuerpo.search(/^#\s/m);
  if (inicio > 0) cuerpo = cuerpo.slice(inicio);
  if (!cuerpo) cuerpo = `# Plan de mejora: ronda ${mj.ronda}\n\n${elegido ? `${elegido.nombre}: ${elegido.resumen}` : 'Ningún camino mejora lo de ahora en la prueba con los simuladores.'}`;
  // Las tablas las pone la oficina; si falta un marcador, la tabla va al final de su sección.
  for (const [clave, valor] of Object.entries(tablasTaller(t, p.ficha?.moneda || 'EUR'))) {
    if (!valor) continue;
    const re = new RegExp(`\\{\\{\\s*${clave}\\s*\\}\\}`, 'g');
    if (re.test(cuerpo)) {
      cuerpo = cuerpo.replace(re, () => valor);
      continue;
    }
    const fin = finDeSeccion(cuerpo, TITULOS_TALLER[clave]);
    cuerpo = fin >= 0 ? `${cuerpo.slice(0, fin).replace(/\s+$/, '')}\n\n${valor}${fin < cuerpo.length ? `\n\n${cuerpo.slice(fin).replace(/^\s+/, '')}` : ''}` : `${cuerpo}\n\n## ${TITULOS_TALLER[clave]}\n\n${valor}`;
  }
  const aviso = !revalidar
    ? '\n\n> **La oficina no revalida esta ronda:** en la prueba con los simuladores ningún camino mejora lo de ahora, así que el proyecto se queda como estaba. Lo que falta está en «Lo que tienes que hacer tú».'
    : corregido
      ? `\n\n> **La oficina cambia la elección:** Dirección ${corregido === 'ninguno' ? 'no eligió ningún camino' : `eligió el camino ${corregido}`}, pero solo se revalida uno que mejore lo de ahora en la prueba con los simuladores. Se revalida el ${elegido.id} («${elegido.nombre}»), el que más mejora.`
      : mejoran == null
        ? '\n\n> **Sin prueba con los simuladores:** no se pudo probar lo de ahora, así que la elección no se ha podido comparar con él. La revalidación lo medirá todo.'
        : '';
  cuerpo = marcarEnlaces(`${cuerpo.replace(/\{\{\s*[A-Z_]+\s*\}\}/g, '')}${aviso}`, null, enlacesComprobados(p));
  // Si la oficina ha cambiado la elección, lo que dijo Dirección (por qué, techo, tu parte) era de otro camino.
  const llega = revalidar && !corregido && (typeof datos.llega === 'boolean' ? datos.llega : techo != null && techo >= mj.objetivo - 1e-9);
  return {
    informe: cuerpo,
    elegido,
    caminos,
    revalidar,
    corregido,
    prueba: elegido ? t?.pruebas?.[elegido.id] || null : null,
    porQue: corregido ? '' : texto(datos.por_que, 600),
    techo: techo == null || corregido ? null : Math.min(5, Math.max(0, redondear(techo, 1))),
    techoPorQue: corregido ? '' : texto(datos.techo_por_que, 500),
    llega,
    cambios,
    tuParte: tuParte.length && !corregido ? tuParte : lista(elegido?.tuParte).length ? lista(elegido?.tuParte) : tuParte,
  };
}

// Lo que se revalida: los cambios del camino elegido, con sus cifras y fuentes, como si los escribiera el
// usuario. No lleva el resultado de la prueba: los departamentos puntúan sin saberlo.
export function documentoMejora(mj, r, p = null) {
  const e = r.elegido;
  const m = p?.ficha?.moneda || 'EUR';
  const k = e.cuentas || {};
  const u = String(k.unidad || 'venta').replace(/s$/, '');
  const { conIva } = p ? ivaDe(p) : { conIva: false };
  const cfg = p ? jsonDe(p.archivos, 'clientes/segmentos.json') : null;
  const fuente = (x) => x?.fuente || '[SUPUESTO]';
  const cifras = [
    e.oferta?.producto ? `- Lo que se vende: ${e.oferta.producto}${e.oferta.contexto ? `. ${e.oferta.contexto}` : ''}` : null,
    e.publico === 'parte' ? `- A quién: ${textoPublico(e, cfg)} (los demás grupos de clientes de ahora quedan fuera)` : e.publico === 'otro' ? '- A quién: un público distinto del de ahora (hay que contarlo con su fuente)' : null,
    k.precio?.valor != null ? `- Precio por ${u}, ${conIva ? 'con' : 'sin'} IVA: ${dinero(k.precio.valor, m, 2)} (fuente: ${fuente(k.precio)})` : null,
    k.costeVenta?.valor != null ? `- Coste directo por ${u}: ${dinero(k.costeVenta.valor, m, 2)} (fuente: ${fuente(k.costeVenta)})` : null,
    k.comision?.valor ? `- Comisión por venta: ${k.comision.valor < 1 ? porcentaje(k.comision.valor) : dinero(k.comision.valor, m, 2)} (fuente: ${fuente(k.comision)})` : null,
    ...lista(k.fijosMes).map((x) => `- Coste fijo: ${x.concepto}, ${dinero(x.importe, m, 2)} al mes (fuente: ${fuente(x)})`),
    ...lista(k.inversion).map((x) => `- Inversión: ${x.concepto}, ${dinero(x.importe, m, 2)} (fuente: ${fuente(x)})`),
    k.marketingMes?.valor != null ? `- Marketing: ${dinero(k.marketingMes.valor, m, 2)} al mes (fuente: ${fuente(k.marketingMes)})` : null,
    k.alcance ? `- Alcance: ${k.alcance.nuevas_personas_mes.slice(0, 6).map((n) => numero(n)).join(', ')} personas nuevas al mes (fuente: ${fuente(k.alcance)})` : null,
  ].filter(Boolean);
  const tu = lista(r.tuParte).length
    ? `\n\nLo que tiene que hacer el usuario en el mundo real para que se sostenga:\n${r.tuParte.map((x) => `- ${x.accion}${[x.coste, x.plazo].filter(Boolean).length ? ` (${[x.coste, x.plazo].filter(Boolean).join(', ')})` : ''}${x.resultado ? `. Hace falta: ${x.resultado}` : ''}`).join('\n')}`
    : '';
  return `Plan de mejora (ronda ${mj.ronda} de ${mj.rondas}): el usuario quiere probar el camino «${e.nombre}» (${TIPOS_CAMINO[e.tipo] || e.tipo}) que propone Dirección.${r.porQue ? ` ${r.porQue}` : ''}\n\nLos cambios:\n${r.cambios}${cifras.length ? `\n\nLas cifras del camino, cada una con su fuente (compruébalas como las demás: son una propuesta):\n${cifras.join('\n')}` : ''}${tu}`;
}

// mejora.json con la ronda que empieza (los resultados se apuntan al cerrar la versión).
export function mejoraConRonda(previo, mj, r, antes, t = null) {
  const json = previo ? { ...previo, historial: [...previo.historial] } : { historial: [] };
  Object.assign(json, { cadena: mj.cadena, objetivo: mj.objetivo, rondas: mj.rondas, camino: mj.camino, limites: mj.limites || '', estado: 'en_marcha', motivo: null, actualizado: hoy() });
  if (mj.origen) json.origen = mj.origen;
  json.historial = json.historial.filter((x) => !(x.cadena === mj.cadena && x.ronda === mj.ronda));
  const votos = lista(t?.consejo?.votos);
  const pr = t?.pruebas || {};
  const base = pr.ACTUAL && !pr.ACTUAL.error ? pr.ACTUAL : null;
  const resumen = (x) => (x && !x.error ? { compra: x.compra, compraAhora: x.compraAhora ?? null, precio: x.precio, rango: x.rango, enRango: x.enRango, compran12: x.compran12, ventas12: x.ventas12, anio1: x.anio1, alMes12: x.alMes12, faltan: x.faltan } : null);
  json.historial.push({
    cadena: mj.cadena,
    ronda: mj.ronda,
    fecha: hoy(),
    desde: null,
    version: null,
    revalidada: r.revalidar !== false,
    camino: r.elegido ? { id: r.elegido.id, nombre: r.elegido.nombre, tipo: r.elegido.tipo } : null,
    corregido: r.corregido || null,
    caminos: lista(r.caminos || t?.caminos).map((c) => {
      const j = juicioPrueba(pr[c.id], base);
      return { id: c.id, tipo: c.tipo, nombre: c.nombre, notaEstimada: c.notaEstimada ?? null, margen: c.r?.margen ?? null, faltan: c.r?.faltan ?? null, conFuente: c.r?.conFuente ?? null, total: c.r?.total ?? null, si: votos.filter((v) => v.camino === c.id && v.voto === 'SÍ').length, votos: votos.filter((v) => v.camino === c.id).length, prueba: resumen(pr[c.id]), mejora: base ? j.mejora : null, motivos: base ? j.motivos.slice(0, 4) : [] };
    }),
    prueba: { actual: resumen(base), elegido: r.elegido ? resumen(pr[r.elegido.id]) : null },
    departamentos: Object.values(t?.departamentos || {}).map((x) => ({ id: x.id, nota: x.nota, techo: x.techo, para45: lista(x.para45).slice(0, 3) })),
    investigadas: lista(t?.investigacion).map((a) => ({ nombre: a.nombre, conclusion: a.conclusion, comparables: a.comparables.filter((c) => c.comprobado).length })),
    llega: r.llega,
    techo: r.techo ?? null,
    techoPorQue: r.techoPorQue || '',
    tuParte: lista(r.tuParte).slice(0, 6),
    antes: antes?.nota ?? null,
    veredictoAntes: antes?.veredicto || null,
    despues: null,
    veredictoDespues: null,
    cambios: String(r.cambios || '').slice(0, 1500),
    informe: r.informe,
  });
  if (r.revalidar === false) {
    json.estado = 'sin_llegar';
    json.motivo = 'ninguno';
  }
  json.historial = json.historial.slice(-6);
  return json;
}

// El anexo "Plan de mejora" del panel: el resultado de cada ronda y su plan, la más reciente primero.
export function archivoMejora(json) {
  const h = lista(json?.historial);
  const deLaCadena = h.filter((x) => x.cadena === json.cadena);
  const filas = deLaCadena.map((x) => [
    String(x.ronda),
    x.revalidada === false ? 'sin revalidar' : x.version ? `${x.desde} → ${x.version}` : 'en marcha',
    x.camino ? `${x.camino.nombre} (${TIPOS_CAMINO[x.camino.tipo] || '—'})` : 'ninguno mejora lo de ahora',
    x.revalidada === false ? `${notaTexto(x.antes)} (se queda)` : `${notaTexto(x.antes)} → ${x.despues == null ? '…' : notaTexto(x.despues)}`,
    notaTexto(x.techo),
    x.revalidada === false ? `${x.veredictoAntes || '—'} (se queda)` : `${x.veredictoAntes || '—'} → ${x.veredictoDespues || '…'}`,
  ]);
  const ultima = deLaCadena[deLaCadena.length - 1];
  const obj = numero(json.objetivo, 1);
  const mejor = json.mejor ? ` La mejor es la versión ${json.mejor.version} (${notaTexto(json.mejor.nota)}).` : '';
  const resultado =
    json.estado === 'conseguido'
      ? `**Resultado:** llega a ${notaTexto(ultima?.despues)} en la versión ${ultima?.version}.`
      : json.estado === 'sin_llegar'
        ? json.motivo === 'ninguno'
          ? `**Resultado:** en la ronda ${ultima?.ronda}, ningún camino mejora lo de ahora en la prueba con los simuladores, así que no se ha revalidado: el proyecto se queda como estaba.${mejor} Mira «Lo que tienes que hacer tú».`
          : json.motivo === 'techo'
            ? `**Resultado:** se para en la ronda ${ultima?.ronda}: sobre el papel no da más (techo estimado ${notaTexto(ultima?.techo)}).${mejor} Lo que falta para ${obj} solo se cierra con las pruebas de «Lo que tienes que hacer tú».`
            : `**Resultado:** no llega a ${obj} en ${deLaCadena.length} ${deLaCadena.length === 1 ? 'ronda' : 'rondas'}${json.motivo === 'estancada' ? ' (dos rondas seguidas sin subir la nota)' : ''}.${mejor} Mira «Lo que tienes que hacer tú»: lo que falta suele ser una prueba real.`
        : `**En marcha:** ronda ${ultima?.ronda || 1} de ${json.rondas}.`;
  const origen = json.origen?.nombre ? `Proyecto creado a partir de «${json.origen.nombre}» (versión ${json.origen.version ?? 1}${json.origen.nota != null ? `, ${notaTexto(json.origen.nota)}` : ''}). El original no se ha tocado.\n\n` : '';
  const rondas = [...deLaCadena].reverse().map((x) => `## Ronda ${x.ronda}: ${x.camino?.nombre || 'ningún camino mejora lo de ahora'}\n\n${String(x.informe || '').replace(/^#\s.*\n+/, '').replace(/^## /gm, '### ').trim()}`);
  return `# Plan de mejora\n\n${origen}Objetivo: ${obj}/5 · Busca ${CAMINOS_MEJORA[json.camino] || CAMINOS_MEJORA.mejor} · Hasta ${json.rondas} ${json.rondas === 1 ? 'ronda' : 'rondas'}.${json.limites ? `\n\nLímites del usuario: ${texto(json.limites, 1500)}` : ''}\n\nCada ronda es un taller: los departamentos que más nota pierden dicen qué les haría falta para un ${obj}; Espionaje busca en la web negocios reales que ya hacen cada alternativa; Dirección diseña tres caminos; la oficina los prueba con sus simuladores (las mismas personas, el mismo mercado y la misma calculadora) frente a lo de ahora; el consejo intenta tumbarlos y Dirección elige. Solo se revalida un camino que mejore lo de ahora en la prueba, y la nota la ponen los departamentos. La "nota estimada" y el "techo" son la apuesta de Dirección [SUPUESTO].\n\n${tablaMd(['Ronda', 'Versión', 'Camino', 'Nota', 'Techo sobre el papel', 'Veredicto'], filas)}\n\n${resultado}\n\n${rondas.join('\n\n')}\n`;
}

// ---------- 2. Consejo ----------

export function promptConsejo(p) {
  const dep = departamento('consejo');
  return `${encabezado(dep, p)}

Tu trabajo: el consejo vota la idea, solo con la ficha. Es la primera criba: detectar pronto lo que puede tumbarla y decidir qué tienen que mirar con lupa los demás departamentos.

Los 5 asesores (adapta cada perfil al sector y al lugar de la idea):
1. La inversora escéptica: cuánto puede perderse y ganarse, en cuánto tiempo, y si el fundador aguanta meses sin ingresos.
2. El veterano del sector: 15 años en ese negocio; conoce los costes ocultos, los márgenes reales y el día a día.
3. La clienta objetivo: el cliente principal de la ficha. ¿Cambiaría lo que hace hoy por esto? ¿Cuántas veces?
4. La experta en operaciones y normativa: ${conLocal(p) ? 'permisos, local, proveedores, logística y plazos' : 'obligaciones legales de vender online (datos personales, consumo, IVA), plataforma, proveedores, envíos, devoluciones y plazos'}.
5. El competidor: ${tipoDe(p) === 'online' ? 'el dueño de la web, app o tienda online más parecida que ya vende en ese mercado' : 'el dueño del negocio más parecido que ya existe cerca'}. Explica cómo lo copiaría o lo aplastaría, y con qué.

Cada asesor, con su voz y por separado: nota de 0 a 5 con un decimal; voto SÍ (lo haría o lo financiaría así) o NO; razón principal concreta y de esta idea (bien: "la caja de 18 € compite con 6 croquetas y una caña por 7 € en el bar de al lado"; mal: "hay mucha competencia"); lo que más le preocupa; la pregunta que haría; y qué le haría cambiar el voto. Que sean independientes: si alguno discrepa, que lo diga claro.

${contexto(p, dep.entradas)}

${formatoRespuesta('Consejo: <una frase con lo esencial>', 700, `{
  "votos": [
    {"asesor": "La inversora escéptica", "nota": 3.5, "voto": "SÍ", "razon": "...", "preocupacion": "...", "pregunta": "...", "cambiaria_si": "..."}
  ],                          // los 5 asesores, en este orden
  "comprobar": [{"pregunta": "...", "fase": "clientes"}],
  "bloqueantes": [],          // solo algo que impida abrir tal cual (ilegal, un permiso imposible)
  "resumen": "La conclusión en una frase."
}`)}

Secciones del informe (la nota del consejo es la media de las 5 notas: la calcula la oficina):
- "## Resultado": escribe {{RESULTADO}} y después, en una frase, el argumento del voto en contra (o de la nota más baja).
- "## Votos": escribe {{TABLA_VOTOS}}.
- "## Cada asesor": un párrafo corto por asesor con su preocupación, su pregunta y qué le haría cambiar de voto.
- "## Lo que tienen que comprobar los demás departamentos": 3-6 preguntas, cada una con el departamento que la responde.`;
}

export function procesarConsejo(p, respuesta) {
  const { informe, datos, error } = separarRespuesta(respuesta);
  if (!datos) throw new ErrorValidador(`El consejo no trae sus votos (${error}).`);
  const votos = lista(datos.votos)
    .map((v) => ({
      asesor: texto(v.asesor, 80) || 'Asesor',
      nota: Math.min(5, Math.max(0, redondear(num(v.nota, 0), 1))),
      voto: /^s/i.test(String(v.voto || '').trim()) ? 'SÍ' : 'NO',
      razon: texto(v.razon, 500),
      preocupacion: texto(v.preocupacion, 400),
      pregunta: texto(v.pregunta, 300),
      cambiaria_si: texto(v.cambiaria_si, 300),
    }))
    .slice(0, 7);
  if (votos.length < 3) throw new ErrorValidador('El consejo no ha votado (faltan asesores).');
  const media = redondear(votos.reduce((t, v) => t + v.nota, 0) / votos.length, 1);
  const si = votos.filter((v) => v.voto === 'SÍ').length;
  const comun = normalizarComun({ ...datos, nota: media, semaforo: semaforoDesdeNota(media) });
  const consejo = { ronda_1: { fecha: hoy(), votos, media, si, no: votos.length - si } };
  const marcadores = {
    RESULTADO: `**${numero(media, 1)}/5** · ${si} ${si === 1 ? 'voto' : 'votos'} a favor y ${votos.length - si} en contra.`,
    TABLA_VOTOS: tablaMd(['Asesor', 'Nota', 'Voto', 'Razón principal'], votos.map((v) => [v.asesor, numero(v.nota, 1), v.voto, v.razon])),
  };
  return {
    archivos: {
      '02-consejo.md': componerInforme(departamento('consejo'), p, comun, informe, marcadores),
      'consejo.json': JSON.stringify(consejo, null, 2) + '\n',
    },
    comun,
    destacado: `${si} sí · ${votos.length - si} no`,
  };
}

// ---------- 3. Espionaje (competencia) ----------

export function promptCompetencia(p) {
  const dep = departamento('competencia');
  return `${encabezado(dep, p)}

Tu trabajo: analizar la competencia. El cliente no compara la idea con la nada: la compara con lo que ya hace hoy.${p.web ? '' : ' Sin internet no puedes comprobar negocios concretos, así que trabaja con lo que se sabe del sector y de ese tipo de zona, y deja preparado lo que hay que verificar.'}

${investigacion(p, 'competencia')}
- Competidores directos: ${p.web ? `los negocios reales que venden lo mismo ${tipoDe(p) === 'online' ? 'online en ese mercado (webs, apps, marketplaces)' : tipoDe(p) === 'mixto' ? 'en esa zona y online' : 'en esa zona o canal'}, con nombre, enlace, precio y valoración si aparecen` : 'qué tipos de negocio venden lo mismo en esa zona o canal, y cadenas o marcas muy conocidas si las hay (con [POR VERIFICAR]). No inventes nombres de negocios pequeños'}.
- Alternativas y sustitutos: lo que hace hoy el cliente en su lugar, con su precio${p.web ? ' (con fuente si lo encuentras)' : ' aproximado [SUPUESTO]'} y por qué lo elige.
- ¿Hay hueco o está saturado? ¿Qué no está cubriendo nadie?
- Quién te puede copiar, qué tendría que hacer y en cuánto tiempo; cómo defenderte (receta, ubicación, comunidad, marca, coste, rapidez).
- Precios de mercado: la horquilla de los productos comparables${p.web ? ', con fuente' : ' [POR VERIFICAR]'}, para el departamento de precios.
- El nombre (si la ficha trae uno): qué riesgo hay de que lo use otro negocio del sector y cómo comprobarlo.

Nota: 5 = hueco claro y difícil de copiar · 3 = hay competencia, pero también un hueco defendible · 1 = saturado o te copian en una semana.${p.web ? ' Es bloqueante que el nombre lo use un negocio del mismo sector en el mismo mercado.' : ' Como los datos están sin verificar en la web, no pongas más de 3,5.'}

${contexto(p, dep.entradas)}

${formatoRespuesta('Competencia: <una frase con lo esencial>', 800, `{
  ${JSON_BASE},
  "alternativas": ["Croquetas en el bar con una caña", "Croquetas congeladas del súper", "Hacerlas en casa"],
  "precio_mercado": {"minimo": 9, "maximo": 16, "unidad": "caja de 12 croquetas"},
  "busquedas": ["croquetas para llevar Lavapiés", "..."]   // 5-8 búsquedas para seguir vigilando o verificar
}`)}

Secciones: conclusión; "## Competidores directos" (tabla: ${p.web ? `nombre con enlace, ${conOnline(p) ? 'canal (web, app, marketplace o local)' : 'dónde'}, qué venden, precio${conOnline(p) ? ', envío y devoluciones' : ''}, valoración y número de reseñas, fecha del dato, punto fuerte y punto débil` : 'tipo de negocio o cadena, qué venden, precio aproximado, punto fuerte, punto débil'}); "## Alternativas del cliente" (tabla); "## Dónde te colocas"; "## Quién te copia y cómo defenderte"; "## El nombre"; "## Precios de referencia"; ${p.web ? '"## Lo que no se ha podido comprobar"' : '"## Qué comprobar en la web" (las búsquedas, para hacerlas antes de gastar)'}; "## Qué vigilar"${p.web ? '; "## Fuentes"' : ''}.`;
}

export function procesarCompetencia(p, respuesta) {
  const { informe, datos, error } = separarRespuesta(respuesta);
  if (!datos) throw new ErrorValidador(`El informe de competencia no trae sus datos (${error}).`);
  const comun = normalizarComun(datos);
  if (!p.web && comun.nota > 3.5) comun.nota = 3.5;
  comun.semaforo = normalizarSemaforo(datos.semaforo) || semaforoDesdeNota(comun.nota);
  const pm = datos.precio_mercado || {};
  const busquedas = lista(datos.busquedas).map((b) => texto(b, 140)).filter(Boolean).slice(0, 10);
  const extra = !p.web && busquedas.length && !/comprobar en la web/i.test(informe) ? `## Qué comprobar en la web\n\n${busquedas.map((b) => `- ${b}`).join('\n')}` : '';
  return {
    archivos: { '03-competencia.md': componerInforme(departamento('competencia'), p, comun, informe, { EXTRA: extra }) },
    comun,
    alternativas: lista(datos.alternativas).map((a) => texto(a, 80)).filter(Boolean).slice(0, 6),
    destacado: num(pm.minimo, null) != null && num(pm.maximo, null) != null ? `Mercado: ${numero(num(pm.minimo), 0)}–${numero(num(pm.maximo), 0)} ${p.ficha?.moneda === 'EUR' || !p.ficha?.moneda ? '€' : p.ficha.moneda}` : 'Por verificar en la web',
  };
}

// ---------- 4. Sala de clientes ----------

export function promptSegmentos(p, alternativas) {
  const dep = departamento('clientes');
  const t = tipoDe(p);
  const investiga = p.web ? `Investiga primero con las herramientas (como mucho 4 llamadas: 2-3 consultas cortas por búsqueda, en el idioma del lugar, y hasta 5 páginas por lectura): ${queInvestigar(p, 'clientes')} Cuando termines, responde solo con el bloque JSON.\n\n` : '';
  const zona = t === 'online'
    ? 'Es online: el público objetivo en esos países (por ejemplo, personas de 25 a 45 años que compran online en España), no todo el país.'
    : t === 'mixto'
      ? 'Es mixto: la gente de la zona a la que llega el local más el público online de esos países; explica cuánto es cada parte.'
      : 'Es físico: la gente que vive, trabaja o pasa por la zona a la que llega el negocio (el barrio y las calles de alrededor), no toda la ciudad.';
  return `${encabezado(dep, p, { informe: false })}

Tu trabajo ahora: definir el mercado real y quién se encuentra de verdad con la oferta. Sirve para dos cosas: la muestra de clientes simulados que entrevistará la sala y la simulación de mercado de Finanzas, que reproduce mes a mes a toda la gente del mercado (de 100.000 a 500.000 personas simuladas). Si el mercado está inflado, todo lo demás también.

${investiga}1. El mercado ("poblacion"): cuántas personas reales podrían comprarte. ${zona} Con su fuente (enlace), o "cálculo: ..." con la fórmula y los enlaces de sus datos; si no lo encuentras, "[SUPUESTO] ..." y un "rango" amplio.
2. Entre 4 y 6 grupos ("segmentos") que juntos forman ese mercado. "peso" = la parte del mercado que es cada grupo, sacada de los datos (edades, hogares, trabajadores, visitantes...), con su "fuente". Incluye siempre al menos un grupo que no es tu público (gente que no compra esta categoría), con su peso real.
- "sensibilidad_precio": baja, media o alta. "uso_categoria": bajo, medio o alto (cuánto compran este tipo de producto).
- "alternativas": lo que hacen hoy en lugar de comprarte (del informe de competencia), 3-5, cortas.
- "precio_referencia": el precio del producto principal que plantea la ficha.

${contexto(p, dep.entradas, 3500)}

Alternativas que vio el espía: ${alternativas.length ? alternativas.join(' | ') : '(ninguna)'}

Responde solo con un bloque \`\`\`json:
{
  "producto": "Caja de 12 croquetas artesanas para llevar",
  "precio_referencia": 14,
  "moneda": "EUR",
  "contexto": "Local pequeño en Lavapiés (Madrid), recogida en tienda",
  "alternativas": ["Croquetas en el bar con una caña", "Croquetas congeladas del súper", "Hacerlas en casa"],
  "poblacion": {
    "zona": "Barrio de Embajadores (Lavapiés), Madrid",
    "total": 46000,                    // personas reales del mercado
    "rango": [42000, 50000],           // de cuánto a cuánto podría ser, si la cifra es dudosa
    "descripcion": "Residentes de 15 a 79 años (padrón de 2025) y unas 6.000 personas que trabajan en la zona",
    "fuente": "https://...",           // o "cálculo: ..." con sus enlaces, o "[SUPUESTO] ..."
    "fecha_dato": "2025-01-01"
  },
  "segmentos": [
    {"id": "vecinos-jovenes", "nombre": "Vecinos jóvenes que comparten piso", "peso": 0.30, "fuente": "https://... (población de 25 a 39 años del barrio)", "edad": [24, 38], "sensibilidad_precio": "alta", "uso_categoria": "medio", "situaciones": ["comparte piso", "teletrabaja"], "descripcion": "..."}
  ],
  "pesos_por_que": "Por qué esos pesos, en 2-3 frases, con los datos."
}`;
}

// estricto: la primera vez se exige el tamaño del mercado (si falta, se pide otra vez); la segunda,
// se sigue sin él y las cuentas quedarán sin fundamento.
export function procesarSegmentos(p, respuesta, { estricto = true } = {}) {
  const { datos, error } = separarRespuesta(respuesta);
  if (!datos) throw new ErrorValidador(`Los segmentos no son válidos (${error}).`);
  const segmentos = lista(datos.segmentos)
    .filter((s) => s && (s.id || s.nombre))
    .map((s) => ({
      id: slugify(s.id || s.nombre) || 'segmento',
      nombre: texto(s.nombre || s.id, 80),
      peso: Math.max(0.01, num(s.peso, 0.1)),
      fuente: s.fuente ? texto(s.fuente, 300) : undefined,
      edad: Array.isArray(s.edad) && s.edad.length === 2 ? s.edad.map((x) => entero(x, 30)) : undefined,
      sensibilidad_precio: texto(s.sensibilidad_precio, 10) || 'media',
      uso_categoria: texto(s.uso_categoria, 10) || 'medio',
      situaciones: lista(s.situaciones).map((x) => texto(x, 60)).filter(Boolean).slice(0, 6),
      descripcion: texto(s.descripcion, 300),
    }));
  if (segmentos.length < 2) throw new ErrorValidador('Hacen falta al menos 2 segmentos.');
  const pob = datos.poblacion && typeof datos.poblacion === 'object' ? datos.poblacion : {};
  const total = num(pob.total, null);
  if (estricto && !(total > 0)) throw new ErrorValidador('Falta "poblacion" con "total": cuántas personas reales hay en el mercado, con su fuente.');
  const rango = Array.isArray(pob.rango) && pob.rango.length === 2 && pob.rango.every((x) => num(x, null) != null) ? pob.rango.map((x) => num(x)) : null;
  const poblacion = total > 0
    ? {
        zona: texto(pob.zona, 160),
        total,
        rango: rango && rango[0] <= total && rango[1] >= total ? rango : null,
        descripcion: texto(pob.descripcion, 400),
        fuente: texto(pob.fuente, 400) || '[SUPUESTO] sin fuente',
        fecha_dato: texto(pob.fecha_dato, 20) || null,
        segmentos: segmentos.map((s) => ({ id: s.id, nombre: s.nombre, peso: s.peso, fuente: s.fuente || '[SUPUESTO] sin fuente' })),
      }
    : null;
  const cfg = {
    producto: texto(datos.producto, 160),
    precio_referencia: num(datos.precio_referencia, p.ficha?.precio ?? null),
    moneda: /^[A-Z]{3}$/.test(String(datos.moneda || '')) ? datos.moneda : p.ficha?.moneda || 'EUR',
    contexto: texto(datos.contexto, 300),
    alternativas: lista(datos.alternativas).map((a) => texto(a, 80)).filter(Boolean).slice(0, 6),
    segmentos,
    pesos_por_que: texto(datos.pesos_por_que, 600),
  };
  return { cfg, poblacion };
}

export function crearPersonas(p, cfg, n) {
  const r = crearMuestra(p.slug, cfg, { n, semilla: hashTexto(p.slug) });
  return r.salida;
}

// Lotes de personas para las entrevistas: 25 por lote (15 en el modo rápido).
export function lotesDe(personas, tam) {
  const lotes = [];
  for (let i = 0; i < personas.length; i += tam) lotes.push(personas.slice(i, i + tam));
  return lotes;
}

export function promptRespuestas(p, cfg, lote) {
  const seg = new Map(cfg.segmentos.map((s) => [s.id, s]));
  const filas = lote.map((x) => {
    const s = seg.get(x.segmento);
    return [x.id, `${x.segmento_nombre}${s?.descripcion ? ` (${texto(s.descripcion, 140)})` : ''}`, x.edad != null ? `${x.edad} años` : null, ETIQUETA_ADOPCION[x.adopcion], `sensibilidad al precio ${x.sensibilidad_precio}`, `escepticismo ${x.escepticismo}/5`, `compra la categoría: ${ETIQUETA_USO[x.uso_categoria]}`, x.situacion]
      .filter(Boolean)
      .join(' · ');
  });
  const m = cfg.moneda || 'EUR';
  return `Eres la sala de clientes de una oficina que valida ideas de negocio. Vas a ponerte en la piel de ${lote.length} personas simuladas y responder como cada una a esta oferta. Son personas simuladas: no tienen que gustar ni ayudar al negocio.

Oferta: ${cfg.producto || p.nombre}
Precio planteado: ${cfg.precio_referencia != null ? dinero(cfg.precio_referencia, m, 2) : 'sin decidir'}
Contexto: ${cfg.contexto || lugarDe(p)}
Lo que hacen hoy en su lugar (alternativas): ${cfg.alternativas.join(' | ') || '(ninguna)'}

Personas (id · segmento · edad · adopción de novedades · sensibilidad al precio · escepticismo · cuánto compra la categoría · situación):
${filas.join('\n')}

Cómo responder bien:
- Empieza por lo que hace hoy. Esa persona ya resuelve la necesidad de alguna forma: la oferta tiene que ganarle a eso, con su dinero y su rutina.
- Respeta sus rasgos. Con escepticismo 4-5, "mayoría tardía" o "rezagado", casi nunca "definitivamente_si". Quien nunca compra la categoría, casi siempre no. Con sensibilidad al precio alta, compara con la alternativa más barata. Un pionero se anima a probar, pero probar no es repetir.
- Distingue probar de repetir: "una_vez" es "lo probaría"; pon "mensual" o "semanal" solo si encaja con su vida.
- Precios (vw_*): cuatro precios del producto en ${m}, coherentes con su bolsillo y sus alternativas: demasiado barato (dudaría de la calidad) < una ganga < caro pero lo pensaría < demasiado caro.
- "alternativa": lo que elegiría en su lugar, escrito exactamente como en la lista, o "ninguna" si elige esta oferta.
- "cita": una frase con su voz, natural y concreta. Que no se repitan.
- No busques un porcentaje concreto ni suavices los noes.

Responde SOLO con ${lote.length} líneas, una por persona y en el mismo orden, cada una un objeto JSON en una sola línea, sin texto antes ni después ni bloque de código:
{"id":"${lote[0]?.id || 'C001'}","nombre":"Lucía","perfil":"31 años, comparte piso","decision":"probablemente_no","frecuencia":"nunca","alternativa":"${cfg.alternativas[0] || 'ninguna'}","objecion_tipo":"precio","objecion":"...","gusta":"...","cita":"...","vw_demasiado_barato":6,"vw_barato":9,"vw_caro":13,"vw_demasiado_caro":17}
decision: ${DECISIONES.join(' | ')}
frecuencia: ${FRECUENCIAS.join(' | ')}
objecion_tipo: ${OBJECIONES.join(' | ')}`;
}

// Limpia la respuesta de un lote: deja solo las líneas JSON de personas del lote.
export function lineasRespuesta(texto, lote) {
  const ids = new Set(lote.map((x) => x.id));
  const vistas = new Map();
  for (const linea of String(texto || '').split(/\r?\n/)) {
    const t = linea.trim().replace(/,\s*$/, '');
    if (!t.startsWith('{')) continue;
    try {
      const o = JSON.parse(limpiarJson(t));
      if (o && ids.has(o.id) && !vistas.has(o.id)) vistas.set(o.id, JSON.stringify(o));
    } catch {
      // se ignora la línea; el análisis avisa de las personas sin respuesta
    }
  }
  return [...vistas.values()];
}

export function analizarClientes(p, archivos) {
  const entradas = Object.entries(archivos)
    .filter(([r]) => /^clientes\/respuestas.*\.jsonl?$/i.test(r))
    .map(([r, t]) => [r.slice('clientes/'.length), t]);
  const json = (r) => (archivos[r] ? JSON.parse(archivos[r]) : null);
  const d = leerRespuestasDe(p.slug, { cfg: json('clientes/segmentos.json'), muestra: json('clientes/personas.json'), archivos: entradas });
  const { resultados, texto: md } = analizarRespuestas(d);
  return { d, resultados, md };
}

export function promptInformeClientes(p, cfg, resultados, md, respuestas, poblacion = null) {
  const dep = departamento('clientes');
  const n = resultados.n_respuestas;
  const dicen = Math.round(resultados.intencion_declarada * n);
  const realistas = Math.round(resultados.compra_estimada * n);
  const unaVez = resultados.recompra?.frecuencias?.una_vez ?? 0;
  const caro = (resultados.objeciones || []).find((o) => o.tipo === 'precio')?.n ?? 0;
  const citas = elegirCitas(respuestas, 14);
  return `${encabezado(dep, p)}

Tu trabajo ahora: escribir el informe de la sala de clientes. La calculadora ya ha analizado las ${n} respuestas (corrigiendo el optimismo de las personas simuladas).

Cifras calculadas: de ${n} personas, ${dicen} dicen que comprarían; la estimación realista es ${realistas}. De los que comprarían, ${unaVez} lo harían una sola vez. A ${caro} les frena el precio.

Resultados de la calculadora:
${recortarTexto(md, 6000)}

${poblacion ? `El mercado: ${numero(poblacion.total)} personas${poblacion.rango ? ` (de ${numero(poblacion.rango[0])} a ${numero(poblacion.rango[1])})` : ''}${poblacion.zona ? ` en ${poblacion.zona}` : ''}: ${poblacion.descripcion || ''} Fuente: ${poblacion.fuente}${poblacion.fecha_dato ? ` (dato de ${poblacion.fecha_dato})` : ''}.` : 'El mercado: la sala no ha encontrado cuánta gente hay (las cuentas quedarán sin fundamento hasta saberlo).'}
Segmentos y por qué esos pesos: ${cfg.segmentos.map((s) => `${s.nombre} (peso ${numero(s.peso, 2)}${s.fuente ? `; fuente: ${s.fuente}` : ''})`).join('; ')}. ${cfg.pesos_por_que || ''}

Algunas respuestas (para elegir las voces):
${citas.join('\n')}

${contexto(p, ['idea', 'competencia'], 2500)}

Nota: depende sobre todo de la compra realista, de la repetición y de si el precio planteado cae dentro del rango aceptable, comparado con lo que necesita este negocio (un local de barrio necesita que la gente repita; un producto de una sola compra, mucho tráfico). Pon 2 o menos si casi nadie repetiría y el negocio depende de que repitan, o si el precio planteado está fuera del rango aceptable.

${formatoRespuesta('Clientes: <una frase con lo esencial>', 800, `{
  ${JSON_BASE}
}`)}

Secciones:
- "## Lo que dicen": con las cifras calculadas, en este estilo: "De 100 personas, 29 dicen que comprarían; la estimación realista es 11. Casi la mitad, una sola vez. A 33 les parece caro."
- "## El mercado": escribe {{MERCADO_REAL}} (la tabla con cuánta gente hay y de dónde sale) y explica en 1-2 frases qué incluye y que Finanzas simulará a todo ese mercado mes a mes (de 100.000 a 500.000 personas simuladas) para estimar las ventas.
- "## Quién se encuentra con la oferta": los segmentos, con su peso, de dónde sale y por qué.
- "## Resultados": escribe {{RESULTADOS}}.
- "## Las voces": 6-8 citas de la lista que representen el abanico (a favor, en contra y dudosas), con quién lo dice.
- "## Qué significa": 3-5 conclusiones (mejor segmento, objeción que hay que atacar, si el precio aguanta).
- "## Cómo comprobarlo con personas reales esta semana": con quién hablar (cuántas, de qué segmento, dónde encontrarlas); 5 preguntas sobre lo que ya hacen, no sobre lo que harían; y una prueba barata que mida compras de verdad.`;
}

function elegirCitas(respuestas, max) {
  const porDecision = new Map();
  for (const r of respuestas) {
    if (!r.cita) continue;
    if (!porDecision.has(r.decision)) porDecision.set(r.decision, []);
    porDecision.get(r.decision).push(r);
  }
  const elegidas = [];
  for (let i = 0; elegidas.length < max && i < 20; i++) {
    for (const k of DECISIONES) {
      const l = porDecision.get(k) || [];
      if (l[i] && elegidas.length < max) elegidas.push(l[i]);
    }
  }
  return elegidas.map((r) => `- ${r.nombre || r.id} (${r.segmento}, ${r.decision.replace(/_/g, ' ')}): "${texto(r.cita, 200)}"`);
}

// La tabla del mercado real para el informe de clientes: cuánta gente hay y de dónde sale cada cifra.
export function tablaMercadoReal(p, poblacion) {
  if (!poblacion?.total) return 'La sala no ha encontrado cuánta gente hay en el mercado [POR VERIFICAR]: las ventas se estiman a mano y las cuentas quedan sin fundamento.';
  const conocidas = enlacesComprobados(p);
  const deDonde = (f) => {
    const o = origenDe(f, { comprobadas: conocidas });
    return `${esFundado(o) ? '' : '⚠ '}${etiquetaOrigen(o)}`;
  };
  const filas = [[`Personas en el mercado${poblacion.zona ? ` (${poblacion.zona})` : ''}`, `${numero(poblacion.total)}${poblacion.rango ? ` (de ${numero(poblacion.rango[0])} a ${numero(poblacion.rango[1])})` : ''}`, deDonde(poblacion.fuente)]];
  for (const g of lista(poblacion.segmentos)) filas.push([g.nombre || g.id, porcentaje(num(g.peso, 0) / (lista(poblacion.segmentos).reduce((t, x) => t + num(x.peso, 0), 0) || 1)), deDonde(g.fuente)]);
  return `${poblacion.descripcion ? `${poblacion.descripcion}${poblacion.fecha_dato ? ` (dato de ${poblacion.fecha_dato})` : ''}.

` : ''}${tablaMd(['', 'Cuántos', 'De dónde sale'], filas)}`;
}

export function procesarInformeClientes(p, respuesta, md, poblacion = null) {
  const { informe, datos, error } = separarRespuesta(respuesta);
  if (!datos) throw new ErrorValidador(`El informe de clientes no trae sus datos (${error}).`);
  const comun = normalizarComun(datos);
  let cuerpo = informe;
  const aviso = '> [SIMULADO] Personas simuladas: tienden a decir que sí. Hay que comprobarlo con gente real.';
  if (!cuerpo.includes('[SIMULADO] Personas simuladas')) {
    const lineas = cuerpo.split('\n');
    const i = lineas.findIndex((l) => /^#\s/.test(l));
    lineas.splice(i >= 0 ? i + 1 : 0, 0, '', aviso);
    cuerpo = lineas.join('\n');
  }
  const tablas = md.replace(/^#[^\n]*\n+/, '').replace(/^## /gm, '### ');
  return { archivo: componerInforme(departamento('clientes'), p, comun, cuerpo, { MERCADO_REAL: tablaMercadoReal(p, poblacion), RESULTADOS: tablas }), comun };
}

// ---------- 5. Precios ----------

export function promptPrecio(p, resultados) {
  const dep = departamento('precio');
  const vw = resultados?.precio || {};
  const m = p.ficha?.moneda || 'EUR';
  const rango = vw.pmc != null && vw.pme != null ? `Rango aceptable según los clientes simulados: ${dinero(vw.pmc, m, 2)} – ${dinero(vw.pme, m, 2)}; precio óptimo ${dinero(vw.opp, m, 2)}; indiferencia ${dinero(vw.ipp, m, 2)} [SIMULADO].` : 'No hay rango de precio de los clientes.';
  return `${encabezado(dep, p)}

Tu trabajo: el precio y la oferta. El precio sale de tres sitios: lo que cuesta hacerlo (el suelo), lo que cobran las alternativas (la referencia) y lo que el cliente acepta (el techo). Buscas el precio que deja margen sin que el cliente lo rechace, y una oferta que ataque la objeción principal.

${investigacion(p, 'precio')}
${rango}
Compra realista: ${porcentaje(resultados?.compra_estimada)} · repetirían cada mes o más: ${porcentaje(resultados?.recompra?.repetirian_cada_mes_o_mas)} de los que comprarían [SIMULADO].

1. Coste variable por unidad (escandallo) de cada producto: ${conOnline(p) ? 'producto o fabricación, envase y embalaje, envío si lo pagas tú, la parte fija de la comisión de cobro (por ejemplo, 0,25 € por pago), devoluciones esperadas' : 'materias primas, envase, mermas, transporte por unidad'}...${esSuscripcion(p) ? ' Si es una suscripción, el coste de servir a un suscriptor un mes.' : ''}${p.web ? ' Con precios reales de proveedor y su enlace para las partidas grandes; lo demás, [SUPUESTO].' : ' [SUPUESTO] o [POR VERIFICAR].'} El trabajo de las personas, el alquiler y las herramientas de cuota fija no van aquí (son costes fijos), y el porcentaje de las comisiones de venta tampoco (lo pone Marketing en sus canales).
2. El impuesto de venta de esta actividad en este país y si los precios al cliente lo incluyen (al consumidor final, casi siempre)${conOnline(p) ? '; si vendes a otros países de la UE, cómo se aplica el IVA del comprador' : ''}${p.web ? ', con la fuente oficial' : ' [POR VERIFICAR]'}.
3. Gama: 2-4 productos o tamaños (entrada, principal, grande o especial); el principal, dentro del rango aceptable. Mezcla esperada: qué parte de las ventas será de cada uno.
4. Margen sano para el sector (en restauración, la materia prima suele rondar un tercio del precio; online, cuenta también el envío y las devoluciones).
5. La oferta (qué incluye, precio ancla, pack, bono o ${esSuscripcion(p) ? 'planes de la suscripción' : 'suscripción'}) y qué objeción ataca; si repiten poco, piensa en bonos, suscripción o packs. Oferta de lanzamiento limitada que no destroce el precio normal.

Nota: 5 = margen sano y precio cómodo para el cliente · 3 = funciona, pero justo · 1 = el precio que acepta el cliente no cubre los costes. Es bloqueante que, al precio aceptable, el margen sea negativo o ridículo.

${contexto(p, dep.entradas, 4000)}

${formatoRespuesta('Precio y oferta: <una frase con lo esencial>', 700, `{
  ${JSON_BASE},
  "moneda": "${m}",
  "precios_con_iva": true,
  "iva": 0.10,
  "iva_fuente": "https://... (agencia tributaria)",
  "productos": [
    {"nombre": "Caja de 12 croquetas", "precio": 12, "coste_unitario": 3.4, "mezcla": 0.6, "detalle_coste": "masa 1,90 € + rebozado 0,50 € + envase 0,60 € + mermas 0,40 €", "fuente_coste": "cálculo: harina y leche a precio de mayorista (https://...), envase (https://...)"}
  ],
  "principal": "Caja de 12 croquetas",
  "oferta": "...",
  "oferta_lanzamiento": "..."
}
("precio" es lo que paga el cliente; "coste_unitario", el coste variable sin impuestos; "mezcla", la parte de las unidades vendidas; "fuente_coste", de dónde sale el coste.)`)}

Secciones: conclusión; "## Precios y márgenes": escribe {{TABLA_PRECIOS}} y una frase comparándolo con la competencia; "## Escandallo del producto principal"; "## Por qué este precio" (suelo, referencia y techo); "## Lo que aceptan los clientes": escribe {{PRECIO_SIMULADO}}; "## La oferta" y la de lanzamiento; "## Cómo probar el precio con clientes reales"${p.web ? '; "## Fuentes"' : ''}.`;
}

export function procesarPrecio(p, respuesta, d) {
  const { informe, datos, error } = separarRespuesta(respuesta);
  if (!datos) throw new ErrorValidador(`El informe de precios no trae sus datos (${error}).`);
  const comun = normalizarComun(datos);
  const productos = lista(datos.productos)
    .map((x) => ({ nombre: texto(x.nombre, 80) || 'Producto', precio: num(x.precio, null), coste_unitario: num(x.coste_unitario, null), mezcla: num(x.mezcla, null), detalle_coste: texto(x.detalle_coste, 300) || undefined, fuente_coste: texto(x.fuente_coste || x.fuente, 400) || '[SUPUESTO] sin fuente' }))
    .filter((x) => x.precio != null && x.precio > 0);
  if (!productos.length) throw new ErrorValidador('El departamento de precios no ha dado ningún producto con precio.');
  const precio = {
    moneda: /^[A-Z]{3}$/.test(String(datos.moneda || '')) ? datos.moneda : p.ficha?.moneda || 'EUR',
    precios_con_iva: datos.precios_con_iva !== false,
    iva: tasa(datos.iva, p.ficha?.impuesto ?? 0),
    iva_fuente: texto(datos.iva_fuente, 300) || '[SUPUESTO] sin fuente',
    productos,
    oferta: texto(datos.oferta, 600),
    oferta_lanzamiento: texto(datos.oferta_lanzamiento, 600),
  };
  const dp = datosPrecio(precio);
  const m = precio.moneda;
  const tabla = tablaMd(
    ['Producto', 'Precio', 'Sin impuesto', 'Coste', 'Margen', '%', 'Mezcla'],
    dp.productos.map((x) => [x.nombre, dinero(x.precio, m, 2), dinero(x.neto, m, 2), dinero(x.coste, m, 2), dinero(x.margen, m, 2), x.margenPct == null ? '—' : porcentaje(x.margenPct), x.mezcla == null ? '—' : porcentaje(x.mezcla)]),
  );
  const principal = productos.find((x) => x.nombre === texto(datos.principal, 80)) || [...productos].sort((a, b) => (b.mezcla ?? 0) - (a.mezcla ?? 0))[0];
  const archivos = { 'precio.json': JSON.stringify(precio, null, 2) + '\n' };
  let simulado = 'No hay suficientes respuestas de precio de los clientes simulados.';
  if (d) {
    try {
      const r = precioSimulado(d, { coste: principal.coste_unitario, iva: precio.precios_con_iva ? precio.iva : 0 });
      archivos['clientes/precio-simulado.json'] = JSON.stringify(r.json, null, 2) + '\n';
      const filas = r.json.filas;
      simulado = `Producto de referencia: ${principal.nombre} [SIMULADO]. Índices relativos: 100 = el mejor precio de la tabla.\n\n${tablaMd(
        ['Precio', 'Compraría (estimado)', 'Ingresos (índice)', 'Margen (índice)'],
        filas.map((f) => [dinero(f.precio, m, 2), porcentaje(f.demanda, 1), numero(f.indice_ingresos), f.indice_margen == null ? '—' : numero(f.indice_margen)]),
      )}`;
    } catch (e) {
      simulado = `No se pudo calcular: ${e.message}`;
    }
  }
  archivos['05-precio.md'] = componerInforme(departamento('precio'), p, comun, informe, { TABLA_PRECIOS: tabla, PRECIO_SIMULADO: simulado });
  const pp = dp.productos.find((x) => x.nombre === principal.nombre);
  return { archivos, comun, destacado: pp ? `${dinero(pp.precio, m, 2)} · margen ${pp.margenPct == null ? '—' : porcentaje(pp.margenPct)}` : '' };
}

// ---------- 6. Estudio de marca ----------

export function promptMarca(p) {
  const dep = departamento('marca');
  return `${encabezado(dep, p)}

Tu trabajo: la marca. Un nombre que ya usa otro negocio del sector te puede obligar a cambiar rótulo, web y envases cuando ya los has pagado; por eso se comprueba antes de enamorarse de él.${p.web ? ' Cada comprobación queda como libre, ocupado, dudoso o "comprobar a mano", con el enlace de la prueba; no des nada por libre sin haberlo comprobado.' : ' Sin internet no puedes comprobarlo: deja cada comprobación como "comprobar a mano", con dónde hacerlo.'}

${investigacion(p, 'marca')}
1. Posicionamiento: "Para <cliente> que <necesidad>, <marca> es <categoría> que <beneficio>. A diferencia de <alternativa principal>, <razón para creerlo>." Y 3 rasgos de personalidad con cómo habla la marca (qué sí y qué no).
2. Nombres: si la ficha trae uno, valóralo primero. Propón 8 de estilos distintos (descriptivo, evocador, local, juego de palabras, inventado) y quédate con 3 finalistas: fáciles de decir y recordar, que no limiten crecer y que encajen con el posicionamiento.
3. Cómo comprobarlos: búsqueda exacta del nombre con el sector y la ciudad; registro de marcas de la oficina del país y de la UE (EUIPO) o TMview, con la clase de Niza que tocaría; dominio .com y del país; redes sociales.
4. Identidad: 3 eslóganes; paleta de 3-5 colores en hexadecimal con su uso; tipografías de Google Fonts; idea de logo y de envase o fachada; un encargo de 5 líneas para un diseñador.

Nota: 5 = posicionamiento claro y nombre libre en todo · 3 = bien, con comprobaciones pendientes · 1 = posicionamiento confuso o nombre conflictivo.${p.web ? ' Es bloqueante que el nombre de la ficha lo use un negocio del mismo sector en el mismo mercado o esté registrado en tu clase; en ese caso, propón el sustituto.' : ' Como el nombre está sin comprobar, no pongas más de 3,5. Bloqueante solo si el nombre de la ficha es claramente de otra marca conocida del sector.'}

${contexto(p, dep.entradas, 3000)}

${formatoRespuesta('Marca: <una frase con lo esencial>', 700, `{
  ${JSON_BASE},
  "posicionamiento": "Para ... que ..., ... es ... que .... A diferencia de ..., ....",
  "nombres": [{"nombre": "...", "estilo": "evocador"}],
  "recomendado": "...",
  "eslogan": ["...", "...", "..."],
  "paleta": [{"hex": "#1F3A5F", "uso": "texto y logotipo"}],
  "tipografias": ["Fraunces", "Inter"]
}`)}

Secciones: conclusión; "## Posicionamiento"; "## Nombres" (tabla: nombre, estilo, negocios con ese nombre, marca registrada, dominio, redes y veredicto${p.web ? ', cada comprobación con su enlace' : '; las comprobaciones como "comprobar a mano"'}); "## Nombre recomendado y por qué"; "## Cómo comprobar el nombre" (${p.web ? 'lo que queda por comprobar a mano' : 'dónde y qué buscar'}, con la clase de Niza); "## Eslogan"; "## Dirección visual"; "## Encargo para el diseñador"${p.web ? '; "## Fuentes"' : ''}.`;
}

export function procesarMarca(p, respuesta) {
  const { informe, datos, error } = separarRespuesta(respuesta);
  if (!datos) throw new ErrorValidador(`El informe de marca no trae sus datos (${error}).`);
  const comun = normalizarComun(datos);
  if (!p.web && comun.nota > 3.5) comun.nota = 3.5;
  comun.semaforo = normalizarSemaforo(datos.semaforo) || semaforoDesdeNota(comun.nota);
  const paleta = lista(datos.paleta)
    .map((c) => ({ hex: String(c?.hex || c || '').trim(), uso: texto(c?.uso, 60) }))
    .filter((c) => /^#[0-9a-f]{6}$/i.test(c.hex))
    .slice(0, 5);
  return {
    archivos: { '06-marca.md': componerInforme(departamento('marca'), p, comun, informe) },
    comun,
    destacado: texto(datos.recomendado, 40),
    paleta,
  };
}

// ---------- 7. Marketing ----------

export function promptMarketing(p, margenUnidad, resultados, poblacion = null) {
  const dep = departamento('marketing');
  const m = p.ficha?.moneda || 'EUR';
  const t = tipoDe(p);
  const calculoAlcance = t === 'online'
    ? 'personas nuevas al mes = presupuesto de anuncios ÷ coste por mil impresiones (CPM) × 1.000 ÷ impresiones por persona (2-4) × parte que se queda con la marca (de 1 de cada 3 a 1 de cada 5, [SUPUESTO]) + las que llegan por búsquedas, redes y boca a boca'
    : t === 'mixto'
      ? 'suma las del local (las que pasan por delante y se fijan, la ficha de Google, el boca a boca y las acciones del plan) y las de online (presupuesto de anuncios ÷ CPM × 1.000 ÷ impresiones por persona × parte que se queda con la marca)'
      : 'las que pasan por delante y se fijan (paso de gente de la calle × parte que es del mercado y aún no te conoce), las que llegan por la ficha de Google, redes y boca a boca y las de cada acción del plan; el mes de la apertura, más';
  return `${encabezado(dep, p)}

Tu trabajo: cómo conseguir los primeros clientes, cuánto cuesta cada uno y a cuánta gente del mercado vas a llegar cada mes. Una idea con buen producto puede morir porque cada cliente cuesta más de lo que deja, o porque casi nadie se entera de que existe.

${investigacion(p, 'marketing')}
Lo que deja cada venta del producto principal (margen por unidad, calculado): ${margenUnidad != null ? dinero(margenUnidad, m, 2) : 'sin calcular'}. Repetición de los clientes simulados: ${porcentaje(resultados?.recompra?.repetirian_cada_mes_o_mas)} repetirían cada mes o más [SIMULADO].
El mercado (sala de clientes): ${poblacion?.total ? `${numero(poblacion.total)} personas${poblacion.zona ? ` en ${poblacion.zona}` : ''}` : 'sin calcular'}.

1. Cliente ideal: el segmento con mejor compra realista y repetición: quién es, dónde está (${t === 'online' ? 'en qué webs, redes y buscadores' : 'en la calle y en internet'}), qué le hace decidirse y qué objeción hay que vencer.
2. Canales: evalúa 6-10 que encajen (${t === 'online' ? 'buscadores y SEO, anuncios en Meta, Google o TikTok, creadores de contenido, newsletters, marketplaces, afiliados, comunidad y boca a boca' : 'locales: escaparate, mercados, ferias, alianzas, empresas cercanas; digitales: ficha de Google, Instagram o TikTok, web, publicidad local; intermediarios: apps de reparto, marketplaces, distribuidores; y el boca a boca'}). Comisiones y precios de publicidad${p.web ? ', con su fuente' : ', [POR VERIFICAR]'}. Elige 3 para empezar. Compara el coste por cliente con lo que deja un cliente en su primer año (margen por compra × compras al año). Si un canal cuesta más, descártalo o limítalo; si la comisión de un intermediario se come el margen, dilo claro.
3. A cuánta gente llegas (el "alcance"): cuántas personas del mercado te conocerán por primera vez cada mes con este plan y este presupuesto, calculado con números: ${calculoAlcance}. Es lo que más mueve las ventas de la simulación de mercado: no lo infles.
4. Que vuelvan: fidelización, bonos, suscripción, comunidad, pedidos fijos de empresas.
5. Plan de las primeras 4 semanas: acciones concretas con su coste y un objetivo medible; mensajes clave y 5 ideas de contenido.

Nota: 5 = canales baratos y claros, con el coste por cliente muy por debajo de lo que deja · 3 = funciona, pero cuesta · 1 = cada cliente cuesta más de lo que deja. Solo es bloqueante si no hay ningún canal rentable.

${contexto(p, dep.entradas, 3500)}

${formatoRespuesta('Marketing: <una frase con lo esencial>', 800, `{
  ${JSON_BASE},
  "moneda": "${m}",
  "inversion_lanzamiento": 1500,
  "presupuesto_mensual": [600, 600, 400, 300],      // desde el mes de apertura; el último se repite
  "canales_venta": [
    {"nombre": "${t === 'online' ? 'Pago con tarjeta en la web' : 'Venta en tienda (datáfono)'}", "peso": 0.85, "comision": ${t === 'online' ? '0.015' : '0.012'}, "fuente": "https://... (tarifas)"},
    {"nombre": "${t === 'online' ? 'Marketplace' : 'Apps de reparto'}", "peso": 0.15, "comision": ${t === 'online' ? '0.15' : '0.30'}, "fuente": "https://..."}
  ],                                                // por dónde se cobra: parte de las ventas y comisión (%) sobre lo que paga el cliente
  "coste_por_cliente": 6.5,
  "alcance": {
    "nuevas_personas_mes": [3000, 2500, 2000, 1500], // personas DEL MERCADO que te conocen por primera vez cada mes desde la apertura (la última cifra se repite)
    "maximo": 0.5,                                   // parte del mercado que, como mucho, llegaría a conocerte en 2 años
    "rango": [0.6, 1.4],                             // cuánto puede fallar ese cálculo (pesimista, optimista)
    "explicacion": "El cálculo, con números: ...",
    "fuentes": ["https://..."]                       // de los datos del cálculo (CPM, paso de gente...); [] si no hay
  }
}`)}

Secciones: conclusión; "## Cliente ideal"; "## Canales" (tabla: canal, coste fijo y por venta, alcance, clientes nuevos al mes, coste por cliente, tiempo hasta ver resultados, encaje); "## Los 3 elegidos"; "## A cuánta gente llegas" (el cálculo del alcance mes a mes, con sus fuentes); "## Intermediarios"; "## Que vuelvan"; "## Plan de 4 semanas"; "## Presupuesto de 6 meses"; "## Indicadores" (ventas por semana, coste por cliente, repetición a 30 días, con objetivo)${p.web ? '; "## Fuentes"' : ''}.`;
}

export function procesarMarketing(p, respuesta) {
  const { informe, datos, error } = separarRespuesta(respuesta);
  if (!datos) throw new ErrorValidador(`El plan de marketing no trae sus datos (${error}).`);
  const comun = normalizarComun(datos);
  const presupuesto = Array.isArray(datos.presupuesto_mensual) ? datos.presupuesto_mensual.map((x) => Math.max(0, num(x, 0))) : Math.max(0, num(datos.presupuesto_mensual, 0));
  const mkt = {
    moneda: /^[A-Z]{3}$/.test(String(datos.moneda || '')) ? datos.moneda : p.ficha?.moneda || 'EUR',
    inversion_lanzamiento: Math.max(0, num(datos.inversion_lanzamiento, 0)),
    presupuesto_mensual: presupuesto,
    canales_venta: lista(datos.canales_venta).map((c) => ({ nombre: texto(c.nombre, 80), peso: Math.max(0, num(c.peso, 0)), comision: tasa(c.comision, 0), fuente: texto(c.fuente, 300) || '[SUPUESTO] sin fuente' })),
    coste_por_cliente: num(datos.coste_por_cliente, null),
    alcance: alcanceDe(datos.alcance),
  };
  const m = mkt.moneda;
  return {
    archivos: { '07-marketing.md': componerInforme(departamento('marketing'), p, comun, informe), 'marketing.json': JSON.stringify(mkt, null, 2) + '\n' },
    comun,
    destacado: mkt.coste_por_cliente != null ? `${dinero(mkt.coste_por_cliente, m, 2)} por cliente` : '',
  };
}

function alcanceDe(a) {
  if (!a || typeof a !== 'object') return null;
  const nuevas = (Array.isArray(a.nuevas_personas_mes) ? a.nuevas_personas_mes : [a.nuevas_personas_mes]).map((x) => Math.max(0, num(x, 0))).filter((x) => Number.isFinite(x)).slice(0, 36);
  if (!nuevas.length || nuevas.every((x) => x === 0)) return null;
  const rango = Array.isArray(a.rango) && a.rango.length === 2 ? a.rango.map((x) => num(x, null)) : null;
  return {
    nuevas_personas_mes: nuevas,
    maximo: Math.min(0.95, Math.max(0.01, tasa(a.maximo, 0.5))),
    rango: rango && rango[0] > 0 && rango[0] <= 1 && rango[1] >= 1 ? rango : [0.6, 1.4],
    explicacion: texto(a.explicacion, 800),
    fuentes: lista(a.fuentes).map((u) => texto(u, 300)).filter(Boolean).slice(0, 8),
  };
}

// ---------- 8. Operaciones ----------

export function promptOperaciones(p) {
  const dep = departamento('operaciones');
  const m = p.ficha?.moneda || 'EUR';
  const t = tipoDe(p);
  const local = conLocal(p);
  const online = conOnline(p);
  const pasos = [];
  pasos.push(`1. El día a día: ${local ? 'de la materia prima al cliente (producción, venta, cobro, entrega, limpieza) y el horario' : ''}${local && online ? '; y en la parte online, ' : ''}${online ? 'del proveedor al cliente (compras, stock, preparación de pedidos, envío, atención al cliente y devoluciones) o, si es software o un servicio digital, cómo se presta y se mantiene' : ''}.`);
  pasos.push(`2. Capacidad: ${local ? 'unidades al mes que se pueden producir y vender con el equipo y personal previstos' : 'pedidos o clientes al mes que se pueden atender con el equipo previsto'}, y el cuello de botella.`);
  pasos.push(`3. Requisitos y permisos: forma jurídica y altas${local ? '; licencia o comunicación de actividad y si el uso está permitido; requisitos técnicos del local (ventilación y salida de humos, ruido, accesibilidad, incendios, aseos, aforo); sanidad y seguridad alimentaria si hay comida; formación obligatoria; música, terraza, rótulo y residuos' : ''}${online ? '; protección de datos (RGPD/AVG), cookies, aviso legal y condiciones de venta; derecho de desistimiento de 14 días y garantías; IVA de las ventas a distancia en la UE (ventanilla única OSS) y facturación; normas del producto si es comida, cosmética, juguetes o electrónica; aduanas si importas' : ''}; seguros; contratos y convenio. De cada uno: qué pide, cuánto cuesta, cuánto tarda y si es bloqueante (el plan tal como está no lo cumple).`);
  const paso4 = `${local ? 'local (metros, zona, alquiler de mercado, fianza, obra), equipamiento con precio aproximado (nuevo o de segunda mano)' : ''}${local && online ? '; y ' : ''}${online ? 'plataforma y herramientas con su cuota (tienda online o app, alojamiento, dominio, pasarela de pago, email, software), almacén o logística externa, embalaje y stock inicial' : ''}; y proveedores.`;
  pasos.push(`4. ${paso4.charAt(0).toUpperCase()}${paso4.slice(1)}`);
  pasos.push('5. Personal: puestos, horas y coste total para la empresa (sueldo bruto más cotizaciones de la empresa en ese país), o la cuota de autónomo. El sueldo del fundador NO va aquí (lo pone Finanzas).');
  pasos.push(`6. Plazos: calendario hasta ${local ? 'abrir' : 'lanzar'} y cuántos meses se pagan costes antes de vender.`);
  pasos.push(`7. Formas de arriesgar menos: 2-3 maneras de empezar con menos inversión o sin el bloqueante (${local ? 'obrador compartido, puesto en un mercado, local de segunda mano...' : 'vender bajo pedido, dropshipping, un marketplace antes que una web propia, un prototipo sin programar...'}), con lo que cambia en cada caso.`);
  const ejemplo = local
    ? `"inversion_inicial": [
    {"concepto": "Fianza del local (2 meses)", "importe": 3600, "recuperable": true, "fuente": "cálculo: 2 meses de alquiler"},
    {"concepto": "Obra y salida de humos", "importe": 14000, "fuente": "https://... (precio de referencia)"}
  ],
  "costes_fijos_mensuales": [
    {"concepto": "Alquiler", "importe": 1800, "desde": "preparacion", "fuente": "https://... (anuncios de locales de la zona)"},
    {"concepto": "Ayudante a media jornada (coste empresa)", "importe": 1150, "desde": "apertura", "fuente": "cálculo: sueldo del convenio (https://...) + cotizaciones (https://...)"}
  ]`
    : `"inversion_inicial": [
    {"concepto": "Stock inicial", "importe": 2500, "fuente": "cálculo: 500 unidades × 5 € (https://... proveedor)"},
    {"concepto": "Diseño de la tienda online y fotos", "importe": 1200, "fuente": "https://... (tarifas)"}
  ],
  "costes_fijos_mensuales": [
    {"concepto": "Plataforma de la tienda online", "importe": 39, "desde": "preparacion", "fuente": "https://... (precios)"},
    {"concepto": "Almacén y preparación de pedidos (cuota fija)", "importe": 150, "desde": "apertura", "fuente": "https://..."}
  ]`;
  return `${encabezado(dep, p)}

Tu trabajo: qué hace falta para ${local ? 'abrir' : 'lanzar'} y qué lo puede impedir. Aquí salen los problemas que no se ven en la idea: ${local ? 'un requisito técnico del local (como una salida de humos para poder freír), una licencia que tarda meses' : 'una obligación legal (como el IVA del país del comprador o el derecho de devolución), un envío que se come el margen, una plataforma que cobra por cada venta'} o un sueldo que cuesta bastante más de lo que se cobra.${p.web ? ' Búscalos para este caso concreto en fuentes oficiales.' : ` Sin internet, la normativa va como "VERIFICAR con ${local ? 'el ayuntamiento o ' : ''}un gestor", y los precios ${local ? 'de alquiler y equipos' : 'de plataforma, logística y envío'} como [POR VERIFICAR].`}

${investigacion(p, 'operaciones')}
${pasos.join('\n')}

Nota: 5 = sencillo y sin trabas · 3 = viable, con trámites o inversión importantes · 1 = hay requisitos que el plan no puede cumplir.

${contexto(p, dep.entradas, 3000)}

${formatoRespuesta('Operaciones: <una frase con lo esencial>', 900, `{
  ${JSON_BASE},
  "moneda": "${m}",
  "meses_preparacion": ${local ? 3 : 1},
  "dias_apertura_mes": ${local ? 26 : 30},
  "capacidad_maxima_mensual": ${local ? 2600 : 1500},
  ${ejemplo}
}
("desde": "preparacion" si se paga desde el mes 1, "apertura" si empieza al ${local ? 'abrir' : 'lanzar'}. Importes sin IVA si la empresa lo recupera. Ni el sueldo del fundador ni el marketing van aquí. Cada importe lleva su "fuente".)`)}

Secciones: conclusión; "## Bloqueantes" primero, con su solución y su coste; "## El día a día"; "## Capacidad"; "## Requisitos y permisos" (tabla: requisito, qué pide, coste, plazo, ¿bloquea?${p.web ? ', fuente' : ''}); ${local ? '"## Local"' : '"## Plataforma y logística"'}${t === 'mixto' ? '; "## Plataforma y logística"' : ''}; "## Inversión inicial": escribe {{TABLA_INVERSION}}; "## Costes fijos al mes": escribe {{TABLA_FIJOS}}; "## Personal"; "## Proveedores"; "## Calendario hasta ${local ? 'abrir' : 'lanzar'}"; "## Formas de arriesgar menos"${p.web ? '; "## Fuentes"' : ''}.`;
}

export function procesarOperaciones(p, respuesta) {
  const { informe, datos, error } = separarRespuesta(respuesta);
  if (!datos) throw new ErrorValidador(`El informe de operaciones no trae sus datos (${error}).`);
  const comun = normalizarComun(datos);
  const m = /^[A-Z]{3}$/.test(String(datos.moneda || '')) ? datos.moneda : p.ficha?.moneda || 'EUR';
  const fuente = (x) => texto(x.fuente, 400) || '[SUPUESTO] sin fuente';
  const inversion = lista(datos.inversion_inicial).map((i) => ({ concepto: texto(i.concepto, 100) || 'Inversión', importe: Math.max(0, num(i.importe, 0)), recuperable: Boolean(i.recuperable), fuente: fuente(i) }));
  const fijos = lista(datos.costes_fijos_mensuales)
    .map((f) => ({ concepto: texto(f.concepto, 100) || 'Coste fijo', importe: Math.max(0, num(f.importe, 0)), desde: f.desde === 'preparacion' || f.desde === 'apertura' ? f.desde : num(f.desde, null) ?? 'apertura', fuente: fuente(f) }))
    .filter((f) => !/fundador|tu sueldo|mi sueldo/i.test(f.concepto));
  const ops = {
    moneda: m,
    meses_preparacion: Math.max(0, entero(datos.meses_preparacion, 1)),
    dias_apertura_mes: Math.min(31, Math.max(1, num(datos.dias_apertura_mes, 26))),
    capacidad_maxima_mensual: num(datos.capacidad_maxima_mensual, null),
    inversion_inicial: inversion,
    costes_fijos_mensuales: fijos,
    bloqueantes: comun.bloqueantes,
  };
  const totalInv = inversion.reduce((t, i) => t + i.importe, 0);
  const totalFijos = fijos.reduce((t, f) => t + f.importe, 0);
  const conocidas = enlacesComprobados(p);
  const deDonde = (x) => {
    // En la oficina solo vale un enlace que haya visto ella misma en la web.
    const o = origenDe(x.fuente, { comprobadas: conocidas });
    return `${esFundado(o) ? '' : '⚠ '}${etiquetaOrigen(o)}`;
  };
  const tablaInv = `${tablaMd(['Concepto', 'Importe', 'Recuperable', 'De dónde sale'], [...inversion.map((i) => [i.concepto, dinero(i.importe, m), i.recuperable ? 'sí' : '', deDonde(i)]), ['**Total**', `**${dinero(totalInv, m)}**`, '', '']])}`;
  const tablaFijos = `${tablaMd(['Concepto', 'Al mes', 'Desde', 'De dónde sale'], [...fijos.map((f) => [f.concepto, dinero(f.importe, m), f.desde === 'preparacion' ? 'preparación' : f.desde === 'apertura' ? 'apertura' : `mes ${f.desde}`, deDonde(f)]), ['**Total**', `**${dinero(totalFijos, m)}**`, '', '']])}\n\nSin el sueldo del fundador ni el marketing: los suma Finanzas.`;
  return {
    archivos: { '08-operaciones.md': componerInforme(departamento('operaciones'), p, comun, informe, { TABLA_INVERSION: tablaInv, TABLA_FIJOS: tablaFijos }), 'operaciones.json': JSON.stringify(ops, null, 2) + '\n' },
    comun,
    destacado: `Inversión ${dinero(totalInv, m)}`,
  };
}

// ---------- 9. Finanzas ----------

// El sueldo del fundador: el que ha dicho el usuario (también 0) o, si no lo ha dicho, lo que necesita ganar.
function lineaSueldo(p, m) {
  const sueldo = num(p.ficha?.sueldo, null);
  const ganar = p.ficha?.ganar != null ? dinero(p.ficha.ganar, m) : null;
  if (sueldo === 0) return `el sueldo del fundador: el usuario ha dicho que al principio no se pagará nada, así que va en "otros_costes_fijos" con "importe": 0, "fundador": true y "fuente": "usuario: no se paga sueldo al principio".${ganar ? ` Lo que quiere ganar (${ganar} al mes) es un objetivo de beneficio, no un coste: no lo sumes a los costes.` : ''}`;
  if (sueldo > 0) return `el sueldo del fundador que ha dicho el usuario (${dinero(sueldo, m)} al mes) en "otros_costes_fijos" con "fundador": true y "fuente": "usuario: ...".${ganar && num(p.ficha.ganar, 0) !== sueldo ? ` Lo que quiere ganar (${ganar} al mes) es su objetivo, no un coste.` : ''}`;
  return `el sueldo del fundador en "otros_costes_fijos" con "fundador": true y el mínimo que necesita ganar (${ganar || 'supón con sensatez'}), con "fuente": "decisión: ...". Si el usuario ha dicho que no se pagará sueldo, pon "importe": 0.`;
}

// ---------- Comprobación de cifras (Finanzas, antes de las cuentas) ----------
// Como un cirujano: cada cifra que entra en las cuentas sin una fuente actual y comprobada se busca en
// la web, una a una, con su página, su fecha y la frase que la dice. Lo que no aparece se queda
// [POR VERIFICAR], a la vista: no se inventa.

export const RUTA_COMPROBACION = 'comprobacion.json';
export const RUTA_COMPROBACION_MD = 'comprobacion.md';
export const CIFRAS_POR_LOTE = 5;
export const MAX_CIFRAS = 40;

const motivoDe = (o) => ({ sin_fuente: 'sin fuente', supuesto: 'es un supuesto', web_sin_comprobar: 'el enlace no salió de una búsqueda', web_antigua: `la fuente es antigua${o.fecha ? ` (${anioDe(o.fecha) || o.fecha})` : ''}`, calculo_sin_datos: 'es un cálculo sin datos con fuente' })[o?.tipo] || 'sin fuente comprobada';

// ¿Está la cifra en la página? Durante la validación se guarda lo que leyó Claude de cada página (los
// extractos que le pasaron las herramientas). Una cifra solo cuenta como comprobada si la frase que cita
// o su número aparecen en ese texto: así no vale una cifra puesta a ojo con un enlace de verdad.
const normalizarParaBuscar = (t) =>
  String(t || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[«»“”"'‘’`´]/g, ' ')
    .replace(/[–—−]/g, '-')
    .replace(/[  ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export function numerosEnTexto(t) {
  const out = [];
  for (const m of String(t || '').matchAll(/\d{1,3}(?:[.,  ]\d{3})+(?:[.,]\d+)?|\d+(?:[.,]\d+)?/g)) {
    const n = num(m[0].replace(/[  ]/g, ''), null);
    if (n != null) out.push(n);
  }
  return out;
}

const casi = (a, b) => Math.abs(a - b) <= Math.max(0.005, Math.abs(b) * 0.005);

// 'cita' (la frase y sus cifras están en la página), 'numero' (sus cifras están), 'no_aparece',
// 'no_cuadra' (las cifras están, pero el valor no sale de ellas) o 'sin_texto' (no hay texto que mirar).
export function verificarEnPagina({ cita = '', valor = null, porcentual = false, calculo = '' } = {}, pagina) {
  if (!pagina || !String(pagina).trim()) return 'sin_texto';
  const pag = normalizarParaBuscar(pagina);
  const numerosPagina = numerosEnTexto(pagina);
  const esta = (n) => numerosPagina.some((x) => casi(x, n));
  const c = normalizarParaBuscar(cita);
  const trozos = c.split(/\s*(?:…|\.\.\.)\s*/).map((x) => x.replace(/^[\s:;,.-]+|[\s:;,.-]+$/g, '')).filter((x) => x.length >= 12);
  // Los años ("2026") no cuentan como cifra si hay otras: la fecha se comprueba aparte.
  const todos = numerosEnTexto(cita);
  const sinAnios = todos.filter((n) => !(Number.isInteger(n) && n >= 1990 && n <= 2039));
  const numerosCita = sinAnios.length ? sinAnios : todos;
  const fraseOk = trozos.length > 0 && trozos.every((x) => pag.includes(x));
  const v = valor != null && Number.isFinite(Number(valor)) ? Number(valor) : null;
  // El valor de las cuentas tiene que salir de la cifra de la página: la misma, al mes/al año,
  // en porcentaje... o con el cálculo a la vista.
  const sale = (n) => v == null || [n, n / 12, n * 12, n / 100, n * 100, n / 52, n * 52, n / 4.33, n * 4.33].some((x) => casi(v, x));
  if (numerosCita.length) {
    if (!numerosCita.every(esta)) return 'no_aparece';
    if (!String(calculo || '').trim() && !numerosCita.some(sale)) return 'no_cuadra';
    return fraseOk ? 'cita' : 'numero';
  }
  // Una cita sin números: el valor (o su porcentaje) tiene que estar en la página.
  if (v != null && (esta(v) || (porcentual && esta(v * 100)))) return fraseOk ? 'cita' : 'numero';
  return 'no_aparece';
}

// Las cifras de las cuentas que no tienen fundamento, de la que más pesa a la que menos. Con
// "textoDe(url)" (lo leído en esta validación), también las que citan una página donde su número no está.
export function cifrasAComprobar(p, sup, textoDe = null) {
  const comprobadas = enlacesComprobados(p);
  const j = (r) => {
    try {
      return p.archivos[r] ? JSON.parse(p.archivos[r]) : null;
    } catch {
      return null;
    }
  };
  const m = sup?.moneda || p.ficha?.moneda || 'EUR';
  const items = [];
  const anadir = (x, prioridad, peso) => {
    const origen = origenDe(x.fuente, { comprobadas });
    if (esFundado(origen)) {
      // Con enlace comprobado, pero ¿está la cifra en lo que se leyó de esa página?
      if (origen.tipo !== 'web' || !textoDe || x.soloFuente) return;
      const pagina = textoDe(origen.url);
      const porcentual = String(x.unidad || '').startsWith('tanto');
      const cita = String(x.fuente || '').match(/«([^»]{8,})»/)?.[1] || '';
      if (verificarEnPagina({ cita, valor: x.valor, porcentual }, pagina) !== 'no_aparece') return;
      items.push({ ...x, motivo: 'su número no aparece en la página que cita', prioridad, peso: Math.abs(peso || 0) });
      return;
    }
    items.push({ ...x, motivo: motivoDe(origen), prioridad, peso: Math.abs(peso || 0) });
  };
  const ops = j('operaciones.json');
  const mkt = j('marketing.json');
  const pre = j('precio.json');
  const pob = j('clientes/poblacion.json');
  lista(pre?.productos).forEach((x, i) => {
    if (!(num(x.precio, 0) > 0)) return;
    const campoFuente = x.fuente_coste != null || x.fuente == null ? 'fuente_coste' : 'fuente';
    anadir({ id: `precio.coste.${i}`, archivo: 'precio.json', ruta: ['productos', i], campo: 'coste_unitario', campoFuente, concepto: `Coste de producir o servir «${texto(x.nombre, 80)}»`, valor: num(x.coste_unitario, 0), unidad: `${m} por unidad vendida`, fuente: x.fuente_coste ?? x.fuente }, 1, num(x.coste_unitario, 0) * 1000);
  });
  lista(mkt?.canales_venta).forEach((c, i) => {
    if (!(tasa(c.comision, 0) > 0)) return;
    anadir({ id: `mkt.comision.${i}`, archivo: 'marketing.json', ruta: ['canales_venta', i], campo: 'comision', campoFuente: 'fuente', concepto: `Comisión de «${texto(c.nombre, 60)}» por cada venta`, valor: tasa(c.comision, 0), unidad: 'tanto por uno (0,15 = 15 %)', fuente: c.fuente }, 1, tasa(c.comision, 0) * 100000);
  });
  if (pob && pob.total != null) anadir({ id: 'poblacion.total', archivo: 'clientes/poblacion.json', ruta: [], campo: null, campoFuente: 'fuente', concepto: `Personas (o empresas) en el mercado${pob.descripcion ? `: ${texto(pob.descripcion, 160)}` : ''}`, valor: num(pob.total, 0), unidad: 'personas', fuente: pob.fuente, soloFuente: true }, 1, 1e9);
  if (mkt?.alcance) {
    const a = mkt.alcance;
    const nuevas = Array.isArray(a.nuevas_personas_mes) ? a.nuevas_personas_mes : [a.nuevas_personas_mes];
    anadir({ id: 'mkt.alcance', archivo: 'marketing.json', ruta: ['alcance'], campo: null, campoFuente: Array.isArray(a.fuentes) ? 'fuentes' : 'fuente', concepto: 'Personas nuevas que conocerían el negocio cada mes por el marketing (alcance de los canales)', valor: num(nuevas[0], 0), unidad: 'personas al mes', fuente: lista(a.fuentes).join(' ') || a.fuente, soloFuente: true }, 1, 1e8);
  }
  if (pre && pre.iva != null) anadir({ id: 'precio.iva', archivo: 'precio.json', ruta: [], campo: 'iva', campoFuente: 'iva_fuente', concepto: 'Impuesto de venta (IVA) que se aplica a este producto o servicio', valor: tasa(pre.iva, 0), unidad: 'tanto por uno (0,21 = 21 %)', fuente: pre.iva_fuente ?? pre.fuente_iva }, 2, 1e5);
  lista(ops?.inversion_inicial).forEach((x, i) => anadir({ id: `ops.inversion.${i}`, archivo: 'operaciones.json', ruta: ['inversion_inicial', i], campo: 'importe', campoFuente: 'fuente', concepto: texto(x.concepto, 120), valor: num(x.importe, 0), unidad: `${m}, una vez`, fuente: x.fuente }, 3, num(x.importe, 0)));
  lista(ops?.costes_fijos_mensuales).forEach((x, i) => anadir({ id: `ops.fijo.${i}`, archivo: 'operaciones.json', ruta: ['costes_fijos_mensuales', i], campo: 'importe', campoFuente: 'fuente', concepto: texto(x.concepto, 120), valor: num(x.importe, 0), unidad: `${m} al mes`, fuente: x.fuente }, 3, num(x.importe, 0) * 12));
  lista(sup?.otra_inversion).forEach((x, i) => anadir({ id: `sup.inversion.${i}`, archivo: null, ruta: ['otra_inversion', i], campo: 'importe', campoFuente: 'fuente', concepto: texto(x.concepto, 120), valor: num(x.importe, 0), unidad: `${m}, una vez`, fuente: x.fuente }, 3, num(x.importe, 0)));
  lista(sup?.otros_costes_fijos).forEach((x, i) => {
    if (x?.fundador) return;
    anadir({ id: `sup.fijo.${i}`, archivo: null, ruta: ['otros_costes_fijos', i], campo: 'importe', campoFuente: 'fuente', concepto: texto(x.concepto, 120), valor: num(x.importe, 0), unidad: `${m} al mes`, fuente: x.fuente }, 3, num(x.importe, 0) * 12);
  });
  lista(sup?.financiacion).forEach((f, i) => {
    if (!(num(f.importe, 0) > 0)) return;
    anadir({ id: `sup.interes.${i}`, archivo: null, ruta: ['financiacion', i], campo: 'interes_anual', campoFuente: 'fuente', concepto: `Interés anual de «${texto(f.nombre || 'préstamo', 60)}» (${dinero(num(f.importe, 0), m)})`, valor: tasa(f.interes_anual, 0), unidad: 'tanto por uno al año (0,07 = 7 %)', fuente: f.fuente }, 2, num(f.importe, 0) * tasa(f.interes_anual, 0));
  });
  return items.sort((a, b) => a.prioridad - b.prioridad || b.peso - a.peso).slice(0, MAX_CIFRAS);
}

export function promptComprobacion(p, lote, k, total) {
  const dep = departamento('finanzas');
  const filas = lote.map((x, i) => `${i + 1}. [${x.id}] ${x.concepto}: ${x.unidad.startsWith('tanto') ? porcentaje(x.valor, 1) : numero(x.valor, x.valor % 1 ? 2 : 0)} (${x.unidad}). Por qué hay que comprobarla: ${x.motivo}.${x.fuente ? ` Lo que pone ahora: «${texto(x.fuente, 220)}».` : ''}`).join('\n');
  return `Eres el departamento de ${dep.sala} de una oficina que valida ideas de negocio antes de gastar dinero. Proyecto: "${p.nombre}"${lugarDe(p) ? ` (${lugarDe(p)})` : ''}. Tipo de negocio: ${tipoTexto(p)}${p.ficha?.mercado ? `; mercado: ${p.ficha.mercado}` : ''}. Moneda: ${p.ficha?.moneda || 'EUR'}. Fecha: ${hoy()}.

Antes de hacer las cuentas compruebas, como un cirujano, las cifras que no tienen una fuente actual y comprobada. Lote ${k} de ${total}:
${filas}

Para cada cifra:
- Búscala en la web: tarifas y precios publicados, webs oficiales (impuestos, tasas, registros), comparadores, convenios y colegios profesionales, en el idioma del lugar y con el año (${new Date().getFullYear()}). Vale lo del año en curso o del anterior; las webs oficiales, mientras estén en vigor.
- Si la encuentras: el valor en la MISMA unidad de la cifra (si la página da otra, conviértelo y di el cálculo), la URL (una de las que te han devuelto las herramientas), la fecha del dato y la frase o la fila de la página que lo dice, copiada tal cual, en su idioma y sin traducir. La oficina comprobará que esa frase y su cifra están en lo que leíste de esa página: si no están, la cifra no vale. Si hay un rango, el valor que encaja con este negocio y el rango.
- Si no la encuentras tras buscarla bien, dilo: qué has buscado y a quién hay que pedir el presupuesto. No vale una cifra sin su página.
- No inventes ni redondees a ojo: o la página lo dice, o se queda por verificar.

Investiga primero con las herramientas (como mucho 6 llamadas en total: búsquedas cortas, 2-3 consultas cada una, y lee las páginas que den las cifras). Cuando termines, responde solo con un bloque \`\`\`json:
{"cifras": [
  {"id": "${lote[0]?.id || 'ops.fijo.0'}", "encontrada": true, "valor": 45, "rango": "35-60", "url": "https://...", "fecha": "2026-10", "cita": "frase de la página con la cifra", "calculo": "540 € al año ÷ 12", "nota": "por qué este valor"},
  {"id": "...", "encontrada": false, "buscado": ["consulta 1", "consulta 2"], "pedir_a": "un gestor de autónomos de la zona"}
]}`;
}

// Mete lo encontrado en los datos de las cuentas: valor y fuente (URL, fecha y cita) o [POR VERIFICAR].
export function aplicarComprobacion(p, sup, items, datos, comprobadas) {
  const archivos = {};
  const leer = (r) => {
    if (!(r in archivos)) {
      try {
        archivos[r] = p.archivos[r] ? JSON.parse(p.archivos[r]) : null;
      } catch {
        archivos[r] = null;
      }
    }
    return archivos[r];
  };
  const destino = (it) => {
    let o = it.archivo ? leer(it.archivo) : sup;
    for (const k of it.ruta) o = o?.[k];
    return o && typeof o === 'object' ? o : null;
  };
  const registro = [];
  const respuestas = new Map(lista(datos?.cifras).filter((r) => r && r.id).map((r) => [String(r.id), r]));
  for (const it of items) {
    const r = respuestas.get(it.id);
    const obj = destino(it);
    if (!obj) continue;
    const ponerFuente = (t) => {
      if (it.campoFuente === 'fuentes') obj.fuentes = [t];
      else obj[it.campoFuente] = t;
    };
    const url = r?.url && typeof r.url === 'string' ? r.url.trim() : null;
    const info = url ? comprobadas.get(normalizarUrl(url)) : null;
    const fecha = (typeof r?.fecha === 'string' && /^\d{4}/.test(r.fecha) ? r.fecha.slice(0, 10) : null) || info?.fecha || (url ? fechaEnTexto(url) : null);
    const antigua = Boolean(url && fecha && esAntigua(fecha) && !esOficial(url));
    const porcentual = it.unidad.startsWith('tanto');
    const valor = r ? (porcentual ? tasa(r.valor, null) : num(r.valor, null)) : null;
    // Una página que da otra cifra no "comprueba" la nuestra (si solo se pone la fuente), y un salto de
    // más de 20 veces suele ser un error de unidad (al año en vez de al mes...): eso se revisa a mano.
    const lejos = valor != null && it.valor > 0 && (it.soloFuente ? Math.abs(valor - it.valor) / it.valor > 0.15 : valor > 0 && (valor / it.valor > 20 || it.valor / valor > 20));
    // Y la cifra (o la frase que la dice) tiene que estar en lo que se leyó de esa página.
    const enPagina = r?.verificacion || 'sin_texto';
    if (r?.encontrada && url && info && !antigua && !lejos && (enPagina === 'cita' || enPagina === 'numero') && (it.soloFuente || (valor != null && valor >= 0))) {
      if (!it.soloFuente && it.campo) obj[it.campo] = porcentual ? redondear(valor, 4) : redondear(valor, 2);
      const cita = texto(r.cita, 200);
      ponerFuente(`${url}${fecha ? ` (${fecha.slice(0, 7)})` : ''}${cita ? ` · «${cita}»` : ''}${r.calculo ? ` · cálculo: ${texto(r.calculo, 160)}` : ''}`);
      registro.push({ id: it.id, concepto: it.concepto, unidad: it.unidad, antes: it.valor, ahora: it.soloFuente || !it.campo ? it.valor : obj[it.campo], estado: 'comprobada', enPagina, url, fecha, cita, rango: texto(r.rango, 80), calculo: texto(r.calculo, 160), nota: texto(r.nota, 300), motivo: it.motivo });
    } else {
      const porque = !r ? 'no se llegó a buscar' : !r.encontrada ? 'no se ha encontrado en la web' : !url || !info ? 'el enlace no salió de las búsquedas' : antigua ? `la única fuente es antigua (${anioDe(fecha) || fecha})` : lejos ? `la página da ${porcentual ? porcentaje(valor, 1) : numero(valor, valor % 1 ? 2 : 0)}, muy distinto: revisa la cifra y su unidad${url ? ` en ${url}` : ''}` : enPagina === 'no_aparece' ? 'la cifra que se dio no aparece en lo que se leyó de esa página' : enPagina === 'no_cuadra' ? 'el valor no sale de la cifra de la página (falta el cálculo)' : enPagina === 'sin_texto' ? 'no se pudo leer la página para comprobar la cifra' : 'el valor no es válido';
      const buscado = lista(r?.buscado).map((x) => texto(x, 80)).filter(Boolean).slice(0, 4);
      const pedirA = texto(r?.pedir_a, 120);
      // Lo que no se ha podido comprobar se deja como estaba (sigue sin fundamento) y se apunta en el registro.
      registro.push({ id: it.id, concepto: it.concepto, unidad: it.unidad, antes: it.valor, ahora: it.valor, estado: 'por_verificar', porque, buscado, pedirA, motivo: it.motivo });
    }
  }
  const nuevos = {};
  for (const [r, obj] of Object.entries(archivos)) if (obj) nuevos[r] = JSON.stringify(obj, null, 2) + '\n';
  return { archivos: nuevos, registro };
}

// El anexo "Comprobación de cifras": qué se ha buscado, qué ha cambiado y qué sigue por verificar.
export function archivoComprobacion(registro, m = 'EUR') {
  const comp = registro.filter((x) => x.estado === 'comprobada');
  const por = registro.filter((x) => x.estado !== 'comprobada');
  const valor = (x, v) => (v == null ? '—' : x.unidad.startsWith('tanto') ? porcentaje(v, 1) : x.unidad.startsWith('personas') ? numero(v) : dinero(v, m, v % 1 ? 2 : 0));
  const tabla = comp.length
    ? tablaMd(['Cifra', 'Antes', 'Ahora', 'Fuente', 'Lo que dice la página', 'En la página'], comp.map((x) => [texto(x.concepto, 90), valor(x, x.antes), `${valor(x, x.ahora)}${x.rango ? ` (rango ${x.rango})` : ''}`, `[${dominioDe(x.url)}](${x.url})${x.fecha ? ` (${x.fecha.slice(0, 7)})` : ''}`, `${x.cita ? `«${x.cita}»` : '—'}${x.calculo ? ` · ${x.calculo}` : ''}`, x.enPagina === 'cita' ? 'la frase está' : x.enPagina === 'numero' ? 'el número está' : '—']))
    : '';
  const lineas = por.map((x) => `- **${texto(x.concepto, 100)}** (${valor(x, x.antes)}): ${x.porque}${x.buscado?.length ? `; buscado: ${x.buscado.join('; ')}` : ''}${x.pedirA ? `. Pide presupuesto a ${x.pedirA}` : ''}.`);
  return `# Comprobación de cifras\n\nAntes de hacer las cuentas, Finanzas ha buscado en la web, una a una, las ${numero(registro.length)} cifras que no tenían una fuente actual y comprobada (sin fuente, supuestos, enlaces que no salieron de una búsqueda, fuentes de hace más de 2 años o cálculos sin datos). Cada cifra comprobada lleva su página, su fecha y la frase que la dice, y la oficina ha comprobado que esa frase (o su número) está de verdad en lo que se leyó de la página. Lo que no ha aparecido queda **[POR VERIFICAR]**: no se inventa, y las cuentas lo cuentan como sin fundamento.\n\n**Comprobadas: ${numero(comp.length)} de ${numero(registro.length)}.** Por verificar: ${numero(por.length)}.\n\n${tabla ? `## Comprobadas\n\n${tabla}\n\n` : ''}${lineas.length ? `## Por verificar\n\n${lineas.join('\n')}\n` : ''}`;
}

export function promptSupuestos(p) {
  const dep = departamento('finanzas');
  const json = (r) => recortarTexto(p.archivos[r] || '(no hay)', 3000);
  const res = p.archivos['clientes/resultados.json'] ? JSON.parse(p.archivos['clientes/resultados.json']) : null;
  const m = p.ficha?.moneda || 'EUR';
  const sus = esSuscripcion(p);
  const investiga = p.web ? `Investiga primero con las herramientas (como mucho 3 llamadas): ${queInvestigar(p, 'finanzas')} Cuando termines, responde solo con el bloque JSON.\n\n` : '';
  return `${encabezado(dep, p, { informe: false })}

Tu trabajo ahora: los supuestos de las cuentas. Las ventas NO las estimas tú: la oficina simula el mercado entero (de 100.000 a 500.000 personas, mes a mes) con la población de la sala de clientes, el alcance de Marketing, el precio y lo que respondió cada persona entrevistada. La calculadora lee directamente precio.json, operaciones.json y marketing.json (abajo). Tú pones lo que falta, y cada cifra con su "fuente".

${investiga}1. ${sus ? 'Bajas de suscriptores al mes ("churn_mensual")' : 'Clientes habituales que dejan de comprar cada mes ("abandono_mensual")'}: con la fuente de un dato del sector si lo hay; si no, "[SUPUESTO]" y el porqué (${sus ? 'un 5-8 % al mes es habitual en suscripciones de consumo' : 'un 10 % al mes significa que un cliente habitual dura unos 10 meses'}).
2. El dinero propio ("capital_disponible", un número, con su fuente en "fuente_capital"; de la ficha: ${p.ficha?.capital != null ? dinero(p.ficha.capital, m) : 'no lo dijo, supón con sensatez'}), "colchon_meses_fijos": 3, y ${lineaSueldo(p, m)}
3. Estacionalidad si el sector la tiene (12 factores desde enero; "mes_inicio_calendario" = mes del año en que empieza el mes 1). "financiacion" solo si el usuario la tiene o la plantea, con la fuente del interés.
4. Costes fijos o inversiones que falten en operaciones.json, cada uno con su fuente.
5. "demanda_respaldo": una estimación prudente de ventas al mes, solo por si no se pudiera simular el mercado (la compra realista de los clientes simulados es ${porcentaje(res?.compra_estimada)} y repetirían cada mes o más ${porcentaje(res?.recompra?.repetirian_cada_mes_o_mas)} de los que compran).
6. 2-3 "palancas" para mejorar las cuentas (factores sobre el caso base: "ventas", "precio", "coste" de producto o "fijos"), que la calculadora probará.

precio.json:
${json('precio.json')}

operaciones.json:
${json('operaciones.json')}

marketing.json:
${json('marketing.json')}

clientes/poblacion.json:
${json('clientes/poblacion.json')}

${contexto(p, ['idea', 'clientes'], 2500)}

Responde solo con un bloque \`\`\`json:
{
  "moneda": "${m}", "meses": 24, "unidad": "${sus ? 'suscriptores' : 'cajas'}",
  "capital_disponible": 15000, "fuente_capital": "usuario: dinero propio para arrancar", "colchon_meses_fijos": 3,
  "demanda": {"origen": "mercado", "estacionalidad": [1,1,1,1,0.9,0.8,0.6,0.6,1,1.1,1.2,1.4], "mes_inicio_calendario": 3},
  "mercado": {"tipo": "${sus ? 'suscripcion' : 'unidades'}", "${sus ? 'churn_mensual' : 'abandono_mensual'}": {"valor": ${sus ? '0.06' : '0.10'}, "fuente": "https://... o [SUPUESTO] ..."}},
  "demanda_respaldo": {"base": {"inicio": 400, "objetivo": 1200, "meses_rampa": 8}, "explicacion": "..."},
  "otros_costes_fijos": [{"concepto": "Tu sueldo (lo mínimo que necesitas)", "importe": 1400, "desde": "apertura", "fundador": true, "fuente": "decisión: lo que necesitas ganar al mes"}],
  "otra_inversion": [],
  "financiacion": [],
  "palancas": [{"nombre": "Subir el precio un 10 %", "precio": 1.1}, {"nombre": "Alquiler más barato (-20 % de fijos)", "fijos": 0.8}]
}`;
}

export function procesarSupuestos(p, respuesta) {
  const { datos, error } = separarRespuesta(respuesta);
  if (!datos) throw new ErrorValidador(`Los supuestos de las cuentas no son válidos (${error}).`);
  const { palancas, demanda_respaldo: respaldo, escenarios, ...sup } = datos;
  const sus = esSuscripcion(p) || sup?.mercado?.tipo === 'suscripcion' || sup?.demanda?.tipo === 'suscripcion';
  sup.demanda = { ...(sup.demanda && typeof sup.demanda === 'object' ? sup.demanda : {}), origen: 'mercado' };
  sup.mercado = { ...(sup.mercado && typeof sup.mercado === 'object' ? sup.mercado : {}), tipo: sus ? 'suscripcion' : 'unidades' };
  // Una cifra con su fuente ({"valor": 500, "fuente": "..."}) vale como número.
  if (sup.capital_disponible && typeof sup.capital_disponible === 'object') {
    if (!sup.fuente_capital && sup.capital_disponible.fuente) sup.fuente_capital = String(sup.capital_disponible.fuente).slice(0, 300);
    sup.capital_disponible = num(sup.capital_disponible, null);
  }
  if (num(sup.capital_disponible, null) == null && p.ficha?.capital != null) {
    sup.capital_disponible = p.ficha.capital;
    sup.fuente_capital = sup.fuente_capital || 'usuario: dinero propio de la ficha';
  }
  // El sueldo que ha decidido el usuario manda (también si es 0).
  const sueldo = num(p.ficha?.sueldo, null);
  if (sueldo != null) {
    const fijos = lista(sup.otros_costes_fijos);
    const m = p.ficha?.moneda || 'EUR';
    const fuente = sueldo === 0 ? 'usuario: no se paga sueldo al principio' : `usuario: se paga ${dinero(sueldo, m)} al mes`;
    const esCuota = (f) => /aut[oó]nomo|cuota|seguridad social|cotizaci|seguro|mutua/i.test(String(f.concepto || ''));
    const unico = fijos.filter((x) => x?.fundador).length === 1;
    const delSueldo = fijos.filter((f) => f && f.fundador && (/sueldo|salario|retribuci|n[oó]mina|cobr|ganar/i.test(String(f.concepto || '')) || (unico && !esCuota(f))));
    if (delSueldo.length) {
      delSueldo.forEach((f, i) => {
        if (num(f.importe, null) === (i ? 0 : sueldo)) return;
        f.importe = i ? 0 : sueldo;
        f.fuente = fuente;
      });
    } else fijos.unshift({ concepto: sueldo === 0 ? 'Tu sueldo (al principio no te pagas)' : 'Tu sueldo', importe: sueldo, desde: 'apertura', fundador: true, fuente });
    sup.otros_costes_fijos = fijos;
  }
  for (const f of lista(sup.otros_costes_fijos)) if (!f.fuente) f.fuente = f.fundador ? 'decisión: lo que necesitas ganar' : '[SUPUESTO] sin fuente';
  for (const f of lista(sup.otra_inversion)) if (!f.fuente) f.fuente = '[SUPUESTO] sin fuente';
  const palancasLimpias = lista(palancas)
    .map((x) => ({ nombre: texto(x.nombre, 80), ventas: num(x.ventas, 1), precio: num(x.precio, 1), coste: num(x.coste, 1), fijos: num(x.fijos, 1) }))
    .filter((x) => x.nombre)
    .slice(0, 4);
  // Por si no se pudiera simular el mercado: la estimación a mano (las cuentas quedan sin fundamento).
  const r = respaldo && typeof respaldo === 'object' ? respaldo : null;
  const respaldoLimpio = r && (r.base || Array.isArray(r.serie)) ? { tipo: sus ? 'suscripcion' : 'unidades', ...r, churn_mensual: sus ? tasa(sup.mercado.churn_mensual?.valor ?? sup.mercado.churn_mensual, 0.06) : undefined, estacionalidad: sup.demanda.estacionalidad, mes_inicio_calendario: sup.demanda.mes_inicio_calendario } : null;
  return { sup, palancas: palancasLimpias, respaldo: respaldoLimpio, escenarios };
}

// Prepara la simulación de mercado con lo que han dejado los departamentos.
export function entradaMercado(p, sup, d, modo) {
  const j = (r) => (p.archivos[r] ? JSON.parse(p.archivos[r]) : null);
  return prepararMercado({
    slug: p.slug,
    poblacion: j('clientes/poblacion.json'),
    cfg: j('clientes/segmentos.json'),
    respuestas: d?.respuestas || [],
    precio: j('precio.json'),
    mkt: j('marketing.json'),
    sup,
    modo,
    comprobadas: enlacesComprobados(p),
  });
}

// mercado: el JSON de la simulación (o null si no se pudo hacer: entonces manda la demanda a mano).
export function calcularFinanzas(p, sup, palancas, mercado = null, respaldo = null) {
  const j = (r) => (p.archivos[r] ? JSON.parse(p.archivos[r]) : null);
  const supCalc = mercado ? sup : { ...sup, demanda: respaldo || { tipo: 'unidades', base: { inicio: 0, objetivo: 0, meses_rampa: 1 }, explicacion: 'Sin mercado simulado ni estimación' } };
  const c = prepararModelo(p.slug, { sup: supCalc, precio: j('precio.json'), ops: j('operaciones.json'), mkt: j('marketing.json'), mercado, poblacion: j('clientes/poblacion.json'), comprobadas: enlacesComprobados(p) });
  const { texto: md, json } = informeFinanzas(c, { origen: 'con la calculadora de la oficina' });
  const m = c.moneda;
  const base = simular(c, 1);
  const filasPalancas = palancas.map((x) => {
    const r = simular(c, x.ventas, { precio: x.precio, coste: x.coste, fijos: x.fijos });
    return [x.nombre, r.metricas.mesPositivo == null ? `no llega en ${c.meses} meses` : `mes ${r.metricas.mesPositivo}`, r.metricas.equilibrioDia == null ? 'imposible' : numero(r.metricas.equilibrioDia, 1), dinero(r.metricas.anios[0]?.resultado, m), dinero(r.metricas.faltanConColchon, m)];
  });
  const tablaPalancas = palancas.length
    ? tablaMd(['Palanca', 'Primer mes +', 'Equilibrio al día', 'Resultado año 1', 'Te faltan (con colchón)'], [['Caso base', base.metricas.mesPositivo == null ? `no llega en ${c.meses} meses` : `mes ${base.metricas.mesPositivo}`, base.metricas.equilibrioDia == null ? 'imposible' : numero(base.metricas.equilibrioDia, 1), dinero(base.metricas.anios[0]?.resultado, m), dinero(base.metricas.faltanConColchon, m)], ...filasPalancas])
    : '';
  return { c, md, json, tablaPalancas, sup: supCalc };
}

export function seccionDe(md, titulo) {
  const partes = String(md).split(/\n(?=## )/);
  const p = partes.find((x) => x.startsWith(`## ${titulo}`));
  return p ? p.replace(/^## [^\n]*\n+/, '').trim() : '';
}

// Lo que ha comprobado Finanzas antes de las cuentas (va en el informe).
function resumenComprobacion(p) {
  const r = lista(p.comprobacion);
  if (!r.length) return '';
  const ok = r.filter((x) => x.estado === 'comprobada');
  const cambian = ok.filter((x) => x.antes != null && x.ahora != null && Math.abs(x.ahora - x.antes) > Math.max(0.005, Math.abs(x.antes) * 0.02));
  const por = r.filter((x) => x.estado !== 'comprobada');
  const fmt = (x, v) => (x.unidad.startsWith('tanto') ? porcentaje(v, 1) : numero(v, v % 1 ? 2 : 0));
  return `\nAntes de las cuentas has comprobado en la web ${numero(r.length)} cifras sin fuente comprobada: ${numero(ok.length)} comprobadas${cambian.length ? ` (cambian: ${cambian.slice(0, 8).map((x) => `${texto(x.concepto, 50)} ${fmt(x, x.antes)} → ${fmt(x, x.ahora)}`).join('; ')})` : ''}${por.length ? `; por verificar: ${por.slice(0, 8).map((x) => `${texto(x.concepto, 50)} (${x.porque})`).join('; ')}` : ''}. Di en el informe, en "## Comprobación de las cifras", qué ha cambiado y qué falta por verificar (el detalle está en comprobacion.md). No des por buena ninguna cifra [POR VERIFICAR].\n`;
}

// Lo que quiere ganar el usuario, frente a lo que le queda a él cada mes (el resultado antes de su sueldo).
function objetivoDeGanar(p, calc) {
  const ganar = num(p.ficha?.ganar, null);
  if (ganar == null || ganar <= 0) return '';
  const m = calc.c.moneda;
  const sueldo = num(p.ficha?.sueldo, null);
  const filas = lista(calc.json.escenarios?.base?.filas).filter((f) => f.abierto !== false);
  if (!filas.length) return '';
  const llega = filas.find((f) => num(f.resultadoAntesFundador, -Infinity) >= ganar);
  const mejor = filas.reduce((mx, f) => (num(f.resultadoAntesFundador, -Infinity) > num(mx.resultadoAntesFundador, -Infinity) ? f : mx), filas[0]);
  const como = sueldo === 0 ? 'al principio no se paga sueldo' : sueldo > 0 ? `se paga ${dinero(sueldo, m)} al mes` : 'su sueldo va en los costes';
  return `\nLo que quiere ganar el usuario: ${dinero(ganar, m)} al mes (${como}). En el escenario base, lo que le queda a él cada mes (el resultado antes de su sueldo) ${llega ? `llega a esa cifra en el mes ${llega.mes}` : `no llega en ${numero(filas.length)} meses: el mejor mes (el ${mejor.mes}) deja ${dinero(num(mejor.resultadoAntesFundador, 0), m)}`}. Dilo en la conclusión.\n`;
}

export function promptInformeFinanzas(p, calc, mercadoMd = '') {
  const dep = departamento('finanzas');
  const mt = calc.json.escenarios.base.metricas;
  const m = calc.c.moneda;
  const fu = calc.json.fundamentos;
  return `${encabezado(dep, p)}

Tu trabajo ahora: escribir el informe de finanzas con las cuentas que ha hecho la calculadora (no recalcules nada).
${objetivoDeGanar(p, calc)}${resumenComprobacion(p)}
${calc.c.mercado ? `De dónde salen las ventas: ${fraseMercado(calc.c.mercado)}\n${seccionDe(mercadoMd, 'Lo que pasa en')}` : 'De dónde salen las ventas: NO se ha podido simular el mercado; las ventas son una estimación a mano y las cuentas no tienen fundamento.'}

Lo esencial (escenario base):
${seccionDe(calc.md, 'Lo esencial')}

Escenarios (pesimista, base y optimista ${calc.c.series ? 'son los percentiles 10, 50 y 90 del mercado simulado' : 'multiplican la demanda'}):
${seccionDe(calc.md, 'Escenarios')}

${calc.json.probabilidad ? `Qué es probable:\n${seccionDe(calc.md, 'Qué es probable')}\n` : ''}
Sensibilidad:
${seccionDe(calc.md, 'Sensibilidad')}

Palancas probadas:
${calc.tablaPalancas || '(ninguna)'}

De dónde sale cada número: ${fu ? `${fu.con_fuente} de ${fu.total} supuestos con fundamento. ${fu.fundado ? 'Las cuentas tienen fundamento.' : `Falta fundamento: ${fu.faltan.join('; ')}.`}` : '—'}
${calc.json.avisos.length ? `Avisos de la calculadora: ${calc.json.avisos.join(' ')}` : ''}

${contexto(p, ['idea', 'clientes', 'operaciones'], 2000)}

Nota: 5 = cubre costes pronto, con margen de sobra y el dinero alcanza · 3 = funciona en el escenario base, pero justo o falta algo de dinero · 1 = no cubre costes ni en el escenario base, o falta mucho dinero. Es bloqueante que lo que falta sea más de lo que el usuario puede conseguir, o que el punto de equilibrio supere la capacidad. Si las cuentas no tienen fundamento, no pongas más de 3.

${formatoRespuesta('Finanzas: <una frase con lo esencial>', 900, `{
  ${JSON_BASE}
}`)}

Secciones:
- Conclusión con las cifras: "Necesitas X; tienes Y: **te faltan Z** para aguantar hasta el mes N." (te faltan con colchón: ${dinero(mt.faltanConColchon, m)}; sin colchón: ${dinero(mt.faltan, m)}).
- "## Las cifras clave": escribe {{CIFRAS_CLAVE}} y traduce el punto de equilibrio a algo tangible ("54 cajas al día, todos los días que abres").
- "## El mercado simulado": escribe {{MERCADO}} y explica en 2-3 frases de dónde salen las ventas (cuánta gente hay, cuántos te conocen y cuántos compran) y qué parte es real y qué parte simulada.
${calc.json.probabilidad ? '- "## Qué es probable": escribe {{PROBABLE}} y dilo claro: en cuántas de las simulaciones sale bien.\n' : ''}- "## Escenarios": escribe {{ESCENARIOS}}. "## Sensibilidad": escribe {{SENSIBILIDAD}} y di qué variable duele más.
- "## De dónde sale cada número": escribe {{FUNDAMENTOS}} y di qué cifras importantes no tienen fuente y cómo conseguirla.
- "## Qué tendría que ser verdad": 3-5 condiciones, cada una con su cifra.
- "## Cómo mejorar las cuentas": escribe {{PALANCAS}} y coméntalas.
- Termina avisando de que el resultado no incluye intereses ni impuestos sobre el beneficio (las cuotas de préstamos sí restan de la caja) y de que no sustituye al plan de un gestor.`;
}

export function procesarInformeFinanzas(p, respuesta, calc, mercadoMd = '') {
  const { informe, datos, error } = separarRespuesta(respuesta);
  if (!datos) throw new ErrorValidador(`El informe de finanzas no trae sus datos (${error}).`);
  const comun = normalizarComun(datos);
  const fu = calc.json.fundamentos;
  if (fu && !fu.fundado && comun.nota > 3) {
    comun.nota = 3;
    comun.semaforo = semaforoDesdeNota(3);
  }
  const marcadores = {
    CIFRAS_CLAVE: seccionDe(calc.md, 'Lo esencial'),
    MERCADO: calc.c.mercado ? `${seccionDe(mercadoMd, 'Lo que pasa en')}\n\n[Simulación completa: mes a mes, por grupo y de dónde sale cada supuesto](mercado.md)` : 'No se ha podido simular el mercado: las ventas son una estimación a mano [SUPUESTO].',
    PROBABLE: seccionDe(calc.md, 'Qué es probable'),
    ESCENARIOS: seccionDe(calc.md, 'Escenarios'),
    SENSIBILIDAD: seccionDe(calc.md, 'Sensibilidad'),
    FUNDAMENTOS: seccionDe(calc.md, 'De dónde sale cada número'),
    PALANCAS: calc.tablaPalancas,
    ENLACE: '[Tablas completas](finanzas-resultados.md)',
  };
  const mt = calc.json.escenarios.base.metricas;
  return {
    archivos: {
      'finanzas-supuestos.json': JSON.stringify(calc.sup, null, 2) + '\n',
      'finanzas-resultados.md': calc.md,
      'finanzas-resultados.json': JSON.stringify(calc.json, null, 2) + '\n',
      '09-finanzas.md': componerInforme(departamento('finanzas'), p, comun, informe, marcadores),
    },
    comun,
    destacado: mt.faltanConColchon > 0 ? `Te faltan ${dinero(mt.faltanConColchon, calc.c.moneda)}` : 'El dinero alcanza',
  };
}

// ---------- 10. Lanzamiento ----------

export function promptLanzamiento(p) {
  const dep = departamento('lanzamiento');
  const fin = p.archivos['finanzas-resultados.json'] ? JSON.parse(p.archivos['finanzas-resultados.json']) : null;
  const mt = fin?.escenarios?.base?.metricas;
  const m = fin?.moneda || p.ficha?.moneda || 'EUR';
  return `${encabezado(dep, p)}

Tu trabajo: el lanzamiento. La regla: demostrar que la gente compra antes de comprometer el dinero grande. ${conLocal(p) ? 'Un alquiler o una obra no se deshacen' : 'Un stock grande, un desarrollo de meses o una campaña cara no se deshacen'}; una prueba de cuatro semanas, sí. La prueba también sirve para corregir la simulación: compara lo que pase de verdad con lo que dice el mercado simulado (cuántos te conocen y cuántos compran).

${mt ? `Cifras de las cuentas: punto de equilibrio ${numero(mt.equilibrioMes)} ${fin.unidad}/mes (${numero(mt.equilibrioDia, 1)} al día); inversión ${dinero(mt.inversion, m)}; te faltan con colchón ${dinero(mt.faltanConColchon, m)}.` : ''}

1. La prueba antes de gastar: la más barata que mida compras de verdad (no "me gusta" ni encuestas) de la hipótesis más arriesgada de la ficha: ${conLocal(p) ? 'preventa, venta por encargo, puesto en un mercado, tienda temporal, venta a empresas' : 'página de venta con pago por adelantado o señal, anuncios con poco presupuesto que lleven a esa página (mide el coste por venta real), preventa o micromecenazgo, vender primero en un marketplace, un prototipo hecho a mano antes de programar'}, lista de espera con señal... Qué se hace, dónde, cuánto dura (2-6 semanas), cuánto cuesta y qué hipótesis comprueba. Umbrales sacados de las cuentas y del mercado simulado, no al azar: seguir si..., ajustar si... (y qué se ajusta), parar si... Qué se apunta cada día.
2. Cuenta atrás hasta ${conLocal(p) ? 'abrir' : 'lanzar'} (solo si la prueba sale bien): semana a semana (${conLocal(p) ? 'trámites, local y obra, proveedores, equipo y personal, marca y canales, apertura suave y apertura oficial' : 'trámites y obligaciones legales, plataforma y pagos, proveedores y stock, logística y envíos, marca y canales, lanzamiento suave y lanzamiento oficial'}).
3. Los primeros 90 días: indicadores semanales con objetivo (ventas, ticket medio, repetición, coste por cliente y caja), la revisión de cada semana y las señales de alarma.

Nota: 5 = lo esencial se puede comprobar rápido y barato antes de arriesgar · 3 = la prueba es posible, pero cara o lenta · 1 = no hay forma de comprobarlo sin jugarse casi todo. Bloqueantes: los de otros departamentos que impiden abrir y aún no tienen solución en el plan.

${contexto(p, dep.entradas, 2500)}

${formatoRespuesta('Lanzamiento: <una frase con lo esencial>', 800, `{
  ${JSON_BASE},
  "prueba": {"nombre": "Cuatro semanas de bandejas por encargo", "semanas": 4, "coste": 600}
}`)}

Secciones: conclusión; "## La prueba" con una tabla de umbrales (indicador · seguir · ajustar · parar); "## Presupuesto de la prueba"; "## Cuenta atrás" como lista de tareas ("- [ ] Semana 1: ..."); "## Los primeros 90 días"; "## Plan B si toca parar".`;
}

export function procesarLanzamiento(p, respuesta) {
  const { informe, datos, error } = separarRespuesta(respuesta);
  if (!datos) throw new ErrorValidador(`El plan de lanzamiento no trae sus datos (${error}).`);
  const comun = normalizarComun(datos);
  const prueba = datos.prueba || {};
  const m = p.ficha?.moneda || 'EUR';
  return {
    archivos: { '10-lanzamiento.md': componerInforme(departamento('lanzamiento'), p, comun, informe) },
    comun,
    destacado: prueba.semanas ? `Prueba de ${entero(prueba.semanas)} semanas${num(prueba.coste, null) != null ? ` · ${dinero(num(prueba.coste), m)}` : ''}` : texto(prueba.nombre, 40),
  };
}

// ---------- 11. Dirección: el veredicto ----------

function numerosClave(p) {
  const j = (r) => (p.archivos[r] ? JSON.parse(p.archivos[r]) : null);
  const fin = j('finanzas-resultados.json');
  const cli = j('clientes/resultados.json');
  const pr = j('precio.json');
  const m = fin?.moneda || pr?.moneda || p.ficha?.moneda || 'EUR';
  const mt = fin?.escenarios?.base?.metricas;
  const dp = pr ? datosPrecio(pr) : null;
  const principal = dp?.productos?.find((x) => x.nombre === dp.principal);
  const filas = [];
  if (mt) {
    filas.push(['Inversión inicial', dinero(mt.inversion, m)]);
    filas.push(['Te faltan (con colchón)', dinero(mt.faltanConColchon, m)]);
    filas.push(['Punto de equilibrio', mt.equilibrioDia == null ? 'imposible con este margen' : `${numero(mt.equilibrioDia, 1)} ${fin.unidad} al día`]);
    filas.push(['Primer mes con beneficio', mt.mesPositivo == null ? 'no llega en el periodo' : `mes ${mt.mesPositivo}`]);
  }
  if (cli) filas.push(['Compra realista / repetición [SIMULADO]', `${porcentaje(cli.compra_estimada)} / ${porcentaje(cli.recompra?.repetirian_cada_mes_o_mas)}`]);
  const mer = j('mercado.json');
  if (mer?.embudo_12) {
    const e = mer.embudo_12;
    filas.push([`Mercado simulado (${numero(mer.personas_simuladas)} personas) [SIMULADO]`, `de ${numero(mer.poblacion?.total)} personas, en ${e.mes} meses te conocen ${numero(e.conocen[1])} y ${mer.tipo === 'suscripcion' ? 'se suscriben' : 'compran'} ${numero(e.compran[1])} (${numero(e.compran[0])}–${numero(e.compran[2])})`]);
  }
  if (fin?.probabilidad) filas.push(['Simulaciones con algún mes en beneficio', porcentaje(fin.probabilidad.con_mes_positivo)]);
  if (fin?.fundamentos) filas.push(['Supuestos de las cuentas con fundamento', `${fin.fundamentos.con_fuente} de ${fin.fundamentos.total}${fin.fundamentos.fundado ? '' : ' (falta fundamento)'}`]);
  if (principal) filas.push(['Precio principal y margen', `${dinero(principal.precio, m, 2)} · ${principal.margenPct == null ? '—' : porcentaje(principal.margenPct)}`]);
  return filas.length ? tablaMd(['Indicador', 'Valor'], filas) : '';
}

export function promptVeredicto(p) {
  const dep = departamento('veredicto');
  const a = analizarArchivos(p.slug, p.archivos, p.meta);
  const n = calcularNota(a);
  const consejo = p.archivos['consejo.json'] ? JSON.parse(p.archivos['consejo.json']) : null;
  const votos = lista(consejo?.ronda_1?.votos).map((v) => `- ${v.asesor}: ${numero(v.nota, 1)} · ${v.voto} · ${v.razon}`).join('\n');
  const ver = verificacion(p);
  return `${encabezado(dep, p)}

Tu trabajo: el veredicto final. Sirve para decidir: qué cierra la idea tal como está planteada y cómo abrirla con cambios concretos. No es un resumen.

Nota global ponderada (calculada; clientes y finanzas pesan un 20 % cada una, operaciones un 15 %, consejo, competencia, precio y marketing un 10 %, marca un 5 %): ${n.nota == null ? '—' : numero(n.nota, 1)}. Veredicto sugerido por las reglas: ${n.veredicto_sugerido || '—'}. Puedes apartarte si lo justificas con datos en una frase.
Veredictos: ADELANTE (funciona tal como está) · ADELANTE CON CAMBIOS (funciona con los cambios de "Cómo abrirlo") · VALIDAR PRIMERO (no gastar el dinero grande hasta superar la prueba de lanzamiento) · NO (no funciona ni con cambios razonables; di qué se puede aprovechar). Si clientes o finanzas están en rojo, como mucho VALIDAR PRIMERO.

Antes de opinar, comprueba que todo cuadra: ¿cada bloqueante de operaciones tiene solución y su coste está en la inversión? ¿Las cuentas usan el precio, los costes, el marketing y el sueldo del fundador? ¿La demanda encaja con la compra realista de los clientes y con la capacidad? ¿El nombre está sin comprobar? Lo que no cuadre va en "Ajustes del veredicto" como pendiente.

El consejo vuelve a votar: los mismos asesores de la primera ronda, ahora con todos los datos; cada uno da nota, voto y qué le ha hecho cambiar o mantenerse, con una cifra.

Comprobación (enlaces con fuente actual en cada informe): ${INVESTIGAN.map((id) => `${departamento(id).sala} ${ver.por[id] ?? '—'}`).join(' · ')}. Cuentas: ${ver.cuentas ? (ver.cuentas.fundado ? 'con fundamento' : `sin fundamento (${ver.cuentas.faltan.join('; ')})`) : 'sin hacer'}.
${ver.verificado ? 'La competencia y la normativa tienen fuentes y las cuentas tienen fundamento: puedes usar todos los veredictos.' : `${!ver.fuentesOk ? 'La competencia o la normativa NO están comprobadas en la web. ' : ''}${!ver.cuentasOk ? 'Las cuentas NO tienen fundamento. ' : ''}El veredicto no puede ser ADELANTE ni ADELANTE CON CAMBIOS; como mucho VALIDAR PRIMERO, y di qué hay que comprobar antes de gastar.`}

Primera ronda del consejo:
${votos || '(no hubo consejo)'}

Números clave (calculados):
${numerosClave(p)}

${contexto(p, ['idea', 'clientes', 'finanzas', 'lanzamiento'], 3500)}

${formatoRespuesta('Veredicto: <VEREDICTO> (<nota>/5)', 1000, `{
  "veredicto": "ADELANTE CON CAMBIOS",
  "nota": ${n.nota ?? 3},
  "semaforo": "${semaforoDesdeNota(n.nota) || 'amarillo'}",
  "bloqueantes": [],                 // los que siguen sin resolver
  "resumen": "El veredicto en una frase.",
  "ronda_2": [{"asesor": "La inversora escéptica", "nota": 3.0, "voto": "NO", "razon": "Qué le ha hecho cambiar o mantenerse, con una cifra"}]
}`)}

Secciones:
- "# Veredicto: <VEREDICTO> (<nota>/5)" y 2-3 frases: qué es, si funciona y la condición clave.
- "## Lo que te lo cierra (tal como está planteado)": 3 problemas, cada uno con su cifra o hecho y de qué departamento sale.
- "## Cómo abrirlo": 3 cambios concretos, con lo que cuestan o ahorran y lo que resuelven.
- "## Los números que importan": escribe {{NUMEROS}}.
- "## Qué está comprobado": escribe {{VERIFICACION}} y explica en una frase qué falta por comprobar.
- "## El consejo vuelve a votar": escribe {{CONSEJO}}.
- "## Nota por fase": escribe {{NOTAS_FASES}}.
- "## Plan de los próximos 30 días": lista de tareas ("- [ ] Esta semana: ...").
- "## Lo que todavía no está demostrado": de qué supuestos o simulaciones depende todo y cómo comprobarlos (las ventas salen de un mercado simulado: la prueba de Lanzamiento dice si se parece a la realidad); incluye lo que falte por verificar en la web.
- "## Ajustes del veredicto": lo que no cuadra, o "Ninguno".`;
}

export function procesarVeredicto(p, respuesta) {
  const { informe, datos, error } = separarRespuesta(respuesta);
  if (!datos) throw new ErrorValidador(`El veredicto no trae sus datos (${error}).`);
  const a = analizarArchivos(p.slug, p.archivos, p.meta);
  const n = calcularNota(a);
  const comun = normalizarComun({ ...datos, nota: num(datos.nota, null) ?? n.nota });
  let veredicto = ['ADELANTE', 'ADELANTE CON CAMBIOS', 'VALIDAR PRIMERO', 'NO'].includes(String(datos.veredicto || '').toUpperCase().trim()) ? String(datos.veredicto).toUpperCase().trim() : n.veredicto_sugerido || 'VALIDAR PRIMERO';
  // Sin la competencia y la normativa comprobadas en la web, nunca "adelante".
  const ver = verificacion(p);
  let rebajado = false;
  if (!ver.verificado && (veredicto === 'ADELANTE' || veredicto === 'ADELANTE CON CAMBIOS')) {
    veredicto = 'VALIDAR PRIMERO';
    rebajado = true;
  }
  const consejo = p.archivos['consejo.json'] ? JSON.parse(p.archivos['consejo.json']) : {};
  const r1 = lista(consejo?.ronda_1?.votos);
  const votos2 = lista(datos.ronda_2).map((v) => ({ asesor: texto(v.asesor, 80), nota: Math.min(5, Math.max(0, redondear(num(v.nota, 0), 1))), voto: /^s/i.test(String(v.voto || '')) ? 'SÍ' : 'NO', razon: texto(v.razon, 500) }));
  const archivos = {};
  if (votos2.length) {
    const media = redondear(votos2.reduce((t, v) => t + v.nota, 0) / votos2.length, 1);
    const si = votos2.filter((v) => v.voto === 'SÍ').length;
    archivos['consejo.json'] = JSON.stringify({ ...consejo, ronda_2: { fecha: hoy(), votos: votos2, media, si, no: votos2.length - si } }, null, 2) + '\n';
  }
  const tablaConsejo = votos2.length
    ? tablaMd(['Asesor', '1.ª ronda', '2.ª ronda', 'Por qué'], votos2.map((v) => {
        const antes = r1.find((x) => x.asesor === v.asesor);
        return [v.asesor, antes ? `${numero(antes.nota, 1)} ${antes.voto}` : '—', `${numero(v.nota, 1)} ${v.voto}`, v.razon];
      }))
    : '';
  const tablaFases = tablaMd(['Fase', 'Nota', 'Semáforo', 'Clave'], a.fases.filter((f) => f.hecha && f.id !== 'idea' && f.id !== 'veredicto').map((f) => [f.nombre, f.nota == null ? '—' : numero(f.nota, 1), f.semaforo || '—', f.resumen]));
  const documentos = a.fases.filter((f) => f.hecha && f.id !== 'veredicto').map((f) => `[${f.nombre}](${f.archivo})`).join(' · ');
  const filasVer = INVESTIGAN.map((id) => {
    const n2 = ver.por[id];
    const min = MINIMO_FUENTES[id];
    const estado = n2 == null ? 'sin hacer' : min ? (n2 >= min ? 'comprobado en la web' : `sin comprobar (hacen falta ${min})`) : n2 > 0 ? 'con fuentes en la web' : 'sin comprobar';
    return [departamento(id).sala, n2 == null ? '—' : String(n2), estado];
  });
  if (ver.cuentas) filasVer.push(['Cuentas (supuestos)', `${ver.cuentas.con_fuente} de ${ver.cuentas.total}`, ver.cuentas.fundado ? 'con fundamento' : `sin fundamento: ${ver.cuentas.faltan.join('; ')}`]);
  const tablaVerificacion = tablaMd(['Departamento', 'Con fuente', 'Estado'], filasVer);
  let cuerpoInforme = informe;
  if (rebajado) {
    const propuesto = String(datos.veredicto).toUpperCase().trim();
    cuerpoInforme = cuerpoInforme.replace(/^#\s.*$/m, `# Veredicto: VALIDAR PRIMERO (${numero(comun.nota, 1)}/5)`);
    const motivos = [];
    if (!ver.fuentesOk) motivos.push(`la competencia o la normativa no están comprobadas en la web (hacen falta ${MINIMO_FUENTES.competencia} fuentes actuales de la competencia y ${MINIMO_FUENTES.operaciones} de la normativa)`);
    if (!ver.cuentasOk) motivos.push(`las cuentas no tienen fundamento${ver.cuentas?.faltan?.length ? ` (${ver.cuentas.faltan.join('; ')})` : ''}`);
    cuerpoInforme += `\n\n## Ajuste de la oficina\n\nDirección proponía **${propuesto}**, pero ${motivos.join(', y ')}. La oficina lo deja en **VALIDAR PRIMERO** hasta comprobarlo.`;
    // El resumen no puede seguir diciendo "adelante".
    const resto = comun.resumen.replace(/^\s*adelante(\s+con\s+cambios)?\s*[:.,;—–-]\s*/i, '');
    const corto = !ver.fuentesOk && !ver.cuentasOk ? 'falta comprobar la competencia o la normativa y dar fundamento a las cuentas' : !ver.fuentesOk ? 'falta comprobar en la web la competencia o la normativa' : 'falta dar fundamento a las cuentas';
    comun.resumen = `Validar primero: ${corto}. ${resto.charAt(0).toUpperCase()}${resto.slice(1)}`;
  }
  archivos['11-veredicto.md'] = componerInforme(departamento('veredicto'), p, comun, cuerpoInforme, { NUMEROS: numerosClave(p), VERIFICACION: tablaVerificacion, CONSEJO: tablaConsejo, NOTAS_FASES: tablaFases, DOCUMENTOS: documentos ? `## Documentos\n\n${documentos}` : '' }, { veredicto });
  return { archivos, comun, veredicto, destacado: veredicto, verificacion: ver, rebajado };
}
