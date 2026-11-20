import { money, type Transaction } from "@/lib/budget";
import { MatchControls } from "./review-controls";

const dates = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" });
const months = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
const missing = "Not recorded";
const formatDate = (value?: string | null) => value ? dates.format(new Date(value)) : missing;
const formatMonth = (value?: string | null) => value ? months.format(new Date(value)) : missing;

export function MatchComparison({ pending, names, editable }: {
  pending: Transaction; names: Record<string, string>; editable: boolean;
}) {
  const posted = pending.posted_record;
  // Older immutable snapshots only retained the posted amount, date and ID.
  const postedAmount = posted?.signed_pence ?? pending.counterpart_pence;
  const difference = postedAmount === null ? null : Math.abs(postedAmount) - Math.abs(pending.signed_pence);
  const bucket = (id?: string | null) => id ? names[id] ?? id : missing;
  const rows = [
    ["Merchant", pending.merchant, posted?.merchant ?? missing],
    ["Account", pending.account, posted?.account ?? missing],
    ["Amount", money(pending.signed_pence), postedAmount === null ? missing : money(postedAmount)],
    ["Purchase date", formatDate(pending.purchase_on), formatDate(posted?.purchase_on)],
    ["Posting date", "Pending", formatDate(posted?.booked_on ?? pending.counterpart_booked_on)],
    ["Bucket", bucket(pending.bucket_id), bucket(posted?.bucket_id)],
    ["Budget month", formatMonth(pending.budget_month), formatMonth(posted?.budget_month)],
    ["Bank record ID", pending.id, posted?.id ?? pending.posted_id ?? missing],
  ];
  const sameEvidence = posted && pending.merchant === posted.merchant && pending.account_id === posted.account_id
    && pending.purchase_on && pending.purchase_on === posted.purchase_on;
  const destination = pending.budget_month ? " for " + formatMonth(pending.budget_month) : "";
  const reviewMonth = posted?.budget_month && posted.budget_month !== pending.budget_month
    ? " for " + formatMonth(posted.budget_month) : "";
  return <section className="fd-match fd-proposal" aria-label="Proposed transaction match">
    <h3>Are these the same purchase?</h3>
    {sameEvidence && <p className="fd-small fd-muted">Both records show the same merchant, account and purchase date.</p>}
    <table aria-label="Pending and posted bank records">
      <thead><tr><th scope="col">Bank details</th><th scope="col">Pending authorisation</th><th scope="col">Posted charge</th></tr></thead>
      <tbody>{rows.map(([field, first, second]) => <tr key={field}>
        <th scope="row">{field}</th><td>{first}</td><td>{second}</td>
      </tr>)}</tbody>
    </table>
    {difference !== null && <p className="fd-match-difference">{difference === 0 ? "The amounts are equal." :
      "The posted charge is " + money(Math.abs(difference)) + (difference > 0 ? " higher." : " lower.")}</p>}
    {editable && posted && pending.match_id && <>
      <p className="fd-small">Confirm to count {money(Math.abs(posted.signed_pence))} once in {bucket(pending.bucket_id)}{destination}. Reject to send the posted charge to Needs review{reviewMonth}.</p>
      <MatchControls id={pending.match_id} />
    </>}
  </section>;
}
