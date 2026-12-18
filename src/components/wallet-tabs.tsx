"use client";
import { useTranslations } from "@/lib/i18n/client";
import { usePathname, useSearchParams } from "next/navigation";

const sections = [
  ["/wallet", "Subscriptions"],
  ["/wallet/accounts", "Balances"],
  ["/wallet/cards", "Credit"],
  ["/wallet/memberships", "Membership"],
  ["/wallet/benefits", "Benefits & Offers"],
];

export function WalletTabs() {
  const tr = useTranslations();
  const path = usePathname();
  const active = sections.findLast(([href]) => path === href || path.startsWith(href + "/"));
  const unlocated = useSearchParams().get("saved") === "unlocated";
  return (
    <>
      <nav className="wallet-tabs" aria-label={tr("Wallet sections")}>
        {sections.map(([href, label]) => (
          <a key={href} href={href} aria-current={active?.[0] === href ? "page" : undefined}>
            {tr(label)}
          </a>
        ))}
      </nav>
      {unlocated ? (
        <p className="notice-banner" role="status">
          {tr("Saved. We couldn’t locate the record’s page. Check the list before adding another record.")}
        </p>
      ) : null}
    </>
  );
}
