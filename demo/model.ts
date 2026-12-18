import { ideas, items, plans } from "../src/content/demo-seed";
import chinese from "../src/content/demo.zh-CN.json";
import {
  closedPolicy,
  lastDay,
  parseChange,
  validateEntry,
  validatePolicy,
  type Policy,
} from "@/lib/agents/policy";

export type Text = string | [string, string];
export const say = (v: Text | undefined, zh: boolean) => (Array.isArray(v) ? v[zh ? 1 : 0] : v || "");
const sample = (v: string): Text => [v, chinese[v as keyof typeof chinese] || v];
export const modules = ["radar", "career", "threads", "diary", "wallet", "inventory"] as const;
export type Area = (typeof modules)[number] | "schedule" | "files" | "notes";
export type Card = {
  id: string;
  area: Area;
  title: Text;
  date?: string;
  time?: string;
  place?: Text;
  tag?: Text;
  detail?: Text;
  spec?: Text;
  done?: boolean;
  source?: string;
};
export type Agent = {
  id: string;
  name: string;
  purpose: Text;
  policy: Policy;
  active: boolean;
  reads: Area[];
};
export type Suggestion = { event: Card; reason: Text };
type Grant = { file: string; agent: string; expires: number };
type Log = { agent: string; action: Text; subject: Text };
export type Workspace = {
  today: string;
  cards: Card[];
  agents: Agent[];
  pending: Suggestion[];
  grants: Grant[];
  log: Log[];
};
export function localDate(now = new Date()) {
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
}
export const plus = (start: string, offset: number) => lastDay(start, offset + 1);
export const sorted = (a: Card, b: Card) =>
  ((a.date || "") + (a.time || "")).localeCompare((b.date || "") + (b.time || ""));
export function newAgent(id: string, name: string): Agent {
  return {
    id,
    name,
    purpose: ["Custom assistant", "自定义助手"],
    active: true,
    policy: { ...closedPolicy, fields: [] },
    reads: [],
  };
}
export function createWorkspace(today = localDate()): Workspace {
  const day = (n: number) => plus(today, n);
  const agents: Agent[] = [
    {
      ...newAgent("hermes", "Hermes"),
      purpose: sample("Plans and equipment"),
      reads: ["threads", "inventory"],
      policy: { ...closedPolicy, read: "window", days: 14, fields: ["time", "location"], create: "allow" },
    },
    {
      ...newAgent("dou", "小豆"),
      purpose: sample("Everyday planning"),
      policy: { ...closedPolicy, read: "window", fields: ["time"], create: "review" },
    },
    {
      ...newAgent("muse", "Muse"),
      purpose: sample("Subscriptions and bills"),
      reads: ["wallet"],
      policy: { ...closedPolicy, days: 14, fields: ["time"], create: "review" },
    },
    {
      ...newAgent("grok", "Grok Bot"),
      purpose: sample("Interview preparation"),
      reads: ["career"],
      policy: { ...closedPolicy, fields: ["time"], create: "review" },
    },
  ];
  const cards: Card[] = [
    ...plans.map(
      ([offset, title, time, place, detail, tag], i): Card => ({
        id: "plan" + i,
        area: "schedule",
        title: sample(title),
        date: day(offset),
        time,
        place: sample(place),
        detail: sample(detail),
        tag: sample(tag),
      }),
    ),
    ...ideas.map(
      ([title, tag, place, detail, n], i): Card => ({
        id: "idea" + i,
        area: "radar",
        title: sample(title),
        tag: sample(tag),
        place: sample(place),
        detail: sample(detail),
        date: n === null ? undefined : day(n),
      }),
    ),
    ...items.map(
      ([title, tag, model, place, spec, detail], i): Card => ({
        id: "kit" + i,
        area: "inventory",
        title: sample(title),
        tag: sample(tag),
        place: sample(place),
        detail: sample(detail),
        spec: spec ? [model + " · " + spec, model + " · " + say(sample(spec), true)] : sample(model),
      }),
    ),
    {
      id: "walk",
      area: "threads",
      title: sample("Community listening walk"),
      tag: ["Route update", "路线变更"],
      date: day(-1),
      detail: [
        "The footbridge lift is out. We moved the meeting point to the step-free courtyard. Check the side gate at 17:30 before printing the route cards.",
        "天桥电梯停运，集合地点改到没有台阶的温室庭院。印制路线卡前，先在 17:30 检查侧门。",
      ],
    },
    {
      id: "reviews",
      area: "threads",
      title: sample("Make design reviews shorter"),
      tag: sample("Team"),
      date: day(-2),
      detail: sample("Try a 45-minute meeting with a written agenda."),
    },
    {
      id: "journal",
      area: "diary",
      title: ["On the train", "列车上的几分钟"],
      date: today,
      detail: [
        "For once I noticed the silence between two station announcements. I want to try the same listening exercise on our walk.",
        "今天第一次注意到，两次报站之间有一段安静的时间。下次散步也想试试这样的听觉练习。",
      ],
    },
    {
      id: "journal2",
      area: "diary",
      title: ["The walk home", "回家路上"],
      date: day(-1),
      detail: sample(
        "I kept trying to identify every sound on the walk home. Tomorrow I want to try listening without naming anything.",
      ),
    },
    {
      id: "job",
      area: "career",
      title: ["Sound editor · Harbor Radio", "声音编辑 · 海湾电台"],
      tag: sample("Portfolio chat confirmed"),
      date: day(5),
      place: sample("Studio 3"),
      detail: sample("The studio asked for two short examples of field recording."),
    },
    {
      id: "job2",
      area: "career",
      title: ["Producer · Tide Studio", "节目制作人 · 潮汐工作室"],
      tag: ["Shortlist", "意向职位"],
      date: day(12),
      detail: ["Check the recording schedule before applying.", "投递前先核对节目录制时间。"],
    },
    {
      id: "bill",
      area: "wallet",
      title: sample("Everyday card"),
      spec: "USD 48.00",
      tag: ["Credit card bill", "信用卡账单"],
      date: day(10),
      detail: ["Payment due. Check the monthly statement before paying.", "还款日前核对本月账单。"],
    },
    {
      id: "photo",
      area: "wallet",
      title: sample("Photo storage"),
      spec: ["USD 6.00 / month", "每月 6 美元"],
      tag: ["Auto-renewal", "自动续费"],
      date: day(11),
      detail: sample("Check how much space we use before renewing."),
    },
    {
      id: "language",
      area: "wallet",
      title: sample("Language club"),
      date: day(3),
      tag: sample("Trial"),
      detail: sample("Decide after the last conversation class."),
    },
    {
      id: "file1",
      area: "files",
      title: ["harbor-bay-itinerary.txt", "海湾行程单.txt"],
      date: today,
      detail: [
        "Sample trip. Central Station, north entrance at 08:40. Train at 09:10. Check-in at 15:00.",
        "虚构行程。08:40 中央车站北口集合，09:10 发车，15:00 办理入住。",
      ],
    },
    {
      id: "file2",
      area: "files",
      title: ["film-night-kit.txt", "设备接线清单.txt"],
      date: day(-2),
      detail: [
        "Connect the laptop via HDMI and use the projector’s 3.5 mm output for the speaker.",
        "用 HDMI 线连接电脑和投影仪，将音箱接到投影仪的 3.5 毫米音频输出口。",
      ],
    },
    {
      id: "file3",
      area: "files",
      title: ["id-copy-sample.txt", "证件副本示例.txt"],
      date: day(-3),
      detail: ["Empty text placeholder. No identity details.", "仅为文字占位，不含任何证件信息。"],
    },
    {
      id: "note",
      area: "notes",
      title: ["A field guide to listening walks", "听音散步指南"],
      tag: ["Field notes", "活动指南"],
      detail: [
        "Before leaving\nWalk the route once. Check that the entrance is step-free and the recorder has spare batteries.\n\nAt each stop\nListen for a minute before recording. Separate a constant sound from a passing one.\n\nAfterwards\nLabel each clip by location. Ask for permission before sharing any recording.",
        "出发前\n试走路线，确认入口无台阶，录音机有备用电池。\n\n每次停留\n先静听一分钟再录音。区分持续的背景声和一闪而过的声音。\n\n结束后\n按地点为录音命名，分享前征得许可。",
      ],
    },
  ];
  const state: Workspace = { today, cards, agents, grants: [], pending: [], log: [] };
  return runSamples(state);
}

// All records are fictional. This projection illustrates the API. The actual
// security boundary on a private installation is always the server.
export function visible(state: Workspace, id: string, now: number): Card[] {
  const agent = state.agents.find((a) => a.id === id && a.active);
  if (!agent) return [];
  const p = agent.policy;
  return state.cards.flatMap((c): Card[] => {
    if (c.area === "files")
      return state.grants.some((g) => g.agent === id && g.file === c.id && g.expires > now) ? [c] : [];
    if (c.area !== "schedule") return c.area !== "notes" && agent.reads.includes(c.area) ? [c] : [];
    if (p.read === "none" || (p.read === "own" && c.source !== id)) return [];
    if (p.read === "window" && (!c.date || c.date < state.today || c.date > lastDay(state.today, p.days)))
      return [];
    const card: Card = { area: "schedule", id: c.id, title: c.title, date: c.date };
    if (p.fields.includes("time")) card.time = c.time;
    if (p.fields.includes("location")) card.place = c.place;
    if (p.fields.includes("notes")) card.detail = c.detail;
    return [card];
  });
}
function record(state: Workspace, agent: string, action: Text, subject: Text) {
  return { ...state, log: [{ agent, action, subject }, ...state.log] };
}
export function setAgent(state: Workspace, agent: Agent) {
  validatePolicy(agent.policy);
  const exists = state.agents.some((a) => a.id === agent.id);
  const agents = exists ? state.agents.map((a) => (a.id === agent.id ? agent : a)) : [...state.agents, agent];
  return record(
    {
      ...state,
      agents,
      pending: state.pending.filter((p) => p.event.source !== agent.id),
      grants: state.grants.filter((g) => g.agent !== agent.id),
    },
    agent.id,
    exists ? ["Permissions changed", "权限已更改"] : ["Assistant created", "已新建助手"],
    agent.name,
  );
}
export function editCard(state: Workspace, card: Card, remove = false) {
  const cards = state.cards.filter((c) => c.id !== card.id);
  return {
    ...state,
    cards: remove ? cards : [card, ...cards],
    grants: state.grants.filter((g) => g.file !== card.id),
  };
}
export function shareFile(state: Workspace, file: string, agent: string, now: number, remove = false) {
  const item = state.cards.find((c) => c.area === "files" && c.id === file);
  if (!item || !state.agents.some((a) => a.active && a.id === agent)) return state;
  const grants = state.grants.filter((g) => !(g.file === file && g.agent === agent));
  if (!remove) grants.push({ agent, file, expires: now + 3600000 });
  return record(
    { ...state, grants },
    agent,
    remove ? ["Sharing revoked", "分享已撤销"] : ["File shared for one hour", "已分享文件一小时"],
    item.title,
  );
}
function valid(state: Workspace, event: Card) {
  const a = state.agents.find((a) => a.id === event.source && a.active);
  if (
    !a ||
    a.policy.create === "deny" ||
    event.area !== "schedule" ||
    state.cards.some((c) => c.id === event.id)
  )
    return false;
  try {
    for (const zh of [false, true]) {
      const change = parseChange(
        {
          title: say(event.title, zh),
          date: event.date,
          ...(event.time ? { time: event.time } : {}),
          ...(event.place ? { location: say(event.place, zh) } : {}),
        },
        "create",
        a.policy,
      );
      validateEntry(change, null, state.today, lastDay(state.today, a.policy.days));
    }
    return true;
  } catch {
    return false;
  }
}
export function request(state: Workspace, input: Card, reason: Text): Workspace {
  const { id, title, time, place, date, source } = input;
  const event: Card = { id, area: "schedule", title, time, place, date, source };
  if (!source || !valid(state, event) || state.pending.some((p) => p.event.id === id)) return state;
  if (state.agents.find((a) => a.id === source)?.policy.create === "allow") {
    return record(editCard(state, event), source, ["Added directly", "直接添加日程"], title);
  }
  return record(
    { ...state, pending: [...state.pending, { event, reason }] },
    source,
    ["Proposed schedule entry", "提交日程建议"],
    title,
  );
}
export function decide(state: Workspace, id: string, yes: boolean): Workspace {
  const event = state.pending.find((p) => p.event.id === id)?.event;
  if (!event?.source || !valid(state, event)) return state;
  const next = { ...state, pending: state.pending.filter((p) => p.event.id !== id) };
  return record(
    yes ? editCard(next, event) : next,
    event.source,
    yes ? ["Approved", "已确认添加"] : ["Declined", "已拒绝"],
    event.title,
  );
}
function runSamples(initial: Workspace) {
  let state = initial;
  const find = (agent: string, id: string) => visible(state, agent, 0).find((x) => x.id === id)!;
  const add = (
    source: string,
    id: string,
    title: string,
    date: string,
    time: string,
    reason: Text = "",
    place?: Text,
  ) => {
    state = request(state, { source, id, area: "schedule", title: sample(title), time, date, place }, reason);
  };
  const train = find("hermes", "plan8"),
    walk = find("hermes", "plan6");
  add("hermes", "station", "Meet at the station before the train", train.date!, "08:40", "", train.place);
  add(
    "hermes",
    "gate",
    "Check the side gate for step-free access",
    plus(walk.date!, -3),
    walk.time!,
    "",
    walk.place,
  );
  add("hermes", "movie", "Test the projector with the laptop and speaker", plus(train.date!, -2), "18:00");
  const bill = find("muse", "bill"),
    review = find("dou", "plan3"),
    job = find("grok", "job");
  add("muse", "renewals", "Check renewals and the upcoming bill", plus(bill.date!, -1), "19:00", [
    "Your card payment and photo storage renewal are one day apart. Review them together the evening before the first due date.",
    "信用卡还款日和照片存储续费日相隔一天，建议在还款日前一晚一起核对。",
  ]);
  add("dou", "prep", "Prepare two questions for the design review", review.date!, "14:40", [
    "The design review starts at 15:00. Reserve twenty minutes to prepare.",
    "设计评审在 15:00 开始，提前预留二十分钟准备。",
  ]);
  add("grok", "clips", "Choose two recordings cleared for sharing", plus(job.date!, -1), "18:30", [
    "The interviewer requested two short recordings. Choose them the evening before the interview.",
    "面谈需要两段户外录音，建议提前一晚选好可以分享的作品。",
  ]);
  return state;
}
