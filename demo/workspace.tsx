import { useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  CalendarPlus,
  Check,
  Circle,
  CircleCheck,
  Clock3,
  Download,
  MapPin,
  Pencil,
  Plus,
  Search,
  Share2,
  Trash2,
  X,
} from "lucide-react";
import {
  editCard,
  plus,
  sorted,
  request,
  shareFile,
  say,
  visible,
  type Area,
  type Card,
  type Text,
} from "./model";
import { Empty, nav, Title, useHome, Save, download, PendingButton, type Popup } from "./ui";

function Highlights() {
  const { state, t, txt, date, open, go, findAgent } = useHome();
  const thread = state.cards.find((c) => c.area === "threads");
  const pending = state.pending[0];
  return (
    <div className="highlights">
      <article className="feature">
        <div className="eyebrow">
          <i />
          {t("Latest update", "最新进展")}
        </div>
        <h2>{thread ? txt(thread.title) : t("Threads", "事项进展")}</h2>
        <p>
          {thread
            ? txt(thread.detail)
            : t("Record a decision and what led to it.", "记录一项决定和它的来由。")}
        </p>
        <button
          className="text-btn"
          onClick={() => (thread ? open({ kind: "detail", card: thread }) : go("threads"))}
        >
          {t("Open thread", "查看进展")}
          <ArrowRight />
        </button>
      </article>
      <article className="feature paper">
        {pending ? (
          <>
            <div className="between">
              <strong>{findAgent(pending.event.source!).name}</strong>
              <button className="badge gold" onClick={() => open({ kind: "pending" })}>
                {state.pending.length} {t("for review", "条待确认")}
              </button>
            </div>
            <h2>{txt(pending.event.title)}</h2>
            <p className="flex">
              <Clock3 />
              {[date(pending.event.date, "day"), pending.event.time].filter(Boolean).join(" · ")}
            </p>
            <button className="text-btn" onClick={() => open({ kind: "review", id: pending.event.id })}>
              {t("Review proposal", "查看建议")}
              <ArrowRight />
            </button>
          </>
        ) : (
          <>
            <div className="eyebrow">
              <Check />
              {t("All reviewed", "已全部处理")}
            </div>
            <h2>{t("No pending proposals", "没有待确认的建议")}</h2>
            <p>{t("Compare the records available to each assistant.", "比较每个助手可以读取的记录。")}</p>
            <button className="text-btn" onClick={() => go("agents")}>
              {t("Compare assistants", "对比助手权限")}
              <ArrowRight />
            </button>
          </>
        )}
      </article>
    </div>
  );
}
export function SearchBar({ value, onChange }: { value: string; onChange: (q: string) => void }) {
  const { t } = useHome();
  return (
    <div className="search">
      <Search />
      <input
        type="search"
        aria-label={t("Search", "搜索")}
        value={value}
        placeholder={t("Search records", "搜索记录")}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}
function matches(card: Card, query: string, zh: boolean) {
  return [card.title, card.detail, card.place, card.tag, card.spec, card.date, card.time].some((v) =>
    say(v, zh).toLowerCase().includes(query.trim().toLowerCase()),
  );
}
function EventRow({ event }: { event: Card }) {
  const { state, t, txt, open, update, findAgent } = useHome();
  return (
    <article className={"event panel" + (event.done ? " done" : "")}>
      <button
        className="toggle"
        aria-label={event.done ? t("Mark incomplete", "标记为未完成") : t("Mark complete", "标记为已完成")}
        aria-pressed={!!event.done}
        onClick={() => update(editCard(state, { ...event, done: !event.done }))}
      >
        {event.done ? <CircleCheck /> : <Circle />}
      </button>
      <button className="event-main" onClick={() => open({ kind: "detail", card: event })}>
        <span className="event-meta">{event.time || t("All day", "全天")}</span>
        <span className="event-body">
          <strong>{txt(event.title)}</strong>
          {event.place && (
            <small>
              <MapPin />
              {txt(event.place)}
            </small>
          )}
          {event.detail && <small>{txt(event.detail)}</small>}
        </span>
        {event.source ? (
          <span className="badge green">{findAgent(event.source).name}</span>
        ) : event.tag ? (
          <span className="badge">{txt(event.tag)}</span>
        ) : null}
      </button>
      <button
        className="icon"
        aria-label={t("Edit event", "编辑日程")}
        onClick={() => open({ kind: "write", card: event, area: "schedule" })}
      >
        <Pencil />
      </button>
    </article>
  );
}
export function Calendar({
  overview,
  selected,
  highlight,
}: {
  overview: boolean;
  selected?: string;
  highlight?: string;
}) {
  const { state, open, zh, t, date, go, txt, now } = useHome();
  const [query, search] = useState("");
  const [day, setDay] = useState(
    overview ? state.today : /^\d{4}-\d{2}-\d{2}$/.test(selected || "") ? selected! : "",
  );
  const days = Array.from({ length: 14 }, (_, i) => plus(state.today, i));
  const all = state.cards.filter((c) => c.area === "schedule").sort(sorted);
  const results = all.filter((c) => (query ? matches(c, query, zh) : !day || c.date === day));
  const dates = Array.from(new Set(results.map((c) => c.date!)));
  const fresh = results.find((e) => e.id === highlight);
  const add = () => open({ kind: "write", area: "schedule", date: day || state.today });
  const last = days[13];
  return (
    <>
      <Title
        title={overview ? t("Overview", "总览") : t("Schedule", "日程")}
        caption={
          overview
            ? t("Next 14 days", "未来 14 天") + " · " + date(days[0]) + " – " + date(last)
            : t("All dates · ", "全部日期 · ") + all.length + t(" entries", " 项")
        }
      >
        {!overview && <PendingButton />}
        <button className="button primary" onClick={add}>
          <Plus />
          {t("Add event", "添加日程")}
        </button>
      </Title>
      {overview && <Highlights />}
      {fresh && (
        <div className="tip result">
          <strong>
            {t("Added to Schedule", "已添加到日程")} · {txt(fresh.title)}
          </strong>
          <p>{t("Check who can read this entry.", "查看哪些助手能读取这条日程。")}</p>
          <div className="flex gap wrap">
            {state.agents
              .filter((a) => visible(state, a.id, now).some((c) => c.id === fresh.id))
              .map((a) => (
                <button
                  className="button"
                  key={a.id}
                  onClick={() => go("agents/" + a.id + "/schedule/" + fresh.id)}
                >
                  {t("View as ", "预览 · ")}
                  {a.name}
                  <ArrowUpRight />
                </button>
              ))}
            <button className="text-btn" onClick={() => go("agents")}>
              {t("Compare assistants", "对比助手权限")}
              <ArrowRight />
            </button>
          </div>
        </div>
      )}
      {!overview && (
        <div className="filters">
          <SearchBar value={query} onChange={search} />
          <button
            className={"button" + (!day && !query ? " tinted" : "")}
            onClick={() => {
              search("");
              setDay("");
            }}
          >
            {t("All dates", "全部日期")}
          </button>
          <button
            className="button"
            onClick={() => {
              search("");
              setDay(state.today);
            }}
          >
            {t("Today", "今天")}
          </button>
        </div>
      )}
      {!query && (
        <div className="calendar panel">
          {days.map((key, i) => {
            const count = all.filter((c) => c.date === key).length;
            return (
              <button
                key={key}
                aria-pressed={day === key}
                aria-label={date(key, "full") + " · " + count + t(" events", " 项日程")}
                onClick={() => setDay(!overview && day === key ? "" : key)}
              >
                {i < 7 && <span>{date(key, "weekday")}</span>}
                <b>{Number(key.slice(-2))}</b>
                <small className={count || i === 0 ? "count" : ""}>
                  {i === 0 ? t("Today", "今天") : count || "·"}
                </small>
              </button>
            );
          })}
        </div>
      )}
      {dates.length === 0 && (
        <Empty>
          {query
            ? t("No matching events", "没有匹配的日程")
            : date(day, "day") + " · " + t("No plans yet", "暂无安排")}
          <button className="button" onClick={add}>
            <Plus />
            {t("Add event", "添加日程")}
          </button>
        </Empty>
      )}
      {dates.map((d, i) => (
        <section key={d} className="day">
          <div className="between">
            <h2>
              {date(d, "full")}
              {d === state.today && <span className="badge green">{t("Today", "今天")}</span>}
            </h2>
            {overview ? (
              <button className="text-btn" onClick={() => go("schedule")}>
                {t("All events", "全部日程")}
                <ArrowUpRight />
              </button>
            ) : (
              i === 0 &&
              day && (
                <button className="text-btn" onClick={() => setDay("")}>
                  {t("Clear date", "清除日期")}
                  <X />
                </button>
              )
            )}
          </div>
          {results
            .filter((c) => c.date === d)
            .map((event) => (
              <EventRow key={event.id} event={event} />
            ))}
        </section>
      ))}
      {overview && (
        <button className="button compare" onClick={() => go("agents")}>
          {t("Compare assistant permissions", "对比助手权限")}
          <ArrowRight />
        </button>
      )}
    </>
  );
}
const intro: Record<Exclude<Area, "schedule">, Text> = {
  radar: ["Save ideas before adding them to your calendar.", "先收藏感兴趣的活动，确定后再加入日程。"],
  threads: ["Follow decisions, changes and next steps.", "记录决定、变更和下一步安排。"],
  wallet: [
    "Track upcoming bills and renewals. No payments are made here.",
    "管理账单与续费日期。此处不提供付款功能。",
  ],
  inventory: ["Find equipment by name, model, location or port.", "按名称、型号、位置或接口查找设备。"],
  career: ["Keep interviews, requirements and next steps together.", "跟进职位申请、面谈和作品要求。"],
  diary: ["Personal observations and reflections.", "按日期整理个人记录。"],
  notes: ["A field guide from the sample workspace.", "示例工作区中的现场指南。"],
  files: [
    "Share individual sample text files with selected assistants.",
    "仅供体验的示例文本文件，可逐份授权给指定助手。",
  ],
};
const addNames: Record<Area, Text> = {
  schedule: ["Add event", "添加日程"],
  diary: ["New entry", "写日记"],
  radar: ["Add idea", "添加关注"],
  threads: ["New thread", "新建事项"],
  inventory: ["Add item", "添加物品"],
  notes: ["New note", "新建笔记"],
  wallet: ["Add bill", "添加账单"],
  career: ["Add application", "添加申请"],
  files: ["New text file", "新建文本文件"],
};
export function Collection({ area }: { area: Exclude<Area, "schedule"> }) {
  const { state, open, t, zh, txt, date, label, now } = useHome();
  const [query, search] = useState("");
  const records = state.cards.filter((c) => c.area === area && matches(c, query, zh));
  const Icon = nav[area][0];
  return (
    <>
      <Title title={label(area)} caption={txt(intro[area])}>
        {area !== "notes" && (
          <button className="button primary" onClick={() => open({ kind: "write", area })}>
            <Plus />
            {txt(addNames[area])}
          </button>
        )}
      </Title>
      {area !== "notes" && <SearchBar value={query} onChange={search} />}
      {!records.length && <Empty>{t("No matching records", "没有匹配的记录")}</Empty>}
      <div className="stack">
        {records.map((c) => {
          const shared = state.grants.some((g) => g.file === c.id && g.expires > now);
          return (
            <section className="panel entry" key={c.id}>
              <button className="record" onClick={() => open({ kind: "detail", card: c })}>
                <span className="tile">
                  <Icon />
                </span>
                <span className="body">
                  <strong>{txt(c.title)}</strong>
                  <small>{[txt(c.tag), date(c.date, "day"), txt(c.place)].filter(Boolean).join(" · ")}</small>
                  {c.spec && <span className="spec">{txt(c.spec)}</span>}
                  {c.detail && (
                    <span className={"description" + (area === "notes" ? " long" : "")}>{txt(c.detail)}</span>
                  )}
                </span>
                <ArrowUpRight />
              </button>
              {area === "files" && (
                <div className="row-actions">
                  <button className="text-btn" onClick={() => download(c, zh)}>
                    <Download />
                    {t("Download", "下载")}
                  </button>
                  <button className="text-btn" onClick={() => open({ kind: "share", card: c })}>
                    <Share2 />
                    {shared ? t("Manage sharing", "管理分享") : t("Share", "分享")}
                  </button>
                </div>
              )}
            </section>
          );
        })}
      </div>
    </>
  );
}

type FormDataProps = Extract<Popup, { kind: "write" }>;
function Write({ area, card, from, date, agent }: FormDataProps) {
  const { state, open, update, t, txt, go, notify } = useHome();
  const [error, setError] = useState("");
  const allowTime = !agent || agent.policy.fields.includes("time");
  const allowLocation = !agent || agent.policy.fields.includes("location");
  const schedule = area === "schedule",
    files = area === "files";
  const latest = agent ? plus(state.today, agent.policy.days - 1) : "9999-12-31";
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const val = (name: string) => String(data.get(name) || "").trim();
    const field = (name: "title" | "tag" | "detail" | "place" | "spec") => {
      const v = val(name),
        prev = card?.[name];
      return v && v === txt(prev) ? prev : v || undefined;
    };
    if (!val("title") || (files && !val("detail")))
      return setError(t("Complete the required fields.", "请填写必填项。"));
    const item: Card = {
      id: card?.id || crypto.randomUUID(),
      area,
      title: field("title")!,
      date: val("date") || undefined,
      time: val("time") || undefined,
      place: field("place"),
      spec: field("spec"),
      tag: field("tag"),
      detail: field("detail"),
      done: card?.done,
      source: agent?.id || card?.source,
    };
    if (agent) {
      const next = request(state, item, [
        "Created in the assistant simulator. No model was contacted.",
        "由本地助手模拟器创建，未连接模型。",
      ]);
      if (next === state)
        return setError(
          t(
            "This event falls outside the assistant’s permissions.",
            "该日程超出助手权限，请检查日期和可写字段。",
          ),
        );
      update(next);
      if (agent.policy.create === "review") return open({ kind: "review", id: item.id });
      notify(["Added directly to Schedule", "已直接添加到日程"]);
    } else {
      update(editCard(state, item));
      notify(
        card?.area === "files"
          ? ["Saved. Any previous access has ended.", "已保存，先前的文件授权已失效。"]
          : ["Saved", "已保存"],
      );
    }
    open(null);
    if (schedule) go("schedule/" + item.date);
  };
  return (
    <form onSubmit={submit} autoComplete="off">
      <h2 id="dialog-title">
        {agent ? t("Add as ", "模拟添加 · ") + agent.name : card ? t("Edit", "编辑") : txt(addNames[area])}
      </h2>
      <p>
        {agent
          ? agent.policy.create === "allow"
            ? t("This assistant can add events directly.", "该助手有权直接添加日程。")
            : t("This assistant needs your approval.", "该助手提交的日程需要确认。")
          : t("Use fictional details. Refreshing clears your changes.", "请使用虚构内容。刷新后修改将清除。")}
      </p>
      <label>
        {files
          ? t("Text file name", "文本文件名")
          : area === "inventory"
            ? t("Item name", "物品名称")
            : t("Title", "标题")}
        <input required name="title" maxLength={140} defaultValue={txt(card?.title || from?.title)} />
      </label>
      {area !== "inventory" && !files && (
        <div className="field-pair">
          <label>
            {t("Date", "日期")}
            <input
              name="date"
              type="date"
              min={agent ? state.today : "1900-01-01"}
              max={latest}
              required={schedule || area === "diary"}
              defaultValue={date || card?.date || from?.date || state.today}
            />
          </label>
          {schedule && allowTime && (
            <label>
              {t("Time", "时间")}
              <input name="time" type="time" defaultValue={card?.time || from?.time} />
            </label>
          )}
        </div>
      )}
      {allowLocation && ["schedule", "inventory", "radar", "career"].includes(area) && (
        <label>
          {t("Location", "地点")}
          <input name="place" maxLength={180} defaultValue={txt(card?.place || from?.place)} />
        </label>
      )}
      {!agent && (
        <>
          {!files && area !== "diary" && (
            <label>
              {area === "career" ? t("Status", "进度") : t("Category", "分类")}
              <input maxLength={60} name="tag" defaultValue={txt(card?.tag)} />
            </label>
          )}
          {(area === "inventory" || area === "wallet") && (
            <label>
              {area === "inventory"
                ? t("Brand, model and specifications", "品牌、型号和规格")
                : t("Amount and currency", "金额和币种")}
              <input maxLength={250} name="spec" defaultValue={txt(card?.spec)} />
            </label>
          )}
          <label>
            {files ? t("Text", "文件内容") : t("Notes", "备注")}
            <textarea
              name="detail"
              maxLength={4000}
              rows={3}
              required={files}
              defaultValue={txt(card?.detail)}
            />
          </label>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="actions">
        <button type="button" onClick={() => open(null)} className="button">
          {t("Cancel", "取消")}
        </button>
        <Save>
          {agent
            ? agent.policy.create === "review"
              ? t("Propose event", "提交建议")
              : t("Add event", "添加日程")
            : undefined}
        </Save>
      </div>
    </form>
  );
}
function Share({ card }: { card: Card }) {
  const { t, update, state, now, txt, go } = useHome();
  return (
    <>
      <h2 id="dialog-title">{t("Share file", "分享文件")}</h2>
      <p>
        {txt(card.title)} ·{" "}
        {t(
          "Give access for up to one hour. Files are simulated locally. Revoking access can’t recall a downloaded copy.",
          "授权最长一小时，仅在本页模拟。撤销后，已下载的副本仍会保留。",
        )}
      </p>
      {state.agents
        .filter((a) => a.active)
        .map((a) => {
          const shared = state.grants.some((g) => g.agent === a.id && g.file === card.id && g.expires > now);
          return (
            <div className="line between" key={a.id}>
              <strong>{a.name}</strong>
              <div className="flex gap wrap">
                {shared && (
                  <button className="text-btn" onClick={() => go("agents/" + a.id + "/files")}>
                    {t("Preview", "预览")}
                  </button>
                )}
                <button
                  className="button"
                  onClick={() => update(shareFile(state, card.id, a.id, Date.now(), shared))}
                >
                  {shared ? t("Revoke", "撤销") : t("Share for 1 hour", "分享 1 小时")}
                </button>
              </div>
            </div>
          );
        })}
      {!state.agents.some((a) => a.active) && (
        <Empty>{t("Enable an assistant to share files.", "请先启用一个助手。")}</Empty>
      )}
    </>
  );
}
export function RecordDialog({ popup }: { popup: Popup }) {
  const { t, txt, state, open, update, notify, date, go, zh, now } = useHome();
  if (popup.kind === "write") return <Write {...popup} />;
  if (!("card" in popup) || !popup.card) return null;
  const c = popup.card;
  if (popup.kind === "share") return <Share card={c} />;
  if (popup.kind === "delete")
    return (
      <>
        <h2 id="dialog-title">{t("Delete this record?", "删除这条记录？")}</h2>
        <p>{txt(c.title)}</p>
        <div className="actions">
          <button className="button" onClick={() => open(null)}>
            {t("Cancel", "取消")}
          </button>
          <button
            className="button danger"
            onClick={() => {
              update(editCard(state, c, true));
              open(null);
              notify(["Deleted", "已删除"]);
            }}
          >
            {t("Delete", "删除")}
          </button>
        </div>
      </>
    );
  const schedule = c.area === "schedule";
  return (
    <>
      <h2 id="dialog-title">{txt(c.title)}</h2>
      <div className="stack detail">
        {c.tag && <span className="badge">{txt(c.tag)}</span>}
        {c.date && (
          <div className="flex">
            <CalendarDays />
            {date(c.date, "full")} {c.time}
          </div>
        )}
        {c.place && (
          <div className="flex">
            <MapPin />
            {txt(c.place)}
          </div>
        )}
        {c.spec && <strong>{txt(c.spec)}</strong>}
        {c.detail && <p className="prose">{txt(c.detail)}</p>}
        {c.area === "files" && (
          <div className="flex gap">
            <button className="button" onClick={() => download(c, zh)}>
              <Download />
              {t("Download", "下载")}
            </button>
            <button className="button" onClick={() => open({ kind: "share", card: c })}>
              <Share2 />
              {t("Share", "分享")}
            </button>
          </div>
        )}
        {c.area === "inventory" &&
          c.id === "kit0" &&
          ["kit0", "kit1", "kit2"].every((id) => state.cards.some((item) => item.id === id)) && (
            <div className="tip">
              <strong>{t("Movie night", "家庭影院")}</strong>
              <p>
                {t(
                  "Check the ports. With HDMI in and 3.5 mm out, the projector can link your laptop to a spare speaker.",
                  "检查设备接口。若投影仪有 HDMI 输入和 3.5 毫米音频输出，就能把电脑和闲置音箱连起来。",
                )}
              </p>
            </div>
          )}
        {schedule && (
          <div className="tip">
            <strong>{t("Visible to", "可读取此日程的助手")}</strong>
            <div className="flex gap wrap">
              {state.agents.map(
                (a) =>
                  visible(state, a.id, now).some((item) => item.id === c.id) && (
                    <button className="button" key={a.id} onClick={() => go("agents/" + a.id + "/schedule")}>
                      {a.name}
                      <ArrowUpRight />
                    </button>
                  ),
              )}
              {!state.agents.some((a) => visible(state, a.id, now).some((item) => item.id === c.id)) && (
                <small>{t("Only you", "仅本人可见")}</small>
              )}
            </div>
          </div>
        )}
      </div>
      {c.area !== "notes" && (
        <div className="actions">
          <button
            className="icon red"
            aria-label={t("Delete", "删除")}
            onClick={() => open({ kind: "delete", card: c })}
          >
            <Trash2 />
          </button>
          <button className="button" onClick={() => open({ kind: "write", area: c.area, card: c })}>
            <Pencil />
            {t("Edit", "编辑")}
          </button>
          {!schedule && c.area !== "files" && (
            <button
              className="button primary"
              onClick={() => open({ kind: "write", area: "schedule", from: c })}
            >
              <CalendarPlus />
              {t("Add to schedule", "加入日程")}
            </button>
          )}
        </div>
      )}
    </>
  );
}
