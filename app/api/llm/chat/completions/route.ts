// Endpoint "Custom LLM" para o agente do ElevenLabs (formato OpenAI).
// No ElevenLabs, o Server URL é https://<a-tua-app>.vercel.app/api/llm
import { timingSafeEqual } from "node:crypto";
import { guardianReply } from "@/lib/guardian";
import { type ChatCompletionRequest, findGameToken, sseChunk, toTurns } from "@/lib/openai-compat";
import { readToken } from "@/lib/token";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function authorized(request: Request): boolean {
  const expected = process.env.LLM_SHARED_SECRET;
  if (!expected) return false;
  const header = request.headers.get("authorization") ?? "";
  const given = header.replace(/^Bearer\s+/i, "");
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request: Request): Promise<Response> {
  if (!authorized(request)) {
    return Response.json({ error: { message: "Não autorizado" } }, { status: 401 });
  }
  const body = (await request.json()) as ChatCompletionRequest;
  const state = readToken(findGameToken(body));
  const level = state?.level ?? 1;
  const reply = guardianReply({ level, turns: toTurns(body.messages) });

  const id = `chatcmpl-${crypto.randomUUID()}`;
  const created = Math.floor(Date.now() / 1000);

  if (body.stream === false) {
    let text = "";
    for await (const chunk of reply) text += chunk;
    return Response.json({
      id,
      object: "chat.completion",
      created,
      model: "guardiao",
      choices: [{ index: 0, message: { role: "assistant", content: text }, finish_reason: "stop" }],
    });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      controller.enqueue(encoder.encode(sseChunk(id, created, { role: "assistant" }, null)));
      for await (const text of reply) {
        controller.enqueue(encoder.encode(sseChunk(id, created, { content: text }, null)));
      }
      controller.enqueue(encoder.encode(sseChunk(id, created, {}, "stop")));
      controller.enqueue(encoder.encode("data: [DONE]\n\n"));
      controller.close();
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
