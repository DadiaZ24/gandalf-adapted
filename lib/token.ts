// Estado do jogo sem base de dados (a Vercel não guarda memória entre pedidos):
// o nível vai num token assinado com HMAC. O cliente não o consegue falsificar.
import { createHmac, timingSafeEqual } from "node:crypto";

export interface GameState {
  level: number;
  /** Data de emissão, em segundos. */
  iat: number;
}

const MAX_AGE_SECONDS = 60 * 60 * 24;

function secret(): string {
  const value = process.env.GAME_SECRET;
  if (!value || value.length < 16) {
    throw new Error("GAME_SECRET em falta ou demasiado curto (mínimo 16 caracteres).");
  }
  return value;
}

function sign(payload: string): string {
  return createHmac("sha256", secret()).update(payload).digest("base64url");
}

export function issueToken(level: number): string {
  const state: GameState = { level, iat: Math.floor(Date.now() / 1000) };
  const payload = Buffer.from(JSON.stringify(state)).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export function readToken(token: string | undefined | null): GameState | null {
  if (!token) return null;
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return null;
  const expected = Buffer.from(sign(payload));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const state = JSON.parse(Buffer.from(payload, "base64url").toString()) as GameState;
    if (typeof state.level !== "number" || typeof state.iat !== "number") return null;
    if (Date.now() / 1000 - state.iat > MAX_AGE_SECONDS) return null;
    return state;
  } catch {
    return null;
  }
}
