---
title: "Export your data and privacy"
description: "Download everything you logged in Corvo as CSV or JSON, all of it or one slice. What the file includes, what we store, who sees it and how to delete it."
audience: usuarios
tags: ["privacidad", "exportar", "cuenta"]
publishedAt: 2026-12-15
faq:
  - q: "CSV or JSON?"
    a: "CSV if you'll open it in Excel, Numbers or Google Sheets: one table per file, inside a .zip. JSON if it's going to another app or a script: one file with every field. If you pick «Everything» as CSV, the .zip also carries the full JSON, so you never have to choose twice."
  - q: "How long does it take?"
    a: "Usually a few seconds; the file is built on our server and comes back to your phone on the same screen. If your history is huge and the file exceeds what we can return in one go, the app asks you to export it in parts."
  - q: "Are progress photos included in the export?"
    a: "Not the images: the file has a row per photo with its date and angle, but not the bytes. You view and download the photos from the app."
  - q: "What about my data if I have a coach?"
    a: "Your coach sees your workouts, habits, metrics, progress photos and the chat: that's the service. What they write in their private notes about you is theirs and isn't in your export. If you delete your account, they stop seeing everything."
  - q: "I deleted my account. Is everything gone instantly?"
    a: "Deleting from the app is immediate and final: profile, workouts, habits, metrics, photos, chat and notification tokens. A minimal anonymized record remains, and your @username is reserved for 90 days so nobody can impersonate you."
related: ["conectar-tu-ia-mcp", "corvo-coach-con-ia", "salud-y-health-connect", "plan-gratis-y-premium", "fotos-de-progreso"]
appLinks: ["DataExportView (pie)"]
showsExerciseGifs: false
draft: false
---

Two years of logged workouts are two years of your life. If tomorrow you want to switch apps, show them to a new trainer, or just open them in a spreadsheet and look, they have to be truly yours: not a screen, a file.

In Corvo the export is a Settings screen, with no email requests and no waiting. And since privacy is the other half of the same question, this post also covers what we store, who sees it and how to delete your account.

## What "Export my data" does

It lives under Settings ▸ Account ▸ **Export my data** ("Workouts, records, nutrition and more"). The screen asks two things:

**What to export.** "Everything" is the first option and the default. Below it, one slice each:

- **Workouts** — every workout and every set.
- **Records per exercise** — max weight, best 1RM and most reps, with the date.
- **Volume** — per exercise and per week.
- **Nutrition** — your plans and what you logged each day.
- **Habits** — your habits and every check-in.
- **Body** — weight, height and daily steps (plus body measurements).

**Format.** "CSV": one table per file, inside a .zip; opens in Excel, Numbers or Google Sheets. "JSON": one file with every field, best for developers and other apps. Weights are in kilograms.

![«Export my data» screen with the What to export and Format options](/gc-fitness/blog/exportar-tus-datos-y-privacidad/01-exportar-mis-datos-ios-en.webp)

The file is built by our server, from the same list of "what is yours" that account deletion walks. That's deliberate: what we hand you and what we delete are the same set, and a test pins it. It's also why iOS and Android deliver the exact same file.

## What's in the .zip

With "Everything" as CSV, the .zip holds these tables, by their literal names: `workouts.csv`, `workout_sets.csv`, `exercise_records.csv`, `exercise_history.csv`, `exercise_volume.csv`, `weekly_volume.csv`, `body_weight.csv`, `height.csv`, `body_measurements.csv`, `daily_steps.csv`, `habits.csv`, `habit_logs.csv`, `nutrition_plans.csv`, `nutrition_logs.csv`, `goals.csv`, plus `corvo-export.json` with everything, lossless. A slice carries only its tables: "Volume", for instance, is `exercise_volume.csv` and `weekly_volume.csv`.

Records and volume are computed with the same rule the app uses, including the body-weight fraction for bodyweight exercises, so the file's numbers match your charts.

What's left out, and why:

- **Your coach's private notes**: they're theirs, and you don't see them in the app either.
- **Your coach's routine library**: your own routines are in, and what they assigned you lives inside each assignment.
- **What you deleted in the app**: deleted stays deleted.
- **Images**: each progress photo appears as a row, not as bytes.
- **Operational data**: push tokens, counters, MCP credentials.

![Exported file opened in a spreadsheet](/gc-fitness/blog/exportar-tus-datos-y-privacidad/02-archivo-planilla-android-en.webp)

## Step by step

1. **Open Settings ▸ Account ▸ Export my data.**
2. **Choose what to export.** Keep "Everything" or pick a slice.
3. **Choose the format**, CSV or JSON.
4. **Tap "Export".** You'll see "Preparing your file…" for a few seconds.
5. **Send it wherever you want.** The system share sheet opens with the file: Files, Drive, email, AirDrop. Nothing is shared until you choose where.

If the app says "Your data is too big for one file", export in parts: Workouts first, then the rest.

## What we store and who sees it

The [privacy policy](/en/gc-fitness/privacy/) has the detail; the honest summary is this:

- **We store** your account (name, email, sign-in photo), your workouts, habits, body metrics, records and goals, your progress photos, the chat with your coach, your conversation with Corvo AI, your purchases, and technical app data (push token, crash reports, usage events). We use no advertising identifiers.
- **Your coach sees it**, if you have one: workouts, habits, metrics, progress photos and messages. That's the service.
- **Google Firebase processes it** as infrastructure. If you turn on Corvo AI, your messages and the data needed to answer go to Anthropic, which doesn't use them to train models. It's optional and only on if you accept it.
- **Never** sold, never used for advertising.

![«Delete your account» screen with the DELETE confirmation field](/gc-fitness/blog/exportar-tus-datos-y-privacidad/03-eliminar-cuenta-ios-en.webp)

## Deleting your account

Also from the app, at the bottom of Settings: "Delete Account". The "Delete your account" screen explains what happens ("This permanently deletes your profile, workouts, habits, and chats. Your coach will no longer see your data. This can't be undone."), asks you to type DELETE and enables "Delete my account". Tapping it starts a 5-second countdown with a Cancel button; let it run and you see "Account deleted." and get signed out.

If you no longer have access to the app, email support@goldencrowvs.com from your account's address with the subject "Delete Corvo account"; requests are handled within 30 days. What's deleted and what remains is on [the deletion page](/en/gc-fitness/delete-account/).

## Tips

- **Export before you delete.** Deletion is immediate and there's no backup on your side unless you made one.
- **Pick "Everything" as CSV** when you're not sure what you'll need: it brings the tables and the full JSON.
- **Keep a copy now and then**, for instance with every yearly report. A December file is as good a closing statement as the recap.
- **Open `exercise_records.csv` first.** It's the table most people want: your best mark per exercise, with the date.

Your data is yours. The export exists so that's not a line in a privacy policy but a file on your phone.
