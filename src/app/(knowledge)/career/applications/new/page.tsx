import { getTranslations } from "@/lib/i18n/server";
import { ApplicationDetailsFields } from "@/components/application-details-fields";
import { randomUUID } from "node:crypto";
import { requireSession } from "@/lib/auth-server";
import { CareerProgressFields } from "@/components/career-progress-fields";
import { ProgressSubmit } from "@/components/career-progress-controls";

export default async function NewApplication() {
  const tr = await getTranslations();
  await requireSession("owner");
  return (
    <div className="page-stack planning-page">
      <a href="/career" className="text-link">
        {tr("← Career")}
      </a>
      <header className="page-heading">
        <h1>{tr("Add application")}</h1>
      </header>
      <section className="knowledge-card planning-card">
        <form className="diary-form" method="post">
          <input type="hidden" name="id" value={`web-${randomUUID()}`} />
          <ApplicationDetailsFields />
          <CareerProgressFields progress={{ currentStatus: "", nextStep: "", history: [] }} />
          <div className="quant-actions">
            <ProgressSubmit creating />
            <a className="text-link" href="/career">
              {tr("Cancel")}
            </a>
          </div>
          <noscript>{tr("Enable JavaScript to save changes.")}</noscript>
        </form>
      </section>
    </div>
  );
}
