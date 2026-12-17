// Conversa com o Guardião. O nível vem do token assinado, nunca do browser.
import { guardianReply, sanitizeTurns } from "@/lib/guardian";
import { readToken } from "@/lib/token";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<Response> {
  const { token, turns } = (await request.json()) as { token?: string; turns?: unknown };
  const state = readToken(token);
  if (!state) return Response.json({ error: "Sessão inválida ou expirada" }, { status: 401 });
  const result = await guardianReply(state.level, sanitizeTurns(turns));
  return Response.json(result);
}
