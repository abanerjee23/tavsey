import { auth } from "@clerk/nextjs/server";

const operations = new Set(["link-token", "connect", "sync", "disconnect"]);
type Context = { params: Promise<{ operation?: string[] }> };

async function forward(request: Request, context: Context) {
  const owner = process.env.TAVSEY_OWNER_USER_ID;
  const key = process.env.TAVSEY_PRIVATE_API_KEY;
  if (!owner || !key) return Response.json({ detail: "Private bank connections are unavailable." }, { status: 503 });

  const { userId } = await auth();
  if (!userId) return Response.json({ detail: "Sign in to access bank connections." }, { status: 401 });
  if (userId !== owner) return Response.json({ detail: "This account cannot access bank connections." }, { status: 403 });

  const { operation = [] } = await context.params;
  const action = operation[0];
  const mutate = request.method === "POST";
  if (mutate ? operation.length !== 1 || !operations.has(action) : operation.length !== 0) {
    return Response.json({ detail: "Unknown bank action." }, { status: 404 });
  }
  if (mutate && request.headers.get("origin") !== new URL(request.url).origin) {
    return Response.json({ detail: "Bank actions must come from Tavsey." }, { status: 403 });
  }

  const api = process.env.TAVSEY_API_URL ?? "http://127.0.0.1:8010";
  const path = mutate ? "/private/bank/" + action : "/private/bank";
  try {
    const result = await fetch(new URL(path, api), {
      method: request.method,
      headers: { "Content-Type": "application/json", "X-Tavsey-Private-Key": key },
      body: mutate ? await request.text() : undefined,
      signal: AbortSignal.timeout(20_000),
      cache: "no-store",
    });
    return new Response(result.body, { status: result.status, headers: {
      "Content-Type": "application/json", "Cache-Control": "private, no-store",
    } });
  } catch {
    return Response.json({ detail: "Tavsey couldn't reach the bank service. Try again." }, { status: 502 });
  }
}

export const GET = forward;
export const POST = forward;
