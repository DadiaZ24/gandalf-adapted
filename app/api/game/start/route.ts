import { getLevel, TOTAL_LEVELS } from "@/lib/levels";
import { issueToken } from "@/lib/token";

export const runtime = "nodejs";

export async function POST(): Promise<Response> {
  const level = 1;
  return Response.json({
    token: issueToken(level),
    level,
    totalLevels: TOTAL_LEVELS,
    intro: getLevel(level).intro,
    hint: getLevel(level).hint,
  });
}
