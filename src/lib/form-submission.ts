// Read the live form before locking it. No draft or key survives a new document.
const keys = new WeakMap<HTMLFormElement, string>();

export function beginSubmission(form: HTMLFormElement, wallet = false) {
  const data = new FormData(form);
  if (wallet && !data.get("id") && String(data.get("operation")).startsWith("save")) {
    const key = keys.get(form) ?? crypto.randomUUID();
    keys.set(form, key);
    data.set("request_id", key);
  }
  const restore: (() => void)[] = [];
  for (const field of form.querySelectorAll("input,textarea,select,button")) {
    if (field instanceof HTMLInputElement && field.type === "hidden") continue;
    if (
      field instanceof HTMLTextAreaElement ||
      (field instanceof HTMLInputElement &&
        !["checkbox", "radio", "range", "file", "button", "submit", "reset", "color"].includes(
          field.type,
        ))
    ) {
      const original = field.readOnly;
      field.readOnly = true;
      restore.push(() => {
        field.readOnly = original;
      });
    } else if (
      field instanceof HTMLInputElement ||
      field instanceof HTMLSelectElement ||
      field instanceof HTMLButtonElement
    ) {
      const original = field.disabled;
      field.disabled = true;
      restore.push(() => {
        field.disabled = original;
      });
    }
  }
  form.setAttribute("aria-busy", "true");
  const restoreFromHistory = (event: PageTransitionEvent) => {
    if (event.persisted && form.hasAttribute("aria-busy")) window.location.reload();
  };
  window.addEventListener("pageshow", restoreFromHistory, { once: true });
  function unlock() {
    window.removeEventListener("pageshow", restoreFromHistory);
    for (const reset of restore) reset();
    form.removeAttribute("aria-busy");
  }
  return { data, unlock };
}
