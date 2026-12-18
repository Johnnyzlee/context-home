# <img src="docs/images/home.svg" width="30" alt=""> Context Home

**English** · [简体中文](README.zh-CN.md)　 / 　[Try the demo](#try-the-demo) · [Deploy your own](#deploy-your-own) · [Explore the workspace](#inside-the-workspace) · [Connect an assistant](docs/agent-api.md)

**Switch AI assistants without starting over.**

Context Home is a private website for your plans, bills, job search and more. You decide what each assistant can see and what it can change.

> “We’re meeting at the north entrance now. Put it on my calendar for half an hour before the train.”

The train leaves at 09:10. Tell any connected assistant with permission to add events. On the day, ask another one with calendar access where to meet. It can look up the same entry. **08:40, Central Station, north entrance.**

![Overview shows the next two weeks, the reason a group changed its meeting place and a reminder from Muse awaiting approval.](docs/images/overview.png)

## Why a private website?

I like trying new assistants. Planning a single trip can take five apps. I might find a place on Douyin, pick a date in Feishu, pay a deposit with Alipay and order an adapter from JD. I might ask 小豆 about the trip, check an order with JoyAI or plan with Muse. Any of them could miss the change of meeting point we agreed on in a group chat.

I don’t need to save every comment under a travel video. I want to keep the few details that matter later. When does the train leave? Why did we move the meeting point? Who’s picking up the equipment?

- **Different assistants can reach the same records.** Once you deploy the site, a cloud assistant and a desktop assistant can each connect with their own key. Neither needs access to your home network. Your laptop can be off when you check your plans from your phone.
- **I can see what needs fixing.** On the calendar, a missing room or a meeting entered twice is easy to spot. I can fill in a detail, remove something I no longer need and check what the site sent to each assistant today.

When I switch, I can give the new assistant its own permissions and revoke the old key. My records stay where I can read and edit them.

## Try the demo

Install Git and Node.js 24. You won’t need an account, a hosted database or a model key.

~~~sh
git clone https://github.com/Johnnyzlee/context-home.git
cd context-home
npm ci
npm run demo
~~~

Open the link after **Open Context Home** in your terminal. Try three things.

1. Search **Schedule** for “station”. The train leaves at 09:10. Hermes has already added “Meet at the station before the train” for 08:40.
2. On **Overview**, choose **Review proposal**. See when Muse suggests checking the bill. Choose **Approve change** and find the new entry in Schedule.
3. Open **Agents → 小豆 → View as**. Find tomorrow’s 15:00 design review. Can you see the room or the note about the budget?

[Four scripted clients](scripts/demo-agents.mjs) call the local API using separate temporary keys. All data is fictional. The demo runs without models or connections to the named products. Real assistants need an HTTP client or an adapter.

Switch languages in the top bar. Your records stay in their original language. To start with Chinese examples, run `npm run demo:zh`. Keep the demo local. Press `Ctrl+C` to stop and restart for a fresh workspace. [Follow the illustrated tour →](docs/tour.md)

## Deploy your own

To check your plans from your phone or a cloud assistant while your computer is off, host a private copy. Both options use a **Neon** account and a [dedicated Postgres database](docs/setup.md#prepare-a-database). Install Git, Node.js 24 (with npm) and the PostgreSQL command-line tool `psql` first.

| Host | What else you need | Get started |
| --- | --- | --- |
| **Vercel** | Vercel account | [Create a project, configure production and deploy](docs/setup.md#vercel) |
| **Cloudflare** | Cloudflare account on Workers Paid and a running Docker engine | [Run the site on Cloudflare Containers](docs/setup.md#cloudflare) |

Prefer to have Codex or Claude Code do the setup? [Copy this prompt](docs/setup.md#ask-a-coding-assistant). Sign in yourself and enter secrets directly in the provider’s settings. Keep passwords and keys out of the chat.

## What would you share with each assistant?

These are the choices in the demo. You can make different ones.

| Agent | What I share and why |
| --- | --- |
| **Hermes** | I trust it to **add events directly**. It can see the next 14 days of events, including times and places, plus all of Threads and Inventory. It added our 08:40 meetup and scheduled a projector test with gear I already own. |
| **小豆** | I share **one week of plans**, just titles, dates and times. It sees the 15:00 design review and suggests I prepare two questions at 14:40. It can’t see the room or the budget note. |
| **Muse** | I let it **keep track of bills**. It can see all of Wallet, including subscriptions, credit card bills, balances and memberships. It suggests checking both the bill and the photo storage renewal the day before the bill is due. It can’t pay bills, read my calendar or see my job applications. |
| **Grok Bot** | Only Grok Bot can see **my job applications**. The radio station wants samples of my work. It suggests I use the evening before the interview to choose two recordings I’m allowed to share. The event title leaves out the station’s name. |

![Hermes can add events directly. The other three assistants need approval and have different read permissions.](docs/images/agents.png)

**An assistant can suggest an event without reading your calendar.** Muse and Grok Bot both do this. The new entry appears only after you approve it.

![小豆 sees the time of the design review without the room or budget note and suggests a preparation block twenty minutes earlier.](docs/images/context-flow.svg)

One detail is easy to miss. 小豆 can also see “Collect the birthday cake”. Its seven-day grant covers every eligible event in that window. If the titles are private, turn off calendar reads and leave proposals enabled. [Compare the two views.](docs/tour.md#tomorrows-meeting)

### What did my assistants receive today?

**Agents → Today’s activity** shows the kinds of records the site returned to each assistant and how many. Open **Activity** to inspect individual requests. Two reads of the same record count twice.

![Grok Bot received an application and an interview. Muse received subscriptions, a credit account and a bill.](docs/images/today.png)

You can limit calendar dates and fields, and share a file individually. Career, Wallet and Diary grants apply to whole modules. For example, Wallet also includes the balances and memberships the API exposes. Context Home can’t see what assistants read elsewhere or recall copies they already received. [Read the permission guide.](docs/agent-api.md#what-a-grant-means)

## Inside the workspace

Overview brings together the next 14 days, a recent update and one proposal awaiting your decision. Alongside Agents, ten more pages help with everyday questions. Select a screenshot to enlarge it.

### Am I interested, or did I say yes?

| Radar | Schedule |
| --- | --- |
| [![Pottery registration and a call for neighborhood sounds on Radar.](docs/images/radar.png)](docs/images/radar.png) | [![A team meeting and a recorder pickup with times, places and notes.](docs/images/schedule.png)](docs/images/schedule.png) |
| Pottery registration opens soon. Save the date while you find out if beginners can borrow tools. Your weekend stays open. | Twelve neighbors are coming on the listening walk. Put the walk, equipment pickup and return on the calendar. Set the weekly team meeting to repeat. |

### Why did we change our minds?

| Threads | Diary |
| --- | --- |
| [![The group moved to the courtyard because the footbridge lift broke.](docs/images/threads.png)](docs/images/threads.png) | [![A diary entry about listening with a follow-up the next day.](docs/images/diary.png)](docs/images/diary.png) |
| The footbridge lift broke and the route needs to be step-free. Keep the reason next to the new meeting place. If someone suggests the bridge again, you know what to check. | Yesterday I wanted to try listening without naming every sound. Today I left myself a note. For the first time, I noticed the silence between train announcements. |

### What should I prepare?

| Career | Wallet |
| --- | --- |
| [![A sound editor application with its history, next step and confirmed interview.](docs/images/career.png)](docs/images/career.png) | [![A trial ending soon and an upcoming photo storage renewal.](docs/images/wallet.png)](docs/images/wallet.png) |
| Harbor Radio wants two clips. Keep the job requirements, conversation history and next step together. Check which recordings you have permission to share before the interview. | A language class trial ends soon. Family photo storage costs $6 a month. Check how much space everyone uses before deciding whether to change plans. |

### What do I already have?

| Inventory | Files |
| --- | --- |
| [![The projector model and ports alongside a laptop and a speaker for movie night.](docs/images/inventory.png)](docs/images/inventory.png) | [![Download an itinerary or share it temporarily. The ID file is an empty example.](docs/images/files.png)](docs/images/files.png) |
| “What do I need for movie night?” With models and ports on file, an assistant can spot a use for that spare speaker. Connect the laptop to the projector over HDMI, then plug the speaker into the 3.5 mm output. You already own both cables. | Find your itinerary at check-in without searching a cloud drive. Download it yourself or share that file with any connected assistant for up to an hour. Revoke access sooner if you like. |

Files live in the workspace database without end-to-end encryption. The sample ID copy is a text placeholder. Never upload real documents to the demo.

### What stays with me?

| Notes | Settings |
| --- | --- |
| [![A reusable field guide for a listening walk.](docs/images/notes.png)](docs/images/notes.png) | [![Language, appearance and session settings.](docs/images/settings.png)](docs/images/settings.png) |
| Keep a checklist for the next walk. Test the route, listen before recording and ask before sharing. Notes are MDX pages maintained in source. | Switch languages, choose light or dark mode and check how long a login lasts. Follow the link to review or revoke assistant access. |

Notes and Settings have no agent endpoints. None of the four demo assistants can read your diary. You can use the whole website with every assistant turned off.

[Product tour](docs/tour.md) · [Setup guide](docs/setup.md) · [Agent API](docs/agent-api.md) · [简体中文](README.zh-CN.md)
