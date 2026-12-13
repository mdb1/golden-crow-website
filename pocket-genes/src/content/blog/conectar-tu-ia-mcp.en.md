---
title: "Connect your AI to Corvo (MCP)"
description: "How to connect Claude Code, Codex or another AI to your Corvo account with MCP: what it can read and write, how to generate the token, set it up and revoke it."
audience: usuarios
tags: ["ia", "mcp", "ajustes", "rutinas", "privacidad"]
publishedAt: 2026-12-15
faq:
  - q: "Is this the same as Corvo, the AI coach in the app?"
    a: "No. Corvo the AI coach lives inside the app and you use it there. MCP is the other way round: your own AI (Claude Code, Codex, Claude Desktop, Cursor…) gets into your account with a token you generate. The reads are the same ones Corvo uses; the writes save in the same shape as the app."
  - q: "Can my AI see other people's data?"
    a: "No. The token is your identity: every request resolves on your account and nothing else. Someone else's id answers the same as one that does not exist."
  - q: "Does it work on the free plan?"
    a: "Yes. The same limits as in the app apply: the free plan allows up to 3 own routines, and routines locked by the plan cannot be edited or scheduled over MCP."
  - q: "I have a coach. What can my AI touch?"
    a: "Your own routines: create, edit and schedule them, just like in the app. The routines and workouts your coach built for you are never touched over MCP."
  - q: "I lost the token or pasted it somewhere I shouldn't have. What now?"
    a: "Revoke it from Settings ▸ Advanced ▸ “Connect your AI (MCP)” with the “Revoke” button and generate another one. The AI using it loses access right away. It can't be undone, and it doesn't need to be: a new token takes ten seconds."
related: ["corvo-coach-con-ia", "creador-de-rutinas", "exportar-tus-datos-y-privacidad", "habitos-y-recordatorios", "calendario-y-tu-semana"]
appLinks: ["Ajustes ▸ Avanzado ▸ Conectar tu IA (MCP) (bajo el intro)"]
showsExerciseGifs: false
draft: false
---

You already ask an AI for things all day: summarize this, write that, sort out my week. And when you ask “how is my training going?”, it has no idea, because your data sits in an app it cannot open.

Corvo opens that door with MCP. Your own AI (Claude Code, Codex, Claude Desktop, Cursor or any other MCP client) can read your workouts, records, weight and habits, and create or schedule routines, always on your account and with a key you control. This guide covers what it can do, how to connect it and how to cut its access.

## What MCP is and what it can do in Corvo

MCP (Model Context Protocol) is an open standard that lets an AI assistant use tools from other applications. Corvo publishes a remote MCP server; your AI connects to it with a token you generate in the app, and from then on it can call sixteen tools: ten reads and six writes.

**What it can read**

- Your profile: name, plan, units, timezone, height, latest weight, age.
- Your most recent completed workouts and your personal records per exercise (estimated 1RM).
- Weekly sets per muscle group, the same numbers as your **Progress** charts.
- Your body-weight history, your habits with streaks and completion, your schedule for the coming days.
- Your routines, the nutrition plan in force and the exercise search.

**What it can write**

- Create an own routine (it appears under **My routines**, exactly as if you had built it in the app).
- Rename an own routine or replace its exercise list.
- Schedule it (once, daily, weekly or monthly) or take it off the calendar.
- Log your body weight.
- Check off a habit for today or yesterday.

**What it cannot do, on purpose:** create or edit habits, touch nutrition, move or delete workouts, or log a workout. Each of those has app rules that are not worth duplicating yet.

Three more things worth knowing before you start:

- **The token is your identity.** No tool accepts a user id; everything resolves from the token. Corvo stores only a hash of the token, never the token itself.
- **Revoking is immediate.** A revoked token stops working on the next request.
- **There are caps:** 5 active tokens per account and 60 requests per minute per token.

![The “Connect your AI (MCP)” row in the Advanced section of Settings](/gc-fitness/blog/conectar-tu-ia-mcp/01-ajustes-avanzado-ios-en.webp)

## Step by step

1. In the app, open **Settings** ▸ **Advanced** ▸ **“Connect your AI (MCP)”**.

   ![The “Connect your AI (MCP)” screen with the explanation and the Your tokens section](/gc-fitness/blog/conectar-tu-ia-mcp/02-conectar-tu-ia-android-en.webp)

2. Tap **“Generate token”**. Give it a name you will recognize later, like “Claude Code on my laptop”, and tap **“Generate”**.
3. **“Your token”** opens. Take the warning seriously: *“Copy it now: this is the only time you'll see it.”* Tap **“Copy”**.

   ![The “Your token” sheet with the token and the snippets for Claude Code, Codex and another MCP client](/gc-fitness/blog/conectar-tu-ia-mcp/03-tu-token-ios-en.webp)

4. **Claude Code.** Below the token, the **Claude Code** block says “Paste it in your terminal:”. It is a single command:

   ```bash
   claude mcp add --transport http corvo https://us-central1-gcfitness-3476b.cloudfunctions.net/mcpServer \
     --header "Authorization: Bearer corvo_mcp_…"
   ```

5. **Codex.** The **Codex** block says “Add it to your Codex config:”. It goes in `~/.codex/config.toml`, with the token in an environment variable:

   ```toml
   [mcp_servers.corvo]
   url = "https://us-central1-gcfitness-3476b.cloudfunctions.net/mcpServer"
   bearer_token_env_var = "CORVO_MCP_TOKEN"
   ```

   ```bash
   export CORVO_MCP_TOKEN="corvo_mcp_…"
   ```

6. **Other MCP client** (Claude Desktop, Cursor, whichever you use). The third block gives you the only two things any client needs: the server URL and the `Authorization: Bearer corvo_mcp_…` header. It is a stateless Streamable HTTP server. Where those two values go depends on the client; look for “remote MCP server” or “custom connector” in its documentation.
7. Tap **“Done, I copied it”** and try it: ask your AI “what did I train this week?” or “what's my squat record?”.

   ![Claude Code answering with the latest workouts read from Corvo](/gc-fitness/blog/conectar-tu-ia-mcp/04-claude-code-ejemplo-web-en.webp)

8. To cut access, go back to **“Connect your AI (MCP)”**: each token shows when it was created and its last use. Tap **“Revoke”** and confirm. The AI using it loses access right away.

## Tips

- **One token per device or client, named.** “Codex on the work computer” and “Claude Code on my laptop” can be revoked separately if one gets lost.
- **Treat it like a password.** Don't paste it in chats or commit it to a repository; use the environment variable. If it leaked, revoke first and ask questions later.
- **Ask for reads before writes.** Letting your AI read your records and sets per muscle costs nothing in risk. When you ask it to create or replace a routine, review the proposal: replacing the exercise list drops the supersets, set types and notes of the previous list.
- **Be careful with “take off the calendar” today.** The server cannot see whether you have a workout in progress on your phone, so by default it leaves today's date alone. If your AI asks whether to include today, say yes only if you are not training it right now.
- **Revoke what you don't use.** The cap is 5 active tokens; “Never used” next to a token is a hint.

Your data stays yours; MCP only hands your AI a key you can throw away whenever you like. To see what else an AI can do with your training, the in-app coach is covered in [Corvo, your AI coach](/en/gc-fitness/blog/corvo-coach-con-ia/).
