# A week with Context Home

**English** · [简体中文](tour.zh-CN.md)　 / 　[Home](../README.md) · [Agent API](agent-api.md) · [Setup](setup.md)

[Start the local demo](../README.md#try-the-demo) and try these with the sample data. Dates move with the day you start the demo. The screenshots show one run.

## Tomorrow’s meeting

The design review starts at 15:00. A teammate needs to leave for school pickup, so the team will end by 15:45. Open **Threads → Make design reviews shorter** to find out how the agenda changed. Search **Schedule** for `team` to see the room and the note about a private budget discussion.

Now open **Agents → 小豆 → View as**. The assistant can see upcoming titles, dates and times. It can propose a prep block at 14:40 without receiving the meeting room, the budget note or the story about school pickup.

| Owner · Schedule search | 小豆 · View as |
| --- | --- |
| [![The owner sees Studio A and a private budget note on the team design review.](images/meeting-owner.png)](images/meeting-owner.png) | [![The preview shows the meeting title, date and time alongside the birthday cake pickup.](images/meeting-agent.png)](images/meeting-agent.png) |

The same view also shows a birthday cake pickup. That’s a useful surprise. A seven-day grant covers eligible entries in those seven days, even the ones unrelated to work. Choose a narrower window or no reads when that is too much.

On a phone, open **Agents → 小豆 → Approvals**. You can see exactly what will go into Schedule before you decide.

<p align="center">
  <img src="images/mobile.png" width="36%" alt="Overview on a phone with a recent decision and the pending Muse proposal.">
  &nbsp;&nbsp;
  <img src="images/meeting.png" width="36%" alt="The mobile approval screen for 小豆’s proposed 14:40 preparation block, with no meeting location.">
</p>

## Catching a train

The Harbor Bay trip starts eight days from now. That puts the departure beyond 小豆’s seven-day window and inside Hermes’s fourteen days. Compare the two previews. Hermes uses the time and meeting point to propose an 08:40 rendezvous for the 09:10 train.

Try rejecting it. **Activity** records the decision. **Schedule** still contains the train and hotel check-in. Neither the script nor the website makes a reservation or contacts another person.

![Hermes proposes meeting at Central Station thirty minutes before departure.](images/travel.png)

## A weekend idea that might stay an idea

Search **Radar** for the pottery class. Registration opens soon, but you still need to ask about tools. The opening appears in Overview without reserving your afternoon. The outdoor film night might depend on the weather. The dawn chorus has no date at all.

Grok Bot can read these ideas. It has no Schedule access. If you decide to go, add the commitment yourself. Archiving a Radar item takes it out of the active list but leaves it visible to agents with Radar access.

## The listening walk

The **Neighborhood sound map** open call inspired the walk. Imagine taking over the planning a week later. Start with the questions you would ask.

| Your question | Where to look | The detail that matters |
| --- | --- | --- |
| Why go? | Radar | Community radio is collecting short recordings. |
| What did we promise? | Schedule | Twelve neighbors are meeting at the Glasshouse courtyard at 17:30. |
| Why change the route? | Threads | The lift is out. Everyone needs step-free access. |
| What do we print? | Files | Use `route-cards-print.pdf`. The earlier draft still shows the bridge. |
| What goes in my bag? | Inventory | The microphone is in the blue pouch. Batteries are in the desk drawer. |
| How should we record? | Notes | Listen for one minute first and get consent before sharing a clip. |
| What needs my decision? | Agents → Muse | Check the gate three days before the walk. |

| The decision behind the change | The next step awaiting approval |
| --- | --- |
| [![The walk thread records why the group needs a new route.](images/thread.png)](images/thread.png) | [![Muse proposes a side-gate check at the venue.](images/approval.png)](images/approval.png) |

The website doesn’t infer links between these records. The [demo script](../scripts/demo-agents.mjs) matches the Schedule and Thread titles, checks the recorded decision, and uses the scheduled time and venue. The Overview cards independently show the latest non-status event in an active thread and the oldest pending Schedule creation. They can refer to different plans.

## Picking up where you left off

- **Career** → Under Harbor Radio, expand **Timeline**. The producer asked for two short clips. The next step is to check which ones you have permission to share. Find the portfolio conversation in Overview, four days from today. The application is editable in the UI. Calendar activities come from source.
- **Wallet** → Expand **Photo storage** to see what to check before it renews. Compare it with **Language club**, a two-week trial with auto-renew off. You maintain these records. The site cannot change either subscription.
- **Diary** → Read yesterday’s entry, then the follow-up about the pause between announcements. Add your own fictional message. A Diary grant would cover both the original entry and later messages.
- **Settings** → Change the theme. The choice lives in this browser. Restarting the demo resets the fictional records and permissions, but the theme can persist.

## Try changing assistants

In **Agents**, create a new identity called “Morning reader”. Under **Permissions**, choose **All eligible entries in the window** and **Today**. Leave all optional fields off and deny writes. Save and open **View as**. Compare it with Hermes. You can do this before issuing any key.

Look for the team meeting and recorder pickup. The train should be missing, as should the times and locations. Now open **Today’s activity**. An Owner preview doesn’t make an API call as Morning reader. You can inspect the view without giving a client access.

[Back to Context Home](../README.md) · [Connect an assistant](agent-api.md)
