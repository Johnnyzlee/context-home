import { getTranslations, useTranslations } from "@/lib/i18n/server";
import { Plus, Radar, Search } from "lucide-react";
import { notFound } from "next/navigation";
import { PageHeading } from "@/components/knowledge-ui";
import { RadarCard, RadarUnavailable } from "@/components/radar-ui";
import { requireSession } from "@/lib/auth-server";
import { radarList, radarSuggestions } from "@/lib/radar";
import { radarGroups } from "@/lib/radar-dates";
import { RadarError, radarId, radarPath, radarTabs, radarView, type RadarTab } from "@/lib/radar-format";

function Filter({ name, options, value }: { name: "category" | "tag"; options: string[]; value: string }) {
  const tr = useTranslations();
  const choices = new Map(options.map((v) => [v.toLowerCase(), v]));
  if (value) choices.set(value.toLowerCase(), value);
  return (
    <label>
      <span className="sr-only">{name === "category" ? tr("Category") : tr("Tag")}</span>
      <select name={name} defaultValue={value}>
        <option value="">{name === "category" ? tr("All categories") : tr("All tags")}</option>
        {[...choices.values()].map((v) => (
          <option key={v} value={v}>
            {v}
          </option>
        ))}
      </select>
    </label>
  );
}

export default async function RadarPage({ searchParams }: PageProps<"/radar">) {
  const tr = await getTranslations();
  await requireSession("owner");
  const params = await searchParams;
  const filters = radarView(params);
  let list, suggestions, target;
  try {
    const requested = params.item ?? params.saved;
    target = requested ? radarId(requested) : undefined;
    [list, suggestions] = await Promise.all([radarList(filters, target), radarSuggestions()]);
  } catch (error) {
    if (!(error instanceof RadarError)) throw error;
    if (error.code === "invalid") notFound();
    return <RadarUnavailable />;
  }
  const { counts, page, pages, items, now } = list;
  const view = { ...filters, page };
  const filtered = !!(view.q || view.category || view.tag);
  const empty = {
    all: tr("Save a notice, an opportunity or a place you’d like to visit."),
    upcoming: tr("Add a date to an item to see it here."),
    someday: tr("Ideas without dates and items you keep after their last date appear here."),
    archive: tr("Expired items and items you archive appear here."),
  };

  return (
    <div className="page-stack radar-page">
      <PageHeading
        title={tr("Radar")}
        description={tr("Things to watch, places to go, and opportunities to explore.")}
        actions={
          <a className="diary-button diary-button-primary" href={radarPath(view, "/radar/new")}>
            <Plus size={16} aria-hidden="true" /> {tr.zh ? "添加关注" : "Add item"}
          </a>
        }
      />
      <div className="radar-tools">
        <nav className="wallet-tabs" aria-label={tr("Radar views")}>
          {(Object.keys(radarTabs) as RadarTab[]).map((tab) => (
            <a
              key={tab}
              aria-current={tab === view.tab ? "page" : undefined}
              href={radarPath({ ...view, tab, page: 1 })}
            >
              {tr(radarTabs[tab])} <span>{counts[tab]}</span>
            </a>
          ))}
        </nav>
        <form className="radar-search" action="/radar" method="get">
          {view.tab !== "all" && <input type="hidden" name="tab" value={view.tab} />}
          <label className="radar-query">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              aria-label={tr("Search Radar")}
              name="q"
              dir="auto"
              maxLength={200}
              defaultValue={view.q}
              placeholder={tr("Search Radar")}
            />
          </label>
          <Filter name="category" options={suggestions.categories} value={view.category} />
          <Filter name="tag" options={suggestions.tags} value={view.tag} />
          <button className="diary-button diary-button-secondary" type="submit">
            {tr("Search")}
          </button>
          {filtered && (
            <a className="text-link" href={radarPath(radarView({ tab: view.tab }))}>
              {tr("Clear")}
            </a>
          )}
        </form>
      </div>
      {target && !list.found && (
        <p className="notice-banner" role="status">
          {tr("This item is outside this view.")}{" "}
          <a className="text-link" href={radarPath(view, "/radar/" + target + "/edit")}>
            {tr("Edit item")}
          </a>
        </p>
      )}
      <noscript>{tr("Enable JavaScript to save, archive or delete items.")}</noscript>
      {Object.entries(radarGroups).map(([group, title]) => {
        const entries = items.filter((item) => item.group === group);
        return entries.length ? (
          <section key={group} className="radar-group" aria-labelledby={"group-" + group}>
            <h2 id={"group-" + group}>{tr(title)}</h2>
            <div className="knowledge-card">
              {entries.map((item) => (
                <RadarCard
                  key={item.id}
                  item={item}
                  view={view}
                  now={now}
                  expanded={item.id === params.item}
                />
              ))}
            </div>
          </section>
        ) : null;
      })}
      {!items.length && (
        <section className="knowledge-card wallet-empty">
          <Radar size={24} aria-hidden="true" />
          <h2>{filtered ? tr("No matching items") : tr("No items here yet")}</h2>
          <p>{filtered ? tr("Try fewer words or clear the filters.") : empty[view.tab]}</p>
        </section>
      )}
      {pages > 1 && (
        <nav className="quant-pagination" aria-label={tr("Radar pages")}>
          {page > 1 ? <a href={radarPath({ ...view, page: page - 1 })}>{tr("← Previous")}</a> : <span />}
          <span>
            {tr("Page")} {page} {tr("of")} {pages}
          </span>
          {page < pages ? <a href={radarPath({ ...view, page: page + 1 })}>{tr("Next →")}</a> : <span />}
        </nav>
      )}
    </div>
  );
}
