import { projectInstitutionalProfile } from '@/services/institutionalProfileProjection';
import { NextResponse } from "next/server";
import { getPool } from "@/lib/db";
import { verifyPassword, signSession } from "@/utils/authCrypto";
import { institutionalFirebaseIdentity } from "@/utils/institutionalFirebaseIdentity";
import { cookies } from "next/headers";
import {authFailureDiagnostic} from '@/lib/authFailureDiagnostic';
export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  let stage='REQUEST';
  try {
    if (req.headers.get("origin") !== new URL(req.url).origin) return NextResponse.json({ error: "INVALID_ORIGIN" }, { status: 403 });
    const { username, password } = await req.json();
    if (typeof username !== "string" || !username.trim() || username.length > 200 || typeof password !== "string" || !password || password.length > 1024)
      return NextResponse.json({ error: "Usuario y contraseña son obligatorios." }, { status: 400 });
    stage='DATABASE_LOOKUP';
    const result = await getPool().query("SELECT id, username, password_hash, role, name, profile FROM users WHERE username = $1 LIMIT 2", [username.trim()]);
    if (result.rows.length !== 1 || !(await verifyPassword(password, result.rows[0].password_hash)))
      return NextResponse.json({ error: "Usuario o contraseña incorrectos." }, { status: 401 });
    const user = result.rows[0];
    stage='IDENTITY';
    const identity = institutionalFirebaseIdentity(user);
    const payload = { id: user.id, username: user.username, role: identity.claims.role, name: user.name };
    stage='SESSION';
    (await cookies()).set({ name: "ceipol_session", value: signSession(payload), httpOnly: true,
      secure: new URL(req.url).protocol === "https:" || req.headers.get("x-forwarded-proto") === "https",
      sameSite: "lax", path: "/", maxAge: 7200 });
    return NextResponse.json({ ...payload, profile: projectInstitutionalProfile(user.profile) }, { headers: { "Cache-Control": "no-store" } });
  } catch(error) { console.error('[AUTH_LOGIN_UNAVAILABLE]',{stage,code:authFailureDiagnostic(error)});return NextResponse.json({ error: "Autenticación institucional no disponible." }, { status: 503,headers:{'Cache-Control':'no-store','Retry-After':'5'} }); }
}
