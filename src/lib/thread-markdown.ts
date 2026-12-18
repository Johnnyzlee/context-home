import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";

export type ContentFormat = "plain" | "markdown";
export function isContentFormat(value: unknown): value is ContentFormat {
  return value === "plain" || value === "markdown";
}

// Keep the renderer's default URL policy and narrow it to normal web/mail links.
export function safeMarkdownUrl(value: string) {
  try {
    const url = new URL(value, "https://workspace.invalid");
    return ["https:", "http:", "mailto:"].includes(url.protocol) ? value : "";
  } catch { return ""; }
}

const parser = unified().use(remarkParse).use(remarkGfm);
type TextNode = { type: string; value?: string; alt?: string; children?: TextNode[] };
function readable(node: TextNode): string {
  if (["html", "definition", "footnoteDefinition"].includes(node.type)) return "";
  if (node.type === "image" || node.type === "imageReference") return node.alt ?? "";
  if (node.type === "break" || node.type === "thematicBreak") return " ";
  if (typeof node.value === "string") return node.value;
  const inline = ["paragraph", "heading", "strong", "emphasis", "delete", "link", "linkReference", "tableCell"].includes(node.type);
  return (node.children ?? []).map(readable).join(inline ? "" : " ");
}
export function threadExcerpt(value: string, format: ContentFormat, limit = 280) {
  const plain = (format === "markdown" ? readable(parser.parse(value) as TextNode) : value).replace(/\s+/g, " ").trim();
  return plain.length > limit ? `${plain.slice(0, limit).trimEnd()}…` : plain;
}
