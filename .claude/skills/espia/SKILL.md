---
name: espia
description: Espía la competencia real de una idea de negocio con búsquedas web. Encuentra competidores directos e indirectos, sus precios y reseñas, quién la puede copiar y si el nombre ya está cogido. Úsala para analizar competencia, mercado, alternativas o precios de la competencia, o para volver a vigilar a los rivales de un proyecto.
argument-hint: "[proyecto] [rapido]"
context: fork
background: false
allowed-tools: WebSearch WebFetch Bash(node herramientas/proyecto.mjs *)
---

# Espía de la competencia

Argumentos: $ARGUMENTS

- La primera palabra es el proyecto. Si no hay, usa el que devuelva `node herramientas/proyecto.mjs ultimo`.
- Con `rapido`: como mucho 4 búsquedas y 3 páginas abiertas.

Trabajas solo con lo que hay en los archivos. Lee `CLAUDE.md` (reglas comunes) y, del proyecto, `01-idea.md` (tipo de negocio y mercado), `notas.md` y las fases ya hechas, sobre todo `02-consejo.md`, donde está lo que el consejo pidió comprobar.

El cliente no compara la idea con la nada: la compara con lo que ya hace hoy. Por eso hay que conocer esas alternativas con datos reales.

## 1. Busca

En el idioma del lugar y con el año en curso en las búsquedas de precios y novedades ("<producto> <ciudad> precio 2026"):

- **Competidores directos**: lo mismo, en la misma zona o canal. Si es físico, busca "<producto> <barrio o ciudad>", reseñas, directorios y apps de reparto. Si es online, las webs, apps y tiendas en marketplaces (Amazon, Etsy, Bol...) que venden lo mismo en esos países, con su precio, envío y devoluciones.
- **Competidores indirectos y sustitutos**: lo que hace hoy el cliente en su lugar (el bar con croquetas y caña, el congelado del súper, hacerlo en casa).
- **Referentes**: negocios parecidos en otras ciudades que funcionan o que cerraron, y por qué.
- **El nombre**: si la ficha trae nombre, busca `"<nombre>"` con el sector y la ciudad, y también en general. ¿Lo usa otro negocio parecido? ¿En la misma ciudad?
- **El mercado**: tendencias, datos del sector y noticias recientes del barrio o del sector.

Abre las páginas de las que saques precios o datos: un fragmento de búsqueda no es una fuente. Prioriza fuentes oficiales y las webs de los propios negocios.

No inventes competidores, precios, notas ni reseñas. Si un dato no aparece, escribe "no encontrado". Anota la fecha de cada dato (la de la página, la de la reseña más reciente). Comprueba que el negocio sigue abierto o la web sigue vendiendo: un precio o una reseña de hace más de 2 años no vale como prueba; márcalo `*(fuente de AAAA: puede estar desactualizada)*` y busca uno más reciente.

## 2. Analiza

- ¿Hay hueco o está saturado? ¿Qué no está cubriendo nadie?
- **Quién te puede copiar y cuánto le costaría**: el competidor más peligroso, qué tendría que hacer y en cuánto tiempo.
- **Cómo defenderte**: lo que es difícil de copiar (receta, ubicación, comunidad, marca, coste, rapidez).
- **Precios del mercado**: la horquilla de los productos comparables, para /precio.

## 3. Escribe `proyectos/<slug>/03-competencia.md`

Con el bloque inicial de `CLAUDE.md` y `fase: competencia`. Nota: 5 = hueco claro y difícil de copiar · 3 = hay competencia pero también un hueco defendible · 1 = saturado o te copian en una semana. Es bloqueante que el nombre lo use un negocio del mismo sector en el mismo mercado.

Secciones:

- Conclusión en 2-3 frases.
- **Competidores directos**: tabla con nombre (con enlace), dónde o por qué canal (web, app, marketplace o local), qué venden, precio (y envío y devoluciones, si es online), valoración (nota y número de reseñas, si aparecen), fecha del dato, punto fuerte y punto débil.
- **Alternativas del cliente**: tabla con la alternativa, su precio aproximado y por qué la eligen.
- **Dónde te colocas**: más barato o más caro, más o menos especializado, y el hueco que ocupas.
- **Quién te copia y cómo defenderte.**
- **El nombre**: lo encontrado y si hay conflicto.
- **Precios de referencia** para /precio.
- **Qué vigilar**: 3-5 señales (aperturas cerca, cambios de precio, formatos nuevos) y cuándo repetir /espia.
- **Fuentes**: enlaces con la fecha del dato. Hacen falta al menos 3 fuentes distintas y actuales: si no, el veredicto no podrá pasar de VALIDAR PRIMERO.

Si el archivo ya existía, esto es una revisión: añade al final `## Actualización <fecha>` con lo que ha cambiado, en vez de reescribirlo todo, y actualiza el bloque inicial.

## 4. Termina

Ejecuta `node herramientas/proyecto.mjs estado <slug>` y corrige los avisos de formato. Tu respuesta final la lee quien te llamó: un resumen de 3-5 líneas con la nota, el número de competidores directos, el precio de mercado, si el nombre está libre, el mayor riesgo de copia y el siguiente paso (`/clientes <slug>`).
