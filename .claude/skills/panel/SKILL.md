---
name: panel
description: Abre el panel visual con todos los proyectos (nota, veredicto, cifras clave, gráficos de caja, clientes, consejo y precio, e informes de cada fase). Úsala cuando el usuario quiera ver el panel, el dashboard, sus proyectos de forma visual o "enséñame cómo va".
argument-hint: "[proyecto]"
allowed-tools: Bash(node herramientas/panel.mjs *) Bash(open panel.html) Bash(node herramientas/proyecto.mjs *)
---

# Panel visual

Argumentos: $ARGUMENTS

1. Ejecuta `node herramientas/panel.mjs`. Regenera `panel.html`, en la raíz de esta carpeta, con todos los proyectos.
2. Ábrelo en el navegador. En Mac: `open panel.html`. En Windows o Linux, dile al usuario que haga doble clic en `panel.html`.
3. Si el argumento nombra un proyecto, dile que lo encuentra en la lista de la izquierda del panel.
4. Responde en 1-2 líneas: cuántos proyectos hay y cuál va mejor según la nota. No cambies ningún archivo de fase.

El panel se actualiza solo cada vez que termina una fase (lo hace `node herramientas/proyecto.mjs estado`). No necesita internet ni servidor: es un único archivo que se abre en el navegador.
