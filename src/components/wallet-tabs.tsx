"use client";
import { usePathname, useSearchParams } from "next/navigation";

const sections = [
  ["/wallet", "Subscriptions"],
  ["/wallet/accounts", "Balances"],
  ["/wallet/cards", "Credit"],
  ["/wallet/memberships", "Membership"],
  ["/wallet/benefits", "Benefits & Offers"],
];

export function WalletTabs() {
  const path = usePathname();
  const active = sections.findLast(([href]) => path === href || path.startsWith(href + "/"));
  const unlocated = useSearchParams().get("saved") === "unlocated";
  return (
    <>
      <nav className="wallet-tabs" aria-label="Wallet sections">
        {sections.map(([href, label]) => (
          <a key={href} href={href} aria-current={active?.[0] === href ? "page" : undefined}>
            {label}
          </a>
        ))}
      </nav>
      {unlocated ? (
        <p className="notice-banner" role="status">
          Saved. We couldn’t locate the record’s page. Check the list before adding another record.
        </p>
      ) : null}
    </>
  );
}
