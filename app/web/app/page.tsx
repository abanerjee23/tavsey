import { Dashboard } from "@/components/dashboard";
import { getMonth, getSandboxActivity } from "@/lib/budget";

const months = ["2026-11-01", "2026-12-01", "2027-01-01"];

export default async function Page({ searchParams }: {
  searchParams: Promise<{ month?: string | string[]; view?: string | string[] }>;
}) {
  const { month, view } = await searchParams;
  const selected = typeof month === "string" && months.includes(month) ? month : months[0];
  const [budget, sandboxActivity] = await Promise.all([
    getMonth(selected).catch(() => null),
    getSandboxActivity().catch(() => "unavailable" as const),
  ]);
  if (!budget) return (
    <div id="finance-design"><div className="fd-frame"><main className="fd-main">
      <h1>Your budget is unavailable.</h1>
      <p className="fd-sub">Start the local API and load the sample month, or explore the interactive wireframe.</p>
      <p><a href="/design/index.html">Open interactive wireframe</a> · <a href={"?month=" + selected}>Retry</a></p>
    </main></div></div>
  );
  return <Dashboard key={selected} data={budget} months={months}
    initialScreen={view === "accounts" ? "Accounts" : "Snapshots"} sandboxActivity={sandboxActivity} />;
}
