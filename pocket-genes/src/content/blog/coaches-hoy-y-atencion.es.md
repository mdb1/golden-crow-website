---
title: "Hoy: la lista de atención y el resumen semanal"
description: "Qué pone a un cliente en «Necesitan atención» en la app de coach y en el panel web, qué hacer con cada señal y cómo pedirle a Corvo el resumen de su semana."
audience: coaches
tags: ["coaches", "seguimiento", "app de coach", "panel web", "corvo ia"]
publishedAt: 2026-12-15
faq:
  - q: "¿Qué pone exactamente a un cliente en «Necesitan atención»?"
    a: "Cualquiera de estas señales: sin actividad hace 72 horas (ni entrenamiento, ni hábito, ni foto), nada asignado para hoy y los próximos 3 días, entrenamientos de la última semana sin registrar, pago vencido, nutrición por debajo del 60 % en los últimos 7 días, o mensajes sin leer. En la app de coach se suman tres avisos más: subió su peso o sus fotos porque se lo pediste, o dejó una nota en un entrenamiento."
  - q: "¿Por qué en Hoy veo cinco y en el panel web veo más?"
    a: "Hoy muestra los cinco más urgentes para que la pantalla sea una lista de llamados, no un informe. «Ver todos» (o «Y N más») abre la lista completa con el motivo de cada uno. El panel web los muestra todos en Inicio, de a diez, y en Clientes con el filtro «Necesitan atención»."
  - q: "¿El resumen de la semana se genera solo?"
    a: "No. Lo generás vos desde la ficha del cliente con «Generar resumen», y queda guardado para esa semana: si lo volvés a abrir no gasta nada. Tenés 20 generaciones por día entre todos tus clientes; «Regenerar» cuenta como una más."
  - q: "¿Mi cliente ve el resumen o la lista de atención?"
    a: "No. Las dos cosas son sólo tuyas. El resumen se arma con los datos que ya ves de tu cliente y nunca con su conversación privada con Corvo ni con sus fotos de progreso."
  - q: "¿Qué es «Sin actividad hace 3 días» si entrenó anteayer?"
    a: "La señal mira las últimas 72 horas y cuenta entrenamientos registrados, hábitos marcados y fotos de progreso. Si el último registro quedó justo afuera de esa ventana, aparece; en cuanto registre algo, desaparece."
related: ["coaches-app-movil", "coaches-seguimiento", "coaches-chat", "coaches-corvo-ia", "coaches-cobros", "coaches-asignar-rutinas"]
appLinks: ["App de coach ▸ Hoy (menú)"]
showsExerciseGifs: false
draft: false
---

Con cuatro clientes sabés de memoria quién anda flojo. Con veinte, el que se te escapa es siempre el que no escribe: no manda audios, no pregunta, y cuando te das cuenta hace dos semanas que no entrena.

La pestaña **Hoy** de la app de coach y la página **Inicio** del panel web están para eso: antes de que abras un chat, ya sabés quién necesita algo y por qué. Esta guía explica cada señal, qué hace Corvo con ella y cómo pedir el resumen semanal de un cliente cuando la señal no alcanza.

## Qué es Hoy y cómo funciona

**Hoy** es la primera pestaña de la app de coach. De arriba a abajo tiene:

- **«Necesitan atención»**: hasta cinco clientes, el más urgente primero, cada uno con su motivo y un botón directo.
- **«Actividad reciente»**: los entrenamientos que tus clientes terminaron en los últimos 3 días, con sus récords y notas. Podés reaccionar con 💪, 🔥 o 👏 o tocar **«Responder»**: la reacción llega al chat como un mensaje tuyo.
- **«Cobros»**, cuando hay algo que revisar: **«Vencidos: N · Por vencer: N»**.
- **«Tu entrenamiento de hoy»**: tu propia rutina, con **«Listo en el reloj»** si tenés el reloj.
- Los cumpleaños del día (**«Hoy cumple años»** ▸ **«Saludar»**), **«Entrenamientos de hoy»** de tus clientes y tus **«Pendientes»**.

![Pestaña Hoy de la app de coach con la lista Necesitan atención y la actividad reciente](/gc-fitness/blog/coaches-hoy-y-atencion/01-hoy-ios-es.webp)

### Qué pone a un cliente en la lista

La lista se calcula en el servidor con una sola consulta cuando abrís Hoy, para todos tus clientes (hasta 150; si tenés más, la pantalla te dice **«Revisé tus primeros 150 clientes.»**). Son seis señales compartidas con el panel web, en este orden de urgencia:

1. **«Sin actividad hace 3 días»**: ningún entrenamiento registrado, ningún hábito marcado y ninguna foto de progreso en las últimas 72 horas. Un cliente que nunca registró nada también entra.
2. **«Nada asignado para los próximos días»**: ni un entrenamiento asignado ni un hábito programado para hoy ni para los próximos 3 días.
3. **«N entrenamientos sin registrar esta semana»**: entrenamientos agendados en los 7 días anteriores a hoy que no se completaron. Hoy no cuenta: todavía puede hacerlo.
4. **«Pago vencido»**: la fecha de su plan pasó o se le acabaron las clases del pack. «Vence pronto» no es motivo.
5. **«Nutrición por debajo del 60 % esta semana»**: tiene una fase de nutrición vigente y marcó menos del 60 % de las comidas de los últimos 7 días.
6. **«N mensajes sin leer»**: te escribió y no lo leíste.

La app de coach agrega tres avisos propios, que no son problemas sino cosas nuevas para mirar: **«Subió su peso · se lo pediste»**, **«Subió fotos de progreso · se las pediste»** (sólo si usaste **«Pedir peso»** o **«Pedir fotos»** en la ficha, y durante 7 días) y **«Dejó una nota en un entrenamiento»**.

Cada fila tiene un botón según el motivo: **«Asignar»** si no tiene nada asignado; **«Escribirle»** si está inactivo, perdió entrenamientos o te escribió; **«Ver ficha»** para el pago, la nutrición y lo nuevo. Si un cliente tiene varias señales, la fila muestra la más urgente y la lista completa agrega **«También: …»** con el resto.

![Lista completa Necesitan atención en la app de coach con el motivo y las señales secundarias de cada cliente](/gc-fitness/blog/coaches-hoy-y-atencion/02-necesitan-atencion-android-es.webp)

### Lo mismo en el panel web

En **Inicio** del panel ves los indicadores de la semana (**«Clientes activos»**, **«Adherencia promedio»**, **«Entrenamientos esta semana»** y **«Necesitan atención»**) y debajo **«Necesitan tu atención (N)»**, con las mismas seis señales y la última acción real de cada cliente. **«Ver en Clientes»** abre el plantel con el filtro **«Necesitan atención»**. El panel no muestra los tres avisos extra de la app (peso, fotos, nota).

![Inicio del panel web con los indicadores de la semana y la lista Necesitan tu atención](/gc-fitness/blog/coaches-hoy-y-atencion/03-inicio-web-es.webp)

### El resumen de la semana, por cliente

Cuando una señal no te alcanza para decidir, en la ficha del cliente (app de coach y panel web) está **«Resumen de la semana (IA)»**. Tocás **«Generar resumen»** y Corvo arma, con los datos de los últimos 7 días que ya ves de tu cliente, un titular y seis secciones: **Adherencia**, **Volumen**, **Récords**, **Hábitos**, **Nutrición** y **Peso corporal**, más una lista **«Para revisar»**. Nunca lee su conversación privada con Corvo ni sus fotos.

Tenés **20 resúmenes por día** entre todos tus clientes; el contador **«Te quedan N de 20 hoy»** está en la tarjeta. Un resumen ya generado queda guardado para esa semana y abrirlo de nuevo no gasta nada; **«Regenerar»** sí cuenta.

![Tarjeta Resumen de la semana (IA) en la ficha de un cliente, con las secciones y el botón Regenerar](/gc-fitness/blog/coaches-hoy-y-atencion/04-resumen-semana-ia-ios-es.webp)

## Paso a paso

1. **Abrí Hoy.** La lista **«Necesitan atención»** ya está calculada: no hay nada que configurar.
2. **Resolvé de arriba hacia abajo.** El orden es el de urgencia. Un **«Sin actividad hace 3 días»** va antes que un mensaje sin leer.
3. **Usá el botón de la fila.** **«Asignar»** abre la hoja de asignar rutina para ese cliente; **«Escribirle»** abre su chat; **«Ver ficha»** abre su ficha completa.
4. **Si hay más de cinco, tocá «Ver todos».** La lista completa muestra a todos, con **«También: …»** para las señales secundarias. Deslizá hacia abajo para recalcular.
5. **Para un caso dudoso, pedí el resumen.** En la ficha ▸ **«Resumen de la semana (IA)»** ▸ **«Generar resumen»**. Leé primero **«Para revisar»**.
6. **Reaccioná a lo bueno.** En **«Actividad reciente»**, un 💪 a un entrenamiento terminado le llega al chat como **«💪 ¡Bien ahí con «Pierna A»!»**. Cuesta un toque y se nota.
7. **Anotá lo que no entra en ninguna señal.** **«Pendientes»** ▸ **«Agregá un pendiente»**: «preguntarle a Ana por la rodilla», con repetición **«Única»**, **«Diaria»**, **«Semanal»** o **«Mensual»** si hace falta.

![Actividad reciente en la app de coach con las reacciones y el botón Responder](/gc-fitness/blog/coaches-hoy-y-atencion/05-actividad-reciente-android-es.webp)

## Recomendaciones

- **Hoy a la mañana, cinco minutos.** La lista está pensada para vaciarse, no para leerse. Si **«Todos están al día.»**, cerrá la app.
- **«Nada asignado» es tuyo, no del cliente.** Es la única señal que arreglás sin hablar con nadie: asignale la semana y desaparece.
- **No persigas al inactivo con un sermón.** El **«Empujoncito»** de la ficha manda «¿Cómo venís con el entrenamiento esta semana?». Alcanza para la mayoría.
- **El pago vencido no interrumpe nada.** El cliente no ve ningún aviso automático: lo que hagas con esa señal lo decidís vos en [Cobros](/gc-fitness/blog/coaches-cobros/).
- **Gastá los resúmenes en los que no entendés.** Veinte por día son muchos si los usás para los dos o tres clientes que te hacen dudar, y pocos si los generás para todos cada lunes.

Cuando la lista queda vacía dos días seguidos, el seguimiento está funcionando: nadie se te escapó. Los planes y precios para coaches están en [la página de precios](/gc-fitness/precios/).
