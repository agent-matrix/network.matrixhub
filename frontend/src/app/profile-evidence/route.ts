import { projectPublic } from '../../lib/profile-evidence';

export const dynamic = 'force-dynamic';

export function GET() {
  const headers = { 'Cache-Control': 'private, no-store' };
  try {
    const source = process.env.MATRIX_PUBLIC_EVIDENCE;
    if (process.env.NEXT_PUBLIC_PROFILE_EVIDENCE !== '1' || !source || source.length > 65536) {
      return Response.json([], { headers });
    }
    return Response.json(projectPublic(JSON.parse(source), Date.now()), { headers });
  } catch {
    return Response.json([], { headers });
  }
}
