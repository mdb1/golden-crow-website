---
title: "RPE and RIR: measuring effort"
description: "What RPE and RIR are, how to turn on «Effort per set» in Corvo, how to log it on each set, and how to read it alongside progressive overload."
audience: guias
tags: ["entrenamiento", "rpe", "rir", "esfuerzo", "sobrecarga progresiva"]
publishedAt: 2026-12-15
faq:
  - q: "Do I have to log effort?"
    a: "No. «Effort per set» ships «Off» and, even with the mode on, the chip on each set is optional: leave it alone and the set is saved without effort. If you change your mind, the picker has «Clear»."
  - q: "RPE or RIR? Which should I use?"
    a: "It is the same number read backwards: RIR = 10 − RPE. RPE offers half steps (6, 6.5… 10); RIR offers whole numbers (4, 3, 2, 1, 0). If thinking \"I had two left\" feels more natural, use RIR. You can switch modes any time and your history is shown in whichever you have selected."
  - q: "Does my coach see it?"
    a: "Yes. Every set with effort shows in your history as «RPE 8» or «RIR 2», and your coach sees it in your workout detail."
  - q: "Can I log it from the watch?"
    a: "No. Effort is logged on the phone; sets you check from Apple Watch or Wear OS are saved without it. You can fill it in afterwards from the phone while the workout is still open."
  - q: "Does Corvo use RPE to adjust progressive overload?"
    a: "No. The overload mode looks only at reps and weight. RPE is a reading for you and your coach: it tells you when the progression the mode proposes is realistic and when it is time to back off."
related: ["sobrecarga-progresiva", "entrenamiento-activo", "semana-de-descarga", "descanso-entre-series", "entrenar-con-tu-coach"]
appLinks: ["Selector «Esfuerzo (RPE)» / «Repeticiones en reserva (RIR)» (info)"]
showsExerciseGifs: false
draft: false
---

Two people do 8 reps with 60 kilos. One finishes red-faced with the bar shaking; the other could have done four more. In the log they look identical: 60 × 8. Yet they are two different workouts, with two different decisions for next week.

RPE and RIR exist to capture that difference as a number. This guide covers what they measure, how most training guidelines use them, and how to log them in Corvo set by set.

## What RPE and RIR are

**RPE** (rate of perceived exertion) is a scale where 10 means you had nothing left: not one more rep. 9 means you could have done one more; 8, two more; 7, three more. In the gym the useful part of the scale runs from 6 to 10; below 6 the set is a warm-up.

**RIR** (reps in reserve) is the same idea stated the other way round: how many reps you had left. RIR 0 is failure, RIR 2 means two more were possible. The relationship is direct: RIR = 10 − RPE.

Most guidelines agree on a few points: most hypertrophy work pays off between RPE 7 and 9 (RIR 1 to 3), failure (RPE 10) is kept for the last set or for isolation exercises where failing is safe, and in heavy strength work the main sets sit around RPE 8 to 9. The value of the scale is not precision, which is poor at first, but consistency: after a few weeks of use, your RPE 8 starts meaning the same thing every time.

## How it works in Corvo

Effort per set is turned on in **Settings** ▸ **Workouts** ▸ **Preferences** ▸ **«Effort per set»**, with three options: **«Off»** (the initial value), **«RPE (6–10)»** and **«RIR (reps in reserve)»**. The help text sums it up: "Rate how hard each set felt while you train. Your coach sees it in your history".

![Effort per set settings with the Off, RPE and RIR options](/gc-fitness/blog/rpe-y-rir/01-esfuerzo-por-serie-ajustes-ios-en.webp)

With the mode on, every row in the active workout has a **«+ RPE»** (or **«+ RIR»**) chip. Tapping it opens the picker: in RPE, **«Effort (RPE)»** with the hint "10 = nothing left. 8 = you could have done two more reps" and values from 6 to 10 in half steps; in RIR, **«Reps in reserve (RIR)»** with the question "How many more reps could you have done?" and the values 4, 3, 2, 1, 0. Pick one and the chip reads **«RPE 8»** or **«RIR 2»**. **«Clear»** removes it.

![Set row with the + RPE chip next to weight and reps](/gc-fitness/blog/rpe-y-rir/02-chip-rpe-android-en.webp)

![Effort (RPE) picker with the values from 6 to 10](/gc-fitness/blog/rpe-y-rir/03-selector-rpe-ios-en.webp)

Under the hood Corvo stores a single number, the RPE; RIR is a way of displaying it. That means you can switch modes any time without losing anything, and that your coach, Corvo and you read the same data even if you see it on different scales. It is optional set by set: a row without a chip is a set without effort, not an error. The watch neither asks for it nor stores it.

In the exercise history, in the workout summary and in what your coach sees, each set carries its label next to the weight and reps.

![Exercise history with RIR labels next to each set](/gc-fitness/blog/rpe-y-rir/04-historial-rir-android-en.webp)

## Step by step

1. Open **Settings** ▸ **Workouts** ▸ **Preferences**.
2. Under **«Effort per set»**, choose **«RPE (6–10)»** or **«RIR (reps in reserve)»**.
3. Start a workout. Every row now has the **«+ RPE»** or **«+ RIR»** chip.
4. Do the set and tick it as usual.
5. Tap the chip and pick the value that matches how you finished. If torn between two, pick the higher one: underestimating effort is the most common mistake.
6. If you got it wrong, tap the chip again and use **«Clear»** or pick another value.
7. When you finish, check the summary: the set marked **TOP** and its RPE tell you whether the record was all-out or had room to spare.

## Using it with progressive overload

Corvo's **Overload** mode proposes one more rep than last time and, at the top of the range, bumps the weight one step. It does not look at RPE; you do. The reading most guidelines recommend:

- **Every set of an exercise at RPE 8 or less (RIR 2 or more)**: there is room. Let the mode push.
- **First set already at RPE 10**: today is not the day to add. Do the routine as written and log what came out.
- **Several sessions in a row at RPE 9.5 or 10 without gaining a rep**: effort is not what is missing, recovery is. That is the classic signal for a [deload week](/en/gc-fitness/blog/semana-de-descarga/).

## Tips

- **Calibrate with a set to failure now and then.** If you thought two were left and five came out, your RPE 8 was a 6. It happens, and it corrects quickly.
- **Compare the same exercise, not different ones.** An RPE 8 on squats and one on curls do not feel the same, and that is fine.
- **If you train with a coach, always log it.** It is what lets them adjust the plan without asking how it went.
- **Do not chase RPE 10 on everything.** All-out sets cost more recovery than they return; most work pays off at 7 to 9.
- **Watch the drop across sets.** Jumping from RPE 7 to RPE 10 between the first and third set usually points at [rest](/en/gc-fitness/blog/descanso-entre-series/), not weight.

Weight and reps say what you did. RPE says what it cost you, and that is the difference between repeating a routine and deciding the next one.
