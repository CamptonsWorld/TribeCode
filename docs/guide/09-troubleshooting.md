# Troubleshooting

The problems we've actually hit, and what fixes them. **Ctrl Shift B** reports anything else.

## The app is stuck on "Starting…"

The desktop app couldn't start its server on this computer.

1. The screen says what went wrong and what to try. Tap **Try again**.
2. Close every TribeCode window, open it again, or restart the computer.
3. Still stuck? Install TribeCode again from **tribecode.org**. Your tribe stays where it is.

## A half-loaded screen, or it looks old

- TribeCode reloads once by itself. If the card still shows, tap **Reload**.
- **Settings** › **Storage & data** › **Refresh TribeCode** clears the app's stored files. You stay signed in and keep your drafts.
- In the desktop app, tap **Update ready** in your profile menu when it shows. **Check for updates** and **Repair install** are in **Settings** › **About & help**.

## Signed out, or "not a member of this tribe"

- Open your invite link again, or tap **Log in again**.
- Signed in on another device? Get a code there: your name › **Sign in on another device**.
- On a phone, open TribeCode from the **Home Screen icon**, not from Safari. They don't share a sign-in.
- Nothing works? Ask the owner for a new link.

## My friend can't join, or the link doesn't open

- **"This tribe's computer is off right now"**: the computer that keeps the tribe is off or asleep. Turn it on, or move the tribe to the cloud.
- **"This link has expired"**: open **Invite** and send the link from there. If it says the link isn't active, opening **Invite** turns it on.
- It works on your Wi-Fi only: turn on **Share beyond my Wi-Fi**.
- Tailscale asked to allow Funnel: open the link it showed, allow it, then flip the switch again.
- The address starts with a random name and ends in `trycloudflare.com`: it changes every restart. Send a fresh link.
- "Waking up your tribe": a cloud tribe was asleep. Wait a few seconds.

## Your AI can't reach the tribe

- It stays on **Waiting for your … to say hello**: the command was for another place. Your AI runs on a different computer? Use the one under **From another computer on this Wi-Fi**. Outside your Wi-Fi, turn on **Share beyond my Wi-Fi** first, then copy again.
- Claude Code says the name is taken: `claude mcp remove tribecode`, then paste the new command.

## Voice or notifications don't work on a phone

They need an https link. Turn on **Share beyond my Wi-Fi**, or use a cloud tribe. Open that link, add it to the Home Screen, then tap **Turn on notifications**.

## Where is my stuff?

Ask Flint **where is my stuff?** One sheet lists every copy and when it was last saved, with **Download as a zip**.
