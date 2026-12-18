import CompanyDetail from "@/components/company-detail";
import { cryptoArea } from "@/lib/research-areas";

export default function Page(props: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <CompanyDetail {...props} area={cryptoArea} />;
}
