import { randomUUID } from "node:crypto";
import chinese from "../src/content/demo.zh-CN.json" with { type: "json" };

// Local, deterministic API clients. No Owner session, provider SDK or model.
function client(port, key) {
  async function request(path, change, status = 200) {
    const response = await fetch(`http://127.0.0.1:${port}/api/v1/${path}`, {
      method: change ? "POST" : "GET",
      redirect: "error",
      signal: AbortSignal.timeout(90000),
      headers: {
        Authorization: "Bearer " + key,
        ...(change && { "Content-Type": "application/json", "Idempotency-Key": randomUUID() }),
      },
      body: JSON.stringify(change),
    });
    if (response.status !== status) throw new Error(`Unexpected status on ${path}: ${response.status}`);
    return response.json();
  }
  return {
    async read() {
      const grants = await request("access");
      const { complete, collections } = await request("snapshot");
      if (!complete) throw new Error("Incomplete snapshot");
      return { grants, collections };
    },
    async add(change, direct = false) {
      const receipt = await request("schedules", change, direct ? 200 : 202);
      if (receipt.state !== (direct ? "applied" : "pending")) throw new Error("Unexpected write mode");
    },
  };
}

function daysBefore(date, days) {
  const day = new Date(date + "T00:00:00Z");
  day.setUTCDate(day.getUTCDate() - days);
  return day.toISOString().slice(0, 10);
}

function earlier(time, minutes) {
  const [hour, minute] = time.split(":").map(Number);
  return new Date((hour * 60 + minute - minutes) * 60000).toISOString().slice(11, 16);
}

async function renewals(muse, sample) {
  const { collections } = await muse.read();
  const subscription = collections.wallet.items.find((s) => s.autoRenew);
  const bill = collections["wallet/bills"].items[0];
  const card = collections["wallet/credit"].items.find((c) => c.id === bill.cardId);
  if (!subscription?.date || !card || !bill.dueOn || collections.schedules || collections.career)
    throw new Error("Unexpected wallet context");
  // A calendar title may be shared with someone else. Leave amounts, specific
  // services, account details and the bill itself inside Wallet.
  await muse.add({
    title: sample("Check renewals and the upcoming bill"),
    date: daysBefore([subscription.date, bill.dueOn].sort()[0], 1),
    time: "19:00",
  });
}

async function meeting(dou, sample) {
  const { collections } = await dou.read();
  const review = collections.schedules.items.find((item) => item.title === sample("Team design review"));
  if (!review || "notes" in review || "location" in review || Object.keys(collections).length !== 1)
    throw new Error("Unexpected meeting context");
  await dou.add({
    title: sample("Prepare two questions for the design review"),
    date: review.date,
    time: earlier(review.time, 20),
  });
}

async function logistics(hermes, sample) {
  const { grants, collections } = await hermes.read();
  const plans = collections.schedules.items;
  const walk = plans.find((item) => item.title === sample("Community listening walk"));
  const thread = collections.threads.items.find((item) => item.title === walk?.title);
  const decision = collections["threads/events"].items.find(
    (e) => e.threadId === thread?.id && e.body.includes(sample("Check the side gate")),
  );
  const train = plans.find((item) => item.title === sample("Train to Harbor Bay"));
  if (
    !walk ||
    !decision?.title.includes(walk.location) ||
    !train?.location ||
    "notes" in train ||
    grants.schedule.create !== "allow" ||
    collections.wallet ||
    collections.career
  )
    throw new Error("Unexpected travel context");
  const kit = collections.inventory.items;
  const has = (part, port) => kit.some((i) => i.model.startsWith(part) && i.specifications.includes(port));
  if (
    has("Notebook N14", "HDMI") &&
    has("Beam P2", "HDMI") &&
    has("Beam P2", "3.5 mm") &&
    has("Echo S1", "3.5 mm")
  ) {
    await hermes.add(
      {
        title: sample("Test the projector with the laptop and speaker"),
        date: daysBefore(train.date, 2),
        time: "18:00",
      },
      true,
    );
  }
  await hermes.add(
    {
      title: sample("Meet at the station before the train"),
      date: train.date,
      time: earlier(train.time, 30),
      location: train.location,
    },
    true,
  );
  await hermes.add(
    {
      title: sample("Check the side gate for step-free access"),
      date: daysBefore(walk.date, 3),
      time: walk.time,
      location: walk.location,
    },
    true,
  );
}

async function portfolio(grok, sample) {
  const { collections } = await grok.read();
  const application = collections.career.items[0];
  const interview = collections["career/activities"].items.find((a) => a.kind === "interview");
  if (!application?.nextStep || !interview || collections.schedules || collections.wallet)
    throw new Error("Unexpected career context");
  // Do not copy a prospective employer or interview details to the calendar.
  await grok.add({
    title: sample("Choose two recordings cleared for sharing"),
    date: daysBefore(interview.date, 1),
    time: "18:30",
  });
}

export async function runExamples(port, keys, language = "en") {
  const sample = (text) => (language === "zh-CN" ? chinese[text] : text);
  await renewals(client(port, keys.muse), sample);
  await meeting(client(port, keys.dou), sample);
  await logistics(client(port, keys.hermes), sample);
  await portfolio(client(port, keys.grok), sample);
}
