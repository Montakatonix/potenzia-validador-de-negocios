---
name: consejo
description: Un consejo de 5 asesores con miradas distintas vota la idea de negocio (nota de 0 a 5, sí o no, y por qué), incluido un competidor que intenta copiarla o tumbarla. Úsala justo después de crear la ficha de la idea, o cuando el usuario pida una primera opinión, "qué te parece mi idea" o una evaluación rápida.
argument-hint: "[proyecto]"
allowed-tools: Bash(node herramientas/proyecto.mjs *)
---

# El consejo vota

Proyecto: $ARGUMENTS (si está vacío, usa el que devuelva `node herramientas/proyecto.mjs ultimo`)

Es la primera criba, solo con la ficha. Sirve para detectar pronto lo que puede tumbar la idea y decidir qué tienen que mirar con lupa las fases siguientes. Al final, /veredicto vuelve a reunir al consejo con todos los datos.

## 1. Lee

`01-idea.md` y `notas.md` del proyecto, y cualquier fase ya hecha.

## 2. Los 5 asesores

Adapta cada perfil al sector y al lugar de la idea (el veterano de una croquetería es un hostelero de esa ciudad; el de una app, un fundador de software):

1. **La inversora escéptica**: cuánto puede perderse y ganarse, en cuánto tiempo, y si el fundador aguanta meses sin ingresos.
2. **El veterano del sector**: 15 años en ese negocio. Conoce los costes ocultos, los márgenes reales y el día a día.
3. **La clienta objetivo**: el cliente principal de la ficha. ¿Cambiaría lo que hace hoy por esto? ¿Cuántas veces?
4. **La experta en operaciones y normativa**: permisos, local, proveedores, logística y plazos.
5. **El competidor**: el dueño del negocio más parecido que ya existe cerca (en una croquetería, el bar de enfrente). Explica cómo lo copiaría o lo aplastaría, y con qué.

## 3. Votación

Escribe la evaluación de cada asesor por separado, con su voz, antes de calcular nada. Cada uno da:

- **Nota de 0 a 5**, con un decimal, según la escala de `CLAUDE.md`.
- **Voto**: SÍ (lo haría o lo financiaría así) o NO.
- **Razón principal**: concreta y de esta idea, no genérica. Bien: "la caja de 18 € compite con 6 croquetas y una caña por 7 € en el bar de al lado". Mal: "hay mucha competencia".
- **Lo que más le preocupa.**
- **La pregunta que haría.**
- **Qué le haría cambiar el voto.**

Que sean independientes: si alguno discrepa, que lo diga claro. No los fuerces a estar de acuerdo ni a discrepar.

La nota de la fase es la media de las 5 notas, con un decimal.

## 4. Guarda

`proyectos/<slug>/consejo.json`:

```json
{
  "ronda_1": {
    "fecha": "AAAA-MM-DD",
    "votos": [
      {"asesor": "La inversora escéptica", "nota": 3.5, "voto": "SÍ", "razon": "...", "preocupacion": "...", "pregunta": "...", "cambiaria_si": "..."}
    ],
    "media": 3.6,
    "si": 4,
    "no": 1
  }
}
```

`proyectos/<slug>/02-consejo.md`, con el bloque inicial de `CLAUDE.md` (`fase: consejo`, nota = la media) y estas secciones:

- **Resultado**: "3,6/5 · 4 votos a favor y 1 en contra", y el argumento del voto en contra (o de la nota más baja) en una frase.
- **Tabla de votos**: asesor, nota, voto y razón principal.
- **Cada asesor**: un párrafo corto con su preocupación, su pregunta y qué le haría cambiar de voto.
- **Lo que tienen que comprobar las siguientes fases**: 3-6 preguntas, cada una con la fase que la responde (/espia, /clientes, /precio, /operaciones, /finanzas...).

Bloqueantes: solo si un asesor detecta algo que impide abrir tal cual (algo ilegal, un permiso imposible). Las dudas van como preguntas, no como bloqueantes.

## 5. Termina

Ejecuta `node herramientas/proyecto.mjs estado <slug>`, corrige los avisos y responde con la nota, el resultado de la votación, el argumento del voto en contra y el siguiente paso: `/espia <slug>`.
