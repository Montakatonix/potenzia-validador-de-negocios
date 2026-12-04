---
name: marketing
description: Diseña cómo conseguir los primeros clientes. Define el cliente ideal, prioriza canales con su coste y el coste por cliente, analiza intermediarios, marketplaces y apps de reparto con sus comisiones, calcula a cuánta gente del mercado llegas cada mes (el alcance que usa la simulación de mercado) y prepara el plan de las primeras 4 semanas, la fidelización y el presupuesto (marketing.json para las cuentas). Úsala para captación, redes sociales, publicidad, lanzamiento comercial o "cómo vendo esto".
argument-hint: "[proyecto] [rapido]"
context: fork
background: false
allowed-tools: WebSearch WebFetch Bash(node herramientas/proyecto.mjs *)
---

# Marketing: los primeros clientes

Argumentos: $ARGUMENTS

- La primera palabra es el proyecto. Si no hay, usa el que devuelva `node herramientas/proyecto.mjs ultimo`.
- Con `rapido`: como mucho 4 búsquedas.

Lee `CLAUDE.md` y, del proyecto, `01-idea.md` (tipo de negocio), `notas.md`, `03-competencia.md`, `04-clientes.md` (mejor segmento, objeciones y repetición), `clientes/poblacion.json` (el mercado), `05-precio.md`, `precio.json` (margen) y `06-marca.md`.

Una idea con buen producto puede morir porque cada cliente cuesta más de lo que deja, o porque casi nadie se entera de que existe. Aquí se calculan las dos cosas.

## 1. Cliente ideal

El segmento con mejor compra realista y repetición en /clientes: quién es, dónde está (en la calle y en internet; si es online, en qué webs, redes y buscadores), qué le hace decidirse y qué objeción hay que vencer.

## 2. Canales

Evalúa 6-10 canales que encajen:

- **Físico**: locales (escaparate, mercados, ferias, alianzas con negocios vecinos, empresas cercanas), digitales (ficha de Google, Instagram o TikTok, web, publicidad local), intermediarios (apps de reparto, marketplaces, distribuidores) y el boca a boca.
- **Online**: buscadores y SEO, anuncios en Meta, Google o TikTok, creadores de contenido, newsletters, marketplaces (Amazon, Etsy, Bol...), afiliados, comunidad y boca a boca.

Busca datos reales de este año y cítalos con su fecha: comisiones actuales de intermediarios, marketplaces y pasarelas de pago en ese país, precios de publicidad (coste por mil impresiones o por clic), mercados y eventos de la zona con sus fechas.

Tabla: canal · coste (fijo y por venta) · alcance esperado · clientes nuevos al mes estimados · **coste por cliente** · tiempo hasta ver resultados · encaje.

Elige 3 para empezar. Compara el coste por cliente con lo que deja un cliente: margen por compra (de `precio.json`) por compras al año (de /clientes). Si un canal cuesta más de lo que deja el cliente en su primer año, descártalo o limítalo. Si la comisión de un intermediario se come el margen (por ejemplo, un 30 % de comisión sobre un margen del 60 %), dilo claro y propón alternativas o dejarlo para más adelante.

## 3. A cuánta gente llegas (el alcance)

Cuántas personas **del mercado** (las de `clientes/poblacion.json`) te conocerán por primera vez cada mes con este plan y este presupuesto. Es lo que más mueve las ventas de la simulación de mercado de /finanzas: no lo infles. Calcúlalo con números:

- **Físico**: las que pasan por delante y se fijan (paso de gente por la calle × parte que es del mercado y aún no te conoce), las que llegan por la ficha de Google, redes y boca a boca, y las de cada acción del plan; el mes de la apertura, más.
- **Online**: presupuesto de anuncios ÷ coste por mil impresiones × 1.000 ÷ impresiones por persona (2-4) × parte que se queda con la marca (de 1 de cada 3 a 1 de cada 5, `[SUPUESTO]`), más las que llegan por búsquedas, redes y boca a boca.
- **Mixto**: las dos partes sumadas.

Pon también qué parte del mercado, como mucho, llegaría a conocerte en 2 años (`maximo`) y cuánto puede fallar el cálculo (`rango`, por ejemplo de 0,6 a 1,4).

## 4. Que vuelvan

Cómo conseguir que repitan: fidelización, bonos, suscripción, comunidad, pedidos fijos de empresas. Que ataque lo que dijo /clientes.

## 5. Plan de las primeras 4 semanas

Semana a semana, acciones concretas con su coste y un objetivo medible ("sábado: degustación con venta en el mercado X, objetivo 40 cajas"). Añade los mensajes clave y 5 ideas de contenido.

## 6. Guarda `proyectos/<slug>/marketing.json`

Lo leen las cuentas directamente:

```json
{
  "moneda": "EUR",
  "inversion_lanzamiento": 1500,
  "presupuesto_mensual": [600, 600, 400, 300],
  "canales_venta": [
    {"nombre": "Venta en tienda (comisión del datáfono)", "peso": 0.85, "comision": 0.012, "fuente": "https://... (tarifas del banco, 2026-09)"},
    {"nombre": "Apps de reparto", "peso": 0.15, "comision": 0.30, "fuente": "https://... (2026-10)"}
  ],
  "coste_por_cliente": 6.5,
  "clientes_nuevos_mes": [120, 180, 220],
  "alcance": {
    "nuevas_personas_mes": [3000, 2500, 2000, 1500],
    "maximo": 0.5,
    "rango": [0.6, 1.4],
    "explicacion": "El cálculo, con números: ...",
    "fuentes": ["https://... (paso de gente o coste por mil impresiones, 2026-10)"]
  },
  "fuentes": ["https://..."]
}
```

`presupuesto_mensual` cuenta desde el mes de apertura, y el último valor se repite. `canales_venta` son los canales por los que se cobra: su parte de las ventas (`peso`), su comisión sobre lo que paga el cliente y su `fuente`. Incluye también la comisión del pago con tarjeta si aplica. `alcance.nuevas_personas_mes`: personas del mercado que te conocen por primera vez cada mes desde la apertura (la última cifra se repite); `fuentes`: los enlaces de los datos del cálculo, o `[]` si no hay (entonces el alcance queda sin fundamento).

## 7. Escribe `proyectos/<slug>/07-marketing.md`

Con el bloque inicial de `CLAUDE.md` y `fase: marketing`. Nota: 5 = canales baratos y claros, con el coste por cliente muy por debajo de lo que deja · 3 = funciona, pero cuesta · 1 = cada cliente cuesta más de lo que deja. Solo es bloqueante si no hay ningún canal rentable.

Secciones: conclusión; cliente ideal; tabla de canales; los 3 elegidos y por qué; **a cuánta gente llegas** (el cálculo del alcance mes a mes, con sus fuentes); intermediarios (comisiones y decisión); que vuelvan; plan de 4 semanas; presupuesto de 6 meses; indicadores con objetivo (ventas por semana, coste por cliente, repetición a 30 días); **fuentes**.

## 8. Termina

Ejecuta `node herramientas/proyecto.mjs estado <slug>` y corrige los avisos. Tu respuesta final, en 3-5 líneas: los 3 canales, el coste por cliente frente a lo que deja, a cuánta gente llegas al mes, la decisión sobre intermediarios, el presupuesto, la nota y el siguiente paso (`/operaciones <slug>`).
