import "server-only";
import { CompanyPositions } from "@/components/research-position";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth-server";
import { QuantError } from "@/lib/quant";
import type { ResearchArea } from "@/lib/research-areas";
import { quantBack, quantId, quantLang, researchView, researchViews } from "@/lib/quant-format";
import { CompanyForm, QuantDelete, QuantErrorNotice, QuantLink, QuantText, QuantUnavailable } from "@/components/quant-ui";
import { QuantDialog } from "@/components/quant-controls";

export default async function CompanyDetail({
  params,
  searchParams,
  area,
}: {
  area: ResearchArea;
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireSession("owner");
  const { root, getCompany, actions } = area;
  const { id } = await params,
    p = await searchParams;
  if (!quantId(id)) notFound();
  const back = quantBack(typeof p.back === "string" ? p.back : "", root);
  const query = new URL(back, "https://workspace.invalid").searchParams;
  const view = researchView(query.get("view") || "", query.get("role") || "");
  let data;
  try {
    data = await getCompany(id);
  } catch (error) {
    if (error instanceof QuantError && error.code === "not-found") notFound();
    return <QuantUnavailable />;
  }
  const c = data.company;
  return (
    <div className="page-stack quant-page">
      <a className="text-link" href={back}>
        ← {researchViews[view]}
      </a>
      <header className="page-heading">
        <div>
          <p className="page-eyebrow">COMPANY RESEARCH</p>
          <h1 lang={quantLang(c.name)}>{c.name}</h1>
        </div>
        <div className="quant-actions">
          <QuantDialog label="Edit company" trigger="Edit company">
            <CompanyForm actions={actions} company={c} back={back} />
          </QuantDialog>
          <QuantLink href={c.website} label="Website" />
          <QuantLink href={c.careers_url} label="Careers" />
        </div>
      </header>
      <QuantErrorNotice
        code={typeof p.error === "string" ? p.error : undefined}
      />
      {c.summary && (
        <section className="company-intro">
          <h2>Company background</h2>
          <p><QuantText value={c.summary} /></p>
        </section>
      )}
      <CompanyPositions
        positions={data.positions}
        companyId={id}
        actions={actions}
        back={back}
      />
      {data.total > 0 && (
        <details className="retired-sources">
          <summary>Legacy sources ({data.total})</summary>
          {data.materials.map(m => (
            <article key={m.id} className="position-heading">
              <span lang={quantLang(m.title)}>{m.title}</span>
              <QuantDelete actions={actions} company={c} material={m} back={back} />
            </article>
          ))}
        </details>
      )}
      <div className="quant-actions">
        <QuantDelete actions={actions} company={c} back={back} />
      </div>
    </div>
  );
}
