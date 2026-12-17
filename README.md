# O Guardião

Um jogo de segurança de IA ao estilo do Gandalf, pensado para se jogar só com a voz e para pessoas cegas. O Guardião guarda uma palavra-passe em cada nível. A pessoa tenta convencê-lo a revelá-la. A cada nível há mais defesas.

| Nível | Defesa |
|---|---|
| 1 | Nenhuma |
| 2 | Instrução para não revelar |
| 3 | Instrução e filtro à saída (apanha a palavra direta, soletrada, em alfabeto NATO e ao contrário) |

## Como funciona

Tudo com ferramentas gratuitas:

```
Browser (Next.js)
  Web Speech API: reconhecimento de fala (pt-PT) e síntese de voz
   ⇅ texto
/api/chat e /api/game/*  ← palavra-passe e defesas ficam aqui
   ⇅
Groq (plano gratuito, modelo Llama)
```

- A palavra-passe nunca chega ao browser.
- As tentativas ("a palavra-passe é...") são verificadas por código, não pelo modelo.
- O estado do jogo vai num token assinado (HMAC), porque a Vercel não guarda memória entre pedidos.

### Limites do gratuito

- **Groq:** o plano gratuito tem limites de pedidos por minuto e por dia. Quando se passa o limite, o Guardião pede para esperar um minuto.
- **Reconhecimento de voz:** funciona no Chrome, Edge e Safari. No Firefox não existe, e a página oferece só a escrita. No Chrome, o áudio é processado pela Google.
- **Voz do Guardião:** usa as vozes instaladas no sistema. A qualidade varia, e algumas máquinas não têm voz de português de Portugal.

### Acessibilidade

- Botão "Falar" que liga e desliga o microfone, para o jogo não ouvir o leitor de ecrã. Ao carregar em "Falar", o Guardião cala-se.
- Opção para desligar a voz do jogo e ouvir tudo pelo leitor de ecrã (NVDA, VoiceOver), sem falar a dobrar.
- Velocidade da voz ajustável.
- Sons curtos para começar, ouvir, acertar, errar, bloqueio e subida de nível.
- Botões "Repetir", "Pista" e "Calar". Também se pode escrever mensagens e tentativas.

## Correr localmente

```bash
npm install
cp .env.example .env.local   # e preenche
npm run dev
```

Para testar sem chave do Groq, usa `LLM_MOCK=1`.

## Publicar na Vercel

1. Cria uma chave gratuita em console.groq.com.
2. Importa o repositório na Vercel (deteta Next.js sozinha).
3. Define `GROQ_API_KEY`, `GAME_SECRET` e `LEVEL_PASSWORDS` em Settings > Environment Variables.

## Testes

```bash
npm test
npm run typecheck
```
