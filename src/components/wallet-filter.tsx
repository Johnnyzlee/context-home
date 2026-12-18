import "server-only";
import { useTranslations } from "@/lib/i18n/server";
import { ChevronDown } from "lucide-react";
import { WalletFilterControls } from "@/components/wallet-filter-controls";

type FilterGroup = {
  label: string;
  options: { value: string; label: string }[];
};

export function WalletFilter({
  name,
  groups,
  selected,
}: {
  name: "association" | "category";
  groups: FilterGroup[];
  selected: string[];
}) {
  const tr = useTranslations();
  const accounts = name === "association";
  const title = accounts ? tr("Linked accounts") : tr("Category");
  const empty = accounts ? tr("All benefits") : tr("All categories");
  const checked = new Set(selected);
  const first = groups.flatMap((group) => group.options).find((option) => checked.has(option.value));
  return (
    <div className="wallet-filter">
      <span id={name + "-label"}>{title}</span>
      <details>
        <summary aria-labelledby={name + "-label " + name + "-selection"}>
          <span id={name + "-selection"} data-empty={empty} aria-live="polite" dir="auto">
            {selected.length > 1 ? `${selected.length} selected` : (first?.label ?? empty)}
          </span>
          <ChevronDown aria-hidden="true" size={16} />
        </summary>
        <div className="wallet-filter-panel">
          <WalletFilterControls />
          <div className="wallet-filter-list">
            {groups.map((group) => (
              <fieldset key={group.label}>
                <legend>{group.label}</legend>
                {group.options.map((option) => (
                  <label key={option.value}>
                    <input
                      type="checkbox"
                      name={name}
                      value={option.value}
                      defaultChecked={checked.has(option.value)}
                    />
                    <span dir="auto">{option.label}</span>
                  </label>
                ))}
                {!group.options.length && <p>{tr("No accounts")}</p>}
              </fieldset>
            ))}
          </div>
        </div>
      </details>
    </div>
  );
}
