import { institutionalFirebaseIdentity } from '@/utils/institutionalFirebaseIdentity';
import { projectInstitutionalProfile } from '@/services/institutionalProfileProjection';
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getPool } from "@/lib/db";
import { resolveInstitutionalSessionIdentity } from "@/services/institutionalSessionIdentityService";
export const dynamic = "force-dynamic";
export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  try {
    const actor = await resolveInstitutionalSessionIdentity((await cookies()).get("ceipol_session")?.value);
    const result = await getPool().query("SELECT id, username, role, name, profile FROM users WHERE id::text = $1 LIMIT 2", [actor.institutionalUserId]);
    if (result.rows.length !== 1 || result.rows[0].username !== actor.username || institutionalFirebaseIdentity(result.rows[0]).claims.role !== actor.role) throw new Error("IDENTITY_CHANGED");
    const user = result.rows[0];
    const profile = projectInstitutionalProfile(user.profile);
    return NextResponse.json({ id: user.id, username: actor.username, role: actor.role, name: user.name, profile }, { headers });
  } catch { return NextResponse.json({ error: "Sesión institucional no disponible." }, { status: 401, headers }); }
}
