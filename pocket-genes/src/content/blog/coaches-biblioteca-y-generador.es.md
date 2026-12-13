---
title: "Biblioteca de rutinas y generador de entrenamientos"
description: "Rutinas reutilizables en Corvo: series, reps, descansos, superseries y notas; duplicar, generar una por objetivo y la biblioteca estándar de ejercicios."
audience: coaches
tags: ["coaches", "rutinas", "generador", "ejercicios", "panel web"]
publishedAt: 2026-12-15
faq:
  - q: "Si edito una rutina, ¿cambia lo que ya le asigné a mis clientes?"
    a: "Sólo si vos lo pedís. Cada asignación lleva una copia congelada de la rutina. Al guardar cambios en una rutina ya agendada, el panel pregunta «¿Aplicar los cambios a los entrenamientos agendados?» y elegís entre «Mantener los entrenamientos agendados» o actualizarlos. Los completados o en curso nunca se tocan."
  - q: "¿Qué hace el generador con el equipamiento que no marqué?"
    a: "Lo excluye por completo. Un ejercicio sólo entra si todo lo que necesita está en el equipo que elegiste, y lo mismo vale para los reemplazos que te ofrece. Si no marcaste barra, no aparece ningún ejercicio con barra. La banca y la barra de dominadas se infieren del nombre del ejercicio."
  - q: "¿Cuántos ejercicios puede tener una rutina?"
    a: "Hasta 30. El editor del panel muestra el contador («12/30») y el generador respeta el mismo tope."
  - q: "¿Puedo usar mis propios ejercicios?"
    a: "Sí. En Biblioteca ▸ Ejercicios de la app de coach (y en Ejercicios del panel) creás un ejercicio con nombre, músculo principal, descripción, instrucciones y un video tuyo de hasta 25 MB. Lo ven vos y tus clientes; se marca como «Propio»."
  - q: "¿Las rutinas estándar se pueden editar?"
    a: "No directamente: se abren en modo lectura. Tocá «Duplicar» y la copia aparece en «Mías», lista para editar."
related: ["coaches-asignar-rutinas", "coaches-empezar", "creador-de-rutinas", "ejercicios-personalizados-y-biblioteca", "tipos-de-serie-y-supersets", "coaches-precios"]
appLinks: ["App de coach ▸ Biblioteca ▸ Rutinas (menú)"]
showsExerciseGifs: true
draft: false
---

Tenés tres o cuatro estructuras que repetís con casi todos: un empuje, una tracción, una de piernas, una de cuerpo completo para el que viene dos veces por semana. Lo que cambia por cliente es el peso, una variante, un descanso. Y sin embargo, cada cliente nuevo arranca con una planilla en blanco.

La biblioteca de Corvo es para que eso se escriba una vez. Una rutina es una plantilla con ejercicios, series, reps, descansos, superseries y notas; la asignás a quien quieras, la duplicás para hacer variantes y, si estás en blanco, el generador te arma una a partir del equipamiento, los músculos y el estilo de trabajo. Esta guía cubre la biblioteca en el panel web y en la app de coach, el editor, el generador y la biblioteca estándar de ejercicios.

## Qué es la biblioteca y cómo funciona en Corvo

Conviene separar tres cosas:

- **Ejercicio.** Un movimiento, con nombre en español e inglés, músculo principal y secundarios, equipamiento y, en la biblioteca estándar, un GIF de demostración. Podés crear los tuyos.
- **Rutina.** La plantilla: una lista de hasta 30 ejercicios con su prescripción. Vive en tu biblioteca y no pertenece a ningún cliente.
- **Asignación.** Una fecha en el calendario de un cliente con una copia congelada de la rutina. Editar la rutina después no toca esa copia, salvo que vos lo pidas. El detalle está en [Asignar rutinas y recurrencias](/gc-fitness/blog/coaches-asignar-rutinas/).

En el **panel web**, la biblioteca es la página **Rutinas**: lista con **Nombre**, **Etiquetas**, **Ejercicios**, **Tiempo est.** y **Actualizado**, filtro «Filtrar por nombre o etiqueta» y, por fila, **Editar**, **Ver**, **Duplicar** y **Eliminar**. Las rutinas marcadas **Standard** son las de Corvo: se abren en modo lectura y se copian con **«Duplicar»**. La pestaña **Asignaciones** te muestra en qué clientes está cada rutina y su próxima fecha.

![Página Rutinas del panel web con la lista, las etiquetas y el botón Generador de rutinas](/gc-fitness/blog/coaches-biblioteca-y-generador/01-rutinas-portal-web-es.webp)

En la **app de coach**, la pestaña **Biblioteca** tiene cuatro secciones: **Rutinas**, **Hábitos**, **Nutrición** y **Ejercicios**. En Rutinas, los segmentos **Mías**, **Estándar** y **Generar**; por rutina, **Asignar**, **Duplicar** y **Eliminar**. Al duplicar una estándar, la app avisa «Copia creada en Mías».

## El editor de rutinas

Al tocar **«Nueva rutina»** en el panel, el **Constructor de entrenamiento** va en dos pasos: **«Paso 1 · Elegí ejercicios»** y **«Paso 2 · Configurá series, reps, kg y notas»**. Arriba van **Nombre**, **Descripción**, **Etiquetas** (con sugerencias: Empuje, Tracción, Piernas, Tren superior, Tren inferior, Cuerpo completo) y, si corresponde, el tipo Movilidad, que se ve con su etiqueta en el calendario pero no cuenta como entrenamiento.

Por ejercicio podés prescribir:

- **Series**, **Reps** y **Descanso entre series (s)**, más **Descanso entre ejercicios (s)**.
- **Detalle por serie**: reps y peso distintos en cada serie (por ejemplo 12, 10, 8, 6), con **«Copiar reps y peso a todas las series»** para el caso contrario.
- **Tipo de prescripción**: **⚖️ Reps × Peso** o **⏱ Tiempo (seg)** para planchas, isométricos y cardio. Con **«Sin peso»** la serie es sólo reps; con **«Distancia»** el cliente registra cuánto recorrió.
- **Grupo de superserie**: tocás una letra (A, B, C) para agrupar ejercicios; el bloque **Superserie A** tiene su **Descanso de la superserie (s)** entre rondas y **Descanso al terminar la superserie (s)**.
- **Notas del coach**: la indicación que tu cliente lee en el ejercicio («codos pegados», «frenar 2 segundos abajo»).

El orden se cambia arrastrando. El editor te muestra el tiempo estimado («~45 min») mientras armás.

![Editor de rutina del panel web con un ejercicio, sus series por fila y el grupo de superserie](/gc-fitness/blog/coaches-biblioteca-y-generador/02-editor-rutina-web-es.webp)

En la app de coach, **«Nueva rutina»** abre el mismo editor que usan tus clientes para sus propias rutinas, en modo coach: ejercicios, series, reps, descansos, superseries y notas, con el teléfono.

## Paso a paso: generar una rutina

1. En el panel, **Rutinas** ▸ **«Generador de rutinas»** (en la app, **Biblioteca** ▸ **Generar**).
2. **«¿Qué equipo hay disponible?»** Marcá el equipamiento o usá los **Combos rápidos**: Gimnasio completo, Peso libre, Casa, Equipo mínimo o Solo peso corporal.
3. **«¿Qué músculos trabajamos?»** Elegí grupos sueltos o un **Foco**: Cuerpo completo, Empuje, Tracción, Piernas, Tren superior, Tren inferior, Brazos, Core o Estiramiento / Movilidad.
4. **«¿Cuánto dura la rutina?»** **Por ejercicios** (una cantidad) o **Por tiempo** (los minutos que tiene tu cliente).
5. **«¿Qué estilo de rutina?»** Esto define series, reps y descansos: **Fuerza** (5×5, 180 s), **Hipertrofia** (4×10, 75 s), **Volumen**, **Resistencia**, **Principiante**, **Potencia** o **Circuito**.
6. Tocá **«Generar rutina»**. En **«Tu rutina generada»** ajustá **Series**, **Reps**, **Descanso (s)** y **Peso (kg)** por ejercicio, usá **«Cambiar:»** para reemplazar uno por otro del mismo músculo, **«Quitar»** o **«Agregar ejercicio»**. **«Regenerar»** te da otra variación con los mismos filtros.
7. Ponele nombre y tocá **«Guardar rutina»**. Desde «¡Rutina guardada!» podés **«Asignar a clientes»** directo, **«Ver en biblioteca»** o **«Generar otra»**.

![Generador de rutinas del panel web en el paso del equipamiento, con los combos rápidos](/gc-fitness/blog/coaches-biblioteca-y-generador/03-generador-web-es.webp)

Dos cosas que el generador hace siempre: reparte los ejercicios entre los músculos que elegiste (un «Empuje» alterna pecho, hombros y tríceps en vez de apilar cinco press) y **nunca** propone un ejercicio cuyo equipamiento no marcaste, ni en la rutina ni en los reemplazos. Tus ejercicios favoritos van primero.

## La biblioteca de ejercicios

En **Biblioteca** ▸ **Ejercicios** (app) o **Ejercicios** (panel) está todo lo que podés prescribir. Los filtros son **Todos**, **Estándar**, **Míos** y **Favoritos**, más **Músculo** y **Equipo**. La biblioteca estándar trae los movimientos con GIF, nombre en los dos idiomas e instrucciones; los GIFs son de wger (CC BY-SA).

**«Nuevo ejercicio»** pide **Nombre** y **Músculo principal** (obligatorios), **Descripción**, **Instrucciones** y, una vez guardado, un **Video**: **«Grabar video»** o **«Elegir de la galería»**, hasta 25 MB comprimido. Tus ejercicios se marcan **Propio** y los ven tus clientes en las rutinas donde los uses.

![Biblioteca de ejercicios de la app de coach con los filtros y un ejercicio estándar con su GIF](/gc-fitness/blog/coaches-biblioteca-y-generador/04-ejercicios-app-coach-android-es.webp)

## Recomendaciones

- **Pocas rutinas, muchas asignaciones.** Las variantes por cliente (menos descanso, una serie más) van en «Ajustes por cliente» al asignar, no en una copia nueva de la rutina.
- **Etiquetá desde el día uno.** Con treinta rutinas, «Filtrar por nombre o etiqueta» es la diferencia entre encontrar y buscar.
- **Duplicá la estándar más parecida.** Es más rápido quitar dos ejercicios de una rutina Standard que armar una desde cero.
- **Usá el generador para la hoja en blanco, no para el cliente de dos años.** Te da una base coherente en un minuto; después la retocás con lo que sabés de esa persona.
- **Grabá tu propio video donde el GIF no alcanza.** Un ejercicio «Propio» con tu técnica vale más que el nombre perfecto.

Cuando la biblioteca está armada, asignar deja de ser escribir y pasa a ser elegir. Si todavía no tenés cuenta de coach, los planes están en [la página de precios](/gc-fitness/precios/).
