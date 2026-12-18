"use client";
import { useTranslations } from "@/lib/i18n/client";

import { useEffect, useRef, useState } from "react";
import { Bold, Italic, Link, List, Quote, Code } from "lucide-react";
import dynamic from "next/dynamic";
import type { ContentFormat } from "@/lib/thread-markdown";

// Keep the parser out of the initial client bundle. An unavailable chunk
// should leave the native textarea and its draft usable.
const PreviewContent = dynamic(
  () =>
    import("@/components/thread-markdown")
      .then((module) => module.ThreadContent)
      .catch(
        () =>
          function PreviewUnavailable() {
            return <p role="alert">Preview is unavailable. Choose Write to continue editing.</p>;
          },
      ),
  { loading: () => <p role="status">Loading preview…</p> },
);

type Tool = "bold" | "italic" | "link" | "list" | "quote" | "code";
const tools = [
  { id: "bold", label: "Bold", icon: Bold },
  { id: "italic", label: "Italic", icon: Italic },
  { id: "link", label: "Insert link", icon: Link },
  { id: "list", label: "Bullet list", icon: List },
  { id: "quote", label: "Quote", icon: Quote },
  { id: "code", label: "Code", icon: Code },
] as const;

// No stored body is passed to this Client Component. The textarea and its
// initial value remain server-rendered siblings, enhanced through their ID.
export function MarkdownEditorControls({
  inputId,
  initialFormat,
}: {
  inputId: string;
  initialFormat: ContentFormat;
}) {
  const [active, setActive] = useState(false);
  useEffect(() => {
    const field = document.getElementById(inputId);
    if (!field) return;
    const panels: HTMLDetailsElement[] = [];
    for (let panel = field.closest("details"); panel; panel = panel.parentElement?.closest("details") ?? null)
      panels.push(panel);
    const reveal = () => {
      if (!panels.every((panel) => panel.open)) return;
      setActive(true);
      for (const panel of panels) panel.removeEventListener("toggle", reveal);
    };
    for (const panel of panels) panel.addEventListener("toggle", reveal);
    const frame = requestAnimationFrame(reveal);
    return () => {
      cancelAnimationFrame(frame);
      for (const panel of panels) panel.removeEventListener("toggle", reveal);
    };
  }, [inputId]);
  return active ? <ActiveEditor inputId={inputId} initialFormat={initialFormat} /> : null;
}

function ActiveEditor({ inputId, initialFormat }: { inputId: string; initialFormat: ContentFormat }) {
  const tr = useTranslations();
  const [preview, setPreview] = useState(false);
  const [draft, setDraft] = useState("");
  const [format, setFormat] = useState<ContentFormat>(initialFormat);
  const [error, setError] = useState("");
  const insertRef = useRef<(tool: Tool) => void>(() => {});
  const input = () => document.getElementById(inputId) as HTMLTextAreaElement | null;

  useEffect(() => {
    const textarea = document.getElementById(inputId) as HTMLTextAreaElement | null;
    const select = document.getElementById(`${inputId}-format`) as HTMLSelectElement | null;
    if (!textarea) return;
    const sync = () => {
      setFormat((select?.value ?? initialFormat) as ContentFormat);
      setDraft(textarea.value);
    };
    const reveal = () => {
      textarea.hidden = false;
      setPreview(false);
    };
    const shortcut = (event: KeyboardEvent) => {
      if (
        !(event.metaKey || event.ctrlKey) ||
        event.altKey ||
        (select?.value ?? initialFormat) !== "markdown"
      )
        return;
      const tool = ({ b: "bold", i: "italic", k: "link" } as const)[
        event.key.toLowerCase() as "b" | "i" | "k"
      ];
      if (tool) {
        event.preventDefault();
        insertRef.current(tool);
      }
    };
    select?.addEventListener("change", sync);
    textarea.addEventListener("keydown", shortcut);
    textarea.addEventListener("invalid", reveal);
    return () => {
      textarea.hidden = false;
      select?.removeEventListener("change", sync);
      textarea.removeEventListener("keydown", shortcut);
      textarea.removeEventListener("invalid", reveal);
    };
  }, [inputId, initialFormat]);

  function insert(tool: Tool) {
    const textarea = input();
    if (!textarea || textarea.readOnly) return;
    let start = textarea.selectionStart;
    let end = textarea.selectionEnd;
    const selected = textarea.value.slice(start, end);
    let replacement = "";
    let highlightStart = 0;
    let highlightLength = 0;
    if (tool === "list" || tool === "quote") {
      start = start === 0 ? 0 : textarea.value.lastIndexOf("\n", start - 1) + 1;
      const lineEnd = textarea.value.indexOf("\n", Math.max(start, end - 1));
      end = lineEnd < 0 ? textarea.value.length : lineEnd;
      const prefix = tool === "list" ? "- " : "> ";
      replacement = textarea.value
        .slice(start, end)
        .split("\n")
        .map((line) => prefix + line)
        .join("\n");
      highlightStart = prefix.length;
      highlightLength = Math.max(0, replacement.length - prefix.length);
    } else if (tool === "link") {
      const isUrl = /^https?:\/\//i.test(selected);
      const label = isUrl || !selected ? tr("link text") : selected;
      const url = isUrl ? selected : "https://";
      replacement = `[${label}](${url})`;
      highlightStart = isUrl || !selected ? 1 : label.length + 3;
      highlightLength = isUrl || !selected ? label.length : url.length;
    } else {
      const marker = tool === "bold" ? "**" : tool === "italic" ? "*" : "`";
      const sample = selected || (tool === "code" ? "code" : "text");
      replacement = `${marker}${sample}${marker}`;
      highlightStart = marker.length;
      highlightLength = sample.length;
    }
    if (textarea.value.length - (end - start) + replacement.length > textarea.maxLength) {
      setError(tr("This formatting would exceed the text limit."));
      return;
    }
    setError("");
    textarea.focus();
    textarea.setRangeText(replacement, start, end, "end");
    textarea.setSelectionRange(start + highlightStart, start + highlightStart + highlightLength);
    textarea.dispatchEvent(new Event("input", { bubbles: true }));
  }
  useEffect(() => {
    insertRef.current = insert;
  });

  function showPreview(next: boolean) {
    const textarea = input();
    if (!textarea) return;
    if (next) setDraft(textarea.value);
    textarea.hidden = next;
    setPreview(next);
    if (!next) textarea.focus();
  }
  return (
    <div className="markdown-controls">
      <div className="markdown-toolbar">
        <div className="markdown-tools" role="group" aria-label={tr("Markdown formatting")}>
          {tools.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              title={label}
              aria-label={label}
              disabled={preview || format !== "markdown"}
              onClick={() => insert(id)}
            >
              <Icon aria-hidden="true" />
            </button>
          ))}
        </div>
        <div className="markdown-view-buttons" role="group" aria-label={tr("Editor view")}>
          <button type="button" aria-pressed={!preview} onClick={() => showPreview(false)}>
            {tr("Write")}
          </button>
          <button
            type="button"
            aria-pressed={preview}
            aria-controls={`${inputId}-preview`}
            onClick={() => showPreview(true)}
          >
            {tr("Preview")}
          </button>
        </div>
      </div>
      {error ? (
        <p role="alert" className="diary-inline-error">
          {error}
        </p>
      ) : null}
      <div id={`${inputId}-preview`} className="markdown-preview" hidden={!preview}>
        {preview &&
          (draft.trim() ? (
            <PreviewContent body={draft} format={format} />
          ) : (
            <p className="thread-meta">{tr("Nothing to preview yet.")}</p>
          ))}
      </div>
    </div>
  );
}
