import { getTranslations } from "@/lib/i18n/server";
import { PageHeading } from "@/components/knowledge-ui";
import { CardForm } from "@/components/wallet-cards-ui";
import { requireSession } from "@/lib/auth-server";
export default async function NewCardPage() {
  const tr = await getTranslations();
  await requireSession("owner");
  return (
    <div className="wallet-page">
      <PageHeading
        title={tr("Add credit account")}
        description={tr("Keep only the details you need to recognize this credit account.")}
      />
      <section className="knowledge-card wallet-editor">
        <CardForm />
      </section>
    </div>
  );
}
