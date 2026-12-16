---
title: "Nutrition plans for your clients"
description: "Build a meal-by-meal nutrition plan in Corvo, assign it in phases, what your client marks (On plan / Missed and why) and how to read compliance."
audience: coaches
tags: ["coaches", "nutrición", "adherencia", "panel web", "app de coach"]
publishedAt: 2026-12-15
faq:
  - q: "Does Corvo count calories?"
    a: "No. Nobody adds up food. You declare the targets (calories and macros, all optional) and the meals with their options; your client declares whether they met each meal. If they want, they can log what they ate as context, but that never changes their compliance."
  - q: "What does my client mark on each meal?"
    a: "“On plan” or “Missed”. When they mark “Missed”, the app asks “Why?” with four reasons (Ate out, No time, Didn't have the ingredients, Smaller portion) or a free note; they can skip it with “Not now”. Those notes are what you see under “What the client says” and “Why they miss”."
  - q: "Can a client have two active plans at once?"
    a: "No. “There can never be two plans in force on the same day.” When you assign a phase that overlaps, the dashboard shows what happens to the previous one: it is trimmed, superseded, or its start moves."
  - q: "Do they get a notification when I assign the plan?"
    a: "No. The plan appears in their app. What they can receive are reminders they set up themselves: “Once a day” or “One per meal”, never both, and only for meals they haven't marked yet."
  - q: "Can I load portions by food group instead of specific foods?"
    a: "Yes. Each meal can carry portions (“1 protein · 1 carb · 0.5 fat”) with an equivalences note, and the plan a “Portion guide” for the whole day. They live alongside the options or on their own, and you load them from the web dashboard or from the coach app. Your client sees them behind the meal's ⓘ; they aren't marked and don't change compliance."
  - q: "How is compliance calculated?"
    a: "Per meal and per day. In the grid, rows are meals and columns are days; the bottom row is the day: one cell fails, the day fails. A week with no plan in force is not 0%, it is “nothing planned”."
related: ["nutricion", "coaches-habitos", "coaches-seguimiento", "coaches-chat", "coaches-precios"]
appLinks: ["App de coach ▸ Biblioteca ▸ Nutrición (menú)"]
showsExerciseGifs: false
draft: false
---

You sent the plan as a PDF. Two weeks later you ask how it's going and hear “fine, more or less”. You don't know whether “more or less” is breakfast every day or dinner on Fridays, and neither do they: nobody remembers what they ate on Tuesday.

Corvo is not a calorie counter. It is a meal-by-meal plan your client marks every day, “On plan” or “Missed”, and when they miss, they say why. From that, the dashboard shows you a week grid, the last-7-days percentage and a pattern: “Tends to miss Dinner on Fridays”. This guide covers building the plan, assigning it in phases, what your client sees and marks, and how to read what comes back.

## What a nutrition plan is and how it works in Corvo

The decision that orders everything else: **nobody adds up food**. You declare the targets; your client declares compliance. A plan has:

- **Daily targets**: Calories, Protein, Carbs and Fat. All optional; an empty field shows as “—”, never as 0.
- **Meals**, each with a **Name**, a **Moment** (Breakfast, Lunch, Snack, Dinner, Other) and **Options**: the alternatives that satisfy that meal (“Chicken 200 g + rice + salad”, “Hake 200 g + pumpkin purée”). Your client sees them behind the ⓘ; any one of them fits the plan. Instead of options, or alongside them, a meal can carry **Portions** by food group (“1 protein · 1 carb · 1 fat”): more on that below.
- **Validity**: a **From** date and, optionally, a **To** date. Each assignment is a **phase** with a name (Cut, Maintenance) and the past stays frozen with the targets of its time.

![Nutrition plan editor in the web dashboard with the daily target and the meals with their options](/gc-fitness/blog/coaches-nutricion/01-editor-plan-web-en.webp)

In the **web dashboard**, your nutrition **Library** has two tabs: **Meals** (reusable, with their options and macros) and **Plans** (a whole day: target plus meals). Those marked **Standard** are Corvo's and you copy them with **Duplicate**. In the **coach app**, **Library** ▸ **Nutrition** has the same segments, **Plans** and **Meals**, with **“New plan”** and **“New meal”**.

On your client's side, nutrition opens from a **Home** card. They see the day's target, the meals with their ⓘ, and on each one they mark **“On plan”** or **“Missed”**. **“Mark the rest as done”** closes the day in one tap. If they want, **“Load what I ate”** lets them note what they ate: the app tells them it is “optional. What you ate is shown to your coach as context — your compliance does not change.”. Without a coach they can build their own plan for free; with a coach and no plan assigned yet, they see “Your coach hasn't set one yet” and the **“Message your coach”** button.

## Step by step: build and assign from the dashboard

1. In **Library** ▸ **Meals**, click **“New meal”**: **Name**, **Moment**, **Macros** (optional) and **Options** with **“+ Add option”**. Save the ones you repeat across clients.
2. Under **Plans**, click **“New plan”**: **Plan name** (say “Cut · 2,000 kcal”), **Daily target** and the **Meals**, picking them **From the library** or typing them there.
3. Open the client's page and go to **Nutrition**. Click **“Assign plan”**.
4. Under **“From a plan in your library”** pick the plan: it fills everything below and you retouch it for this client without modifying the library.
5. Enter the **Phase name** (“What the client sees”) and the **Validity**: **From** and **To**, or **No end date**.
6. If it overlaps another phase, the dashboard shows it before saving (“‘Maintenance’ is trimmed to Jan 15”). Click **“Assign”**: “Plan assigned”.

![Nutrition page of the client's profile with the phases and the current targets](/gc-fitness/blog/coaches-nutricion/02-fases-nutricion-web-en.webp)

From the **coach app** it's the short version: on the client's page, **“Assign plan”** opens **“Assign nutrition plan”** with **Plan**, **Phase name**, the clients and the date; the summary reads “It starts on …” and, if there's an overlap, it warns you: “‘Cut’ is replaced.”.

## Portions by food group instead of (or alongside) options

Some nutritionists don't write menus: they work with exchanges. Breakfast is “1 protein · 1 carb · 1 fat · 1 dairy”, with an equivalences table underneath that says what counts as one protein and what counts as one carb. If you work that way, or with a nutritionist who does, each meal can be loaded as **portions by food group**, and you don't have to invent three menus to make the plan followable.

On every meal, below **Options**, there is **Portions**:

1. Click **“+ Add portion”**. Each row is an **amount**, in steps of 0.5 (1, 1.5, 0.5…), and a **group**: Protein, Carb, Fat, Dairy, Fruit, Vegetable or Other. With **Other** you name the group yourself, say “Nuts”.
2. Below them, the **Equivalences note** is free text for that meal: “1 protein = 2 eggs or 150 g of yogurt; 1 carb = oats, rice, toast, sweet potato…”.
3. If the equivalences hold for the whole day, don't paste them into every meal. The plan has a single **Portion guide** at the bottom, both under **Library** ▸ **Plans** and in **“Assign plan”**: “Equivalences for the whole plan. The client sees it once instead of in every meal.”

The two coexist: a meal can have only options, only portions, or both, and neither is required. You load them the same way in a **Library** meal and when assigning, where whatever you retouch for this client doesn't change the library. And from the **coach app** too: under **Library** ▸ **Nutrition**, a meal's editor has the **Portions** section below the options (“Add portion”, the group, the amount with − and + half a portion at a time, and the equivalences note), and a plan's editor, like the one for a client's phase on their page, adds the **Portion guide** at the bottom. What you load in the app and what you load on the dashboard is the same thing: your client sees it the same way.

![“New meal” form in the web dashboard's library with portions (1 protein, 1 carb, 0.5 fat, 1 dairy) below the options](/gc-fitness/blog/coaches-nutricion/05-porciones-comida-web-en.webp)

![Assign plan on the web dashboard: breakfast with its portions, the equivalences note and, at the bottom, the plan's portion guide](/gc-fitness/blog/coaches-nutricion/06-porciones-asignar-web-en.webp)

<!-- Pending screenshots (#1842): scene «coach-nutrition-meal-portions» in gc-fitness scripts/marketing/blog-shots.json (iOS + Android, es + en). -->
![A meal's editor in the coach app, on iPhone: the Portions section with two portions and the equivalences note](/gc-fitness/blog/coaches-nutricion/08-porciones-app-coach-ios-en.webp)

![The same editor in the coach app, on Android](/gc-fitness/blog/coaches-nutricion/08-porciones-app-coach-android-en.webp)

Your client sees it behind the meal's ⓘ, even when the meal has no options: a **Portions** section with one portion per line (“1 protein”, “1 carb”, “0.5 fat”) and your note underneath and, if the plan has one, the **Portion guide**. It is context for building the plate, not something to tick: portions aren't marked and aren't added up. Your client still marks the whole meal “On plan” or “Missed”, and compliance is computed the same way.

![What your client sees behind the meal's ⓘ, on iPhone: the portions, the equivalences note and the portion guide](/gc-fitness/blog/coaches-nutricion/07-porciones-cliente-ios-en.webp)

## What your client marks

When they mark **“Missed”**, the app asks **“Why?”** and offers four reasons to tap: **Ate out**, **No time**, **Didn't have the ingredients**, **Smaller portion**; or they write their own under **Note** (“What did you eat?”). They can skip with **“Not now”**. The day summary tells them “3 of 4 meals on plan” or “Whole day on plan”.

![Client's nutrition screen with the day's meals and the On plan / Missed buttons](/gc-fitness/blog/coaches-nutricion/03-nutricion-cliente-ios-en.webp)

Reminders are theirs to manage: **“Remind me”** → **Don't remind me**, **Once a day** or **One per meal**. Never both, and no reminder for a meal they already marked.

## Reading compliance

Under **Nutrition** on the client's page (dashboard) you have:

- **Compliance**: the week grid, with **Previous week** / **Next week**. Rows = meals, columns = days, and the **Day** row at the bottom: “one cell fails, the day fails”. Legend: Done, Missed, Not marked, No plan.
- Three numbers: **Last 7 days**, **Current phase** and **Streak**.
- **What the client says**: their notes when marking “Missed”, with a line worth re-reading: “Two Fridays in a row saying the same thing is a plan in the wrong place, not an undisciplined client.”.
- **Why they miss**: the recent pattern (“Tends to miss Dinner on Fridays: 3 of 4 (75%)”), **Most common reasons** and **Where it concentrates**.

In the **coach app**, the client page shows the “adherence” percentage and **“See adherence”** opens the same grid (“✓ done · ✕ not followed · ○ not marked”), the **Phases** and the **Client notes** with a **Reply** button that opens the chat with the note quoted (“About your note”).

![Nutrition adherence grid in the coach app, on Android](/gc-fitness/blog/coaches-nutricion/04-adherencia-app-coach-android-en.webp)

On the **Clients** list, the **Nutrition** column sums up the week (“Worth a chat this week”) and, if 7-day compliance falls under 60%, the client lands under **Needs attention**.

## Tips

- **Two or three options per meal, or portions.** A single option turns any change of plans into a “Missed”. Options are what make a plan followable; if you work with exchanges, portions with their equivalences note give the same freedom without writing three menus. And the equivalence that repeats in every meal goes once, in the **Portion guide**.
- **Close your phases.** The dashboard says it: “phases are what make the past readable”. A six-week plan with an end date lets you compare phase against phase.
- **Macros only if you'll use them.** A “3 meals, on plan or not” plan is legitimate and easier to sustain than one with four numbers nobody measures.
- **Read “Why they miss” before you write.** If Friday dinner fails because of “Ate out”, the problem is Friday dinner, not willpower.
- **Reply from the note.** The **Reply** button takes you to the chat with the context in place; it's shorter than “what happened Thursday?”.

“More or less” becomes a grid with reasons. Coach plans and pricing are on [the pricing page](/en/gc-fitness/pricing/).
