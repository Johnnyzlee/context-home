import "server-only";
import { getTranslations } from "@/lib/i18n/server";
import { requireSession } from "@/lib/auth-server";
import type { ResearchArea } from "@/lib/research-areas";
import {
  positionSelection,
  positionTracks,
  quantLang,
  researchView,
  researchViews,
} from "@/lib/quant-format";
import {
  CompanyForm,
  QuantErrorNotice,
  QuantLink,
  QuantPagination,
  QuantUnavailable,
} from "@/components/quant-ui";
import { QuantDialog } from "@/components/quant-controls";
import { PositionRow } from "@/components/research-position";
import { PositionFilter } from "@/components/position-filter";
import "@/components/position-filter.css";

type Params = Record<string, string | string[] | undefined>;
export default async function CompanyDirectory({
  searchParams,
  area,
}: {
  searchParams: Promise<Params>;
  area: ResearchArea;
}) {
  const tr = await getTranslations();
  await requireSession("owner");
  const { root, title, actions } = area;
  const p = await searchParams;
  const value = (key: string) => (typeof p[key] === "string" ? p[key].trim() : "");
  const q = value("q").slice(0, 200),
    location = value("location").slice(0, 100),
    role = value("role").slice(0, 100);
  const view = researchView(value("view"), role);
  const tracks = positionSelection("track", p.track);
  const locations = positionSelection("location", p.location);
  const directory = view === "companies";
  const params = { q, page: Number(value("page")) };
  let result;
  try {
    result = directory
      ? {
          mode: "companies" as const,
          data: await area.getIndex({ ...params, location, role }),
        }
      : {
          mode: "positions" as const,
          data: await area.getPositions({ ...params, tracks, locations }),
        };
  } catch {
    return <QuantUnavailable />;
  }
  const { data } = result;
  const href = (page: number) => {
    const query = new URLSearchParams();
    if (directory) query.set("view", view);
    if (q) query.set("q", q);
    if (directory) {
      if (location) query.set("location", location);
      if (role) query.set("role", role);
    } else {
      for (const name of locations) query.append("location", name);
      for (const name of tracks) query.append("track", name);
    }
    if (page > 1) query.set("page", String(page));
    return root + (query.size ? "?" + query : "");
  };
  const back = href(data.page);
  const detail = (id: string) => `${root}/${id}?back=${encodeURIComponent(back)}`;
  return (
    <div className="page-stack quant-page">
      <a className="text-link" href="/career">
        {tr("← Career")}
      </a>
      <header className="page-heading">
        <div>
          <p className="page-eyebrow">{tr("CAREER")}</p>
          <h1>{tr(title)}</h1>
        </div>
        <QuantDialog label={tr("Add company")} trigger={tr("＋ Add company")}>
          <CompanyForm actions={actions} back={back} />
        </QuantDialog>
      </header>
      <QuantErrorNotice code={value("error")} />
      <nav className="position-views" aria-label={tr("Research views")}>
        {Object.entries(researchViews).map(([key, label]) => (
          <a
            key={key}
            href={key === "all" ? root : root + "?view=" + key}
            aria-current={key === view ? "page" : undefined}
          >
            {tr(label)}
          </a>
        ))}
      </nav>
      <form className="quant-filters research-filters" action={root} method="get">
        <input type="hidden" name="view" value={view} />
        <label className="diary-field quant-search">
          <span>{directory ? tr("Search companies") : tr("Search positions")}</span>
          <input
            name="q"
            type="search"
            defaultValue={q}
            maxLength={200}
            placeholder={
              directory ? tr("Company, background, website…") : tr("Company, title, requirements…")
            }
          />
        </label>
        {result.mode === "companies" ? (
          <>
            <label className="diary-field">
              <span>{tr("Company location")}</span>
              <select name="location" defaultValue={location}>
                <option value="">{tr("All locations")}</option>
                {[...new Set([...data.locations, ...(location ? [location] : [])])].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label className="diary-field">
              <span>{tr("Company roles")}</span>
              <select name="role" defaultValue={role}>
                <option value="">{tr("All roles")}</option>
                {[...new Set([...result.data.roles, ...(role ? [role] : [])])].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
          </>
        ) : (
          <>
            <PositionFilter
              label={tr("Job location")}
              emptyLabel={tr("All locations")}
              initialCount={locations.length}
            >
              {[...new Set([...data.locations, ...locations])].map((name) => (
                <label key={name}>
                  <input
                    type="checkbox"
                    name="location"
                    value={name}
                    defaultChecked={locations.includes(name)}
                  />
                  <span lang={quantLang(name)}>{name}</span>
                </label>
              ))}
              {!data.locations.length && !locations.length && <p>{tr("No locations recorded.")}</p>}
            </PositionFilter>
            <PositionFilter
              label={tr("Job type")}
              emptyLabel={tr("All job types")}
              initialCount={tracks.length}
            >
              {Object.entries(positionTracks).map(([key, name]) => (
                <label key={key}>
                  <input type="checkbox" name="track" value={key} defaultChecked={tracks.includes(key)} />
                  <span>{tr(name)}</span>
                </label>
              ))}
            </PositionFilter>
          </>
        )}
        <button className="diary-button diary-button-secondary">{tr("Filter")}</button>
        <a className="text-link" href={directory ? root + "?view=companies" : root}>
          {tr("Reset")}
        </a>
      </form>
      <p className="quant-count">
        {data.total}{" "}
        {directory
          ? data.total === 1
            ? tr("company")
            : tr("companies")
          : data.total === 1
            ? tr("position")
            : tr("positions")}
        {result.mode === "positions" &&
          ` · ${result.data.groups} ${result.data.groups === 1 ? tr("company") : tr("companies")}`}
      </p>
      {result.mode === "companies" ? (
        <div className="research-companies">
          {result.data.companies.map((c) => (
            <section key={c.id} id={"company-" + c.id} className="position-heading">
              <div className="company-identity">
                <h2>
                  <a href={detail(c.id)} lang={quantLang(c.name)}>
                    {c.name} ↗
                  </a>
                </h2>
                {c.summary && <p lang={quantLang(c.summary)}>{c.summary}</p>}
              </div>
              <div className="quant-actions">
                <QuantLink href={c.website} label={tr("Website")} />
                <QuantLink href={c.careers_url} label={tr("Careers")} />
                <a href={detail(c.id) + "#positions"} className="text-link">
                  {tr("Manage positions")}
                </a>
              </div>
            </section>
          ))}
        </div>
      ) : (
        result.data.companies.map((c) => (
          <section id={"company-" + c.id} key={c.id} className="position-group">
            <div className="position-heading">
              <h2>
                <a href={detail(c.id)} lang={quantLang(c.name)}>
                  {c.name} ↗
                </a>
              </h2>
              <a className="text-link" href={detail(c.id) + "#positions"}>
                {tr("Manage positions")}
              </a>
            </div>
            {c.positions.map((job) => (
              <PositionRow key={job.id} position={job} href={detail(c.id) + "#position-" + job.id} />
            ))}
          </section>
        ))
      )}
      {!data.total && (
        <section className="knowledge-card quant-empty">
          <h2>{directory ? tr("No companies found") : tr("No matching positions")}</h2>
          {!directory && (
            <p>
              <a className="text-link" href={root + "?view=companies"}>
                {tr("Browse all companies to add a position")}
              </a>
            </p>
          )}
        </section>
      )}
      <QuantPagination page={data.page} pages={data.pages} href={href} />
    </div>
  );
}
