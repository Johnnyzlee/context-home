import "server-only";
import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkBreaks from "remark-breaks";
import { quantLang, quantUrl } from "@/lib/quant-format";

const elements: Components = {
  a: ({ href, children }) =>
    href ? <a href={href} target="_blank" rel="noopener noreferrer">{children}</a> : <span>{children}</span>,
  img: ({ alt }) => <span>{alt}</span>,
  h1: "h4", h2: "h4", h3: "h4", h4: "h5", h5: "h6",
  table: ({ children }) => <div className="markdown-table-scroll" role="region" aria-label="Table" tabIndex={0}><table>{children}</table></div>,
};

// No raw HTML, images, relative links, credentialed URLs or mail handlers.
// A displayed email stays ordinary selectable text, including GFM autolinks.
export function PositionMarkdown({ value }: { value: string }) {
  return (
    <div lang={quantLang(value)} className="thread-rich-text position-copy">
      <Markdown skipHtml components={elements} remarkPlugins={[remarkGfm, remarkBreaks]}
        urlTransform={(url) => quantUrl(url)}>
        {value}
      </Markdown>
    </div>
  );
}
