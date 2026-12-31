# Apartment Dashboard

**A real seven-home building anyone can walk through in 3D, with private accounts behind a one-time email code.**

[**Open the 3D building**](https://dhruva-rajagopal.github.io/hightech-sugandha/) · [**Watch the 1-minute film**](https://dhruva-rajagopal.github.io/hightech-sugandha/media/story.mp4) · no sign-in needed for the building

[![Play the 1-minute film: around the building, in through the gate, up in the lift, inside a home, and the owners' report](media/story.jpg)](https://dhruva-rajagopal.github.io/hightech-sugandha/media/story.mp4)

[![The building in 3D, seen from the street](preview.jpg)](https://dhruva-rajagopal.github.io/hightech-sugandha/)

## The problem

A small building is often too small for a paid housing app. Its shared costs sit in an Excel file with one person, and the same questions come back every month: who has paid, which bills are open, and how much is left?

I built one place that answers them. The building itself is open to everyone. The money is only for the owners.

## What it does

| | Public: the building | Private: the owners' site |
|---|---|---|
| **Who** | Anyone with the link | Only people on the invited list |
| **What** | Walk in from the gate, take the lift, go inside a home, see the terrace, change day to night | House payments, bills, what is carried over, next year's plan |
| **Built with** | Plain JavaScript and my own WebGL2 code, no 3D library. Under 400 KB in all | Cloudflare Workers, D1 database, Cloudflare Access |
| **Hosted on** | GitHub Pages | Cloudflare |
| **Code** | In this folder | In a private repo |

### Walk inside or look from above

| Walk through a home | Look at the whole floor |
|---|---|
| ![Living and dining room of a 3 BHK home, seen while walking](docs/walk-inside.jpg) | ![The same floor from above, with a name on each room](docs/look-inside.jpg) |

### The owners' report

The report opens first after signing in. These pictures use **made-up people and amounts**; the real accounts are never shown here.

![Report for a full year: money left over, received and spent, and what each house has paid](docs/report-sample.jpg)

![Bills, where the money went, and what is carried over](docs/bills-sample.jpg)

- By month, quarter, half year or full year, with 3D charts and the same figures in a table beside them
- What each house owed before, what it paid, and what is left to pay
- Bills that are usually paid but have not been entered yet
- What is carried over from one month to the next
- A plan for next year that shows a shortfall before it happens
- Editors add payments and bills with a calendar. Everyone else can only look

### The PDF

Any period can be downloaded as a PDF, as an Excel file, or copied for WhatsApp. On the 1st of each month, the last month's report is set to go out by email with the PDF attached. The emailed copy shows house numbers only, no names.

![The PDF report, on sample data](docs/pdf-sample.jpg)

## How it works

```mermaid
flowchart TB
  V[Anyone] --> P[3D building<br/>GitHub Pages]
  P -->|Owner login| A{Cloudflare Access<br/>one-time code by email}
  A -->|not invited| X[Stopped]
  A -->|invited| W{Worker checks the<br/>signed pass again}
  W -->|missing, forged or expired| X
  W -->|reader| R[Report, PDF, Excel]
  W -->|editor| E[Add and change payments]
  R --> D[(D1 database)]
  E --> D
  E --> H[(History of every change)]
  T[Timer, 1st of the month] --> W2[Worker makes last month's report]
  D --> W2
  W2 --> G[Google Apps Script] --> M[Email with the PDF]
```

**Signing in**
1. The owner clicks **Owner login** and types an email address.
2. Only an address on the invited list gets a code.
3. Cloudflare Access issues a signed pass. The Worker checks it again on every request: signature, expiry, audience and issuer.
4. The server decides whether this person may only look, or also change. Hiding a button is never the only protection.

## Decisions and why

| Decision | Why |
|---|---|
| Public building and private accounts are two separate sites | The public page holds no payment, name or email, so there is nothing in it to leak |
| Email code, no passwords | Owners of every age can use it, and there is no password to store or forget |
| Checking the pass twice | If the sign-in rule in front is ever set wrong, the server still refuses |
| All sums in one file | The page, the PDF and the email cannot show different totals |
| Changes are never overwritten silently | Each one is kept with the time and the email of the person who made it |
| Free plans only | No monthly fee for the building |

## Testing

**16 of 16 automated tests pass** on the owners' site. They try to break it: missing, forged, expired and altered passes, a reader trying to write, changes sent from another website, wrong amounts and dates, and an email that fails and is tried again.

I also checked both sites in Chrome at phone, tablet and laptop sizes, and on a real phone.

**What went wrong on the way**
- The first test email was refused, and the page only said "Not sent". It now gives the exact reason.
- The email first carried the report only in its text. The PDF is now attached.
- One update removed nine files by mistake, and the Cloudflare check failed. The files were put back the same evening, and updates now always hold every file.

**Not tested yet:** Safari on a computer, Firefox, and screen readers. The first automatic email goes out on 1 January 2027; until then, only the test email has been sent.

## Next

- Reminders for payments that are due
- An open demo of the owners' report on sample data
- The furnished 3D building inside the owners' site

## Credits and limits

The building was designed and built by **High Tech Constructions**. This 3D model is my own, made from photos and published floor plans. It is a personal project: the layout is approximate, and it is not for construction, buying, selling, renting or legal use.

3D view, dashboard and integration by **Dhruva Rajagopal**, Engineering and Service Delivery Leader. Designed and built with AI pair-programming. [LinkedIn](https://www.linkedin.com/in/dhruva900/) · [All projects](https://dhruva-rajagopal.github.io)

The code of the owners' site is private. Ask me on LinkedIn and I will walk you through it on sample data.

© 2026 Dhruva Rajagopal. All rights reserved.
