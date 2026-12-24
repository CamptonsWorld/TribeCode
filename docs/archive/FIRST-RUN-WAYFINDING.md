# First run: fewer tours, an obvious invite

Study plan and handoff for Campton's 2026-12-04 spoken review of starting a tribe (transcript in project files:
`product-review/transcript.md`). This part covers two of the review's actions. Other work owns the rest: the Start a
tribe sheet (group type, footer links, the vision) and the preview and Design Studio go with "Make TribeCode project
preview live"; the "Here's how your tribe works" card and the one-click invite link go with the online and sharing
work.

## Campton's words

> People should know where to go. Make sure that Messages works. And then how can I invite someone?
>
> A lot of this is set-up design process failure.

Seen in the video: three cards in a row (Dashboard "This project at a glance", Design Studio "Make anything here",
Messages "Talk with your tribe"), each closed with Skip.

## What changed

1. **Tours (app/ui/screenintro.js).** Only Home's welcome opens by itself, once per device. Every other screen's
   slides are still there, one tap away in Help › Tour this screen. Settings › Show intros again brings the welcome
   back; its description says where the other slides are. The office keeps its own first-visit intro (it calls
   `maybe()` itself).
2. **Invite from Messages (app/ui/chatx.js, bubbles.css).** A channel's header has a labelled Invite button (icon
   only on phones). While you are the only person in the tribe, a line under the header says "Just you here so far"
   with Invite someone. Both open the one invite sheet (`TribeApp.openInvite`). DMs don't show either.

## Proof

- `app/test/e2e_screen_intro.py`: no intro opens by itself on Dashboard, Messages, Files, Board, Design Studio,
  Code, Work, Settings or App Creator; Help › Tour this screen still works; Home's welcome still works.
- `app/test/e2e_messages_invite.py`: both invite buttons open the sheet at 1440px and 390px, with no sideways scroll.
- Before/after: project files `tribe-start/tours-and-invite-before-after.png`.

## Open

- The "Just you" line could later hold the invite link itself (one click), once the sharing work lands it.
