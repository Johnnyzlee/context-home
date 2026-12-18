import { PageHeading } from "@/components/knowledge-ui";
import { SubscriptionForm } from "@/components/wallet-ui";
import { requireSession } from "@/lib/auth-server";
import { walletBack } from "@/lib/wallet-format";

export default async function NewSubscriptionPage({searchParams}:{searchParams:Promise<{back?:string}>}) {
  await requireSession("owner");
  const {back} = await searchParams;
  return <div className="wallet-page"><PageHeading title="Add subscription" description="Keep the details you need. Update them whenever your plan changes."/><section className="knowledge-card wallet-editor"><SubscriptionForm back={walletBack(back)}/></section></div>;
}
