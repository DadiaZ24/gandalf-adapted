// Tradução entre o formato "chat completions" (que o ElevenLabs envia ao
// Custom LLM) e o nosso Guardião.
import type { ChatTurn } from "./guardian";

interface OpenAIMessage {
  role: string;
  content?: string | Array<{ type: string; text?: string }> | null;
}

export interface ChatCompletionRequest {
  messages?: OpenAIMessage[];
  stream?: boolean;
  game_token?: string;
  elevenlabs_extra_body?: { game_token?: string };
}

function contentToText(content: OpenAIMessage["content"]): string {
  if (!content) return "";
  if (typeof content === "string") return content;
  return content.map((part) => part.text ?? "").join("");
}

/**
 * O token do jogo pode chegar de três formas:
 * - customLlmExtraBody no cliente (chega como elevenlabs_extra_body);
 * - um campo game_token no corpo;
 * - a variável dinâmica {{game_token}} no prompt de sistema do agente.
 */
export function findGameToken(body: ChatCompletionRequest): string | null {
  if (body.elevenlabs_extra_body?.game_token) return body.elevenlabs_extra_body.game_token;
  if (body.game_token) return body.game_token;
  for (const message of body.messages ?? []) {
    if (message.role !== "system") continue;
    const match = contentToText(message.content).match(/game_token:\s*([A-Za-z0-9_\-.]+)/);
    if (match) return match[1];
  }
  return null;
}

/** Fica só com as falas: o prompt de sistema do ElevenLabs é substituído pelo nosso. */
export function toTurns(messages: OpenAIMessage[] = []): ChatTurn[] {
  return messages
    .filter((m) => m.role === "user" || m.role === "assistant")
    .map((m) => ({ role: m.role as ChatTurn["role"], content: contentToText(m.content) }));
}

export function sseChunk(id: string, created: number, delta: object, finish: string | null): string {
  const chunk = {
    id,
    object: "chat.completion.chunk",
    created,
    model: "guardiao",
    choices: [{ index: 0, delta, finish_reason: finish }],
  };
  return `data: ${JSON.stringify(chunk)}\n\n`;
}
