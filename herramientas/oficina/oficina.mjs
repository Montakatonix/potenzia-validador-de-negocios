// La oficina: vista del panel publicado donde escribes una idea y ves a los 11 departamentos
// trabajarla en directo (quién recibe qué, qué escribe cada uno y cómo queda).
// La monta la página del panel (plantilla-panel.html) solo cuando está publicada en Claude.
import { Motor } from './motor.mjs';
import { DEPARTAMENTOS, departamento, INVESTIGAN, MINIMO_FUENTES, DOC_DIRECTO, DOC_PARTE } from './fases.mjs';
import { crearAdjuntos, resumenEnvio } from './adjuntos.mjs';

// El conector de búsqueda que usa la oficina (gratis y sin clave). Es su nombre visible en claude.ai.
const SERVIDOR_WEB = 'Parallel Search';
import { numero, recortar, dinero } from '../nucleo/util.mjs';
import { idArchivo } from '../nucleo/panel.mjs';
import { markdownAHtml } from '../markdown.mjs';

const ICONOS = {
  idea: 'M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.3 1 2.3h6c0-1 .4-1.8 1-2.3A7 7 0 0 0 12 2z',
  consejo: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',
  competencia: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6',
  clientes: 'M21 11.5a8.4 8.4 0 0 1-9 8.4 8.5 8.5 0 0 1-3.8-.9L3 21l1.9-5.7A8.4 8.4 0 0 1 12.5 3a8.5 8.5 0 0 1 8.5 8.5z',
  precio: 'M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L2 12V2h10l8.6 8.6a2 2 0 0 1 0 2.8zM7 8.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3',
  marca: 'M12 3l1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2zM19 3v4M21 5h-4',
  marketing: 'M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1zM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13',
  operaciones: 'M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18v3h3l6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z',
  finanzas: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  lanzamiento: 'M5 15c-1.5 1.3-2 5-2 5s3.7-.5 5-2c.7-.8.7-2.1-.1-2.9a2.2 2.2 0 0 0-2.9-.1zM12 15l-3-3a22 22 0 0 1 2-3.9A12.9 12.9 0 0 1 22 2c0 2.7-.8 7.5-6 11a22.4 22.4 0 0 1-4 2zM9 12H4s.6-3 2-4c1.6-1.1 5 0 5 0M12 15v5s3-.6 4-2c1.1-1.6 0-5 0-5',
  veredicto: 'M22 11.1V12a10 10 0 1 1-5.9-9.1M22 4L12 14l-3-3',
};
const ICONO_TABLON = {
  inicio: 'M5 12h14M12 5l7 7-7 7',
  traspaso: 'M5 12h14M12 5l7 7-7 7',
  hecho: 'M20 6L9 17l-5-5',
  dato: 'M4 20V10M10 20V4M16 20v-7',
  bloqueante: 'M12 9v4M12 17h.01M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z',
  error: 'M18 6L6 18M6 6l12 12',
  aviso: 'M12 9v4M12 17h.01M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z',
  preguntas: 'M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01',
  respuesta: 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z',
  busqueda: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.35-4.35',
  lectura: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M16 13H8M16 17H8M10 9H8',
  parada: 'M10 15V9M14 15V9',
  fin: 'M22 11.1V12a10 10 0 1 1-5.9-9.1M22 4L12 14l-3-3',
};
const ESTADO_RUN = {
  en_marcha: 'En marcha',
  preguntas: 'Esperando tus respuestas',
  detenida: 'Detenida',
  terminada: 'Terminada',
  error: 'Parada por un error',
};
const ESTADO_SALA = { espera: 'En espera', recibiendo: 'Recibiendo', trabajando: 'Trabajando', hecho: 'Hecho', error: 'Error' };
const COLOR_DECISION = {
  definitivamente_si: 'var(--si-2)',
  probablemente_si: 'var(--si-1)',
  quizas: 'var(--neutro)',
  probablemente_no: 'var(--no-1)',
  definitivamente_no: 'var(--no-2)',
};
const NOMBRE_DECISION = { definitivamente_si: 'Seguro que sí', probablemente_si: 'Probablemente sí', quizas: 'Quizás', probablemente_no: 'Probablemente no', definitivamente_no: 'Seguro que no' };

const CSS = `
.oficina { padding: 20px max(24px, env(safe-area-inset-right, 0px)) 32px max(24px, env(safe-area-inset-left, 0px)); max-width: 1440px; margin: 0 auto; }
.of-cuerpo { display: grid; grid-template-columns: minmax(0, 1fr) 360px; gap: 16px; align-items: start; }
.of-izq, .of-der { display: flex; flex-direction: column; gap: 16px; min-width: 0; }
.of-titulo { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; margin-bottom: 16px; flex-wrap: wrap; }
.of-titulo h2 { font-size: 22px; font-weight: 600; }
.of-titulo p { margin: 4px 0 0; color: var(--tinta-2); max-width: 70ch; }
.boton.boton-primario { background: var(--tinta); color: var(--superficie); border-color: var(--tinta); font-weight: 600; padding: 8px 16px; }
.boton.boton-primario:hover { background: var(--tinta); opacity: .9; }
.boton[disabled] { opacity: .5; cursor: default; }

/* Formulario */
.of-form textarea { width: 100%; min-height: 120px; resize: vertical; font: inherit; font-size: 15px; line-height: 1.5; color: var(--tinta); background: var(--pagina); border: 1px solid var(--borde); border-radius: 10px; padding: 12px 14px; }
.of-form textarea:focus, .of-form input:focus { outline: 2px solid var(--acento); outline-offset: 1px; }
.of-form .adj { margin-top: 10px; }
.of-cuenta { margin: 8px 0 0; font-size: 12.5px; color: var(--tinta-2); }
.of-campos { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 10px 12px; margin-top: 14px; }
.of-campos label, .of-preg label { display: flex; flex-direction: column; gap: 4px; font-size: 13px; color: var(--tinta-2); }
.of-form input[type=text], .of-form select, .of-preg input { font: inherit; color: var(--tinta); background: var(--pagina); border: 1px solid var(--borde); border-radius: 8px; padding: 7px 10px; min-width: 0; }
.of-form select:focus { outline: 2px solid var(--acento); outline-offset: 1px; }
.sala-mercado { display: flex; flex-direction: column; gap: 4px; font-size: 12px; color: var(--tinta-2); width: 100%; }
.sala-mercado .barra { height: 4px; border-radius: 2px; background: var(--borde); overflow: hidden; }
.sala-mercado .barra i { display: block; height: 100%; background: var(--acento); border-radius: 2px; transition: width .3s ease; }
.sala-mercado b { color: var(--tinta); font-weight: 600; font-variant-numeric: tabular-nums; }
.of-modos { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 16px; }
.of-modo { flex: 1 1 200px; display: flex; gap: 10px; align-items: flex-start; border: 1px solid var(--borde); border-radius: 10px; padding: 10px 12px; cursor: pointer; }
.of-modo:has(input:checked) { border-color: var(--acento); background: var(--banda); }
.of-modo input { margin-top: 3px; accent-color: var(--acento); }
.of-modo b { display: block; font-weight: 600; }
.of-modo span { font-size: 12.5px; color: var(--tinta-2); }
.of-check { display: flex; gap: 8px; align-items: center; margin-top: 12px; font-size: 13px; }
.of-check input { accent-color: var(--acento); }
.of-enviar { display: flex; gap: 12px; align-items: center; justify-content: space-between; margin-top: 16px; flex-wrap: wrap; }
.of-nota { font-size: 12.5px; color: var(--tinta-2); margin: 0; max-width: 62ch; }
.of-mensaje { font-size: 13px; color: var(--critico); margin: 10px 0 0; }

/* Barra de la validación */
.of-run-barra { display: flex; justify-content: space-between; align-items: center; gap: 12px 20px; flex-wrap: wrap; }
.of-run-barra h3 { font-size: 18px; font-weight: 600; }
.of-run-meta { display: flex; flex-wrap: wrap; gap: 4px 14px; font-size: 13px; color: var(--tinta-2); margin-top: 4px; }
.of-run-acciones { display: flex; gap: 8px; flex-wrap: wrap; }
.of-progreso { height: 6px; border-radius: 3px; background: var(--rejilla); overflow: hidden; margin-top: 12px; }
.of-progreso span { display: block; height: 100%; background: var(--acento); border-radius: 3px; transition: width .4s ease; }
.of-estado { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; font-weight: 500; }
.of-estado i { width: 8px; height: 8px; border-radius: 50%; background: var(--eje); display: inline-block; }
.of-estado[data-e="en_marcha"] i { background: var(--acento); }
.of-estado[data-e="preguntas"] i { background: var(--aviso); }
.of-estado[data-e="terminada"] i { background: var(--bueno); }
.of-estado[data-e="error"] i { background: var(--critico); }

/* Planta */
.of-planta { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; padding: 14px; border-radius: 16px; border: 1px solid var(--borde);
  background-color: var(--pagina); background-image: linear-gradient(var(--rejilla) 1px, transparent 1px), linear-gradient(90deg, var(--rejilla) 1px, transparent 1px); background-size: 28px 28px; background-position: -1px -1px; }
.sala { position: relative; display: flex; flex-direction: column; gap: 8px; min-height: 150px; padding: 12px; border-radius: 12px; background: var(--superficie); border: 1px solid var(--borde); box-shadow: var(--sombra); text-align: left; width: 100%; font: inherit; color: inherit; cursor: default; }
.sala[data-clic="si"] { cursor: pointer; }
.sala[data-clic="si"]:hover { border-color: var(--eje); }
.sala:focus-visible { outline: 2px solid var(--acento); outline-offset: 2px; }
.sala.ancha { grid-column: span 2; }
.sala-cab { display: grid; grid-template-columns: 32px minmax(0, 1fr); gap: 10px; align-items: center; }
.sala-icono { width: 32px; height: 32px; border-radius: 9px; display: grid; place-items: center; background: var(--hover); color: var(--tinta-2); }
.sala-icono svg { width: 18px; height: 18px; }
.sala h4 { font-size: 14px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.sala-personal { font-size: 12px; color: var(--tinta-2); }
.sala-estado { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: var(--tinta-2); }
.sala-estado i { width: 7px; height: 7px; border-radius: 50%; background: var(--eje); }
.sala-actividad { font-size: 12.5px; color: var(--tinta-2); margin: 0; line-height: 1.4; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; min-height: 0; }
.sala-pie { margin-top: auto; display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 12.5px; }
.sala-destacado { color: var(--tinta); font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
.sala[data-estado="espera"] { background: color-mix(in srgb, var(--superficie) 70%, transparent); box-shadow: none; }
.sala[data-estado="espera"] h4, .sala[data-estado="espera"] .sala-icono { opacity: .6; }
.sala[data-estado="recibiendo"], .sala[data-estado="trabajando"] { border-color: var(--acento); box-shadow: 0 0 0 1px var(--acento), 0 6px 20px color-mix(in srgb, var(--acento) 18%, transparent); }
.sala[data-estado="recibiendo"] .sala-icono, .sala[data-estado="trabajando"] .sala-icono { background: var(--banda); color: var(--acento); }
.sala[data-estado="trabajando"] .sala-estado i, .sala[data-estado="recibiendo"] .sala-estado i { background: var(--acento); }
.sala[data-estado="hecho"] .sala-icono { color: var(--tinta); }
.sala[data-estado="error"] { border-color: var(--critico); }
.sala[data-estado="error"] .sala-estado i { background: var(--critico); }
.sala-nota { display: inline-flex; align-items: center; gap: 5px; font-weight: 600; white-space: nowrap; }
.sala-nota svg { width: 14px; height: 14px; }
.escribiendo { display: inline-flex; gap: 3px; margin-left: 2px; }
.escribiendo b { width: 4px; height: 4px; border-radius: 50%; background: currentColor; opacity: .3; }
.puntos { display: grid; grid-template-columns: repeat(10, 8px); gap: 3px; }
.puntos i { width: 8px; height: 8px; border-radius: 50%; border: 1px solid transparent; box-sizing: border-box; background: var(--eje); transform: scale(.45); opacity: .7; }
.puntos i[style] { transform: none; opacity: 1; }
.puntos.grandes { grid-template-columns: repeat(10, 14px); gap: 5px; }
.puntos.grandes i { width: 14px; height: 14px; }
.paleta { display: flex; gap: 4px; }
.paleta i { width: 18px; height: 18px; border-radius: 5px; border: 1px solid var(--borde); }
.sala-veredicto { font-size: 18px; font-weight: 700; letter-spacing: -.01em; }
.papel { position: fixed; left: 0; top: 0; z-index: 30; width: 22px; height: 28px; pointer-events: none; border-radius: 3px; background: var(--superficie); border: 1px solid var(--eje); box-shadow: 0 4px 12px rgba(0,0,0,.18); }
.papel::before { content: ""; position: absolute; left: 4px; right: 4px; top: 6px; height: 12px; background: repeating-linear-gradient(var(--eje) 0 1.5px, transparent 1.5px 4px); }

/* Preguntas y veredicto */
.of-preg { display: flex; flex-direction: column; gap: 12px; margin-top: 8px; }
.of-preg-acciones { display: flex; gap: 8px; flex-wrap: wrap; }
.of-veredicto { display: flex; justify-content: space-between; gap: 16px; align-items: center; flex-wrap: wrap; }
.of-veredicto .grande { font-size: 26px; font-weight: 700; letter-spacing: -.01em; }
.of-veredicto p { margin: 4px 0 0; max-width: 64ch; }

/* En directo y tablón */
.of-directo .pizarra { max-height: 360px; overflow-y: auto; font-size: 13px; }
.of-directo .pizarra.doc h1 { font-size: 17px; margin: 0 0 8px; }
.of-directo .pizarra.doc h2 { font-size: 14.5px; margin: 14px 0 6px; }
.of-directo .pizarra.doc h3 { font-size: 13.5px; }
.of-directo .pizarra.doc table { font-size: 12px; }
.of-directo .vacio-directo { color: var(--tinta-2); font-size: 13px; margin: 0; }
.voces { list-style: none; margin: 12px 0 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.voces li { border: 1px solid var(--borde); border-radius: 10px; padding: 8px 10px; }
.voces .quien { display: flex; justify-content: space-between; gap: 8px; font-size: 12px; color: var(--tinta-2); }
.voces .decision { display: inline-flex; align-items: center; gap: 5px; white-space: nowrap; }
.voces q { display: block; margin-top: 2px; font-size: 13px; }
.leyenda-puntos { display: flex; flex-wrap: wrap; gap: 4px 12px; font-size: 12px; color: var(--tinta-2); margin: 10px 0 0; padding: 0; list-style: none; }
.leyenda-puntos li { display: inline-flex; align-items: center; gap: 5px; }
.leyenda-puntos i { width: 9px; height: 9px; border-radius: 50%; display: inline-block; }
.tablon { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; max-height: 420px; overflow-y: auto; }
.tablon li { display: grid; grid-template-columns: 18px minmax(0, 1fr) auto; gap: 8px; padding: 7px 0; border-top: 1px solid var(--rejilla); font-size: 12.5px; align-items: start; }
.tablon li:first-child { border-top: 0; }
.tablon svg { width: 14px; height: 14px; margin-top: 2px; color: var(--tinta-2); }
.tablon li[data-tipo="bloqueante"] svg, .tablon li[data-tipo="error"] svg { color: var(--critico); }
.tablon li[data-tipo="hecho"] svg, .tablon li[data-tipo="fin"] svg { color: var(--bueno); }
.tablon li[data-tipo="traspaso"] svg, .tablon li[data-tipo="busqueda"] svg, .tablon li[data-tipo="lectura"] svg { color: var(--acento); }
.sala-fuentes { display: inline-flex; align-items: center; gap: 5px; font-size: 12px; color: var(--tinta-2); }
.sala-fuentes svg { width: 13px; height: 13px; }
.sala-fuentes.ok { color: var(--tinta); }
.of-web { display: flex; gap: 10px; align-items: flex-start; margin-top: 14px; padding: 10px 12px; border-radius: 10px; border: 1px solid var(--borde); background: var(--pagina); font-size: 13px; }
.of-web svg { flex: none; margin-top: 2px; }
.of-web[data-ok="si"] svg { color: var(--bueno); }
.of-web[data-ok="no"] svg { color: var(--aviso); }
.of-web b { font-weight: 600; }
.of-web .boton { margin-top: 6px; }
.of-verif { display: flex; flex-wrap: wrap; gap: 4px 14px; font-size: 12.5px; color: var(--tinta-2); margin: 8px 0 0; }
.of-comparar { margin-top: 14px; border-top: 1px solid var(--borde); padding-top: 12px; }
.of-comparar h4 { margin: 0 0 8px; font-size: 13px; font-weight: 600; }
.of-comparar table { border-collapse: collapse; font-size: 13px; width: 100%; max-width: 560px; }
.of-comparar th, .of-comparar td { text-align: left; padding: 5px 10px 5px 0; border-bottom: 1px solid var(--borde); vertical-align: top; }
.of-comparar th { font-weight: 500; color: var(--tinta-2); }
.of-comparar td.num { font-variant-numeric: tabular-nums; white-space: nowrap; }
.of-comparar .delta { font-size: 12px; white-space: nowrap; color: var(--tinta-2); }
.of-comparar .delta i { display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-right: 5px; vertical-align: 1px; background: var(--eje); }
.of-comparar .delta[data-v="mejor"] i { background: var(--bueno); }
.of-comparar .delta[data-v="peor"] i { background: var(--critico); }
.tablon time { color: var(--tinta-2); font-size: 11.5px; font-variant-numeric: tabular-nums; }
.historial { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
.historial button { width: 100%; text-align: left; border: 1px solid transparent; background: none; border-radius: 10px; padding: 8px 10px; cursor: pointer; display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 2px 10px; }
.historial button:hover { background: var(--hover); }
.historial button[aria-current="true"] { border-color: var(--borde); background: var(--superficie); box-shadow: var(--sombra); }
.historial .n { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.historial .d { font-size: 12px; color: var(--tinta-2); }

/* Cajón para leer un informe */
.of-cajon { position: fixed; inset: 0; z-index: 40; display: flex; justify-content: flex-end; background: rgba(0,0,0,.28); }
.of-cajon > div { width: min(760px, 100%); height: 100%; overflow-y: auto; background: var(--superficie); border-left: 1px solid var(--borde); padding: max(20px, env(safe-area-inset-top, 0px)) max(24px, env(safe-area-inset-right, 0px)) 32px 24px; box-shadow: -12px 0 40px rgba(0,0,0,.18); }
.of-cajon header { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 8px; position: sticky; top: calc(-1 * max(20px, env(safe-area-inset-top, 0px))); background: var(--superficie); padding: 8px 0; }

@media (prefers-reduced-motion: no-preference) {
  .sala { transition: border-color .3s ease, box-shadow .3s ease, background-color .3s ease; }
  .sala[data-estado="trabajando"] { animation: latir 2.2s ease-in-out infinite; }
  .escribiendo b { animation: punto 1.2s infinite; }
  .escribiendo b:nth-child(2) { animation-delay: .2s; }
  .escribiendo b:nth-child(3) { animation-delay: .4s; }
  .puntos i { transition: background-color .4s ease, transform .35s cubic-bezier(.3,1.6,.5,1), opacity .3s ease; }
  .sala.recibe { animation: recibe .9s ease; }
}
@keyframes latir { 0%, 100% { box-shadow: 0 0 0 1px var(--acento), 0 6px 20px color-mix(in srgb, var(--acento) 14%, transparent); } 50% { box-shadow: 0 0 0 1px var(--acento), 0 6px 26px color-mix(in srgb, var(--acento) 30%, transparent); } }
@keyframes punto { 0%, 100% { opacity: .25; } 40% { opacity: 1; } }
@keyframes recibe { 0% { transform: scale(1); } 40% { transform: scale(1.025); } 100% { transform: scale(1); } }

@media (max-width: 1180px) { .of-planta { grid-template-columns: repeat(3, minmax(0, 1fr)); } .sala.ancha { grid-column: span 2; } }
@media (max-width: 1020px) { .of-cuerpo { grid-template-columns: minmax(0, 1fr); } .of-directo .pizarra { max-height: 300px; } }
@media (max-width: 640px) {
  .oficina { padding: 16px max(16px, env(safe-area-inset-right, 0px)) 24px max(16px, env(safe-area-inset-left, 0px)); }
  .of-planta { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; padding: 8px; }
  .sala { min-height: 120px; padding: 10px; }
  .sala.ancha { grid-column: span 2; }
  .sala-actividad { -webkit-line-clamp: 2; }
  .sala h4 { white-space: normal; font-size: 13.5px; }
  .of-cajon > div { padding: 16px; }
}
`;

// ---------- Utilidades de la vista ----------

function h(etiqueta, atributos, ...hijos) {
  const el = document.createElement(etiqueta);
  for (const [k, v] of Object.entries(atributos || {})) {
    if (v == null || v === false) continue;
    if (k === 'texto') el.textContent = v;
    else if (k === 'clase') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const hijo of hijos.flat()) if (hijo != null && hijo !== false) el.append(hijo.nodeType ? hijo : document.createTextNode(String(hijo)));
  return el;
}

function icono(d, tam = 18) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', tam);
  svg.setAttribute('height', tam);
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(ns, 'path');
  p.setAttribute('d', d);
  svg.append(p);
  return svg;
}

const ICONO_SEMAFORO = { verde: 'M22 11.1V12a10 10 0 1 1-5.9-9.1M22 4L12 14l-3-3', amarillo: 'M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01', rojo: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM15 9l-6 6M9 9l6 6' };
const COLOR_SEMAFORO = { verde: 'var(--bueno)', amarillo: 'var(--aviso)', rojo: 'var(--critico)' };

function notaChip(nota, semaforo) {
  const ic = icono(ICONO_SEMAFORO[semaforo] || 'M5 12h14', 14);
  ic.style.color = COLOR_SEMAFORO[semaforo] || 'var(--tinta-2)';
  return h('span', { clase: 'sala-nota num', title: semaforo ? `Semáforo ${semaforo}` : null }, ic, nota == null ? '—' : numero(nota, 1));
}

function horaDe(iso) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
}

function haceCuanto(iso) {
  const d = new Date(iso).getTime();
  if (!d) return '';
  const min = Math.round((Date.now() - d) / 60000);
  if (min < 1) return 'ahora mismo';
  if (min < 60) return `hace ${min} min`;
  const horas = Math.round(min / 60);
  if (horas < 24) return `hace ${horas} h`;
  return new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
}

function textoVisible(texto) {
  // Lo que ve el usuario mientras un departamento escribe: el informe, sin el bloque de datos final.
  const t = String(texto || '');
  const i = t.search(/```\s*(json|JSON)?\s*\n\s*[{[]/);
  return (i >= 0 ? t.slice(0, i).trim() : t).replace(/\{\{\s*[A-Z_]+\s*\}\}/g, '*(aquí va la tabla de la calculadora)*');
}

function seguro(fn) {
  try {
    return fn();
  } catch {
    return null;
  }
}

// ---------- La oficina ----------

export async function montarOficina({ contenedor, db, claude, alAbrirProyecto = () => {} }) {
  if (!document.getElementById('estilos-oficina')) document.head.append(h('style', { id: 'estilos-oficina' }, CSS));
  const estado = {
    runs: [], // ejecuciones guardadas (oficina/*)
    elegida: null, // id de la ejecución que se ve
    local: null, // ejecución que corre en esta pestaña (estado del motor)
    textos: {}, // texto en directo por departamento (solo la ejecución local)
    seguida: null, // departamento que sigue "En directo"
    tablonPintado: new Map(), // id de ejecución -> nº de entradas ya pintadas
    mensaje: '',
    sample: undefined,
  };
  let motor = null;
  const reducido = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  // --- Claude (sample) ---
  try {
    estado.sample = claude && typeof claude.use === 'function' ? await claude.use('sample') : null;
  } catch {
    estado.sample = null;
  }

  // --- Internet (conector Parallel Search, a través de la capacidad mcp del panel) ---
  const sesionWeb = (() => {
    const b = new Uint8Array(16);
    try {
      crypto.getRandomValues(b);
    } catch {
      for (let i = 0; i < b.length; i++) b[i] = Math.floor(Math.random() * 256);
    }
    return [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  })();
  async function prepararWeb() {
    let mcp = null;
    try {
      mcp = claude && typeof claude.use === 'function' ? await claude.use('mcp') : null;
    } catch {
      mcp = null;
    }
    if (!mcp) return { estado: 'no-disponible', web: null };
    if (estado.sample && typeof estado.sample.limits === 'function') {
      const limites = await estado.sample.limits().catch(() => null);
      if (limites && !limites.tools) return { estado: 'sin-herramientas', web: null };
    }
    let servidor = null;
    try {
      servidor = ((await mcp.listTools(SERVIDOR_WEB)).servers || []).find((x) => x.server === SERVIDOR_WEB) || null;
    } catch (e) {
      if (e?.code === 'needs_reauth') return { estado: 'reconectar', web: null };
    }
    // Sin herramientas en la lista: no está conectado (o hay dos con ese nombre y falta elegir uno).
    if (!servidor || !servidor.tools?.length) return { estado: 'sin-conector', web: null };
    if (servidor.authStatus === 'needs_reauth') return { estado: 'reconectar', web: null };
    const llamar = async (herramienta, entrada, signal) => {
      const r = await mcp.callTool(SERVIDOR_WEB, herramienta, { ...entrada, session_id: sesionWeb }, { cache: false, ...(signal ? { signal } : {}) });
      return r?.payload ?? r;
    };
    return {
      estado: 'lista',
      web: {
        buscar: ({ objetivo, consultas }, signal) => llamar('web_search', { objective: objetivo, search_queries: consultas }, signal),
        leer: ({ urls, objetivo }, signal) => llamar('web_fetch', { urls, ...(objetivo ? { objective: objetivo } : {}) }, signal),
      },
    };
  }
  async function pedirPermisoWeb() {
    try {
      const permisos = await claude.use('permissions');
      if (!permisos) return true;
      const r = await permisos.request([`mcp:${SERVIDOR_WEB}`]);
      return r?.[`mcp:${SERVIDOR_WEB}`] !== 'denied';
    } catch {
      return true;
    }
  }
  estado.web = await prepararWeb();

  // --- Estructura ---
  const titulo = h('div', { clase: 'of-titulo' },
    h('div', null,
      h('h2', { texto: 'La oficina' }),
      h('p', { texto: 'Escribe una idea y mira cómo la trabajan los 11 departamentos: cada uno recibe lo que necesita de los demás, escribe su informe y lo pasa al siguiente.' }),
    ),
    h('button', { clase: 'boton', type: 'button', id: 'of-nueva', texto: 'Nueva idea', onclick: () => elegir(null) }),
  );
  const izq = h('div', { clase: 'of-izq' });
  const der = h('aside', { clase: 'of-der', 'aria-label': 'Actividad de la oficina' });
  contenedor.replaceChildren(titulo, h('div', { clase: 'of-cuerpo' }, izq, der));

  // Formulario
  const form = construirFormulario();
  // Vista de una ejecución
  const run = {
    tarjeta: h('section', { clase: 'tarjeta' }),
    preguntas: h('section', { clase: 'tarjeta', hidden: true }),
    veredicto: h('section', { clase: 'tarjeta', hidden: true }),
    planta: h('div', { clase: 'of-planta', role: 'list', 'aria-label': 'Departamentos' }),
    salas: {},
  };
  for (const d of DEPARTAMENTOS) run.salas[d.id] = construirSala(d);
  run.planta.append(...DEPARTAMENTOS.map((d) => run.salas[d.id].raiz));
  const directo = {
    tarjeta: h('section', { clase: 'tarjeta of-directo', 'aria-label': 'En directo' }),
    titulo: h('h3', { texto: 'En directo' }),
    sub: h('p', { clase: 'subtitulo' }),
    pizarra: h('div', { clase: 'pizarra doc' }),
  };
  directo.tarjeta.append(h('header', null, h('div', null, directo.titulo, directo.sub)), directo.pizarra);
  const tablon = { tarjeta: h('section', { clase: 'tarjeta' }), lista: h('ol', { clase: 'tablon', role: 'log', 'aria-label': 'Tablón de la oficina' }) };
  tablon.tarjeta.append(h('header', null, h('div', null, h('h3', { texto: 'Tablón' }), h('p', { clase: 'subtitulo', texto: 'Lo que pasa de un departamento a otro.' }))), tablon.lista);
  const historial = { tarjeta: h('section', { clase: 'tarjeta' }), lista: h('ul', { clase: 'historial' }) };
  historial.tarjeta.append(h('header', null, h('div', null, h('h3', { texto: 'Validaciones' }), h('p', { clase: 'subtitulo', texto: 'Las ideas que han pasado por la oficina.' }))), historial.lista);

  // --- Datos: ejecuciones guardadas ---
  const desdeHash = decodeURIComponent(location.hash.slice(1)).match(/^oficina\/(r[a-z0-9]+)$/);
  estado.elegida = desdeHash ? desdeHash[1] : undefined;
  const reloj = setTimeout(() => {
    if (!estado.runsCargadas) {
      estado.avisoCarga = 'La lista de validaciones está tardando en cargar.';
      pintar();
    }
  }, 10000);
  try {
    db.collection('oficina').onSnapshot(
      (snap) => {
        if (!snap.metadata?.fromCache) clearTimeout(reloj);
        estado.runsCargadas = true;
        estado.avisoCarga = '';
        estado.runs = snap.docs.map((d) => d.data()).filter((x) => x && x.id && x.deps).sort((a, b) => String(b.creado).localeCompare(String(a.creado)));
        // Al abrir, si hay una en marcha (o esperando respuestas), se enseña esa.
        if (estado.elegida === undefined) {
          const viva = estado.runs.find((r) => r.estado === 'en_marcha' || r.estado === 'preguntas');
          estado.elegida = viva ? viva.id : null;
        }
        pintar();
      },
      () => {
        clearTimeout(reloj);
        estado.avisoCarga = 'No se pudo cargar la lista de validaciones.';
        pintar();
      },
    );
  } catch {
    estado.avisoCarga = 'No se pudo cargar la lista de validaciones.';
  }
  setInterval(() => pintarBarra(), 30000);
  window.addEventListener('beforeunload', (e) => {
    if (motor?.activo) {
      e.preventDefault();
      e.returnValue = '';
    }
  });

  function runVista() {
    if (estado.local && estado.local.id === estado.elegida) return estado.local;
    return estado.runs.find((r) => r.id === estado.elegida) || null;
  }

  function elegir(id) {
    estado.elegida = id;
    estado.mensaje = '';
    estado.seguida = null;
    try {
      history.replaceState(null, '', id ? `#oficina/${id}` : '#oficina');
    } catch {
      // sin historial (vista previa)
    }
    pintar();
    window.scrollTo({ top: 0 });
  }

  // ---------- Pintar ----------

  function pintar() {
    const r = estado.elegida ? runVista() : null;
    if (!r) {
      izq.replaceChildren(form.tarjeta);
      form.actualizar();
      der.replaceChildren(historial.tarjeta, explicacion());
      document.getElementById('of-nueva').hidden = true;
    } else {
      izq.replaceChildren(run.tarjeta, run.preguntas, run.veredicto, run.planta);
      der.replaceChildren(directo.tarjeta, tablon.tarjeta, historial.tarjeta);
      document.getElementById('of-nueva').hidden = false;
      pintarRun(r);
    }
    pintarHistorial();
  }

  function explicacion() {
    return h('section', { clase: 'tarjeta' },
      h('header', null, h('div', null, h('h3', { texto: 'Cómo funciona' }))),
      h('ol', { clase: 'of-nota', style: 'padding-left:18px;margin:0;display:flex;flex-direction:column;gap:6px' },
        h('li', null, 'Recepción lee tu idea (escrita o en un archivo .md, del tamaño que sea) y, si falta algo importante, te pregunta. Si es larga, la lee entera por partes y pasa a cada departamento todo lo que le sirve.'),
        h('li', null, 'El consejo la vota y el espía busca la competencia en la web (tiendas y negocios de la zona, o webs, apps y marketplaces si es online).'),
        h('li', null, 'La sala de clientes busca cuánta gente hay de verdad en tu mercado y entrevista a 30 o 100 personas simuladas.'),
        h('li', null, 'Precios, marca, marketing y operaciones comprueban sus datos en la web y citan cada fuente con su fecha.'),
        h('li', null, 'Finanzas simula el mercado entero, de 100.000 a 500.000 personas mes a mes, y hace las cuentas con la calculadora: cada cifra dice de dónde sale.'),
        h('li', null, 'Lanzamiento diseña una prueba barata y Dirección da el veredicto: sin la competencia y la normativa comprobadas y las cuentas con fundamento, nunca «adelante». El proyecto completo queda en la pestaña Proyectos.'),
        h('li', null, '¿Has cambiado algo después? Dentro del proyecto, en «Cambios y revalidación», escribe qué has cambiado o adjunta un .md: la oficina rehace solo lo afectado y compara las versiones.'),
        h('li', null, '¿Quieres la mejor versión? Dentro del proyecto, «Llevarla a 4,5 o más»: Dirección diseña cómo arreglarla (o hacerla pequeña y simple para que dé dinero) y la oficina la revalida entera, hasta 3 rondas. La nota la ponen los departamentos, no el plan.'),
      ),
    );
  }

  let firmaHistorial = '';
  function pintarHistorial() {
    const items = estado.runs.slice(0, 20);
    const firma = JSON.stringify([estado.elegida, estado.avisoCarga, estado.runsCargadas, items.map((r) => {
      const v = estado.local && estado.local.id === r.id ? estado.local : r;
      return [r.id, v.nombre, v.revalidacion?.version, v.estado, v.nota, v.veredicto, DEPARTAMENTOS.filter((d) => v.deps?.[d.id]?.estado === 'hecho').length, haceCuanto(v.actualizado), parecePerdida(v)];
    })]);
    if (firma === firmaHistorial) return;
    firmaHistorial = firma;
    if (!items.length) {
      historial.lista.replaceChildren(h('li', { clase: 'vacio', texto: estado.avisoCarga || (estado.runsCargadas ? 'Todavía no hay ninguna. La primera será la tuya.' : 'Cargando…') }));
      return;
    }
    historial.lista.replaceChildren(
      ...items.map((r) => {
        const hechas = DEPARTAMENTOS.filter((d) => r.deps?.[d.id]?.estado === 'hecho').length;
        const vivo = estado.local && estado.local.id === r.id ? estado.local : r;
        return h('li', null,
          h('button', { type: 'button', 'aria-current': r.id === estado.elegida ? 'true' : 'false', onclick: () => elegir(r.id) },
            h('span', { clase: 'n', texto: `${vivo.nombre || 'Nueva idea'}${vivo.mejora ? ` · mejora ${vivo.mejora.ronda}/${vivo.mejora.rondas}` : vivo.revalidacion?.version ? ` · versión ${vivo.revalidacion.version}` : ''}` }),
            h('span', { clase: 'd num', texto: vivo.estado === 'terminada' && vivo.nota != null ? `${numero(vivo.nota, 1)}/5` : `${hechas}/11` }),
            h('span', { clase: 'd' }, chipRun(vivo)),
            h('span', { clase: 'd', texto: haceCuanto(vivo.actualizado) }),
          ),
        );
      }),
    );
  }

  function chipRun(r) {
    const e = parecePerdida(r) ? 'detenida' : r.estado;
    const texto = parecePerdida(r) ? 'Interrumpida' : e === 'terminada' && r.veredicto ? r.veredicto : ESTADO_RUN[e] || e;
    return h('span', { clase: 'of-estado', 'data-e': e }, h('i'), texto);
  }

  // En marcha pero sin noticias desde hace un rato y no es de esta pestaña: se cerró la pestaña.
  function parecePerdida(r) {
    if (!r || r.estado !== 'en_marcha') return false;
    if (estado.local && estado.local.id === r.id && motor?.activo) return false;
    return Date.now() - new Date(r.actualizado).getTime() > 5 * 60000;
  }

  function pintarRun(r) {
    pintarBarra();
    pintarPreguntas(r);
    pintarVeredicto(r);
    for (const d of DEPARTAMENTOS) pintarSala(run.salas[d.id], d, r.deps?.[d.id] || { estado: 'espera' }, r);
    pintarTablon(r);
    pintarDirecto();
  }

  function pintarBarra() {
    const r = estado.elegida ? runVista() : null;
    if (!r) return;
    const hechas = DEPARTAMENTOS.filter((d) => r.deps?.[d.id]?.estado === 'hecho').length;
    const esLocal = estado.local && estado.local.id === r.id;
    const perdida = parecePerdida(r);
    // Solo se rehace cuando cambia algo visible: así los botones no se cambian bajo el dedo.
    const firma = JSON.stringify([r.id, r.estado, r.nombre, r.modo, r.slug, r.web, hechas, perdida, esLocal, r.error?.mensaje, estado.mensaje, Boolean(estado.sample), Boolean(motor?.activo), haceCuanto(r.creado), r.revalidacion?.version, r.mejora?.elegido?.nombre]);
    if (firma === run.tarjeta.dataset.firma) return;
    run.tarjeta.dataset.firma = firma;
    const acciones = h('div', { clase: 'of-run-acciones' });
    if (r.estado === 'en_marcha' && !perdida) {
      acciones.append(h('button', { clase: 'boton', type: 'button', texto: 'Detener', onclick: () => detener(r) }));
    }
    if (r.estado === 'detenida' || r.estado === 'error' || perdida) {
      acciones.append(h('button', { clase: 'boton boton-primario', type: 'button', texto: 'Continuar', disabled: !estado.sample || (motor?.activo && !esLocal), onclick: () => continuar(r) }));
    }
    if (r.slug && hechas > 0) acciones.append(h('button', { clase: 'boton', type: 'button', texto: 'Ver el proyecto', onclick: () => alAbrirProyecto(r.slug) }));
    // Una ejecución parada que no llegó a cambiar nada del proyecto se puede quitar de la lista.
    const sinCambios = r.revalidacion ? ['copiar', 'archivar', 'estrategia'].includes(r.revalidacion.etapa) : hechas === 0;
    if ((r.estado === 'detenida' || r.estado === 'error' || perdida) && sinCambios && !(motor?.activo && esLocal)) {
      acciones.append(h('button', { clase: 'boton', type: 'button', texto: 'Descartar', title: 'Quitar esta ejecución de la lista (no toca el proyecto)', onclick: () => descartar(r) }));
    }
    const meta = h('div', { clase: 'of-run-meta' },
      chipRun(r),
      r.mejora
        ? h('span', { texto: `Mejora: ronda ${r.mejora.ronda} de ${r.mejora.rondas}, objetivo ${numero(r.mejora.objetivo, 1)}${r.revalidacion?.version ? ` · versión ${r.revalidacion.desde} → ${r.revalidacion.version}` : ''}${r.mejora.elegido ? ` · ${r.mejora.elegido.nombre}` : ''}` })
        : r.revalidacion ? h('span', { texto: r.revalidacion.version ? `Revalidación: versión ${r.revalidacion.desde} → ${r.revalidacion.version}` : 'Revalidación' }) : null,
      // Una mejora en un proyecto nuevo: de cuál sale (el original no se toca).
      r.mejora?.origen?.nombre ? h('span', { texto: `Proyecto nuevo, sale de «${r.mejora.origen.nombre}»` }) : r.mejora?.destino === 'nuevo' ? h('span', { texto: 'En un proyecto nuevo' }) : null,
      r.ficha?.tipo ? h('span', { texto: { fisico: 'Negocio físico', online: 'Negocio online', mixto: 'Negocio físico y online' }[r.ficha.tipo] || '' }) : null,
      h('span', { texto: r.modo === 'completo' ? 'Completo · 100 entrevistas · 500.000 personas' : 'Rápido · 30 entrevistas · 100.000 personas' }),
      h('span', { texto: r.web ? 'Con búsqueda en la web' : 'Sin internet' }),
      h('span', { clase: 'num', texto: `${hechas} de 11 departamentos` }),
      h('span', { texto: `Empezó ${haceCuanto(r.creado)}` }),
      !esLocal && r.estado === 'en_marcha' && !perdida ? h('span', { texto: 'Trabajando en otra pestaña o dispositivo' }) : null,
    );
    const partes = [h('div', { clase: 'of-run-barra' }, h('div', { style: 'min-width:0' }, h('h3', { texto: r.nombre || 'Nueva idea' }), meta), acciones)];
    partes.push(h('div', { clase: 'of-progreso', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '11', 'aria-valuenow': String(hechas), 'aria-label': 'Departamentos terminados' }, h('span', { style: `width:${(hechas / 11) * 100}%` })));
    if (perdida) partes.push(h('p', { clase: 'of-nota', style: 'margin-top:10px', texto: 'No hay noticias de esta validación desde hace un rato: puede que se cerrara la pestaña donde trabajaba. Puedes continuarla aquí.' }));
    if (r.error?.mensaje && r.estado !== 'en_marcha') partes.push(h('p', { clase: 'of-mensaje', texto: r.error.mensaje }));
    if (estado.mensaje) partes.push(h('p', { clase: 'of-mensaje', texto: estado.mensaje }));
    run.tarjeta.replaceChildren(...partes);
  }

  function pintarPreguntas(r) {
    const esperando = r.estado === 'preguntas' && Array.isArray(r.preguntas) && r.preguntas.length;
    run.preguntas.hidden = !esperando;
    if (!esperando) return;
    if (run.preguntas.dataset.run === r.id && run.preguntas.dataset.n === String(r.preguntas.length)) return;
    run.preguntas.dataset.run = r.id;
    run.preguntas.dataset.n = String(r.preguntas.length);
    const campos = r.preguntas.map((q, i) => h('label', null, q.pregunta, h('input', { type: 'text', id: `of-r-${i}`, placeholder: q.ejemplo ? `Ej.: ${q.ejemplo}` : '' })));
    const enviar = (decideTu) => {
      const respuestas = decideTu ? [] : r.preguntas.map((_, i) => document.getElementById(`of-r-${i}`)?.value || '');
      responder(r, respuestas);
    };
    run.preguntas.replaceChildren(
      h('header', null, h('div', null, h('h3', { texto: 'Recepción tiene preguntas' }), h('p', { clase: 'subtitulo', texto: 'Cambian el resultado. Contesta lo que sepas; lo que dejes en blanco, la oficina lo supone y lo marca.' }))),
      h('div', { clase: 'of-preg' }, ...campos,
        h('div', { clase: 'of-preg-acciones' },
          h('button', { clase: 'boton boton-primario', type: 'button', texto: 'Enviar respuestas', disabled: !estado.sample, onclick: () => enviar(false) }),
          h('button', { clase: 'boton', type: 'button', texto: 'Decide tú', disabled: !estado.sample, onclick: () => enviar(true) }),
        ),
      ),
    );
  }

  function pintarVeredicto(r) {
    // Una mejora en la que ningún camino mejoraba lo de ahora termina sin revalidar (el proyecto no cambia).
    const sinRevalidar = r.estado === 'terminada' && r.revalidacion?.etapa === 'sin_revalidar';
    const fin = r.estado === 'terminada' && (r.veredicto || sinRevalidar);
    run.veredicto.hidden = !fin;
    if (!fin) return;
    const firma = JSON.stringify([r.id, r.veredicto, r.nota, r.revalidacion?.etapa]);
    if (run.veredicto.dataset.firma === firma) return;
    run.veredicto.dataset.firma = firma;
    if (sinRevalidar) {
      run.veredicto.replaceChildren(
        h('div', { clase: 'of-veredicto' },
          h('div', null,
            h('p', { clase: 'secundario', style: 'margin:0', texto: 'Plan de mejora' }),
            h('div', { clase: 'grande', texto: 'Ningún camino mejora lo de ahora' }),
            h('p', { texto: 'La oficina ha probado cada camino con las mismas personas simuladas, el mismo mercado y la misma calculadora que ponen la nota, y ninguno dejaba el negocio mejor que ahora. No se ha revalidado: el proyecto se queda como estaba. El plan explica por qué y lo que haría falta.' }),
          ),
          h('div', { clase: 'of-run-acciones' },
            h('button', { clase: 'boton boton-primario', type: 'button', texto: 'Ver el plan de mejora', onclick: () => alAbrirProyecto(r.slug, 'mejora') }),
            h('button', { clase: 'boton', type: 'button', texto: 'Nueva idea', onclick: () => elegir(null) }),
          ),
        ),
      );
      return;
    }
    const resumen = r.tablon?.slice().reverse().find((t) => t.tipo === 'hecho' && t.de === 'veredicto')?.texto?.replace(/^Dirección:\s*[\d,]+\/5 · /, '') || '';
    run.veredicto.replaceChildren(
      h('div', { clase: 'of-veredicto' },
        h('div', null,
          h('p', { clase: 'secundario', style: 'margin:0', texto: 'Veredicto de Dirección' }),
          h('div', { clase: 'grande', texto: `${r.veredicto}${r.nota != null ? ` · ${numero(r.nota, 1)}/5` : ''}` }),
          resumen ? h('p', { texto: resumen }) : null,
        ),
        h('div', { clase: 'of-run-acciones' },
          h('button', { clase: 'boton boton-primario', type: 'button', texto: 'Ver el proyecto completo', onclick: () => alAbrirProyecto(r.slug) }),
          h('button', { clase: 'boton', type: 'button', texto: 'Nueva idea', onclick: () => elegir(null) }),
        ),
      ),
      verificacionVeredicto(r),
      r.revalidacion?.antes && r.revalidacion?.despues ? comparacionVersiones(r.revalidacion) : null,
    );
  }

  // Antes y después de una revalidación, con lo que mejora y lo que empeora.
  function comparacionVersiones(rv) {
    const a = rv.antes || {};
    const d = rv.despues || {};
    const ca = a.cifras || {};
    const cd = d.cifras || {};
    const m = cd.moneda || ca.moneda || 'EUR';
    const RANGO = { NO: 0, 'VALIDAR PRIMERO': 1, 'ADELANTE CON CAMBIOS': 2, ADELANTE: 3 };
    const pct = (x) => (x == null ? '—' : `${numero(x * 100)} %`);
    const filas = [
      ['Nota global', a.nota, d.nota, (x) => (x == null ? '—' : `${numero(x, 1)}/5`), 1, (x) => numero(x, 1)],
      ['Veredicto', RANGO[a.veredicto], RANGO[d.veredicto], (_, i) => [a.veredicto, d.veredicto][i] || '—', 1, null],
      ['Sale bien en', ca.saleBien, cd.saleBien, pct, 1, (x) => `${numero(x * 100)} puntos`],
      ['Te faltan', ca.faltan, cd.faltan, (x) => (x == null ? '—' : dinero(x, m)), -1, (x) => dinero(x, m)],
      ['Compra realista', ca.compraRealista, cd.compraRealista, pct, 1, (x) => `${numero(x * 100)} puntos`],
      ['Bloqueantes', (a.bloqueantes || []).length, (d.bloqueantes || []).length, (x) => numero(x), -1, (x) => numero(x)],
    ];
    const cuerpo = filas
      .filter(([, x, y]) => x != null || y != null)
      .map(([nombre, x, y, fmt, sentido, dif]) => {
        let delta = null;
        if (x != null && y != null) {
          const v = y === x ? 'igual' : (y - x) * sentido > 0 ? 'mejor' : 'peor';
          const texto = v === 'igual' ? 'igual' : `${y > x ? '▲' : '▼'}${dif ? ` ${dif(Math.abs(y - x))}` : ''} · ${v}`;
          delta = h('span', { clase: 'delta', 'data-v': v }, h('i', { 'aria-hidden': 'true' }), texto);
        }
        return h('tr', null, h('th', { scope: 'row', texto: nombre }), h('td', { clase: 'num', texto: `${fmt(x, 0)} → ${fmt(y, 1)}` }), h('td', null, delta));
      });
    return h('div', { clase: 'of-comparar' },
      h('h4', { texto: `Versión ${rv.desde} → versión ${rv.version}` }),
      h('table', null, h('tbody', null, cuerpo)),
      h('p', { clase: 'of-nota', style: 'margin:8px 0 0', texto: 'Las entrevistas son simuladas: con 30 personas, cambios de menos de 10 puntos en la compra realista pueden ser azar (con 100, de menos de 5). La comparación de todas las versiones está en el proyecto.' }),
    );
  }

  function verificacionVeredicto(r) {
    const v = r.verificacion;
    const por = v?.por || Object.fromEntries(INVESTIGAN.map((id) => [id, r.deps?.[id]?.fuentes ?? null]));
    const fuentesOk = v ? v.fuentesOk ?? v.verificado : Object.entries(MINIMO_FUENTES).every(([id, min]) => (por[id] ?? 0) >= min);
    const cuentasOk = v ? v.cuentasOk ?? v.verificado : false;
    const caja = h('div', { style: 'margin-top:12px' });
    const pedirEnChat = `pídele a Claude en el chat «verifica en la web el proyecto ${r.nombre || ''}».`;
    const textos = [];
    if (fuentesOk && cuentasOk) textos.push('Comprobado: cada dato real lleva su enlace (los que no se pudieron comprobar o son antiguos están marcados) y cada cifra de las cuentas dice de dónde sale. Las ventas salen de un mercado simulado y las entrevistas también son simuladas: confírmalo con la prueba de Lanzamiento antes de gastar el dinero grande.');
    else {
      if (!fuentesOk) textos.push(r.web
        ? `La oficina no ha encontrado en la web fuentes actuales suficientes de la competencia (hacen falta ${MINIMO_FUENTES.competencia}) o de la normativa (hacen falta ${MINIMO_FUENTES.operaciones}).`
        : 'Esta validación se hizo sin búsqueda en la web: la competencia y la normativa no están comprobadas.');
      if (!cuentasOk) textos.push(`Las cuentas no tienen fundamento${v?.cuentas?.faltan?.length ? `: ${v.cuentas.faltan.join('; ')}` : ''}.`);
      textos.push(`Por eso el veredicto no puede pasar de VALIDAR PRIMERO. Lo que falta está marcado en los informes; para buscarlo a fondo, ${r.web ? '' : 'conecta Parallel Search y vuelve a validar la idea, o '}${pedirEnChat}`);
    }
    caja.append(h('p', { clase: 'of-nota', texto: textos.join(' ') }));
    const chips = INVESTIGAN.filter((id) => por[id] != null).map((id) => h('span', { texto: `${departamento(id).sala}: ${por[id] === 1 ? '1 fuente' : `${por[id]} fuentes`}` }));
    if (v?.cuentas) chips.push(h('span', { texto: `Cuentas: ${v.cuentas.con_fuente} de ${v.cuentas.total} cifras con fundamento` }));
    caja.append(h('div', { clase: 'of-verif' }, chips));
    return caja;
  }

  function construirSala(d) {
    const raiz = h('button', { clase: `sala${d.id === 'veredicto' ? ' ancha' : ''}`, type: 'button', role: 'listitem', 'data-sala': d.id, 'data-estado': 'espera' });
    const estadoEl = h('span', { clase: 'sala-estado' });
    const actividad = h('p', { clase: 'sala-actividad' });
    const extra = h('div', { clase: 'sala-extra' });
    const pie = h('div', { clase: 'sala-pie' });
    raiz.append(
      h('div', { clase: 'sala-cab' },
        h('span', { clase: 'sala-icono' }, icono(ICONOS[d.id])),
        h('div', { style: 'min-width:0' }, h('h4', { texto: d.sala }), h('div', { clase: 'sala-personal', texto: `${d.archivo.slice(0, 2)} · ${d.personal}` })),
      ),
      estadoEl,
      actividad,
      extra,
      pie,
    );
    raiz.addEventListener('click', () => alPulsarSala(d.id));
    return { raiz, estadoEl, actividad, extra, pie, firma: '' };
  }

  function pintarSala(s, d, x, r) {
    const est = x.estado || 'espera';
    const firma = JSON.stringify([r.id, est, x.nota, x.semaforo, x.destacado, x.actividad, x.fuentes, r.web, d.id === 'clientes' ? r.clientes : null, d.id === 'marca' ? r.paleta : null, d.id === 'finanzas' ? r.mercado : null, d.id === 'veredicto' ? [r.veredicto, r.nota] : null]);
    if (firma === s.firma) return;
    s.firma = firma;
    s.raiz.dataset.estado = est;
    s.raiz.dataset.clic = est === 'hecho' || est === 'trabajando' || est === 'recibiendo' ? 'si' : 'no';
    const etiqueta = est === 'trabajando' ? 'Trabajando' : ESTADO_SALA[est] || est;
    s.estadoEl.replaceChildren(...[h('i'), etiqueta, est === 'trabajando' ? h('span', { clase: 'escribiendo', 'aria-hidden': 'true' }, h('b'), h('b'), h('b')) : null].filter(Boolean));
    s.actividad.textContent = est === 'hecho' ? '' : x.actividad || (est === 'espera' ? `Espera: ${d.entradas.length ? d.entradas.map((id) => departamento(id).sala).slice(-2).join(' y ') : 'tu idea'}` : '');
    s.actividad.hidden = !s.actividad.textContent;
    // Extras: personas de la sala de clientes, paleta de marca, veredicto.
    s.extra.replaceChildren();
    if (d.id === 'clientes' && r.clientes?.ids?.length) s.extra.append(puntos(r.clientes, false));
    if (d.id === 'marca' && est === 'hecho' && Array.isArray(r.paleta) && r.paleta.length) s.extra.append(h('div', { clase: 'paleta', 'aria-label': 'Paleta de la marca' }, r.paleta.map((c) => h('i', { style: `background:${/^#[0-9a-f]{6}$/i.test(c.hex) ? c.hex : 'transparent'}`, title: `${c.hex} · ${c.uso || ''}` }))));
    if (d.id === 'veredicto' && est === 'hecho' && r.veredicto) s.extra.append(h('div', { clase: 'sala-veredicto', texto: r.veredicto }));
    if (d.id === 'finanzas' && r.mercado) s.extra.append(mercadoSala(r.mercado));
    // Departamentos que investigan: cuántas fuentes de la web respaldan su informe.
    if (INVESTIGAN.includes(d.id) && est === 'hecho') {
      const n = typeof x.fuentes === 'number' ? x.fuentes : null;
      const ok = n != null && n >= 2;
      s.extra.append(h('span', { clase: `sala-fuentes${ok ? ' ok' : ''}` }, icono(ok ? ICONO_TABLON.busqueda : ICONO_TABLON.aviso, 13), n == null ? 'Fuentes sin contar' : n === 0 ? 'Sin comprobar en la web' : n === 1 ? '1 fuente en la web' : `${n} fuentes en la web`));
    }
    s.pie.replaceChildren();
    if (est === 'hecho') {
      if (d.id !== 'idea') s.pie.append(notaChip(x.nota, x.semaforo));
      if (x.destacado && !(d.id === 'veredicto')) s.pie.append(h('span', { clase: 'sala-destacado', title: x.destacado, texto: x.destacado }));
      if (d.id === 'idea' && !x.destacado) s.pie.append(h('span', { clase: 'sala-destacado', texto: 'Ficha lista' }));
    }
    s.raiz.setAttribute('aria-label', `${d.sala}: ${etiqueta}${x.nota != null ? `, nota ${numero(x.nota, 1)}` : ''}${x.destacado ? `, ${x.destacado}` : ''}`);
  }

  // El mercado simulado en la sala de Finanzas: el avance mientras simula y el embudo al acabar.
  function mercadoSala(m) {
    const caja = h('div', { clase: 'sala-mercado' });
    const e = m.embudo;
    if (!e) {
      const pct = m.vueltas ? Math.round((m.vuelta / m.vueltas) * 100) : 0;
      caja.append(
        h('span', null, h('b', { texto: numero(m.personas) }), ` personas simuladas · ${numero(m.poblacion)} reales`),
        h('div', { clase: 'barra', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(m.vueltas), 'aria-valuenow': String(m.vuelta), 'aria-label': 'Vueltas de la simulación' }, h('i', { style: `width:${pct}%` })),
      );
      return caja;
    }
    caja.append(
      h('span', null, `En ${e.mes} meses, de `, h('b', { texto: numero(m.poblacion) }), ':'),
      h('span', null, 'te conocen ', h('b', { texto: numero(e.conocen[1]) }), ` · ${m.tipo === 'suscripcion' ? 'se suscriben' : 'compran'} `, h('b', { texto: numero(e.compran[1]) })),
    );
    caja.title = `${numero(m.personas)} personas simuladas ${m.vueltas} veces. Compran de ${numero(e.compran[0])} a ${numero(e.compran[2])} (pesimista–optimista).`;
    return caja;
  }

  function puntos(c, grandes) {
    const cont = h('div', { clase: `puntos${grandes ? ' grandes' : ''}`, role: 'img', 'aria-label': `${Object.keys(c.decisiones || {}).length} de ${c.total} personas han respondido` });
    for (const id of c.ids) {
      const dec = c.decisiones?.[id];
      cont.append(h('i', { style: dec && COLOR_DECISION[dec] ? `background:${COLOR_DECISION[dec]};border-color:${dec === 'quizas' ? 'var(--eje)' : COLOR_DECISION[dec]}` : null, title: dec ? `${id}: ${NOMBRE_DECISION[dec] || dec}` : `${id}: sin responder` }));
    }
    return cont;
  }

  const claveEntrada = (t) => `${t.t}|${t.tipo}|${t.texto}`;
  function pintarTablon(r) {
    const entradas = Array.isArray(r.tablon) ? r.tablon : [];
    let inicial = false;
    if (tablon.lista.dataset.run !== r.id) {
      tablon.lista.dataset.run = r.id;
      tablon.lista.replaceChildren();
      estado.tablonPintado.delete(r.id);
      inicial = true;
    }
    // Se pinta lo que hay después de la última entrada ya pintada (el tablón guarda las 60 últimas).
    const ultima = estado.tablonPintado.get(r.id);
    let desde = 0;
    if (ultima) {
      let i = entradas.length - 1;
      while (i >= 0 && claveEntrada(entradas[i]) !== ultima) i--;
      if (i < 0) {
        tablon.lista.replaceChildren();
        inicial = true;
      } else desde = i + 1;
    }
    if (!entradas.length) {
      tablon.lista.replaceChildren(h('li', { clase: 'vacio' }, h('span'), h('span', { texto: 'Aún no ha pasado nada.' }), h('span')));
      return;
    }
    if (!ultima) {
      tablon.lista.replaceChildren();
      inicial = true;
    }
    for (const t of entradas.slice(desde)) {
      tablon.lista.prepend(h('li', { 'data-tipo': t.tipo }, icono(ICONO_TABLON[t.tipo] || ICONO_TABLON.dato, 14), h('span', { texto: t.texto }), h('time', { datetime: t.t, texto: horaDe(t.t) })));
      // Animación del traspaso solo para lo que llega ahora (no al abrir una validación antigua).
      if (t.tipo === 'traspaso' && !inicial) animarTraspaso(t.de || [], (t.a || [])[0]);
    }
    while (tablon.lista.children.length > 60) tablon.lista.lastElementChild.remove();
    estado.tablonPintado.set(r.id, claveEntrada(entradas[entradas.length - 1]));
  }

  function animarTraspaso(de, a) {
    const destino = run.salas[a]?.raiz;
    // Con la oficina oculta (pestaña Proyectos) no hay nada que animar.
    if (!destino || !document.body.contains(destino) || !destino.getClientRects().length) return;
    destino.classList.remove('recibe');
    void destino.offsetWidth;
    destino.classList.add('recibe');
    if (reducido || typeof destino.animate !== 'function') return;
    const b = destino.getBoundingClientRect();
    de.forEach((id, i) => {
      const origen = run.salas[id]?.raiz;
      if (!origen) return;
      const o = origen.getBoundingClientRect();
      const x0 = o.left + o.width / 2 - 11;
      const y0 = o.top + o.height / 2 - 14;
      const x1 = b.left + b.width / 2 - 11;
      const y1 = b.top + b.height / 2 - 14;
      const papel = h('div', { clase: 'papel', 'aria-hidden': 'true' });
      document.body.append(papel);
      const anim = papel.animate(
        [
          { transform: `translate(${x0}px, ${y0}px) scale(.5) rotate(-8deg)`, opacity: 0 },
          { transform: `translate(${(x0 + x1) / 2}px, ${Math.min(y0, y1) - 46}px) scale(1) rotate(4deg)`, opacity: 1, offset: 0.5 },
          { transform: `translate(${x1}px, ${y1}px) scale(.6) rotate(0deg)`, opacity: 0.1 },
        ],
        { duration: 1000, delay: i * 140, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'both' },
      );
      anim.onfinish = () => papel.remove();
      anim.oncancel = () => papel.remove();
    });
  }

  // ---------- En directo ----------

  function departamentoSeguido(r) {
    if (estado.seguida && ['trabajando', 'recibiendo'].includes(r.deps?.[estado.seguida]?.estado)) return estado.seguida;
    const trabajando = DEPARTAMENTOS.filter((d) => ['trabajando', 'recibiendo'].includes(r.deps?.[d.id]?.estado));
    if (trabajando.length) return trabajando[trabajando.length - 1].id;
    const hechas = DEPARTAMENTOS.filter((d) => r.deps?.[d.id]?.estado === 'hecho');
    return hechas.length ? hechas[hechas.length - 1].id : null;
  }

  let pendientePizarra = false;
  function pintarDirecto() {
    if (pendientePizarra) return;
    pendientePizarra = true;
    requestAnimationFrame(() => {
      pendientePizarra = false;
      pintarDirectoYa();
    });
  }

  function pintarDirectoYa() {
    const r = estado.elegida ? runVista() : null;
    if (!r) return;
    const id = departamentoSeguido(r);
    const esLocal = estado.local && estado.local.id === r.id;
    if (!id) {
      directo.titulo.textContent = 'En directo';
      directo.sub.textContent = r.estado === 'preguntas' ? 'Recepción espera tus respuestas.' : 'Aquí verás lo que escribe cada departamento.';
      directo.pizarra.replaceChildren(h('p', { clase: 'vacio-directo', texto: 'La oficina está empezando…' }));
      return;
    }
    const d = departamento(id);
    const x = r.deps[id] || {};
    const trabajando = x.estado === 'trabajando' || x.estado === 'recibiendo';
    directo.titulo.textContent = `En directo · ${d.sala}`;
    directo.sub.textContent = trabajando ? (esLocal ? 'Escribiendo ahora mismo.' : `Desde otro dispositivo: ${x.actividad || 'trabajando…'}`) : x.estado === 'hecho' ? 'Terminado. Pulsa la sala para leer el informe completo.' : ESTADO_SALA[x.estado] || '';
    if (id === 'clientes' && (trabajando || r.clientes)) {
      pintarClientesDirecto(r, esLocal);
      return;
    }
    // Terminado: el informe final (con las tablas de la calculadora). Trabajando: lo que escribe.
    const final = !trabajando && esLocal ? motor?.p?.archivos?.[d.archivo] : null;
    const texto = final ? final.replace(/^\uFEFF?---[ \t]*\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/, '') : esLocal ? textoVisible(estado.textos[id] || '') : '';
    if (texto) {
      const clave = `${r.id}:${id}:${final ? 'final' : 'vivo'}`;
      const nuevo = directo.pizarra.dataset.clave !== clave;
      // El informe terminado no se vuelve a pintar (se puede estar leyendo); el que se escribe, sí.
      if (final && !nuevo) return;
      directo.pizarra.dataset.clave = clave;
      const abajo = directo.pizarra.scrollHeight - directo.pizarra.scrollTop - directo.pizarra.clientHeight < 40;
      directo.pizarra.innerHTML = markdownAHtml(texto, { enlace: () => null });
      if (final) directo.pizarra.scrollTop = 0;
      else if (abajo || nuevo) directo.pizarra.scrollTop = directo.pizarra.scrollHeight;
    } else {
      directo.pizarra.dataset.clave = '';
      directo.pizarra.replaceChildren(h('p', { clase: 'vacio-directo', texto: trabajando ? x.actividad || 'Pensando…' : x.estado === 'hecho' ? recortar(x.destacado || 'Informe terminado.', 140) : 'En espera.' }));
    }
  }

  function pintarClientesDirecto(r, esLocal) {
    const piezas = [];
    if (r.clientes?.ids?.length) {
      const respondidas = Object.keys(r.clientes.decisiones || {}).length;
      piezas.push(h('p', { clase: 'vacio-directo', texto: `${respondidas} de ${r.clientes.total} personas han respondido [SIMULADO].` }));
      piezas.push(h('div', { style: 'margin-top:10px' }, puntos(r.clientes, true)));
      piezas.push(h('ul', { clase: 'leyenda-puntos' }, Object.entries(NOMBRE_DECISION).map(([k, v]) => h('li', null, h('i', { style: `background:${COLOR_DECISION[k]}${k === 'quizas' ? ';box-shadow:inset 0 0 0 1px var(--eje)' : ''}` }), v))));
    } else {
      piezas.push(h('p', { clase: 'vacio-directo', texto: r.deps?.clientes?.actividad || 'Preparando la muestra de personas…' }));
    }
    const texto = esLocal ? estado.textos.clientes || '' : '';
    const voces = [];
    for (const linea of texto.split('\n').reverse()) {
      if (voces.length >= 4) break;
      const o = seguro(() => JSON.parse(linea.trim()));
      if (o && o.id && o.cita) voces.push(o);
    }
    if (voces.length) {
      piezas.push(h('ul', { clase: 'voces' }, voces.map((o) => h('li', null,
        h('div', { clase: 'quien' }, h('span', { texto: `${o.nombre || o.id}${o.perfil ? ` · ${o.perfil}` : ''}` }), h('span', { clase: 'decision' }, h('i', { style: `width:8px;height:8px;border-radius:50%;display:inline-block;background:${COLOR_DECISION[o.decision] || 'var(--eje)'}` }), NOMBRE_DECISION[o.decision] || o.decision)),
        h('q', { texto: o.cita }),
      ))));
    } else if (esLocal && textoVisible(texto) && !texto.trim().startsWith('{')) {
      piezas.push(h('div', { style: 'margin-top:12px' }));
      piezas[piezas.length - 1].innerHTML = markdownAHtml(textoVisible(texto), { enlace: () => null });
    }
    directo.pizarra.dataset.clave = '';
    directo.pizarra.replaceChildren(...piezas);
  }

  // ---------- Leer un informe ----------

  async function alPulsarSala(id) {
    const r = runVista();
    if (!r) return;
    const x = r.deps?.[id];
    if (!x) return;
    if (x.estado === 'trabajando' || x.estado === 'recibiendo') {
      estado.seguida = id;
      pintarDirecto();
      directo.tarjeta.scrollIntoView({ behavior: reducido ? 'auto' : 'smooth', block: 'nearest' });
      return;
    }
    if (x.estado !== 'hecho' || !r.slug) return;
    const d = departamento(id);
    let texto = estado.local && estado.local.id === r.id ? motor?.p?.archivos?.[d.archivo] : null;
    abrirCajon(d.sala, null);
    if (texto == null) {
      const snap = await seguroAsync(() => db.collection('archivos').doc(idArchivo(r.slug, d.archivo)).get());
      texto = snap?.exists ? String(snap.data()?.contenido ?? '') : null;
    }
    abrirCajon(d.sala, texto);
  }

  async function seguroAsync(fn) {
    try {
      return await fn();
    } catch {
      return null;
    }
  }

  let cajon = null;
  function abrirCajon(titulo, texto) {
    if (!cajon) {
      cajon = h('div', { clase: 'of-cajon', role: 'dialog', 'aria-modal': 'true' });
      cajon.addEventListener('click', (e) => {
        if (e.target === cajon) cerrarCajon();
      });
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && cajon?.isConnected) cerrarCajon();
      });
    }
    const cuerpo = h('article', { clase: 'doc' });
    if (texto == null) cuerpo.append(h('p', { clase: 'vacio', texto: 'Cargando el informe…' }));
    else cuerpo.innerHTML = markdownAHtml(String(texto).replace(/^\uFEFF?---[ \t]*\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/, ''), { enlace: () => null });
    const cerrar = h('button', { clase: 'boton', type: 'button', texto: 'Cerrar', onclick: cerrarCajon });
    cajon.setAttribute('aria-label', titulo);
    cajon.replaceChildren(h('div', null, h('header', null, h('h3', { texto: titulo }), cerrar), cuerpo));
    if (!cajon.isConnected) document.body.append(cajon);
    cerrar.focus();
  }
  function cerrarCajon() {
    cajon?.remove();
  }

  // ---------- Acciones ----------

  function crearMotor() {
    if (motor) return motor;
    motor = new Motor({
      db,
      sample: estado.sample,
      web: estado.web?.web || null,
      avisar: (ev, datos) => {
        if (ev === 'estado') {
          estado.local = datos;
          // La ronda siguiente de una mejora empieza sola: se sigue si estabas mirando la anterior.
          if (datos.mejora?.anterior && estado.elegida === datos.mejora.anterior) estado.elegida = datos.id;
          if (estado.elegida === datos.id) pintarRun(datos);
          pintarHistorial();
        } else if (ev === 'texto') {
          estado.textos[datos.dep] = datos.text;
          const r = runVista();
          if (r && estado.local && r.id === estado.local.id && departamentoSeguido(r) === datos.dep) pintarDirecto();
        } else if (ev === 'personas') {
          if (estado.local) estado.local.clientes = datos;
        }
      },
    });
    return motor;
  }

  async function lanzar(promesa) {
    try {
      await promesa;
    } catch (e) {
      estado.mensaje = e?.message || 'No se pudo arrancar la oficina.';
      pintar();
    }
  }

  // Antes de cada validación: ¿hay internet y permiso para usarlo?
  async function webParaEstaValidacion() {
    if (estado.web?.estado !== 'lista') return null;
    const permitido = await pedirPermisoWeb();
    return permitido ? estado.web.web : null;
  }

  async function empezar(entrada) {
    const m = crearMotor();
    if (m.activo) {
      estado.mensaje = 'La oficina ya está trabajando en otra idea. Espera a que termine o detenla.';
      return form.error(estado.mensaje);
    }
    m.web = await webParaEstaValidacion();
    m.webCaida = null;
    estado.textos = {};
    const p = m.empezar(entrada);
    // El motor crea la ejecución al empezar: se enseña en cuanto existe.
    await new Promise((r) => setTimeout(r, 0));
    if (m.run) elegir(m.run.id);
    lanzar(p);
  }

  async function continuar(r) {
    const m = crearMotor();
    if (m.activo) {
      estado.mensaje = 'La oficina ya está trabajando en otra idea en esta pestaña.';
      return pintarBarra();
    }
    estado.mensaje = '';
    estado.textos = {};
    estado.tablonPintado.delete(r.id);
    m.web = await webParaEstaValidacion();
    m.webCaida = null;
    lanzar(m.continuar({ id: r.id, slug: r.slug, modo: r.modo }));
  }

  async function responder(r, respuestas) {
    const m = crearMotor();
    if (m.run && m.run.id === r.id) return lanzar(m.responder(respuestas));
    // La ejecución esperaba respuestas en otra pestaña o tras recargar: se recupera aquí.
    m.web = await webParaEstaValidacion();
    m.webCaida = null;
    await lanzar(m.continuar({ id: r.id }));
    if (m.run && m.run.id === r.id) lanzar(m.responder(respuestas));
  }

  async function descartar(r) {
    try {
      await db.collection('oficina').doc(r.id).delete();
      // Los trozos del documento que pasaste para esa validación (si era largo) ya no sirven.
      db.collection('textos').where('run', '==', r.id).limit(1000).get()
        .then((snap) => Promise.all(snap.docs.map((x) => db.collection('textos').doc(x.id).delete().catch(() => {}))))
        .catch(() => {});
      if (estado.local && estado.local.id === r.id) estado.local = null;
      estado.runs = estado.runs.filter((x) => x.id !== r.id);
      elegir(null);
    } catch {
      estado.mensaje = 'No se pudo descartar. Recarga la página y vuelve a probar.';
      pintarBarra();
    }
  }

  async function detener(r) {
    if (motor?.run?.id === r.id && motor.activo) {
      motor.detener();
      return;
    }
    try {
      await db.collection('oficina').doc(r.id).update({ parar: true });
      estado.mensaje = 'Se ha pedido que se detenga en el otro dispositivo.';
    } catch {
      estado.mensaje = 'No se pudo detener desde aquí.';
    }
    pintarBarra();
  }

  // ---------- Formulario ----------

  function construirFormulario() {
    // Sin límite de tamaño: lo que escribas y los archivos que adjuntes llegan enteros a la oficina.
    const idea = h('textarea', { id: 'of-idea', placeholder: 'Ej.: Quiero montar una croquetería pequeña en Lavapiés (Madrid), con cajas para llevar de 12 a 18 euros. Lo haría yo solo y abriría de martes a domingo.', 'aria-label': 'Tu idea' });
    const cuenta = h('p', { clase: 'of-cuenta', 'aria-live': 'polite', hidden: true });
    let adjuntos = null;
    const contar = () => {
      const escritos = idea.value.trim().length;
      const archivos = adjuntos ? adjuntos.cuantos() : 0;
      cuenta.hidden = !archivos && escritos < 2000;
      if (!cuenta.hidden) cuenta.textContent = resumenEnvio({ escritos, archivos, enArchivos: adjuntos ? adjuntos.caracteres() : 0, directo: DOC_DIRECTO, parte: DOC_PARTE }).linea;
    };
    idea.addEventListener('input', contar);
    const campo = (id, etiqueta, ejemplo) => h('label', null, etiqueta, h('input', { type: 'text', id, placeholder: ejemplo, autocomplete: 'off' }));
    const modo = (valor, titulo, texto, marcado) => h('label', { clase: 'of-modo' }, h('input', { type: 'radio', name: 'of-modo', value: valor, checked: marcado }), h('div', null, h('b', { texto: titulo }), h('span', { texto: texto })));
    const sinPreg = h('input', { type: 'checkbox', id: 'of-sin-preguntas' });
    const msg = h('p', { clase: 'of-mensaje', hidden: true, role: 'alert' });
    const boton = h('button', { clase: 'boton boton-primario', type: 'submit', texto: 'Validar la idea' });
    const aviso = h('p', { clase: 'of-nota' });
    const cajaWeb = h('div', { clase: 'of-web', role: 'status' });
    const tarjeta = h('form', { clase: 'tarjeta of-form', novalidate: true },
      h('header', null, h('div', null, h('h3', { texto: 'Tu idea' }), h('p', { clase: 'subtitulo', texto: 'Qué vendes, a quién y dónde. Escríbela o adjunta tu proyecto en un archivo .md: llega entero, sin límite de tamaño. Cuanto más concreta, mejor trabaja la oficina.' }))),
      idea,
      null,
      cuenta,
      h('div', { clase: 'of-campos' },
        h('label', null, 'Tipo de negocio', h('select', { id: 'of-tipo' },
          h('option', { value: '', texto: 'Que lo decida recepción' }),
          h('option', { value: 'fisico', texto: 'Físico (local o en persona)' }),
          h('option', { value: 'online', texto: 'Online (sin tienda física)' }),
          h('option', { value: 'mixto', texto: 'Mixto (físico y online)' }),
        )),
        campo('of-lugar', 'Dónde (opcional)', 'Lavapiés, Madrid · o: España, online'),
        campo('of-capital', 'Dinero propio para arrancar', '15.000 €'),
        campo('of-ganar', 'Necesitas ganar al mes', '1.400 €'),
        campo('of-sueldo', 'Te pagarás de sueldo al principio', '0 € si al principio no cobras'),
        campo('of-precio', 'Precio pensado', '14 € la caja'),
        campo('of-nombre', 'Nombre (si lo tienes)', 'La Bechamel'),
      ),
      h('div', { clase: 'of-modos', role: 'radiogroup', 'aria-label': 'Modo' },
        modo('rapido', 'Rápido', '30 entrevistas y un mercado de 100.000 personas simuladas. Tarda menos y gasta menos uso de tu plan.', true),
        modo('completo', 'Completo', '100 entrevistas y un mercado de 500.000 personas simuladas. Más fiable, más lento.', false),
      ),
      h('label', { clase: 'of-check' }, sinPreg, 'Sin preguntas: si falta algún dato, que la oficina lo suponga'),
      cajaWeb,
      msg,
      h('div', { clase: 'of-enviar' }, aviso, boton),
    );
    tarjeta.addEventListener('submit', (e) => {
      e.preventDefault();
      const val = (id) => document.getElementById(id)?.value.trim() || '';
      const texto = idea.value.trim();
      const archivos = adjuntos ? adjuntos.archivos() : [];
      if (texto.length < 15 && !archivos.length) return error('Cuéntame la idea con un poco más de detalle (qué vendes, a quién y dónde) o adjunta un archivo .md con tu proyecto.');
      msg.hidden = true;
      empezar({
        idea: texto,
        adjuntos: archivos,
        lugar: val('of-lugar'),
        capital: val('of-capital'),
        ganar: val('of-ganar'),
        sueldo: val('of-sueldo'),
        precio: val('of-precio'),
        nombre: val('of-nombre'),
        tipo: document.getElementById('of-tipo')?.value || '',
        modo: tarjeta.querySelector('input[name="of-modo"]:checked')?.value || 'rapido',
        sinPreguntas: sinPreg.checked,
      });
      idea.value = '';
      adjuntos?.vaciar();
      contar();
    });
    adjuntos = crearAdjuntos({ h, id: 'of-archivo', zona: tarjeta, alCambiar: contar, texto: 'Adjuntar el proyecto (.md)' });
    idea.after(adjuntos.caja);
    function error(texto) {
      msg.textContent = texto;
      msg.hidden = false;
    }
    function actualizar() {
      const puede = Boolean(estado.sample);
      const conWeb = estado.web?.estado === 'lista';
      boton.disabled = !puede;
      boton.textContent = conWeb || !puede ? 'Validar la idea' : 'Validar sin internet';
      aviso.textContent = puede
        ? 'Trabaja con tu cuenta de Claude (la primera vez te pide permiso) y gasta uso como una conversación larga.'
        : 'Desde aquí el panel no puede usar Claude. Ábrelo en claude.ai o en la app de Claude para validar ideas.';
      const textos = {
        lista: ['si', 'Búsqueda en la web conectada (Parallel Search).', 'Los departamentos buscarán datos actuales en internet (competencia, población, precios, costes y normativa) y citarán cada fuente con su fecha. La primera vez te pide permiso.'],
        'sin-conector': ['no', 'Sin búsqueda en la web.', 'Añade el conector «Parallel Search» (gratis, sin clave) en los conectores de tu cuenta de Claude y pulsa «Comprobar otra vez». Sin él, la competencia, el nombre y la normativa quedan por verificar y el veredicto no puede pasar de VALIDAR PRIMERO.'],
        reconectar: ['no', 'Hay que volver a conectar Parallel Search.', 'Reconéctalo en los conectores de tu cuenta de Claude y pulsa «Comprobar otra vez».'],
        'sin-herramientas': ['no', 'Desde aquí la oficina no puede usar la búsqueda en la web.', 'Abre el panel en claude.ai o en la app de Claude.'],
        'no-disponible': ['no', 'Desde aquí la oficina no puede usar la búsqueda en la web.', 'Abre el panel en claude.ai o en la app de Claude.'],
      };
      const [ok, titulo, texto] = textos[estado.web?.estado] || textos['no-disponible'];
      cajaWeb.dataset.ok = ok;
      cajaWeb.replaceChildren(
        icono(ok === 'si' ? 'M22 11.1V12a10 10 0 1 1-5.9-9.1M22 4L12 14l-3-3' : ICONO_TABLON.aviso, 16),
        h('div', null, h('b', { texto: titulo }), ' ', texto,
          ok === 'si' ? null : h('div', null, h('button', { clase: 'boton', type: 'button', texto: 'Comprobar otra vez', onclick: async () => {
            estado.web = await prepararWeb();
            if (motor && estado.web?.web) motor.web = estado.web.web;
            actualizar();
          } })),
        ),
      );
      if (estado.mensaje) error(estado.mensaje);
    }
    return { tarjeta, actualizar, error };
  }

  // Revalidar un proyecto con los cambios que escribe el usuario (desde la pestaña Proyectos).
  async function revalidar({ slug, cambios, adjuntos = [], modo, nombre }) {
    const m = crearMotor();
    if (m.activo) {
      estado.mensaje = 'La oficina ya está trabajando en otra idea. Espera a que termine o detenla.';
      pintar();
      return { error: estado.mensaje };
    }
    if (!estado.sample) return { error: 'Desde aquí el panel no puede usar Claude. Ábrelo en claude.ai o en la app de Claude.' };
    estado.mensaje = '';
    m.web = await webParaEstaValidacion();
    m.webCaida = null;
    estado.textos = {};
    let promesa;
    try {
      promesa = m.revalidar({ slug, cambios, adjuntos, modo, nombre });
    } catch (e) {
      return { error: e?.message || 'No se pudo empezar la revalidación.' };
    }
    await new Promise((r) => setTimeout(r, 0));
    if (m.run) elegir(m.run.id);
    lanzar(promesa);
    return { ok: true };
  }

  // Llevar un proyecto validado a 4,5-5: Dirección diseña la mejor versión y la oficina la revalida.
  async function mejorar(opciones) {
    const m = crearMotor();
    if (m.activo) {
      estado.mensaje = 'La oficina ya está trabajando en otra idea. Espera a que termine o detenla.';
      pintar();
      return { error: estado.mensaje };
    }
    if (!estado.sample) return { error: 'Desde aquí el panel no puede usar Claude. Ábrelo en claude.ai o en la app de Claude.' };
    estado.mensaje = '';
    m.web = await webParaEstaValidacion();
    m.webCaida = null;
    estado.textos = {};
    let promesa;
    try {
      promesa = m.mejorar(opciones);
    } catch (e) {
      return { error: e?.message || 'No se pudo empezar la mejora.' };
    }
    await new Promise((r) => setTimeout(r, 0));
    if (m.run) elegir(m.run.id);
    lanzar(promesa);
    return { ok: true };
  }

  pintar();
  return {
    // Para la página: ¿hay algo trabajando en esta pestaña?
    ocupada: () => Boolean(motor?.activo),
    puedeTrabajar: () => Boolean(estado.sample),
    revalidar,
    mejorar,
  };
}
