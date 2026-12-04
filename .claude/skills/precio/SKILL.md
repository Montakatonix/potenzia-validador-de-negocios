---
name: precio
description: Fija el precio y la oferta de un negocio. Calcula el coste de cada producto (escandallo) y su margen, y lo cruza con el rango que aceptan los clientes simulados y con la competencia. Define la gama de precios y la oferta de lanzamiento y escribe precio.json para las cuentas. Úsala cuando haya que decidir cuánto cobrar, crear packs, bonos o descuentos, o revisar márgenes.
argument-hint: "[proyecto]"
allowed-tools: WebSearch WebFetch Bash(node herramientas/clientes.mjs *) Bash(node herramientas/proyecto.mjs *)
---

# Precio y oferta

Proyecto: $ARGUMENTS (si está vacío, usa el que devuelva `node herramientas/proyecto.mjs ultimo`)

Lee `01-idea.md`, `notas.md`, `03-competencia.md` (precios de mercado), `04-clientes.md` y `clientes/resultados.json` (rango aceptable, objeciones y repetición).

El precio sale de tres sitios: lo que cuesta hacerlo (el suelo), lo que cobran las alternativas (la referencia) y lo que el cliente acepta (el techo). Buscas el precio que deja margen sin que el cliente lo rechace, y una oferta que ataque la objeción principal.

## 1. Coste por unidad (escandallo)

Para cada producto, desglosa el coste variable:

- **Físico**: materias primas, envase, mermas, transporte por unidad...
- **Online**: producto o fabricación, envase y embalaje, envío si lo pagas tú, la parte fija de la comisión de cobro (por ejemplo, 0,25 € por pago) y las devoluciones esperadas.
- **Suscripción**: lo que cuesta servir a un suscriptor un mes.

Busca precios reales y actuales (de este año) de mayorista o proveedor para las partidas grandes y cítalos con su fecha; lo demás, `[SUPUESTO]`. Apunta de dónde sale cada coste en `fuente_coste`. El trabajo de las personas, el alquiler y las herramientas de cuota fija no van aquí: son costes fijos (/operaciones). El porcentaje de las comisiones de venta tampoco: lo pone /marketing en sus canales.

## 2. Impuesto de venta

Confirma con una fuente oficial qué IVA (o el impuesto que toque) tiene esta actividad en este país, y si los precios al cliente lo incluyen. Al consumidor final, casi siempre lo incluyen. Si vendes online a otros países de la UE, mira cómo se aplica el IVA del país del comprador (ventanilla única OSS). Guarda el enlace en `iva_fuente`.

## 3. Lo que aceptan los clientes

Si hay clientes simulados:

```
node herramientas/clientes.mjs precio <slug> --coste <coste del producto de referencia> --iva <0.10>
```

Dice, para cada precio, qué parte compraría y qué precio da más ingresos y más margen. Son índices relativos y `[SIMULADO]`.

## 4. Decide

- **Gama**: 2-4 productos o tamaños (entrada, principal, grande o especial). El principal, dentro del rango aceptable.
- **Margen** de cada uno: precio sin impuesto menos coste variable, en dinero y en %. Comprueba que es sano para el sector buscando la referencia (en restauración, la materia prima suele rondar un tercio del precio).
- **Oferta**: qué incluye, cómo se presenta (precio ancla, pack, bono) y qué objeción de /clientes ataca. Si repiten poco, piensa en bonos, suscripción o packs para oficinas y eventos.
- **Oferta de lanzamiento**: limitada en tiempo o unidades, y que no destroce el precio normal.
- **Mezcla esperada**: qué parte de las ventas será de cada producto.

## 5. Guarda `proyectos/<slug>/precio.json`

Lo leen las cuentas directamente:

```json
{
  "moneda": "EUR",
  "precios_con_iva": true,
  "iva": 0.10,
  "iva_fuente": "https://... (agencia tributaria)",
  "productos": [
    {"nombre": "Caja de 12 croquetas", "precio": 12, "coste_unitario": 3.4, "mezcla": 0.6, "detalle_coste": "masa 1,90 € + rebozado 0,50 € + envase 0,60 € + mermas 0,40 €", "fuente_coste": "cálculo: harina y leche a precio de mayorista (https://..., 2026-10), envase (https://..., 2026-09)"},
    {"nombre": "Caja de 18 croquetas", "precio": 16, "coste_unitario": 5.0, "mezcla": 0.3, "fuente_coste": "cálculo: 1,5 × el coste de la caja de 12"}
  ],
  "oferta_lanzamiento": "...",
  "fuentes": ["https://..."]
}
```

`precio` es lo que paga el cliente. `coste_unitario`, el coste variable sin impuestos. `mezcla`, la parte de las unidades vendidas (la herramienta la ajusta para que sume 1). `fuente_coste`, de dónde sale el coste: un enlace con fecha, `cálculo: ...` con los enlaces de sus datos, `usuario: ...` o `[SUPUESTO] ...`. Sin fuente, el coste cuenta como supuesto en "De dónde sale cada número" de /finanzas.

## 6. Escribe `proyectos/<slug>/05-precio.md`

Con el bloque inicial de `CLAUDE.md` y `fase: precio`. Nota: 5 = margen sano y precio cómodo para el cliente · 3 = funciona, pero justo · 1 = el precio que acepta el cliente no cubre los costes. Es bloqueante que, al precio aceptable, el margen sea negativo o ridículo.

Secciones: conclusión; **tabla de precios** (producto, precio, sin impuesto, coste, margen en dinero y en %, comparable de la competencia); **escandallo** del producto principal; **por qué este precio** (suelo, referencia y techo); **la oferta** y la de lanzamiento; **cómo probar el precio con clientes reales**; **fuentes**.

## 7. Termina

Ejecuta `node herramientas/proyecto.mjs estado <slug>`, corrige los avisos y responde en 3-5 líneas: precio principal, margen, cómo queda frente al rango aceptable y la competencia, la oferta y el siguiente paso (`/marca <slug>`).
