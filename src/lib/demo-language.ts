import "server-only";
import chinese from "../content/demo.zh-CN.json";
import { isDemo } from "@/lib/database-config";

// The fixture language is fixed at startup. A browser's language preference
// changes interface labels only, never the records seen by other clients.
export function chineseDemo() {
  return isDemo() && process.env.CONTEXT_HOME_DEMO_LANGUAGE === "zh-CN";
}

export function sample(value: string) {
  return chineseDemo() && Object.hasOwn(chinese, value) ? chinese[value as keyof typeof chinese] : value;
}
