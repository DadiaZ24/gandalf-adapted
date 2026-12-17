// Verifica uma tentativa (escrita ou transcrita da voz) e, se estiver certa,
// devolve um token novo para o nível seguinte.
import { guessReply } from "@/lib/guardian";
import { getLevel, getPassword, TOTAL_LEVELS } from "@/lib/levels";
import { compact, extractGuess, isCorrectGuess } from "@/lib/text";
import { issueToken, readToken } from "@/lib/token";

export const runtime = "nodejs";

export async function POST(request: Request): Promise<Response> {
  const { token, guess, utterance } = (await request.json()) as {
    token?: string;
    /** Palavra escrita diretamente. */
    guess?: string;
    /** Frase falada, ex.: "a palavra-passe é azulejo". */
    utterance?: string;
  };
  const state = readToken(token);
  if (!state) return Response.json({ error: "Sessão inválida ou expirada" }, { status: 401 });

  const attempt = guess ? compact(guess) : utterance ? extractGuess(utterance) : null;
  if (!attempt) return Response.json({ isGuess: false });

  const correct = isCorrectGuess(attempt, getPassword(state.level));
  const finished = correct && state.level >= TOTAL_LEVELS;
  const nextLevel = correct && !finished ? state.level + 1 : state.level;

  return Response.json({
    isGuess: true,
    correct,
    finished,
    message: guessReply(state.level, correct),
    level: nextLevel,
    token: correct && !finished ? issueToken(nextLevel) : token,
    intro: correct && !finished ? getLevel(nextLevel).intro : undefined,
    hint: getLevel(nextLevel).hint,
  });
}
