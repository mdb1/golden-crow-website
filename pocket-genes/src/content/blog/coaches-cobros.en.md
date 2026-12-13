---
title: "Payments: plans, charges and the billing dashboard"
description: "Track what you charge each client in Corvo: monthly plans, packs and per-class, payments, the payment notice, the collections dashboard and CSV export."
audience: coaches
tags: ["coaches", "cobros", "pagos", "panel web", "app de coach"]
publishedAt: 2026-12-15
faq:
  - q: "Does Corvo collect the money for me?"
    a: "No. Collections is a manual record of what you charge your clients: it does not process payments and does not connect to cards, Mercado Pago or banks. You collect as you always did (cash, bank transfer, whatever you use) and write it down here. What you pay to use Corvo is a separate thing and lives on the pricing page."
  - q: "Does my client see their payment status in the app?"
    a: "No. Your client sees no billing data in their app, and no “overdue” banner. The only thing they can see is the payment notice, if you decide to send it, and it arrives as an image in their chat with you."
  - q: "What happens when a payment is overdue?"
    a: "The client switches to “Overdue” on your list, shows up under “Need attention” with “Payment overdue”, and you get a “Collections” notification at 9 in the morning. The client gets nothing automatic."
  - q: "Can I delete a payment I recorded by mistake?"
    a: "You void it, you don't delete it: “Void payment” keeps it in the history marked “Voided” and, if it was the latest active payment, restores the due date or the class balance. Payments never disappear from the history."
  - q: "Which currency does it use?"
    a: "Whichever you use. Each plan has its own currency (ARS by default) and you can have plans in more than one. The dashboard shows the main currency and adds “Also: …” for the others."
related: ["coaches-hoy-y-atencion", "coaches-chat", "coaches-corvo-ia", "coaches-app-movil", "coaches-precios"]
appLinks: ["App de coach ▸ Cobros ▸ Tablero de cobros (menú)"]
showsExerciseGifs: false
draft: false
---

One client pays the monthly fee on the 5th by bank transfer, another hands you cash after class, a third bought an 8-class pack and you can't remember how many are left. The training side is under control; the money side lives in your memory and in a spreadsheet someone updates "later".

**Collections** is where Corvo keeps what you charge each client: their plan, when it is due, what they paid and how. One thing before we start: it is a record, not a payment gateway. Corvo does not move money or connect to cards. And it is not what you pay for Corvo: that is on [the pricing page](/en/gc-fitness/pricing/).

## What Collections is and how it works

It lives in two places that share the same data: in the coach app, **Me** ▸ **"Collections"**; on the web dashboard, **Payments** (**"Plans, collections and history for your clients"**), with the **"Dashboard"**, **"Collections"**, **"Plans"** and **"History"** tabs.

![Collections screen of the coach app with the month's summary and clients by status](/gc-fitness/blog/coaches-cobros/01-cobros-ios-en.webp)

### Plans

A plan is how you charge someone. There are six kinds: **"Monthly"**, **"Multi-month pack"** (2 to 24), **"Class pack"** (1 to 200), **"Per class"**, **"Per routine"** and **"Custom"**. Each plan has a **"Plan name"**, an **"Amount"**, a currency, an optional modality (**"Online"**, **"In person"**, **"Hybrid"**) and a **"Description"**. Your plans live in a library and you attach them to each client with **"Assign plan"**, where you can set a different price for that person, the **"Next due date"** and **"Remind me days before"** (3 by default).

### Each client's status

Corvo computes the status on its own, from the plan and the payments:

- **"Up to date"**: more days left than your reminder window (**"Due in 12 days"**) or, on a class pack, classes left (**"5 classes left"**).
- **"Due soon"**: inside the reminder window, or **"Due today"**.
- **"Overdue"**: the date passed (**"4 days overdue"**) or the pack ran out of classes.
- **"No plan"**: you assigned none.

That status shows on the client's row in **Clients**, as the **"Payment overdue"** reason under **"Need attention"**, and on Today's **"Collections"** card (**"Overdue: 2 · Due soon: 1"**). Every day at 9 you get a notification with the same thing, on the day a client enters "due soon" and at 1, 7, 14 and 30 days overdue. Your client gets nothing.

### Recording a payment

**"Record payment"** asks for **"Amount"** (prefilled with the plan price), **"Date"**, **"Payment method"** (**"Cash"**, **"Bank transfer"**, **"Mercado Pago"**, **"Card"** or **"Other"**), **"Covers"** (months, classes, **"Routine"** or **"Other"**) and a **"Note"**. Depending on what it covers, the due date moves forward or the classes are added to the balance. **"Use one class"** takes one off the pack. **"Void payment"** keeps it in the history as **"Voided"**.

![Record payment sheet in the coach app with amount, date, payment method and what it covers](/gc-fitness/blog/coaches-cobros/02-registrar-pago-android-en.webp)

### The payment notice

**"Payment notice"** builds an image with your client's name, the **"Plan"**, the **"Amount"**, **"Due"** and your **"Payment details"** (the alias, account or link you entered once under **"Payment details"**), plus a text: "Hi Ana! A reminder about your $45,000 payment due on January 5". You send it with **"Send in the chat"**, **"Share on WhatsApp"**, **"Download image"** or **"Copy text"**. Your client receives it as an image in the chat, like any other message from you; there is no "pay" button and they see nothing else from Collections.

![Payment notice preview with the payment details and the buttons to send it](/gc-fitness/blog/coaches-cobros/03-aviso-de-pago-ios-en.webp)

### The collections dashboard

**"Dashboard & projections"** opens the **"Collections dashboard"**: **"Collected this month"** (with **"vs. last month"**), **"Monthly recurring revenue"** (what your active periodic plans add up to, prorated per month), **"Paid this month"** (**"New: 2 · Dropped: 1"**) and **"Average payment"**. Below, **"Collected per month"** for the last 12 months, **"New and dropped clients"**, **"Plan status"**, **"This month by payment method"** and the **"Projection"** at 3, 6 or 12 months. A dropped client is one who went 30 days past their due date without paying. The projection comes from your active plans and the drop rate of the last 6 months, and adds no new clients: it is the floor, not the wish.

![Collections dashboard on the web with the month's indicators and the Collected per month chart](/gc-fitness/blog/coaches-cobros/04-tablero-de-cobros-web-en.webp)

### Export and AI analysis

**"Billing & export"** filters by month, client, plan and method, and **"Export CSV"** produces a file with date, client, amount, currency, method, what it covers, plan, note and status (voided ones are marked). It covers the last 15 months; the full history is under **"History"**.

**"Corvo analysis"** has two buttons: **"Analyze billing with AI"** returns a summary, **"Risks"** and **"What to do"**; **"Image of the month"** builds a shareable card with three numbers and one recommendation. You get 5 analyses and 5 images per month. Corvo only receives the month's totals, with no client names.

![Corvo analysis section of the dashboard with the summary, the risks and the image of the month](/gc-fitness/blog/coaches-cobros/05-analisis-corvo-android-en.webp)

## Step by step

1. **Enter your payment details.** Under **Collections** ▸ **"Payment details"**: alias, account, bank or link, up to 500 characters. They appear on every notice.
2. **Create your plans.** **"Plans"** ▸ **"New plan"**: kind, name, amount and currency. Two or three cover most coaches.
3. **Assign a plan to each client.** From their profile ▸ **"Payments"** ▸ **"Assign plan"**: pick the plan, adjust the price if needed and set the **"Next due date"**.
4. **When they pay, record it.** **"Record payment"** on the client's row: amount, method and **"Covers"**. The due date moves on its own.
5. **A few days before, send the notice.** When the status turns **"Due soon"**, **"Payment notice"** ▸ **"Send in the chat"**.
6. **At the end of the month, check the dashboard.** **"Dashboard & projections"** and, if you want the file, **"Export CSV"**.

## Tips

- **Record the payment the same day.** A payment entered a week late shifts the next due date the wrong way.
- **Use "Covers" deliberately.** If someone pays two months at once, enter 2 months: the due date jumps on its own and you don't have to remember.
- **The notice is the reminder; don't send two.** One notice when it is due soon and, if needed, the **"Remind to pay"** text a week later.
- **Don't tell the client in the chat what the dashboard tells you.** Dropped clients and the projection are for your decisions, not for pressuring anyone.
- **Keep what you charge apart from what you pay.** Collections is your billing with your clients. What Corvo costs you is USD 2 per active client per month for the first 10 and USD 1 from the 11th, and it is invoiced separately.

When the payment status sits on the same row as the last workout, you stop chasing money and go back to talking about training. Plans and prices for coaches are on [the pricing page](/en/gc-fitness/pricing/).
