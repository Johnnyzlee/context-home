"use client";
import { useTranslations } from "@/lib/i18n/client";

import { ChevronDown } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";

// The checkboxes and their saved values are rendered by the directory on the
// server. The native GET form remains usable without client-side enhancement.
export function PositionFilter({
  label,
  emptyLabel,
  initialCount,
  children,
}: {
  label: string;
  emptyLabel: string;
  initialCount: number;
  children: ReactNode;
}) {
  const tr = useTranslations();
  const ref = useRef<HTMLDetailsElement>(null);
  const [count, setCount] = useState(initialCount);
  useEffect(() => {
    const picker = ref.current!;
    function dismiss(event: Event) {
      if (picker.open && !picker.contains(event.target as Node)) picker.open = false;
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
    };
  }, []);
  return (
    <details
      className="position-filter"
      name="job-filters"
      ref={ref}
      onKeyDown={(event) => {
        if (event.key === "Escape" && event.currentTarget.open) {
          event.currentTarget.open = false;
          event.currentTarget.querySelector("summary")?.focus();
        }
      }}
    >
      <summary>
        {label}
        <span aria-live="polite">
          {count ? (tr.zh ? `已选 ${count} 项` : `${count} selected`) : emptyLabel}
          <ChevronDown aria-hidden="true" size={16} />
        </span>
      </summary>
      <div className="position-options">
        <fieldset
          aria-label={label}
          onChange={(event) => setCount(event.currentTarget.querySelectorAll("input:checked").length)}
        >
          {children}
        </fieldset>
        <button
          type="button"
          onClick={() => {
            for (const box of ref.current!.querySelectorAll<HTMLInputElement>("input:checked"))
              box.checked = false;
            setCount(0);
          }}
        >
          {tr("Clear selection")}
        </button>
      </div>
    </details>
  );
}
