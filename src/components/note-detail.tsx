import { useTranslations } from "@/lib/i18n/server";
import Link from "next/link";
import { ArrowLeft, FileText, LockKeyhole } from "lucide-react";

import type { KnowledgeNote } from "@/content/notes";

type NoteDetailProps = {
  note: KnowledgeNote;
  backHref: string;
  backLabel: string;
};

export function NoteDetail({ note, backHref, backLabel }: NoteDetailProps) {
  const tr = useTranslations();
  const Content = note.Content;

  return (
    <div className="note-detail-page">
      <Link className="note-back-link" href={backHref}>
        <ArrowLeft aria-hidden="true" />
        {backLabel}
      </Link>
      <article className="knowledge-card note-document">
        <header className="note-document-header">
          <div className="note-document-heading">
            <span className="note-icon" aria-hidden="true">
              <FileText />
            </span>
            <div>
              <div className="note-document-meta">
                <time dateTime={note.date}>{note.date}</time>
                <span className="access-badge access-badge-owner">
                  <LockKeyhole aria-hidden="true" />
                  {tr("Owner only")}
                </span>
              </div>
              <h1>{note.title}</h1>
            </div>
          </div>
          <p>{note.summary}</p>
        </header>
        <div className="note-document-body">
          <Content />
        </div>
      </article>
    </div>
  );
}
