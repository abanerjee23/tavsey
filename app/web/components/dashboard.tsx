"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ArrowUp, GitCompareArrows, Landmark, Layers, LockKeyhole, Orbit, Palette, SlidersHorizontal, Sparkles, Sprout } from "lucide-react";
import { Jar, TransactionList } from "./bucket";
import { dayLabel, money, type BudgetMonth, type DashboardData, type SandboxActivity } from "@/lib/budget";

const nav = [
  { title: "Snapshots", icon: Layers }, { title: "Buckets", icon: Palette },
  { title: "Accounts", icon: Landmark }, { title: "Preferences", icon: SlidersHorizontal },
] as const;
type Screen = typeof nav[number]["title"] | "Compare";
const period = (date: string, year = true) => new Intl.DateTimeFormat("en-GB", {
  month: "long", year: year ? "numeric" : undefined, timeZone: "UTC",
}).format(new Date(date));
const label = (month: BudgetMonth) => month.as_of ? dayLabel(month.as_of) : period(month.month, false);

function SavingsTrail({ month }: { month: BudgetMonth }) {
  const dailySpend = new Map<string, number>([[month.month, 0]]);
  for (const bucket of month.buckets) {
    for (const row of bucket.transactions) {
      if (row.booked_on && row.counted_pence !== 0) {
        dailySpend.set(row.booked_on, (dailySpend.get(row.booked_on) ?? 0) + row.counted_pence);
      }
    }
  }
  let net = month.income_baseline_pence;
  const series = [...dailySpend.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([day, spend]) => {
    net -= spend;
    return { day, net, time: Date.parse(day) };
  });
  const values = series.map(p => p.net);
  const low = Math.min(...values), high = Math.max(...values);
  const start = series[0], end = series[series.length - 1];
  const points = series.map(p => ({
    ...p,
    x: 12 + 396 * (p.time - start.time) / Math.max(1, end.time - start.time),
    y: high === low ? 60 : 90 - 60 * (p.net - low) / (high - low),
  }));
  return <div className="fd-savings-trail">
    <svg className="fd-series" viewBox="0 0 420 120" preserveAspectRatio="none" role="img"
      aria-label={points.map(p => dayLabel(p.day) + ": " + money(p.net)).join(", ")}>
      <polyline points={points.map(p => p.x + "," + p.y).join(" ")} fill="none" stroke="var(--blue)" strokeWidth="2.5" />
      {points.map(p => <circle key={p.day} cx={p.x} cy={p.y} r="3.5" fill="var(--blue)"><title>{dayLabel(p.day)} · {money(p.net)}</title></circle>)}
    </svg>
    <div className="fd-trail-caption"><span>Net savings by posting date (£)</span><span>{dayLabel(start.day)}–{dayLabel(end.day)}</span></div>
  </div>;
}

function Comparison({ data }: { data: DashboardData }) {
  const [from, setFrom] = useState(0), [to, setTo] = useState(Math.max(0, data.history.length - 1));
  if (data.history.length < 2) return <p className="fd-sub">One snapshot saved. The next saved decision will add a comparison.</p>;
  const left = data.history[from].result, right = data.history[to].result;
  const rows: [string, number, number][] = [
    ["Received income", left.received_pence, right.received_pence],
    ["Projected savings", left.projected_pence, right.projected_pence],
    ["Net savings", left.net_pence, right.net_pence],
  ];
  for (const b of right.buckets) rows.push([b.name + " spent", left.buckets.find(item => item.id === b.id)?.spent_pence ?? 0, b.spent_pence]);
  const options = data.history.map((s, i) => <option key={s.id} value={i}>{label(s.result)} · snapshot {i+1}</option>);
  return <><div className="fd-compare-pickers">
    <label>From<select value={from} onChange={e => setFrom(Number(e.target.value))}>{options}</select></label>
    <label>To<select value={to} onChange={e => setTo(Number(e.target.value))}>{options}</select></label>
  </div><table className="fd-compare-table"><thead><tr>{["Measure", "From", "To", "Change"].map(t => <th key={t}>{t}</th>)}</tr></thead>
    <tbody>{rows.map(([name,a,b]) => <tr key={name}><td>{name}</td><td>{money(a)}</td><td>{money(b)}</td><td>{money(b-a)}</td></tr>)}</tbody></table></>;
}

function SandboxTransactions({ activity }: { activity: SandboxActivity }) {
  return <details className="fd-review-queue" open>
    <summary>Plaid Sandbox</summary>
    <p className="fd-sub">Royal Bank of Plaid · {money(activity.posted_pence)} net posted across all imported activity</p>
    {activity.transactions.length === 0 && <p>No Sandbox transactions.</p>}
    <ul className="fd-transaction-list">
      {activity.transactions.map(row => <li key={row.id}>
        <div className="fd-list-row">
          <div className="fd-list-title">{row.merchant}<p className="fd-list-description">
            {dayLabel(row.booked_on ?? row.purchase_on)} · {row.account}
          </p></div>
          <div className="fd-list-right">{money(row.signed_pence)}<p className="fd-list-description">
            {row.status === "pending" ? "Pending" : "Posted"}
          </p></div>
        </div>
      </li>)}
    </ul>
  </details>;
}

export function Dashboard({ data, months, initialScreen, sandboxActivity }: {
  data: DashboardData;
  months: string[];
  initialScreen: "Snapshots" | "Accounts";
  sandboxActivity: SandboxActivity | "unavailable" | null;
}) {
  const [screen, setScreen] = useState<Screen>(initialScreen);
  const [detail, setDetail] = useState<string | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [phone, setPhone] = useState(false), [reply, setReply] = useState("");
  const prompt = useRef<HTMLInputElement>(null);
  useEffect(() => { try { setPhone(localStorage.getItem("tavsey.phone") === "true"); } catch {} }, []);
  function layout(value: boolean) {
    setPhone(value);
    try { localStorage.setItem("tavsey.phone", String(value)); } catch {}
  }
  function navigate(next: Screen, panel: string | null = null) {
    setScreen(next); setDetail(panel); setReply("");
  }
  const month = data.history.find(s => s.id === selected)?.result ?? data;
  const jars = month.buckets.filter(b => b.id !== "review");
  const review = month.buckets.find(b => b.id === "review");
  const names = Object.fromEntries(jars.map(b => [b.id,b.name]));
  const bucket = month.buckets.find(b => b.id === detail);
  const rows = [...month.other_records, ...month.buckets.flatMap(b => b.transactions)];
  const accounts = Array.from(new Set(rows.map(r => r.account)));
  const allocated = jars.reduce((n,b) => n + b.allocated_pence, 0);
  const spent = month.buckets.reduce((n,b) => n + b.spent_pence, 0);
  const editable = selected === null;
  const index = selected === null ? data.history.length - 1 : data.history.findIndex(s => s.id === selected);
  const previous = data.history[index - 1]?.result;
  const longMonth = period(data.month, false);
  const widths = <>{["Desktop","Phone"].map((v,i) => <button key={v} className="fd-view" aria-pressed={phone === Boolean(i)} onClick={() => layout(Boolean(i))}>{v}</button>)}</>;
  function answer(text: string) {
    const q = text.trim().toLowerCase();
    const requested = jars.find(b => q.includes(b.name.toLowerCase())) ?? bucket;
    if (/income|salary|brought in/.test(q)) return money(month.received_pence) + " received from " + (month.payers.join(", ") || "recorded payers") + ".";
    if (/saving|plan|projection/.test(q)) return money(month.net_pence) + " net savings against " + money(month.projected_pence) + " projected.";
    if (requested) return requested.name + " has " + money(requested.spent_pence) + " counted against its " + money(requested.allocated_pence) + " budget.";
    if (/spend|spent|month|budget/.test(q)) return money(spent) + " counted spending across this month’s buckets.";
    return "Ask about savings, income, spending, or a named bucket in this snapshot.";
  }
  const cards = <div className="fd-buckets">{jars.map(b => <Jar key={b.id} bucket={b} onOpen={() => navigate(screen, b.id)} />)}</div>;
  return <div id="finance-design">
    <div className="fd-preview"><span>Local budget <small> / <a href="/design/index.html">Interactive wireframe</a></small></span>
      <div className="fd-preview-controls">{widths}</div></div>
    <div className={"fd-frame" + (phone ? " phone" : "")}><div className="fd-app fd-motion">
      <aside className="fd-rail"><div className="fd-brand"><Orbit size={17} />Tavsey</div>
        <nav className="fd-nav" aria-label="Main navigation">{nav.map(({title,icon:Icon}) =>
          <button key={title} aria-current={title === screen || (title === "Snapshots" && screen === "Compare") ? "page" : undefined}
            onClick={() => navigate(title)}><Icon size={17} />{title}</button>)}</nav>
        <div className="fd-rail-foot"><LockKeyhole size={17} />Sample accounts</div></aside>
      <div className="fd-work"><header className="fd-topbar"><span className="fd-breadcrumb">Tavsey / {screen}</span>
        <div className="fd-topright"><select className="fd-period" aria-label="Budget month" value={data.month}
          onChange={e => { location.href = "/?month=" + e.target.value + (screen === "Accounts" ? "&view=accounts" : ""); }}>{months.map(m => <option key={m} value={m}>{period(m)}</option>)}</select>
          <button className="fd-button quiet" onClick={() => prompt.current?.focus()}>Ask Tavsey</button></div></header>
        <main className="fd-main">
        {detail && <><button className="fd-button quiet" onClick={() => navigate(screen)}><ArrowLeft size={16} />Back to {screen.toLowerCase()}</button>
          <div className="fd-heading"><div><h1>{bucket?.name ?? (detail === "income" ? "Your income." : "Your savings plan.")}</h1><p className="fd-sub">{period(data.month)} · {editable ? "Current snapshot" : "Saved snapshot"}</p></div></div>
          {bucket && <><p>{money(bucket.spent_pence)} posted · {money(bucket.allocated_pence)} budget</p>
            <TransactionList rows={bucket.transactions} names={names} editable={editable} /></>}
          {detail === "income" && <TransactionList rows={month.other_records.filter(r=>r.display_status==="Received")} names={names} editable={false} />}
          {detail === "savings" && <div className="fd-ledger">{([["Monthly income baseline",month.income_baseline_pence],["Expense allocations",allocated],["Original projection",month.original_projected_pence],["Projected savings",month.projected_pence],["Counted spending",spent],["Net savings",month.net_pence]] as const).map(([k,v])=><div key={k} className="fd-ledger-row"><span>{k}</span><strong>{money(v)}</strong></div>)}</div>}
        </>}
        {!detail && screen === "Snapshots" && <>
          <div className="fd-heading"><div><h1>Your {longMonth}.</h1><p className="fd-sub">{month.as_of ? "As of " + dayLabel(month.as_of) : "Awaiting posted activity"} · Sample data</p></div></div>
          <div className="fd-snapshot-controls"><div className="fd-dates" aria-label="Snapshot date">
            {data.history.map((s,i) => <button key={s.id} aria-label={label(s.result) + ", saved snapshot " + (i+1)} aria-pressed={selected===s.id}
              onClick={()=>{setSelected(s.id);setReply("");}}>{label(s.result)}{i > 0 && label(s.result) === label(data.history[i-1].result) ? " · " + (i+1) : ""}</button>)}
            <button aria-pressed={editable} onClick={()=>{setSelected(null);setReply("");}}>Latest</button></div>
            <button className="fd-button quiet" onClick={()=>navigate("Compare")}><GitCompareArrows size={17}/>Compare snapshots</button></div>
          <div className="fd-analytics"><button className="fd-metric fd-income-tile" onClick={()=>navigate(screen,"income")}>
            <span>What you actually brought in</span><strong>{money(month.received_pence)}</strong>
            <span className="fd-income-source"><Landmark size={17}/><span>{month.payers.join(", ") || "No posted income"}<small>Posted salary</small></span></span></button>
            <div className="fd-metric fd-savings-tile"><span className="fd-savings-stamp"><Sprout size={17}/></span>
              <button className="fd-savings-open" onClick={()=>navigate(screen,"savings")}><span>Projected month-end savings</span><strong>{money(month.projected_pence)}</strong>
                <span className="fd-small">{money(month.net_pence)} net savings</span><span className="fd-savings-link">See savings plan <ArrowRight size={17}/></span></button>
              <SavingsTrail month={month}/></div></div>
          <div className="fd-snapshot-summary"><div><h2>Spending buckets</h2><span className="fd-small fd-muted">{money(spent)} of {money(allocated)} used</span></div>
            <span><strong>{money(Math.abs(allocated-spent))}</strong> <span className="fd-small fd-muted">{spent>allocated?"over budget":"left"}</span></span></div>
          {cards}
          {previous && <section className="fd-snapshot-changes">
            <h2>Since the previous snapshot</h2>
            <p className="fd-sub">Net savings moved from {money(previous.net_pence)} to {money(month.net_pence)}.</p>
          </section>}
          {month.awaiting_pence>0 && <p className="fd-small fd-muted">{money(month.awaiting_pence)} awaiting match confirmation</p>}
          {review && <details className="fd-review-queue"><summary>Needs review ({review.transactions.length})</summary>
            <TransactionList rows={review.transactions} names={names} editable={editable}/></details>}
        </>}
        {!detail && screen==="Buckets" && <><div className="fd-heading"><h1>Your buckets</h1></div><div className="fd-bucket-group"><h2>Spending</h2>{cards}</div></>}
        {!detail && screen==="Accounts" && <><div className="fd-heading"><div><h1>The whole picture.</h1><p className="fd-sub">Account activity in this snapshot.</p></div></div>
          <p><a className="fd-button quiet" href="/bank">Manage bank connection</a></p>
          {sandboxActivity === "unavailable" ? <p>Plaid Sandbox activity is unavailable.</p>
            : sandboxActivity && <SandboxTransactions activity={sandboxActivity} />}
          {accounts.map(account=><details key={account} className="fd-review-queue"><summary>{account}</summary><TransactionList rows={rows.filter(r=>r.account===account)} names={names} editable={editable}/></details>)}
          {!accounts.length && <p>No account activity in this snapshot.</p>}</>}
        {screen==="Preferences" && <><div className="fd-heading"><h1>Preferences</h1></div><section className="fd-settings-section"><h2>Display</h2>
          <p className="fd-sub">Choose the layout for this browser.</p><div className="fd-chips">{widths}</div></section></>}
        {screen==="Compare" && <><button className="fd-button quiet" onClick={()=>navigate("Snapshots")}><ArrowLeft size={16}/>Back to snapshot</button>
          <div className="fd-heading"><h1>Compare</h1></div><Comparison data={data}/></>}
        <section className="fd-assistant" aria-label="Ask Tavsey"><div className="fd-row fd-between">
          <span className="fd-assistant-label"><Sparkles size={17}/>Ask Tavsey</span><span className="fd-assistant-context">{bucket?.name ?? longMonth} · Snapshot facts</span></div>
          <p className="fd-assistant-reply" aria-live="polite">{reply}</p>
          <form className="fd-promptbar" onSubmit={e=>{e.preventDefault();const input=prompt.current;if(input?.value.trim()){setReply(answer(input.value));input.value="";}}}>
            <input ref={prompt} aria-label="Ask Tavsey" placeholder="Ask about this snapshot…" maxLength={240}/><button className="fd-button primary"><ArrowUp size={17}/>Send</button></form></section>
        </main>
      </div></div></div><p className="fd-preview-note">Local budget · sample data</p>
  </div>;
}
