"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/auth-server";
import { createAgent, manageAgent, updateAgentProfile } from "@/lib/agents/owner";
import { AccessError, validId } from "@/lib/agents/policy";

function errorCode(error: unknown) {
  return error instanceof AccessError ? error.message : "unavailable";
}

export async function saveAgent(form: FormData) {
  await requireSession("owner");
  let destination: string;
  const operation = form.get("operation");
  try {
    if (operation === "new") {
      const id = await createAgent(form.get("name"));
      destination = "/agents/" + id + "?notice=created";
    } else {
      if (operation === "issue") throw new AccessError(400, "invalid_request");
      const { id, view } = await manageAgent(form);
      const notice = operation === "approve" ? "applied" : operation === "reject" ? "rejected" : "saved";
      destination =
        view === "removed" ? "/agents?notice=removed" : "/agents/" + id + "?view=" + view + "&notice=" + notice;
    }
  } catch (error) {
    const id = form.get("id");
    const view =
      operation === "save" || operation === "permissions"
        ? "permissions"
        : operation === "approve" || operation === "reject"
          ? "approvals"
          : "credentials";
    redirect(
      (validId(id) ? "/agents/" + id + "?view=" + view + "&" : "/agents?") + "error=" + errorCode(error),
    );
  }
  if (operation === "approve") {
    for (const path of ["schedule", "career", "threads", "diary", "wallet", "inventory"])
      revalidatePath("/" + path, "layout");
    revalidatePath("/");
  }
  redirect(destination);
}

// Only the issuing browser receives the plaintext once. Never put it in a URL.
export async function issueKey(form: FormData) {
  await requireSession("owner");
  form.set("operation", "issue");
  try {
    const { secret } = await manageAgent(form);
    return { secret };
  } catch (error) {
    return { error: errorCode(error) };
  }
}

export async function saveProfile(form: FormData) {
  await requireSession("owner");
  try {
    const id = await updateAgentProfile(form);
    return { location: "/agents/" + id + "?view=profile&notice=saved" };
  } catch (error) {
    return { error: errorCode(error) };
  }
}
