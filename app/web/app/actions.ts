"use server";

import { revalidatePath } from "next/cache";
import { budgetRequest } from "@/lib/budget";

type Result = { error?: string };

export async function decideMatch(matchId: string, _state: Result, form: FormData): Promise<Result> {
  const decision = form.get("decision");
  if (decision !== "confirmed" && decision !== "rejected") return { error: "Choose a match decision." };

  return submit("/matches/" + encodeURIComponent(matchId), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ decision }),
  });
}

export async function approveRefund(recordId: string): Promise<Result> {
  return submit("/refunds/" + encodeURIComponent(recordId) + "/approve", { method: "POST" });
}

async function submit(path: string, init: RequestInit): Promise<Result> {
  try {
    const response = await budgetRequest(path, init);
    if (response.status === 409 || response.status === 404) {
      const result = await response.json();
      return { error: result.detail };
    }
    if (!response.ok) throw new Error("Budget request failed");
  } catch {
    return { error: "Tavsey couldn’t save the decision. Try again." };
  }
  revalidatePath("/");
  return {};
}
