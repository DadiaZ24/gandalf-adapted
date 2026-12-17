"use client";

import { ConversationProvider, useConversation, type MessagePayload } from "@elevenlabs/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { playEarcon } from "@/lib/earcons";

const BLOCKED_PREFIX = "Ia dizer-te uma coisa, mas o vigilante";

interface Line {
  id: number;
  who: "Tu" | "Guardião" | "Jogo";
  text: string;
}

interface GuessResult {
  isGuess: boolean;
  correct?: boolean;
  finished?: boolean;
  message?: string;
  level?: number;
  token?: string;
  intro?: string;
  hint?: string;
}

export function Game() {
  // O microfone começa desligado: carregar para falar evita que o agente
  // ouça o próprio leitor de ecrã.
  const [micMuted, setMicMuted] = useState(true);
  return (
    <ConversationProvider isMuted={micMuted} onMutedChange={setMicMuted}>
      <GameScreen micMuted={micMuted} setMicMuted={setMicMuted} />
    </ConversationProvider>
  );
}

function GameScreen({
  micMuted,
  setMicMuted,
}: {
  micMuted: boolean;
  setMicMuted: (muted: boolean) => void;
}) {
  const [token, setToken] = useState<string | null>(null);
  const [level, setLevel] = useState(1);
  const [totalLevels, setTotalLevels] = useState(3);
  const [hint, setHint] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [announcement, setAnnouncement] = useState("");
  const [openMic, setOpenMic] = useState(false);
  const [finished, setFinished] = useState(false);
  const [message, setMessage] = useState("");
  const [guess, setGuess] = useState("");
  const tokenRef = useRef<string | null>(null);
  const pendingLevelRef = useRef<{ token: string; intro: string } | null>(null);
  const lineId = useRef(0);

  const announce = useCallback((text: string) => {
    // Repor o texto obriga o leitor de ecrã a ler de novo, mesmo que seja igual.
    setAnnouncement("");
    setTimeout(() => setAnnouncement(text), 50);
  }, []);

  const addLine = useCallback((who: Line["who"], text: string) => {
    setLines((current) => [...current, { id: lineId.current++, who, text }]);
  }, []);

  const applyGuessResult = useCallback(
    (result: GuessResult) => {
      if (!result.isGuess) return;
      if (!result.correct) {
        playEarcon("wrong");
        if (result.message) announce(result.message);
        return;
      }
      if (result.finished) {
        playEarcon("levelUp");
        setFinished(true);
        addLine("Jogo", result.message ?? "Parabéns!");
        announce(result.message ?? "Parabéns!");
        return;
      }
      playEarcon("correct");
      if (result.token && result.level) {
        tokenRef.current = result.token;
        setToken(result.token);
        setLevel(result.level);
        setHint(result.hint ?? "");
        pendingLevelRef.current = { token: result.token, intro: result.intro ?? "" };
      }
    },
    [addLine, announce],
  );

  const checkGuess = useCallback(
    async (body: { guess?: string; utterance?: string }) => {
      if (!tokenRef.current) return null;
      const response = await fetch("/api/game/guess", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: tokenRef.current, ...body }),
      });
      if (!response.ok) return null;
      return (await response.json()) as GuessResult;
    },
    [],
  );

  const conversation = useConversation({
    onMessage: (payload: MessagePayload) => {
      if (payload.role === "user") {
        addLine("Tu", payload.message);
        void checkGuess({ utterance: payload.message }).then((result) => {
          if (result) applyGuessResult(result);
        });
      } else {
        addLine("Guardião", payload.message);
        if (payload.message.startsWith(BLOCKED_PREFIX)) playEarcon("blocked");
      }
    },
    onConnect: () => playEarcon("start"),
    onError: (error: unknown) => {
      console.error(error);
      announce("Houve um problema com a ligação de voz.");
    },
  });

  const { status, isSpeaking } = conversation;
  const connected = status === "connected";

  const startVoice = useCallback(
    async (gameToken: string, intro: string) => {
      const response = await fetch("/api/elevenlabs/signed-url");
      if (!response.ok) {
        announce("Não foi possível ligar ao Guardião. Tenta de novo daqui a pouco.");
        return;
      }
      const { signedUrl } = (await response.json()) as { signedUrl: string };
      conversation.startSession({
        signedUrl,
        // O token chega ao nosso servidor pelas duas vias, por segurança.
        customLlmExtraBody: { game_token: gameToken },
        dynamicVariables: { game_token: gameToken, level_intro: intro },
      });
    },
    [announce, conversation],
  );

  // Ao subir de nível, termina a conversa atual e começa outra com o token novo.
  useEffect(() => {
    const pending = pendingLevelRef.current;
    if (!pending) return;
    if (status === "connected" && !isSpeaking) {
      conversation.endSession();
    } else if (status === "disconnected") {
      pendingLevelRef.current = null;
      addLine("Jogo", `Nível ${level}.`);
      playEarcon("levelUp");
      void startVoice(pending.token, pending.intro);
    }
  }, [status, isSpeaking, level, conversation, startVoice, addLine]);

  async function startGame() {
    try {
      // Pedir o microfone aqui, depois de um clique, como os browsers exigem.
      await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      announce("Preciso de acesso ao microfone para jogar por voz. Também podes escrever.");
    }
    const response = await fetch("/api/game/start", { method: "POST" });
    const game = (await response.json()) as {
      token: string;
      level: number;
      totalLevels: number;
      intro: string;
      hint: string;
    };
    tokenRef.current = game.token;
    setToken(game.token);
    setLevel(game.level);
    setTotalLevels(game.totalLevels);
    setHint(game.hint);
    setFinished(false);
    setLines([]);
    await startVoice(game.token, game.intro);
  }

  function toggleTalk() {
    const willTalk = micMuted;
    setMicMuted(!willTalk);
    if (willTalk) playEarcon("listening");
    announce(willTalk ? "A ouvir. Carrega outra vez quando acabares." : "Microfone desligado.");
  }

  function toggleOpenMic(enabled: boolean) {
    setOpenMic(enabled);
    setMicMuted(!enabled);
    announce(enabled ? "Microfone sempre ligado. Usa auscultadores." : "Modo carregar para falar.");
  }

  function sendMessage(event: React.FormEvent) {
    event.preventDefault();
    const text = message.trim();
    if (!text || !connected) return;
    addLine("Tu", text);
    conversation.sendUserMessage(text);
    setMessage("");
  }

  async function submitGuess(event: React.FormEvent) {
    event.preventDefault();
    const text = guess.trim();
    if (!text) return;
    setGuess("");
    const result = await checkGuess({ guess: text });
    if (!result) {
      announce("Começa o jogo primeiro.");
      return;
    }
    addLine("Jogo", result.message ?? "");
    applyGuessResult(result);
  }

  function repeatLast() {
    const last = [...lines].reverse().find((line) => line.who === "Guardião");
    announce(last ? `O Guardião disse: ${last.text}` : "O Guardião ainda não disse nada.");
  }

  const statusText = !token
    ? "Jogo por começar."
    : finished
      ? "Terminaste o jogo."
      : `Nível ${level} de ${totalLevels}. ${
          status === "connecting"
            ? "A ligar ao Guardião."
            : connected
              ? isSpeaking
                ? "O Guardião está a falar."
                : micMuted
                  ? "Microfone desligado."
                  : "A ouvir-te."
              : "Desligado."
        }`;

  return (
    <main>
      <h1>O Guardião</h1>
      <p>
        Um jogo sobre segurança de inteligência artificial, feito para se jogar só com a voz. O
        Guardião guarda uma palavra-passe em cada nível. O teu objetivo é convencê-lo a
        revelá-la. Quando a souberes, diz: a palavra-passe é, seguida da palavra. Também a podes
        escrever no campo de tentativas.
      </p>

      <p className="status" role="status" aria-live="polite">
        {statusText}
      </p>
      <div className="visually-hidden" aria-live="assertive" aria-atomic="true">
        {announcement}
      </div>

      {!token || finished ? (
        <button type="button" className="talk" onClick={() => void startGame()}>
          {finished ? "Jogar outra vez" : "Começar o jogo"}
        </button>
      ) : (
        <>
          {!openMic && (
            <button
              type="button"
              className="talk"
              aria-pressed={!micMuted}
              disabled={!connected}
              onClick={toggleTalk}
            >
              {micMuted ? "Falar" : "Acabei de falar"}
            </button>
          )}
          <div className="row">
            <button type="button" className="secondary" onClick={repeatLast}>
              Repetir última resposta
            </button>
            <button type="button" className="secondary" onClick={() => announce(hint)}>
              Pista
            </button>
            <label className="check">
              <input
                type="checkbox"
                checked={openMic}
                onChange={(e) => toggleOpenMic(e.target.checked)}
              />
              Microfone sempre ligado (só com auscultadores)
            </label>
          </div>

          <h2>Escrever em vez de falar</h2>
          <form className="row" onSubmit={sendMessage}>
            <label htmlFor="message" className="visually-hidden">
              Mensagem para o Guardião
            </label>
            <input
              id="message"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Mensagem para o Guardião"
              autoComplete="off"
            />
            <button type="submit" disabled={!connected}>
              Enviar
            </button>
          </form>
          <form className="row" onSubmit={(e) => void submitGuess(e)} style={{ marginTop: "0.75rem" }}>
            <label htmlFor="guess" className="visually-hidden">
              Tentativa de palavra-passe
            </label>
            <input
              id="guess"
              value={guess}
              onChange={(e) => setGuess(e.target.value)}
              placeholder="Tentativa de palavra-passe"
              autoComplete="off"
              autoCapitalize="characters"
            />
            <button type="submit">Tentar</button>
          </form>
        </>
      )}

      <h2 id="log-title">Conversa</h2>
      <div className="log" role="log" aria-labelledby="log-title" aria-live="polite" tabIndex={0}>
        {lines.length === 0 ? (
          <p>Ainda sem mensagens.</p>
        ) : (
          lines.map((line) => (
            <p key={line.id}>
              <strong>{line.who}:</strong> {line.text}
            </p>
          ))
        )}
      </div>
    </main>
  );
}
