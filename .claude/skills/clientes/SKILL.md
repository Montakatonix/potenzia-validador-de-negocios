---
name: clientes
description: Mide el mercado real (cuánta gente podría comprar, con fuente oficial) y entrevista a hasta 100 clientes simulados variados (con escépticos y gente que no es tu público) que deciden si comprarían, cada cuánto, a qué precio y por qué no. Corrige el optimismo de la simulación y calcula el rango de precio aceptable. Con eso, /finanzas simula a todo el mercado. Úsala para estimar demanda, tamaño de mercado, intención de compra, objeciones, repetición o disposición a pagar. Admite un número de clientes, por ejemplo "/clientes mi-proyecto 100".
argument-hint: "[proyecto] [número de clientes, 100 por defecto] [rapido]"
context: fork
background: false
allowed-tools: WebSearch WebFetch Bash(node herramientas/clientes.mjs *) Bash(node herramientas/proyecto.mjs *)
---

# Clientes simulados

Argumentos: $ARGUMENTS

- Proyecto: la palabra que no es un número ni `rapido`. Si no hay, usa el que devuelva `node herramientas/proyecto.mjs ultimo`.
- Número de clientes: el número que aparezca; 100 por defecto, 30 con `rapido`, máximo 200.

Lee `CLAUDE.md` y, del proyecto, `01-idea.md` (tipo de negocio y mercado), `notas.md`, `03-competencia.md` (alternativas y precios reales) y las demás fases hechas.

**Advertencia que acompaña siempre a los resultados**: son personas simuladas y tienden a decir que sí. La herramienta corrige ese optimismo, pero el resultado es una hipótesis que hay que comprobar con personas reales, no una prueba.

Aquí se entrevista a una muestra (100 personas, 30 en `rapido`). Con lo que respondan, /finanzas simula después a **todo el mercado** (de 100.000 a 500.000 personas simuladas, mes a mes): por eso hay que medir antes cuánta gente real hay.

## 1. Mide el mercado real, con fuente

Cuántas personas reales podrían comprarte:

- **Físico**: la gente que vive, trabaja o pasa por la zona a la que llega el negocio (el barrio y las calles de alrededor), no toda la ciudad. Fuentes: padrón o estadística municipal, INE, CBS, Eurostat...
- **Online**: el público objetivo en los países donde vendes (por ejemplo, personas de 25 a 45 años que compran online en España), no todo el país. Fuentes: estadística oficial de comercio electrónico (INE, CBS, Eurostat) e informes del sector.
- **Mixto**: la zona del local más el público online; explica cuánto es cada parte.

Busca con el año en curso y usa el dato más reciente: el último padrón o censo oficial, o de hace 2 años como mucho. Si no lo encuentras, pon una estimación `[SUPUESTO]` con un `rango` amplio y avísalo: las cuentas quedarán sin fundamento y el veredicto no podrá pasar de VALIDAR PRIMERO.

Escribe `proyectos/<slug>/clientes/poblacion.json`:

```json
{
  "zona": "Barrio de Embajadores (Lavapiés), Madrid",
  "total": 46000,
  "rango": [42000, 50000],
  "descripcion": "Residentes de 15 a 79 años (padrón de 2025) y unas 6.000 personas que trabajan en la zona",
  "fuente": "https://... (2025-01)",
  "fecha_dato": "2025-01-01",
  "segmentos": [
    {"id": "vecinos-jovenes", "nombre": "Vecinos jóvenes que comparten piso", "peso": 0.30, "fuente": "https://... (población de 25 a 39 años del barrio, 2025-01)"},
    {"id": "no-compran", "nombre": "No compran esta categoría", "peso": 0.20, "fuente": "cálculo: ... (https://...)"}
  ]
}
```

- `total`: personas reales del mercado. `rango`: de cuánto a cuánto podría ser, si la cifra es dudosa.
- `fuente`: un enlace con la fecha del dato, `cálculo: ...` con la fórmula y los enlaces de sus datos, o `[SUPUESTO] ...`.
- `segmentos`: los mismos `id` que en `segmentos.json` (paso 2), con el `peso` que dicen los datos (edades, hogares, trabajadores, visitantes...) y su `fuente`. Mandan sobre los pesos de `segmentos.json` en la simulación del mercado.

## 2. Define quién se encuentra con la oferta

Escribe `proyectos/<slug>/clientes/segmentos.json`. Los segmentos son los grupos que juntos forman ese mercado: **la gente que de verdad se va a cruzar con la oferta** (quien pasa por delante, quien la ve en redes o en un buscador...), no solo el cliente ideal. Incluye siempre al menos un segmento que no es tu público, con su peso real.

```json
{
  "producto": "Caja de 12 croquetas artesanas para llevar",
  "precio_referencia": 14,
  "moneda": "EUR",
  "contexto": "Local pequeño en Lavapiés (Madrid), recogida en tienda",
  "alternativas": ["Croquetas en el bar con una caña", "Croquetas congeladas del súper", "Hacerlas en casa", "Otra comida para llevar"],
  "segmentos": [
    {"id": "vecinos-jovenes", "nombre": "Vecinos jóvenes que comparten piso", "peso": 0.30, "edad": [24, 38], "sensibilidad_precio": "alta", "uso_categoria": "medio", "situaciones": ["comparte piso", "vive en pareja", "teletrabaja"], "descripcion": "..."},
    {"id": "turistas", "nombre": "Turistas y gente de paso", "peso": 0.15, "edad": [20, 60], "sensibilidad_precio": "baja", "uso_categoria": "bajo"}
  ]
}
```

- Entre 4 y 6 segmentos, con los mismos `id` que en `poblacion.json`. `peso` es la parte del mercado que es cada grupo (no hace falta que sumen 1 exacto). Justifica los pesos en el informe, con sus datos.
- `sensibilidad_precio` (baja, media, alta) y `uso_categoria` (bajo, medio, alto: cuánto compran este tipo de producto).
- `alternativas`: lo que hacen hoy en lugar de comprarte, sacado de `03-competencia.md`. `precio_referencia`: el precio que plantea la ficha.

## 3. Crea la muestra

```
node herramientas/clientes.mjs muestra <slug> --n <número>
```

Crea personas con rasgos repartidos de forma realista (adopción de novedades, sensibilidad al precio, escepticismo, cuánto compran la categoría) y te muestra la lista y el formato de respuesta.

## 4. Ponte en la piel de cada persona

Responde como cada persona de la lista. Escribe en lotes de 25 líneas: `clientes/respuestas-1.jsonl`, `respuestas-2.jsonl`... Una línea JSON por persona, con el formato que muestra la herramienta.

Cómo responder bien:

- **Empieza por lo que hace hoy.** Esa persona ya resuelve la necesidad de alguna forma (sus alternativas). La idea tiene que ganarle a eso, con su dinero y su rutina.
- **Respeta sus rasgos.** Con escepticismo 4-5, "mayoría tardía" o "rezagado", casi nunca "definitivamente sí". Quien nunca compra la categoría, casi siempre no. Con sensibilidad al precio alta, compara con la alternativa más barata. Un pionero se anima a probar, pero probar no es repetir.
- **Distingue probar de repetir.** `frecuencia: una_vez` es "lo probaría". Pon `mensual` o `semanal` solo si encaja con su vida.
- **Precios** (`vw_demasiado_barato`, `vw_barato`, `vw_caro`, `vw_demasiado_caro`): cuatro precios del producto de referencia, coherentes con su bolsillo y sus alternativas: demasiado barato (dudaría de la calidad) < una ganga < caro pero lo pensaría < demasiado caro.
- `alternativa`: lo que elegiría en su lugar, escrito exactamente como en la lista, o `"ninguna"` si elige este producto.
- `cita`: una frase con su voz, natural y concreta. Que no se repitan.
- No mires el total mientras escribes ni busques un porcentaje concreto. No suavices los noes.

## 5. Analiza

```
node herramientas/clientes.mjs analizar <slug>
```

Si salen avisos (respuestas que faltan, líneas con errores, demasiados síes, precios incoherentes), corrige lo necesario y vuelve a analizar.

## 6. Escribe `proyectos/<slug>/04-clientes.md`

Con el bloque inicial de `CLAUDE.md` y `fase: clientes`. La nota depende sobre todo de la **compra realista**, de la **repetición** y de si el **precio planteado** cae dentro del rango aceptable, comparado con lo que necesita este negocio: un local de barrio necesita que la gente repita; un producto de una sola compra necesita mucho tráfico. Pon 2 o menos si casi nadie repetiría y el negocio depende de que repitan, o si el precio planteado está fuera del rango aceptable.

Secciones:

- Primera línea: `> [SIMULADO] Personas simuladas: tienden a decir que sí. Hay que comprobarlo con gente real.`
- **Lo que dicen**, en este estilo: "De 100 personas, 29 dicen que comprarían; la estimación realista es 11. Casi la mitad, una sola vez. A 33 les parece caro."
- **El mercado**: tabla con cuánta gente hay (y el rango), cada grupo con su peso y de dónde sale cada cifra (enlace con fecha, cálculo o `[SUPUESTO]`). Di que /finanzas simulará a todo ese mercado mes a mes.
- **Quién se encuentra con la oferta**: los segmentos, con su peso y por qué.
- **Resultados**: las tablas principales de `clientes/resultados.md` (intención, repetición, alternativas, objeciones, por segmento y precio).
- **Las voces**: 6-8 citas que representen el abanico (a favor, en contra y dudosas).
- **Qué significa**: 3-5 conclusiones (mejor segmento, objeción que hay que atacar, si el precio aguanta).
- **Cómo comprobarlo con personas reales esta semana**: con quién hablar (cuántas personas, de qué segmento, dónde encontrarlas); 5 preguntas sobre lo que ya hacen, no sobre lo que harían (no "¿lo comprarías?", sino "¿cuándo fue la última vez que...? ¿cuánto pagaste?"); y una prueba barata que mida compras de verdad (preventa, degustación con venta, lista de espera con señal).

## 7. Termina

Ejecuta `node herramientas/proyecto.mjs estado <slug>` y corrige los avisos. Tu respuesta final, en 3-5 líneas: el tamaño del mercado y su fuente, intención declarada frente a compra realista, repetición, rango de precio aceptable frente al planteado, la objeción principal, la nota y el siguiente paso (`/precio <slug>`).
