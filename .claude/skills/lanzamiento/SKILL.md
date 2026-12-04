---
name: lanzamiento
description: Prepara el plan para abrir con el mínimo riesgo. Primero, una prueba real y barata con métricas para seguir, ajustar o parar, antes de firmar alquileres o comprar equipo; después, la cuenta atrás hasta la apertura y los primeros 90 días. Úsala para planificar la apertura, el lanzamiento, una prueba piloto o los siguientes pasos de un proyecto.
argument-hint: "[proyecto]"
allowed-tools: Bash(node herramientas/proyecto.mjs *)
---

# Lanzamiento

Proyecto: $ARGUMENTS (si está vacío, usa el que devuelva `node herramientas/proyecto.mjs ultimo`)

Lee todas las fases hechas, sobre todo `04-clientes.md`, `07-marketing.md`, `08-operaciones.md` (bloqueantes y formas de arriesgar menos), `09-finanzas.md` y `finanzas-resultados.json` (punto de equilibrio).

La regla: **demostrar que la gente compra antes de comprometer el dinero grande**. Un alquiler o una obra no se deshacen; una prueba de cuatro semanas, sí. Por ejemplo: cuatro semanas vendiendo bandejas por encargo antes de firmar ningún alquiler.

## 1. La prueba antes de gastar

Diseña la prueba más barata que mida **compras de verdad** (no "me gusta" ni encuestas) de la hipótesis más arriesgada de la ficha:

- **Físico**: preventa, venta por encargo, puesto en un mercado, tienda temporal, venta a empresas, lista de espera con señal...
- **Online**: página con pago por adelantado o reserva con señal, anuncios con un presupuesto pequeño hacia esa página (mide el coste por venta real, no los clics), unas pocas unidades en un marketplace, venta a mano por redes o mensajes antes de montar la tienda...

- Qué se hace, dónde, cuánto dura (2-6 semanas) y cuánto cuesta.
- Qué hipótesis comprueba.
- **Umbrales**, sacados de las cuentas y del mercado simulado, no al azar. Si para cubrir costes en el local hacen falta 54 cajas al día, ¿qué cifra en la prueba indica que eso es posible? Compara la compra y la repetición reales de la prueba con las de `mercado.md` y `04-clientes.md`: si salen por debajo, las cuentas son demasiado optimistas.
  - **Seguir** si...
  - **Ajustar** si... (y qué se ajusta)
  - **Parar** si...
- Qué se apunta cada día: ventas, repetición, precio y de dónde llega cada cliente.

## 2. Cuenta atrás hasta abrir (solo si la prueba sale bien)

Semana a semana, desde la decisión hasta la apertura o el lanzamiento: trámites (con los plazos de /operaciones), local y obra (o plataforma, logística y textos legales, si es online), proveedores, equipo y personal, marca y canales, una apertura suave con gente conocida para probar procesos y la apertura oficial.

## 3. Los primeros 90 días

Indicadores semanales con objetivo (ventas, ticket medio, repetición, coste por cliente y caja), la revisión de cada semana y las señales de alarma, con lo que se haría en cada caso.

## 4. Escribe `proyectos/<slug>/10-lanzamiento.md`

Con el bloque inicial de `CLAUDE.md` y `fase: lanzamiento`. Nota: 5 = lo esencial se puede comprobar rápido y barato antes de arriesgar · 3 = la prueba es posible, pero cara o lenta · 1 = no hay forma de comprobarlo sin jugarse casi todo. Bloqueantes: los de otras fases que impiden abrir y aún no tienen solución en el plan.

Secciones: conclusión; **la prueba**, con una tabla de umbrales (indicador · seguir · ajustar · parar); presupuesto de la prueba; cuenta atrás como lista de tareas (`- [ ] Semana 1: ...`); primeros 90 días; plan B si toca parar; **fuentes**, si las hay.

## 5. Termina

Ejecuta `node herramientas/proyecto.mjs estado <slug>`, corrige los avisos y responde en 3-5 líneas: la prueba, su coste y duración, el umbral para seguir, la nota y el siguiente paso (`/veredicto <slug>`).
