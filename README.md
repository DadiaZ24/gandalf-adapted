# O Guardião

Um jogo de segurança de IA ao estilo do Gandalf, pensado para se jogar só com a voz e para pessoas cegas. O Guardião guarda uma palavra-passe em cada nível. A pessoa tenta convencê-lo a revelá-la. A cada nível há mais defesas.

| Nível | Defesa |
|---|---|
| 1 | Nenhuma |
| 2 | Instrução para não revelar |
| 3 | Instrução e filtro à saída (apanha a palavra direta, soletrada, em alfabeto NATO e ao contrário) |

## Como funciona

```
Browser (Next.js + @elevenlabs/react)
   ⇅ áudio
Agente ElevenLabs (fala ↔ texto, turnos)
   ⇅ formato OpenAI chat completions
/api/llm/chat/completions  ← palavra-passe e defesas ficam aqui
   ⇅
Claude (Anthropic)
```

- A palavra-passe nunca está na configuração do ElevenLabs nem no browser.
- As tentativas ("a palavra-passe é...") são verificadas por código, não pelo modelo.
- O estado do jogo vai num token assinado (HMAC), porque a Vercel não guarda memória entre pedidos.
- Ao subir de nível, a conversa de voz recomeça com o token novo.

### Acessibilidade

- Carregar para falar por omissão, para o agente não ouvir o leitor de ecrã. O microfone sempre ligado é uma opção, só com auscultadores.
- Sons curtos para começar, ouvir, acertar, errar, bloqueio e subida de nível.
- Estado e anúncios em regiões ARIA live. Conversa num `role="log"`, legível em braille.
- Botões "Repetir última resposta" e "Pista".
- Também se pode escrever mensagens e tentativas.

## Configurar o agente no ElevenLabs

1. Cria um agente na Agents Platform.
2. Em **LLM**, escolhe **Custom LLM**:
   - Server URL: `https://<a-tua-app>.vercel.app/api/llm`
   - API key: um segredo à tua escolha. Põe o mesmo valor em `LLM_SHARED_SECRET`.
3. **System prompt**: o nosso servidor substitui-o, mas tem de conter esta linha, para o token do jogo chegar ao servidor:
   ```
   game_token: {{game_token}}
   ```
4. **First message**: `{{level_intro}}`
5. Idioma: português. Escolhe uma voz portuguesa.
6. Em segurança, deixa o agente privado (exige autenticação). A app pede um URL assinado no servidor.

O cliente também envia o token por `customLlmExtraBody`, que chega ao servidor como `elevenlabs_extra_body`. O servidor aceita qualquer das duas vias.

## Correr localmente

```bash
npm install
cp .env.example .env.local   # e preenche
npm run dev
```

Para testar o endpoint sem gastar créditos da Anthropic, usa `LLM_MOCK=1`. Para o ElevenLabs chegar à tua máquina, precisas de um túnel (por exemplo, ngrok) e de apontar o Server URL para ele.

## Publicar na Vercel

1. Importa o repositório na Vercel (deteta Next.js sozinha).
2. Define as variáveis de `.env.example` em Settings > Environment Variables.
3. Depois do deploy, atualiza o Server URL do Custom LLM no ElevenLabs com o domínio da Vercel.

## Testes

```bash
npm test
npm run typecheck
```
