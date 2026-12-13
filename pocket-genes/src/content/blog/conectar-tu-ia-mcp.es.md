---
title: "Conectá tu IA a Corvo (MCP)"
description: "Cómo conectar Claude Code, Codex u otra IA a tu cuenta de Corvo con MCP: qué puede leer y escribir, cómo generar el token, configurarlo y revocarlo."
audience: usuarios
tags: ["ia", "mcp", "ajustes", "rutinas", "privacidad"]
publishedAt: 2026-12-15
faq:
  - q: "¿Es lo mismo que Corvo, el coach con IA de la app?"
    a: "No. Corvo, el coach con IA, vive adentro de la app y lo usás desde ahí. MCP es al revés: tu propia IA (Claude Code, Codex, Claude Desktop, Cursor…) entra a tu cuenta con un token que generás vos. Las lecturas son las mismas que usa Corvo; las escrituras guardan con la misma forma que la app."
  - q: "¿Mi IA puede ver datos de otras personas?"
    a: "No. El token es tu identidad: cada pedido se resuelve sobre tu cuenta y nada más. Un id de otra persona responde igual que uno que no existe."
  - q: "¿Funciona con el plan gratis?"
    a: "Sí. Aplican los mismos límites que en la app: el plan gratis permite hasta 3 rutinas propias, y las rutinas bloqueadas por el plan no se pueden editar ni agendar por MCP."
  - q: "Tengo coach. ¿Qué puede tocar mi IA?"
    a: "Tus rutinas propias: crearlas, editarlas y agendarlas, igual que en la app. Las rutinas y los entrenamientos que te armó tu coach no se tocan por MCP."
  - q: "Perdí el token o lo pegué donde no debía. ¿Qué hago?"
    a: "Revocalo desde Ajustes ▸ Avanzado ▸ «Conectar tu IA (MCP)» con el botón «Revocar» y generá otro. La IA que lo usaba pierde el acceso al instante. No se puede deshacer, y tampoco hace falta: generar uno nuevo lleva diez segundos."
related: ["corvo-coach-con-ia", "creador-de-rutinas", "exportar-tus-datos-y-privacidad", "habitos-y-recordatorios", "calendario-y-tu-semana"]
appLinks: ["Ajustes ▸ Avanzado ▸ Conectar tu IA (MCP) (bajo el intro)"]
showsExerciseGifs: false
draft: false
---

Ya le pedís cosas a una IA todo el día: que te resuma, que te programe, que te organice la semana. Y cuando le preguntás «¿cómo viene mi entrenamiento?», no tiene idea, porque tus datos están en una app a la que no puede entrar.

Corvo abre esa puerta con MCP. Tu propia IA (Claude Code, Codex, Claude Desktop, Cursor o cualquier otro cliente MCP) puede leer tus entrenos, récords, peso y hábitos, y crear o agendar rutinas, siempre sobre tu cuenta y con una llave que vos controlás. Esta guía explica qué puede hacer, cómo conectarla y cómo cortarle el acceso.

## Qué es MCP y qué puede hacer en Corvo

MCP (Model Context Protocol) es un estándar abierto para que un asistente de IA use herramientas de otras aplicaciones. Corvo publica un servidor MCP remoto; tu IA se conecta a él con un token que generás en la app, y a partir de ahí puede llamar a dieciséis herramientas: diez de lectura y seis de escritura.

**Lo que puede leer**

- Tu perfil: nombre, plan, unidades, zona horaria, altura, último peso, edad.
- Tus últimos entrenamientos completados y tus récords por ejercicio (1RM estimado).
- Las series semanales por grupo muscular, los mismos números de tus gráficos de **Progreso**.
- Tu historial de peso, tus hábitos con rachas y cumplimiento, tu agenda de los próximos días.
- Tus rutinas, tu plan de nutrición vigente y el buscador de ejercicios.

**Lo que puede escribir**

- Crear una rutina propia (aparece en **Mis rutinas**, exactamente como si la hubieras armado en la app).
- Renombrar una rutina propia o reemplazar su lista de ejercicios.
- Agendarla (una vez, diaria, semanal o mensual) o sacarla del calendario.
- Cargar tu peso corporal.
- Marcar un hábito de hoy o de ayer como hecho.

**Lo que no puede, a propósito:** crear o editar hábitos, tocar la nutrición, mover o borrar entrenamientos, ni registrar un entrenamiento. Cada una de esas cosas tiene reglas en la app que no conviene duplicar todavía.

Tres cosas más que conviene saber antes de empezar:

- **El token es tu identidad.** Ninguna herramienta acepta un identificador de usuario; todo se resuelve a partir del token. Corvo guarda sólo un hash del token, nunca el token en claro.
- **Revocar es inmediato.** Un token revocado deja de funcionar en el siguiente pedido.
- **Hay topes:** 5 tokens activos por cuenta y 60 pedidos por minuto por token.

![Fila «Conectar tu IA (MCP)» en la sección Avanzado de Ajustes](/gc-fitness/blog/conectar-tu-ia-mcp/01-ajustes-avanzado-ios-es.webp)

## Paso a paso

1. En la app, abrí **Ajustes** ▸ **Avanzado** ▸ **«Conectar tu IA (MCP)»**.

   ![Pantalla «Conectar tu IA (MCP)» con la explicación y la sección Tus tokens](/gc-fitness/blog/conectar-tu-ia-mcp/02-conectar-tu-ia-android-es.webp)

2. Tocá **«Generar token»**. Ponele un nombre que reconozcas después, por ejemplo «Claude Code en la notebook», y tocá **«Generar»**.
3. Se abre **«Tu token»**. Leé el aviso en serio: *«Copialo ahora: es la única vez que lo vas a ver.»* Tocá **«Copiar»**.

   ![Hoja «Tu token» con el token y los fragmentos para Claude Code, Codex y otro cliente MCP](/gc-fitness/blog/conectar-tu-ia-mcp/03-tu-token-ios-es.webp)

4. **Claude Code.** Debajo del token, el bloque **Claude Code** dice «Pegalo en la terminal:». Es un solo comando:

   ```bash
   claude mcp add --transport http corvo https://us-central1-gcfitness-3476b.cloudfunctions.net/mcpServer \
     --header "Authorization: Bearer corvo_mcp_…"
   ```

5. **Codex.** El bloque **Codex** dice «Agregalo a tu configuración de Codex:». Va en `~/.codex/config.toml`, y el token en una variable de entorno:

   ```toml
   [mcp_servers.corvo]
   url = "https://us-central1-gcfitness-3476b.cloudfunctions.net/mcpServer"
   bearer_token_env_var = "CORVO_MCP_TOKEN"
   ```

   ```bash
   export CORVO_MCP_TOKEN="corvo_mcp_…"
   ```

6. **Otro cliente MCP** (Claude Desktop, Cursor, el que uses). El tercer bloque te da lo único que necesita cualquier cliente: la URL del servidor y el encabezado `Authorization: Bearer corvo_mcp_…`. Es un servidor Streamable HTTP sin estado. Dónde se pegan esos dos datos depende de cada cliente; buscá «servidor MCP remoto» o «custom connector» en su documentación.
7. Tocá **«Listo, ya lo copié»** y probá: preguntale a tu IA «¿qué entrené esta semana?» o «¿cuál es mi récord en sentadilla?».

   ![Claude Code respondiendo con los últimos entrenamientos leídos desde Corvo](/gc-fitness/blog/conectar-tu-ia-mcp/04-claude-code-ejemplo-web-es.webp)

8. Para cortar el acceso, volvé a **«Conectar tu IA (MCP)»**: cada token muestra cuándo se creó y su último uso. Tocá **«Revocar»** y confirmá. La IA que lo usaba pierde el acceso al instante.

## Recomendaciones

- **Un token por dispositivo o cliente, con nombre.** «Codex en la compu del trabajo» y «Claude Code en la notebook» se revocan por separado si uno se pierde.
- **Tratalo como una contraseña.** No lo pegues en chats ni lo subas a un repositorio; usá la variable de entorno. Si se filtró, revocalo primero y preguntá después.
- **Pedí lecturas antes que escrituras.** Que tu IA te lea los récords y las series por músculo es gratis en riesgo. Cuando le pidas crear o reemplazar una rutina, revisá la propuesta: al reemplazar la lista de ejercicios se pierden los supersets, los tipos de serie y las notas de la lista anterior.
- **Cuidado con «sacar del calendario» hoy.** El servidor no ve si tenés un entrenamiento en curso en el teléfono, así que por defecto deja la fecha de hoy en su lugar. Si tu IA te pregunta si querés incluir hoy, decile que sí sólo si no lo estás entrenando.
- **Revocá lo que no uses.** El tope son 5 tokens activos; «Nunca usado» al lado de un token es una pista.

Tus datos siguen siendo tuyos; MCP sólo le da a tu IA una llave que podés tirar cuando quieras. Si querés saber qué más puede hacer una IA con tu entrenamiento, el coach con IA de la app está en [Corvo, tu coach con IA](/gc-fitness/blog/corvo-coach-con-ia/).
