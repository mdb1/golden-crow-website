---
title: "Cobros: planes, pagos y panel de facturación"
description: "Llevá lo que le cobrás a cada cliente en Corvo: planes mensuales, packs y por clase, registrar pagos, el aviso de pago, el tablero de cobros y exportar en CSV."
audience: coaches
tags: ["coaches", "cobros", "pagos", "panel web", "app de coach"]
publishedAt: 2026-12-15
faq:
  - q: "¿Corvo cobra el dinero por mí?"
    a: "No. Cobros es un registro manual de lo que vos le cobrás a tus clientes: no procesa pagos ni se conecta con tarjetas, Mercado Pago ni bancos. Vos cobrás como siempre (efectivo, transferencia, lo que uses) y lo anotás acá. Lo que vos pagás por usar Corvo es otra cosa y está en la página de precios."
  - q: "¿Mi cliente ve su estado de pago en la app?"
    a: "No. Tu cliente no ve ningún dato de cobros en su app, ni un cartel de «vencido». Lo único que puede ver es el aviso de pago, si vos decidís mandárselo, y le llega como una imagen en el chat con vos."
  - q: "¿Qué pasa cuando un pago vence?"
    a: "El cliente pasa a «Vencido» en tu lista, aparece en «Necesitan atención» con «Pago vencido» y a vos te llega un aviso de «Cobros» a las 9 de la mañana. Al cliente no le llega nada automático."
  - q: "¿Puedo borrar un pago que registré mal?"
    a: "Se anula, no se borra: «Anular pago» lo deja en el historial marcado como «Anulado» y, si era el último pago activo, devuelve el vencimiento o las clases a como estaban. Los pagos nunca desaparecen del historial."
  - q: "¿En qué moneda trabaja?"
    a: "En la que uses vos. Cada plan tiene su moneda (por defecto ARS) y podés tener planes en más de una. El tablero muestra la moneda principal y agrega «También: …» con las otras."
related: ["coaches-hoy-y-atencion", "coaches-chat", "coaches-corvo-ia", "coaches-app-movil", "coaches-precios"]
appLinks: ["App de coach ▸ Cobros ▸ Tablero de cobros (menú)"]
showsExerciseGifs: false
draft: false
---

El cliente te paga la cuota el 5 por transferencia, otro te da efectivo después de la clase, un tercero compró un pack de 8 y vos no te acordás cuántas le quedan. Lo del entrenamiento lo tenés bajo control; lo de la plata vive en la memoria y en una planilla que alguien actualiza «después».

**Cobros** es el lugar donde Corvo guarda lo que vos le cobrás a cada cliente: su plan, cuándo vence, qué pagó y con qué. Una aclaración antes de empezar: es un registro, no una pasarela. Corvo no mueve dinero ni se conecta con tarjetas. Y no es lo que vos pagás por Corvo: eso está en [la página de precios](/gc-fitness/precios/).

## Qué es Cobros y cómo funciona

Está en dos lugares que comparten los mismos datos: en la app de coach, **Yo** ▸ **«Cobros»**; en el panel web, **Pagos** (**«Planes, cobros e historial de tus clientes»**), con las pestañas **«Tablero»**, **«Cobros»**, **«Planes»** e **«Historial»**.

![Pantalla Cobros de la app de coach con el resumen del mes y los clientes por estado](/gc-fitness/blog/coaches-cobros/01-cobros-ios-es.webp)

### Los planes

Un plan es cómo le cobrás a alguien. Hay seis tipos: **«Mensual»**, **«Pack de meses»** (de 2 a 24), **«Pack de clases»** (de 1 a 200), **«Por clase»**, **«Por rutina»** y **«Propio»**. Cada plan tiene **«Nombre del plan»**, **«Monto»**, moneda, una modalidad opcional (**«Online»**, **«Presencial»**, **«Mixto»**) y una **«Descripción»**. Tus planes viven en una biblioteca y se los asignás a cada cliente con **«Asignar plan»**, donde podés poner un precio distinto para esa persona, el **«Próximo vencimiento»** y **«Avisarme días antes»** (3 por defecto).

### El estado de cada cliente

Corvo calcula el estado solo, a partir del plan y de los pagos:

- **«Al día»**: faltan más días que tu aviso (**«Vence en 12 días»**) o, en un pack de clases, todavía quedan (**«5 clases disponibles»**).
- **«Vence pronto»**: entró en la ventana de aviso, o **«Vence hoy»**.
- **«Vencido»**: pasó la fecha (**«Vencido hace 4 días»**) o se acabaron las clases del pack.
- **«Sin plan»**: no le asignaste ninguno.

Ese estado aparece en la fila del cliente en **Clientes**, como motivo **«Pago vencido»** en **«Necesitan atención»**, y en la tarjeta **«Cobros»** de Hoy (**«Vencidos: 2 · Por vencer: 1»**). Todos los días a las 9 te llega un aviso con lo mismo, en el día que un cliente entra en «vence pronto» y a los 1, 7, 14 y 30 días de vencido. A tu cliente no le llega nada.

### Registrar un pago

**«Registrar pago»** pide **«Monto»** (prellenado con el precio del plan), **«Fecha»**, **«Medio de pago»** (**«Efectivo»**, **«Transferencia»**, **«Mercado Pago»**, **«Tarjeta»** u **«Otro»**), **«Qué cubre»** (meses, clases, **«Rutina»** u **«Otro»**) y una **«Nota»**. Según lo que cubre, el vencimiento corre hacia adelante o las clases se suman al saldo. **«Descontar clase»** resta una del pack. **«Anular pago»** lo deja en el historial como **«Anulado»**.

![Hoja Registrar pago en la app de coach con monto, fecha, medio de pago y qué cubre](/gc-fitness/blog/coaches-cobros/02-registrar-pago-android-es.webp)

### El aviso de pago

**«Aviso de pago»** arma una imagen con el nombre de tu cliente, el **«Plan»**, el **«Monto»**, **«Vence»** y tus **«Datos para el pago»** (el alias, CBU o link que cargaste una vez en **«Datos de cobro»**), y un texto: «Hola Ana! Te recuerdo el pago de $ 45.000 que vence el 5 de enero». Lo mandás con **«Enviar por el chat»**, **«Compartir por WhatsApp»**, **«Descargar imagen»** o **«Copiar texto»**. Tu cliente lo recibe como una imagen en el chat, como cualquier otro mensaje tuyo; no tiene botón de «pagar» ni ve nada más de Cobros.

![Vista previa del Aviso de pago con los datos para el pago y los botones para mandarlo](/gc-fitness/blog/coaches-cobros/03-aviso-de-pago-ios-es.webp)

### El tablero de cobros

**«Tablero y proyecciones»** abre el **«Tablero de cobros»**: **«Cobrado este mes»** (con **«vs. el mes pasado»**), **«Ingreso mensual recurrente»** (lo que suman tus planes periódicos activos, prorrateado por mes), **«Pagaron este mes»** (**«Nuevos: 2 · Bajas: 1»**) y **«Ticket promedio»**. Debajo, **«Cobrado por mes»** de los últimos 12 meses, **«Altas y bajas»**, **«Estado de los planes»**, **«Este mes por medio de pago»** y la **«Proyección»** a 3, 6 o 12 meses. Una baja es un cliente que pasó 30 días de su vencimiento sin pagar. La proyección sale de tus planes activos y de las bajas de los últimos 6 meses, y no suma clientes nuevos: es el piso, no el deseo.

![Tablero de cobros en el panel web con los indicadores del mes y el gráfico Cobrado por mes](/gc-fitness/blog/coaches-cobros/04-tablero-de-cobros-web-es.webp)

### Exportar y análisis con IA

**«Facturación y exportar»** filtra por mes, cliente, plan y medio, y **«Exportar CSV»** genera un archivo con fecha, cliente, monto, moneda, medio, qué cubre, plan, nota y estado (los anulados van marcados). Cubre los últimos 15 meses; el historial completo está en **«Historial»**.

**«Análisis con Corvo»** tiene dos botones: **«Analizar facturación con IA»** devuelve un resumen, **«Riesgos»** y **«Qué hacer»**; **«Imagen del mes»** arma una tarjeta para compartir con tres números y una recomendación. Tenés 5 análisis y 5 imágenes por mes. Corvo recibe sólo los totales del mes, sin nombres de clientes.

![Sección Análisis con Corvo del tablero con el resumen, los riesgos y la imagen del mes](/gc-fitness/blog/coaches-cobros/05-analisis-corvo-android-es.webp)

## Paso a paso

1. **Cargá tus datos de cobro.** En **Cobros** ▸ **«Datos de cobro»**: alias, CBU, banco o link, hasta 500 caracteres. Salen en cada aviso.
2. **Creá tus planes.** **«Planes»** ▸ **«Nuevo plan»**: tipo, nombre, monto y moneda. Dos o tres alcanzan para la mayoría.
3. **Asignale un plan a cada cliente.** Desde su ficha ▸ **«Pagos»** ▸ **«Asignar plan»**: elegí el plan, ajustá el precio si hace falta y poné el **«Próximo vencimiento»**.
4. **Cuando te paguen, registralo.** **«Registrar pago»** en la fila del cliente: monto, medio y **«Qué cubre»**. El vencimiento se corre solo.
5. **Unos días antes, mandá el aviso.** Cuando el estado pase a **«Vence pronto»**, **«Aviso de pago»** ▸ **«Enviar por el chat»**.
6. **A fin de mes, mirá el tablero.** **«Tablero y proyecciones»** y, si querés el archivo, **«Exportar CSV»**.

## Recomendaciones

- **Registrá el pago el mismo día.** Un pago anotado una semana tarde corre mal el vencimiento siguiente.
- **Usá «Qué cubre» con criterio.** Si alguien te paga dos meses juntos, poné 2 meses: el vencimiento salta solo y no tenés que acordarte.
- **El aviso es el recordatorio; no mandes dos.** Un aviso cuando vence pronto y, si hace falta, el texto de **«Recordar pago»** a la semana.
- **No le cuentes al cliente por el chat lo que te dice el tablero.** Las bajas y la proyección son para tus decisiones, no para presionar a nadie.
- **Separá lo que cobrás de lo que pagás.** Cobros es tu facturación con tus clientes. Lo que te cuesta Corvo son USD 2 por cliente activo por mes hasta 10 y USD 1 desde el 11, y se factura aparte.

Cuando el estado de pago está en la misma fila que el último entreno, dejás de perseguir la plata y volvés a hablar de entrenamiento. Los planes y precios para coaches están en [la página de precios](/gc-fitness/precios/).
