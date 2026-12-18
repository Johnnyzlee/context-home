import { createContext, useContext } from "react";
import {
  LayoutGrid,
  CalendarDays,
  Radio,
  BriefcaseBusiness,
  MessagesSquare,
  BookOpen,
  WalletCards,
  Box,
  Files,
  NotebookText,
  Bot,
  Settings2,
  type LucideIcon,
  Check,
  ChevronRight,
  CalendarPlus,
  Sun,
  Moon,
} from "lucide-react";
import { say, type Agent, type Area, type Card, type Text, type Workspace } from "./model";

export type Page = Area | "overview" | "agents" | "settings";
export const nav: Record<Page, [LucideIcon, string, string]> = {
  overview: [LayoutGrid, "Overview", "总览"],
  schedule: [CalendarDays, "Schedule", "日程"],
  radar: [Radio, "Radar", "关注"],
  career: [BriefcaseBusiness, "Career", "求职"],
  threads: [MessagesSquare, "Threads", "事项进展"],
  diary: [BookOpen, "Diary", "日记"],
  wallet: [WalletCards, "Wallet", "钱包"],
  inventory: [Box, "Inventory", "物品清单"],
  notes: [NotebookText, "Notes", "笔记"],
  files: [Files, "Files", "文件"],
  agents: [Bot, "Agents", "助手"],
  settings: [Settings2, "Settings", "设置"],
};
export type Popup =
  | { kind: "reset" | "start" | "newAgent" | "pending" | "menu" }
  | { kind: "write"; area: Area; card?: Card; date?: string; agent?: Agent; from?: Card }
  | { kind: "review"; id: string }
  | { kind: "detail" | "share" | "delete"; card: Card }
  | { kind: "disabled"; agent: Agent };
export type Home = {
  state: Workspace;
  update: (next: Workspace) => void;
  dark: boolean;
  zh: boolean;
  switchLanguage: () => void;
  switchTheme: () => void;
  open: (p: Popup | null) => void;
  go: (page: string) => void;
  now: number;
  notify: (message: Text) => void;
};
export const HomeContext = createContext<Home | null>(null);
export function useHome() {
  const h = useContext(HomeContext)!;
  const t = (en: string, cn: string) => (h.zh ? cn : en);
  const txt = (v?: Text) => say(v, h.zh);
  const label = (p: Page) => nav[p][h.zh ? 2 : 1];
  const date = (key?: string, style: "full" | "day" | "short" | "weekday" = "short") => {
    if (!key) return "";
    const opts: Intl.DateTimeFormatOptions =
      style === "weekday"
        ? { weekday: "short" }
        : style === "day"
          ? { month: "short", day: "numeric", weekday: "short" }
          : style === "full"
            ? { year: "numeric", month: "short", day: "numeric", weekday: "long" }
            : { month: "short", day: "numeric" };
    return new Date(key + "T12:00:00Z").toLocaleDateString(t("en", "zh-CN"), { ...opts, timeZone: "UTC" });
  };
  const findAgent = (id: string) => h.state.agents.find((x) => x.id === id)!;
  return { ...h, t, txt, label, date, findAgent };
}
export function Avatar({ agent }: { agent: Agent }) {
  const glyph = agent.id === "dou" ? "豆" : Array.from(agent.name)[0].toUpperCase();
  return (
    <span className={"avatar " + (agent.active ? agent.id : "off")} aria-hidden="true">
      {glyph}
    </span>
  );
}
export function Identity({ agent }: { agent: Agent }) {
  const { txt, t } = useHome();
  return (
    <div className="identity">
      <Avatar agent={agent} />
      <div>
        <strong>{agent.name}</strong>
        <small>{agent.active ? txt(agent.purpose) : t("Disabled", "已停用")}</small>
      </div>
    </div>
  );
}
export function Preferences() {
  const { t, zh, dark, switchLanguage, switchTheme } = useHome();
  return (
    <div className="flex gap">
      <button className="button language" onClick={switchLanguage} lang={zh ? "en" : "zh-CN"}>
        {zh ? "English" : "中文"}
      </button>
      <button
        className="icon"
        aria-label={dark ? t("Light mode", "浅色模式") : t("Dark mode", "深色模式")}
        title={dark ? t("Light mode", "浅色模式") : t("Dark mode", "深色模式")}
        onClick={switchTheme}
      >
        {dark ? <Sun /> : <Moon />}
      </button>
    </div>
  );
}
export function Save({ children }: { children?: React.ReactNode }) {
  const { t } = useHome();
  return (
    <button type="submit" className="button primary">
      <Check />
      {children || t("Save", "保存")}
    </button>
  );
}
export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="empty">{children}</div>;
}
export function PendingButton() {
  const { open, t, state } = useHome();
  return (
    <button className="button" onClick={() => open({ kind: "pending" })}>
      <CalendarPlus />
      {t("For review", "待确认")}
      <span className="counter">{state.pending.length}</span>
      <ChevronRight />
    </button>
  );
}
export function download(card: Card, zh: boolean) {
  const link = document.createElement("a");
  link.download = say(card.title, zh)
    .replace(/[\\/]/g, "-")
    .replace(/(\.txt)?$/, ".txt");
  link.href = URL.createObjectURL(new Blob([say(card.detail, zh)], { type: "text/plain;charset=utf-8" }));
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1500);
}
export function Title({
  title,
  caption,
  children,
}: {
  title: string;
  caption?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="title">
      <div>
        <h1>{title}</h1>
        {caption && <p>{caption}</p>}
      </div>
      <div className="flex gap wrap">{children}</div>
    </div>
  );
}
