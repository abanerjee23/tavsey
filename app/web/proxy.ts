import { clerkMiddleware } from "@clerk/nextjs/server";

export default clerkMiddleware();

export const config = { matcher: ["/bank/:path*", "/sign-in/:path*", "/api/bank/:path*"] };
