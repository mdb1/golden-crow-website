---
title: "Body measurements and weight synced with Health"
description: "How to log waist, hips, body fat and more in Corvo, how weight comes in from Apple Health or Health Connect, and how to read the weight chart."
audience: usuarios
tags: ["progreso", "peso corporal", "medidas", "salud"]
publishedAt: 2026-12-15
faq:
  - q: "Which measurements can I log?"
    a: "Waist, body fat, hips, chest, arm, thigh and neck. Lengths are stored in centimetres and body fat as a percentage; if your units are set to pounds, lengths are shown in inches."
  - q: "How does my scale's weight get in?"
    a: "If your scale writes to Apple Health or Health Connect and you gave Corvo permission, every time you open Progress the new weigh-ins are imported into your history. The ones you type into Corvo are saved to Health too, so your other apps see them."
  - q: "Why don't I see a chart for a measurement?"
    a: "You need at least two entries of that measurement to draw the line. With one you see the value and nothing else."
  - q: "Is there a weigh-in reminder?"
    a: "There is no dedicated weigh-in reminder. If you train with a coach, they can tap «Ask for weight» on your client page and you get a notification that opens «Log weight» directly. You can also tell Corvo AI «I weighed 60 kg today» and it offers to log it."
  - q: "Does my coach see my weight?"
    a: "Yes, your body-weight history is part of what your coach sees on your client page, along with the rest of your progress."
related: ["graficos-de-progreso", "fotos-de-progreso", "salud-y-health-connect", "corvo-coach-con-ia", "entrenar-con-tu-coach"]
appLinks: ["BodyMeasurements (pie)"]
showsExerciseGifs: false
draft: false
---

The scale is the easiest number to take and the worst to read on its own. It goes up a kilo from water, down a kilo from a bad night, and meanwhile your waist may be shrinking without the number saying so.

Corvo keeps weight and measurements in the same place, each with its chart, and lets weight come in by itself from the scale if it is connected to Apple Health or Health Connect. Your job is to measure every so often, always the same way.

## Body measurements

On the Progress tab there is a **Body measurements** card («Waist, hips, body fat and more»). Inside, a row of chips with the available measurements: **Waist**, **Body fat**, **Hips**, **Chest**, **Arm**, **Thigh** and **Neck**. The first two come first because they are what coaches ask for most.

![Body measurements screen with waist selected and its chart](/gc-fitness/blog/medidas-corporales/01-medidas-corporales-ios-en.webp)

For each measurement you see the latest value and how much it changed against the previous one, with its sign. With two or more entries the chart appears; with a single one, the note «Log at least two measurements to see the chart». Below, the **History** with every entry and the option to **Delete**.

**Log measurement** opens a sheet with **Date** and **Value**. The field starts empty and your last value sits in grey as a hint: a pre-filled number is one you save by accident. Lengths are stored in centimetres and body fat as a percentage; if your **Weight units** are set to **Pounds (lb)**, lengths are shown in inches, but your history is neither converted nor lost.

![Log measurement sheet with date and value](/gc-fitness/blog/medidas-corporales/02-registrar-medida-android-en.webp)

## Body weight

Above the Progress charts sits the **Body weight** card, with your latest weigh-in and the change inside the selected time range, and the **Log weight** button. The sheet asks for the weight in your unit and the date. Every weigh-in adds to the **Weight history** and to the **Weight evolution** chart, which takes the last value of each bucket in the range.

![Body weight card and Log weight sheet](/gc-fitness/blog/medidas-corporales/03-peso-corporal-ios-en.webp)

## Weight coming in from Health

In the weight sheet there is a **Sync with Apple Health** row (on Android, **Sync with Health Connect**), with the explanation: «Weigh-ins from your scale appear here, and the ones you log are saved to Apple Health». It works both ways:

- **In**: weigh-ins another source wrote to Health —a smart scale, another app— are imported into your history every time you open Progress. Corvo remembers which samples it already reviewed, so it duplicates nothing and never re-imports what it wrote itself.
- **Out**: the weight you type into Corvo is saved to Health, so your other apps see it.

![Health Connect permissions with Body weight for reading and writing](/gc-fitness/blog/medidas-corporales/04-health-connect-android-en.webp)

Permission is managed from Settings: on iPhone, **Apple Health**, where **Body weight** appears among the read and write data; on Android, **Health Connect**, with the same row. If you did not grant it, nothing breaks: weight is simply logged by hand.

![Apple Health settings with read and write permissions](/gc-fitness/blog/medidas-corporales/05-apple-health-ios-en.webp)

## Step by step

1. **Open Progress** and tap the **Body measurements** card.
2. **Pick the measurement** in the chips at the top.
3. **Tap «Log measurement»**, set the date and value, and save.
4. **For weight**, go back to Progress and tap **Log weight** on the Body weight card.
5. **If you have a connected scale**, turn on **Sync with Apple Health** or **Sync with Health Connect** in that same sheet and accept the Body weight permission. From then on it comes in by itself.
6. **If you would rather dictate it**, open Corvo AI and type «I weighed 60 kg today»: it offers **Log weight** and you confirm.

## Tips

- **Measure the same way every time.** Same hour, fasted, same spot on the body: waist at the navel, arm relaxed at its widest point.
- **Once a week is enough.** Measurements move by millimetres; measuring daily only adds noise.
- **Read weight on the line, not the number.** Weight evolution on 1M says more than any single morning.
- **If your waist is going down and your weight is not, something good is happening.** It is the most common situation when you train strength and eat well, and the only way to see it is having both measurements.
- **Weigh in on photo check-in day.** That way the photo comparison can carry the weight difference, if you ever want to share it.

The number on the scale is not your progress. It is one of the data points, and Corvo puts it next to the others.
