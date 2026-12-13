---
title: "Corvo on Apple Watch and Wear OS"
description: "Log every set from your wrist with the crown and a rest timer that starts on its own. What the watch does, what the phone does, and what happens offline."
audience: usuarios
tags: ["apple watch", "wear os", "entrenamiento", "registro"]
publishedAt: 2026-12-15
faq:
  - q: "Does the watch work without the phone?"
    a: "The watch logs; the phone saves. Every set you mark is stored on the watch and sent to the phone when it is in range, even with the app closed. On Apple Watch you can start today's workout or a free one with the phone out of reach; on Wear OS the workout starts once the phone answers. Neither works without the app installed on the phone."
  - q: "Can I change the weight in 2.5 kg steps?"
    a: "Yes: the REPS and KG wheels turn with the crown (or the bezel on Wear OS), weight in 0.5 kg steps and reps in steps of 1. Tapping «Previous» copies last time's values into the wheels and you adjust from there."
  - q: "Does the workout show up in Apple Health and close my rings?"
    a: "On Apple Watch, yes: every workout opens a HealthKit session as traditional strength training (or flexibility for a mobility routine) and is saved to Health with heart rate and calories. The watch asks for permission separately the first time. On Wear OS the watch does not write to Health Connect; heart rate is sent to the phone."
  - q: "Do I see my heart rate on the watch?"
    a: "On Apple Watch, yes, as a number with ♥ in the header, on the set screen and during rest, with calories next to it. On Wear OS the watch measures it and passes it to the phone for the chart, but does not draw it on the watch screen."
  - q: "Can I add exercises from the watch?"
    a: "No. In a free workout the watch says «Add exercises from your phone». The watch is for logging sets, resting and finishing; building the workout is the phone's job."
related: ["entrenamiento-activo", "salud-y-health-connect", "widgets-y-live-activity", "mis-records", "descanso-entre-series"]
appLinks: ["Ajustes ▸ Reloj"]
showsExerciseGifs: false
draft: false
---

Phone on the bench, chalk on your hands, set just finished. To write it down you have to wipe off, unlock, find the row, type. By the second set you no longer remember whether it was 8 or 9. It is the smallest part of the workout and the one skipped most often.

The watch takes it out of the way. Corvo has an app for Apple Watch and one for Wear OS, built on the same idea: the set is marked on your wrist, with the crown, and the rest timer starts on its own. This post covers what the watch does, what stays with the phone, and what happens when the phone is left in your bag.

## What the watch does and what the phone does

The underlying rule: **the watch logs, the phone saves**. The watch app never talks to the cloud; every set travels to the phone and the phone writes it to your account. That is why there is no watch app without the phone app installed, and why what shows up on the watch is what the phone sent it: today's workout, your habits and, on Apple Watch, the week and your routines.

The watch's home screen shows the date, a «Workouts» section with today's card (time and number of exercises), a «Free workout · No routine» card and «Today's Habits». If nothing is scheduled, «No workout today». Apple Watch also has «Week», to start another day's workout («Move workout to today?»), and «My Routines». If you start a workout on the phone, the watch opens it on its own; if one is in progress, it shows «Resume».

![Apple Watch home with today's workout card and the free workout card](/gc-fitness/blog/apple-watch-y-wear-os/01-hoy-apple-watch-watch-en.webp)

## Logging a set from your wrist

The set screen has two wheels, REPS on the left and KG on the right, turned with the crown (on Wear OS, the crown or the bezel): reps in steps of 1, weight in steps of 0.5. At the top, «Set 2 / 4» and, on Apple Watch, a letter if the set is a warm-up, to failure or a drop set. Below, «Previous: 8 x 60kg»: tap it to copy last time's values into the wheels. At the bottom, three buttons: ‹ for the previous set, ✓ to log and › for the next. The ✓ turns green once logged; tapping it again undoes the set.

![Set screen on Apple Watch with the REPS and KG wheels and the ✓ button](/gc-fitness/blog/apple-watch-y-wear-os/02-registrar-serie-apple-watch-watch-en.webp)

Timed sets have their own countdown with «−15» and «+15»; on Wear OS, if you held longer than the «Target», the real time is saved. In supersets the watch takes you from A to B and only then rests, same as the phone.

If a set beats your best, the phone detects it and the watch celebrates: «New PR!» on Apple Watch, «Personal record!» on Wear OS, with a buzz.

## Rest

When you log a set, rest starts on its own (except after the last set of the workout and mid-round in a superset). The screen shows the countdown, «Next set» with the exercise and what is coming, «−15s», «+15s» and «Skip». When it ends, the watch buzzes even with the screen off: on Apple Watch through a «Rest complete!» notification, on Wear OS through an exact alarm and a «Rest» notification with the countdown. Rest stays in sync with the phone both ways: skip it on one and it skips on the other.

![Rest on Wear OS with the countdown, «Next set» and «Skip»](/gc-fitness/blog/apple-watch-y-wear-os/03-descanso-wear-os-watch-en.webp)

## Heart rate and Health

On **Apple Watch**, every workout opens a HealthKit session (traditional strength training, or flexibility if the routine is mobility). That is why you see heart rate with ♥ and calories during the workout, and why the workout appears in Health. The first time, the watch asks for permission separately from the phone; if you decline, the workout is still saved to Corvo, without that data.

On **Wear OS**, the watch measures heart rate with its sensor and sends it to the phone every few seconds for the workout chart; it does not show it on the watch screen or write to Health Connect from the watch.

## Finishing

On Apple Watch, «Finish Workout» sits at the end of the list (green if you logged everything, amber if sets are missing, with the question «Finish workout?»). If the routine is yours and you changed numbers, it asks «Update your routine?». Then the «Completed!» screen with Duration, Sets and Calories, «Rings Updated» with the active kcal you added, the «New PR» chip if there was one, and the footer «Saved to your iPhone».

On Wear OS the button at the bottom edge reads «Finish» and, after confirming if sets were missing, it goes back to home; you see the summary on the phone.

![«Completed!» screen on Apple Watch with duration, sets, calories and rings](/gc-fitness/blog/apple-watch-y-wear-os/05-completado-apple-watch-watch-en.webp)

## If the phone is not around

Every set is stored on the watch first and resent on its own when the phone is back in range; it survives closing the app and rebooting the watch. Finishing is never blocked: the watch waits a few seconds for the queue to drain and closes anyway. On Wear OS you see how much is left to send («2 syncing…»); Apple Watch has no indicator. On the phone side, the workout is saved in the background without opening the app; if something fails (a signed-out session, for example), five minutes later the iPhone says «Save your watch workout».

The difference is at the start: on Apple Watch, today's workout and the free one start instantly on the watch; on Wear OS, the watch asks the phone to start it and waits for the answer. If the watch has never received anything, it says «Open Corvo on your phone».

## On the watch face: complications and Tile

On Apple Watch, the **Today's workout** complication (rectangular, circular, inline and corner, also in the Smart Stack) shows your next workout with its time, «+N more» if there are several, and your streak from 2 upward. On Wear OS, the **Today's workout** Tile shows the same. Both switch over at midnight on their own and read «Rest day» or «Done for today» as appropriate; tapping them opens the app, it does not start the workout.

![«Today's workout» Tile on Wear OS with the next workout and the streak](/gc-fitness/blog/apple-watch-y-wear-os/04-tile-wear-os-watch-en.webp)

## Step by step

1. **Install Corvo on your phone** and sign in. The watch app installs along with the phone app (on Wear OS, from Play on the watch).
2. **Open Corvo on the watch.** The first time, Apple Watch asks for Health permission; accept it if you want heart rate and rings.
3. **Tap today's card** to start. On Apple Watch you can also open «Week» or «My Routines», or tap «Free workout».
4. **Turn the crown** to set REPS and KG to what you did and tap ✓.
5. **Rest.** The countdown starts on its own; «+15s» if you need more, «Skip» if you are ready.
6. **Repeat through the last set** and tap «Finish Workout» (on Wear OS, «Finish»). If the routine is yours and you changed weights, decide whether to update it.

## Tips

- **Tap «Previous» before turning.** It drops you on last time's numbers and from there you add half a kilo or one rep. That is progressive overload in two taps.
- **Give scheduled workouts a time.** It is what the complication and the Tile display, and what makes the reminder arrive on time.
- **Let the rest timer buzz.** No need to look at the watch: the vibration comes through even with the screen off.
- **Read the summary on the phone.** The watch finishes and saves; volume by muscle group, charts and share cards live on the phone.
- **On Wear OS, start with the phone nearby.** Once started, you can leave it in your bag: sets queue up and send themselves.

The watch does not change what you train: it changes that the set is written down the very second you finish it, with your hands still full of chalk.
