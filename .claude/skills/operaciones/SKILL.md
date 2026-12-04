---
name: operaciones
description: Revisa cómo funcionaría el negocio por dentro y qué lo puede bloquear. Busca licencias y normativa del lugar en fuentes oficiales, requisitos del local, obra, equipamiento e inversión (o, si es online, plataforma, envíos, devoluciones, protección de datos e IVA de las ventas a distancia), personal y su coste, proveedores, capacidad y plazos hasta abrir o lanzar (operaciones.json para las cuentas, cada importe con su fuente). Úsala para permisos, local, maquinaria, plantilla, logística o "qué necesito para abrir".
argument-hint: "[proyecto] [rapido]"
context: fork
background: false
allowed-tools: WebSearch WebFetch Bash(node herramientas/proyecto.mjs *)
---

# Operaciones: qué hace falta para abrir y qué lo puede impedir

Argumentos: $ARGUMENTS

- La primera palabra es el proyecto. Si no hay, usa el que devuelva `node herramientas/proyecto.mjs ultimo`.
- Con `rapido`: como mucho 6 búsquedas, centradas en permisos y en los costes grandes.

Lee `CLAUDE.md` y, del proyecto, `01-idea.md`, `notas.md`, `02-consejo.md`, `05-precio.md`, `07-marketing.md` y lo demás que haya.

Aquí salen los problemas que no se ven en la idea: un requisito técnico del local (como una salida de humos para poder freír), una licencia que tarda meses, una obligación de vender online (el IVA del país del comprador, el derecho de devolución), un envío que se come el margen o un sueldo que cuesta bastante más de lo que se cobra. Búscalos para este caso concreto en fuentes oficiales (ayuntamiento, región, agencia tributaria, seguridad social, sanidad, consumo). Si no encuentras la norma, dilo y márcalo "VERIFICAR con el ayuntamiento o un gestor".

Mira en `01-idea.md` si es **físico**, **online** o **mixto**: en mixto, haz las dos partes.

## 1. El día a día

- **Físico**: qué pasa desde que llega la materia prima hasta que el cliente se va: producción, venta, cobro, entrega y limpieza. Horario de apertura.
- **Online**: del proveedor al cliente: compras, stock, preparación de pedidos, envío, atención al cliente y devoluciones. Si es software o un servicio digital, cómo se presta y se mantiene.

## 2. Capacidad

Cuántas unidades (o pedidos, o clientes) al mes puedes producir, vender y atender con el equipo y el personal previstos (unidades por hora × horas × personas) y cuál es el cuello de botella.

## 3. Requisitos y permisos de este lugar

Repasa lo que aplique, con enlace oficial:

- **Siempre**: forma jurídica y altas (autónomo o sociedad, impuestos, seguridad social); seguros; contratos y convenio del sector.
- **Físico**: licencia o comunicación de actividad del local y si el uso está permitido en esa calle; requisitos técnicos del local (ventilación y salida de humos, ruido, accesibilidad, protección contra incendios, aseos, aforo); sanidad y seguridad alimentaria si hay comida; formación obligatoria; música, terraza, rótulo y residuos.
- **Online**: protección de datos (RGPD), cookies, aviso legal y condiciones de venta; derecho de desistimiento de 14 días y garantías; IVA de las ventas a distancia en la UE (ventanilla única OSS) y facturación; normas del producto si es comida, cosmética, juguetes o electrónica; aduanas si importas.

De cada uno: qué pide, cuánto cuesta, cuánto tarda y si es **bloqueante**, es decir, si el plan tal como está no lo cumple (freír en un local sin salida de humos, una actividad no permitida en esa zona).

## 4. Local y equipo, o plataforma y logística

- **Local** (físico): metros, zona, alquiler de mercado en esa zona (anuncios de este año, citados con su fecha), fianza y garantías habituales, obra necesaria.
- **Equipamiento** (físico): lista con precio aproximado, nuevo o de segunda mano (busca precios reales).
- **Plataforma y logística** (online): tienda online o app, alojamiento, dominio, pasarela de pago, email y software con su cuota; almacén o logística externa con sus tarifas; embalaje y stock inicial.
- **Proveedores**: 2-3 opciones para cada partida importante, con sus condiciones (pedido mínimo, plazos).

## 5. Personal

Puestos, horas y **coste total para la empresa** (sueldo bruto más las cotizaciones que paga la empresa en ese país: busca el porcentaje actual), o la cuota de autónomo. El sueldo del fundador no va aquí: lo pone /finanzas con el mínimo de la ficha.

## 6. Plazos

Calendario desde hoy hasta abrir o lanzar (trámites, obra o plataforma, equipamiento o stock, contratación) y cuántos meses pagarás costes antes de vender.

## 7. Formas de arriesgar menos

2-3 maneras de empezar con menos inversión o sin el bloqueante (obrador compartido, cocina solo para reparto, puesto en un mercado, venta a empresas, horno en lugar de freidora...; online: vender bajo pedido, un marketplace antes que una web propia, dropshipping, un prototipo sin programar...), con lo que cambia en cada caso.

## 8. Guarda `proyectos/<slug>/operaciones.json`

Lo leen las cuentas directamente:

```json
{
  "moneda": "EUR",
  "meses_preparacion": 3,
  "dias_apertura_mes": 26,
  "capacidad_maxima_mensual": 2600,
  "inversion_inicial": [
    {"concepto": "Fianza del local (2 meses)", "importe": 3600, "recuperable": true, "fuente": "cálculo: 2 meses de alquiler"},
    {"concepto": "Obra y salida de humos", "importe": 14000, "fuente": "https://... (presupuesto de referencia, 2026-08)"}
  ],
  "costes_fijos_mensuales": [
    {"concepto": "Alquiler", "importe": 1800, "desde": "preparacion", "fuente": "https://... (anuncios de locales de la zona, 2026-10)"},
    {"concepto": "Cuota de autónomo", "importe": 300, "desde": "preparacion", "fuente": "https://... (seguridad social, 2026)"},
    {"concepto": "Ayudante a media jornada (coste empresa)", "importe": 1150, "desde": "apertura", "fuente": "cálculo: sueldo del convenio (https://...) + cotizaciones de la empresa (https://...)"}
  ],
  "bloqueantes": ["Sin salida de humos homologada no se puede freír en el local"],
  "fuentes": ["https://..."]
}
```

`desde`: `"preparacion"` si se paga desde el mes 1 (el alquiler durante la obra), `"apertura"` si empieza al abrir, o un número de mes. Aquí no van el sueldo del fundador ni el marketing. Pon los importes sin IVA si la empresa lo recupera. Cada importe lleva su `fuente` (enlace con fecha, `cálculo: ...`, `usuario: ...` o `[SUPUESTO] ...`): las cuentas solo tienen fundamento si el 80 % del dinero la tiene.

Si es online, el local y la obra se cambian por la plataforma y la logística, por ejemplo `{"concepto": "Plataforma de la tienda online", "importe": 39, "desde": "preparacion", "fuente": "https://... (precios, 2026)"}` o `{"concepto": "Stock inicial", "importe": 2500, "fuente": "cálculo: 500 unidades × 5 € (https://... proveedor)"}`.

## 9. Escribe `proyectos/<slug>/08-operaciones.md`

Con el bloque inicial de `CLAUDE.md`, `fase: operaciones` y los bloqueantes. Nota: 5 = sencillo y sin trabas · 3 = viable, con trámites o inversión importantes · 1 = hay requisitos que el plan no puede cumplir.

Secciones: conclusión; **bloqueantes** primero, con su solución y su coste; día a día; capacidad; **tabla de requisitos y permisos** (requisito, qué pide, coste, plazo, ¿bloquea?, fuente); local (o plataforma y logística, si es online; las dos, si es mixto); inversión inicial y costes fijos al mes (tablas con el total y una columna "De dónde sale"); personal (tabla con el coste para la empresa); proveedores; calendario hasta abrir o lanzar; formas de arriesgar menos; **fuentes**.

## 10. Termina

Ejecuta `node herramientas/proyecto.mjs estado <slug>` y corrige los avisos. Tu respuesta final, en 3-5 líneas: los bloqueantes, la inversión inicial total, los costes fijos al mes, los meses hasta abrir o lanzar, la nota y el siguiente paso (`/finanzas <slug>`).
