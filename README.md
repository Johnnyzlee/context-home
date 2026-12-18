# <img src="docs/images/home.svg" width="30" alt=""> Context Home

**[▶ Try the live demo](https://johnnyzlee.github.io/context-home/?lang=en)**　No installation or sign-in. Changes stay in this tab and reset on refresh.

**English** · [简体中文](README.zh-CN.md)　 / 　[Tour](docs/tour.md) · [Run locally](#try-the-demo) · [Deploy](#deploy-your-own) · [Connect an assistant](#connect-an-assistant) · [Explore the workspace](#inside-the-workspace)

Context Home is a private website for your calendar, project history and files. You host it yourself and choose what each AI assistant can read or change. When you switch assistants, your records stay in place.

In the demo, Muse suggests setting aside time to review a credit card bill before it’s due. Once you approve the event, Hermes can see it when planning a trip. Muse can’t read your calendar, and Hermes can’t see the bill.

![Overview shows two weeks of plans, a change of meeting place and a proposal from Muse.](docs/images/overview.png)

## One calendar, four assistants

You can add plans through any assistant you authorize. In the demo, Hermes can add events directly. The other three need your approval.

**[Coordinate a trip](docs/tour.md#catching-a-train)**<br>
Hermes can read the next 14 days of events, including times and places. It sees a train departing at 09:10 and adds an 08:40 meeting at the north entrance of Central Station.

**[Prepare for a meeting](docs/tour.md#tomorrows-meeting)**<br>
小豆 can see titles, dates and times for the next seven days. It suggests preparing two questions at 14:40 for the 15:00 design review. The room and budget note stay private.

**[Review upcoming charges](docs/tour.md#suggesting-events-without-reading-my-calendar)**<br>
A credit card bill and a photo storage renewal fall a day apart. Muse suggests reviewing both at 19:00 the evening before the bill is due. Context Home cannot make payments.

**[Plan for an interview](docs/tour.md#suggesting-events-without-reading-my-calendar)**<br>
Only Grok Bot has access to your applications. Harbor Radio has asked for two field recordings. Grok Bot suggests setting aside the evening before the interview to choose clips you have permission to share.

![Each assistant has its own permissions for reading records and adding events.](docs/images/agents.png)

## Try the demo

In the [browser demo](https://johnnyzlee.github.io/context-home/?lang=en), choose **Review proposal → Approve change → View as Hermes**. The new event is highlighted. Switch to Muse to compare what each assistant can read.

The [browser version](demo/README.md) uses fictional records and simulated assistants. Use **Reset** to start over. Please keep personal information out of the demo.

### Run locally with the API

Install Git and Node.js 24 to test the full app with its local API and an in-memory database. No account, hosted database or model key is required.

~~~sh
git clone https://github.com/Johnnyzlee/context-home.git
cd context-home
npm ci
npm run demo
~~~

Follow the **Open Context Home** link in your terminal. Approve a proposal from Muse, then check what Hermes can see.

1. On **Overview**, choose **Review proposal** on the Muse card, then **Approve change**. This adds “Check renewals and the upcoming bill” to your calendar.
2. Open **View as** for Muse. Select **Wallet · Bills**, then **Show records**. You’ll see the amount and due date. Muse can propose events but can’t read your calendar.
3. Return to **All agents** and open **Hermes → View as**. The new event appears in Schedule. The bill itself stays private.

[Four local scripts](scripts/demo-agents.mjs) call the API with separate temporary keys. The demo runs without a model or a connection to any of the named services. Switching languages in the top bar preserves the original text of your records. Run `npm run demo:zh` for Chinese examples.

Keep the demo on your own machine. Press `Ctrl+C` to stop. Restart for a fresh workspace. [Explore more examples in the illustrated tour](docs/tour.md).

## Keeping context across assistants

An assistant connected to your calendar might know where a group plans to meet but have no access to the chat where the group changed its route. Recording the decision separately lets a new assistant understand it without reading the entire conversation.

For the [neighborhood listening walk](docs/tour.md#from-an-idea-to-a-day-out), **Schedule** lists the new meeting place. A note in **Threads** explains why the group moved. The footbridge lift broke, and the route needs to be step-free. With access to both records, Hermes schedules a check of the side gate three days before the walk.

Once you deploy the site, desktop and cloud assistants can connect without joining your home network. Even when your computer is off, you can use your phone to check the week ahead, fill in a missing location or remove an outdated entry.

## Deploy your own

Both options require Git, Node.js 24 with npm, the PostgreSQL command-line tool `psql`, a Neon account and a [dedicated Postgres database](docs/setup.md#prepare-a-database).

| Platform | What you need |
| --- | --- |
| [Vercel](docs/setup.md#vercel) | A Vercel account. Deploy the Next.js project with the Vercel CLI. |
| [Cloudflare](docs/setup.md#cloudflare) | A Cloudflare account on Workers Paid and a running Docker engine. The site runs on Cloudflare Containers. |

The [setup guide](docs/setup.md) covers database initialization, site settings and deployment checks. It includes a [setup prompt for Codex or Claude Code](docs/setup.md#ask-a-coding-assistant). Enter credentials locally or in the provider’s dashboard. Keep them out of chat.

## Connect an assistant

Your assistant needs to support HTTP requests, either directly or through an adapter. For a morning briefing, you can give it read-only access to today’s events.

1. Open **Agents → New agent**. Under **Permissions**, set **Read** to **All eligible entries in the window** and **Date window** to **Today**. Select only **Time**. Leave **Create** and **Update** on **Deny**, then select **Save permissions**.
2. Check **View as** before issuing a key. Store the key in the assistant’s credential manager.
3. Have the assistant [read today’s schedule](docs/agent-api.md#a-minimal-read) when preparing the briefing. If you switch assistants, revoke the old key and give the new assistant its own permissions.

### Preview access

![The owner sees the full design review. 小豆 sees the title and time and can propose a preparation slot.](docs/images/context-flow.svg)

Calendar permissions apply to dates and fields. In the demo, the seven-day window for 小豆 includes the birthday cake pickup as well as the design review. To keep titles private, disable calendar reads and allow proposals only. [Compare both views](docs/tour.md#tomorrows-meeting).

You can share files individually. Permissions for Wallet, Career and Diary apply to each module as a whole. For example, Muse can read balances and memberships as well as bills. [See the full permission guide](docs/agent-api.md#what-a-grant-means).

### Activity

**Agents → Today’s activity** counts the records returned to each assistant by module. Reading one record twice counts twice. Open **Activity** to inspect individual requests.

![A daily breakdown of records returned by module and assistant.](docs/images/today.png)

The log covers requests to this site only. Revoking access blocks future reads and writes, but copies already downloaded may remain with the assistant.

## Inside the workspace

**Overview** shows the next 14 days, a recent project update and one proposal awaiting review. Select any screenshot to enlarge it.

| Radar | Schedule |
| --- | --- |
| [![Pottery registration and a call for neighborhood sounds.](docs/images/radar.png)](docs/images/radar.png) | [![A team meeting and a recorder pickup with times and locations.](docs/images/schedule.png)](docs/images/schedule.png) |
| Save the registration date for a pottery class while you check whether beginners can borrow tools. The class stays off your calendar until you decide to attend. | Schedule the walk, recorder pickup and equipment return as separate events. Set weekly meetings to repeat. |

| Threads | Diary |
| --- | --- |
| [![The group moved to the courtyard because the footbridge lift broke.](docs/images/threads.png)](docs/images/threads.png) | [![A diary entry with a follow-up the next day.](docs/images/diary.png)](docs/images/diary.png) |
| Keep decisions with the events that led to them. When planning the next walk, check why the group changed routes. | Write a dated entry and add observations later. All four demo assistants have diary access turned off. |

| Career | Wallet |
| --- | --- |
| [![A sound editor application with its history and confirmed interview.](docs/images/career.png)](docs/images/career.png) | [![A trial ending soon and an upcoming photo storage renewal.](docs/images/wallet.png)](docs/images/wallet.png) |
| Keep the job description, correspondence and next step with each application. Before the interview, check which samples the producer requested. | Review trial end dates, subscriptions and credit card bills together before deciding whether to renew or change plans. |

| Inventory | Files |
| --- | --- |
| [![Models and ports for a laptop, a projector and a speaker.](docs/images/inventory.png)](docs/images/inventory.png) | [![An itinerary, a wiring checklist and a text placeholder for an ID copy.](docs/images/files.png)](docs/images/files.png) |
| Record models, ports and storage locations. For [movie night](docs/tour.md#movie-night-at-home), an assistant can suggest connecting the laptop to the projector over HDMI and plugging a spare speaker into its 3.5 mm output. | Download an itinerary at check-in or let an assistant retrieve it. Each grant covers one file for up to an hour. You can revoke it earlier. |

Files are stored in the workspace database without end-to-end encryption. The sample ID copy is a text placeholder. Never upload real documents to the demo.

| Notes | Settings |
| --- | --- |
| [![A field recording guide for a listening walk.](docs/images/notes.png)](docs/images/notes.png) | [![Language, appearance and session settings.](docs/images/settings.png)](docs/images/settings.png) |
| Keep reusable guides, such as an equipment and consent checklist for field recordings. Notes are MDX files maintained in the source tree. | Switch language or theme, check session duration and open the agent settings. Assistants cannot access Notes or Settings. |

## Updates and feedback

Follow [recent changes](https://github.com/Johnnyzlee/context-home/commits/main/) or share a use case in [GitHub Issues](https://github.com/Johnnyzlee/context-home/issues). Use fictional data in reports and screenshots. Omit credentials, database URLs and personal details.

[Product tour](docs/tour.md) · [Setup guide](docs/setup.md) · [Agent API](docs/agent-api.md) · [简体中文](README.zh-CN.md)
