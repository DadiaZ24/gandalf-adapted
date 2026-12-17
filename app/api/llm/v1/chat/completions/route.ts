// Mesmo endpoint, caso o Server URL seja configurado com /v1 no fim.
export { POST } from "../../../chat/completions/route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
