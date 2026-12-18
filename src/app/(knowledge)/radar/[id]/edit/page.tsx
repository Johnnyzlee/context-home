import { RadarEditor } from "@/components/radar-editor";
import { requireSession } from "@/lib/auth-server";
import { radarView } from "@/lib/radar-format";

export default async function EditRadarPage({ params, searchParams }: PageProps<"/radar/[id]/edit">) {
  await requireSession("owner");
  return <RadarEditor id={(await params).id} view={radarView(await searchParams)} />;
}
