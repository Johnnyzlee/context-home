import { getMembershipCategories } from "@/lib/wallet-memberships";
import { MembershipEditor } from "@/components/wallet-memberships-ui";
import { requireSession } from "@/lib/auth-server";
import { WalletError } from "@/lib/wallet-format";

export default async function NewMembershipPage() {
  await requireSession("owner");
  // Custom suggestions are optional. Keep the form available during a transient read failure.
  const categories = await getMembershipCategories().catch((error) => {
    if (error instanceof WalletError && error.code === "storage-unavailable") return [];
    throw error;
  });
  return <MembershipEditor categories={categories} />;
}
