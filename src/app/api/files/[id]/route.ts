import { AccessError } from "@/lib/agents/policy";
import { ownerAttachment, attachmentResponse } from "@/lib/private-files";

export async function GET(_request: Request, context: RouteContext<"/api/files/[id]">) {
  const { id } = await context.params;
  try {
    return attachmentResponse(await ownerAttachment(id));
  } catch (error) {
    if (!(error instanceof AccessError)) throw error;
    return new Response(null, { status: error.status, headers: { "Cache-Control": "private, no-store" } });
  }
}
