import { RadarEditor } from "@/components/radar-editor";
import { requireSession } from "@/lib/auth-server";
import { radarView } from "@/lib/radar-format";

export default async function NewRadarPage({ searchParams }: PageProps<"/radar/new">) {
  await requireSession("owner");
  return <RadarEditor view={radarView(await searchParams)} />;
}
