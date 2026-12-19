import { ClerkProvider } from "@clerk/nextjs";
import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Tavsey | Monthly snapshot",
  description: "A monthly budget with posted spending, savings and bucket balances.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const content = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
    ? <ClerkProvider>{children}</ClerkProvider>
    : children;
  return <html lang="en-GB"><head><link rel="stylesheet" href="/design/base.css" /><link rel="stylesheet" href="/design/tavsey.css" /></head><body>{content}</body></html>;
}
