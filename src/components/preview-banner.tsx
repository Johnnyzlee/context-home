import "server-only";
import Link from "next/link";
import { requireSession } from "@/lib/auth-server";
import { isDemo, isPreviewEnvironment } from "@/lib/database-config";
import { demoAgent } from "@/lib/demo-links";

export async function PreviewBanner() {
  await requireSession("owner");
  if (isDemo())
    return (
      <aside className="demo-banner" aria-label="Local demo">
        <span>
          <strong>Local demo</strong>Fictional data · Resets on restart
        </span>
        <nav aria-label="Demo tour">
          <Link prefetch={false} href="/radar">
            Explore Radar
          </Link>
          <a href={`/agents/${demoAgent}?view=preview`}>View as Muse</a>
          <Link prefetch={false} href="/agents">
            Compare agents
          </Link>
        </nav>
      </aside>
    );
  if (!isPreviewEnvironment()) return null;
  return (
    <aside className="preview-banner" aria-label="Workspace environment">
      <strong>Preview</strong>
      <span>Use test data only.</span>
    </aside>
  );
}
