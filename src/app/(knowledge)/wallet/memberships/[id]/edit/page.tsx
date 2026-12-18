import { notFound } from "next/navigation";
import { MembershipEditor, MembershipsUnavailable } from "@/components/wallet-memberships-ui";
import { requireSession } from "@/lib/auth-server";
import { WalletError } from "@/lib/wallet-format";
import { membershipPath } from "@/lib/wallet-membership-format";
import { getMembership, getMembershipCategories } from "@/lib/wallet-memberships";

export default async function EditMembershipPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ q?: string; page?: string; category?: string | string[] }>;
}) {
  await requireSession("owner");
  const { id } = await params;
  const { q, page, category } = await searchParams;
  let record, categories, back;
  try {
    back = membershipPath(typeof q === "string" ? q : "", Number(page), category);
    [record, categories] = await Promise.all([getMembership(id), getMembershipCategories()]);
  } catch (error) {
    if (error instanceof WalletError && ["invalid-input", "not-found"].includes(error.code)) notFound();
    return <MembershipsUnavailable />;
  }
  return (
    <MembershipEditor
      record={record}
      categories={categories}
      back={back}
    />
  );
}
