# A week with Context Home

[Start the local demo](../README.md#try-the-demo) and try these with the sample data. Dates move with the day you start the demo. The screenshots show one run.

## Tomorrow’s meeting

The design review starts at 15:00. A teammate needs to leave for school pickup, so the team will end by 15:45. Open **Threads → Make design reviews shorter** to find out how the agenda changed. Open **Schedule** to see the room and the note about a private budget discussion.

Now open **Agents → 小豆 → View as**. The assistant can see upcoming titles, dates and times. It can propose a prep block at 14:40 without receiving the meeting room, the budget note or the story about school pickup.

The same view also shows a birthday cake pickup. That’s a useful surprise. A seven-day grant covers eligible entries in those seven days, even the ones unrelated to work. Choose a narrower window or no reads when that is too much.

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

The **Neighborhood sound map** open call inspired the walk. An idea, a booking and a decision answer different questions.

| Where to look | What you find |
| --- | --- |
| Radar | A local radio project is collecting short recordings. |
| Schedule | The group will meet in the Glasshouse courtyard at 17:30. |
| Threads | The footbridge lift is out. The route must stay step-free. Check the gate before sending the cards. |
| Notes | A reusable field guide explains what to listen for and when to ask for consent. |
| Diary | A personal reflection about listening without naming every sound. |
| Agents → Muse | A request to check the gate three days before the walk. |

The website doesn’t infer links between these records. The [demo script](../scripts/demo-agents.mjs) matches the Schedule and Thread titles, checks the recorded decision, and uses the scheduled time and venue. The Overview cards independently show the latest non-status event in an active thread and the oldest pending Schedule creation. They can refer to different plans.

## Small things worth keeping

- **Inventory** answers “Where did I put the travel adapter?” Check the front pocket of the blue suitcase. Search for the spare bike lights or the microphone too.
- **Wallet** shows when the language trial ends and when the family photo storage plan renews. You enter and maintain these records yourself.
- **Diary** keeps dated entries and follow-up messages. No demo agent has a Diary grant. Granting it would expose the full text across the module.
- **Career** keeps applications, progress and research separate from personal plans. It starts empty. A dated activity can also appear in Overview.
- **Notes** are curated MDX pages. **Files** is a metadata catalogue. Both are maintained in source and excluded from the Agent API. Keep real content in a private checkout.
- **Settings** controls the theme and explains sign-in. It doesn’t edit credentials.

## Try changing assistants

In **Agents**, create a new identity called “Morning reader”. Under **Permissions**, grant upcoming Schedule reads for one day, leave all optional fields off and deny writes. Save and open **View as**. Compare it with Hermes. You can do this before issuing any key.

That is the handoff. The new assistant starts with a fresh set of permissions. The website still has the decisions you made last week.

[Back to Context Home](../README.md) · [Connect an assistant](agent-api.md)
