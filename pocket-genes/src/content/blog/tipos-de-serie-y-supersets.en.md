---
title: "Set types, supersets and bodyweight sets"
description: "Normal, Warm-up, Failure and Drop set; supersets with a rest per round; timed sets; bodyweight reps and RPE/RIR. What each one is and when to use it."
audience: usuarios
tags: ["entrenamiento", "tipos de serie", "supersets", "rpe"]
publishedAt: 2026-12-15
faq:
  - q: "Does a warm-up set count toward my charts?"
    a: "For volume and weekly sets, yes: every logged set counts the same, whatever its type. The type is a marker for reading your workout, not a multiplier. Not for records, though: a warm-up set is never a record."
  - q: "Why do warm-up sets have no number?"
    a: "Because only normal sets are numbered. A W, an F or a D shows its letter and does not take a number: if you do W, 1, 2, D, 3, your working sets are three, and the numbering says so."
  - q: "How does rest work in a superset?"
    a: "In a superset you do not rest between exercises: you go from one to the next and the round's rest starts when you finish the last one in the group. That rest is the one set on the last exercise of the round, shown in the editor as «Superset round rest». «Rest after superset» is the one that separates the group from the next exercise."
  - q: "How do I log pull-ups or push-ups without inventing a weight?"
    a: "Mark the exercise as «No weight» in the exercise menu. The row switches to «Reps only». For volume, Corvo adds a fraction of your body weight (a push-up about 65%, a pull-up about 95%), as long as you have logged your weight; otherwise it counts 0 kg and tells you so."
  - q: "RPE or RIR? Which should I pick?"
    a: "They say the same thing with a different number: RIR = 10 − RPE. An RPE 8 is 2 reps in reserve. If «I had two left» feels more natural, pick RIR; if you are used to the effort scale, RPE. Change it in Settings ▸ Workouts ▸ «Effort per set»."
related: ["entrenamiento-activo", "creador-de-rutinas", "calentamiento-y-calculadora-de-discos", "rpe-y-rir", "descanso-entre-series", "mis-records"]
appLinks: ["SetTypeInfoSheet / «¿Qué es cada tipo?»"]
showsExerciseGifs: false
draft: false
---

You do two light bench sets before the heavy ones. After the last set you drop the weight and keep going without stopping. And you write pull-ups down as «0 kg» because the app wants a number. In your notebook all of that made sense; in a table that counts sets and kilos, it blurs together.

Corvo has a type for each of those sets and a way to log what does not fit «reps × kilos»: timed sets, reps with no weight, and how hard each set felt. This post walks through all of it in the order you will meet it.

## The four set types

Every set in an exercise can be one of four types. In the table they differ by what the number column shows:

- **Normal.** «Standard working set.» Numbered: 1, 2, 3.
- **Warm-up (W).** «Lighter preparation set. Counts toward volume, but not PRs.» Letter W, orange.
- **Failure (F).** «Set taken to muscular failure — no reps left in reserve.» Letter F, red.
- **Drop set (D).** «After reaching failure, reduce the weight and keep going without rest.» Letter D, purple.

Numbering counts only the normal ones. An exercise that goes W, 1, 2, D, 3 has three working sets and two marked ones, so at a glance you know how many «real» sets you did. For volume and weekly sets they all add up the same; the type is for you to read the workout, it does not change the math. The one exception is records: a warm-up set is never one.

![«Set types» sheet with the four letters and their explanation](/gc-fitness/blog/tipos-de-serie-y-supersets/01-tipos-de-serie-hoja-ios-en.webp)

In the routine editor, each row's «Set type» menu has a «What is each type?» entry that opens this same sheet. In the active workout, long-press a set's number to change its type or delete it.

## Supersets

A superset is two or more exercises you alternate with no rest between them: one set of A, one of B, and only then you rest. In Corvo you build them in the editor or mid-workout, and either way they are marked with a letter and a color: «Superset A», «Superset B».

Rest changes logic. Instead of a rest per exercise there is one per round: the timer starts when you tick the last set of the group, and its length is the one set on the **last exercise of the round**. In the editor that field appears as «Superset round rest», and below it «Rest after superset», the one that separates the group from the exercise that follows. During the workout the card reminds you of the rule in one line: «Alternate exercises».

![Two exercises grouped as «Superset A» in the routine editor](/gc-fitness/blog/tipos-de-serie-y-supersets/02-superset-editor-android-en.webp)

## Timed sets

A plank or a dead hang has no reps. For those exercises the type is «Timed»: the row shows seconds instead of reps, and in the active workout every set has its own stopwatch. Tap to start, pause and resume if you need to, and when you tick the set the time you held is saved. «Adjust time» changes that set's duration without editing the routine. If you also want distance, «Track distance» turns the row into «Time + distance».

Changing an exercise's type mid-workout is safe: «Completed sets keep their recorded values. This change applies to the remaining sets.»

![A timed set row with the stopwatch running](/gc-fitness/blog/tipos-de-serie-y-supersets/03-serie-por-tiempo-ios-en.webp)

## Reps with no weight

Pull-ups, push-ups, dips. The exercise menu has a «No weight» option: the row switches to «Reps only» and stops asking for kilos. So those sets still count toward volume, Corvo uses the exercise's «% of body weight for volume»: «a push-up loads about 65%, a pull-up about 95%, a squat about 90%». If you have never logged your weight, the row says so, «Counts as 0 kg toward volume — you haven’t logged your weight», with a «Log weight» button next to it.

## Effort per set: RPE and RIR

Two sets of 8 with 60 kg can be very different: one left four reps in the tank, the other none. To record that difference there is «Effort per set», in Settings ▸ Workouts, with three options: «Off», «RPE (6–10)» and «RIR (reps in reserve)». With the mode on, every row shows a «+ RPE» or «+ RIR» chip; tapping it opens the picker, which explains the scale: «10 = nothing left. 8 = you could have done two more reps.» Your coach sees it in your history.

![«Effort (RPE)» picker with values from 6 to 10](/gc-fitness/blog/tipos-de-serie-y-supersets/04-esfuerzo-rpe-android-en.webp)

## Step by step

1. **Open the routine in the editor** from Routines ▸ your routine ▸ «Edit».
2. **Tap a set's number.** «Set type» opens: pick Normal, «W — Warm-up», «F — Failure» or «D — Drop set». The row changes letter and color right away.
3. **To build a superset,** open the exercise's «…» menu and tap «Configure superset». In the «Superset» sheet, check the exercises that go together (at least two) and «Save». «Remove superset» undoes the group.
4. **Set the group's rests:** «Superset round rest» for the round and «Rest after superset» for the jump to the next exercise.
5. **For a bodyweight exercise,** tap «No weight» in the same menu. For a timed one, «Timed».
6. **Save.** You get «Routine saved.»
7. **During the workout,** long-press a set's number to change its type, and use «Create superset…» in the exercise menu to group on the fly: «Choose at least one more exercise. The selected exercises will stay together.»

## Tips

- **Mark warm-ups as W even if it is a single set.** That way next week's «Previous» shows your real working set, not the light one, on row 1.
- **Keep «Failure» for the last set.** An F on every set is not more intense: it is less volume on the sets that follow. Most training guides leave failure for the end of the exercise.
- **Superset exercises that do not compete.** Bench with rows, curls with triceps. Two exercises for the same muscle in a superset are closer to a long drop set.
- **If the round's rest feels short, raise the rest on the last exercise of the group.** That is the one in charge.
- **Pick RPE or RIR and do not switch every week.** The value is for comparing sessions; if the scale changes, the comparison breaks.

Every type exists because you were already doing it at the gym. The only new thing is that the table now understands it.
