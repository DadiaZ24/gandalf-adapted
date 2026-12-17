// Pede ao ElevenLabs um URL assinado para o agente privado.
// A chave nunca chega ao browser.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  const agentId = process.env.ELEVENLABS_AGENT_ID;
  if (!apiKey || !agentId) {
    return Response.json({ error: "ElevenLabs não configurado" }, { status: 500 });
  }
  const url = new URL("https://api.elevenlabs.io/v1/convai/conversation/get-signed-url");
  url.searchParams.set("agent_id", agentId);
  const response = await fetch(url, { headers: { "xi-api-key": apiKey }, cache: "no-store" });
  if (!response.ok) {
    console.error("ElevenLabs signed URL falhou", response.status, await response.text());
    return Response.json({ error: "Não foi possível iniciar a conversa" }, { status: 502 });
  }
  const { signed_url } = (await response.json()) as { signed_url: string };
  return Response.json({ signedUrl: signed_url });
}
