---
title: "Weekly sets per muscle group and the muscle map"
description: "How Corvo counts sets per muscle (1 primary, ½ per secondary), what the heatmap shows for a workout, an exercise and a week, and how many sets guides suggest."
audience: usuarios
tags: ["entrenamiento", "volumen", "músculos", "progreso", "series"]
publishedAt: 2026-12-15
faq:
  - q: "Why does one set of bench press add less than one set to triceps?"
    a: "Because triceps is a secondary muscle in that exercise. Each set counts 1 for the primary muscle and ½ for each secondary one: one set of bench press adds 1 for chest, ½ for triceps and ½ for shoulders. That way a chest day does not inflate your arm count."
  - q: "Do warm-up sets count?"
    a: "No. Sets marked as warm-up do not add to the map or the chart; only working sets do. If you log a warm-up as a normal set, it will count."
  - q: "Where does the green band come from?"
    a: "It is your weekly sets target zone per muscle, 12–20 by default. You can change it from the settings button in the Muscle groups section, and it scales to the time range you are viewing. On the 1W view it is not drawn, because a weekly target split per day means nothing."
  - q: "Why does an exercise paint the whole leg and say «Approximate»?"
    a: "Because that exercise only declares «legs» or «arms» and cannot tell front from back. Rather than invent a muscle, Corvo paints the whole limb and marks it approximate."
  - q: "What are the dashed lines to the right of today?"
    a: "A projection: the sets you will accumulate if you do the workouts already assigned to you. It lets you see before Monday whether next week comes up short on any group."
related: ["graficos-de-progreso", "cuantas-series-por-semana", "como-elegir-tu-split", "creador-de-rutinas", "calendario-y-tu-semana"]
appLinks: ["info de Grupos musculares (ya existe el botón)"]
showsExerciseGifs: false
draft: false
---

Chest on Monday, back on Tuesday, legs on Thursday. Sounds balanced. But if you actually count the sets, including everything each exercise hits on the side, plenty of routines train shoulders three times a week and hamstrings never.

Corvo keeps that count for you, per workout, per week and over time. And it draws it on a body so you can see at a glance what you worked and what you did not.

## How sets are counted

Every exercise in the library declares a primary muscle and, where it applies, secondary muscles. Each working set you log counts **1 for the primary and ½ for each secondary**. One set of bench press adds 1 for chest, ½ for triceps and ½ for shoulders. Warm-up sets do not count.

The app explains it in the «How sets are counted» sheet, opened from the info button in the Muscle groups section, in three parts: «Primary vs. secondary», «Example» and «The green zone».

![«How sets are counted» sheet with the bench press example](/gc-fitness/blog/series-semanales-y-mapa-muscular/01-grupos-musculares-ios-en.webp)

## The Muscle groups charts

On the Progress tab, the **Muscle groups** section has a row of chips to pick which groups to compare and two charts: **Sets by muscle group** and **Volume by muscle group**. Each group has its own color, and the time range is driven by the same picker as the rest of the tab, with weeks running Monday to Sunday.

![Sets by muscle group chart with the green band and the projection](/gc-fitness/blog/series-semanales-y-mapa-muscular/02-series-por-grupo-android-en.webp)

Over the sets chart there is a **green band**: your weekly target zone per muscle, **12–20 sets** by default. It scales with the time range (on a monthly view the band covers four weeks of target) and is not drawn on 1W, because a weekly target split per day says nothing. To the right of today, the dashed lines labeled **Projection** show the sets you will add with the workouts already assigned to you.

The settings button opens **Sets target zone**, with **Minimum**, **Maximum** and «Reset to 12–20».

![Sets target zone sheet with minimum and maximum](/gc-fitness/blog/series-semanales-y-mapa-muscular/03-zona-objetivo-ios-en.webp)

## The three muscle maps

The same body shows up in three places, and in each one it tells you something different:

- **The exercise.** In any exercise's detail, **Muscles worked** paints the primary and secondary muscles with the «Primary» and «Secondary» legend. If the exercise only declares «legs» or «arms», it paints the whole limb and marks it «Approximate».
- **The workout.** In a routine's detail, in the active workout and in the summary, **Muscles worked** accumulates the sets of every exercise and paints each region in a shade according to how many sets it received; the legend shows the set count for each shade. The summary uses the sets you actually did, not the prescribed ones.
- **The week.** From the calendar, **Muscles this week** combines every workout from Monday to Sunday into a single body, with the **Sets per muscle** table below.

![Muscles this week sheet with the body and the Sets per muscle table](/gc-fitness/blog/series-semanales-y-mapa-muscular/04-musculos-de-la-semana-android-en.webp)

The week's table lists the body's fifteen regions —chest, shoulders, biceps, triceps, forearms, abs, obliques, traps, lower back, quads, hamstrings, glutes, calves, adductors and the upper back— ordered from most to fewest sets, and the ones left at zero go last, marked **not worked**. That zero is the point of the table: seeing what you are not training.

Above the body a sentence may appear: «If you keep this routine, your focus will be on {muscle} more than {muscle}», or «Balanced week — no muscle stands out over the rest». It only shows with at least 10 sets in the week and when the most-worked group has double the least-worked one; with less data, Corvo says nothing rather than something it cannot back.

![Muscles worked section in the workout summary](/gc-fitness/blog/series-semanales-y-mapa-muscular/05-musculos-trabajados-ios-en.webp)

## Step by step

1. **Open Progress** and scroll to **Muscle groups**.
2. **Pick the groups to compare** by tapping the chips at the top.
3. **Look at the green band** on Sets by muscle group: bars inside the band are on target; the ones below it are short.
4. **Adjust the zone** if your plan calls for another range: settings button, Minimum and Maximum.
5. **Before the week starts**, open **Muscles this week** from the calendar and read the table to the end: whatever says «not worked» is what is missing.
6. **If a group is missing**, add an exercise to your routine and the projection updates on the spot.

## How many sets per week

Most training guides place muscle-building volume around 10 to 20 weekly sets per group, with the low end as a starting point and the high end for groups you want to prioritize. That is why Corvo's default zone is 12–20. If you are starting out, lower the minimum; if you have months of training behind you and one group is not responding, raise that group's maximum before raising everyone's. More in [how many sets per week](/en/gc-fitness/blog/cuantas-series-por-semana/).

## Tips

- **Check the week's table on Sunday or Monday.** That is when you can still move an exercise.
- **Do not chase the band on every group at once.** Two or three groups in the zone and the rest on maintenance is a plan; everything at the maximum is a forced deload the week after.
- **Mark warm-ups as warm-ups.** Logged as normal sets, they inflate the count and the band tells you that you arrived when you did not.
- **Compare a few groups at a time.** Seven lines on one chart do not read; pick two or three.
- **If you create your own exercises, give them muscles.** An exercise with no muscle groups paints nothing and the week's body comes out incomplete.

Training evenly is not feeling like you train evenly. It is counting, and Corvo counts for you.
