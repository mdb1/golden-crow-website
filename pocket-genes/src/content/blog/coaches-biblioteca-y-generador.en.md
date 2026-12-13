---
title: "Routine library and the workout generator"
description: "How to build reusable routines in Corvo (sets, reps, rest, supersets and notes), duplicate them, generate one by goal and use the standard exercise library."
audience: coaches
tags: ["coaches", "rutinas", "generador", "ejercicios", "panel web"]
publishedAt: 2026-12-15
faq:
  - q: "If I edit a routine, does what I already assigned change?"
    a: "Only if you ask for it. Every assignment carries a frozen copy of the routine. When you save changes to a routine that is already scheduled, the dashboard asks “Apply changes to existing schedules?” and you pick “Keep existing schedules” or update them. Completed and in-progress workouts are never touched."
  - q: "What does the generator do with equipment I didn't select?"
    a: "It excludes it entirely. An exercise only qualifies if everything it needs is in the equipment you picked, and the same applies to the replacements it offers. No barbell selected, no barbell exercise appears. The bench and the pull-up bar are inferred from the exercise name."
  - q: "How many exercises can a routine have?"
    a: "Up to 30. The dashboard editor shows the counter (“12/30”) and the generator respects the same cap."
  - q: "Can I use my own exercises?"
    a: "Yes. In Library ▸ Exercises in the coach app (and Exercises in the dashboard) you create an exercise with a name, primary muscle, description, instructions and your own video of up to 25 MB. You and your clients see it; it is marked “Mine”."
  - q: "Can standard routines be edited?"
    a: "Not directly: they open read-only. Tap “Duplicate” and the copy lands in “Mine”, ready to edit."
related: ["coaches-asignar-rutinas", "coaches-empezar", "creador-de-rutinas", "ejercicios-personalizados-y-biblioteca", "tipos-de-serie-y-supersets", "coaches-precios"]
appLinks: ["App de coach ▸ Biblioteca ▸ Rutinas (menú)"]
showsExerciseGifs: true
draft: false
---

You have three or four structures you repeat with almost everyone: a push day, a pull day, a leg day, a full-body session for the client who comes twice a week. What changes per person is a weight, a variation, a rest. And yet every new client starts from a blank spreadsheet.

Corvo's library exists so that gets written once. A routine is a template with exercises, sets, reps, rest, supersets and notes; you assign it to whoever you want, duplicate it for variants and, when you're staring at a blank page, the generator builds one from the equipment, muscles and training style. This guide covers the library in the web dashboard and in the coach app, the editor, the generator and the standard exercise library.

## What the library is and how it works in Corvo

Three things are worth keeping apart:

- **Exercise.** A movement, with a name in Spanish and English, primary and secondary muscles, equipment and, in the standard library, a demo GIF. You can create your own.
- **Routine.** The template: a list of up to 30 exercises with their prescription. It lives in your library and belongs to no client.
- **Assignment.** A date on a client's calendar with a frozen copy of the routine. Editing the routine later doesn't touch that copy unless you ask. Details in [Assigning routines and recurrences](/en/gc-fitness/blog/coaches-asignar-rutinas/).

In the **web dashboard**, the library is the **Routines** page: a list with **Name**, **Tags**, **Exercises**, **Est. time** and **Updated**, a “Filter by name or tag” box and, per row, **Edit**, **View**, **Duplicate** and **Delete**. Routines marked **Standard** are Corvo's: they open read-only and you copy them with **“Duplicate”**. The **Assignments** tab shows which clients have each routine and its next date.

![Routines page of the web dashboard with the list, tags and the Routine generator button](/gc-fitness/blog/coaches-biblioteca-y-generador/01-rutinas-portal-web-en.webp)

In the **coach app**, the **Library** tab has four sections: **Routines**, **Habits**, **Nutrition** and **Exercises**. Under Routines, the **Mine**, **Standard** and **Generate** segments; per routine, **Assign**, **Duplicate** and **Delete**. Duplicating a standard one shows “Copy created in Mine”.

## The routine editor

Tapping **“New routine”** in the dashboard opens the **Workout builder** in two steps: **“Step 1 · Select exercises”** and **“Step 2 · Configure sets, reps, kg and notes”**. At the top go **Name**, **Description**, **Tags** (with suggestions: Push, Pull, Legs, Upper, Lower, Full body) and, where it applies, the Mobility kind, which shows with its badge on the calendar but doesn't count as a workout.

Per exercise you can prescribe:

- **Sets**, **Reps** and **Rest between sets (s)**, plus **Rest between exercises (s)**.
- **Per-set detail**: different reps and weight on each set (12, 10, 8, 6, say), with **“Copy reps and weight to all sets”** for the opposite case.
- **Prescription type**: **⚖️ Reps × Weight** or **⏱ Time (sec)** for planks, holds and cardio. With **“No weight”** the set is reps only; with **“Distance”** the client logs how far they went.
- **Superset group**: tap a letter (A, B, C) to group exercises; the **Superset A** block has its own **Superset rest (s)** between rounds and **Rest after the superset (s)**.
- **Coaching notes**: the cue your client reads on the exercise (“elbows tucked”, “two-second pause at the bottom”).

Order changes by dragging. The editor shows the estimated time (“~45 min”) as you build.

![Routine editor in the web dashboard with one exercise, its per-set rows and the superset group](/gc-fitness/blog/coaches-biblioteca-y-generador/02-editor-rutina-web-en.webp)

In the coach app, **“New routine”** opens the same editor your clients use for their own routines, in coach mode: exercises, sets, reps, rest, supersets and notes, from your phone.

## Step by step: generating a routine

1. In the dashboard, **Routines** ▸ **“Routine generator”** (in the app, **Library** ▸ **Generate**).
2. **“What equipment is available?”** Tick the equipment or use the **quick combos**: Full gym, Free weights, Home, Minimal kit or Bodyweight only.
3. **“Which muscles are we training?”** Pick individual groups or a **Focus**: Full body, Push, Pull, Legs, Upper body, Lower body, Arms, Core or Stretching / Mobility.
4. **“How long is the routine?”** **By exercises** (a count) or **By time** (the minutes your client has).
5. **“What style of routine?”** This sets the sets, reps and rest: **Strength** (5×5, 180 s), **Hypertrophy** (4×10, 75 s), **Muscle growth**, **Endurance**, **Beginner**, **Power** or **Circuit**.
6. Tap **“Generate routine”**. In **“Your generated routine”** adjust **Sets**, **Reps**, **Rest (s)** and **Weight (kg)** per exercise, use **“Swap to:”** to replace one with another for the same muscle, **“Remove”** or **“Add exercise”**. **“Regenerate”** gives you another variation with the same filters.
7. Name it and tap **“Save routine”**. From “Routine saved!” you can **“Assign to clients”** right away, **“View in library”** or **“Generate another”**.

![Routine generator in the web dashboard at the equipment step, with the quick combos](/gc-fitness/blog/coaches-biblioteca-y-generador/03-generador-web-en.webp)

Two things the generator always does: it spreads exercises across the muscles you selected (a “Push” alternates chest, shoulders and triceps instead of stacking five presses) and it **never** proposes an exercise whose equipment you didn't select, neither in the routine nor in the replacements. Your favorite exercises come first.

## The exercise library

**Library** ▸ **Exercises** (app) or **Exercises** (dashboard) holds everything you can prescribe. Filters are **All**, **Standard**, **Mine** and **Favorites**, plus **Muscle** and **Equipment**. The standard library ships the movements with a GIF, names in both languages and instructions; the GIFs come from wger (CC BY-SA).

**“New exercise”** asks for **Name** and **Primary muscle** (required), **Description**, **Instructions** and, once saved, a **Video**: **“Record video”** or **“Choose from library”**, up to 25 MB after compression. Your exercises are marked **Mine** and your clients see them in the routines where you use them.

![Exercise library in the coach app with the filters and a standard exercise with its GIF](/gc-fitness/blog/coaches-biblioteca-y-generador/04-ejercicios-app-coach-android-en.webp)

## Tips

- **Few routines, many assignments.** Per-client variants (less rest, one more set) go in “Per-client adjustments” when assigning, not in a new copy of the routine.
- **Tag from day one.** With thirty routines, “Filter by name or tag” is the difference between finding and searching.
- **Duplicate the closest standard routine.** Removing two exercises from a Standard routine is faster than building from scratch.
- **Use the generator for the blank page, not for your two-year client.** It gives you a coherent base in a minute; then you refine it with what you know about that person.
- **Record your own video where the GIF falls short.** A “Mine” exercise with your technique is worth more than the perfect name.

Once the library is built, assigning stops being writing and becomes choosing. If you don't have a coach account yet, plans are on [the pricing page](/en/gc-fitness/pricing/).
