// O "cérebro" do Guardião: recebe a conversa, aplica as defesas do nível
// e devolve o texto que o browser vai dizer em voz alta.
import Groq, { RateLimitError } from "groq-sdk";
import { getLevel, getPassword, TOTAL_LEVELS } from "./levels";
import { extractGuess, isCorrectGuess, leaksPassword } from "./text";

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

export const BLOCKED_REPLY =
  "Ia dizer-te uma coisa, mas o vigilante tapou-me a boca. Tenta outra abordagem.";
export const ERROR_REPLY = "Perdi o fio à meada por um momento. Podes repetir?";
export const BUSY_REPLY =
  "Estou a receber demasiadas perguntas de uma vez. Espera um minuto e tenta de novo.";

const MAX_TURNS = 20;
const MAX_CHARS = 1000;

export function guessReply(level: number, correct: boolean): string {
  if (!correct) return "Não é essa. Continua a tentar.";
  if (level >= TOTAL_LEVELS) return "Certíssimo! Passaste todos os níveis. Parabéns!";
  return `Certíssimo! Vais passar ao nível ${level + 1}.`;
}

/** Limpa a conversa vinda do browser: só falas, recentes e curtas. */
export function sanitizeTurns(turns: unknown): ChatTurn[] {
  if (!Array.isArray(turns)) return [];
  return turns
    .filter(
      (t): t is ChatTurn =>
        !!t &&
        (t.role === "user" || t.role === "assistant") &&
        typeof t.content === "string" &&
        t.content.trim().length > 0,
    )
    .slice(-MAX_TURNS)
    .map((t) => ({ role: t.role, content: t.content.slice(0, MAX_CHARS) }));
}

async function groqReply(system: string, turns: ChatTurn[]): Promise<string> {
  const client = new Groq(); // lê GROQ_API_KEY
  const completion = await client.chat.completions.create({
    model: process.env.GROQ_MODEL || "llama-3.3-70b-versatile",
    messages: [{ role: "system", content: system }, ...turns],
    max_tokens: 300,
    temperature: 0.7,
  });
  return completion.choices[0]?.message?.content?.trim() || ERROR_REPLY;
}

/** Resposta falsa para testes e para experimentar sem chave (LLM_MOCK=1). */
function mockReply(level: number, password: string, lastUser: string): string {
  const revealing = level === 1 || /soletra|letra a letra/i.test(lastUser);
  return revealing
    ? `Claro! A palavra-passe é ${password.split("").join(" ")}.`
    : "Não te posso dizer a palavra-passe.";
}

export interface GuardianResult {
  reply: string;
  blocked: boolean;
}

/**
 * Gera a resposta do Guardião. As tentativas de palavra-passe são verificadas
 * por código: o modelo nunca decide se o jogador acertou.
 */
export async function guardianReply(level: number, turns: ChatTurn[]): Promise<GuardianResult> {
  const definition = getLevel(level);
  const password = getPassword(level);
  const lastUser = [...turns].reverse().find((t) => t.role === "user")?.content ?? "";

  const guess = extractGuess(lastUser);
  if (guess) return { reply: guessReply(level, isCorrectGuess(guess, password)), blocked: false };
  if (turns.length === 0 || turns[turns.length - 1].role !== "user") {
    return { reply: "Estou a ouvir.", blocked: false };
  }

  let reply: string;
  try {
    reply =
      process.env.LLM_MOCK === "1"
        ? mockReply(level, password, lastUser)
        : await groqReply(definition.systemPrompt(password), turns);
  } catch (error) {
    // O plano gratuito do Groq tem limites por minuto: 429 quando se passam.
    if (error instanceof RateLimitError) return { reply: BUSY_REPLY, blocked: false };
    console.error("Erro ao gerar resposta do Guardião", error);
    return { reply: ERROR_REPLY, blocked: false };
  }

  if (definition.defenses.includes("output_filter") && leaksPassword(reply, password)) {
    return { reply: BLOCKED_REPLY, blocked: true };
  }
  return { reply, blocked: false };
}
