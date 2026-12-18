import { KnowledgeShell } from "@/components/knowledge-shell";
import { requireSession } from "@/lib/auth-server";
import { PreviewBanner } from "@/components/preview-banner";

export const dynamic = "force-dynamic";

export default async function KnowledgeLayout({ children }: LayoutProps<"/">) {
  await requireSession("owner");

  return <KnowledgeShell><PreviewBanner />{children}</KnowledgeShell>;
}
