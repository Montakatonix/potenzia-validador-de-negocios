---
name: finanzas
description: Simula el mercado entero (de 100.000 a 500.000 personas, mes a mes y repetido 30-40 veces) y hace las cuentas del negocio con una herramienta de cálculo exacta, cada cifra con su fuente. Calcula la inversión inicial, los costes fijos, el margen, el punto de equilibrio, la caja mes a mes en los escenarios pesimista, base y optimista, qué es probable, cuánto dinero falta y cuándo se recupera. Úsala para viabilidad económica, rentabilidad, financiación, "cuánto necesito", "cuándo gano dinero" o para revisar números.
argument-hint: "[proyecto] [rapido]"
allowed-tools: WebSearch WebFetch Bash(node herramientas/mercado.mjs *) Bash(node herramientas/finanzas.mjs *) Bash(node herramientas/proyecto.mjs *)
---

# Finanzas

Argumentos: $ARGUMENTS

- La primera palabra es el proyecto. Si no hay, usa el que devuelva `node herramientas/proyecto.mjs ultimo`.
- Con `rapido`: el mercado se simula en modo rápido (`--modo rapido`, 100.000 personas).

Lee `01-idea.md` (tipo de negocio, dinero disponible y lo que necesita ganar el fundador), `notas.md`, `clientes/poblacion.json`, `precio.json`, `operaciones.json`, `marketing.json`, `04-clientes.md`, `clientes/resultados.json` y el resto de fases.

Dos herramientas hacen el trabajo:

- `herramientas/mercado.mjs` simula **a todo el mercado**: cada persona simulada pertenece a un grupo real (con los pesos de `clientes/poblacion.json`), se entera del negocio cuando le llega el marketing (el `alcance` de `marketing.json`), se comporta como una de las personas entrevistadas de su grupo, compra o no según el precio que le parece caro, repite o lo deja. Repite la simulación 30-40 veces moviendo los supuestos dentro de su rango, y de ahí salen los escenarios: pesimista (percentil 10), base (50) y optimista (90).
- `herramientas/finanzas.mjs` hace las cuentas con esas ventas, `precio.json`, `operaciones.json`, `marketing.json` y lo que pongas en `finanzas-supuestos.json`, y dice de dónde sale cada número.

La demanda no se pone a ojo: sale del mercado simulado.

## 1. Comprueba las piezas

- Sin `clientes/poblacion.json` no se puede simular el mercado: vuelve a /clientes (paso 1) o mide tú el mercado con una fuente oficial y escríbelo. Si de verdad no hay dato, la demanda a mano (`demanda.base`) deja las cuentas sin fundamento y el veredicto no podrá pasar de VALIDAR PRIMERO.
- Sin `alcance` en `marketing.json`, la simulación usa un alcance por defecto, sin fundamento: complétalo como dice /marketing (paso 3).
- Si falta `precio.json`, `operaciones.json` o `marketing.json`, no te pares: pon esos datos en `finanzas-supuestos.json` (dentro de `"sustituir"`) como `[SUPUESTO]` y avísalo. Para ver el formato completo:

```
node herramientas/finanzas.mjs plantilla
```

## 2. Comprueba cada cifra antes de las cuentas

Repasa el dinero de `operaciones.json`, `precio.json`, `marketing.json` y la población: cada cifra sin una fuente actual y comprobada (sin fuente, `[SUPUESTO]`, un enlace que no has abierto o de hace más de 2 años) búscala una a una con WebSearch y WebFetch. Si la encuentras, pon el valor, la URL, la fecha y la frase de la página que lo dice, copiada tal cual (en su idioma), en su `fuente`. Si la frase o su número no están en lo que has leído, no vale. Lo que no aparezca queda `[POR VERIFICAR]` con a quién pedirlo, y lo dices en el informe.

## 3. Escribe `proyectos/<slug>/finanzas-supuestos.json`

Incluye siempre:

- `"demanda": {"origen": "mercado"}`, y `estacionalidad` (12 factores) si el sector la tiene, con `mes_inicio_calendario`.
- `"mercado"`: `"tipo": "unidades"` (venta) o `"suscripcion"`, y cuántos clientes habituales dejan de comprar al mes, con su fuente: `"abandono_mensual": {"valor": 0.1, "fuente": "..."}` (o `"churn_mensual"` en suscripción). Busca un dato real del sector de este año; si no hay, `[SUPUESTO]`.
- `capital_disponible` (de la ficha, `"fuente": "usuario: ..."`) y `colchon_meses_fijos` (3, salvo motivo).
- **El sueldo del fundador**: en `otros_costes_fijos`, con `"fundador": true`: el sueldo que dijo que se pagará, con `"fuente": "usuario: ..."` (si dijo que al principio no cobrará, `"importe": 0`: lo que quiere ganar es un objetivo que se compara con el resultado, no un coste); si no lo dijo, el mínimo que necesita ganar, con `"fuente": "decisión: lo que necesitas ganar"`. Si no lo pones, el negocio parecerá rentable aunque no le pague. `"capital_disponible"` es un número (su fuente, en `"fuente_capital"`).
- `financiacion`, solo si el usuario la tiene o la plantea, con su fuente (la oferta del banco).
- Cada coste o inversión que añadas, con su `fuente` (enlace con fecha, `usuario: ...`, `cálculo: ...`, `decisión: ...` o `[SUPUESTO] ...`).

Con el mercado simulado, los escenarios salen de la simulación: no pongas multiplicadores en `escenarios`.

## 4. Simula el mercado

```
node herramientas/mercado.mjs <slug>
```

Por defecto simula 500.000 personas; con `rapido`, añade `--modo rapido` (100.000). Lee `mercado.md`: cuánta gente se entera, cuántos compran, cuántos repiten, por grupo y mes a mes. Comprueba que tiene sentido con dos cuentas independientes y apúntalas en el informe:

- **Capacidad**: lo máximo que se puede vender con el equipo y el horario de /operaciones.
- **Comparables**: ventas de negocios parecidos, si hay datos con fuente.

Si no cuadra, busca el supuesto que falla (la población, el alcance, el precio) y corrígelo en su archivo, con su fuente. No retoques nada para que salgan las cuentas. Si cambias el precio, el alcance o la población, vuelve a simular.

## 5. Calcula

```
node herramientas/finanzas.mjs <slug>
```

Lee los avisos y la tabla **"De dónde sale cada número"**: dice qué cifras tienen fuente y cuáles no. Si dice **"Falta fundamento"** (la población o el alcance sin fuente, o menos del 80 % del dinero con fuente), busca esas cifras con fuente y vuelve a calcular. Si no las encuentras, sigue, pero la nota no puede pasar de 3 y el veredicto se quedará en VALIDAR PRIMERO. Si algo no cuadra (demanda por encima de la capacidad, un coste olvidado, una comisión que falta), corrige el archivo que toque y vuelve a calcular.

## 6. Escribe `proyectos/<slug>/09-finanzas.md`

Con el bloque inicial de `CLAUDE.md` y `fase: finanzas`. Nota: 5 = cubre costes pronto, con margen de sobra y el dinero alcanza · 3 = funciona en el escenario base, pero justo o falta algo de dinero · 1 = no cubre costes ni en el escenario base, o falta mucho dinero. Si las cuentas no tienen fundamento, como mucho 3. Es bloqueante que lo que falta sea más de lo que el usuario puede conseguir, o que el punto de equilibrio supere la capacidad.

Secciones:

- Conclusión con las cifras: "Necesitas X €; tienes Y €: **te faltan Z €** para aguantar hasta el mes N."
- **Las cifras clave**: inversión; lo que falta, con y sin colchón; primer mes con beneficio; cuándo recuperas lo invertido; punto de equilibrio **traducido a algo tangible** ("54 cajas al día, todos los días que abres"); resultado del año 1 y del año 2, y lo que te queda a ti.
- **El mercado simulado**: el embudo de `mercado.md` (cuánta gente hay, cuántos se enteran, compran y repiten en 12 meses) y las ventas mes a mes, con la comprobación de capacidad y comparables.
- **Qué es probable**: de `finanzas-resultados.md`, en qué parte de las simulaciones hay algún mes con beneficio, se recupera lo invertido y alcanza el dinero.
- **Escenarios** y **sensibilidad**: las tablas de `finanzas-resultados.md` y qué variable duele más.
- **De dónde sale cada número**: la tabla de `finanzas-resultados.md` y lo que falta por respaldar.
- **Qué tendría que ser verdad** para que salga bien: 3-5 condiciones, cada una con su cifra.
- **Cómo mejorar las cuentas**: 3-5 palancas con su efecto. Para las más importantes, cambia el supuesto, vuelve a simular y a calcular, y apunta la cifra. Al acabar, deja los archivos como estaban y vuelve a simular y calcular el caso base, para que los resultados guardados sean los buenos.
- Enlaces: `[Tablas completas](finanzas-resultados.md)` · `[Mercado simulado](mercado.md)`.
- **Supuestos** marcados y **fuentes** con su fecha.

Avisa de que el resultado no incluye intereses ni impuestos sobre el beneficio (las cuotas de préstamos sí restan de la caja), de que la simulación de mercado se apoya en clientes simulados (`[SIMULADO]`) y de que no sustituye al plan de un gestor.

## 7. Termina

Ejecuta `node herramientas/proyecto.mjs estado <slug>`, corrige los avisos y responde en 3-5 líneas: cuánto falta, cuándo hay beneficio, el punto de equilibrio en algo tangible, cuánta gente compra en el mercado simulado, qué es probable, si las cuentas tienen fundamento, la nota y el siguiente paso (`/lanzamiento <slug>`).
