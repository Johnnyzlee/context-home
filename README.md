# <img src="docs/images/home.svg" width="30" alt=""> Context Home

**A private website that gives your AI assistants context, on your terms.**

I like trying new models and personal agents. My plans live across apps that barely talk to each other. I can’t easily tell what each assistant read today, and every time I switch, I’m back to explaining which train I booked, why we moved the meeting and what I promised to do next.

So I keep my plans and the reasons behind them on a website I can read and edit myself. I choose what each assistant sees and what it can change. When I switch assistants, my context stays home.

[Try the demo](#try-the-demo) · [See the design](#one-website-different-views) · [Take the tour](docs/tour.md) · [Connect an assistant](docs/agent-api.md)

![The owner’s Overview shows a broken lift, a change of venue and a proposal from Muse to check the side gate, above a 14-day agenda.](docs/images/overview.png)

## Why a personal website?

A weekend trip can start with a video on Douyin. You agree on dates in Feishu, pay a deposit through Alipay, order an adapter on JD, and change the meeting point in a group chat. It’s one trip to you. To your apps, it’s five separate conversations.

Imagine asking 小豆 about the plan in ByteDance’s apps, an assistant in Alipay about the deposit, JoyAI about the JD order, or Muse about a conversation in a Meta app. As these ecosystems reach further into one another, I still have two questions. **Which parts of my life can this assistant see? What do I lose if I leave?**

I don’t need to save every comment under the video. I need to remember that the train leaves at 09:10, we agreed to meet at the north entrance, and the adapter is in the blue suitcase. I want a record complete enough to pick up where I left off, even if I never open the original chat again. A new assistant can start there, with only the parts I choose to share.

## Try the demo

Use Node.js 24 and npm in a clean checkout. No account, database setup or model key is needed.

```sh
git clone https://github.com/Johnnyzlee/context-home.git
cd context-home
npm ci
npm run demo
```

Follow the **Open Context Home** link in your terminal. Four scripted assistants have already used the local API with separate temporary keys. The people, plans and decisions are fictional. The names illustrate personal assistants you might use. The demo runs without contacting those products or their platforms.

1. **Open thread** to find out why the listening walk changed venue.
2. **Review proposal** on Overview. Approve Muse’s gate check, then find it in Schedule. Or reject it and see what stays unchanged.
3. **Compare agents** and choose **View as** for 小豆. Find the design review. Can you see the room or the budget note?
4. Open **Today’s activity** to see what the site actually returned to each agent.

Stop with `Ctrl+C`. The next run starts fresh. Keep the demo on your machine and use fictional data only.

## One website, different views

A calendar entry can carry more information than a scheduling assistant needs. In this example, I want twenty minutes to prepare. The room and the private budget discussion can stay out of the request.

![A full meeting record goes through 小豆’s seven-day Schedule permissions. The assistant receives the title, date and time and proposes a 14:40 prep block for the owner to review.](docs/images/context-flow.svg)

Three decisions shape the design.

- **Keep the reason beside the plan.** Radar holds possibilities. Schedule holds commitments. Threads preserve what changed and why. Moving from interest to commitment is a choice you make.
- **Give each assistant a separate key.** Preview its view before connecting it. Allow reads, require review for supported writes, or explicitly allow direct changes.
- **Keep the website useful on its own.** Open it on your phone, correct a detail, or read the next two weeks. All of that works with every agent turned off.

## Four assistants, one life

These are working examples in the [demo client](scripts/demo-agents.mjs). Each uses a small rule you can inspect.

| Assistant | What it can read in the demo | What it does |
| --- | --- | --- |
| **Muse** | Seven days of Schedule with times and places, plus all Threads | Finds the venue change and proposes checking the step-free entrance before the walk. |
| **小豆** | Seven days of Schedule with times, without locations or notes | Sees a 15:00 design review and proposes preparation at 14:40. |
| **Hermes** | Fourteen days of Schedule with times and places | Finds the 09:10 train and proposes meeting at the station’s north entrance at 08:40. |
| **Grok Bot** | All Radar items, including expired and archived ones | Reads the watchlist, including a pottery class and a film night. It cannot put either on the calendar. |

![The Agents page in dark mode compares four independent permission sets, including one pending request each for Hermes and 小豆 after the Muse decision.](docs/images/agents.png)

### A day in the life

The neighborhood radio station is collecting sounds. I save the open call in **Radar**. Once twelve neighbors agree to a walk, I put it in **Schedule**. Then the footbridge lift breaks. I update the venue and leave the reason in **Threads** so the next person helping me won’t suggest the bridge again.

Muse reads the revised plan and proposes a side-gate check. I can inspect the date, time and location before anything lands on my calendar.

| The decision I kept | The change I can approve |
| --- | --- |
| [![The listening walk thread records the step-free route constraint.](docs/images/thread.png)](docs/images/thread.png) | [![Muse asks the owner to approve a new schedule entry.](docs/images/approval.png)](docs/images/approval.png) |

[Explore the meeting, travel, household and weekend examples →](docs/tour.md)

## What did my agents receive today?

**View as** answers what an agent *could* see now. **Today’s activity** shows what Context Home *sent* through its API. Open a row’s **Activity** for individual requests, outcomes and record references. Repeated reads count each time.

![Owner-only activity report with separate calls, proposals and returned record counts for each of the four agents.](docs/images/today.png)

There are real limits here. A Threads grant covers **every thread**, including the unrelated meeting discussion. A seven-day Schedule grant includes other eligible commitments in that window. Notes and Files have no agent API. The site cannot inspect access an assistant has elsewhere or recall information it already received.

## Switching assistants

Create a new identity with no access. Choose its permissions, preview the result, then give a compatible client its own key. The client can discover its allowed operations and read current records through the API. Revoke the old key when you’re done. Your plans, decisions and corrections stay in the same place.

Context Home does not import chat histories, run a model, or sync your accounts. You decide what to record. A real assistant needs an HTTP-capable connector or a small adapter.

[Agent setup and access rules](docs/agent-api.md) · [Private setup and checks](docs/setup.md) · [Product tour](docs/tour.md)
