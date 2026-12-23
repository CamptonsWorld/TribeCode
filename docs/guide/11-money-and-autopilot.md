# Money and autopilot

**Money** shows the business's numbers in plain words, and **autopilot** lets an agent work its role on a schedule. **Money** appears in the sidebar once the project is a company.

## The books, plainly

Open **Money** in the sidebar. The top card is this month: **revenue**, **costs** (by category), **net**, **runway** and **users**. Every number shows where it came from (*typed in*, *Stripe CSV*, *Plausible CSV*…). Nothing is estimated.

Add numbers three ways:

1. **+ Add** and type it (amount, what it was, revenue or cost).
2. **Import CSV**: drop a Stripe export (balance, charges or payouts), a Plausible or PostHog export, or any file with *date, amount, label*. Re-importing the same file skips duplicates.
3. **Connect Stripe** (host only): paste a restricted, read-only Stripe key, press **Save key**, then **Update now**. The key stays on the host's computer and is never logged.

**Export CSV** gives your accountant a clean file. Set **cash on hand** to see runway.

> A starting point for your books, not financial advice. Check with an accountant.

## AI spend per role

Each role (the page calls it a seat) has a weekly AI budget. When agents report what they spent, Money shows it with a bar, and a seat stops at its cap.

## Autopilot (Advanced)

Under **Seat autopilot** on the Money page, pick a role an agent holds and set a schedule: **daily**, **weekdays** or **weekly**, a time, and the jobs it should do. Then:

- Each run posts the job to the seat's agent in **#agents**.
- Anything on its *Asks a person first* list becomes an approval instead of an action.
- Outreach is always signed as the business and skips your **do-not-contact** list.
- Health, money and legal wording always goes to a person.
- **Pause all** stops every seat at once. Every run is in the audit trail.

On Sunday evening you get one summary: *what my agents did this week*.
