"use client";
// Voz gratuita, do próprio browser (Web Speech API).
// Reconhecimento: Chrome, Edge e Safari. Síntese: todos os browsers modernos.

interface RecognitionResult {
  isFinal: boolean;
  0: { transcript: string };
}

interface RecognitionEvent {
  resultIndex: number;
  results: ArrayLike<RecognitionResult>;
}

export interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((event: RecognitionEvent) => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error: string }) => void) | null;
}

type RecognitionConstructor = new () => Recognition;

function recognitionConstructor(): RecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: RecognitionConstructor;
    webkitSpeechRecognition?: RecognitionConstructor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function canRecognize(): boolean {
  return recognitionConstructor() !== null;
}

/**
 * Começa a ouvir. Devolve uma função que pára de ouvir; quando o
 * reconhecimento termina, onDone recebe tudo o que foi dito.
 */
export function listen(onDone: (text: string) => void, onError: (error: string) => void): () => void {
  const Constructor = recognitionConstructor();
  if (!Constructor) {
    onError("not-supported");
    return () => {};
  }
  const recognition = new Constructor();
  recognition.lang = "pt-PT";
  recognition.continuous = true; // continua a ouvir até a pessoa carregar outra vez
  recognition.interimResults = false;
  const parts: string[] = [];
  recognition.onresult = (event) => {
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const result = event.results[i];
      if (result.isFinal) parts.push(result[0].transcript);
    }
  };
  recognition.onerror = (event) => {
    if (event.error !== "no-speech" && event.error !== "aborted") onError(event.error);
  };
  recognition.onend = () => onDone(parts.join(" ").trim());
  recognition.start();
  return () => recognition.stop();
}

function portugueseVoice(): SpeechSynthesisVoice | undefined {
  const voices = window.speechSynthesis.getVoices();
  return (
    voices.find((v) => v.lang.toLowerCase() === "pt-pt") ??
    voices.find((v) => v.lang.toLowerCase().startsWith("pt"))
  );
}

export function speak(text: string, rate: number, onEnd?: () => void): void {
  if (typeof window === "undefined" || !window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "pt-PT";
  utterance.rate = rate;
  const voice = portugueseVoice();
  if (voice) utterance.voice = voice;
  if (onEnd) utterance.onend = onEnd;
  window.speechSynthesis.speak(utterance);
}

export function stopSpeaking(): void {
  if (typeof window !== "undefined") window.speechSynthesis?.cancel();
}
