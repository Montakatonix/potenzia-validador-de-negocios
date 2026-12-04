// Estado de un proyecto a partir de sus archivos ({ ruta: contenido }): fases hechas, nota global
// y veredicto sugerido. Sin Node: lo usan la terminal (estado.mjs) y el panel publicado.
import { FASES, hoy, num, redondear, quitarTildes, leerFrontmatter } from './util.mjs';

export const DATOS = [
  ['clientes/resultados.json', 'resultados de la simulación de clientes'],
  ['precio.json', 'precios y costes por producto'],
  ['marketing.json', 'presupuesto y canales'],
  ['operaciones.json', 'inversión y costes fijos'],
  ['finanzas-supuestos.json', 'supuestos de las cuentas'],
  ['finanzas-resultados.json', 'resultado de las cuentas'],
];

export function normalizarSemaforo(v) {
  const t = quitarTildes(String(v ?? '')).toLowerCase().trim();
  if (['verde', 'green'].includes(t)) return 'verde';
  if (['amarillo', 'ambar', 'naranja', 'yellow', 'amber', 'orange'].includes(t)) return 'amarillo';
  if (['rojo', 'red'].includes(t)) return 'rojo';
  return null;
}

export function semaforoDesdeNota(nota) {
  if (nota == null) return null;
  return nota >= 3.5 ? 'verde' : nota >= 2.5 ? 'amarillo' : 'rojo';
}

// Nombre del proyecto a partir del texto de 01-idea.md (su primer título).
export function nombreDesdeIdea(texto) {
  if (texto == null) return null;
  const { cuerpo } = leerFrontmatter(texto);
  const m = cuerpo.match(/^#\s+(.+)$/m);
  return m ? m[1].replace(/^Idea:\s*/i, '').trim() : null;
}

export function analizarArchivos(slug, archivos = {}, meta = {}) {
  const fases = FASES.map((f) => {
    const texto = archivos[f.archivo];
    if (texto == null) return { ...f, hecha: false, avisos: [] };
    const { datos } = leerFrontmatter(texto);
    const d = datos || {};
    const avisos = [];
    if (!datos) avisos.push('no tiene frontmatter (bloque --- al principio)');
    if (d.fase && String(d.fase) !== f.id) avisos.push(`"fase: ${d.fase}" debería ser "${f.id}"`);
    let nota = num(d.nota, null);
    if (nota != null && (nota < 0 || nota > 5)) {
      avisos.push(`nota fuera de rango (${d.nota}); debe ir de 0 a 5`);
      nota = null;
    }
    if (f.id !== 'idea' && nota == null && !avisos.some((a) => a.startsWith('nota'))) avisos.push('falta "nota"');
    let semaforo = normalizarSemaforo(d.semaforo);
    if (f.id !== 'idea' && !semaforo) {
      semaforo = semaforoDesdeNota(nota);
      avisos.push('falta "semaforo" (verde / amarillo / rojo)');
    }
    const bloqueantes = Array.isArray(d.bloqueantes)
      ? d.bloqueantes.map(String).filter(Boolean)
      : d.bloqueantes
        ? [String(d.bloqueantes)]
        : [];
    if (!d.resumen) avisos.push('falta "resumen"');
    const veredicto = d.veredicto ? String(d.veredicto).toUpperCase().trim() : null;
    if (f.id === 'veredicto' && !veredicto) avisos.push('falta "veredicto"');
    return {
      ...f,
      hecha: true,
      nota: nota == null ? null : redondear(nota, 1),
      semaforo,
      bloqueantes,
      resumen: d.resumen ? String(d.resumen) : '',
      fecha: d.fecha ? String(d.fecha) : '',
      veredicto,
      avisos,
    };
  });
  const nombre = meta.nombre || nombreDesdeIdea(archivos['01-idea.md']) || slug;
  const siguiente = fases.find((f) => !f.hecha) || null;
  const datos = DATOS.map(([archivo, que]) => ({ archivo, que, existe: archivos[archivo] != null }));
  return { slug, nombre, meta, fases, siguiente, datos };
}

export function sugerirVeredicto(nota, bloqueantes, rojos) {
  if (nota == null) return null;
  let v = nota >= 3.8 ? 'ADELANTE' : nota >= 3.0 ? 'ADELANTE CON CAMBIOS' : nota >= 2.0 ? 'VALIDAR PRIMERO' : 'NO';
  if (v === 'ADELANTE' && bloqueantes.length) v = 'ADELANTE CON CAMBIOS';
  const critico = rojos.filter((r) => r === 'clientes' || r === 'finanzas');
  if (critico.length && (v === 'ADELANTE' || v === 'ADELANTE CON CAMBIOS')) v = 'VALIDAR PRIMERO';
  return v;
}

export function calcularNota(a) {
  let suma = 0;
  let pesos = 0;
  const detalle = [];
  for (const f of a.fases) {
    if (!f.peso) continue;
    const cuenta = f.hecha && f.nota != null;
    if (cuenta) {
      suma += f.peso * f.nota;
      pesos += f.peso;
    }
    detalle.push({ fase: f.id, nombre: f.nombre, peso: f.peso, nota: cuenta ? f.nota : null, semaforo: f.hecha ? f.semaforo : null });
  }
  const nota = pesos > 0 ? redondear(suma / pesos, 1) : null;
  const bloqueantes = a.fases
    .filter((f) => f.hecha && f.id !== 'veredicto')
    .flatMap((f) => f.bloqueantes.map((texto) => ({ fase: f.id, texto })));
  const rojos = a.fases.filter((f) => f.hecha && f.peso && f.semaforo === 'rojo').map((f) => f.id);
  const final = a.fases.find((f) => f.id === 'veredicto');
  return {
    nota,
    cobertura: redondear(pesos, 2),
    detalle,
    bloqueantes,
    rojos,
    veredicto_sugerido: sugerirVeredicto(nota, bloqueantes, rojos),
    veredicto_final: final?.hecha ? final.veredicto : null,
    nota_final: final?.hecha ? final.nota : null,
    // Tras el veredicto, los bloqueantes abiertos son los que este deja sin resolver.
    abiertos: final?.hecha ? final.bloqueantes : bloqueantes.map((b) => b.texto),
  };
}

// Resumen del proyecto (lo que la terminal guarda en proyecto.json). "actualizado": fecha AAAA-MM-DD
// de la última modificación de sus archivos.
export function metaProyecto(a, n, actualizado) {
  const previo = a.meta || {};
  const fases = {};
  for (const f of a.fases) {
    fases[f.id] = f.hecha
      ? { hecha: true, archivo: f.archivo, nota: f.nota, semaforo: f.semaforo, fecha: f.fecha, resumen: f.resumen, bloqueantes: f.bloqueantes }
      : { hecha: false, archivo: f.archivo };
  }
  return {
    ...previo,
    nombre: a.nombre,
    slug: a.slug,
    creado: previo.creado || hoy(),
    actualizado: actualizado || hoy(),
    fases,
    nota_ponderada: n.nota,
    cobertura: n.cobertura,
    veredicto_sugerido: n.veredicto_sugerido,
    veredicto: n.veredicto_final,
    nota_final: n.nota_final,
    bloqueantes_abiertos: n.abiertos.length,
  };
}
