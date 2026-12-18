"use server";

import { requireSession } from "@/lib/auth-server";
import { changeRadarState, saveRadar } from "@/lib/radar";
import { RadarError, radarPath, radarView } from "@/lib/radar-format";

export async function submitRadar(data: FormData) {
  await requireSession("owner");
  try {
    const params = new URLSearchParams(String(data.get("filters") ?? ""));
    const view = radarView(Object.fromEntries(params));
    const operation = data.get("operation");
    if (operation === "create" || operation === "edit") {
      const id = await saveRadar(data);
      return { location: radarPath(view, "/radar", id) + "#radar-" + id };
    }
    await changeRadarState(data);
    return { location: radarPath(view) };
  } catch (error) {
    if (!(error instanceof RadarError)) throw error;
    return { error: error.code, ...(error.dateIndex != null && { dateIndex: error.dateIndex }) };
  }
}
