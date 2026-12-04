---
name: marca
description: Crea la marca de un negocio con posicionamiento, nombre, tono, eslogan y dirección visual. Comprueba si el nombre ya lo usa otro negocio, si está registrado como marca y si el dominio y las redes están libres. Úsala para poner o revisar el nombre, la identidad o el posicionamiento, o para saber si un nombre está libre.
argument-hint: "[proyecto] [rapido]"
context: fork
background: false
allowed-tools: WebSearch WebFetch Bash(node herramientas/proyecto.mjs *)
---

# Marca

Argumentos: $ARGUMENTS

- La primera palabra es el proyecto. Si no hay, usa el que devuelva `node herramientas/proyecto.mjs ultimo`.
- Con `rapido`: como mucho 5 búsquedas, centradas en el nombre.

Lee `CLAUDE.md` y, del proyecto, `01-idea.md`, `notas.md`, `03-competencia.md`, `04-clientes.md` y `05-precio.md`.

Un nombre que ya usa otro negocio del sector te puede obligar a cambiar rótulo, web y envases cuando ya los has pagado. Por eso se comprueba antes de enamorarse de él.

## 1. Posicionamiento

- Frase: "Para <cliente> que <necesidad>, <marca> es <categoría> que <beneficio>. A diferencia de <alternativa principal>, <razón para creerlo>."
- 3 rasgos de personalidad y cómo habla la marca: qué sí y qué no.

## 2. Nombre

- Si la ficha trae nombre, compruébalo primero.
- Propón 8 nombres de estilos distintos (descriptivo, evocador, local, juego de palabras, inventado) y quédate con los 3 mejores: fáciles de decir y recordar, que no limiten crecer y que encajen con el posicionamiento.

## 3. Comprueba los finalistas y el de la ficha

Para cada nombre:

- **Negocios con ese nombre**: búsqueda exacta `"<nombre>"` con el sector y la ciudad (o los países donde vende, si es online), y en general. Mira si siguen activos: una web cerrada hace años pesa menos que un negocio abierto hoy.
- **Registro de marcas**: la oficina del país (en España, la OEPM; en Países Bajos, Bélgica y Luxemburgo, la BOIP), la de la UE (EUIPO) y TMview. Indica la clase de Niza que tocaría (por ejemplo, 43 restauración, 30 alimentos, 35 comercio). Si no puedes consultar el buscador, deja el enlace para comprobarlo a mano.
- **Dominio** (.com y el del país; si es online, el de cada país donde vende): intenta abrir `https://<nombre>.<dominio>`. Si carga una web, está cogido. Si no carga, "probablemente libre, confirmar en un registrador". En un negocio online, un dominio cogido por otro del sector es bloqueante.
- **Redes sociales** (y la tienda en el marketplace, si vende ahí): si no puedes comprobarlo, "comprobar a mano".

Cada comprobación queda como **libre**, **ocupado**, **dudoso** o **comprobar a mano**, con el enlace de la prueba. No des nada por libre sin haberlo comprobado.

## 4. Identidad

- Eslogan: 3 opciones.
- Dirección visual, descrita con palabras: paleta de 3-5 colores en hexadecimal con su uso, tipografías de Google Fonts, idea de logo y de envase o fachada.
- Un encargo de 5 líneas para un diseñador.

## 5. Escribe `proyectos/<slug>/06-marca.md`

Con el bloque inicial de `CLAUDE.md` y `fase: marca`. Nota: 5 = posicionamiento claro y nombre libre en todo · 3 = bien, con alguna comprobación pendiente · 1 = posicionamiento confuso o el nombre elegido está cogido. Es bloqueante que el nombre de la ficha lo use un negocio del mismo sector en el mismo mercado o esté registrado en tu clase; en ese caso, propón el sustituto.

Secciones: conclusión; posicionamiento; **tabla de nombres** (nombre, estilo, negocio con ese nombre, marca registrada, dominio, redes y veredicto); nombre recomendado y por qué; eslogan; dirección visual; encargo para el diseñador; **fuentes**.

## 6. Termina

Ejecuta `node herramientas/proyecto.mjs estado <slug>` y corrige los avisos. Tu respuesta final, en 3-5 líneas: nombre recomendado y su estado, si el de la ficha tiene conflicto, el posicionamiento en una frase, la nota y el siguiente paso (`/marketing <slug>`).
