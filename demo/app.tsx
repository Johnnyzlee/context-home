import { useEffect, useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowUpRight,
  ChevronRight,
  Menu,
  RotateCcw,
  X,
  Compass,
  ExternalLink,
  CheckCircle2,
  House,
} from "lucide-react";
import { createWorkspace, say, type Text } from "./model";
import { HomeContext, useHome, nav, type Page, type Popup, Preferences, Title } from "./ui";
import { AgentPages, AgentDialog } from "./agents";
import { Calendar, Collection, RecordDialog } from "./workspace";
import "./style.css";

const project = "https://github.com/Johnnyzlee/context-home";
const initialLang = new URLSearchParams(location.search).get("lang") || navigator.language;
const path = () => location.hash.slice(1).split("/");
const groups: Page[][] = [
  ["overview", "schedule", "radar", "career"],
  ["threads", "diary", "wallet", "inventory", "notes", "files"],
  ["agents", "settings"],
];
function Sidebar({ page }: { page: Page }) {
  const { t, label, go, open, zh } = useHome();
  return (
    <div className="rail">
      <div className="brand">
        <a href="#overview" onClick={() => open(null)}>
          <span className="brand-icon">
            <House />
          </span>{" "}
          Context Home
        </a>
        <button onClick={() => open(null)} className="icon compact" aria-label={t("Close", "关闭")}>
          <X />
        </button>
      </div>
      <nav>
        {groups.map((group, i) => (
          <section key={group[0]}>
            <h2>{[t("Planning", "计划"), t("Personal", "个人"), t("Access", "权限")][i]}</h2>
            {group.map((key) => {
              const Icon = nav[key][0];
              return (
                <a
                  key={key}
                  href={"#" + key}
                  onClick={() => open(null)}
                  aria-current={page === key ? "page" : undefined}
                >
                  <Icon />
                  {label(key)}
                </a>
              );
            })}
          </section>
        ))}
      </nav>
      <div className="rail-footer">
        <button onClick={() => go("settings")}>
          <span className="avatar">A</span>
          <span>
            Alex <small>{t("Demo owner", "演示账户")}</small>
          </span>
        </button>
        <a target="_blank" rel="noreferrer" href={project + (zh ? "/blob/main/README.zh-CN.md" : "")}>
          GitHub <ArrowUpRight />
        </a>
      </div>
    </div>
  );
}
function Options() {
  const { t, open, go, zh } = useHome();
  return (
    <>
      <Title
        title={t("Settings", "设置")}
        caption={t("These settings apply to this tab.", "设置仅对当前标签页生效。")}
      />
      <div className="panel options">
        <div>
          <strong>{t("Language and appearance", "语言和外观")}</strong>
          <Preferences />
        </div>
        <div>
          <strong>{t("Assistant permissions", "助手权限")}</strong>
          <button className="button" onClick={() => go("agents")}>
            {t("Manage", "管理")}
            <ChevronRight />
          </button>
        </div>
        <div>
          <strong>{t("Sample workspace", "示例工作区")}</strong>
          <button className="button" onClick={() => open({ kind: "reset" })}>
            <RotateCcw />
            {t("Reset demo", "重置演示")}
          </button>
        </div>
        <div>
          <strong>{t("Deploy your own", "部署自己的网站")}</strong>
          <a
            className="button"
            href={project + "/blob/main/docs/setup" + (zh ? ".zh-CN" : "") + ".md"}
            rel="noreferrer"
            target="_blank"
          >
            {t("Setup guide", "部署指南")} <ExternalLink />
          </a>
        </div>
      </div>
      <p className="fine">
        {t(
          "This interactive demo runs in memory. It has no server account, external assistant, or persistent database. The permissions shown here are a simulation. Use only fictional data.",
          "本演示只使用当前页面的内存，不连接账号、外部助手或持久化数据库。权限为本地模拟，请只使用虚构数据。",
        )}
      </p>
      <a className="link" target="_blank" href="./notices.txt" rel="noreferrer">
        {t("Software notices", "软件许可说明")}
      </a>
    </>
  );
}
function Guide() {
  const { t, open, go, state } = useHome();
  const ideas: [string, string, () => void][] = [
    [
      state.pending.length
        ? t("Review a suggestion", "确认一条建议")
        : t("Propose a new event", "模拟新增日程"),
      state.pending.length
        ? t(
            "Approve an event, then check which assistants can see it.",
            "确认一条日程，再查看哪些助手可以读取它。",
          )
        : t("Choose an assistant and simulate adding an event.", "选择一位助手，模拟添加一条日程。"),
      () => (state.pending.length ? open({ kind: "review", id: state.pending[0].event.id }) : go("agents")),
    ],
    [
      t("Compare calendar views", "比较日程视图"),
      t(
        "Check which details of tomorrow’s design review 小豆 can see. Try changing its permissions.",
        "查看小豆能读到明天设计评审的哪些细节，尝试调整它的权限。",
      ),
      () => go("agents/dou"),
    ],
    [
      t("Connect your equipment", "组合已有设备"),
      t(
        "Compare the ports on a laptop, projector and spare speaker for movie night.",
        "检查电脑、投影仪与音箱的接口，规划一次家庭电影之夜。",
      ),
      () => go("inventory"),
    ],
    [
      t("Share one file", "分享一份文件"),
      t(
        "Allow an assistant to retrieve a sample itinerary, then revoke access.",
        "授权助手获取一份示例行程单，再撤销授权。",
      ),
      () => go("files"),
    ],
  ];
  return (
    <>
      <h2 id="dialog-title">{t("Explore Context Home", "体验 Context Home")}</h2>
      <p>
        {t(
          "Everything here is fictional. Changes stay in this tab until you reset or reload. No external assistants are connected.",
          "这里的记录均为虚构数据，操作只在当前标签页生效。刷新或重置后恢复原样。演示未连接外部助手。",
        )}
      </p>
      {ideas.map(([name, body, action]) => (
        <button className="choice" onClick={action} key={name}>
          <span>
            <strong>{name}</strong>
            <small>{body}</small>
          </span>
          <ChevronRight />
        </button>
      ))}
    </>
  );
}
function Dialog({ popup, reset, page }: { popup: Popup; reset: () => void; page: Page }) {
  const { t, open } = useHome();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  const menu = popup.kind === "menu";
  return (
    <dialog
      ref={ref}
      className={menu ? "drawer" : ""}
      aria-label={menu ? t("Navigation", "导航") : undefined}
      aria-labelledby={menu ? undefined : "dialog-title"}
      onCancel={() => open(null)}
      onClick={(e) => {
        if (e.target === ref.current) open(null);
      }}
    >
      {menu ? (
        <Sidebar page={page} />
      ) : (
        <div className="dialog-body">
          <button
            className="icon close"
            type="button"
            onClick={() => open(null)}
            aria-label={t("Close", "关闭")}
          >
            <X />
          </button>
          {popup.kind === "reset" ? (
            <>
              <h2 id="dialog-title">{t("Reset this demo?", "重置演示？")}</h2>
              <p>
                {t(
                  "This replaces your changes in this tab with the original fictional records and permissions.",
                  "当前标签页中的修改会被清除，所有示例记录和权限都将恢复原样。",
                )}
              </p>
              <div className="actions">
                <button className="button" onClick={() => open(null)}>
                  {t("Cancel", "取消")}
                </button>
                <button className="button primary" onClick={reset}>
                  {t("Reset demo", "确认重置")}
                </button>
              </div>
            </>
          ) : popup.kind === "start" ? (
            <Guide />
          ) : popup.kind === "disabled" ||
            popup.kind === "newAgent" ||
            popup.kind === "review" ||
            popup.kind === "pending" ? (
            <AgentDialog popup={popup} />
          ) : (
            <RecordDialog popup={popup} />
          )}
        </div>
      )}
    </dialog>
  );
}

function App() {
  const [state, update] = useState(() => createWorkspace());
  const [zh, setZh] = useState(initialLang.toLowerCase().startsWith("zh"));
  const [dark, setDark] = useState(false);
  const [route, setRoute] = useState(path);
  const [popup, open] = useState<Popup | null>(null);
  const [toast, notify] = useState<Text>("");
  const [now, tick] = useState(() => Date.now());
  const [epoch, setEpoch] = useState(0);
  const page: Page = Object.hasOwn(nav, route[0]) ? (route[0] as Page) : "overview";
  const t = (en: string, cn: string) => (zh ? cn : en);
  useEffect(() => {
    const changed = () => {
      setRoute(path());
      open(null);
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", changed);
    return () => window.removeEventListener("hashchange", changed);
  }, []);
  useEffect(() => {
    document.documentElement.lang = zh ? "zh-CN" : "en";
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    document.title = nav[page][zh ? 2 : 1] + " · Context Home";
  }, [page, zh, dark]);
  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => notify(""), 3400);
    return () => clearTimeout(id);
  }, [toast]);
  useEffect(() => {
    if (!state.grants.length) return;
    const refresh = () => tick(Date.now());
    const timer = window.setInterval(refresh, 1000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [state.grants]);
  function go(key: string) {
    open(null);
    location.hash = key;
  }
  function reset() {
    update(createWorkspace());
    setEpoch((v) => v + 1);
    go("overview");
    window.scrollTo(0, 0);
    notify(["Demo reset", "演示已重置"]);
  }
  function switchLanguage() {
    const u = new URL(location.href);
    u.searchParams.set("lang", zh ? "en" : "zh-CN");
    history.replaceState(null, "", u);
    setZh(!zh);
  }
  return (
    <HomeContext.Provider
      value={{
        state,
        update,
        dark,
        zh,
        open,
        go,
        notify,
        now,
        switchLanguage,
        switchTheme: () => setDark(!dark),
      }}
    >
      <aside>
        <Sidebar page={page} />
      </aside>
      <div className="shell">
        <header>
          <div className="flex">
            <button
              className="icon compact"
              onClick={() => open({ kind: "menu" })}
              aria-label={t("Open menu", "打开菜单")}
            >
              <Menu />
            </button>
            <a className="mobile-brand" href="#overview">
              <span className="brand-icon">
                <House />
              </span>
              Context Home
            </a>
            <span className="crumb">
              {t("Personal Workspace", "个人工作区")} <span>/</span>
            </span>
            <strong className="page-name">{nav[page][zh ? 2 : 1]}</strong>
          </div>
          <div className="flex">
            <span className="badge owner">{t("Owner", "管理员")}</span>
            <Preferences />
          </div>
        </header>
        <div className="page">
          <div className="demo">
            <div className="flex">
              <strong>
                <i />
                {t("Live demo", "在线演示")}
              </strong>
              <span>{t("Sample data · Refresh to start over", "虚构数据 · 刷新后重置")}</span>
            </div>
            <div className="flex">
              <button onClick={() => open({ kind: "start" })}>
                <Compass />
                {t("Guide", "使用指引")}
              </button>
              <button onClick={() => open({ kind: "reset" })}>
                <RotateCcw />
                {t("Reset", "重置")}
              </button>
            </div>
          </div>
          <div key={epoch + ":" + route.join("/")}>
            {page === "overview" || page === "schedule" ? (
              <Calendar overview={page === "overview"} selected={route[1]} highlight={route[2]} />
            ) : page === "agents" ? (
              <AgentPages id={route[1]} tab={route[2]} highlight={route[3]} />
            ) : page === "settings" ? (
              <Options />
            ) : (
              <Collection area={page} />
            )}
          </div>
        </div>
      </div>
      {popup && <Dialog key={popup.kind} popup={popup} reset={reset} page={page} />}
      {toast && (
        <div className="toast" role="status">
          <CheckCircle2 />
          {say(toast, zh)}
        </div>
      )}
    </HomeContext.Provider>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
