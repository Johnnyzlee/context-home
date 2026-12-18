import { redirect } from "next/navigation";

import { requireSession } from "@/lib/auth-server";

export const dynamic = "force-dynamic";

export default async function OwnerPage() {
  await requireSession("owner");
  redirect("/settings");
}
