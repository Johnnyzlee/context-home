# A week with Context Home

**English** · [简体中文](tour.zh-CN.md)　 / 　[Home](../README.md) · [Setup](setup.md) · [Agent API](agent-api.md)

[Start the demo](../README.md#try-the-demo). It comes with two weeks of fictional plans. Four local scripts have each used their own key to read records and add or propose events. Start anywhere.

## Tomorrow’s meeting

The team meets at 15:00 in Studio A. My private note says to discuss the draft budget after the guests leave. How much of that does 小豆 need to help me prepare?

Search **Schedule** for “team”. Then open **Agents → 小豆 → View as** and look for the same meeting.

| My calendar | What 小豆 can see |
| --- | --- |
| [![My view includes Studio A and a private budget note.](images/meeting-owner.png)](images/meeting-owner.png) | [![The assistant sees the time and title, along with the birthday cake pickup.](images/meeting-agent.png)](images/meeting-agent.png) |

小豆 sees the date, time and title. The room and note stay private. The birthday cake pickup is also visible because it falls in the same seven days. To keep those titles private, disable Schedule reads and allow proposals only.

Under **Approvals**, 小豆 suggests setting aside 20 minutes at 14:40. Choose **Approve change** and search Schedule for “two questions”. If you reject the suggestion, the original meeting stays put.

<p align="center">
  <img src="images/mobile.png" width="36%" alt="Overview on a phone with a recent decision and an upcoming bill.">
  <img src="images/meeting.png" width="36%" alt="小豆 suggests preparing two questions twenty minutes before the meeting.">
</p>

## Catching a train

“Which entrance? What time?” Search **Schedule** for “station”. Hermes can read times and locations for the next 14 days and add events directly. It worked back half an hour from the 09:10 train and added 08:40 at the north entrance.

![The train and the earlier meeting that Hermes added to Schedule.](images/travel.png)

In **Files**, find `harbor-bay-itinerary.txt` and choose **Share or remove** below the file name. Select Hermes and choose **Share for 1 hour**. In **Agents → Hermes → View as**, select **Shared files** and choose **Show records**. Only that file appears. Return to Files and choose **Revoke**. Future downloads stop. Previously downloaded copies remain.

## Suggesting events without reading my calendar

- **Muse** can see a subscription and a credit card bill in Wallet. The bill is due first. Muse suggests checking both the day before it’s due. The title leaves out the amounts, card and service names.
- **Grok Bot** sees the Harbor Radio interview and suggests picking two clips at 18:30 the night before. Open **Career → Timeline** to find the producer’s request.

| A change of plans | A reminder to review |
| --- | --- |
| [![The walk thread explains why the group changed its meeting point.](images/thread.png)](images/thread.png) | [![Muse proposes a reminder to check the renewal and bill.](images/approval.png)](images/approval.png) |

These are the two cards at the top of Overview. One opens the latest update in an active thread. The other opens the oldest pending request to add an event. They can be about different things.

## From an idea to a day out

In **Radar**, the community station is looking for a minute of local sound. I invite twelve neighbors on a listening walk and put the date in **Schedule**. When the footbridge lift breaks, I record why we moved to the Glasshouse courtyard in **Threads**.

Hermes can read that decision and the event time. The demo script matches the thread and event titles, then schedules a side gate check three days before the walk. Search Schedule for “side gate”. Other ideas in Radar stay there until you decide to make plans.

## Movie night at home

Search **Inventory** for “film night” and expand the projector. It has HDMI input and a 3.5 mm audio output. The laptop sleeve contains an HDMI cable. The speaker comes with an audio cable. You can put the three devices together tonight.

The script checks those fictional models and ports before adding a test run to Schedule. A connected assistant could suggest combinations from specifications you enter. The site doesn’t detect or control your devices.

## Try changing assistants

Create “Morning reader” in **Agents → New agent**. Grant it today’s Schedule only, turn off all optional fields and deny changes. Save and open **View as** before issuing a key. You should see today’s titles without next week’s train, the budget note or your diary.

For the records the site actually returned today, open **Agents → Today’s activity**. Permissions may have changed since an earlier request.

[Back to the project](../README.md) · [Connect an assistant](agent-api.md)
