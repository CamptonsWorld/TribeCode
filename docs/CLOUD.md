# A tribe in the cloud (free)

Keep a tribe online without keeping your own computer on. There are two ways: **TribeCode Cloud**, which needs nothing set up, and a server in your own account at a free host such as Render.

## TribeCode Cloud (nothing to set up)

- **A new tribe:** open [tribecode.org/start](https://tribecode.org/start), type a tribe name and your name, and press **Start my tribe**. You land in it as the owner. Its address is `tribecode.org/t/<name>`, and it never changes. Send it to your friends: they type a name and are in. To stop that, open **Invite** and turn the tribe link off.
- **A tribe that already runs on your computer:** press any **Free cloud** button in the app, for example **Agents › ⋯ › Where your tribe runs › Move it to the cloud**. Name the tribe, press **Move it there** and keep the page open. Every project goes over, archived ones too, with its code, designs, docs, tasks, chat, bugs, ideas, decisions, dates and your reminders, and the screen lists what arrived. Pictures, uploaded files, whiteboards, notes, money, other channels, keys and direct messages stay. Everyone who opens the old tribe sees the new address and joins again there; your agents connect again too. Nothing is deleted on your computer. If it stops half way, press **Try again**: it goes on in the same new tribe. Only the person who runs the tribe can move it.
- **Private code on GitHub:** all its files go over, but the new tribe is not connected to GitHub yet. Press **Connect GitHub** there to back it up again.
- **To a server of your own instead:** **Move it by hand instead** has the steps. A saved copy has no code in it, so put the code on GitHub first.

It is free while it is new. A cloud tribe goes to sleep when nobody has been in it for 20 minutes and wakes in a few seconds. It is saved every few minutes while it is awake. If a save fails, it keeps trying, stays on until it worked, and tells the people in the tribe. Its folder is on TribeCode's servers at Cloudflare, so whoever runs TribeCode Cloud could read it, as with any computer that keeps a tribe. How it works: [CLOUD-TRIBES.md](CLOUD-TRIBES.md).

## Your own free server, on Render

For a tribe on a server in your own account. Every place in the app that offers **Free cloud** shows TribeCode Cloud first, with **Use my own Render account instead** under it (`app/ui/cloudhome.js`).

1. Open **Use my own Render account instead** and press **Set up free cloud**. Render opens in a new tab at https://render.com/deploy?repo=https://github.com/CamptonsWorld/TribeCode. Sign in (GitHub sign-in works), click **Apply** and wait for the build (a few minutes the first time). Render reads `render.yaml`: one free web service named `tribecode`, built from the `Dockerfile`.
2. Bring two things back to the app: your service's address (something like `https://tribecode-xxxx.onrender.com`) and `TRIBE_SETUP_CODE` from the service's **Environment** tab. Render made the code for you.
3. Press the button at the bottom of the step. The app makes you the host of the cloud tribe and brings in a project that is still only on this device. From a tribe that already runs on a computer, the same button moves that tribe. Invite links use your cloud address from then on.
4. Connect GitHub from the dashboard's Getting started steps, so your code lives in your GitHub repository.

If the cloud tribe already has a host, paste an invite link from it in the address box and leave the code empty. Opening the cloud address in a browser still works too: it asks for the setup code and your name.

The step says what the free plan does before you press anything: it naps, a nap wipes its files, and browsers put them back.

## What to know about Render's free plan

- It sleeps after 15 minutes with nobody connected, and takes about a minute to wake up. **Keep-awake:** for 3 hours after real use, the server visits its own address every 10 minutes, so an evening's chat doesn't nap (`TRIBE_KEEP_AWAKE_HOURS`, 0 turns it off). It uses free hours; one service all month fits in Render's 750.
- Its files are wiped when it sleeps, restarts or redeploys. **Cloud save brings them back:** every member's browser keeps a sealed copy of what that member can see (messages, members, tasks, docs, invites), refreshed about once a minute and after new messages. When the server wakes up empty, the first member who opens TribeCode puts the tribe back from their copy, and everyone stays signed in. Later arrivals add what they have, such as their own DMs and newer messages. If someone opens it before anyone with a copy, they see "The tribe is waking up" and wait.
- The seals use a key made from `TRIBE_SETUP_CODE`, so nobody can edit a copy to give themselves more power. Each copy holds only what that person could already see: no one else's DMs, and no server secrets.
- Copies hold the last 1,500 messages per channel and stay under about 2 MB. **Your code is safest on GitHub.**
- 750 free hours a month per Render workspace.
- **Phone notifications after a sleep.** Push keys and phone subscriptions are server secrets, so cloud save never copies them. To keep push working, give the server fixed keys: on any computer with Node run `node scripts/dev/vapid-keys.js`, then paste the two lines into the service's **Environment** as `TRIBE_VAPID_PUBLIC` and `TRIBE_VAPID_PRIVATE` (render.yaml lists both). Each phone that already turned notifications on sends its subscription again by itself the next time it connects, so nobody has to switch push back on. Without the keys the server makes new ones after a wipe and phones quietly re-subscribe on their next visit.
- **Live updates.** Everything live (chat, tasks, the preview reloading itself) works over the cloud address. On a Cloudflare quick-tunnel link, which doesn't stream Server-Sent Events, the preview falls back to checking every few seconds.

## Sign in with GitHub (accounts that follow you to any device)

**Continue with GitHub** works with nothing to set up: you and friends can join with it from an invite, and sign back in on a new phone or laptop. Link it once in your profile › Sign-in › **Link GitHub**. Steps 1 to 4 are only for a server that should use a GitHub app of your own.

1. On GitHub: Settings › Developer settings › OAuth Apps › **New OAuth App**.
   - Homepage URL: your Render address, e.g. `https://tribecode-xxxx.onrender.com`
   - Authorization callback URL: `https://tribecode-xxxx.onrender.com/api/oauth/github/callback`
2. Copy the **Client ID**, then click **Generate a new client secret** and copy it.
3. In Render, open the service › **Environment** › add `TRIBE_OAUTH_GITHUB_ID` and `TRIBE_OAUTH_GITHUB_SECRET` › **Save**. Render restarts the service, and cloud save brings the tribe back.
4. In TribeCode: open your profile › Sign-in › **Link GitHub**, so your account is tied to it. Invite links now show "Sign in with GitHub".

Discord and Google work the same way, with `TRIBE_OAUTH_DISCORD_ID` / `_SECRET` and `TRIBE_OAUTH_GOOGLE_ID` / `_SECRET`.

## Other hosts

The `Dockerfile` works on any host that runs containers (Koyeb, Fly.io, Railway, a small VPS). These are the settings that matter most; [CONFIGURATION.md](CONFIGURATION.md) has all of them.

| Setting | What it does |
| --- | --- |
| `PORT` | The port to listen on (most hosts set it for you). |
| `TRIBE_CLOUD=1` | Cloud mode: the first person claims the tribe with the setup code. |
| `TRIBE_SETUP_CODE` | The code to claim the tribe. If it's missing, one is made at start and printed in the log. |
| `TRIBE_PUBLIC_URL` | Your public address, used in invite links (Render's is detected automatically). |
| `TRIBE_DIR` | Where the tribe's files live (`/data` in the image). Mount a disk there to keep them. |

## Safety

- Nobody can become host without the setup code. It's checked in constant time and rate-limited, and once a host exists, claiming is closed.
- Features that only make sense on the host's own computer (the GitHub command-line login, opening folders on your PC) are off in the cloud. Use **Connect GitHub** instead.
