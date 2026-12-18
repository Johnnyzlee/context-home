"use server";
import { requireSession } from "@/lib/auth-server";
import {
  createApplication,
  deleteApplication,
  ProgressError,
  saveApplicationProgress,
} from "@/lib/career-progress";

export async function submitApplicationProgress(data: FormData) {
  await requireSession("owner");
  try {
    return { location: `/career#career-opportunity-${await saveApplicationProgress(data)}` };
  } catch (e) {
    return { error: e instanceof ProgressError ? e.code : "unavailable" };
  }
}

export async function submitNewApplication(data: FormData) {
  await requireSession("owner");
  try {
    return { location: `/career#career-opportunity-${await createApplication(data)}` };
  } catch (e) {
    return { error: e instanceof ProgressError ? e.code : "unavailable" };
  }
}

export async function submitDeleteApplication(data: FormData) {
  await requireSession("owner");
  try {
    await deleteApplication(data);
    return { location: "/career#career-pipeline" };
  } catch (e) {
    return { error: e instanceof ProgressError ? e.code : "unavailable" };
  }
}
