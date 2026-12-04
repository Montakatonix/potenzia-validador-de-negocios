---
name: idea
description: Recoge una idea de negocio y crea su ficha (proyectos/<slug>/01-idea.md) con los datos clave y las hipótesis que hay que comprobar. Úsala cuando el usuario diga "tengo una idea", "nuevo proyecto", describa un negocio que quiere montar o pase un archivo con una idea. Es siempre la primera fase.
argument-hint: "[descripción de la idea o ruta a un .md]"
allowed-tools: Bash(node herramientas/proyecto.mjs *)
---

# Ficha de la idea

Idea: $ARGUMENTS

La ficha es la base de todas las fases. Si aquí falta el lugar, el dinero disponible o lo que necesitas ganar, las demás fases trabajan a ciegas.

## 1. Reúne la información

Si el argumento es la ruta de un archivo (o el usuario adjunta uno), léelo entero, sin resumirlo: al crear el proyecto, pásalo con `--archivo <ruta>` para que quede guardado entero en `entrada/documento.md` y lo lean todas las fases. Si está vacío, pide al usuario que describa la idea.

Estos son los datos clave; saca de la descripción todo lo que puedas:

1. **Qué vendes**: producto o servicio, y en qué formato.
2. **A quién**: el cliente principal.
3. **Tipo y lugar**: **físico** (local, puesto o servicio en persona: país, ciudad y barrio), **online** sin tienda física (web propia, marketplace, app o redes, y a qué países vende) o **mixto** (las dos cosas).
4. **Cómo vendes y cobras**: en el local, envío a casa, descarga, a empresas...; venta suelta o **suscripción** (una cuota cada mes).
5. **El precio** que tenías pensado.
6. **El dinero propio** que puedes poner para arrancar.
7. **Lo que necesitas ganar al mes** para que te merezca la pena, y **el sueldo que te pagarás** al principio (si dice que no cobrará, es 0: lo que quiere ganar es un objetivo, no un coste).
8. **Tu dedicación y experiencia**: jornada completa o no, qué sabes hacer, quién más está.
9. **Nombre**, si ya tienes uno.

Si faltan los puntos 3, 6 o 7, pregúntalos: cambian el resultado. Si no está claro si es físico u online, pregúntalo también: cambia la competencia, el mercado, los permisos y las cuentas. Del resto, pregunta solo lo que no se pueda suponer con sensatez. Todo en un solo mensaje, como mucho 6 preguntas, cada una con un ejemplo de respuesta para que contestar sea rápido. Si el usuario dice "sin preguntas" o "decide tú", supón y marca `[SUPUESTO]`.

## 2. Crea el proyecto

```
node herramientas/proyecto.mjs nuevo "<nombre corto y descriptivo>" [--archivo <ruta del archivo que pasó>]
```

Usa un nombre que describa la idea ("Croquetería en Lavapiés"), no el nombre comercial, que puede cambiar en la fase de marca. Apunta el `slug` que devuelve. Si dice "YA EXISTÍA", pregunta si quiere actualizar ese proyecto o crear otro con otro nombre.

## 3. Escribe `proyectos/<slug>/01-idea.md`

```markdown
---
fase: idea
proyecto: <slug>
fecha: <AAAA-MM-DD>
tipo: fisico                      # fisico, online o mixto
modelo: venta                     # venta o suscripcion
mercado: "<la zona (Lavapiés, Madrid) o los países (España y Portugal, online)>"
resumen: "<la idea en una frase>"
---
# <Nombre de la idea>

<La idea en 2-3 frases, como se la contarías a un amigo.>

## Datos clave

| Dato | Valor |
|---|---|
| Qué vendes | ... |
| Cliente principal | ... |
| Tipo de negocio | Físico / Online / Mixto |
| Lugar o mercado | ... |
| Canal de venta | ... |
| Modelo | Venta suelta / Suscripción |
| Precio pensado | ... |
| Dinero propio disponible | ... |
| Necesitas ganar al mes | ... |
| Dedicación y equipo | ... |
| Nombre provisional | ... |
| Moneda e impuesto de venta | EUR, IVA 10 % [SUPUESTO] |

## Por qué podría funcionar

<2-4 puntos: ventajas reales, no deseos.>

## Hipótesis que hay que comprobar

Las 5 suposiciones de las que depende todo, de la más arriesgada a la menos, cada una con la fase que la comprueba:

1. <"Al menos 40 personas al día compran una caja de 12 € en un local de barrio"> → /clientes, /finanzas
2. ...

## Supuestos

<Lo que has supuesto porque el usuario no lo dijo, cada línea con [SUPUESTO].>
```

Para el impuesto de venta, usa el que corresponda a ese país y actividad y márcalo `[SUPUESTO]` si no lo has comprobado: /precio lo confirmará.

## 4. Termina

Ejecuta `node herramientas/proyecto.mjs estado <slug>` y responde con la idea en una frase, las 3 hipótesis más arriesgadas y el siguiente paso: `/consejo <slug>`, o `/validar <slug>` para hacer el resto de fases seguidas.
