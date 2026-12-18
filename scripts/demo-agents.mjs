import { randomUUID } from "node:crypto";

// Four deterministic API clients. Only the launcher knows the temporary keys.
// No Owner session, model, provider SDK or external request is involved.
function client(port, key) {
  async function request(path, change) {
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
    if (response.status !== (change ? 202 : 200))
      throw new Error(`Unexpected status on ${path}: ${response.status}`);
    return response.json();
  }

  return {
    async read() {
      const grants = await request("access");
      const { complete, collections } = await request("snapshot");
      if (!complete) throw new Error("Incomplete snapshot");
      return { grants, collections };
    },
    async propose(change) {
      const receipt = await request("schedules", change);
      if (receipt.state !== "pending") throw new Error("Expected an approval request");
      return receipt;
    },
  };
}

function earlier(time, minutes) {
  const [hour, minute] = time.split(":").map(Number);
  return new Date((hour * 60 + minute - minutes) * 60000).toISOString().slice(11, 16);
}

async function listeningWalk(muse) {
  const { grants, collections } = await muse.read();
  if (grants.schedule.create !== "review" || grants.modules.threads !== "read")
    throw new Error("Unexpected grants");
  const walk = collections.schedules.items.find((item) => item.title === "Community listening walk");
  const thread = collections.threads.items.find((item) => item.title === walk?.title);
  const decision = collections["threads/events"].items.find(
    (event) => event.threadId === thread?.id && event.body.includes("Check the side gate"),
  );
  if (!walk || !decision || !decision.title.includes(walk.location))
    throw new Error("Missing demo context");

  const visit = new Date(walk.date + "T00:00:00Z");
  visit.setUTCDate(visit.getUTCDate() - 3);
  return muse.propose({
    title: "Check the side gate for step-free access",
    date: visit.toISOString().slice(0, 10),
    time: walk.time,
    location: walk.location,
  });
}

async function meeting(dou) {
  const { collections } = await dou.read();
  const review = collections.schedules.items.find((item) => item.title === "Team design review");
  if (!review || "notes" in review || "location" in review || collections.threads)
    throw new Error("Unexpected meeting context");
  return dou.propose({
    title: "Prepare two questions for the design review",
    date: review.date,
    time: earlier(review.time, 20),
  });
}

async function trip(hermes) {
  const { collections } = await hermes.read();
  const train = collections.schedules.items.find((item) => item.title === "Train to Harbor Bay");
  if (!train || !train.location || "notes" in train || collections.diary)
    throw new Error("Unexpected travel context");
  return hermes.propose({
    title: "Meet at the station before the train",
    date: train.date,
    time: earlier(train.time, 30),
    location: train.location,
  });
}

async function watchlist(grokBot) {
  const { collections } = await grokBot.read();
  if (!collections.radar?.items.length || Object.keys(collections).length !== 1)
    throw new Error("Expected Radar access only");
}

export async function runExamples(port, keys) {
  await listeningWalk(client(port, keys.muse));
  await meeting(client(port, keys.dou));
  await trip(client(port, keys.hermes));
  await watchlist(client(port, keys.grok));
}
