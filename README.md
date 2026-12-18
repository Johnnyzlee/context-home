# <img src="docs/images/home.svg" width="30" alt=""> Context Home

**English** · [简体中文](README.zh-CN.md)　 / 　[Try it locally](#try-the-demo) · [Explore all 12 modules](#inside-the-workspace) · [Connect an assistant](docs/agent-api.md)

**A private website that gives your AI assistants context, on your terms.**

I can switch models in a minute. Explaining my week takes longer.

Context Home is where I keep my plans, the decisions behind them and what I promised to do next. I can read and edit that record myself, give each assistant a different view, and check what the website sent it. When I switch assistants, my context stays home.

![Overview shows the reason for a venue change, a proposal from Muse and the next fourteen days.](docs/images/overview.png)

**Overview** brings the next fourteen days together with the latest update on an active thread and a pending request to add a calendar entry. Here, a broken lift explains the change of venue. Muse wants to check the new entrance before the walk.

## Why a personal website?

One trip can span five apps. A video on Douyin gives you the idea. You settle on dates in Feishu, pay a deposit through Alipay, order an adapter on JD and change the meeting point in a group chat.

Imagine asking 小豆 about the plan in ByteDance’s apps, an assistant in Alipay about the deposit, JoyAI about the JD order, or Muse about a conversation in a Meta app. Even as assistants reach across more services, two questions keep coming up. **What did each one actually see? What will I have to explain again if I leave?**

I don’t need every comment under the video. I need three details when I’m packing.

> The train leaves at **09:10**. We agreed to meet at the **north entrance**. The adapter is in the **front pocket of the blue suitcase**.

I record the train and meeting point in Schedule and the adapter in Inventory. A travel assistant can plan the morning with just the first two facts. I can still find the third myself.

## Try the demo

Use Node.js 24 and npm in a clean checkout. No account, hosted database or model key is required.

```sh
git clone https://github.com/Johnnyzlee/context-home.git
cd context-home
npm ci
npm run demo
```

Follow **Open Context Home** in the terminal. Start with the two cards on Overview.

1. Choose **Open thread** to see why twelve neighbors had to change their walking route.
2. Choose **Review proposal**. Approve Muse’s entrance check and find it in Schedule, or reject it and see what stays unchanged.
3. Open **Compare agents → 小豆 → View as** to find tomorrow’s design review. Look for the room, the budget note and the birthday cake pickup.
4. Open **Agents → Today’s activity** to see how many records each client received from each module.

Four [scripted clients](scripts/demo-agents.mjs) make real requests to the local API with separate temporary keys. The names and fictional data illustrate possible uses. The demo contacts no external assistant, model or app. Keep the demo local and use fictional data only. Stop with `Ctrl+C` and restart for a fresh workspace.

[Walk through the examples](docs/tour.md) · [Set up a private workspace](docs/setup.md)

## One website, different views

Tomorrow’s design review starts at 15:00 in Studio A. There’s a note to discuss the budget after the guests leave. To suggest twenty minutes of prep time, 小豆 needs the start time. The room and the note can stay private.

![How a seven-day Schedule grant passes the meeting title, date and time to 小豆. A proposed 14:40 prep block comes back to the owner for a decision.](docs/images/context-flow.svg)

**The birthday cake is the interesting part.** It appears in the preview too. A seven-day grant includes other eligible events in those seven days. Hiding the location and notes still leaves the title visible. [Compare the two views side by side.](docs/tour.md#tomorrows-meeting)

### Four assistants, one life

In **Agents**, create an identity, choose its permissions and preview what it can see before issuing a key. For supported changes, you can deny writes, require approval or allow direct edits.

| Demo assistant | What it can read | What it does with that context |
| --- | --- | --- |
| **小豆** | Seven days of Schedule with times | Proposes preparing two questions at 14:40 for the 15:00 review. |
| **Hermes** | Fourteen days of Schedule with times and locations | Finds the 09:10 train eight days away and proposes meeting at the north entrance at 08:40. |
| **Muse** | Seven days of Schedule with times and locations, plus every Thread | Reads why the walk moved and proposes checking the step-free entrance three days beforehand. |
| **Grok Bot** | All Radar items, including archived and expired ones | Reads the pottery class and film night ideas. It has no calendar access. |

![The Agents page after the Muse decision. Hermes and 小豆 each have one pending proposal.](docs/images/agents.png)

### What did my agents receive today?

**View as** previews current access. **Today’s activity** counts requests, proposals and records returned by this site since midnight in Hong Kong. **Activity** on an individual agent shows recorded fields, references and outcomes. A second read counts again.

![Daily activity shows five Radar items for Grok Bot, twelve Schedule entries for Hermes, a mix of Schedule and Threads for Muse, and eight Schedule entries for 小豆.](docs/images/today.png)

Granting Threads access opens **every thread**, including unrelated discussions. Outside Schedule, permissions apply to whole modules and their defined API fields. The site can’t tell what a provider accessed elsewhere, how it used the data or what it kept. [Read the access rules.](docs/agent-api.md#what-a-grant-means)

## Inside the workspace

Start your day in Overview. Manage sharing in Agents. The other ten modules help you decide what’s worth remembering. Select any screenshot to see it at full size.

### Am I interested, or did I say yes?

| Radar · Things to watch | Schedule · Commitments |
| --- | --- |
| [![Radar shows a pottery registration date and a neighborhood sound map open call.](docs/images/radar.png)](docs/images/radar.png) | [![Schedule shows a team meeting and a recorder pickup with locations and notes.](docs/images/schedule.png)](docs/images/schedule.png) |
| Save an idea with registration dates, deadlines or no date at all. The pottery class opens for booking soon. I still need to ask if I can borrow tools. | Once twelve neighbors agree to a listening walk, I add it and arrange to collect the recorders. Track one-off plans, pending dates, weekly routines and completion. |

### Why did we change the plan?

| Threads · Decisions over time | Diary · A note to myself |
| --- | --- |
| [![The listening walk timeline preserves the broken lift and the new meeting point.](docs/images/threads.png)](docs/images/threads.png) | [![A dated reflection about listening with a follow-up message the next day.](docs/images/diary.png)](docs/images/diary.png) |
| Keep the background, updates, comments and status together. The lift broke, so the route had to change. The next person helping knows why we ruled out the footbridge. | Write a dated entry and come back to it later. Yesterday I decided to try listening without naming each sound. Today I noticed the silence between train announcements. |

### What needs a decision next?

| Career · Opportunities and follow-ups | Wallet · Bills and renewals |
| --- | --- |
| [![A sound editor application shows a history, a next step and a confirmed portfolio conversation.](docs/images/career.png)](docs/images/career.png) | [![A language club trial ends before a family photo plan renews.](docs/images/wallet.png)](docs/images/wallet.png) |
| Track roles, research, applications and upcoming conversations. Harbor Radio wants two clips. Before the interview I need to check which ones I can share. | Compare trial end dates and renewals. Check how much space the family uses before paying for another month. Keep balances, credit, memberships and benefits here too. |

### Where did I put it?

| Inventory · Physical belongings | Files · A catalogue of documents |
| --- | --- |
| [![Searching for adapter reveals the model and the front pocket of the blue suitcase.](docs/images/inventory.png)](docs/images/inventory.png) | [![The print-ready route cards appear above the outdated drafts and a recording checklist.](docs/images/files.png)](docs/images/files.png) |
| Search by item, model, location or specifications. Before buying another adapter, check the blue suitcase. The spare bike lights are in the hall cupboard. | Identify the print-ready route cards and avoid the draft with the old bridge. The catalogue in the source code lists names, dates, sizes and descriptions. The files stay in your own storage. |

### What stays with me?

| Notes · Guides I reuse | Settings · My workspace |
| --- | --- |
| [![A field guide covers planning, listening and permission to share recordings.](docs/images/notes.png)](docs/images/notes.png) | [![Settings shows the theme, session policy and how to manage agent access.](docs/images/settings.png)](docs/images/settings.png) |
| Turn lessons into a field guide in MDX. Walk the route at the same hour, listen before recording and check consent before sharing. Edit these pages in source. | Choose a theme for this browser, check how long sign-in lasts and find key controls in Agents. Settings lists configuration names without revealing their values. |

Notes, Files and Settings have no agent endpoints. Diary has its own permission. None of the four demo agents can read it, but granting access would expose every entry and follow-up.

## Switching assistants

Try creating **Morning reader** with access to today’s Schedule, no optional fields and no writes. Open **View as**. It can see the names of today’s plans. The train next week, meeting notes and diary stay out of view.

When you’re ready, issue a key to a compatible client and revoke the old assistant’s key. The new client can discover its allowed operations and read current records. Revocation stops future access through that key. It cannot recall data already delivered.

Context Home runs without an assistant. You decide what to record. It doesn’t import chat histories, sync accounts or run a model. Connecting a real assistant requires an HTTP-capable client or adapter.

[Product tour](docs/tour.md) · [Agent API and permissions](docs/agent-api.md) · [Private setup and checks](docs/setup.md) · [简体中文](README.zh-CN.md)
