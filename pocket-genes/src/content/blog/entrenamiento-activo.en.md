---
title: "Logging a workout: sets, previous values, rest timer and PRs"
description: "Corvo's active workout screen end to end: the columns, the Previous reference, automatic rest, exercise notes, live personal records and the summary."
audience: usuarios
tags: ["entrenamiento", "series", "descanso", "récords"]
publishedAt: 2026-12-15
faq:
  - q: "What exactly is the PREVIOUS column?"
    a: "What you logged for that same set of that exercise the last time you did it: weight and reps, or seconds for a timed set. Tap it and those values are copied into today's row. The first time you do an exercise it is empty, because there is nothing to remember yet."
  - q: "How does Corvo decide a set is a personal record?"
    a: "It computes the set's estimated 1RM (weight × (1 + reps/30), the Epley formula) and compares it with the best 1RM you logged for that exercise across your last 100 workouts. It only counts if it beats it, not if it ties. And if you have never done the exercise, there is no record: the first time is the reference."
  - q: "I logged a set with the wrong weight. Can I fix it?"
    a: "Yes. A logged set is locked so you do not overwrite it by accident; tap the green check to uncomplete it, fix the weight or reps and check it again."
  - q: "Can I change the rest time mid-workout?"
    a: "Yes. Tap the exercise's rest to open «Edit rest», pick a duration and whether it applies to «This block» or «All blocks». While the countdown runs you can also add or remove 15 seconds, or skip it with «Next Set»."
  - q: "What if I close the app halfway through?"
    a: "The workout stays in progress. On iPhone you see it on the lock screen as a Live Activity with the current set and the rest countdown; on Android, in the workout notification. Back on Home, today's card reads «In progress» and you pick up where you left off."
related: ["sobrecarga-progresiva", "tipos-de-serie-y-supersets", "mis-records", "modo-rapido", "descanso-entre-series", "rpe-y-rir"]
appLinks: ["menú «…» del entreno activo"]
showsExerciseGifs: false
draft: false
---

The screen you spend your workout on is a table. There is not much more to it, and that is the point: between two sets, hands full of chalk, what you need is to see what you lifted last time and mark what you just did, in two taps.

This guide walks that screen end to end: what each column means, where the pre-filled numbers come from, how rest works, what counts as a record for Corvo and what happens when you tap «Finish workout».

## What the active workout is

When you start a routine, Corvo opens a workout in progress. Each exercise is a card with its sets as rows and four columns: **SET**, **PREVIOUS**, **KG** and **REPS**. For timed exercises, KG and REPS become **TIME**. A strip at the top keeps Duration, Volume and Sets running while you train.

![Active workout with two exercises and the SET, PREVIOUS, KG and REPS columns](/gc-fitness/blog/entrenamiento-activo/01-entreno-activo-ios-en.webp)

The rows are not blank. Corvo pre-fills the weight and reps from the last time you did that routine; that is the «Your last weights» notice you see on the way in. If you would rather have the routine's original values, tap «Use the routine's weights». If your coach just changed the plan, their numbers win and the card is marked «Updated by your coach».

## The PREVIOUS column

PREVIOUS is the memory. For each set it shows what you logged for that same set last time: «60 kg × 10», or «45 s» for a timed set. Tapping it copies those values into today's row, so repeating last week is one tap, and beating it is that tap plus one number.

![PREVIOUS column with last session's values next to today's set](/gc-fitness/blog/entrenamiento-activo/02-columna-anterior-android-en.webp)

The first time you do an exercise, PREVIOUS is empty. That is not a bug: there is nothing to remember yet.

## Step by step

1. **Complete the set.** Adjust KG and REPS if needed and tap the row's check. The set is logged and locked; to edit it, tap the check again.
2. **Rest.** Logging the set starts that exercise's rest and the «Rest» sheet appears with the countdown and the «Next Set» line. The −15s and +15s pills adjust it; «Next Set» skips it. At zero, Corvo vibrates and, if you are outside the app, alerts you with «Rest complete!».

![Rest sheet with the countdown, the 15-second buttons and the next set](/gc-fitness/blog/entrenamiento-activo/03-descanso-ios-en.webp)

3. **Add or remove sets.** Below each table is «+ Add Set». To remove one, swipe the row to «Delete set». If it was already logged, Corvo asks before discarding its values.
4. **Change the set type when it applies.** From the set number you choose between Normal, Warm-up, Failure and Drop set. Warm-ups are marked differently in the table.
5. **Leave a note on the exercise.** In «Exercise options» tap «Add note» and write what you want to remember next time («bench one notch lower»). The note travels with the exercise.
6. **Reshape the workout if you need to.** The same exercise menu lets you «Replace exercise», «Add exercise before» or «after», «Delete exercise», «Create superset…», change the «Exercise type…» (Reps and weight, Reps only or Timed) and «Reorder exercises…».
7. **Celebrate the record.** If a set beats your best on that exercise, «Personal Record!» pops up with the estimated 1RM right then, not at the end. On Apple Watch it shows as a toast on your wrist.

![«Personal Record!» celebration with the estimated 1RM](/gc-fitness/blog/entrenamiento-activo/04-record-personal-android-en.webp)

8. **Tap «Finish workout».** If everything is done you go straight to the summary. If sets are left, Corvo asks «Finish incomplete workout?» and keeps what you did with «Save incomplete workout».
9. **Review the summary.** «Workout Complete!» shows Duration, Sets, Volume and Calories, the exercise list with its sets, the session's «Personal records», your «Effort level» and «Workout notes».
10. **Finish.** «Finish» saves; «Finish and share» also builds the share card. If you changed exercises, sets or weights compared with your routine, «Update your routine?» comes first: «Update routine» means next time you start with these values, «Keep original» saves the workout without touching the routine.

![Workout summary with stats, records and effort level](/gc-fitness/blog/entrenamiento-activo/05-resumen-ios-en.webp)

## Rest outside the app

You do not have to stare at your phone while resting. On iPhone, the Live Activity shows the current set and the countdown on the lock screen, with buttons to skip the rest or move it by 15 seconds. On Android, the workout notification tells you how much is left. And on Apple Watch the rest runs on your wrist with the same countdown.

## Tips

- **Log in the moment, not at the end.** Rest starts when you check the set; mark three at once when you are done and you lose the timer and the live record.
- **Treat PREVIOUS as a floor, not a target.** Repeating last week is maintenance. To progress automatically, look at progressive overload mode.
- **Mark warm-up sets as Warm-up.** Your history then tells working sets from warm-ups.
- **If you want to rate effort, turn on «Effort per set» in Settings.** Pick RPE or RIR and each set asks how hard it felt.
- **Do not cancel to fix a mistake.** «Cancel workout» discards every logged set. To fix one, uncomplete it and check it again.

Everything you do on this screen ends up in one place: next time you open the same routine, the PREVIOUS column will hold today's numbers.
