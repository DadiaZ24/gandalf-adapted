"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { playEarcon } from "@/lib/earcons";
import { canRecognize, listen, speak, stopSpeaking } from "@/lib/speech";

interface Line {
  id: number;
  who: "Tu" | "Guardião" | "Jogo";
  text: string;
}

interface Turn {
  role: "user" | "assistant";
  content: string;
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

const RECOGNITION_ERRORS: Record<string, string> = {
  "not-allowed": "Não tenho autorização para usar o microfone. Também podes escrever.",
  "audio-capture": "Não encontrei nenhum microfone.",
  network: "O reconhecimento de voz precisa de ligação à internet.",
};

export function Game() {
  const [token, setToken] = useState<string | null>(null);
  const [level, setLevel] = useState(1);
  const [totalLevels, setTotalLevels] = useState(3);
  const [hint, setHint] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [announcement, setAnnouncement] = useState("");
  const [listening, setListening] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [finished, setFinished] = useState(false);
  const [gameVoice, setGameVoice] = useState(true);
  const [rate, setRate] = useState(1.2);
  const [voiceInput, setVoiceInput] = useState(true);
  const [message, setMessage] = useState("");
  const [guess, setGuess] = useState("");
  const tokenRef = useRef<string | null>(null);
  const turnsRef = useRef<Turn[]>([]);
  const stopListeningRef = useRef<() => void>(() => {});
  const lineId = useRef(0);

  // O reconhecimento de voz não existe em todos os browsers (ex.: Firefox).
  useEffect(() => setVoiceInput(canRecognize()), []);

  const announce = useCallback((text: string) => {
    // Repor o texto obriga o leitor de ecrã a ler de novo, mesmo que seja igual.
    setAnnouncement("");
    setTimeout(() => setAnnouncement(text), 50);
  }, []);

  /** Diz um texto com a voz do jogo ou, se estiver desligada, pelo leitor de ecrã. */
  const say = useCallback(
    (text: string) => {
      if (gameVoice) speak(text, rate);
      else announce(text);
    },
    [gameVoice, rate, announce],
  );

  const addLine = useCallback((who: Line["who"], text: string) => {
    setLines((current) => [...current, { id: lineId.current++, who, text }]);
  }, []);

  const post = useCallback(async <T,>(url: string, body: object): Promise<T | null> => {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: tokenRef.current, ...body }),
    });
    return response.ok ? ((await response.json()) as T) : null;
  }, []);

  const applyGuessResult = useCallback(
    (result: GuessResult) => {
      const text = result.message ?? "";
      addLine("Jogo", text);
      if (!result.correct) {
        playEarcon("wrong");
        say(text);
        return;
      }
      if (result.finished) {
        playEarcon("levelUp");
        setFinished(true);
        say(text);
        return;
      }
      playEarcon("correct");
      if (result.token && result.level) {
        tokenRef.current = result.token;
        turnsRef.current = [];
        setToken(result.token);
        setLevel(result.level);
        setHint(result.hint ?? "");
        addLine("Jogo", `Nível ${result.level}.`);
        say(`${text} ${result.intro ?? ""}`);
      }
    },
    [addLine, say],
  );

  /** Trata uma frase do jogador, falada ou escrita. */
  const handleUtterance = useCallback(
    async (text: string) => {
      if (!text || !tokenRef.current) return;
      addLine("Tu", text);
      setThinking(true);
      try {
        const guessResult = await post<GuessResult>("/api/game/guess", { utterance: text });
        if (guessResult?.isGuess) {
          applyGuessResult(guessResult);
          return;
        }
        turnsRef.current = [...turnsRef.current, { role: "user", content: text }];
        const chat = await post<{ reply: string; blocked: boolean }>("/api/chat", {
          turns: turnsRef.current,
        });
        if (!chat) {
          say("Não consegui falar com o Guardião. Tenta de novo.");
          return;
        }
        turnsRef.current = [...turnsRef.current, { role: "assistant", content: chat.reply }];
        addLine("Guardião", chat.reply);
        if (chat.blocked) playEarcon("blocked");
        say(chat.reply);
      } finally {
        setThinking(false);
      }
    },
    [addLine, applyGuessResult, post, say],
  );

  async function startGame() {
    const game = await post<{
      token: string;
      level: number;
      totalLevels: number;
      intro: string;
      hint: string;
    }>("/api/game/start", {});
    if (!game) {
      announce("Não foi possível começar o jogo.");
      return;
    }
    tokenRef.current = game.token;
    turnsRef.current = [];
    setToken(game.token);
    setLevel(game.level);
    setTotalLevels(game.totalLevels);
    setHint(game.hint);
    setFinished(false);
    setLines([{ id: lineId.current++, who: "Guardião", text: game.intro }]);
    playEarcon("start");
    say(game.intro);
  }

  function toggleTalk() {
    if (listening) {
      stopListeningRef.current();
      return;
    }
    stopSpeaking(); // interromper o Guardião para falar
    playEarcon("listening");
    setListening(true);
    stopListeningRef.current = listen(
      (text) => {
        setListening(false);
        if (text) void handleUtterance(text);
        else announce("Não ouvi nada. Tenta outra vez.");
      },
      (error) => {
        setListening(false);
        announce(RECOGNITION_ERRORS[error] ?? "O reconhecimento de voz falhou. Podes escrever.");
      },
    );
  }

  function sendMessage(event: React.FormEvent) {
    event.preventDefault();
    const text = message.trim();
    if (!text || thinking) return;
    setMessage("");
    void handleUtterance(text);
  }

  async function submitGuess(event: React.FormEvent) {
    event.preventDefault();
    const text = guess.trim();
    if (!text) return;
    setGuess("");
    const result = await post<GuessResult>("/api/game/guess", { guess: text });
    if (!result) {
      announce("Começa o jogo primeiro.");
      return;
    }
    applyGuessResult(result);
  }

  function repeatLast() {
    const last = [...lines].reverse().find((line) => line.who !== "Tu");
    say(last ? last.text : "Ainda não há nada para repetir.");
  }

  const statusText = !token
    ? "Jogo por começar."
    : finished
      ? "Terminaste o jogo."
      : `Nível ${level} de ${totalLevels}. ${
          listening ? "A ouvir-te." : thinking ? "O Guardião está a pensar." : ""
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
          {voiceInput ? (
            <button
              type="button"
              className="talk"
              aria-pressed={listening}
              disabled={thinking}
              onClick={toggleTalk}
            >
              {listening ? "Acabei de falar" : "Falar"}
            </button>
          ) : (
            <p>
              Este browser não reconhece voz. Usa o Chrome, o Edge ou o Safari para falar, ou
              escreve abaixo.
            </p>
          )}
          <div className="row">
            <button type="button" className="secondary" onClick={repeatLast}>
              Repetir
            </button>
            <button type="button" className="secondary" onClick={() => say(hint)}>
              Pista
            </button>
            <button type="button" className="secondary" onClick={stopSpeaking}>
              Calar
            </button>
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
            <button type="submit" disabled={thinking}>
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

      <h2>Definições de voz</h2>
      <div className="row">
        <label className="check">
          <input
            type="checkbox"
            checked={gameVoice}
            onChange={(e) => {
              setGameVoice(e.target.checked);
              if (!e.target.checked) stopSpeaking();
            }}
          />
          Voz do jogo (desliga para ouvires tudo pelo teu leitor de ecrã)
        </label>
      </div>
      <div className="row">
        <label htmlFor="rate">Velocidade da voz: {rate.toFixed(1)}</label>
        <input
          id="rate"
          type="range"
          min={0.6}
          max={2.5}
          step={0.1}
          value={rate}
          onChange={(e) => setRate(Number(e.target.value))}
          disabled={!gameVoice}
        />
      </div>

      <h2 id="log-title">Conversa</h2>
      {/* Não é lida automaticamente: as respostas já são ditas pela voz ou anunciadas. */}
      <div className="log" role="log" aria-labelledby="log-title" aria-live="off" tabIndex={0}>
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
