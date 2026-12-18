import { ApplicationDetailsFields } from "@/components/application-details-fields";
import { randomUUID } from "node:crypto";
import { requireSession } from "@/lib/auth-server";
import { CareerProgressFields } from "@/components/career-progress-fields";
import { ProgressSubmit } from "@/components/career-progress-controls";

export default async function NewApplication() {
  await requireSession("owner");
  return (
    <div className="page-stack planning-page">
      <a href="/career" className="text-link">
        ← Career
      </a>
      <header className="page-heading">
        <h1>Add application</h1>
      </header>
      <section className="knowledge-card planning-card">
        <form className="diary-form" method="post">
          <input type="hidden" name="id" value={`web-${randomUUID()}`} />
          <ApplicationDetailsFields />
          <CareerProgressFields progress={{ currentStatus: "", nextStep: "", history: [] }} />
          <div className="quant-actions">
            <ProgressSubmit creating />
            <a className="text-link" href="/career">
              Cancel
            </a>
          </div>
          <noscript>Enable JavaScript to save changes.</noscript>
        </form>
      </section>
    </div>
  );
}
