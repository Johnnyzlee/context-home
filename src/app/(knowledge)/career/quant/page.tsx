import CompanyDirectory from "@/components/company-directory";
import { quantArea } from "@/lib/research-areas";

export default function Page(props: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <CompanyDirectory {...props} area={quantArea} />;
}
