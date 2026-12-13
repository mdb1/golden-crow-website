---
title: "Widgets, Live Activity and shortcuts"
description: "Today's workout, habits and meals without opening the app: Home Screen widgets, the rest timer on your Lock Screen, and one-tap shortcuts."
audience: usuarios
tags: ["entrenamiento", "widgets", "hábitos", "nutrición"]
publishedAt: 2026-12-15
faq:
  - q: "I checked off a habit from the widget and the app didn't show it. Why?"
    a: "The widget marks it instantly and queues it; the app writes it the next time it comes to the foreground. If you were offline right then, the request stays queued and goes out when you're back online. Nothing is lost."
  - q: "Which habit does the Control Center button or the Android tile log?"
    a: "The first one still pending today, in the order of your list. On Android the tile shows which habit it will tick before you tap it. For a specific habit, use Siri or the Shortcuts app, which take the habit as a parameter."
  - q: "Can I complete a set without unlocking my phone?"
    a: "Yes. While a set is pending, the Live Activity on iOS and the notification on Android show «✓ Complete». During rest the buttons become «-15s», «Skip» and «+15s»."
  - q: "Do the widgets drain the battery?"
    a: "Barely: they never read the cloud on their own. They display a snapshot of your day that the app saves whenever you open it or something changes, and the system decides when to refresh them."
  - q: "Are there watch widgets?"
    a: "Yes: on Apple Watch there is «Today's workout» for the Smart Stack and watch faces, and Wear OS has the matching Tile. They're covered in the watch post."
related: ["apple-watch-y-wear-os", "habitos-y-recordatorios", "entrenamiento-activo", "nutricion", "descanso-entre-series"]
appLinks: ["Ajustes ▸ Ayuda"]
showsExerciseGifs: false
draft: false
---

Opening an app to see what's on today is one step. Opening it to tick "drank water" is another. Unlocking your phone between sets to check how much rest is left is the one that repeats the most: ten, fifteen times per workout. None of them is a big deal; together they are why many people stop logging.

Corvo removes those steps. Three Home Screen widgets, the running workout on your Lock Screen with buttons that actually work, and one-tap shortcuts to start today's workout or log a habit without hunting for anything.

## What each platform ships

**Home Screen widgets.** All three exist on iOS and Android, with near-identical names:

- **Today's Routine** (on Android, Today's workout): today's routine, how many exercises it has, and a button to open it. Once done, it reads "Done today" and takes you to the summary. Nothing scheduled: "No workout today".
- **Today's Habits**: the day's list with one button per habit. Tap and it's checked right there, no app needed.
- **Today's Meals**: the meals of your nutrition plan with buttons to mark "Followed the plan" or "Didn't eat it".

![«Today's Routine» and «Today's Habits» widgets on the Home Screen](/gc-fitness/blog/widgets-y-live-activity/01-widgets-inicio-ios-en.webp)

**The workout on your Lock Screen.** On iOS it's a Live Activity: it appears on the Lock Screen and in the Dynamic Island as soon as you start, showing the routine name, the current exercise, the set you're on (say 3/4), the overall set count, elapsed time and accumulated volume. With an Apple Watch on your wrist, your heart rate too. On Android it's a pinned foreground-service notification with the same content: "Set 2/4", what's remaining, and the rest as a countdown.

The buttons are the point. During rest: **-15s**, **Skip** and **+15s**. With a set pending: **✓ Complete**. Taps reach the live session, so a "+15s" pressed after the rest already ended does nothing odd: the app re-checks against the live state before applying it.

![Live Activity on the Lock Screen with the rest countdown and the -15s, Skip and +15s buttons](/gc-fitness/blog/widgets-y-live-activity/02-live-activity-descanso-ios-en.webp)

**Shortcuts.** On iOS, Siri and the Shortcuts app understand "Start today's workout in Corvo", "Log a habit in Corvo" (or "Log water in Corvo", naming the habit) and "Open Corvo". There is also a **Log habit** control for Control Center, the Lock Screen or the Action button. On Android, long-press the Corvo icon for **Today's workout** and **Log habit**; the same "Log habit" exists as a Quick Settings tile.

![Android workout notification with the rest countdown and action buttons](/gc-fitness/blog/widgets-y-live-activity/03-notificacion-entreno-android-en.webp)

## Step by step

1. **Add a widget.** On iOS, long-press the Home Screen, tap "+" and search for Corvo: pick Today's Routine, Today's Habits or Today's Meals in small, medium or large. On Android, long-press the wallpaper, open Widgets and find Corvo.
2. **Check off a habit from the widget.** Tap the circle next to it. It's ticked instantly; the app writes the log the next time it comes to the foreground.
3. **Start the workout.** Tap "Open" on the routine widget (on Android, "Start"). The Live Activity or notification shows up by itself.
4. **Handle rest without unlocking.** Watch the countdown on the Lock Screen and use -15s, Skip or +15s depending on how you feel.
5. **Complete the set from outside.** When you're not resting and a set is pending, "✓ Complete" logs it with the values you had entered.
6. **Add a shortcut.** On iOS, add "Log habit" from the Control Center editor, or ask Siri to "Start today's workout in Corvo". On Android, drag "Log habit" into Quick Settings from the panel's pencil icon.

![Android «Today's habits» widget with check-off buttons](/gc-fitness/blog/widgets-y-live-activity/04-widget-habitos-android-en.webp)

## How a shortcut decides what to do

Shortcuts never read the cloud: they resolve from the same daily snapshot the widgets use, so they work on a phone that just booted. That's why their rules are simple and visible:

- **Today's workout**: if a workout is already running, it takes you back to it and never starts a second one. If today's is already logged, it opens it instead of starting it again. Nothing scheduled: it just opens the app.
- **Log habit** with no name: ticks the first pending habit of today. All done: "All of today's habits are done." None today: "You have no habits for today."
- With a name (Siri or Shortcuts): ticks that one, or tells you it "was already done today".

![«Log habit» control in iOS Control Center](/gc-fitness/blog/widgets-y-live-activity/05-control-registrar-habito-ios-en.webp)

## Tips

- **Put "Today's Habits" on your first screen.** It's the widget that rescues the most logs: ticking water or steps in passing costs less than remembering later.
- **Use "Skip" deliberately.** Skipping rest from the Lock Screen is convenient; if you do it every time, lower the rest in the routine instead.
- **Map the iPhone Action button to "Log habit"** if you have one habit you keep forgetting, like the evening stretch.
- **On Android, accept live updates** when the app asks "Follow your workout live": your set and rest then show in the status bar too.
- **Don't expect the widget to refresh to the second.** It shows the state the app last left; opening the app always brings it up to date.

What asks for the least effort is what gets logged. Widgets and the Lock Screen exist so logging doesn't depend on your appetite for opening an app.
