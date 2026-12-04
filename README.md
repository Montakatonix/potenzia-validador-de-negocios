# Validador de negocios

Tu propia versión de "Founder": una empresa entera dentro de Claude para probar una idea de negocio, física u online, antes de gastarte un euro. Un consejo que la vota, un espía que mira a la competencia, el mercado real medido con fuentes oficiales, 100 entrevistas simuladas, alguien que pone el precio, marca, marketing, operaciones, un financiero que simula a todo el mercado (de 100.000 a 500.000 personas) y hace las cuentas con una calculadora de verdad, cada cifra con su fuente, un plan de lanzamiento y, al final, un veredicto con lo que te lo cierra y cómo abrirlo. Todo se ve en un panel visual (`panel.html`).

## La forma más fácil: desde el chat de Claude

No hace falta instalar nada. Tienes dos caminos, y los dos acaban en tu **Panel de proyectos**, una página privada en Claude que se abre desde cualquier dispositivo:

- **La oficina del panel**: abres el panel, escribes la idea, eliges si es un negocio físico, online o mixto (o dejas que lo decida recepción) y ves a los 11 departamentos trabajarla en directo (quién recibe qué, qué busca cada uno en internet, qué escribe y cómo queda). Usa tu cuenta de Claude y, para buscar en la web, el conector gratuito **Parallel Search** (en los conectores de tu cuenta de Claude; no necesita clave). Espionaje, clientes, precios, marca, marketing, operaciones y finanzas buscan con el año en curso, leen páginas reales y citan cada dato con su enlace y su fecha; si un enlace no salió de esas búsquedas, la oficina lo marca *(enlace no comprobado)*, y si tiene más de 2 años, *(fuente de AAAA: puede estar desactualizada)*. Si la competencia no queda respaldada por al menos 3 fuentes actuales, la normativa por 2 o las cuentas no tienen fundamento, el veredicto no pasa de VALIDAR PRIMERO. Sin el conector también funciona, pero todo eso queda [POR VERIFICAR].
- **El chat**: escribe «Valida esta idea: …» o «verifica en la web el proyecto X». Claude hace las fases con búsquedas reales, sigue `CHAT.md` y descarga este mismo kit (`kit.json`) desde el panel.

Lo de abajo es para usarlo en tu ordenador con Claude Code, si algún día lo prefieres.

## Antes de empezar

1. Deja esta carpeta en el Escritorio, con el nombre `proyecto para validar negocios`. Dentro hay una carpeta oculta, `.claude`, que es donde viven las skills: si la mueves, mueve la carpeta entera, no su contenido (en el Finder, Cmd + Mayús + . enseña las carpetas ocultas).
2. Comprueba que tienes Node 18 o superior: `node --version`.

## Opción A: Visual Studio Code

1. **Instala la extensión.** En VS Code pulsa Cmd + Mayús + X, busca **Claude Code** (de Anthropic) y dale a **Install**. Necesitas VS Code 1.94 o superior y tu cuenta de Claude de pago.
2. **Abre la carpeta.** Archivo → Abrir carpeta… → `Escritorio/proyecto para validar negocios`. Si VS Code pregunta si confías en los autores de la carpeta, di que sí: en modo restringido la extensión no funciona.
3. **Abre Claude Code.** Haz clic en el icono de la chispa (✻): arriba a la derecha del editor cuando tienes un archivo abierto (abre este README), o en la barra lateral izquierda. También con Cmd + Mayús + P → "Claude Code: Open in New Tab". La primera vez te pide iniciar sesión.
4. **Elige el modo de permisos.** Debajo del cuadro de texto: **Auto** o **Edit automatically** para que no te pregunte a cada paso; **Manual** si quieres aprobar cada cosa.
5. **Lánzalo.** Escribe `/validar ejemplos/croqueteria-lavapies.md rapido`. Al escribir `/` verás todas las skills.
6. **Mira el panel.** Al acabar se abre `panel.html` en el navegador. Si no, escribe `/panel`, o haz clic derecho en `panel.html` → Mostrar en Finder (Reveal in Finder) y ábrelo con doble clic.

La extensión trae su propio Claude Code. Si además quieres usar el comando `claude` en la terminal, instala Claude Code aparte (no hace falta para nada de esto).

## Opción B: Terminal

```
cd ~/Desktop/"proyecto para validar negocios"
claude
```

La primera vez te preguntará si confías en la carpeta: di que sí. Así se activan los permisos de `.claude/settings.json` (buscar en la web, ejecutar las herramientas de cálculo, abrir el panel y escribir dentro de `proyectos/`).

## Uso

Todo de una vez:

```
/validar Quiero montar una croquetería pequeña en Lavapiés, cajas de 12 a 18 euros
```

- Más rápido y gastando menos uso: añade `rapido` (30 clientes y menos búsquedas).
- Retomar una validación a medias: `/validar croqueteria-en-lavapies`
- Ver el panel: `/panel`. Ver el ranking en texto: `/proyectos`

Por fases (el proyecto es opcional: si no lo pones, usa el último que tocaste):

| Comando | Qué hace |
|---|---|
| `/idea` | Crea la ficha de la idea y las hipótesis que hay que comprobar |
| `/consejo` | 5 asesores la votan: inversora, veterano del sector, clienta, operaciones y el competidor de enfrente |
| `/espia` | Competencia real y actual con búsquedas web (locales, webs, apps y marketplaces): rivales, precios, reseñas, quién te copia y si el nombre está cogido |
| `/clientes [n]` | Cuánta gente hay en tu mercado (con fuente oficial) y hasta 100 entrevistas simuladas: si comprarían, cada cuánto, a qué precio y por qué no |
| `/precio` | Escandallo, márgenes, rango de precio aceptable, gama de productos y oferta de lanzamiento |
| `/marca` | Posicionamiento, nombre comprobado (negocios, registro de marcas, dominio), eslogan y estilo |
| `/marketing` | Cliente ideal, canales con coste por cliente, apps de reparto o marketplaces, a cuánta gente llegas cada mes, plan de 4 semanas y presupuesto |
| `/operaciones` | Permisos y normativa del lugar, local u obra (o plataforma, envíos y obligaciones de vender online), equipo, personal, capacidad y plazos |
| `/finanzas` | Simula a todo el mercado y hace las cuentas mes a mes en 3 escenarios: cuánto te falta, punto de equilibrio, cuándo recuperas, qué es probable y de dónde sale cada número |
| `/lanzamiento` | La prueba real y barata antes de firmar nada, la cuenta atrás y los primeros 90 días |
| `/veredicto` | Revisa que todo cuadre, el consejo vuelve a votar y da la nota y el veredicto final |
| `/panel` | Abre el panel visual con todos tus proyectos |
| `/proyectos` | Ranking y comparación de tus ideas, en texto |

Cuando le des a Claude un dato nuevo (un local que has visto, un presupuesto real), lo apunta en `notas.md` del proyecto y lo usan todas las fases. Puedes repetir cualquier fase y después `/veredicto`.

## El panel

`panel.html` es un único archivo que se abre en el navegador, sin internet ni servidor. Se actualiza solo cada vez que termina una fase. Enseña:

- La lista de proyectos: primero los que tienen veredicto, después los que están en curso.
- **Lo primero de cada proyecto, sus números**: una tabla con lo que venderías, los clientes nuevos, lo que entra, lo que cuesta y lo que te queda, en el mes 12 y en los años 1 y 2; los gastos desglosados (lo que pagas una vez para empezar, cada mes y por cada venta) y el año 1 si el mercado va mal, normal o bien. Son las cuentas de la oficina, no cifras nuevas, y también van al principio de la validación descargada.
- De cada proyecto: veredicto y nota global, tipo de negocio, cifras clave (inversión, lo que te falta, punto de equilibrio, primer mes con beneficio, compra realista y repetición, en qué parte de las simulaciones sale bien), bloqueantes y siguiente paso.
- Gráficos: nota por fase, caja mes a mes en los tres escenarios, el mercado simulado (el embudo de cuánta gente se entera, compra y repite, y las ventas mes a mes con su horquilla), qué dicen los clientes por grupo, rango de precio aceptable, los votos del consejo antes y después, y los márgenes de cada producto. Cada gráfico tiene su tabla ("Ver tabla").
- "De dónde sale cada número": qué cifras de las cuentas tienen fuente y cuáles faltan.
- **Descargar validación (.md)**: todos los informes del proyecto en un solo archivo Markdown, con índice. En la tarjeta de informes, "Descargar este informe (.md)" baja solo el que estás leyendo.
- **Adjuntar el proyecto o los cambios en un archivo .md**: en la oficina («Adjuntar el proyecto (.md)») y en cada proyecto («Adjuntar archivo .md»), o arrastrándolo. No hay límite de tamaño: si es corto, todos los departamentos lo leen entero; si es largo, recepción lo lee entero por partes y pasa a cada departamento todo lo que le sirve. El original queda guardado en el proyecto (`entrada/documento.md` o `cambios/v<N>.md`) y se puede descargar desde la tabla de versiones.
- **Llevarla a 4,5 o más**: dentro de cada proyecto con veredicto, un taller con los mismos departamentos diseña la mejor versión: los que más nota pierden dicen qué les haría falta para un 4,5 y qué solo se cierra con pruebas reales; Espionaje busca en la web negocios que ya ganan dinero con cada alternativa; Dirección diseña tres caminos (arreglarla, hacerla pequeña y simple para que dé dinero pronto, o girarla) y la oficina hace sus cuentas; la oficina prueba cada camino con las mismas personas simuladas, el mismo mercado y la misma calculadora que ponen la nota, frente a lo de ahora; el consejo intenta tumbarlos y Dirección elige entre los que mejoran lo de ahora y dice hasta dónde llega sobre el papel. Si ningún camino mejora, no se revalida nada. Si alguno mejora, la oficina lo revalida entero, hasta 3 rondas. Por defecto se hace en un proyecto nuevo (copia enlazada al original, que no se toca), así se pueden probar varias opciones. La nota la ponen los departamentos, no el plan. Todo queda en el informe «Plan de mejora».
- **Comprobación de cifras**: antes de las cuentas, Finanzas busca en la web, una a una, las cifras sin fuente actual y comprobada, y la oficina comprueba en código que la frase o el número que cita están de verdad en lo que se leyó de esa página. Lo que no aparece queda [POR VERIFICAR], con a quién pedirlo, y el proyecto te deja escribir los datos reales para revalidar. Está en el informe «Comprobación de cifras».
- **Cambios y revalidación**: dentro de cada proyecto validado, escribes qué has cambiado (precio, local, público, canal, equipo...) o adjuntas un .md, y pulsas "Revalidar con estos cambios". La versión actual queda guardada, recepción decide qué departamentos rehacen su trabajo (y los que dependen de ellos), el resto se queda igual para comparar en igualdad, y la sala de clientes vuelve a preguntar a las mismas personas con la oferta nueva. Después, una tabla compara todas las versiones (nota, veredicto, cuentas, compra realista, bloqueantes y la nota de cada fase) y en "Informes" puedes leer los de cualquier versión. Desde el chat: «revalida X con estos cambios: …».
- Todos los informes de cada fase, para leerlos ahí mismo.
- Tema claro u oscuro (botón arriba a la derecha).

## Qué te deja

```
panel.html                   el panel visual (se regenera solo)
proyectos/
  README.md                  ranking de todas tus ideas
  croqueteria-en-lavapies/
    01-idea.md ... 11-veredicto.md   un informe por fase
    notas.md                 datos que vas aportando
    consejo.json             votos del consejo (1.ª y 2.ª ronda)
    clientes/                el mercado real (poblacion.json), segmentos, personas, respuestas y resultados
    precio.json  marketing.json  operaciones.json
    mercado.md / .json       el mercado simulado (de 100.000 a 500.000 personas)
    finanzas-supuestos.json  finanzas-resultados.md / .json
    proyecto.json            resumen del proyecto (lo regeneran las herramientas)
```

## Cómo leer el resultado

- **Nota de 0 a 5** en cada fase y una global ponderada: clientes y finanzas cuentan un 20 % cada una, operaciones un 15 %, consejo, competencia, precio y marketing un 10 %, y marca un 5 %.
- **Semáforo**: verde (3,5 o más), amarillo (2,5 a 3,4) y rojo (menos de 2,5).
- **Bloqueantes**: lo que impide abrir tal como está planteado (un permiso, un nombre cogido, un dinero que no llega).
- **Veredicto**: ADELANTE · ADELANTE CON CAMBIOS · VALIDAR PRIMERO (no gastes el dinero grande hasta superar la prueba) · NO. Mientras falten fases, el proyecto aparece "en curso".

## Lo que tienes que saber

- **Los clientes son simulados y tienden a decir que sí.** La herramienta descuenta ese optimismo (cuenta el 75 % de los "seguro que sí", el 25 % de los "probablemente sí", etc., y aplica ×0,7 por ser simulados), pero es una hipótesis: compruébala con gente real (cada informe de clientes trae cómo).
- **El mercado simulado reproduce a toda la gente del mercado real** (de 100.000 a 500.000 personas, mes a mes): cuántas se enteran con tu marketing, cuántas compran y cuántas repiten o lo dejan, repetido 30-40 veces para ver la horquilla. Las personas del mercado se comportan como las entrevistadas de su grupo, así que hereda su sesgo: más personas dan porcentajes más estables, no más reales. Lo que la hace real son la población con fuente oficial y el alcance calculado con datos.
- **Cada número de las cuentas dice de dónde sale** (una web con su fecha, un dato tuyo, un cálculo o una decisión tuya). Si faltan fuentes para lo importante, el informe lo dice y el veredicto no pasa de VALIDAR PRIMERO.
- Lo que sale de la web se busca con el año en curso y lo de hace más de 2 años se marca como posiblemente desactualizado y no cuenta como prueba (las normas de webs oficiales sí). Aun así, las normas y los permisos, confírmalos con el ayuntamiento o un gestor.
- Un enlace marcado *(enlace no comprobado)* no lo ha visto nadie de la oficina: no te fíes de lo que dice al lado hasta abrirlo tú.
- Las cuentas no incluyen impuestos sobre el beneficio ni intereses en el resultado (las cuotas de préstamos sí restan de la caja).
- Una validación completa hace muchas búsquedas y entrevista a 100 personas simuladas: gasta bastante uso de tu plan. Con `rapido`, mucho menos. La simulación del mercado entero no gasta uso: la hace la calculadora en un par de segundos.
- No sustituye a un gestor, un abogado ni un asesor financiero.

## Herramientas (Node, sin dependencias)

```
node herramientas/proyecto.mjs nuevo "Nombre" | ultimo | estado [slug] [--json] | nota [slug] | indice
node herramientas/proyecto.mjs version <slug> --cambios "..." [--archivo cambios.md] --rehacer precio,marketing [--mercado-cambia]
node herramientas/proyecto.mjs copia <slug> [--nombre "..."]     (copia para mejorarlo sin tocar el original)
node herramientas/proyecto.mjs prueba <slug> --caminos caminos.json   (prueba los caminos del plan de mejora con los simuladores)
node herramientas/clientes.mjs muestra <slug> --n 100 | analizar <slug> | precio <slug> --coste 3.4 --iva 0.10
node herramientas/mercado.mjs <slug> [--modo rapido] [--personas 500000] [--iteraciones 40]
node herramientas/finanzas.mjs <slug> | plantilla
node herramientas/panel.mjs [nube <ruta.html>]
node herramientas/nube.mjs exportar <slug> | confirmar <slug> | importar <dir> --texto <archivo> | resumen <dir> | borrar <slug> --texto <archivo>
```

`nube.mjs` sincroniza los proyectos con el panel publicado en Claude (lo usa Claude desde el chat; ver `CHAT.md`). Los cálculos están en `herramientas/nucleo/` (sin Node, los comparten la terminal y el panel) y la oficina del panel en `herramientas/oficina/`.

## Personalizar

- Reglas comunes, formato y escala de notas: `CLAUDE.md`.
- Pesos de cada fase en la nota: `FASES` en `herramientas/nucleo/util.mjs`.
- Corrección del optimismo de los clientes: `PESO_COMPRA` y `FACTOR_SIMULACION` en `herramientas/nucleo/clientes.mjs`.
- El mercado simulado (personas, vueltas, compras al mes, abandono por defecto): `herramientas/nucleo/mercado.mjs`.
- Cuándo tienen fundamento las cuentas (80 % del dinero con fuente) y cuándo es antigua una fuente (24 meses): `MINIMO_FUNDADO` y `MESES_ANTIGUA` en `herramientas/nucleo/fundamentos.mjs`.
- Los asesores del consejo: `.claude/skills/consejo/SKILL.md`.
- El aspecto del panel: `herramientas/plantilla-panel.html`.
- Lo que hace cada departamento de la oficina del panel: `herramientas/oficina/fases.mjs`.
- Permisos automáticos: `.claude/settings.json` (quita `WebFetch` si prefieres aprobar cada página).

## Para la app web

Todo está pensado para que una app lo lea sin tocarlo:

- Cada proyecto es una carpeta con `proyecto.json` (resumen), un `.md` por fase con un bloque de datos al principio (fase, nota, semáforo, bloqueantes, resumen) y los JSON de datos.
- `node herramientas/proyecto.mjs estado <slug> --json` devuelve el estado completo en JSON.
- El panel ya resuelve cómo enseñar cada dato: sirve de maqueta para la app.
- Las skills se pueden ejecutar desde un servidor con el Claude Agent SDK cargando la configuración de esta carpeta, así la app usa exactamente las mismas fases.

## Si algo falla

- **No aparecen los comandos** (`/validar`...): abre Claude Code dentro de esta carpeta y comprueba que existe `.claude/skills`.
- **La extensión de VS Code no responde**: comprueba que confiaste en la carpeta (sin modo restringido) o recarga con Cmd + Mayús + P → "Developer: Reload Window".
- **`node: command not found`**: instala Node desde nodejs.org.
- **Te pide permiso a cada paso**: cambia el modo de permisos debajo del cuadro de texto (VS Code) o acepta la confianza en la carpeta (Terminal).
- **macOS pide permiso para acceder al Escritorio**: acéptalo.
- **El panel no cambia**: recarga la página del navegador o ejecuta `/panel`.
