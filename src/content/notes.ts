import "server-only";

import type { MDXContent } from "mdx/types";

import { chineseDemo } from "@/lib/demo-language";
import GuideZh, { metadata as chineseGuide } from "@/content/notes/field-guide.zh-CN.mdx";
import Checklist, { metadata as checklist } from "@/content/notes/field-guide.mdx";

type NoteMetadata = {
  slug: string;
  title: string;
  date: string;
  summary: string;
};

export type KnowledgeNote = {
  slug: string;
  title: string;
  date: string;
  summary: string;
  Content: MDXContent;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readMetadata(value: unknown): NoteMetadata {
  if (!isRecord(value)) {
    throw new Error("Note metadata must be an object.");
  }

  const { slug, title, date, summary } = value;

  if (typeof slug !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    throw new Error("Every note needs a lowercase kebab-case slug.");
  }

  if (typeof title !== "string" || !title.trim()) {
    throw new Error(`Note ${slug} needs a title.`);
  }

  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new Error(`Note ${slug} needs an ISO date in YYYY-MM-DD format.`);
  }

  if (typeof summary !== "string" || !summary.trim()) {
    throw new Error(`Note ${slug} needs a summary.`);
  }

  return { slug, title, date, summary };
}

function defineNote(metadataValue: unknown, Content: MDXContent): KnowledgeNote {
  return { ...readMetadata(metadataValue), Content };
}

export const privateNotes: readonly KnowledgeNote[] = [
  chineseDemo() ? defineNote(chineseGuide, GuideZh) : defineNote(checklist, Checklist),
];

const noteSlugs = new Set<string>();

for (const note of privateNotes) {
  if (noteSlugs.has(note.slug)) {
    throw new Error(`Duplicate note slug: ${note.slug}`);
  }

  noteSlugs.add(note.slug);
}

export function getNoteBySlug(slug: string) {
  return privateNotes.find((note) => note.slug === slug);
}
