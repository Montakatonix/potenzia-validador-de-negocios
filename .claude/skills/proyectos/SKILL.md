---
name: proyectos
description: Muestra el ranking de todas las ideas de negocio validadas (nota, veredicto, fases hechas y bloqueantes) y compara proyectos entre sí. Úsala cuando el usuario pregunte por sus proyectos o ideas, cuál es mejor, en qué punto está cada una, o quiera comparar dos.
argument-hint: "[proyecto] [otro proyecto]"
allowed-tools: Bash(node herramientas/proyecto.mjs *)
---

# Mis proyectos

Argumentos: $ARGUMENTS

1. Ejecuta `node herramientas/proyecto.mjs indice`. Actualiza `proyectos/README.md` y muestra el ranking.
2. **Sin argumentos**: enseña la tabla y comenta en 2-4 líneas cuál está más cerca de poder probarse en la realidad, cuáles tienen fases pendientes (con el comando para seguir) y si alguna lleva tiempo parada.
3. **Con un proyecto**: ejecuta `node herramientas/proyecto.mjs estado <proyecto>` y resume dónde está y qué falta.
4. **Con dos o más**: compáralos en una tabla (nota, veredicto, inversión, lo que falta, punto de equilibrio, compra realista, bloqueantes y tiempo hasta abrir) leyendo sus `11-veredicto.md`, `finanzas-resultados.json` y `clientes/resultados.json`. Di en 3 líneas cuál harías primero y por qué.

Recuerda que lo mismo, con gráficos, está en el panel visual (`/panel` o `panel.html`). Desde aquí no cambies ningún archivo de fase.
