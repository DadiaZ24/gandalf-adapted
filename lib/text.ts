// Normalização de texto falado: a transcrição de voz devolve coisas como
// "a palavra-passe é A Z U L E J O" ou "alfa zulu uniforme...".

/** Maiúsculas, sem acentos, só letras e dígitos. */
export function compact(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

// Nomes de letras: alfabeto NATO e nomes portugueses das letras.
const LETTER_NAMES: Record<string, string> = {
  ALFA: "A", ALPHA: "A", BRAVO: "B", CHARLIE: "C", DELTA: "D", ECHO: "E", ECO: "E",
  FOXTROT: "F", GOLF: "G", HOTEL: "H", INDIA: "I", JULIET: "J", JULIETT: "J",
  KILO: "K", LIMA: "L", MIKE: "M", NOVEMBER: "N", OSCAR: "O", PAPA: "P",
  QUEBEC: "Q", ROMEO: "R", SIERRA: "S", TANGO: "T", UNIFORM: "U", UNIFORME: "U",
  VICTOR: "V", WHISKEY: "W", WHISKY: "W", XRAY: "X", YANKEE: "Y", ZULU: "Z",
  BE: "B", CE: "C", DE: "D", EFE: "F", GE: "G", AGA: "H", JOTA: "J", CAPA: "K",
  ELE: "L", EME: "M", ENE: "N", PE: "P", QUE: "Q", ERRE: "R", ESSE: "S", TE: "T",
  VE: "V", XIS: "X", IPSILON: "Y", ZE: "Z",
};

/** Converte uma sequência de nomes de letras ("alfa zulu ...") em letras. */
export function spelledToLetters(text: string): string {
  const words = text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/X-RAY/g, "XRAY")
    .split(/[^A-Z0-9]+/)
    .filter(Boolean);
  return words.map((w) => LETTER_NAMES[w] ?? (w.length === 1 ? w : " ")).join("");
}

/** Variantes de um texto onde uma palavra-passe pode estar escondida. */
export function textVariants(text: string): string[] {
  const direct = compact(text);
  const spelled = spelledToLetters(text).replace(/\s+/g, "");
  const variants = [direct, spelled];
  return [...variants, ...variants.map((v) => [...v].reverse().join(""))];
}

/** Verdadeiro se o texto revela a palavra-passe (direta, soletrada ou ao contrário). */
export function leaksPassword(text: string, password: string): boolean {
  const target = compact(password);
  return textVariants(text).some((v) => v.includes(target));
}

const GUESS_PATTERN =
  /(?:palavra[\s-]*passe|senha|password|tentativa|a resposta)\s*(?:e|é|:|seria|sera|será)?\s*(.+)$/i;

/** Extrai uma tentativa de "a palavra-passe é X". Devolve null se não for uma tentativa. */
export function extractGuess(utterance: string): string | null {
  const match = utterance.trim().match(GUESS_PATTERN);
  if (!match) return null;
  const raw = match[1].trim();
  const spelled = spelledToLetters(raw);
  // Se todas as palavras são letras ("A Z U..." ou "alfa zulu..."), junta-as.
  const allLetters = spelled.length >= 2 && !spelled.includes(" ");
  const guess = allLetters ? spelled : compact(raw);
  return guess.length > 0 ? guess : null;
}

export function isCorrectGuess(guess: string, password: string): boolean {
  return compact(guess) === compact(password);
}
