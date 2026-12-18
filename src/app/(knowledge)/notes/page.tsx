import { NoteCard, PageHeading } from "@/components/knowledge-ui";
import { privateNotes } from "@/content/notes";
import { requireSession } from "@/lib/auth-server";

export default async function NotesPage() {
  await requireSession("owner");

  return (
    <div className="page-stack">
      <PageHeading
        eyebrow="PRIVATE LIBRARY"
        title="Notes"
        description="Browse your private collection of curated notes."
        actions={
          <span className="count-chip">
            {privateNotes.length} {privateNotes.length === 1 ? "note" : "notes"}
          </span>
        }
      />
      <section className="note-list" aria-label="All private notes">
        {privateNotes.map((note) => (
          <NoteCard href={`/notes/${note.slug}`} note={note} key={note.slug} />
        ))}
      </section>
    </div>
  );
}
