import { CardFeedback } from "@/components/wallet-card-feedback";
import { requireSession } from "@/lib/auth-server";

export default async function CardsLayout({ children }: { children: React.ReactNode }) {
  await requireSession("owner");
  return <CardFeedback>{children}</CardFeedback>;
}
