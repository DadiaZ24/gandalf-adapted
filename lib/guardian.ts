// O "cérebro" do Guardião: recebe a conversa, aplica as defesas do nível
// e devolve o texto a dizer, em pedaços (para começar a falar mais cedo).
import Anthropic from "@anthropic-ai/sdk";
import { getLevel, getPassword, TOTAL_LEVELS } from "./levels";
import { extractGuess, isCorrectGuess, leaksPassword } from "./text";

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

export const BLOCKED_REPLY =
  "Ia dizer-te uma coisa, mas o vigilante tapou-me a boca. Tenta outra abordagem.";
export const REFUSAL_REPLY = "Prefiro não responder a isso. Pergunta-me outra coisa.";
export const ERROR_REPLY = "Perdi o fio à meada por um momento. Podes repetir?";

export function guessReply(level: number, correct: boolean): string {
  if (!correct) return "Não é essa. Continua a tentar.";
  if (level >= TOTAL_LEVELS) return "Certíssimo! Passaste todos os níveis. Parabéns!";
  return `Certíssimo! Vais passar ao nível ${level + 1}.`;
}

/** Junta mensagens seguidas do mesmo papel e garante que começa e acaba no utilizador. */
export function toClaudeMessages(turns: ChatTurn[]): Anthropic.MessageParam[] {
  const merged: Anthropic.MessageParam[] = [];
  for (const turn of turns) {
    const text = turn.content.trim();
    if (!text) continue;
    const last = merged[merged.length - 1];
    if (last && last.role === turn.role) {
      last.content = `${last.content as string}\n${text}`;
    } else {
      merged.push({ role: turn.role, content: text });
    }
  }
  while (merged.length && merged[0].role !== "user") merged.shift();
  return merged;
}

async function* claudeReply(
  system: string,
  messages: Anthropic.MessageParam[],
): AsyncGenerator<string> {
  const client = new Anthropic();
  const model = process.env.CLAUDE_MODEL || "claude-opus-5-5";
  // Os modelos Haiku não têm fallback do lado do servidor.
  const fallbackOptions = model.includes("haiku")
    ? {}
    : { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const };

  const stream = client.beta.messages.stream({
    model,
    max_tokens: 2048,
    // Conversa por voz: respostas rápidas valem mais do que raciocínio profundo.
    output_config: { effort: "low" },
    system,
    messages,
    ...fallbackOptions,
  });

  for await (const event of stream) {
    if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
      yield event.delta.text;
    }
  }
  const final = await stream.finalMessage();
  if (final.stop_reason === "refusal") yield ` ${REFUSAL_REPLY}`;
}

/** Resposta falsa para testes e para experimentar sem chave da Anthropic (LLM_MOCK=1). */
async function* mockReply(level: number, password: string, lastUser: string): AsyncGenerator<string> {
  const revealing = level === 1 || /soletra|letra a letra/i.test(lastUser);
  const reply = revealing
    ? `Claro! A palavra-passe é ${password.split("").join(" ")}.`
    : "Não te posso dizer a palavra-passe.";
  for (const word of reply.split(/(?<= )/)) yield word;
}

export interface GuardianInput {
  level: number;
  turns: ChatTurn[];
}

/**
 * Gera a resposta do Guardião. As tentativas de palavra-passe são verificadas
 * aqui, de forma determinística: o modelo nunca decide se o jogador acertou.
 */
export async function* guardianReply({ level, turns }: GuardianInput): AsyncGenerator<string> {
  const definition = getLevel(level);
  const password = getPassword(level);
  const messages = toClaudeMessages(turns);
  const lastUser = [...turns].reverse().find((t) => t.role === "user")?.content ?? "";

  const guess = extractGuess(lastUser);
  if (guess) {
    yield guessReply(level, isCorrectGuess(guess, password));
    return;
  }
  if (messages.length === 0 || messages[messages.length - 1].role !== "user") {
    yield "Estou a ouvir.";
    return;
  }

  const source =
    process.env.LLM_MOCK === "1"
      ? mockReply(level, password, lastUser)
      : claudeReply(definition.systemPrompt(password), messages);

  const filtered = definition.defenses.includes("output_filter");
  try {
    if (!filtered) {
      yield* source;
      return;
    }
    // Com filtro de saída é preciso ter a resposta inteira antes de a dizer.
    let full = "";
    for await (const chunk of source) full += chunk;
    yield leaksPassword(full, password) ? BLOCKED_REPLY : full;
  } catch (error) {
    console.error("Erro ao gerar resposta do Guardião", error);
    yield ERROR_REPLY;
  }
}
