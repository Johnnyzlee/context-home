import { getTranslations } from "@/lib/i18n/server";
import { ApplicationDetailsFields } from "@/components/application-details-fields";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth-server";
import { getApplicationEditor, ProgressError } from "@/lib/career-progress";
import { PlanningText } from "@/components/planning-text";
import { CareerProgressFields } from "@/components/career-progress-fields";
import { ProgressSubmit } from "@/components/career-progress-controls";

export default async function EditApplication({ params }: { params: Promise<{ id: string }> }) {
  const tr = await getTranslations();
  await requireSession("owner");
  const { id } = await params;
  let data;
  try {
    data = await getApplicationEditor(id);
  } catch (e) {
    if (e instanceof ProgressError && ["not-found", "invalid-input"].includes(e.code)) notFound();
    return (
      <p role="alert" className="notice-banner">
        {tr("Application progress is unavailable. Reload to try again.")}
      </p>
    );
  }
  const { opportunity, progress, revision, baseline, deleteProof } = data;
  return (
    <div className="page-stack planning-page">
      <a href="/career" className="text-link">
        {tr("← Career")}
      </a>
      <header className="page-heading">
        <div>
          <h1>{tr("Edit application")}</h1>
          <p>
            <PlanningText>{opportunity.organization}</PlanningText> ·{" "}
            <PlanningText>{opportunity.role}</PlanningText>
          </p>
        </div>
      </header>
      <section className="knowledge-card planning-card">
        <form className="diary-form" method="post">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="revision" value={revision} />
          <input type="hidden" name="baseline" value={baseline} />
          <ApplicationDetailsFields details={opportunity} passed={data.passed} />
          <CareerProgressFields progress={progress} />
          <div className="quant-actions">
            <ProgressSubmit deleteProof={deleteProof}>
              <strong>
                <PlanningText>{opportunity.organization}</PlanningText> ·{" "}
                <PlanningText>{opportunity.role}</PlanningText>
              </strong>
            </ProgressSubmit>
            <a className="text-link" href={`/career#career-opportunity-${id}`}>
              {tr("Cancel")}
            </a>
          </div>
          <noscript>{tr("Enable JavaScript to save changes.")}</noscript>
        </form>
      </section>
    </div>
  );
}
