import { BusFront, CreditCard, House, ShoppingBasket, TriangleAlert } from "lucide-react";
import type { CSSProperties } from "react";
import { type BudgetBucket, type Transaction, dayLabel, money } from "@/lib/budget";
import { MatchComparison } from "./match-comparison";
import { RefundControls } from "./review-controls";

const icons = { sage: ShoppingBasket, sky: BusFront, apricot: House, lilac: CreditCard, slate: TriangleAlert };

export function TransactionList({ rows, editable, names }: {
  rows: Transaction[]; editable: boolean; names: Record<string, string>;
}) {
  return <ul className="fd-transaction-list">{rows.map((r) => r.status === "pending" && r.match_status === "proposed" ? (
    <li key={r.id}><MatchComparison pending={r} names={names} editable={editable} /></li>
  ) : (
    <li key={r.id}>
      <div className="fd-list-row">
        <div className="fd-list-title">{r.merchant}<p className="fd-list-description">{dayLabel(r.purchase_on ?? r.booked_on)} · {r.account}</p></div>
        <div className="fd-list-right">{money(r.signed_pence)}<p className="fd-list-description">{r.display_status}</p></div>
      </div>
      {r.kind === "refund" && r.display_status === "Needs review" && r.bucket_id && (
        <div className="fd-proposal"><p className="fd-small">Refund for {names[r.bucket_id]}</p>
          {editable && <RefundControls id={r.id} />}</div>
      )}
    </li>
  ))}</ul>;
}

export function Jar({ bucket: b, onOpen }: { bucket: BudgetBucket; onOpen: () => void }) {
  const Icon = icons[b.colour];
  const level = b.allocated_pence ? Math.min(100, Math.max(0, b.remaining_pence / b.allocated_pence * 100)) : 0;
  const pending = b.transactions.filter(r => r.status === "pending").reduce((n, r) => n + Math.abs(r.signed_pence), 0);
  return <button className="fd-bucket" style={{ "--liquid": "var(--" + b.colour + ")" } as CSSProperties} onClick={onOpen}>
    <span className="fd-bucket-name">{b.name}</span><span className="fd-budget">{money(b.allocated_pence)} budget</span>
    <span className="fd-vessel"><span className="fd-liquid" style={{height: level + "%"}} /><span className="fd-motif"><Icon aria-hidden /></span></span>
    <span className="fd-remaining">{money(Math.abs(b.remaining_pence))} {b.remaining_pence < 0 ? "over" : "left"}</span>
    <span className="fd-used">{money(b.spent_pence)} posted{pending > 0 && " · " + money(pending) + " pending"}</span>
  </button>;
}
