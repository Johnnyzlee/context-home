import { agentRequest } from "@/lib/agents/api";

export const dynamic = "force-dynamic";

async function handle(request: Request, context: RouteContext<"/api/v1/[...path]">) {
  return agentRequest(request, (await context.params).path);
}

export { handle as GET, handle as POST, handle as PATCH, handle as PUT, handle as DELETE };
