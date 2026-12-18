import "server-only";
import { OTHERS_ROOT, OTHERS_TITLE } from "@/lib/others-format";
import {
  getOthersPositions,
  getOthersIndex,
  getOthersCompany,
} from "@/lib/others";
import {
  othersFormAction,
  submitOthersAction,
} from "@/app/(knowledge)/career/others/actions";
import { AI_ROOT, AI_TITLE } from "@/lib/ai-format";
import { getAiPositions, getAiIndex, getAiCompany } from "@/lib/ai";
import {
  aiFormAction,
  submitAiAction,
} from "@/app/(knowledge)/career/ai/actions";
import { getQuantPositions, getQuantIndex, getQuantCompany } from "@/lib/quant";
import {
  getCryptoPositions,
  getCryptoIndex,
  getCryptoCompany,
} from "@/lib/crypto";
import {
  quantFormAction,
  submitQuantAction,
} from "@/app/(knowledge)/career/quant/actions";
import {
  cryptoFormAction,
  submitCryptoAction,
} from "@/app/(knowledge)/career/crypto/actions";
import type { ResearchActions } from "@/components/quant-ui";

export type ResearchArea = {
  root: string;
  title: string;
  getPositions: typeof getQuantPositions;
  getIndex: typeof getQuantIndex;
  getCompany: typeof getQuantCompany;
  actions: ResearchActions;
};
export const quantArea: ResearchArea = {
  root: "/career/quant",
  title: "Quant Research",
  getPositions: getQuantPositions,
  getIndex: getQuantIndex,
  getCompany: getQuantCompany,
  actions: { formAction: quantFormAction, submitAction: submitQuantAction },
};
export const cryptoArea: ResearchArea = {
  root: "/career/crypto",
  title: "Crypto",
  getPositions: getCryptoPositions,
  getIndex: getCryptoIndex,
  getCompany: getCryptoCompany,
  actions: { formAction: cryptoFormAction, submitAction: submitCryptoAction },
};

export const aiArea: ResearchArea = {
  root: AI_ROOT,
  title: AI_TITLE,
  getPositions: getAiPositions,
  getIndex: getAiIndex,
  getCompany: getAiCompany,
  actions: { formAction: aiFormAction, submitAction: submitAiAction },
};
export const othersArea: ResearchArea = {
  root: OTHERS_ROOT,
  title: OTHERS_TITLE,
  getPositions: getOthersPositions,
  getIndex: getOthersIndex,
  getCompany: getOthersCompany,
  actions: { formAction: othersFormAction, submitAction: submitOthersAction },
};
