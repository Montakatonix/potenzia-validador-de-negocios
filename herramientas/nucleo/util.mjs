// Utilidades puras (sin Node): las usan las herramientas de la terminal y el panel publicado.
// No importes aquí nada de node:*; este archivo también se ejecuta en el navegador.

// Fases en orden. "peso" es lo que cuenta cada fase en la nota global (los pesos suman 1).
// Idea, lanzamiento y veredicto no ponderan: la idea no se puntúa, el lanzamiento es un plan
// y el veredicto es el resultado de todo lo demás.
export const FASES = [
  { id: 'idea', skill: 'idea', archivo: '01-idea.md', nombre: 'Idea', peso: 0 },
  { id: 'consejo', skill: 'consejo', archivo: '02-consejo.md', nombre: 'Consejo', peso: 0.1 },
  { id: 'competencia', skill: 'espia', archivo: '03-competencia.md', nombre: 'Competencia', peso: 0.1 },
  { id: 'clientes', skill: 'clientes', archivo: '04-clientes.md', nombre: 'Clientes', peso: 0.2 },
  { id: 'precio', skill: 'precio', archivo: '05-precio.md', nombre: 'Precio y oferta', peso: 0.1 },
  { id: 'marca', skill: 'marca', archivo: '06-marca.md', nombre: 'Marca', peso: 0.05 },
  { id: 'marketing', skill: 'marketing', archivo: '07-marketing.md', nombre: 'Marketing', peso: 0.1 },
  { id: 'operaciones', skill: 'operaciones', archivo: '08-operaciones.md', nombre: 'Operaciones', peso: 0.15 },
  { id: 'finanzas', skill: 'finanzas', archivo: '09-finanzas.md', nombre: 'Finanzas', peso: 0.2 },
  { id: 'lanzamiento', skill: 'lanzamiento', archivo: '10-lanzamiento.md', nombre: 'Lanzamiento', peso: 0 },
  { id: 'veredicto', skill: 'veredicto', archivo: '11-veredicto.md', nombre: 'Veredicto', peso: 0 },
];

export const VEREDICTOS = ['ADELANTE', 'ADELANTE CON CAMBIOS', 'VALIDAR PRIMERO', 'NO'];

// Error con un mensaje pensado para el usuario. La terminal lo enseña como "ERROR: ..." y el panel tal cual.
export class ErrorValidador extends Error {
  constructor(mensaje) {
    super(mensaje);
    this.name = 'ErrorValidador';
  }
}

// ---------- Fechas ----------

export function fechaLocal(fecha = new Date()) {
  const d = new Date(fecha);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function hoy() {
  return fechaLocal();
}

// ---------- Números ----------

// Acepta números o textos como "1.234,5", "3,5", "12 €". Devuelve porDefecto si no es un número.
export function num(valor, porDefecto = null) {
  if (typeof valor === 'number') return Number.isFinite(valor) ? valor : porDefecto;
  // Una cifra escrita con su fuente: {"valor": 500, "fuente": "..."}.
  if (valor && typeof valor === 'object' && !Array.isArray(valor)) {
    for (const k of ['valor', 'importe', 'cantidad', 'value']) if (k in valor) return num(valor[k], porDefecto);
    return porDefecto;
  }
  if (typeof valor !== 'string') return porDefecto;
  let t = valor.trim().replace(/[€$£%\s\u00a0]/g, '');
  if (t === '') return porDefecto;
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) t = t.replace(/,/g, '');
  else t = t.replace(',', '.');
  const n = Number(t);
  return Number.isFinite(n) ? n : porDefecto;
}

// Para tasas (IVA, comisiones, intereses...): acepta 0.21 o 21 y devuelve 0.21.
export function tasa(valor, porDefecto = 0) {
  const n = num(valor, null);
  if (n == null) return porDefecto;
  return n > 1 ? n / 100 : n;
}

export function entero(valor, porDefecto = 0) {
  const n = num(valor, null);
  return n == null ? porDefecto : Math.round(n);
}

export function redondear(n, decimales = 0) {
  if (n == null || !Number.isFinite(n)) return n;
  const f = 10 ** decimales;
  return Math.round((n + Math.sign(n) * Number.EPSILON) * f) / f;
}

const formatos = new Map();
function formato(clave, opciones) {
  if (!formatos.has(clave)) {
    try {
      formatos.set(clave, new Intl.NumberFormat('es-ES', opciones));
    } catch {
      formatos.set(clave, null);
    }
  }
  return formatos.get(clave);
}

function sinMenosCero(n, decimales) {
  return Math.abs(n) < 0.5 / 10 ** decimales ? 0 : n;
}

export function numero(n, decimales = 0) {
  if (n == null || !Number.isFinite(n)) return '—';
  const f = formato(`n${decimales}`, { minimumFractionDigits: decimales, maximumFractionDigits: decimales, useGrouping: 'always' });
  const v = sinMenosCero(n, decimales);
  return f ? f.format(v) : v.toFixed(decimales);
}

export function dinero(n, moneda = 'EUR', decimales = 0) {
  if (n == null || !Number.isFinite(n)) return '—';
  const f = formato(`d${moneda}${decimales}`, {
    style: 'currency',
    currency: moneda,
    minimumFractionDigits: decimales,
    maximumFractionDigits: decimales,
    useGrouping: 'always',
  });
  const v = sinMenosCero(n, decimales);
  return f ? f.format(v) : `${numero(v, decimales)} ${moneda}`;
}

export function porcentaje(x, decimales = 0) {
  if (x == null || !Number.isFinite(x)) return '—';
  return `${numero(x * 100, decimales)}\u00a0%`;
}

// ---------- Texto ----------

export function quitarTildes(texto) {
  return String(texto).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

export function slugify(texto) {
  return quitarTildes(texto)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '');
}

export function normalizarClave(texto) {
  return quitarTildes(texto)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export function recortar(texto, max = 90) {
  const t = String(texto ?? '').replace(/\s+/g, ' ').trim();
  return t.length > max ? t.slice(0, max - 1) + '…' : t;
}

export function tablaMd(cabecera, filas) {
  const celda = (v) => String(v ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
  const lineas = [
    `| ${cabecera.map(celda).join(' | ')} |`,
    `| ${cabecera.map(() => '---').join(' | ')} |`,
    ...filas.map((f) => `| ${f.map(celda).join(' | ')} |`),
  ];
  return lineas.join('\n');
}

// ---------- Frontmatter (YAML plano: clave: valor y listas con "- ") ----------

export function leerFrontmatter(texto) {
  const limpio = String(texto).replace(/^\uFEFF/, '');
  const m = limpio.match(/^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/);
  if (!m) return { datos: null, cuerpo: limpio };
  return { datos: parsearYamlPlano(m[1]), cuerpo: limpio.slice(m[0].length) };
}

function parsearYamlPlano(bloque) {
  const datos = {};
  let lista = null;
  for (const linea of bloque.split(/\r?\n/)) {
    const t = linea.trim();
    if (!t || t.startsWith('#')) continue;
    const item = linea.match(/^\s*-(?:\s+(.*))?$/);
    if (item && lista) {
      const v = escalar(item[1] ?? '');
      if (v !== null && v !== '') datos[lista].push(v);
      continue;
    }
    const kv = linea.match(/^([A-Za-z_][\w-]*)\s*:(?:\s+(.*))?$/);
    if (kv) {
      const resto = sinComentario(kv[2] ?? '').trim();
      if (resto === '') {
        datos[kv[1]] = [];
        lista = kv[1];
      } else {
        datos[kv[1]] = escalar(resto);
        lista = null;
      }
    }
  }
  return datos;
}

function sinComentario(v) {
  let comillas = null;
  for (let i = 0; i < v.length; i++) {
    const c = v[i];
    if (comillas) {
      if (comillas === '"' && c === '\\') i++;
      else if (c === comillas) comillas = null;
      continue;
    }
    if ((c === '"' || c === "'") && (i === 0 || /[\s[,]/.test(v[i - 1]))) {
      comillas = c;
      continue;
    }
    if (c === '#' && (i === 0 || /\s/.test(v[i - 1]))) return v.slice(0, i);
  }
  return v;
}

function partirLista(interior) {
  const partes = [];
  let actual = '';
  let comillas = null;
  for (let i = 0; i < interior.length; i++) {
    const c = interior[i];
    if (comillas) {
      actual += c;
      if (comillas === '"' && c === '\\') actual += interior[++i] ?? '';
      else if (c === comillas) comillas = null;
    } else if (c === '"' || c === "'") {
      comillas = c;
      actual += c;
    } else if (c === ',') {
      partes.push(actual);
      actual = '';
    } else actual += c;
  }
  partes.push(actual);
  return partes;
}

function escalar(valor) {
  const v = sinComentario(String(valor)).trim();
  if (v === '' || v === '~' || /^null$/i.test(v)) return null;
  if (v.length >= 2 && v.startsWith('"') && v.endsWith('"')) {
    try {
      return JSON.parse(v);
    } catch {
      return v.slice(1, -1);
    }
  }
  if (v.length >= 2 && v.startsWith("'") && v.endsWith("'")) return v.slice(1, -1).replace(/''/g, "'");
  if (v.startsWith('[') && v.endsWith(']')) {
    const interior = v.slice(1, -1).trim();
    if (!interior) return [];
    return partirLista(interior)
      .map(escalar)
      .filter((x) => x !== null && x !== '');
  }
  if (/^(true|false)$/i.test(v)) return v.toLowerCase() === 'true';
  if (/^-?\d+(?:[.,]\d+)?$/.test(v)) return Number(v.replace(',', '.'));
  return v;
}

// Escribe el bloque de cabecera de un informe en el mismo YAML plano que lee leerFrontmatter.
export function escribirFrontmatter(datos) {
  const simple = /^[A-Za-z0-9_][A-Za-z0-9_ .\-]*$/;
  const valor = (v) => {
    if (typeof v === 'number') return Number.isFinite(v) ? String(v) : 'null';
    if (typeof v === 'boolean') return String(v);
    const t = String(v);
    const ambiguo = /^(true|false|null|~)$/i.test(t) || /^-?\d+(?:[.,]\d+)?$/.test(t) || t !== t.trim();
    return simple.test(t) && !ambiguo ? t : JSON.stringify(t);
  };
  const lineas = ['---'];
  for (const [clave, v] of Object.entries(datos)) {
    if (v === undefined || v === null) continue;
    if (Array.isArray(v)) {
      const items = v.filter((x) => x !== undefined && x !== null && String(x).trim() !== '');
      if (!items.length) lineas.push(`${clave}: []`);
      else {
        lineas.push(`${clave}:`);
        for (const x of items) lineas.push(`  - ${valor(x)}`);
      }
    } else lineas.push(`${clave}: ${valor(v)}`);
  }
  lineas.push('---');
  return lineas.join('\n') + '\n';
}

// ---------- Proyectos ----------

// Orden del ranking: primero los que tienen veredicto final (de mejor a peor nota),
// después los que están en curso (el más reciente primero).
export function ordenarRanking(a, b) {
  if (Boolean(a.final) !== Boolean(b.final)) return a.final ? -1 : 1;
  if (a.final) return (b.nota ?? -1) - (a.nota ?? -1) || String(b.actualizado).localeCompare(String(a.actualizado));
  return String(b.actualizado).localeCompare(String(a.actualizado)) || (b.nota ?? -1) - (a.nota ?? -1);
}
