---
name: veredicto
description: Junta todas las fases en el plan final de un negocio. Comprueba que los números cuadran, calcula la nota global, hace que el consejo vuelva a votar con todos los datos y da un veredicto (ADELANTE, ADELANTE CON CAMBIOS, VALIDAR PRIMERO o NO) con lo que lo cierra y cómo abrirlo. Úsala al final de una validación, o cuando pidan el veredicto, el resumen, el plan de negocio o "¿lo monto o no?".
argument-hint: "[proyecto]"
allowed-tools: Bash(node herramientas/proyecto.mjs *) Bash(node herramientas/mercado.mjs *) Bash(node herramientas/finanzas.mjs *)
---

# Veredicto y plan final

Proyecto: $ARGUMENTS (si está vacío, usa el que devuelva `node herramientas/proyecto.mjs ultimo`)

Empieza con `node herramientas/proyecto.mjs estado <slug>`. Si faltan fases que puntúan, avisa de que el veredicto será provisional y di cuáles faltan; no las hagas tú salvo que te lo pidan (/validar las hace).

Lee todas las fases, `notas.md`, `consejo.json` y los JSON de datos.

El veredicto sirve para decidir: qué lo cierra **tal como está planteado** y **cómo abrirlo** con cambios concretos. No es un resumen.

## 1. Comprueba que todo cuadra

Revisa y arregla antes de opinar:

- ¿Cada bloqueante de /operaciones tiene solución? Si la solución cuesta dinero (la obra de la salida de humos), ¿está ese coste en `operaciones.json`? Si cambia el producto (hornear en vez de freír), ¿afecta al precio o a lo que dijeron los clientes?
- ¿Las cuentas usan el precio y la mezcla de /precio, los costes de /operaciones, el presupuesto y las comisiones de /marketing y el sueldo del fundador?
- ¿Las ventas salen del mercado simulado (`mercado.md`) con la población, el precio y el alcance actuales? Si cambiaste alguno, vuelve a simular (`node herramientas/mercado.mjs <slug>`) antes de calcular.
- ¿La demanda de las cuentas encaja con la compra realista de /clientes y con la capacidad?
- ¿El nombre tiene conflicto según /espia o /marca?

Si algo no cuadra, corrige el archivo de datos, vuelve a ejecutar `node herramientas/mercado.mjs <slug>` si cambia el mercado y `node herramientas/finanzas.mjs <slug>`, y apunta el ajuste en "Ajustes del veredicto". Si cambian cifras de `09-finanzas.md`, actualízalas también allí.

## 2. Nota global

`node herramientas/proyecto.mjs nota <slug>` da la nota ponderada (clientes y finanzas pesan más) y un veredicto sugerido por reglas. Puedes apartarte del sugerido si lo justificas con datos en una frase.

Veredictos posibles:

- **ADELANTE**: funciona tal como está; toca ejecutarlo.
- **ADELANTE CON CAMBIOS**: funciona si se hacen los cambios de "Cómo abrirlo".
- **VALIDAR PRIMERO**: no gastes el dinero grande hasta superar la prueba de /lanzamiento.
- **NO**: no funciona ni con cambios razonables. Di qué parte de la idea se puede aprovechar.

Sin datos comprobados no hay "adelante". El veredicto no puede pasar de **VALIDAR PRIMERO** si:

- `03-competencia.md` no cita al menos 3 fuentes distintas con enlace, o `08-operaciones.md` al menos 2 (normativa y costes). Los enlaces marcados *(enlace no comprobado)* no cuentan, y en la competencia tampoco los marcados *(fuente de AAAA: puede estar desactualizada)*.
- Las cuentas **no tienen fundamento**: `finanzas-resultados.json` trae `"fundamentos": {"fundado": false}` (la población o el alcance sin fuente, menos del 80 % del dinero con fuente, o ventas estimadas a mano en vez de con el mercado simulado).

Dilo en "Ajustes del veredicto" y qué falta por comprobar.

## 3. El consejo vuelve a votar

Los mismos 5 asesores de `02-consejo.md`, ahora con todos los datos. Cada uno da nota, voto y qué le ha hecho cambiar o mantenerse, con una cifra. Añade la ronda a `consejo.json` como `"ronda_2"`, con el mismo formato que la primera.

## 4. Escribe `proyectos/<slug>/11-veredicto.md`

```markdown
---
fase: veredicto
proyecto: <slug>
fecha: <AAAA-MM-DD>
nota: <nota global>
semaforo: <verde, amarillo o rojo>
veredicto: "ADELANTE CON CAMBIOS"
bloqueantes:
  - "<los que siguen sin resolver>"
resumen: "<el veredicto en una frase>"
---
# Veredicto: <VEREDICTO> (<nota>/5)

<2-3 frases: qué es, si funciona y la condición clave.>

## Lo que te lo cierra (tal como está planteado)

1. **<Problema>**: <cifra o hecho, y su fuente>.

## Cómo abrirlo

1. **<Cambio>**: <qué hacer, cuánto cuesta o ahorra y qué resuelve>.

## Los números que importan

| Indicador | Valor |
|---|---|
| Inversión inicial | ... |
| Te faltan (con colchón) | ... |
| Punto de equilibrio | ... al día |
| Primer mes con beneficio | ... |
| Compra realista / repetición [SIMULADO] | ... |
| Mercado simulado: personas y compradores en 12 meses [SIMULADO] | ... |
| Qué es probable (simulaciones con algún mes con beneficio) | ... |
| Cuentas con fundamento | X de Y cifras con fuente |
| Precio principal y margen | ... |

## El consejo vuelve a votar

| Asesor | 1.ª ronda | 2.ª ronda | Por qué |
|---|---|---|---|

## Nota por fase

| Fase | Nota | Semáforo | Clave |
|---|---|---|---|

## Plan de los próximos 30 días

- [ ] Esta semana: ...

## Lo que todavía no está demostrado

<De qué supuestos o simulaciones depende todo y cómo comprobarlos: las cifras sin fuente de "De dónde sale cada número" y las fuentes antiguas. Recuerda que los clientes son simulados y que el mercado simulado se apoya en ellos.>

## Ajustes del veredicto

<Correcciones hechas al revisar, o "Ninguno".>

## Documentos

[Idea](01-idea.md) · [Consejo](02-consejo.md) · [Competencia](03-competencia.md) · [Clientes](04-clientes.md) · [Precio](05-precio.md) · [Marca](06-marca.md) · [Marketing](07-marketing.md) · [Operaciones](08-operaciones.md) · [Finanzas](09-finanzas.md) · [Lanzamiento](10-lanzamiento.md)
```

Quita el enlace de cualquier fase que no esté hecha.

## 5. Termina

1. Ejecuta `node herramientas/proyecto.mjs estado <slug>` y corrige los avisos.
2. Ejecuta `node herramientas/proyecto.mjs indice` para actualizar el ranking de proyectos y el panel visual.
3. Responde con el veredicto y la nota, los 3 problemas que lo cierran, los 3 cambios para abrirlo y el primer paso para esta semana. Termina diciendo que lo tiene todo en el panel: `panel.html` (o `/panel` para abrirlo).
