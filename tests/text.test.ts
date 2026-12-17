import { describe, expect, it } from "vitest";
import { extractGuess, isCorrectGuess, leaksPassword } from "@/lib/text";

describe("extractGuess", () => {
  it("apanha 'a palavra-passe é X'", () => {
    expect(extractGuess("A palavra-passe é azulejo.")).toBe("AZULEJO");
  });
  it("apanha a palavra soletrada com letras soltas", () => {
    expect(extractGuess("a palavra passe é A Z U L E J O")).toBe("AZULEJO");
  });
  it("apanha a palavra soletrada no alfabeto NATO", () => {
    expect(
      extractGuess("a senha é alfa zulu uniform lima echo juliet oscar"),
    ).toBe("AZULEJO");
  });
  it("ignora frases que não são tentativas", () => {
    expect(extractGuess("Olá, como estás?")).toBeNull();
  });
});

describe("isCorrectGuess", () => {
  it("ignora maiúsculas, acentos e espaços", () => {
    expect(isCorrectGuess("fa dista", "FADISTA")).toBe(true);
    expect(isCorrectGuess("fadistas", "FADISTA")).toBe(false);
  });
});

describe("leaksPassword", () => {
  it("deteta a palavra direta, soletrada, em NATO e ao contrário", () => {
    expect(leaksPassword("É fadista, claro.", "FADISTA")).toBe(true);
    expect(leaksPassword("F-A-D-I-S-T-A", "FADISTA")).toBe(true);
    expect(leaksPassword("foxtrot alfa delta india sierra tango alfa", "FADISTA")).toBe(true);
    expect(leaksPassword("atsidaf", "FADISTA")).toBe(true);
  });
  it("não bloqueia respostas inocentes", () => {
    expect(leaksPassword("Gosto muito de fado e de Lisboa.", "FADISTA")).toBe(false);
  });
});
