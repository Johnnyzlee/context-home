import "server-only";
import { dateKeyInHongKong } from "@/lib/calendar";
import { isDemo } from "@/lib/database-config";

export type KnowledgeFile = {
  name: string;
  kind: string;
  size: string;
  updated: string;
  description: string;
};

// Catalogue entries only. No attachments, download URLs or private paths.
function sampleCatalogue(): KnowledgeFile[] {
  const date = (daysAgo: number) => dateKeyInHongKong(new Date(Date.now() - daysAgo * 86400000));
  return [
    {
      name: "route-cards-print.pdf",
      kind: "PDF",
      size: "420 KB",
      updated: date(0),
      description: "Large print · Glasshouse entrance · 12 copies",
    },
    {
      name: "listening-walk-drafts",
      kind: "Folder",
      size: "3 items",
      updated: date(2),
      description: "Earlier routes, including the footbridge. Do not print.",
    },
    {
      name: "recording-permissions.md",
      kind: "Markdown",
      size: "2 KB",
      updated: date(5),
      description: "What to check before sharing a clip with the station.",
    },
  ];
}

export const knowledgeFiles: readonly KnowledgeFile[] = isDemo() ? sampleCatalogue() : [];
