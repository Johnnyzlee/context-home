import "server-only";

export type KnowledgeFile = {
  name: string;
  kind: string;
  size: string;
  updated: string;
  description: string;
};

export const knowledgeFiles: readonly KnowledgeFile[] = [];
