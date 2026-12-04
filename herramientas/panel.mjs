#!/usr/bin/env node
// Panel visual: reúne todos los proyectos en un único panel.html que se abre en el navegador.
// No necesita servidor ni internet. Se regenera solo con cada comando de proyecto.mjs.
// También prepara los datos de cada proyecto para el panel publicado en Claude (ver nube.mjs).
// Los datos que dibuja el panel salen de nucleo/panel.mjs (lo comparte el panel publicado).
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { RAIZ, listarProyectos, leerFrontmatter, hoy, ordenarRanking } from './lib.mjs';
import { analizar } from './estado.mjs';
import { ANEXOS, datosProyectoDe, listaInformesDe } from './nucleo/panel.mjs';

export { ANEXOS };

export const RUTA_PANEL = join(RAIZ, 'panel.html');
const RUTA_PLANTILLA = join(RAIZ, 'herramientas', 'plantilla-panel.html');
const RUTA_MARKDOWN = join(RAIZ, 'herramientas', 'markdown.mjs');

// Informes que enseña el panel: las fases hechas y los anexos que existan.
export function listaInformes(slug, a = analizar(slug)) {
  return listaInformesDe(a, a.archivos);
}

// Datos de un proyecto tal como los dibuja el panel (sin el texto de los informes).
export function datosProyecto(slug) {
  const a = analizar(slug);
  return datosProyectoDe(a, a.archivos);
}

function textoMarkdown(archivos, ruta) {
  const texto = archivos[ruta];
  return texto == null ? '' : leerFrontmatter(texto).cuerpo;
}

// El conversor de Markdown se mete dentro de la página, así el panel no depende de nada externo.
function conConversor(plantilla) {
  const codigo = readFileSync(RUTA_MARKDOWN, 'utf8')
    .replace(/^\s*\/\/.*$/gm, '')
    .replace(/^export\s+/gm, '');
  if (!plantilla.includes('/*__MARKDOWN__*/')) throw new Error('La plantilla del panel no tiene el marcador /*__MARKDOWN__*/');
  // Va dentro de su propia función para que sus nombres internos (tabla, lista...) no choquen con los del panel.
  const aislado = `const markdownAHtml = (() => {\n${codigo.trim()}\nreturn markdownAHtml;\n})();`;
  return plantilla.replace('/*__MARKDOWN__*/', () => aislado);
}

function jsonEnScript(datos) {
  const ls = String.fromCharCode(0x2028);
  const ps = String.fromCharCode(0x2029);
  return JSON.stringify(datos).replace(/</g, '\\u003c').split(ls).join('\\u2028').split(ps).join('\\u2029');
}

function plantillaConDatos(datos) {
  const plantilla = conConversor(readFileSync(RUTA_PLANTILLA, 'utf8'));
  if (!plantilla.includes('/*__DATOS__*/')) throw new Error('La plantilla del panel no tiene el marcador /*__DATOS__*/');
  return plantilla.replace(/\/\*__DATOS__\*\/\{\}/, () => jsonEnScript(datos));
}

export function generarPanel() {
  const proyectos = listarProyectos()
    .map((slug) => {
      try {
        const a = analizar(slug);
        const p = datosProyectoDe(a, a.archivos);
        if (!p) return null;
        p.documentos = listaInformesDe(a, a.archivos).map((i) => ({ clave: i.clave, titulo: i.titulo, numero: i.numero, md: textoMarkdown(a.archivos, i.ruta) }));
        return p;
      } catch (e) {
        return { slug, nombre: slug, error: String(e.message || e), fases: [], documentos: [], bloqueantes: [] };
      }
    })
    .filter(Boolean)
    .sort((x, y) => ordenarRanking({ ...x, final: x.veredictoFinal }, { ...y, final: y.veredictoFinal }));
  writeFileSync(RUTA_PANEL, plantillaConDatos({ generado: hoy(), proyectos }), 'utf8');
  return { ruta: RUTA_PANEL, proyectos: proyectos.length };
}

// Página para publicar en Claude: sin datos dentro (los lee de su base de datos) y sin el
// esqueleto <html>/<head>/<body>, que añade Claude al publicarla.
export function generarPaginaNube(ruta) {
  const html = plantillaConDatos({});
  const cabeza = html
    .match(/<head>([\s\S]*?)<\/head>/i)[1]
    .replace(/<meta charset[^>]*>\s*/i, '')
    .replace(/<meta name="viewport"[^>]*>\s*/i, '');
  const cuerpo = html.match(/<body>([\s\S]*?)<\/body>/i)[1];
  writeFileSync(ruta, `${cabeza.trim()}\n${cuerpo.trim()}\n`, 'utf8');
  return ruta;
}

// Uso directo: node herramientas/panel.mjs  |  node herramientas/panel.mjs nube <ruta.html>
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  if (process.argv[2] === 'nube') {
    const ruta = resolve(process.argv[3] || join(RAIZ, 'panel-nube.html'));
    generarPaginaNube(ruta);
    console.log(`Página para publicar: ${ruta}`);
  } else {
    const { proyectos } = generarPanel();
    console.log(`Panel actualizado: panel.html (${proyectos} ${proyectos === 1 ? 'proyecto' : 'proyectos'}). Ábrelo con doble clic o con: open panel.html`);
  }
}
