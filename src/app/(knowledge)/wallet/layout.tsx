import {requireSession} from "@/lib/auth-server";
import {WalletTabs} from "@/components/wallet-tabs";
export default async function WalletLayout({children}:{children:React.ReactNode}) {
  await requireSession("owner");
  return <div className="wallet-page"><WalletTabs/>{children}</div>;
}
