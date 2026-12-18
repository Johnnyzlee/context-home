import Markdown, { defaultUrlTransform, type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkBreaks from "remark-breaks";
import { contentLanguage } from "@/lib/diary-format";
import { safeMarkdownUrl, type ContentFormat } from "@/lib/thread-markdown";

const components: Components = {
  a: ({ href, children, title }) => href
    ? <a href={href} title={title} target="_blank" rel="noopener noreferrer">{children}</a>
    : <span>{children}</span>,
  // No external image requests or tracking pixels, including in live previews.
  img: ({ alt }) => <span className="markdown-image-label">[Image{alt ? `: ${alt}` : ""}]</span>,
  h1: "h3", h2: "h3", h3: "h4", h4: "h5", h5: "h6",
  table: ({ children }) => <div className="markdown-table-scroll" role="region" aria-label="Table" tabIndex={0}><table>{children}</table></div>,
};

// Stored content is rendered on the server. The editor reuses this renderer
// only for values read from its own browser form when Preview is requested.
export function ThreadContent({ body, format, className = "" }: { body: string; format: ContentFormat; className?: string }) {
  return <div className={`${format === "markdown" ? "thread-rich-text" : "thread-plain-text"} ${className}`} lang={contentLanguage(body)}>
    {format === "markdown" ? <Markdown remarkPlugins={[remarkGfm, remarkBreaks]} skipHtml
      urlTransform={value => safeMarkdownUrl(defaultUrlTransform(value))} components={components}>{body}</Markdown> : body}
  </div>;
}
