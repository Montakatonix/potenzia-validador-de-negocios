# Validar desde el chat de Claude

Guía para usar este kit desde el chat, sin depender de las skills instaladas localmente.

## Idea general

- Cada proyecto vive en `proyectos/<slug>/`.
- El panel visual se regenera con `node herramientas/panel.mjs`.
- Las fases escriben sus informes en archivos Markdown y JSON dentro de cada proyecto.

## Flujo básico

1. Lee `README.md`.
2. Crea o retoma un proyecto.
3. Ejecuta las fases necesarias.
4. Revisa el panel y corrige lo que haga falta.

## Comandos útiles

- `node herramientas/proyecto.mjs nuevo "Nombre"`
- `node herramientas/proyecto.mjs estado <slug>`
- `node herramientas/proyecto.mjs version <slug> ...`
- `node herramientas/proyecto.mjs copia <slug> --nombre "Nuevo nombre"`
- `node herramientas/proyecto.mjs prueba <slug> --caminos caminos.json`
- `node herramientas/panel.mjs`
- `node herramientas/nube.mjs exportar <slug>`

## Notas

- No guardes secretos en el repositorio.
- Adapta este kit a tu propio flujo de trabajo y a tu propio panel.
- Si vas a compartirlo, revisa antes los archivos de configuración y las notas internas.
