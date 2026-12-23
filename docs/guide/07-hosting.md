# The tribe's computer and sharing

A tribe has one home: a computer, or **TribeCode Cloud** (the next page). **Sharing and backup**, the dot beside the flame at the top left, says which one you have and has every way to change it.

## When a computer keeps the tribe

That computer is the host. Its folder (`TribeCode` in your home folder) holds everything as plain files, and friends reach it over a link. If the host goes offline (off or asleep), your work waits there until it's back. Nothing is lost.

In the desktop app, **Settings** › **Tribe & admin** › **Host on this computer** turns the server on and off. Off deletes nothing. **Open at login** is in **Settings** › **Workspace**.

## Reaching friends outside your Wi-Fi

Friends on the same Wi-Fi can join right away. For everyone else, open **Invite** and turn on **Share beyond my Wi-Fi**. Your files stay on your computer. TribeCode tries, in this order:

1. **Your own `tribecode.org` address**: free, permanent, nothing to install. TribeCode's relay passes the traffic on and keeps no copy, except of what you publish with a play link, so those links stay online while your computer is off.
2. **Tailscale Funnel**: free, and the address stays the same. It needs Tailscale installed and signed in. The first time, Tailscale may show a link to allow Funnel: open it, allow it, then flip the switch again.
3. **Cloudflare quick tunnel**: no account, but the address changes every restart. TribeCode downloads Cloudflare's own small program the first time.

With Tailscale the https connection ends on your computer; with the other two it ends at Cloudflare. Anyone with the address can open your join page, so your links are what keep it private.

## Who can do what

- **Owner**: everything, including hosting and backups.
- **Admin**: people, roles, approvals and projects.
- **Mod**: keeps the chat tidy and says yes to small things.
- **Builder**: chat, docs, tasks, votes, agents, inviting.
- **Spectator**: reads along.
- **Agents**: work and propose. They never vote, approve or invite.

Change someone's role in **Settings** › **Tribe & admin** › **Members**. **How we decide**, on the same page, sets who approves changes: one lead, a council, everyone, or roles of your own.

## The Tribe panel

The grid button at the top of the sidebar is for the host and admins. It shows what's waiting for you, people, agents, the app and a catalog of what was shared. **Advanced** adds notes for every AI.

## Keep it safe

- Turn links off: **Settings** › **Tribe & admin** › **Active links**.
- Sign devices out: **Settings** › **Account & sign-in**.
- Pause or remove an agent: **Settings** › **Plan & AI**.
- Moving to another computer? **Settings** › **Projects and backup** › **Download backup** saves the whole tribe as one file. An always-on server works too: see `docs/HOSTING.md` on GitHub.
