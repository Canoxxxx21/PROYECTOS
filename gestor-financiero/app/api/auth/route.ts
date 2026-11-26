import crypto from "crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

const COOKIE_NAME = "apanando_auth";

function expectedToken(password: string, secret: string) {
  return crypto
    .createHmac("sha256", secret)
    .update(password)
    .digest("hex");
}

export async function GET() {
  const password = process.env.APP_ACCESS_PASSWORD;
  const secret = process.env.APP_SESSION_SECRET;

  if (!password || !secret) {
    return NextResponse.json({ authenticated: true });
  }

  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  const valid = Boolean(token && token === expectedToken(password, secret));

  return NextResponse.json({ authenticated: valid });
}

export async function POST(req: Request) {
  const password = process.env.APP_ACCESS_PASSWORD;
  const secret = process.env.APP_SESSION_SECRET;

  if (!password || !secret) {
    return NextResponse.json(
      { error: "Falta configurar APP_ACCESS_PASSWORD o APP_SESSION_SECRET" },
      { status: 500 }
    );
  }

  const body = await req.json();
  const inputPassword = String(body?.password ?? "");

  if (inputPassword !== password) {
    return NextResponse.json(
      { error: "Contraseña incorrecta" },
      { status: 401 }
    );
  }

  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, expectedToken(password, secret), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30, // 30 días
  });

  return NextResponse.json({ authenticated: true });
}

export async function DELETE() {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_NAME);
  return NextResponse.json({ authenticated: false });
}
