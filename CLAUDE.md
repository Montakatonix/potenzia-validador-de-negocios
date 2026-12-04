# Validador de negocios

Esta carpeta sirve para probar ideas de negocio antes de gastar dinero. Cada idea pasa por 11 fases (skills) y acaba con una nota de 0 a 5 y un veredicto. Todo se guarda en `proyectos/<slug>/`.

Si trabajas desde el chat de Claude (no desde Claude Code), sigue además `CHAT.md`: ahí está cómo ejecutar las fases sin skills instaladas y cómo guardar cada proyecto en el panel publicado.

## Las fases

| # | Skill | Escribe | Qué hace |
|---|---|---|---|
| 1 | `/idea` | `01-idea.md` | Ficha de la idea e hipótesis clave |
| 2 | `/consejo` | `02-consejo.md`, `consejo.json` | 5 asesores votan la idea |
| 3 | `/espia` | `03-competencia.md` | Competencia real, precios y nombre (web) |
| 4 | `/clientes` | `04-clientes.md`, `clientes/` | El mercado real (cuánta gente hay, con fuente) y hasta 100 entrevistas simuladas |
| 5 | `/precio` | `05-precio.md`, `precio.json` | Precio, márgenes y oferta |
| 6 | `/marca` | `06-marca.md` | Posicionamiento, nombre y estilo |
| 7 | `/marketing` | `07-marketing.md`, `marketing.json` | Primeros clientes, canales y presupuesto |
| 8 | `/operaciones` | `08-operaciones.md`, `operaciones.json` | Permisos, local, equipo e inversión |
| 9 | `/finanzas` | `09-finanzas.md`, `mercado.md`, `finanzas-*.json` | Simula el mercado entero (de 100.000 a 500.000 personas) y hace las cuentas, cada cifra con su fuente |
| 10 | `/lanzamiento` | `10-lanzamiento.md` | Prueba real barata y plan de apertura |
| 11 | `/veredicto` | `11-veredicto.md` | Plan final, nota y veredicto |

`/validar` las ejecuta todas seguidas. `/proyectos` muestra el ranking de todas las ideas y `/panel` abre el panel visual (`panel.html`), que se regenera solo cada vez que se ejecuta `node herramientas/proyecto.mjs estado`.

## Reglas para todas las fases

1. **Busca por qué no funcionaría.** El objetivo es encontrar el problema antes de que cueste dinero. No animes por animar ni suavices las malas noticias; di también qué lo arreglaría.
2. **Marca el origen de cada dato.** Dato real: enlace a la fuente. Estimación tuya: `[SUPUESTO]`. Resultado de una simulación: `[SIMULADO]`. Nunca inventes negocios, personas, precios, reseñas ni normas reales: si no lo encuentras, dilo y déjalo como pendiente.
3. **Cada número de las cuentas lleva su `fuente`.** En los JSON de datos (`clientes/poblacion.json`, `precio.json`, `marketing.json`, `operaciones.json`, `finanzas-supuestos.json`), cada cifra dice de dónde sale: un enlace con la fecha del dato, `usuario: ...` (lo dijo el usuario o está en `notas.md`), `cálculo: ...` (la fórmula, con los enlaces de sus datos), `decisión: ...` (algo que elige el usuario, como su sueldo) o `[SUPUESTO] ...`. Si la población o el alcance del marketing no tienen fuente, o menos del 80 % del dinero de inversión, costes fijos, coste por unidad y comisiones la tiene, las cuentas **no tienen fundamento** y el veredicto no puede pasar de VALIDAR PRIMERO. **Antes de las cuentas, comprueba una a una** las cifras sin fuente actual y comprobada: búscala, ábrela y copia la frase de la página que la dice, tal cual y en su idioma, con la URL y la fecha. Si la frase o su número no están en lo que has leído de esa página, la cifra no vale: queda `[POR VERIFICAR]`, con a quién pedirla (un presupuesto, una tarifa). Nunca pongas una cifra a ojo con un enlace de verdad al lado.
4. **Datos actuales.** Busca con el año en curso ("alquiler local Lavapiés 2026") y escribe la fecha del dato junto a cada enlace: `[Idealista](https://...) (2026-10)`. Precios, alquileres, comisiones, competidores y reseñas de hace más de 2 años no valen como prueba: márcalos `*(fuente de 2023: puede estar desactualizada)*` y busca una más reciente. Las leyes y los datos de webs oficiales (boletines, ayuntamientos, estadística) valen mientras sigan en vigor.
5. **Las cuentas las hace el código.** Usa `node herramientas/...`; no calcules de cabeza nada que vaya a un informe. Las ventas salen del mercado simulado (`node herramientas/mercado.mjs`), no de una cifra a ojo.
6. **Adapta todo al lugar y al tipo de negocio**: país, ciudad, moneda, impuestos y normativa, con la fuente oficial (ayuntamiento, agencia tributaria, registro de marcas...). El tipo está en el bloque inicial de `01-idea.md`: **físico** (local, puesto o servicio en persona), **online** (sin tienda física: web, app, marketplace, redes) o **mixto**. Online no hay local ni licencia de apertura, pero sí plataforma, envíos, devoluciones, protección de datos, IVA de las ventas a distancia y un mercado que puede ser de varios países.
7. **Lee antes de escribir**: `01-idea.md`, `notas.md`, `entrada/documento.md` si existe (el proyecto que pasó el usuario, entero; si es muy largo, también `entrada/lectura.md`) y las fases anteriores. Si falta una fase anterior, sigue con supuestos y avísalo; no te pares.
8. **Datos nuevos del usuario** (un precio real, un local que ha visto, un cambio de plan): apúntalos con fecha en `proyectos/<slug>/notas.md`, así los usan todas las fases.
9. **No es asesoría profesional.** Señala lo que debe confirmar un gestor, un abogado o el ayuntamiento.
10. **Escribe solo dentro de `proyectos/<slug>/`.** Español claro, frases cortas, cifras con unidad y moneda.
11. **Ejecuta los comandos desde esta carpeta y tal cual**: `node herramientas/proyecto.mjs ...` (sin `cd` delante ni rutas absolutas), así no piden permiso.
12. **Lo que pasa el usuario no se recorta.** Si adjunta un archivo (.md, .txt) con la idea o con los cambios, no lo resumas ni lo cortes: guárdalo entero con `--archivo` (en `nuevo` o en `version`) y léelo entero antes de cada fase (si es muy largo, por partes). Sus decisiones mandan: si dice que no se pagará sueldo, su sueldo en las cuentas es 0 y lo que quiere ganar es un objetivo, no un coste.

## Formato de cada fase

Cada archivo de fase empieza con este bloque. Lo leen las herramientas y la futura app, así que respeta los nombres y pon cada valor en una sola línea:

```yaml
---
fase: competencia                 # idea, consejo, competencia, clientes, precio, marca, marketing, operaciones, finanzas, lanzamiento o veredicto
proyecto: croqueteria-en-lavapies
fecha: 2026-11-26
nota: 3.2                         # de 0 a 5, con un decimal (la ficha de idea no lleva nota)
semaforo: amarillo                # verde (3,5 o más) · amarillo (2,5 a 3,4) · rojo (menos de 2,5)
bloqueantes:                      # lo que impide abrir tal como está planteado; [] si no hay
  - "El nombre ya lo usa una croquetería de Chamberí"
resumen: "La conclusión en una frase."
---
```

La ficha de la idea (`01-idea.md`) lleva además `tipo: fisico` (o `online`, `mixto`), `modelo: venta` (o `suscripcion`) y `mercado: "<la zona o los países donde vende>"`.

Después: `# Título`, la conclusión en 2-3 frases, el contenido y, al final, `## Fuentes` con enlaces y la fecha de cada dato.

**Escala de notas**: 5 excelente · 4 bueno, con riesgos manejables · 3 dudoso, depende de cambios · 2 débil, con problemas serios · 1 muy malo · 0 inviable o ilegal.

**Bloqueante** es algo que impide abrir tal como está planteado: un permiso imposible, un nombre registrado por otro del sector, un dinero que no llega. Un riesgo normal no es un bloqueante.

## Revalidar con cambios

Cuando el usuario cambia algo después de una validación (precio, local, público, canal...), no se empieza de cero: `node herramientas/proyecto.mjs version <slug> --cambios "..." [--archivo cambios.md] --rehacer <fases>` guarda la versión actual en `versiones/v<N>/`, apunta los cambios en `notas.md` (enteros, sin límite, en `cambios/v<N+1>.md` y sus partes `-parte-2.md`...) y borra lo que hay que rehacer (con lo que arrastra). Si `versiones.json` tiene una versión en marcha, cada fase que rehagas lee su informe anterior en `versiones/v<N>/` y termina, antes de "## Fuentes", con "## Qué cambia respecto a la versión <N>": lo que mejora, lo que empeora y lo que sigue igual, con cifras. El panel compara las versiones.

## Llevarla a 4,5 o más (plan de mejora)

Cuando el usuario pide la mejor versión de un proyecto con veredicto («llévala a 4,5», «cómo la mejoro»), trabaja como un taller de consultoría, con el mismo rigor que la validación. La regla de oro: **solo se revalida un camino que, probado con los mismos simuladores que ponen la nota, deje el negocio mejor que ahora**. Si ninguno lo hace, el proyecto no se toca.

1. **El motor del negocio**: antes de nada, mira con las cifras de ahora qué limita: a cuánta gente llega (`mercado.json`), cuántos compran y repiten, a qué precio, cuánto deja cada venta (`finanzas-resultados.json`) y cuántas ventas harían falta para cubrir los fijos y lo que quiere ganar el usuario. Ataca el factor que más limita.
2. **Los departamentos que más nota pierden** (por fase, (5 − nota) × peso; como mucho 5, sin el consejo): cada uno, con su informe delante, dice qué tendría que cumplirse para poner un 4,5 (condiciones medibles, con cifras), qué le baja la nota y de qué tipo es (**diseño**: se arregla cambiando el negocio; **prueba**: solo se cierra con algo real, como una carta de intención, una preventa cobrada o una respuesta por escrito de un organismo; **límite**: depende del usuario, como su dinero, su tiempo o su contrato), qué cambios la subirían y hasta dónde llegaría sin pruebas reales (su techo). Sus alternativas tienen que ser distintas de verdad (otro cliente, otro producto, otra forma de cobrar o de llegar a la gente), no el mismo negocio con otro precio.
3. **Espionaje busca en la web** negocios reales que ya ganan dinero con cada alternativa: quién lo hace, a qué precio, con qué costes y qué demanda se ve, cada dato con su enlace y su fecha. Lo que no exista de verdad no se elige sin decirlo.
4. **Tres caminos**: arreglar la idea; algo pequeño y simple, con poco coste fijo, que dé dinero pronto; y el giro que mejor aproveche lo que ya tiene el usuario (si pide un tipo, los tres de ese tipo). Cada uno en `caminos.json` (el formato del panel) con su **oferta** (producto, precio como en `precio.json` y contexto), su **público** («el mismo», «una parte» con los ids de los grupos de `clientes/segmentos.json`, u «otro», que no se puede probar con la muestra), las condiciones de los departamentos que cumple y las que no, los bloqueantes que quedan y sus cifras con fuente: coste por venta, comisión, todos los costes fijos (sin quitar seguros, altas ni licencias), inversión, marketing y alcance. Sin ventas: las pone la simulación.
5. **La prueba con los simuladores**: `node herramientas/proyecto.mjs prueba <slug> --caminos caminos.json`. La primera vez deja en `taller/entrevista-<id>.md` el encargo de la sala de clientes para cada camino (las mismas personas de la muestra ante su oferta): responde como dice y guárdalo en `taller/respuestas-<id>.jsonl`. La segunda, simula el mercado y hace las cuentas de cada camino frente a lo de ahora (con las mismas personas) y dice cuáles **mejoran lo de ahora**: más resultado en el año 1, sin que compren menos, con el precio dentro de lo que aceptan sus clientes y sin necesitar bastante más dinero. Un alcance sin fuente no cuenta: se usa el de ahora.
6. **El consejo intenta tumbar cada camino** (los mismos 5 asesores, con la prueba delante) y **Dirección elige solo entre los que mejoran lo de ahora**, por este orden: la prueba, lo que de verdad sube la nota (un bloqueante de tipo prueba no se cierra sobre el papel), lo que dice el consejo, los límites del usuario y lo pronto que entra dinero. Dice hasta dónde llega sobre el papel (el techo) y qué pruebas reales hacen falta para pasar de ahí, en orden, con coste y plazo.
7. Escríbelo en `mejora.md` (con la tabla de la prueba). **Si ningún camino mejora lo de ahora, no revalides**: explica por qué con las cifras de la prueba y qué haría falta. Si alguno mejora, revalídalo **en un proyecto nuevo, salvo que el usuario pida lo contrario**: `node herramientas/proyecto.mjs copia <slug> --nombre "<proyecto> · <camino>"` y, en la copia, `version --cambios` con los cambios del camino elegido (sin el resultado de la prueba: los departamentos puntúan sin saberlo). El original se queda como está, con su nota. Si no llega, otra ronda con lo aprendido, hasta 3; para antes si dos rondas seguidas no suben la nota, si el techo sobre el papel ya está por debajo de 4,5 (entonces lo que falta son pruebas reales: dilo) o si en una ronda ningún camino mejora lo de ahora. Las notas las ponen las fases al revalidar, con el mismo rigor y sin saber el objetivo: el plan no puntúa.

## Al terminar cada fase

Ejecuta `node herramientas/proyecto.mjs estado <slug>`, corrige los avisos de formato que salgan y responde en 3-5 líneas: nota, hallazgo principal, bloqueantes y siguiente paso.
