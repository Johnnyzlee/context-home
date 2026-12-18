import { unified } from "unified";
import remarkParse from "remark-parse";
import { walletUrl } from "@/lib/wallet-format";

const parser = unified().use(remarkParse);
type Node = {
  type: string;
  value?: string;
  url?: string;
  children?: Node[];
  position?: { start: { offset?: number }; end: { offset?: number } };
};
export type NotePart = { text: string; href?: string };

// Recognize explicit named links only. Preserve all other source text, including
// line breaks, HTML, image syntax, code, and unsupported/unsafe links, literally.
export function walletNoteLinks(value: string): NotePart[] {
  return noteLinks(value, false);
}

export function applicationNoteLinks(value: string): NotePart[] {
  return noteLinks(value, true);
}

function noteLinks(value: string, bare: boolean): NotePart[] {
  const links: { start: number; end: number; text: string; href: string }[] = [];
  function visit(node: Node) {
    if (bare && node.type === "text") {
      const offset = node.position?.start.offset;
      const end = node.position?.end.offset;
      if (offset === undefined || end === undefined) return;
      // Use source offsets so punctuation and hard line breaks stay in the original text.
      const raw = value.slice(offset, end);
      const pattern = /https?:\/\/(?:(?![,;](?=https?:\/\/))[^\s<>"'`\u3000-\u3002\uff0c\uff1a\uff1b\uff01\uff1f\uff08\uff09\u3010\u3011\u300a\u300b\u2018-\u201d])+/gi;
      for (const match of raw.matchAll(pattern)) {
        let url = match[0].replace(/[.,;:!?]+$/, "");
        // Strip prose delimiters while keeping balanced parentheses in URLs.
        let extra = (url.match(/\)/g)?.length ?? 0) - (url.match(/\(/g)?.length ?? 0);
        while (extra-- > 0 && url.endsWith(")")) url = url.slice(0, -1);
        const start = offset + match.index;
        try {
          links.push({ start, end: start + url.length, text: url, href: walletUrl(url) });
        } catch { /* Unrecognized or credential-bearing URLs stay as text. */ }
      }
      return;
    }
    if (node.type === "link") {
      const start = node.position?.start.offset;
      const end = node.position?.end.offset;
      if (start === undefined || end === undefined || value[start] !== "[" ||
          !node.children?.every(child => child.type === "text") || !node.url) return;
      const text = node.children.map(child => child.value ?? "").join("");
      if (!text.trim()) return;
      try {
        links.push({ start, end, text, href: walletUrl(node.url) });
      } catch { /* Unsafe links remain ordinary visible text. */ }
      return;
    }
    for (const child of node.children ?? []) visit(child);
  }
  visit(parser.parse(value) as Node);
  const parts: NotePart[] = [];
  let offset = 0;
  for (const link of links) {
    if (link.start > offset) parts.push({ text: value.slice(offset, link.start) });
    parts.push({ text: link.text, href: link.href });
    offset = link.end;
  }
  if (offset < value.length) parts.push({ text: value.slice(offset) });
  return parts;
}
