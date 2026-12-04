---
name: validar
description: Valida una idea de negocio de principio a fin. Ejecuta las 11 fases en orden (idea, consejo, espía de competencia, clientes simulados, precio, marca, marketing, operaciones, finanzas, lanzamiento y veredicto) y deja un plan con nota y veredicto. Úsala cuando el usuario quiera validar, probar, simular o analizar una idea de negocio completa, o retomar una validación a medias.
argument-hint: "[idea, archivo .md o nombre de un proyecto] [rapido]"
allowed-tools: WebSearch WebFetch Bash(node herramientas/proyecto.mjs *) Bash(node herramientas/clientes.mjs *) Bash(node herramientas/mercado.mjs *) Bash(node herramientas/finanzas.mjs *) Bash(open panel.html)
---

# Validar una idea completa

Petición: $ARGUMENTS

Lleva la idea por las 11 fases sin parar entre ellas, salvo para las preguntas de la ficha. La gracia está en verlo todo junto: aunque una fase encuentre un bloqueante, sigue; el veredicto decide qué hacer con él. Solo para si la idea es ilegal o claramente imposible, y explícalo.

## 1. Entiende la petición

- Si incluye `rapido` o `rápido`: **modo rápido** (30 entrevistas simuladas, un mercado de 100.000 personas simuladas y pocas búsquedas web). Si no, **modo completo** (100 entrevistas y 500.000 personas).
- Si nombra un proyecto que ya existe (compruébalo con `node herramientas/proyecto.mjs estado <nombre>`): **retómalo** desde la primera fase pendiente. No rehagas fases hechas salvo que el usuario lo pida.
- Si el proyecto ya tiene veredicto y el usuario cuenta cambios ("he bajado el precio", "ahora será online"...): es una **revalidación**. Sigue "Revalidar con cambios" de `CLAUDE.md` (`node herramientas/proyecto.mjs version ...`) y rehaz solo las fases que lista, en orden, sin parar entre ellas.
- Si es la ruta de un archivo (por ejemplo `ejemplos/croqueteria-lavapies.md`): léelo; es la descripción de la idea.
- Si es texto: es una idea nueva.
- Si está vacía: pregunta "¿Cuál es la idea?" y espera.

## 2. Prepara el seguimiento

Si tienes herramienta de tareas, crea una lista con las 11 fases para que el usuario vea el avance, y márcalas según terminen.

## 3. Fase 1: la ficha (aquí sí se pregunta)

Sigue `.claude/skills/idea/SKILL.md` tú mismo, en esta conversación. Si faltan datos clave (también si es físico, online o mixto), haz todas las preguntas en un solo mensaje y espera la respuesta. Si el usuario dice "sin preguntas" o "decide tú", sigue con supuestos marcados `[SUPUESTO]`.

A partir de aquí, todo va seguido sin pedir confirmación.

## 4. Fases 2 a 10

Invoca cada skill con la herramienta Skill, en este orden y con estos argumentos (`<slug>` es el del proyecto):

| Orden | Skill | Argumentos (modo completo) | Modo rápido |
|---|---|---|---|
| 2 | consejo | `<slug>` | igual |
| 3 | espia | `<slug>` | `<slug> rapido` |
| 4 | clientes | `<slug> 100` | `<slug> 30 rapido` |
| 5 | precio | `<slug>` | igual |
| 6 | marca | `<slug>` | `<slug> rapido` |
| 7 | marketing | `<slug>` | `<slug> rapido` |
| 8 | operaciones | `<slug>` | `<slug> rapido` |
| 9 | finanzas | `<slug>` | `<slug> rapido` |
| 10 | lanzamiento | `<slug>` | igual |

Si no puedes invocar una skill, lee su `.claude/skills/<skill>/SKILL.md` y síguelo tú.

Después de cada fase, ejecuta `node herramientas/proyecto.mjs estado <slug>`: comprueba que el archivo existe y corrige los avisos de formato si los hay. Luego escribe al usuario una sola línea, por ejemplo: `✔ Competencia 2,8/5: 14 rivales a menos de 1 km y el nombre ya lo usa otra croquetería.`

Si una fase falla, repítela una vez. Si vuelve a fallar, sigue con la siguiente y anótalo para el veredicto.

## 5. Fase 11: el veredicto

Sigue `.claude/skills/veredicto/SKILL.md` en esta conversación.

## 6. Respuesta final

Sin repetir el informe entero:

**Veredicto: <VEREDICTO> (<nota>/5)**, con una frase que diga por qué.
- **Lo que te lo cierra**: los 3 problemas principales, con su cifra.
- **Cómo abrirlo**: los 3 cambios clave.
- **Primer paso** para esta semana.

Termina con la ruta del plan completo (`proyectos/<slug>/11-veredicto.md`) y con el panel visual: ejecuta `open panel.html` en Mac (en otros sistemas, dile que lo abra con doble clic). Recuerda en una línea que los clientes son simulados y hay que comprobarlo con gente real.
