import "server-only";
import { getTranslations } from "@/lib/i18n/server";
import Link from "next/link";
import { requireSession } from "@/lib/auth-server";
import { isDemo, isPreviewEnvironment } from "@/lib/database-config";
import { demoAgent } from "@/lib/demo-links";

export async function PreviewBanner() {
  const tr = await getTranslations();
  await requireSession("owner");
  if (isDemo())
    return (
      <aside className="demo-banner" aria-label={tr("Local demo")}>
        <span>
          <strong>{tr("Local demo")}</strong>
          {tr("Fictional data · Resets on restart")}
        </span>
        <nav aria-label={tr("Demo tour")}>
          <Link prefetch={false} href="/radar">
            {tr("Explore Radar")}
          </Link>
          <a href={`/agents/${demoAgent}?view=preview`}>{tr("View as Muse")}</a>
          <Link prefetch={false} href="/agents">
            {tr("Compare agents")}
          </Link>
        </nav>
      </aside>
    );
  if (!isPreviewEnvironment()) return null;
  return (
    <aside className="preview-banner" aria-label={tr("Workspace environment")}>
      <strong>{tr("Preview")}</strong>
      <span>{tr("Use test data only.")}</span>
    </aside>
  );
}
