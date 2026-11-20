"use client";

import { useActionState } from "react";
import { approveRefund, decideMatch } from "@/app/actions";

export function MatchControls({ id }: { id: string }) {
  const [state, action, busy] = useActionState(decideMatch.bind(null, id), {});
  return (
    <form action={action} className="review-controls">
      <button className="fd-button primary" name="decision" value="confirmed" disabled={busy}>Confirm match</button>
      <button className="fd-button" name="decision" value="rejected" disabled={busy}>Reject</button>
      {busy && <p role="status">Saving decision…</p>}
      {state.error && <p role="alert">{state.error}</p>}
    </form>
  );
}

export function RefundControls({ id }: { id: string }) {
  const [state, action, busy] = useActionState(approveRefund.bind(null, id), {});
  return (
    <form action={action} className="review-controls">
      <button className="fd-button primary" disabled={busy}>{busy ? "Applying…" : "Apply refund"}</button>
      {state.error && <p role="alert">{state.error}</p>}
    </form>
  );
}
