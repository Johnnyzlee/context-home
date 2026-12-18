import { useTranslations } from "@/lib/i18n/server";
import Link from "next/link";
import { ArrowUpRight, FileText, LockKeyhole } from "lucide-react";

import type { KnowledgeNote } from "@/content/notes";

type PageHeadingProps = {
  eyebrow?: string;
  title: string;
  description: string;
  actions?: React.ReactNode;
};

export function PageHeading({ eyebrow, title, description, actions }: PageHeadingProps) {
  return (
    <header className="page-heading">
      <div>
        {eyebrow ? <p className="page-eyebrow">{eyebrow}</p> : null}
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {actions ? <div className="page-heading-actions">{actions}</div> : null}
    </header>
  );
}

type NoteCardProps = {
  note: KnowledgeNote;
  href: string;
  compact?: boolean;
};

export function NoteCard({ note, href, compact = false }: NoteCardProps) {
  const tr = useTranslations();
  return (
    <article className={`knowledge-card note-entry${compact ? " note-entry-compact" : ""}`}>
      <Link className="note-entry-link" href={href}>
        <div className="note-entry-header">
          <span className="note-icon" aria-hidden="true">
            <FileText />
          </span>
          <div className="note-entry-title">
            <div className="note-entry-meta">
              <time dateTime={note.date}>{note.date}</time>
              <span className="access-badge access-badge-owner">
                <LockKeyhole aria-hidden="true" />
                {tr("Owner only")}
              </span>
            </div>
            <h2>{note.title}</h2>
          </div>
          <ArrowUpRight className="note-entry-arrow" aria-hidden="true" />
        </div>
        <div className="note-entry-body">
          <p>{note.summary}</p>
        </div>
      </Link>
    </article>
  );
}

type SectionHeadingProps = {
  title: string;
  description?: string;
  actions?: React.ReactNode;
};

export function SectionHeading({ title, description, actions }: SectionHeadingProps) {
  return (
    <div className="section-heading">
      <div>
        <h2>{title}</h2>
        {description ? <p>{description}</p> : null}
      </div>
      {actions}
    </div>
  );
}
