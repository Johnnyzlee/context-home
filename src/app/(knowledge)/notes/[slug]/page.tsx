import { getTranslations } from "@/lib/i18n/server";
import { notFound } from "next/navigation";

import { NoteDetail } from "@/components/note-detail";
import { getNoteBySlug } from "@/content/notes";
import { requireSession } from "@/lib/auth-server";

type NotePageProps = {
  params: Promise<{ slug: string }>;
};

export default async function NotePage({ params }: NotePageProps) {
  const tr = await getTranslations();
  await requireSession("owner");
  const { slug } = await params;
  const note = getNoteBySlug(slug);

  if (!note) {
    notFound();
  }

  return <NoteDetail note={note} backHref="/notes" backLabel={tr("Back to Notes")} />;
}
