---
title: "Apple Health and Health Connect"
description: "What Corvo writes to Apple Health and Health Connect (workouts, calories, weight), what it reads (steps, heart rate, weight) and how to revoke permissions."
audience: usuarios
tags: ["salud", "apple health", "health connect", "integraciones"]
publishedAt: 2026-12-15
faq:
  - q: "How does a Corvo workout show up in Health?"
    a: "A strength routine is saved as Traditional Strength Training in Apple Health and as a strength session in Health Connect, with the routine name and its start and end time. A mobility routine is saved as Flexibility in Apple Health and as Stretching in Health Connect."
  - q: "Why can't I see whether read access is granted on iPhone?"
    a: "Because iOS hides it from every app: an app cannot know whether you denied it reading steps or heart rate. That's why Corvo lists what it reads with no status next to it and sends you to Apple Health ▸ Sharing ▸ Apps ▸ Corvo to review."
  - q: "I log my weight in Corvo and on my scale. Does it duplicate?"
    a: "No. Weigh-ins Corvo writes to Health or Health Connect are never imported back; only other sources, like a smart scale, come in."
  - q: "What happens if I revoke access?"
    a: "Reading and writing stop immediately; the app works the same. What was already saved in Apple Health or Health Connect stays on your phone and can be deleted from those apps. What's already in your Corvo history goes away with your account if you delete it."
  - q: "Does the Apple Watch ask separately?"
    a: "Yes. Apple requires permission per device: the watch will ask once more on your first workout from the wrist."
related: ["rutinas-de-movilidad", "apple-watch-y-wear-os", "medidas-corporales", "exportar-tus-datos-y-privacidad", "graficos-de-progreso"]
appLinks: ["pantalla de Salud (pie)"]
showsExerciseGifs: false
draft: false
---

Your phone already has one place to gather your activity: Apple Health on iPhone, Health Connect on Android. If every app keeps its piece in a different corner, your rings don't close with what you did at the gym and the weight from your scale never shows where you track progress.

Corvo connects to both, with a rule you can read in full on the permissions screen: it writes three things, reads three things, and nothing else.

## What it writes and what it reads

**Saved to Apple Health / Saved to Health Connect**

- **Workouts**: every workout you finish, with the routine name and its start and end time. A strength routine lands as traditional strength training (a strength session in Health Connect); a mobility routine lands as Flexibility (Stretching in Health Connect), so it doesn't inflate your strength-session count. The same workout is saved only once.
- **Active Energy**: an estimate of that workout's calories from its duration and your recorded weight. On iPhone it counts toward your Move ring.
- **Body weight**: the weight you enter by hand in Corvo, so your history lives in one place.

**Read from Apple Health / What Corvo reads**

- **Steps**: each day's total, for the Steps chart in Progress; your coach sees it to know how active you are between sessions.
- **Heart Rate**: the samples recorded during a workout you finished, only within that time window, to draw the line in the summary and save it with that workout.
- **Body weight**: weigh-ins from other sources, like a smart scale, added to your weight history. Ones Corvo wrote are not re-imported.

![Apple Health screen in Settings with «Saved to Apple Health» and «Read from Apple Health»](/gc-fitness/blog/salud-y-health-connect/01-apple-health-ajustes-ios-en.webp)

Health data is used only inside the app and shared only with your coach. Never for advertising, never sold.

## Where it lives and what it looks like

On iPhone: Settings ▸ Account ▸ **Apple Health**. Status on top: "Connected to Apple Health", "Not connected yet", "Apple Health access denied" or "Apple Health unavailable". Then the two permission sections. Write permissions show their real state (Allowed, Denied, Not set). Read permissions don't: iOS never reveals to any app whether it was granted read access, so Corvo lists them with no state and hands you to the Health app via "Manage in Apple Health" (Sharing ▸ Apps ▸ Corvo).

On Android: Settings ▸ **Health Connect**. Same layout: status on top ("Connected to Health Connect", "Not connected", "Health Connect isn't installed", "Not available on this phone"), "What Corvo reads" and "Saved to Health Connect" with each permission as Allowed or Not allowed, and "Manage in Health Connect" to change it. On Android versions where Health Connect is a separate app, the button reads "Install Health Connect".

![Health Connect screen with «What Corvo reads» and «Saved to Health Connect»](/gc-fitness/blog/salud-y-health-connect/02-health-connect-ajustes-android-en.webp)

## Step by step

1. **Open the screen.** iPhone: Settings ▸ Account ▸ Apple Health. Android: Settings ▸ Health Connect.
2. **Tap "Connect to Apple Health"** (on Android, "Connect Health Connect"). On iPhone a sheet first explains what syncing does; tap "Continue".
3. **Pick permissions in the system dialog.** You can grant just some: write workouts without reading steps, for instance. The app works with any combination.
4. **Finish a workout.** Tap "Finish" as usual: the workout appears in Health or Health Connect with its name, duration and estimated calories.
5. **Add weight.** In Progress, the weight history has "Sync with Health Connect" on Android; on iPhone weight syncs through the Body weight permission.
6. **Review or revoke anytime** with "Manage in Apple Health" or "Manage in Health Connect".

![A Corvo workout as seen in the Health app](/gc-fitness/blog/salud-y-health-connect/03-entreno-en-salud-ios-en.webp)

If you denied access on iPhone and changed your mind, the path is iPhone Settings ▸ Privacy & Security ▸ Health ▸ Corvo.

## Tips

- **Grant heart rate if you train with a watch.** It's what makes the workout summary more than sets: the heart-rate line tells you how demanding it was.
- **Let the scale write to Health and Corvo read.** One weigh-in in the morning, nothing typed, and your weight chart keeps itself.
- **Tag mobility routines correctly.** That's what decides whether Health counts them as strength or flexibility.
- **Don't grant permissions you won't use.** If steps don't matter to you, don't share them; Corvo won't nag.
- **Reconnect when you change phones.** Health permissions live on the device, not in your account.

Your activity should be in one place and under your control. Corvo writes what you did, reads the minimum needed to show it back, and tells you exactly what each item is.
