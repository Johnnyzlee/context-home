"use client";
import { useTranslations } from "@/lib/i18n/client";

import { createContext, useCallback, useContext, useState, useEffect, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";

const RepaymentFeedback = createContext<(() => void) | null>(null);

function useWalletDayRefresh() {
  const router = useRouter();
  useEffect(() => {
    const day = () =>
      new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Hong_Kong",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date());
    let renderedDay = day();
    const refreshDay = () => {
      const current = day();
      if (current !== renderedDay) {
        renderedDay = current;
        router.refresh();
      }
    };
    const timer = window.setInterval(refreshDay, 60_000);
    document.addEventListener("visibilitychange", refreshDay);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshDay);
    };
  }, [router]);
}

export function WalletDayRefresh() {
  useWalletDayRefresh();
  return null;
}

// Only rendered server slots enter this provider; no stored Wallet records do.
// It survives removal of the paid bill's button from the refreshed pending list.
export function CardFeedback({ children }: { children: ReactNode }) {
  const tr = useTranslations();
  const router = useRouter();
  const pathname = usePathname();
  useWalletDayRefresh();
  const [successPath, setSuccessPath] = useState<string | null>(null);
  const recorded = useCallback(() => {
    setSuccessPath(pathname);
    router.refresh();
  }, [pathname, router]);
  return (
    <RepaymentFeedback.Provider value={recorded}>
      {successPath === pathname ? (
        <div className="cards-payment-feedback">
          <p role="status">{tr("Repayment recorded. This bill is now Paid and remains in Bill history.")}</p>
          <button
            type="button"
            className="text-link"
            onClick={() => setSuccessPath(null)}
            aria-label={tr("Dismiss repayment confirmation")}
          >
            {tr("Dismiss")}
          </button>
        </div>
      ) : null}
      {children}
    </RepaymentFeedback.Provider>
  );
}

const noRepaymentFeedback = () => {};
export function useRepaymentFeedback(required = true) {
  const recorded = useContext(RepaymentFeedback);
  if (required && !recorded) throw new Error("Credit feedback provider is required.");
  return recorded ?? noRepaymentFeedback;
}
