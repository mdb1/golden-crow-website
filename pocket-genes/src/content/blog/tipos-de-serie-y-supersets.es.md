---
title: "Tipos de serie, supersets y series sin peso"
description: "Normal, Calentamiento, Al fallo y Drop set; supersets con descanso por vuelta; series por tiempo; reps sin peso y RPE/RIR. Qué es cada cosa y cuándo usarla."
audience: usuarios
tags: ["entrenamiento", "tipos de serie", "supersets", "rpe"]
publishedAt: 2026-12-15
faq:
  - q: "¿Una serie de calentamiento cuenta para mis gráficos?"
    a: "Para el volumen y las series semanales, sí: toda serie registrada cuenta igual, sea del tipo que sea. El tipo es una marca para leer tu entrenamiento, no un multiplicador. Para los récords, no: una serie de calentamiento nunca es récord."
  - q: "¿Por qué las series de calentamiento no tienen número?"
    a: "Porque sólo las series normales llevan número. Una W, una F o una D muestran su letra y no consumen un número: si hacés W, 1, 2, D, 3, tus series de trabajo son tres, y la numeración lo dice."
  - q: "¿Cómo funciona el descanso en una superserie?"
    a: "En una superserie no descansás entre ejercicios: pasás de uno al otro y el descanso de la vuelta arranca al terminar el último del grupo. Ese descanso es el que tiene configurado el último ejercicio de la vuelta, y en el editor aparece como «Descanso de la superserie». «Descanso al terminar la superserie» es el que separa el grupo del ejercicio siguiente."
  - q: "¿Cómo registro dominadas o flexiones sin inventar un peso?"
    a: "Marcá el ejercicio como «Sin peso» en el menú del ejercicio. La fila pasa a «Sólo reps». Para el volumen, Corvo suma una fracción de tu peso corporal (una flexión cerca del 65 %, una dominada cerca del 95 %), siempre que hayas cargado tu peso; si no, cuenta 0 kg y te lo avisa."
  - q: "¿RPE o RIR? ¿Cuál elijo?"
    a: "Dicen lo mismo con otro número: RIR = 10 − RPE. Un RPE 8 son 2 repeticiones en reserva. Si te sale más natural pensar «me quedaban dos», elegí RIR; si estás acostumbrado a la escala de esfuerzo, RPE. Se cambia en Ajustes ▸ Entrenamientos ▸ «Esfuerzo por serie»."
related: ["entrenamiento-activo", "creador-de-rutinas", "calentamiento-y-calculadora-de-discos", "rpe-y-rir", "descanso-entre-series", "mis-records"]
appLinks: ["SetTypeInfoSheet / «¿Qué es cada tipo?»"]
showsExerciseGifs: false
draft: false
---

Hacés dos series livianas de press antes de las pesadas. Después del último set bajás el peso y seguís sin parar. Y las dominadas las anotás con «0 kg» porque la app pide un número. En tu cuaderno todo eso tenía sentido; en una tabla que cuenta series y kilos, se mezcla.

Corvo tiene un tipo para cada una de esas series y una forma de registrar lo que no entra en «reps × kilos»: series por tiempo, repeticiones sin peso y el esfuerzo que te costó cada una. Este post recorre todo eso en el orden en que te lo vas a cruzar.

## Los cuatro tipos de serie

Cada serie de un ejercicio puede ser de uno de cuatro tipos. En la tabla se distinguen por lo que muestra la columna del número:

- **Normal.** «Serie de trabajo estándar.» Lleva número: 1, 2, 3.
- **Calentamiento (W).** «Serie liviana de preparación. Cuenta para el volumen, pero no para los récords.» Letra W, naranja.
- **Al fallo (F).** «Serie llevada al fallo muscular — sin repeticiones en reserva.» Letra F, roja.
- **Drop set (D).** «Al llegar al fallo, bajá el peso y seguí sin descanso.» Letra D, violeta.

La numeración cuenta sólo las normales. Un ejercicio con W, 1, 2, D, 3 tiene tres series de trabajo y dos marcadas: así, de un vistazo, sabés cuántas series «de verdad» hiciste. Para el volumen y las series semanales, todas suman igual; el tipo te sirve a vos para leer el entrenamiento, no cambia la cuenta. La única excepción son los récords: una serie de calentamiento nunca lo es.

![Hoja «Tipos de serie» con las cuatro letras y su explicación](/gc-fitness/blog/tipos-de-serie-y-supersets/01-tipos-de-serie-hoja-ios-es.webp)

En el editor de rutinas, el menú «Tipo de serie» de cada fila tiene la entrada «¿Qué es cada tipo?», que abre esta misma hoja. En el entrenamiento activo, mantené presionado el número de la serie para cambiarle el tipo o borrarla.

## Supersets

Una superserie son dos o más ejercicios que hacés alternados, sin descanso entre ellos: una serie de A, una de B, y recién ahí descansás. En Corvo se arman en el editor o en el medio del entrenamiento, y en los dos casos quedan marcadas con una letra y un color: «Superset A», «Superset B».

El descanso cambia de lógica. En lugar de un descanso por ejercicio, hay uno por vuelta: el temporizador arranca al marcar la última serie del grupo, y la duración es la del **último ejercicio de la vuelta**. En el editor ese campo aparece como «Descanso de la superserie», y abajo «Descanso al terminar la superserie», que es el que separa al grupo del ejercicio que sigue. Durante el entrenamiento la tarjeta recuerda la regla con una línea: «Alterná los ejercicios».

![Dos ejercicios agrupados como «Superset A» en el editor de rutinas](/gc-fitness/blog/tipos-de-serie-y-supersets/02-superset-editor-android-es.webp)

## Series por tiempo

Una plancha o un dead hang no tienen repeticiones. Para esos ejercicios el tipo es «Por tiempo»: la fila muestra segundos en lugar de reps, y en el entrenamiento activo cada serie tiene su propio cronómetro. Tocás para arrancar, podés pausar y retomar, y al marcar el tick se guarda el tiempo que hiciste. «Ajustar tiempo» cambia la duración de esa serie sin editar la rutina. Si además querés distancia, «Registrar distancia» convierte la fila en «Tiempo + distancia».

Cambiar el tipo de un ejercicio en medio del entrenamiento es seguro: «Las series completadas conservan sus valores. El cambio se aplica a las series restantes.»

![Fila de una serie por tiempo con el cronómetro corriendo](/gc-fitness/blog/tipos-de-serie-y-supersets/03-serie-por-tiempo-ios-es.webp)

## Repeticiones sin peso

Dominadas, flexiones, fondos. El menú del ejercicio tiene la opción «Sin peso»: la fila pasa a «Sólo reps» y deja de pedir kilos. Para que esas series cuenten en el volumen, Corvo usa el «% del peso corporal para el volumen» del ejercicio: «una flexión carga cerca del 65%, una dominada cerca del 95%, una sentadilla cerca del 90%». Si nunca cargaste tu peso, la fila lo avisa, «Cuenta como 0 kg para el volumen porque no cargaste tu peso», con el botón «Cargar peso» al lado.

## Esfuerzo por serie: RPE y RIR

Dos series de 8 con 60 kg pueden ser muy distintas: una te dejó cuatro repeticiones en el tanque, la otra ninguna. Para anotar esa diferencia está «Esfuerzo por serie», en Ajustes ▸ Entrenamientos, con tres opciones: «Desactivado», «RPE (6–10)» y «RIR (repeticiones en reserva)». Con el modo prendido, cada fila muestra el chip «+ RPE» o «+ RIR»; tocarlo abre el selector, que te explica la escala: «10 = no te quedaba nada. 8 = podías hacer dos repeticiones más.» Tu coach lo ve en tu historial.

![Selector «Esfuerzo (RPE)» con los valores de 6 a 10](/gc-fitness/blog/tipos-de-serie-y-supersets/04-esfuerzo-rpe-android-es.webp)

## Paso a paso

1. **Abrí la rutina en el editor** desde Rutinas ▸ tu rutina ▸ «Editar».
2. **Tocá el número de una serie.** Se abre «Tipo de serie»: elegí Normal, «W — Calentamiento», «F — Al fallo» o «D — Drop set». La fila cambia de letra y color al momento.
3. **Para armar una superserie,** abrí el menú «…» del ejercicio y tocá «Configurar superset». En la hoja «Superset», marcá los ejercicios que van juntos (al menos dos) y «Guardar». «Quitar superset» deshace el grupo.
4. **Ajustá los descansos del grupo:** «Descanso de la superserie» para la vuelta y «Descanso al terminar la superserie» para el salto al ejercicio siguiente.
5. **Para un ejercicio sin peso,** en el mismo menú tocá «Sin peso». Para uno por tiempo, «Por tiempo».
6. **Guardá.** Aparece «Rutina guardada.»
7. **Durante el entrenamiento,** mantené presionado el número de una serie para cambiarle el tipo, y usá «Crear superserie…» en el menú del ejercicio si querés agrupar sobre la marcha: «Elegí al menos otro ejercicio. Los seleccionados quedarán juntos.»

## Recomendaciones

- **Marcá el calentamiento como W aunque sea una sola serie.** Así tu «Anterior» de la semana que viene muestra la serie de trabajo real, y no la liviana, en la fila 1.
- **Reservá «Al fallo» para la última serie.** Una F en cada serie no es más intenso: es menos volumen en las siguientes. La mayoría de las guías de entrenamiento dejan el fallo para el cierre del ejercicio.
- **Agrupá en superset ejercicios que no compiten.** Press con remo, curl con tríceps. Dos ejercicios del mismo músculo en superserie son más bien un drop set largo.
- **Si el descanso de la vuelta te queda corto, subí el del último ejercicio del grupo.** Es el que manda.
- **Elegí RPE o RIR y no cambies cada semana.** El valor sirve para comparar sesiones; si la escala cambia, la comparación se rompe.

Cada tipo existe porque en el gimnasio ya lo hacías. Lo único nuevo es que ahora la tabla lo entiende.
