import { SignOutButton } from "@clerk/nextjs";
import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { BankConnection } from "@/components/bank-connection";

export default async function BankPage() {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in?redirect_url=%2Fbank");

  return <div id="finance-design"><div className="fd-frame"><main className="fd-main bank-page">
    <header className="fd-row fd-between">
      <a className="fd-button quiet" href="/?view=accounts">Back to Accounts</a>
      <SignOutButton redirectUrl="/"><button className="fd-button quiet">Sign out</button></SignOutButton>
    </header>
    <div className="fd-heading"><div><h1>Bank connection</h1><p className="fd-sub">Plaid Sandbox uses test accounts and transactions.</p></div></div>
    {userId === process.env.TAVSEY_OWNER_USER_ID
      ? <BankConnection />
      : <p>This Tavsey account does not have access to bank connections.</p>}
  </main></div></div>;
}
