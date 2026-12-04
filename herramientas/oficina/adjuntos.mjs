// Adjuntar archivos .md o .txt a un formulario: se leen enteros en el navegador y van tal cual a la
// oficina, sin límite de tamaño. Sirve para la idea nueva (oficina) y para los cambios de una
// revalidación (proyecto). "h" es la función de la página que crea elementos.

export const ACEPTA = '.md,.markdown,.txt,text/markdown,text/plain';
const VALE = /\.(md|markdown|mdown|mkd|txt|text)$/i;
const numero = (n) => new Intl.NumberFormat('es-ES').format(Math.round(n || 0));

// El texto de un archivo. Si no está en UTF-8 (un .txt guardado en Windows), se lee con su codificación.
export async function leerArchivo(archivo) {
  const buf = await archivo.arrayBuffer();
  let t = new TextDecoder('utf-8').decode(buf);
  if (t.includes('\uFFFD')) {
    try {
      const w = new TextDecoder('windows-1252').decode(buf);
      if (!w.includes('\uFFFD')) t = w;
    } catch {
      // Se queda como estaba.
    }
  }
  return t.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
}

function ponerEstilos() {
  if (document.getElementById('estilos-adjuntos')) return;
  const css = document.createElement('style');
  css.id = 'estilos-adjuntos';
  css.textContent = `
.adj { display: flex; flex-direction: column; gap: 8px; }
.adj-barra { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.adj-boton { display: inline-flex; align-items: center; gap: 7px; }
.adj-boton svg { flex: none; }
.adj-pista { font-size: 12.5px; color: var(--tinta-2); }
.adj-lista { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
.adj-lista:empty { display: none; }
.adj-item { display: flex; align-items: center; gap: 10px; border: 1px solid var(--borde); border-radius: 10px; padding: 7px 8px 7px 11px; background: var(--superficie, var(--pagina)); min-width: 0; }
.adj-item svg { flex: none; color: var(--tinta-2); }
.adj-nombre { font-size: 13.5px; font-weight: 600; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.adj-tam { font-size: 12px; color: var(--tinta-2); white-space: nowrap; font-variant-numeric: tabular-nums; }
.adj-texto { display: flex; flex-direction: column; min-width: 0; flex: 1; }
.adj-quitar { flex: none; border: 0; background: transparent; color: var(--tinta-2); width: 32px; height: 32px; border-radius: 8px; cursor: pointer; display: inline-grid; place-items: center; }
.adj-quitar:hover { background: var(--hover); color: var(--tinta); }
.adj-quitar:focus-visible { outline: 2px solid var(--acento); outline-offset: 1px; }
.adj-aviso { margin: 0; font-size: 13px; color: var(--tinta); border-left: 3px solid var(--critico); padding-left: 10px; }
.adj-encima { outline: 2px dashed var(--acento); outline-offset: 4px; border-radius: 12px; }
`;
  document.head.append(css);
}

function svg(d, tam = 16) {
  const ns = 'http://www.w3.org/2000/svg';
  const s = document.createElementNS(ns, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('width', tam);
  s.setAttribute('height', tam);
  s.setAttribute('fill', 'none');
  s.setAttribute('stroke', 'currentColor');
  s.setAttribute('stroke-width', '2');
  s.setAttribute('stroke-linecap', 'round');
  s.setAttribute('stroke-linejoin', 'round');
  s.setAttribute('aria-hidden', 'true');
  for (const x of [].concat(d)) {
    const p = document.createElementNS(ns, 'path');
    p.setAttribute('d', x);
    s.append(p);
  }
  return s;
}
const CLIP = 'M21.4 11.1l-8.5 8.5a5.5 5.5 0 0 1-7.8-7.8l8.5-8.5a3.7 3.7 0 0 1 5.2 5.2l-8.5 8.5a1.8 1.8 0 0 1-2.6-2.6l7.8-7.8';
const DOC = ['M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z', 'M14 3v5h5', 'M9 13h6M9 17h6'];
const CRUZ = 'M6 6l12 12M18 6L6 18';

// Devuelve la caja (botón, lista y avisos) y lo que hace falta para usarla desde el formulario.
// "iniciales": los que ya había (la página se vuelve a pintar y no se pierden); "alCambiar" recibe la lista.
export function crearAdjuntos({ h, id, zona = null, alCambiar = () => {}, texto = 'Adjuntar archivo .md', iniciales = [] }) {
  ponerEstilos();
  const archivos = (Array.isArray(iniciales) ? iniciales : []).filter((a) => a && typeof a.contenido === 'string').map((a) => ({ nombre: String(a.nombre || 'documento.md'), contenido: a.contenido }));
  const cambio = () => alCambiar(archivos.map((a) => ({ ...a })));
  const input = h('input', { type: 'file', id, accept: ACEPTA, multiple: true, hidden: true, tabindex: '-1' });
  const boton = h('button', { type: 'button', clase: 'boton adj-boton', 'aria-controls': id });
  boton.append(svg(CLIP), document.createTextNode(texto));
  const pista = h('span', { clase: 'adj-pista', texto: 'o arrástralo aquí · .md o .txt, del tamaño que sea' });
  const lista = h('ul', { clase: 'adj-lista', 'aria-label': 'Archivos adjuntos' });
  const aviso = h('p', { clase: 'adj-aviso', role: 'alert', hidden: true });
  const caja = h('div', { clase: 'adj' }, input, h('div', { clase: 'adj-barra' }, boton, pista), lista, aviso);

  const avisar = (t) => {
    aviso.textContent = t || '';
    aviso.hidden = !t;
  };
  function pintar() {
    lista.replaceChildren(
      ...archivos.map((a, i) => {
        const quitar = h('button', { type: 'button', clase: 'adj-quitar', 'aria-label': `Quitar ${a.nombre}`, title: 'Quitar', onclick: () => {
          archivos.splice(i, 1);
          pintar();
          cambio();
          boton.focus();
        } });
        quitar.append(svg(CRUZ, 16));
        const li = h('li', { clase: 'adj-item' }, h('div', { clase: 'adj-texto' }, h('span', { clase: 'adj-nombre', texto: a.nombre, title: a.nombre }), h('span', { clase: 'adj-tam', texto: `${numero(a.contenido.length)} caracteres · entero` })), quitar);
        li.prepend(svg(DOC, 18));
        return li;
      }),
    );
  }
  async function anadir(entrada) {
    const malos = [];
    let leidos = 0;
    for (const f of entrada) {
      if (!VALE.test(f.name || '') && !/^text\/(markdown|plain|x-markdown)$/.test(f.type || '')) {
        malos.push(f.name || 'archivo');
        continue;
      }
      try {
        const contenido = await leerArchivo(f);
        if (!contenido.trim()) {
          malos.push(`${f.name} (está vacío)`);
          continue;
        }
        if (archivos.some((a) => a.nombre === f.name && a.contenido === contenido)) continue;
        archivos.push({ nombre: f.name, contenido });
        leidos++;
      } catch {
        malos.push(`${f.name} (no se pudo leer)`);
      }
    }
    avisar(malos.length ? `No se ha adjuntado: ${malos.join(', ')}. Solo se pueden adjuntar archivos .md o .txt; si lo tienes en Word, Google Docs o Notion, expórtalo como Markdown (.md) o como texto (.txt).` : '');
    if (leidos) {
      pintar();
      cambio();
    }
  }
  boton.addEventListener('click', () => input.click());
  input.addEventListener('change', async () => {
    await anadir([...(input.files || [])]);
    input.value = '';
  });
  // Arrastrar y soltar sobre el formulario.
  const sobre = zona || caja;
  let dentro = 0;
  const conArchivos = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
  sobre.addEventListener('dragenter', (e) => {
    if (!conArchivos(e)) return;
    e.preventDefault();
    dentro++;
    sobre.classList.add('adj-encima');
  });
  sobre.addEventListener('dragover', (e) => {
    if (!conArchivos(e)) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
  });
  sobre.addEventListener('dragleave', () => {
    dentro = Math.max(0, dentro - 1);
    if (!dentro) sobre.classList.remove('adj-encima');
  });
  sobre.addEventListener('drop', (e) => {
    if (!conArchivos(e)) return;
    e.preventDefault();
    dentro = 0;
    sobre.classList.remove('adj-encima');
    anadir([...(e.dataTransfer?.files || [])]);
  });

  pintar();
  return {
    caja,
    // Para enviar: [{nombre, contenido}], enteros.
    archivos: () => archivos.map((a) => ({ ...a })),
    caracteres: () => archivos.reduce((t, a) => t + a.contenido.length, 0),
    cuantos: () => archivos.length,
    vaciar() {
      archivos.length = 0;
      pintar();
      avisar('');
      cambio();
    },
    anadir,
  };
}

// La línea que cuenta lo que se va a enviar ("1.234 caracteres escritos · 2 archivos (84.512)...").
export function resumenEnvio({ escritos = 0, archivos = 0, enArchivos = 0, directo = 30000, parte = 30000 }) {
  const total = escritos + enArchivos;
  const trozos = [];
  if (escritos || !archivos) trozos.push(`${numero(escritos)} caracteres escritos`);
  if (archivos) trozos.push(`${archivos === 1 ? '1 archivo' : `${archivos} archivos`} (${numero(enArchivos)} caracteres)`);
  let linea = trozos.join(' · ');
  if (archivos && escritos) linea += ` · ${numero(total)} en total`;
  const largo = total > directo;
  if (largo) linea += `. Es largo: recepción lo leerá entero, en unas ${numero(Math.max(2, Math.ceil(total / parte)))} partes, y pasará a cada departamento todo lo que le sirve (tarda algo más).`;
  else if (total) linea += '. Sin límite: lo leen entero todos los departamentos.';
  return { linea, total, largo };
}
