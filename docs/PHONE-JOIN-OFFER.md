# After joining on a phone: Home Screen and notifications

Requested by Campton on 2026-12-04: "if a tribe is joined on a phone, offer to download / save the app to the home screen and get notifications from their tribe / messages."

Status: built on branch `claude/project-thread-6jyf67`. Code: `app/ui/web.js` (the sheet, `showInstallSheet`), `app/ui/web.css`, `app/ui/notify.js` (`enableWebPush` now answers true or false), `app/ui/app.js` (the in-app join on a phone opens the device link too). Test: `app/test/e2e_phone_join_offer.py`.

## What the person sees

Right after joining on a phone, one sheet: **Keep {tribe} on your phone**.

1. **Home Screen.** On Android Chrome, Edge and Samsung Internet an **Install TribeCode** button (the browser's own prompt). Everywhere else, two numbered steps with drawings: Share › Add to Home Screen on iPhone and iPad, menu › Install app on Android.
2. **Notifications from {tribe}.** One **Turn on** button where the browser can do it on the spot (Android, any browser with push). On iPhone and iPad a plain line instead: open TribeCode from the Home Screen and turn them on there, because Apple only allows web notifications in Home Screen apps (iOS 16.4 and later). The first open from the Home Screen then shows one small **Turn on** card, named after the tribe.
3. **Not now** closes it.

Inside Instagram, TikTok, Messenger and other in-app browsers there is no Add to Home Screen and no push, so the sheet says to open the link in Safari or Chrome first, and nothing else.

## In the new look

The new look, on for every tribe, keeps the first screen for the chat. The sheet doesn't open by itself there. A small bar offers **Install** after somebody's first message instead (`installNudge` in `app/ui/session.js`), and **More › Get the app** has it at any time. On a slow line the sheet used to come up anyway, before the page knew which look the tribe has ([FIRST-VISIT.md](FIRST-VISIT.md)).

## Not nagging

- Shown on its own once per phone, right after the first sign-in from the invite. A reload, a new tab or the next day does not show it again (`tribecode.phoneOffer.v1` in local storage; before this it came back every browser session).
- Never shown when TribeCode is already open from the Home Screen, when notifications are already on, or when they were blocked.
- The notification card in the Home Screen app shows once (`tribecode.pushAsked`).
- Later, by choice: **Add to Home Screen** on the "How this tribe works" card, Settings › Account & sign-in, and Settings › Notifications.

## iPhone and Android differences that shape it

| | iPhone / iPad (Safari) | Android (Chrome) |
| --- | --- | --- |
| Install prompt | None. Share › Add to Home Screen by hand | `beforeinstallprompt` gives a one-tap button |
| Storage after install | Separate from Safari, so the app must sign itself in. Phones open a private device link (`/m/<key>/`) before installing, and its manifest starts there | Shared with Chrome |
| Web Push | Only in the Home Screen app, iOS 16.4+, and the permission must be asked from a tap | Works in the browser tab and in the installed app |
| Other browsers | Chrome, Edge and Firefox on iOS 16.4+ can add to the Home Screen from Share | Firefox: menu › Install |

Sources: [WebKit: Web Push for Web Apps on iOS and iPadOS](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/), [web.dev: install criteria](https://web.dev/articles/install-criteria), [MDN: Making PWAs installable](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable), and the research already in `docs/HOMESCREEN-PATH.md`.

## What it reuses (nothing new on the server)

- Push: the tribe server already sends Web Push itself (`server/webpush.js`, VAPID made on first start, kept in `.tribe/vapid.json`), through every project, channel and DM setting in `docs/NOTIFICATIONS.md`. Messages and @mentions from the tribe already push when you're away.
- The Cloudflare relay from TribeCode PR 4 (calls and sealed offline messages) is not needed for push: Apple and Google run the push services, and the tribe server talks to them directly.
- **Keys:** nothing to set for a tribe on someone's computer. A tribe on a free cloud host whose files are wiped (Render's free plan) should set `TRIBE_VAPID_PUBLIC` and `TRIBE_VAPID_PRIVATE` once (`node scripts/dev/vapid-keys.js`), or phones stop getting notifications after the host sleeps. That was already true before this change.

## Not verified

- Tested with emulated iPhone and Android user agents in Chromium. A real iPhone Home Screen install and a real push need `docs/REAL-DEVICE-CHECK.md`.

## Next, if wanted

- A badge count on the Home Screen icon already works (`TribePWA.badge`); a per-tribe "only DMs" quick choice in the sheet could come later if people ask.
