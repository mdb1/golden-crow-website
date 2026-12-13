---
title: "Exportar tus datos y privacidad"
description: "Bajá todo lo que cargaste en Corvo en CSV o JSON, entero o por partes. Qué incluye el archivo, qué guardamos, quién lo ve y cómo borrar la cuenta."
audience: usuarios
tags: ["privacidad", "exportar", "cuenta"]
publishedAt: 2026-12-15
faq:
  - q: "¿CSV o JSON?"
    a: "CSV si lo vas a abrir en Excel, Numbers o Google Sheets: una tabla por archivo, dentro de un .zip. JSON si lo vas a llevar a otra app o a un script: un solo archivo con todos los campos. Si elegís «Todo» en CSV, el .zip trae además el JSON completo, así que no tenés que elegir dos veces."
  - q: "¿Cuánto tarda?"
    a: "Normalmente unos segundos; el archivo se arma en nuestro servidor y vuelve a tu teléfono en la misma pantalla. Si tu historial es enorme y el archivo supera el tamaño que podemos devolver de una vez, la app te pide exportarlo por partes."
  - q: "¿Las fotos de progreso vienen en la exportación?"
    a: "No las imágenes: el archivo incluye la fila de cada foto con su fecha y ángulo, pero no los bytes. Las fotos las ves y descargás desde la app."
  - q: "¿Qué pasa con mis datos si tengo coach?"
    a: "Tu coach ve tus entrenamientos, hábitos, métricas, fotos de progreso y el chat: ése es el servicio. Lo que escribe en sus notas privadas sobre vos es suyo y no está en tu exportación. Si borrás la cuenta, deja de ver todo."
  - q: "Borré la cuenta, ¿se borra todo al instante?"
    a: "La eliminación desde la app es inmediata y definitiva: perfil, entrenamientos, hábitos, métricas, fotos, chat y tokens de notificación. Queda un registro mínimo anonimizado y tu @usuario reservado 90 días para que nadie se haga pasar por vos."
related: ["conectar-tu-ia-mcp", "corvo-coach-con-ia", "salud-y-health-connect", "plan-gratis-y-premium", "fotos-de-progreso"]
appLinks: ["DataExportView (pie)"]
showsExerciseGifs: false
draft: false
---

Dos años de entrenamientos anotados son dos años de tu vida. Si mañana querés cambiar de app, mostrárselos a un entrenador nuevo o simplemente abrirlos en una planilla y mirar, tienen que ser tuyos de verdad: no una pantalla, un archivo.

En Corvo la exportación es una pantalla de Ajustes, sin pedidos por email ni esperas. Y como la privacidad es la otra mitad de la misma pregunta, acá también va qué guardamos, quién lo ve y cómo se borra la cuenta.

## Qué hace «Exportar mis datos»

Está en Ajustes ▸ Cuenta ▸ **Exportar mis datos** («Entrenamientos, récords, nutrición y más»). La pantalla tiene dos decisiones:

**Qué exportar.** «Todo» es la primera opción y la que viene marcada. Debajo, una porción cada una:

- **Entrenamientos** — cada entrenamiento y cada serie.
- **Récords por ejercicio** — peso máximo, mejor 1RM y más repeticiones, con su fecha.
- **Volumen** — por ejercicio y por semana.
- **Nutrición** — tus planes y lo que registraste cada día.
- **Hábitos** — tus hábitos y cada registro.
- **Cuerpo** — peso, altura y pasos diarios (y las medidas corporales).

**Formato.** «CSV»: una tabla por archivo, dentro de un .zip; se abre en Excel, Numbers o Google Sheets. «JSON»: un solo archivo con todos los campos, ideal para desarrolladores y otras apps. Los pesos están en kilogramos.

![Pantalla «Exportar mis datos» con las opciones Qué exportar y Formato](/gc-fitness/blog/exportar-tus-datos-y-privacidad/01-exportar-mis-datos-ios-es.webp)

El archivo lo arma nuestro servidor, con la misma lista de «qué es tuyo» que recorre la eliminación de cuenta. Es a propósito: lo que te devolvemos y lo que borramos es el mismo conjunto, y un test lo verifica. Por eso iOS y Android entregan exactamente el mismo archivo.

## Qué trae el .zip

Con «Todo» en CSV, el .zip incluye estas tablas, con sus nombres literales: `workouts.csv`, `workout_sets.csv`, `exercise_records.csv`, `exercise_history.csv`, `exercise_volume.csv`, `weekly_volume.csv`, `body_weight.csv`, `height.csv`, `body_measurements.csv`, `daily_steps.csv`, `habits.csv`, `habit_logs.csv`, `nutrition_plans.csv`, `nutrition_logs.csv`, `goals.csv`, más `corvo-export.json` con todo sin pérdida. Una porción trae sólo sus tablas: por ejemplo «Volumen» son `exercise_volume.csv` y `weekly_volume.csv`.

Los récords y el volumen se calculan con la misma regla que usa la app, incluida la fracción de peso corporal en los ejercicios con tu propio peso, así que los números del archivo coinciden con los de tus gráficos.

Lo que no viene, y por qué:

- **Las notas privadas de tu coach**: son suyas, y tampoco las ves en la app.
- **La biblioteca de rutinas de tu coach**: sí vienen tus rutinas propias, y lo que te asignó queda dentro de cada asignación.
- **Lo que borraste en la app**: borrado está.
- **Las imágenes**: cada foto de progreso figura con su fila, no con sus bytes.
- **Datos operativos**: tokens de notificaciones, contadores, credenciales de MCP.

![Archivo exportado abierto en una planilla](/gc-fitness/blog/exportar-tus-datos-y-privacidad/02-archivo-planilla-android-es.webp)

## Paso a paso

1. **Abrí Ajustes ▸ Cuenta ▸ Exportar mis datos.**
2. **Elegí qué exportar.** Dejá «Todo» o marcá una porción.
3. **Elegí el formato**, CSV o JSON.
4. **Tocá «Exportar».** Vas a ver «Preparando tu archivo…» unos segundos.
5. **Mandalo a donde quieras.** Se abre la hoja de compartir del sistema con el archivo: Archivos, Drive, mail, AirDrop. Nada se comparte hasta que elijas adónde.

Si la app dice «Tus datos son demasiados para un solo archivo», exportá por partes: Entrenamientos primero, después el resto.

## Qué guardamos y quién lo ve

La [política de privacidad](/gc-fitness/privacy/) lo detalla; el resumen honesto es éste:

- **Guardamos** tu cuenta (nombre, email, foto del inicio de sesión), tus entrenamientos, hábitos, métricas corporales, récords y objetivos, tus fotos de progreso, el chat con tu coach, tu conversación con Corvo IA, tus compras y datos técnicos de la app (token de notificaciones, informes de fallos, eventos de uso). No usamos identificadores publicitarios.
- **Lo ve tu coach**, si tenés uno: entrenamientos, hábitos, métricas, fotos de progreso y mensajes. Es el servicio.
- **Lo procesa Google Firebase** como infraestructura. Si activás Corvo IA, tus mensajes y los datos necesarios para responderte van a Anthropic, que no los usa para entrenar modelos. Es opcional y se activa sólo si lo aceptás.
- **Nunca** se venden ni se usan para publicidad.

![Pantalla «Eliminá tu cuenta» con el campo para escribir ELIMINAR](/gc-fitness/blog/exportar-tus-datos-y-privacidad/03-eliminar-cuenta-ios-es.webp)

## Borrar la cuenta

También desde la app, al final de Ajustes: «Eliminar cuenta». La pantalla «Eliminá tu cuenta» te explica qué pasa («Esto elimina de forma permanente tu perfil, entrenamientos, hábitos y chats. Tu coach ya no va a ver tus datos. No se puede deshacer.»), te pide escribir ELIMINAR y habilita «Eliminar mi cuenta». Al tocarlo arranca una cuenta regresiva de 5 segundos con un botón Cancelar; si la dejás correr, ves «Cuenta eliminada.» y la sesión se cierra.

Si ya no tenés acceso a la app, escribí a support@goldencrowvs.com desde el email de tu cuenta con el asunto «Eliminar cuenta Corvo»; se procesa dentro de los 30 días. Qué se borra y qué queda está en [la página de eliminación](/gc-fitness/delete-account/).

## Recomendaciones

- **Exportá antes de borrar.** La eliminación es inmediata y no hay copia de respaldo de tu lado si no la hiciste vos.
- **Elegí «Todo» en CSV** si no sabés qué vas a necesitar: trae las tablas y el JSON completo.
- **Guardá una copia cada tanto**, por ejemplo con cada reporte anual. Un archivo de diciembre es un cierre tan bueno como el resumen.
- **Mirá `exercise_records.csv` antes que nada.** Es la tabla que más gente quiere: tu mejor marca por ejercicio, con fecha.

Tus datos son tuyos. La exportación existe para que eso no sea una frase de política de privacidad, sino un archivo en tu teléfono.
