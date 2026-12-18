import { getTranslations } from "@/lib/i18n/server";
import { NoteCard, PageHeading } from "@/components/knowledge-ui";
import { privateNotes } from "@/content/notes";
import { requireSession } from "@/lib/auth-server";

export default async function NotesPage() {
  const tr = await getTranslations();
  await requireSession("owner");

  return (
    <div className="page-stack">
      <PageHeading
        eyebrow={tr("PRIVATE LIBRARY")}
        title={tr("Notes")}
        description={tr("Browse your private collection of curated notes.")}
        actions={
          <span className="count-chip">
            {privateNotes.length} {tr.zh ? "篇笔记" : privateNotes.length === 1 ? "note" : "notes"}
          </span>
        }
      />
      <section className="note-list" aria-label={tr("All private notes")}>
        {privateNotes.map((note) => (
          <NoteCard href={`/notes/${note.slug}`} note={note} key={note.slug} />
        ))}
      </section>
    </div>
  );
}
