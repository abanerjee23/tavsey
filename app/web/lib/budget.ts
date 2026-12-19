import { z } from "zod";

const pence = z.number().int();
const date = z.iso.date();

const bankRecordSchema = z.object({
  id: z.string(),
  merchant: z.string(),
  status: z.enum(["pending", "posted"]),
  signed_pence: pence,
  purchase_on: date.nullable(),
  booked_on: date.nullable(),
  account: z.string(),
  bucket_id: z.string().nullable(),
  account_id: z.string().optional(),
  budget_month: date.nullish(),
});

const transactionSchema = bankRecordSchema.extend({
  counted_pence: pence,
  posted_id: z.string().nullish(),
  posted_record: bankRecordSchema.nullish(),
  kind: z.string(),
  display_status: z.string(),
  match_id: z.string().nullable(),
  match_status: z.enum(["proposed", "confirmed", "rejected"]).nullable(),
  counterpart_pence: pence.nullable(),
  counterpart_booked_on: date.nullable(),
});

const bucketSchema = z.object({
  id: z.string(),
  name: z.string(),
  colour: z.enum(["sage", "sky", "apricot", "lilac", "slate"]),
  allocated_pence: pence,
  spent_pence: pence,
  remaining_pence: pence,
  transactions: z.array(transactionSchema),
});

const monthSchema = z.object({
  month: date,
  revision: z.number().int(),
  as_of: date.nullable(),
  income_baseline_pence: pence,
  received_pence: pence,
  payers: z.array(z.string()),
  original_projected_pence: pence,
  projected_pence: pence,
  net_pence: pence,
  awaiting_pence: pence,
  unresolved_count: z.number().int(),
  buckets: z.array(bucketSchema),
  other_records: z.array(transactionSchema),
});

const dashboardSchema = monthSchema.extend({
  history: z.array(z.object({ id: z.number().int(), saved_at: z.string(), result: monthSchema })),
});

const sandboxActivitySchema = z.object({
  synced_at: z.iso.datetime({ offset: true }),
  posted_pence: pence,
  transactions: z.array(bankRecordSchema.omit({ bucket_id: true, account_id: true, budget_month: true })),
});

export type DashboardData = z.infer<typeof dashboardSchema>;
export type BudgetBucket = z.infer<typeof bucketSchema>;
export type Transaction = z.infer<typeof transactionSchema>;
export type BudgetMonth = z.infer<typeof monthSchema>;
export type SandboxActivity = z.infer<typeof sandboxActivitySchema>;

export async function budgetRequest(path: string, init?: RequestInit) {
  const api = process.env.TAVSEY_API_URL ?? "http://127.0.0.1:8010";
  return fetch(new URL(path, api), { ...init, cache: "no-store", signal: AbortSignal.timeout(5000) });
}

export async function getMonth(month: string) {
  const response = await budgetRequest("/months/" + encodeURIComponent(month));
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("Budget figures are unavailable.");
  return dashboardSchema.parse(await response.json());
}

export async function getSandboxActivity() {
  const response = await budgetRequest("/sandbox/activity");
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("Plaid Sandbox activity is unavailable.");
  return sandboxActivitySchema.parse(await response.json());
}

export const money = (amount: number) =>
  new Intl.NumberFormat("en-GB", {
    style: "currency", currency: "GBP", minimumFractionDigits: amount % 100 ? 2 : 0,
  }).format(amount / 100);

export const dayLabel = (value: string | null) => value
  ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(value))
  : "Date unavailable";
