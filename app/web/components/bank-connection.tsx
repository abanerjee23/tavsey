"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePlaidLink, type PlaidLinkOnSuccess } from "react-plaid-link";
import { dayLabel } from "@/lib/budget";

type Activity = {
  connection: { institution: string; history_complete: boolean; synced_at: string | null } | null;
  transactions: { id: string; merchant: string; signed_amount: string; currency: string | null;
    pending: boolean; bank_date: string }[];
};
type LinkAttempt = { token: string; reconnect: boolean; redirect?: string };
const linkSession = "tavsey.sandbox-link";

class BankError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

async function bankAction<T>(action = "", body: object = {}): Promise<T> {
  const response = await fetch("/api/bank" + (action ? "/" + action : ""), action ? {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  } : { cache: "no-store" });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new BankError(typeof result.detail === "string" ? result.detail : "Bank activity is unavailable. Try again.", response.status);
  return result as T;
}

function amount(value: string, currency: string | null) {
  return currency && /^[A-Z]{3}$/.test(currency)
    ? new Intl.NumberFormat("en-GB", { style: "currency", currency }).format(Number(value))
    : value + (currency ? " " + currency : "");
}

export function BankConnection() {
  const [activity, setActivity] = useState<Activity>();
  const [attempt, setAttempt] = useState<LinkAttempt>();
  const [busy, setBusy] = useState(false);
  const [reconnect, setReconnect] = useState(false);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const [error, setError] = useState("");
  const opened = useRef<string | undefined>(undefined);

  const load = useCallback(async () => setActivity(await bankAction<Activity>()), []);
  const showError = useCallback((error: unknown) => setError(error instanceof Error ? error.message : "Bank activity is unavailable. Try again."), []);

  useEffect(() => {
    void load().catch(showError);
    if (new URL(location.href).searchParams.has("oauth_state_id")) {
      try {
        const saved = sessionStorage.getItem(linkSession);
        if (saved) {
          setAttempt({ ...(JSON.parse(saved) as LinkAttempt), redirect: location.href });
          setBusy(true);
        } else setError("This Plaid session has expired. Start the connection again.");
      } catch { setError("This Plaid session has expired. Start the connection again."); }
    }
  }, [load, showError]);

  const finishLink = useCallback(() => {
    setAttempt(undefined);
    sessionStorage.removeItem(linkSession);
    if (new URL(location.href).searchParams.has("oauth_state_id")) history.replaceState(null, "", "/bank");
  }, []);

  const sync = useCallback(async (waitForHistory = false) => {
    setBusy(true);
    setError("");
    try {
      for (let check = 0; check < (waitForHistory ? 12 : 1); check++) {
        const result = await bankAction<{ history_complete: boolean }>("sync");
        await load();
        setReconnect(false);
        if (result.history_complete || !waitForHistory) return;
        await new Promise(resolve => setTimeout(resolve, 2500));
      }
    } catch (error) {
      if (error instanceof BankError && error.status === 409) setReconnect(true);
      showError(error);
    } finally { setBusy(false); }
  }, [load, showError]);

  const onSuccess: PlaidLinkOnSuccess = useCallback(async (publicToken, metadata) => {
    try {
      if (!attempt?.reconnect) {
        await bankAction("connect", { public_token: publicToken, institution: metadata.institution?.name ?? "Plaid Sandbox" });
        await load();
      }
      finishLink();
      await sync(!attempt?.reconnect);
    } catch (error) {
      finishLink();
      showError(error);
      setBusy(false);
    }
  }, [attempt, finishLink, load, showError, sync]);

  const { open, ready, error: linkError } = usePlaidLink({
    token: attempt?.token ?? null,
    receivedRedirectUri: attempt?.redirect,
    onSuccess,
    onExit: (error) => {
      finishLink();
      if (error) setError("Plaid Link ended before the bank was connected. Try again.");
      setBusy(false);
    },
  });
  useEffect(() => {
    if (attempt && linkError) {
      finishLink();
      setError("Plaid Link could not load. Try again.");
      setBusy(false);
    } else if (attempt && ready && opened.current !== attempt.token) {
      opened.current = attempt.token;
      open();
    }
  }, [attempt, finishLink, linkError, open, ready]);

  async function startLink(reconnect = false) {
    setBusy(true);
    setError("");
    try {
      const { link_token: token } = await bankAction<{ link_token: string }>("link-token", { reconnect });
      const next = { token, reconnect };
      sessionStorage.setItem(linkSession, JSON.stringify(next));
      setAttempt(next);
    } catch (error) {
      showError(error);
      setBusy(false);
    }
  }

  async function disconnect() {
    setBusy(true);
    setError("");
    try {
      await bankAction("disconnect");
      setActivity({ connection: null, transactions: [] });
      setConfirmDisconnect(false);
      setReconnect(false);
    } catch (error) { showError(error); }
    finally { setBusy(false); }
  }

  const connection = activity?.connection;
  return <section className="bank-connection">
    {error && <p role="alert">{error}</p>}
    {!activity && (error
      ? <button className="fd-button quiet" onClick={() => void load().catch(showError)}>Retry</button>
      : <p role="status">Loading bank activity…</p>)}
    {activity && !connection && <button className="fd-button primary" disabled={busy} onClick={() => void startLink()}>
      {busy ? "Opening Plaid…" : "Connect a bank"}
    </button>}
    {connection && <>
      <h2>{connection.institution}</h2>
      <div className="fd-row bank-actions">
        {reconnect
          ? <button className="fd-button primary" disabled={busy} onClick={() => void startLink(true)}>Reconnect in Plaid</button>
          : <button className="fd-button quiet" disabled={busy} onClick={() => void sync()}>{busy ? "Syncing…" : "Sync transactions"}</button>}
        <button className="fd-button quiet" disabled={busy} onClick={() => setConfirmDisconnect(true)}>Disconnect bank</button>
      </div>
      {confirmDisconnect && <div className="bank-confirm"><p>Disconnecting removes the bank connection and its imported transactions from Tavsey.</p>
        <div className="fd-row bank-actions"><button className="fd-button quiet" disabled={busy} onClick={() => setConfirmDisconnect(false)}>Keep connection</button>
          <button className="fd-button primary" disabled={busy} onClick={() => void disconnect()}>Disconnect and remove transactions</button></div>
      </div>}
      {!connection.history_complete && <p className="fd-sub" role="status">Plaid is preparing the transaction history.</p>}
      {connection.history_complete && activity?.transactions.length === 0 && <p className="fd-sub">Plaid returned no transactions for this connection.</p>}
      <ul className="fd-transaction-list" aria-label="Imported transactions">{activity?.transactions.map(row => <li key={row.id}>
        <div className="fd-list-row"><div className="fd-list-title">{row.merchant}<p className="fd-list-description">{dayLabel(row.bank_date)}</p></div>
          <div className="fd-list-right">{amount(row.signed_amount, row.currency)}<p className="fd-list-description">{row.pending ? "Pending" : "Posted"}</p></div></div>
      </li>)}</ul>
    </>}
  </section>;
}
