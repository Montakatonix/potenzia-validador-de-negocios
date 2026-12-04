// Conversor de Markdown a HTML, pequeño y seguro, para el panel.
// Cubre lo que escriben las fases: títulos, párrafos, listas (también de tareas), tablas,
// citas, bloques de código, negrita, cursiva, código y enlaces. Todo el texto se escapa:
// el HTML que pudiera venir de páginas web se muestra como texto, nunca se ejecuta.

const escapar = (t) =>
  String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const desescapar = (t) =>
  String(t).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');

// enlace(url) decide a dónde lleva un enlace relativo: devuelve un href o null (se queda en texto).
function enlaceSeguro(urlEscapada, enlace) {
  const url = desescapar(urlEscapada).trim();
  if (/^https?:\/\//i.test(url)) return { href: url, externo: true };
  if (url.startsWith('#')) return { href: url, externo: false };
  if (/^[a-z][a-z0-9+.-]*:/i.test(url)) return null; // javascript:, data:, file:... fuera
  const destino = enlace ? enlace(url) : null;
  return destino ? { href: destino, externo: false } : null;
}

function enLinea(texto, enlace) {
  // 1. Los fragmentos de código se separan antes de nada.
  const partes = String(texto).split(/(`+)([^`]*?)\1/);
  let salida = '';
  for (let i = 0; i < partes.length; i++) {
    if (i % 3 === 0) salida += enLineaSinCodigo(partes[i], enlace);
    else if (i % 3 === 2) salida += `<code>${escapar(partes[i])}</code>`;
  }
  return salida;
}

function enLineaSinCodigo(texto, enlace) {
  if (!texto) return '';
  const guardados = [];
  const guardar = (html) => `${guardados.push(html) - 1}`;
  let t = escapar(texto);
  // Imágenes: se muestran como enlace con su texto alternativo (el panel no carga imágenes externas).
  t = t.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+&quot;[^&]*&quot;)?\)/g, (m, alt, url) => {
    const d = enlaceSeguro(url, enlace);
    return d ? guardar(`<a href="${escapar(d.href)}"${d.externo ? ' target="_blank" rel="noopener noreferrer"' : ''}>${alt || 'imagen'}</a>`) : alt;
  });
  // Enlaces [texto](url)
  t = t.replace(/\[([^\]]+)\]\(([^)\s]+)(?:\s+&quot;[^&]*&quot;)?\)/g, (m, txt, url) => {
    const d = enlaceSeguro(url, enlace);
    const interior = enfasis(txt);
    if (!d) return interior;
    const destino = d.externo ? ' target="_blank" rel="noopener noreferrer"' : d.href.startsWith('#') ? '' : ' target="_blank"';
    return guardar(`<a href="${escapar(d.href)}"${destino}>${interior}</a>`);
  });
  // Enlaces automáticos <https://...> y direcciones sueltas
  t = t.replace(/&lt;(https?:\/\/[^\s]+?)&gt;/g, (m, url) => guardar(`<a href="${url}" target="_blank" rel="noopener noreferrer">${url}</a>`));
  t = t.replace(/(^|[\s(])(https?:\/\/[^\s<]+[^\s<.,;:!?)])/g, (m, antes, url) =>
    antes + guardar(`<a href="${url}" target="_blank" rel="noopener noreferrer">${url}</a>`),
  );
  t = enfasis(t);
  return t.replace(/(\d+)/g, (m, i) => guardados[Number(i)]);
}

function enfasis(t) {
  return t
    .replace(/\*\*(?=\S)([\s\S]*?\S)\*\*/g, '<strong>$1</strong>')
    .replace(/__(?=\S)([\s\S]*?\S)__/g, '<strong>$1</strong>')
    .replace(/(^|[^*\w])\*(?=\S)([^*]*?\S)\*(?![*\w])/g, '$1<em>$2</em>')
    .replace(/~~(?=\S)([\s\S]*?\S)~~/g, '<del>$1</del>');
}

// ---------- Bloques ----------
const RE_LISTA = /^(\s*)([-*+]|\d{1,3}[.)])\s+(.*)$/;
const RE_SEPARADOR = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;
const RE_TITULO = /^(#{1,6})\s+(.*?)\s*#*\s*$/;
const RE_VALLA = /^\s*(```+|~~~+)\s*([\w-]*)/;

function celdas(linea) {
  let t = linea.trim();
  if (t.startsWith('|')) t = t.slice(1);
  if (t.endsWith('|') && !t.endsWith('\\|')) t = t.slice(0, -1);
  const salida = [];
  let actual = '';
  let enCodigo = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (c === '\\' && t[i + 1] === '|') {
      actual += '|';
      i++;
    } else if (c === '`') {
      enCodigo = !enCodigo;
      actual += c;
    } else if (c === '|' && !enCodigo) {
      salida.push(actual.trim());
      actual = '';
    } else actual += c;
  }
  salida.push(actual.trim());
  return salida;
}

function alineaciones(separador) {
  return celdas(separador).map((c) => (c.startsWith(':') && c.endsWith(':') ? 'center' : c.endsWith(':') ? 'right' : null));
}

function tabla(lineas, enlace) {
  const cabecera = celdas(lineas[0]);
  const alin = alineaciones(lineas[1]);
  const estilo = (i) => (alin[i] ? ` style="text-align:${alin[i]}"` : '');
  const filas = lineas.slice(2).map(celdas);
  let html = '<div class="tabla"><table><thead><tr>';
  html += cabecera.map((c, i) => `<th${estilo(i)}>${enLinea(c, enlace)}</th>`).join('');
  html += '</tr></thead><tbody>';
  for (const f of filas) {
    html += '<tr>' + cabecera.map((_, i) => `<td${estilo(i)}>${enLinea(f[i] ?? '', enlace)}</td>`).join('') + '</tr>';
  }
  return html + '</tbody></table></div>';
}

function sangria(texto) {
  return texto.replace(/\t/g, '    ').match(/^ */)[0].length;
}

function lista(lineas, enlace) {
  // Construye el árbol de listas según la sangría.
  const raiz = { hijos: [], sangria: -1 };
  const pila = [raiz];
  let ultimo = null;
  for (const linea of lineas) {
    const m = linea.match(RE_LISTA);
    if (!m) {
      if (ultimo) ultimo.texto += ' ' + linea.trim();
      continue;
    }
    const nivel = sangria(m[1]);
    const ordenada = /\d/.test(m[2]);
    while (pila.length > 1 && nivel <= pila[pila.length - 1].sangria) pila.pop();
    let padre = pila[pila.length - 1];
    const contenedor = padre === raiz ? raiz : padre.item;
    let grupo = contenedor.hijos[contenedor.hijos.length - 1];
    if (!grupo || grupo.ordenada !== ordenada || grupo.sangria !== nivel) {
      grupo = { ordenada, sangria: nivel, items: [], inicio: ordenada ? parseInt(m[2], 10) : null };
      contenedor.hijos.push(grupo);
    }
    const item = { texto: m[3], hijos: [] };
    grupo.items.push(item);
    pila.push({ sangria: nivel, item });
    ultimo = item;
  }
  const pintar = (grupos) =>
    grupos
      .map((g) => {
        const etiqueta = g.ordenada ? 'ol' : 'ul';
        const inicio = g.ordenada && g.inicio && g.inicio !== 1 ? ` start="${g.inicio}"` : '';
        const tareas = g.items.some((it) => /^\[[ xX]\]\s/.test(it.texto));
        const items = g.items
          .map((it) => {
            const tarea = it.texto.match(/^\[([ xX])\]\s+(.*)$/);
            const cuerpo = tarea
              ? `<input type="checkbox" disabled${tarea[1] !== ' ' ? ' checked' : ''}> <span>${enLinea(tarea[2], enlace)}</span>`
              : enLinea(it.texto, enlace);
            return `<li${tarea ? ' class="tarea"' : ''}>${cuerpo}${it.hijos.length ? pintar(it.hijos) : ''}</li>`;
          })
          .join('');
        return `<${etiqueta}${inicio}${tareas ? ' class="tareas"' : ''}>${items}</${etiqueta}>`;
      })
      .join('');
  return pintar(raiz.hijos);
}

export function markdownAHtml(md, opciones = {}) {
  const { enlace } = opciones;
  const lineas = String(md ?? '').replace(/\r\n?/g, '\n').split('\n');
  const salida = [];
  let parrafo = [];
  const cerrarParrafo = () => {
    if (parrafo.length) salida.push(`<p>${enLinea(parrafo.join(' '), enlace)}</p>`);
    parrafo = [];
  };
  for (let i = 0; i < lineas.length; i++) {
    const linea = lineas[i];
    const valla = linea.match(RE_VALLA);
    if (valla) {
      cerrarParrafo();
      const cierre = valla[1];
      const codigo = [];
      i++;
      while (i < lineas.length && !lineas[i].trim().startsWith(cierre)) codigo.push(lineas[i++]);
      salida.push(`<pre><code${valla[2] ? ` class="lang-${escapar(valla[2])}"` : ''}>${escapar(codigo.join('\n'))}</code></pre>`);
      continue;
    }
    if (!linea.trim()) {
      cerrarParrafo();
      continue;
    }
    const titulo = linea.match(RE_TITULO);
    if (titulo) {
      cerrarParrafo();
      const n = titulo[1].length;
      salida.push(`<h${n}>${enLinea(titulo[2], enlace)}</h${n}>`);
      continue;
    }
    if (/^\s{0,3}([-*_])(\s*\1){2,}\s*$/.test(linea)) {
      cerrarParrafo();
      salida.push('<hr>');
      continue;
    }
    if (/^\s*>/.test(linea)) {
      cerrarParrafo();
      const cita = [];
      while (i < lineas.length && /^\s*>/.test(lineas[i])) cita.push(lineas[i++].replace(/^\s*>\s?/, ''));
      i--;
      salida.push(`<blockquote>${markdownAHtml(cita.join('\n'), opciones)}</blockquote>`);
      continue;
    }
    if (linea.includes('|') && i + 1 < lineas.length && RE_SEPARADOR.test(lineas[i + 1]) && lineas[i + 1].includes('-')) {
      cerrarParrafo();
      const bloque = [linea, lineas[i + 1]];
      i += 2;
      while (i < lineas.length && lineas[i].includes('|') && lineas[i].trim()) bloque.push(lineas[i++]);
      i--;
      salida.push(tabla(bloque, enlace));
      continue;
    }
    if (RE_LISTA.test(linea)) {
      cerrarParrafo();
      const bloque = [];
      while (i < lineas.length) {
        const l = lineas[i];
        if (RE_LISTA.test(l) || (l.trim() && /^\s+/.test(l) && bloque.length)) {
          bloque.push(l);
          i++;
        } else if (!l.trim() && i + 1 < lineas.length && (RE_LISTA.test(lineas[i + 1]) || /^\s{2,}\S/.test(lineas[i + 1]))) {
          i++;
        } else break;
      }
      i--;
      salida.push(lista(bloque, enlace));
      continue;
    }
    parrafo.push(linea.trim());
  }
  cerrarParrafo();
  return salida.join('\n');
}
