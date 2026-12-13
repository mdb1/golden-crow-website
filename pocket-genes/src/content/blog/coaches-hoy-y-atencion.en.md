---
title: "Today: the attention list and the weekly summary"
description: "What puts a client on “Need attention” in the coach app and the web dashboard, what to do with each signal, and how to ask Corvo for a client's week summary."
audience: coaches
tags: ["coaches", "seguimiento", "app de coach", "panel web", "corvo ia"]
publishedAt: 2026-12-15
faq:
  - q: "What exactly puts a client on “Need attention”?"
    a: "Any of these signals: no activity in 72 hours (no workout, habit or photo), nothing assigned for today and the next 3 days, workouts from the last week not logged, an overdue payment, nutrition under 60% over the last 7 days, or unread messages. The coach app adds three more notices: they logged their weight or photos because you asked, or they left a note on a workout."
  - q: "Why do I see five on Today but more on the web dashboard?"
    a: "Today shows the five most urgent so the screen is a call list, not a report. “See all” (or “And N more”) opens the full list with each client's reason. The web dashboard shows them all on Home, ten at a time, and in Clients with the “Need attention” filter."
  - q: "Is the week summary generated automatically?"
    a: "No. You generate it from the client's profile with “Generate summary”, and it is saved for that week: opening it again costs nothing. You have 20 generations per day across all your clients; “Regenerate” counts as one more."
  - q: "Does my client see the summary or the attention list?"
    a: "No. Both are yours only. The summary is built from the data you already see for your client and never from their private Corvo conversation or their progress photos."
  - q: "Why “No activity in 3 days” if they trained the day before yesterday?"
    a: "The signal looks at the last 72 hours and counts logged workouts, checked habits and progress photos. If the last log fell just outside that window, they show up; as soon as they log something, they drop off."
related: ["coaches-app-movil", "coaches-seguimiento", "coaches-chat", "coaches-corvo-ia", "coaches-cobros", "coaches-asignar-rutinas"]
appLinks: ["App de coach ▸ Hoy (menú)"]
showsExerciseGifs: false
draft: false
---

With four clients you know by heart who is slipping. With twenty, the one who gets away is always the one who does not write: no voice notes, no questions, and by the time you notice it has been two weeks since they trained.

The **Today** tab of the coach app and the **Home** page of the web dashboard exist for that: before you open a chat, you already know who needs something and why. This guide explains each signal, what Corvo does with it, and how to ask for a client's weekly summary when the signal is not enough.

## What Today is and how it works

**Today** is the first tab of the coach app. Top to bottom it has:

- **"Need attention"**: up to five clients, most urgent first, each with their reason and a direct button.
- **"Recent activity"**: the workouts your clients finished in the last 3 days, with their PRs and notes. You can react with 💪, 🔥 or 👏 or tap **"Reply"**: the reaction lands in the chat as a message from you.
- **"Collections"**, when there is something to review: **"Overdue: N · Due soon: N"**.
- **"Your workout today"**: your own routine, with **"Ready on your watch"** if you wear one.
- Today's birthdays (**"It's their birthday today"** ▸ **"Say hi"**), your clients' **"Today's workouts"** and your **"Checklist"**.

![Today tab of the coach app with the Need attention list and recent activity](/gc-fitness/blog/coaches-hoy-y-atencion/01-hoy-ios-en.webp)

### What puts a client on the list

The list is computed on the server with a single call when you open Today, for all your clients (up to 150; past that the screen says **"Checked your first 150 clients."**). There are six signals shared with the web dashboard, in this order of urgency:

1. **"No activity in 3 days"**: no logged workout, no checked habit and no progress photo in the last 72 hours. A client who never logged anything is included too.
2. **"Nothing assigned for the next few days"**: no workout assigned and no habit scheduled for today or the next 3 days.
3. **"N workouts not logged this week"**: workouts scheduled in the 7 days before today that were not completed. Today does not count: they can still do it.
4. **"Payment overdue"**: their plan's due date passed or their class pack ran out. "Due soon" is not a reason.
5. **"Nutrition under 60% this week"**: they have a nutrition phase in force and checked fewer than 60% of the meals over the last 7 days.
6. **"N unread messages"**: they wrote and you have not read it.

The coach app adds three notices of its own, which are not problems but new things to look at: **"Logged their weight · you asked for it"**, **"Uploaded progress photos · you asked for them"** (only if you used **"Ask for weight"** or **"Ask for photos"** on their profile, and for 7 days) and **"Left a note after a workout"**.

Each row has a button that depends on the reason: **"Assign"** if nothing is assigned; **"Message"** if they are inactive, missed workouts or wrote to you; **"View"** for payment, nutrition and the new things. If a client has several signals, the row shows the most urgent one and the full list adds **"Also: …"** with the rest.

![Full Need attention list in the coach app with each client's reason and secondary signals](/gc-fitness/blog/coaches-hoy-y-atencion/02-necesitan-atencion-android-en.webp)

### The same thing on the web dashboard

On the dashboard's **Home** you see the week's indicators (**"Active clients"**, **"Average adherence"**, **"Workouts this week"** and **"Need attention"**) and below them **"Need your attention (N)"**, with the same six signals and each client's real last action. **"View in Clients"** opens the roster with the **"Need attention"** filter. The dashboard does not show the app's three extra notices (weight, photos, note).

![Home of the web dashboard with the week's indicators and the Need your attention list](/gc-fitness/blog/coaches-hoy-y-atencion/03-inicio-web-en.webp)

### The week summary, per client

When a signal is not enough to decide, the client's profile (coach app and web dashboard) has **"Week summary (AI)"**. You tap **"Generate summary"** and Corvo builds, from the last 7 days of data you already see for your client, a headline and six sections: **Adherence**, **Volume**, **Records**, **Habits**, **Nutrition** and **Body weight**, plus a **"To check"** list. It never reads their private Corvo conversation or their photos.

You have **20 summaries per day** across all your clients; the **"N of 20 left today"** counter sits on the card. A generated summary is saved for that week and opening it again costs nothing; **"Regenerate"** does count.

![Week summary (AI) card on a client's profile, with the sections and the Regenerate button](/gc-fitness/blog/coaches-hoy-y-atencion/04-resumen-semana-ia-ios-en.webp)

## Step by step

1. **Open Today.** The **"Need attention"** list is already computed: there is nothing to set up.
2. **Work top to bottom.** The order is the order of urgency. A **"No activity in 3 days"** comes before an unread message.
3. **Use the row's button.** **"Assign"** opens the assign-routine sheet for that client; **"Message"** opens their chat; **"View"** opens their full profile.
4. **If there are more than five, tap "See all".** The full list shows everyone, with **"Also: …"** for secondary signals. Pull down to recompute.
5. **For a doubtful case, ask for the summary.** On the profile ▸ **"Week summary (AI)"** ▸ **"Generate summary"**. Read **"To check"** first.
6. **React to the good stuff.** In **"Recent activity"**, a 💪 on a finished workout reaches the chat as **"💪 Nice work on “Leg day A”!"**. It costs one tap and it shows.
7. **Write down what fits no signal.** **"Checklist"** ▸ **"Add a reminder"**: "ask Ana about her knee", repeating **"Once"**, **"Daily"**, **"Weekly"** or **"Monthly"** if needed.

![Recent activity in the coach app with the reactions and the Reply button](/gc-fitness/blog/coaches-hoy-y-atencion/05-actividad-reciente-android-en.webp)

## Tips

- **Today, in the morning, five minutes.** The list is designed to be emptied, not read. If it says **"Everyone is on track."**, close the app.
- **"Nothing assigned" is on you, not the client.** It is the only signal you fix without talking to anyone: assign their week and it disappears.
- **Don't chase the inactive client with a lecture.** The **"Nudge"** on the profile sends "Checking in: how is your training going this week?". That is enough for most people.
- **An overdue payment interrupts nothing.** The client sees no automatic notice: what you do with that signal is your call, in [Payments](/en/gc-fitness/blog/coaches-cobros/).
- **Spend the summaries on the ones you don't understand.** Twenty a day is plenty if you use them on the two or three clients you are unsure about, and too few if you generate one for everyone every Monday.

When the list stays empty two days in a row, the follow-up is working: nobody got away. Plans and prices for coaches are on [the pricing page](/en/gc-fitness/pricing/).
