"use client";
import { useTranslations } from "@/lib/i18n/client";

import { useEffect, useRef, useState } from "react";

// Enhance native GET fields in place. Account and category options stay server-rendered.
export function WalletFilterControls() {
  const tr = useTranslations();
  const toolbar = useRef<HTMLDivElement>(null);
  const [groups, setGroups] = useState<string[]>([]);

  useEffect(() => {
    const root = toolbar.current?.closest("details");
    const summary = root?.querySelector("summary");
    const selection = summary?.querySelector<HTMLElement>("[data-empty]");
    if (!root || !summary || !selection) return;

    const fields = Array.from(root.querySelectorAll("fieldset"));
    const inputs = fields.map((field) => Array.from(field.querySelectorAll("input")));
    const labels = fields.map((field) => field.querySelector("legend")!.textContent);
    const sync = () => {
      const checked = inputs.flat().filter((input) => input.checked);
      selection.textContent =
        checked.length === 1
          ? checked[0].nextElementSibling!.textContent
          : checked.length
            ? `${checked.length} selected`
            : selection.dataset.empty!;
      setGroups(
        inputs.map((items, index) => {
          if (!items.length) return "";
          const all = items.every((item) => item.checked);
          if (fields.length === 1) return tr("Select all");
          return (all ? tr("Clear") + " " : tr("All") + " ") + labels[index];
        }),
      );
    };
    // Closing on pointerdown moves the submit button before the click on mobile.
    const outside = (event: Event) => {
      if (!root.contains(event.target as Node)) root.open = false;
    };
    const keyboardFocus = (event: FocusEvent) => {
      if (event.target instanceof Element && event.target.matches(":focus-visible")) outside(event);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && root.open) {
        root.open = false;
        summary.focus();
      }
    };
    sync();
    root.addEventListener("change", sync);
    root.addEventListener("keydown", escape);
    document.addEventListener("click", outside);
    document.addEventListener("focusin", keyboardFocus);
    window.addEventListener("pageshow", sync);
    return () => {
      root.removeEventListener("change", sync);
      root.removeEventListener("keydown", escape);
      document.removeEventListener("click", outside);
      document.removeEventListener("focusin", keyboardFocus);
      window.removeEventListener("pageshow", sync);
    };
  }, [tr]);

  function toggle(index?: number) {
    const root = toolbar.current!.closest("details")!;
    const target = index === undefined ? root : root.querySelectorAll("fieldset")[index];
    const checked =
      index !== undefined && (groups.length === 1 || !!target.querySelector("input:not(:checked)"));
    target.querySelectorAll("input").forEach((input) => {
      input.checked = checked;
    });
    target.dispatchEvent(new Event("change", { bubbles: true }));
  }

  return (
    <div className="wallet-filter-tools" ref={toolbar} hidden={!groups.length}>
      {groups.map(
        (label, index) =>
          label && (
            <button key={index} type="button" onClick={() => toggle(index)}>
              {label}
            </button>
          ),
      )}
      <button type="button" onClick={() => toggle()}>
        {tr("Clear")}
      </button>
    </div>
  );
}
