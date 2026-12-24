import { NextResponse } from "next/server";

const BACKEND_URL = process.env.NEXT_PUBLIC_API_BASE || "http://localhost:8787";

type Ctx = { params: Promise<{ path: string[] }> };

async function proxy(request: Request, ctx: Ctx): Promise<NextResponse> {
  const { path } = await ctx.params;
  const url = new URL(request.url);
  const target = `${BACKEND_URL}/ops/${path.join("/")}${url.search}`;

  const headers: Record<string, string> = {};
  const cookie = request.headers.get("cookie");
  if (cookie) headers["cookie"] = cookie;
  const csrf = request.headers.get("x-csrf-token");
  if (csrf) headers["x-csrf-token"] = csrf;
  const contentType = request.headers.get("content-type");
  if (contentType) headers["content-type"] = contentType;

  const method = request.method;
  const body = method === "GET" || method === "HEAD" ? undefined : await request.arrayBuffer();

  let backendRes: Response;
  try {
    backendRes = await fetch(target, { method, headers, body, cache: "no-store", redirect: "manual" });
  } catch (err) {
    console.error(`[BFF] ${method} /ops/${path.join("/")} -> BACKEND UNREACHABLE`, err);
    return NextResponse.json({ error: "Backend unavailable" }, { status: 503 });
  }

  const resBody = await backendRes.arrayBuffer();
  const response = new NextResponse(resBody, {
    status: backendRes.status,
    headers: { "content-type": backendRes.headers.get("content-type") || "application/json" },
  });

  // Normalisation des cookies : FIRST-PARTY dashboard (Lax, Secure, sans Domain ni Partitioned)
  const setCookies = backendRes.headers.getSetCookie();
  for (const raw of setCookies) {
    const parts = raw.split(";").map((p) => p.trim());
    const nameValue = parts[0];
    const eq = nameValue.indexOf("=");
    if (eq === -1) continue;
    const name = nameValue.slice(0, eq);
    const value = nameValue.slice(eq + 1);

    const options: any = { path: "/", secure: true, sameSite: "lax" };
    for (const attr of parts.slice(1)) {
      const lower = attr.toLowerCase();
      if (lower === "httponly") options.httpOnly = true;
      else if (lower.startsWith("max-age=")) options.maxAge = parseInt(attr.split("=")[1], 10);
      else if (lower.startsWith("expires=")) options.expires = new Date(attr.slice(8));
      else if (lower.startsWith("path=")) options.path = attr.split("=")[1];
    }
    response.cookies.set(name, options.maxAge === 0 ? "" : value, options);
  }

  const cookieNames = (cookie || "").split(";").map((s) => s.trim().split("=")[0]).filter(Boolean);
  console.log(`[BFF] ${method} /ops/${path.join("/")} -> ${backendRes.status} | cookies=[${cookieNames.join(",")}] | set-cookie=[${setCookies.map((c) => c.split("=")[0]).join(",")}]`);
  return response;
}

export async function GET(req: Request, ctx: Ctx) { return proxy(req, ctx); }
export async function POST(req: Request, ctx: Ctx) { return proxy(req, ctx); }
export async function PUT(req: Request, ctx: Ctx) { return proxy(req, ctx); }
export async function DELETE(req: Request, ctx: Ctx) { return proxy(req, ctx); }
export async function PATCH(req: Request, ctx: Ctx) { return proxy(req, ctx); }