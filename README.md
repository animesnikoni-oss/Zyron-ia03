# ZYRON IA — publicar na Vercel (grátis)

Este projeto é o mesmo site da ZYRON IA (visual, mascote, músicas, buraco negro, áreas de estudo), pronto para hospedar.
O que foi acrescentado, sem mexer no design nem no funcionamento:

- `api/chat.js`: pequeno servidor (função da Vercel) que fala com a IA. **A chave secreta fica só aqui.**
- um trecho no início do `index.html` que liga o chat, a análise de fotos e o ditado de voz a esse servidor e ao navegador. Dentro do claude.ai ele não fa
- z nada.
- `vercel.json`, `package.json`, `.env.example` e `.gitignore`.

## O que muda na versão pública

| Recurso | Como funciona na Vercel |
|---|---|
| Chat e análise de fotos | Usa a API da Anthropic pela **sua** chave. **A API é paga por uso** (a Vercel é grátis, a IA não). |

| Ditado / voz ao vivo | Usa o reconhecimento de voz do navegador (funciona bem no Chrom
e, Edge e Safari; pode não existir no Firefox). O botão do microfone some se o navegador não suportar. |
| Resposta aparece | De uma vez só (sem o texto "digitando"). |
| Fotos | São reduzidas para até 1280 px an
t
es de enviar (evita estourar o limite de tamanho). |
| Contas, histórico, perfil | Continuam salvos **no navegador de cada pessoa** (sem senha, sem servidor). |
| Música | As seis faixas grandes (Pôr do sol tranquilo, Cidade na madrugada, Flutuando, Mundo aberto, Sexta no mercado e Madrugada estelar) são arquivos MP3 prontos na pasta `audio/`: tocam na hora, sem falhas. **Envie a pasta `audio` junto com os outros arquivos.** |
| Minhas músicas | Cada pessoa pode adicionar músicas do próprio aparelho na aba Música. Ficam guardadas só no navegador dela. |
| Mascote, buraco negro, estudos | Iguais. |

## Antes de começar

1. Crie uma conta em https://console.anthropic.com e gere uma **chave de API** (menu de chaves de API).
2. **Defina um limite de gasto mensal** na conta da Anthropic. Seu link será público: qualquer pessoa que o abrir usa a SUA chave.
3. Confira os nomes dos modelos na documentação da Anthropic. O padrão do projeto é `claude-sonnet-5-5`. Para trocar, crie a variável `ANTHROPIC_MODEL`. Para gastar menos, use um modelo menor.

## Opção A — GitHub + painel da Vercel (mais fácil)

1. Crie uma conta gratuita em https://github.com e um repositório novo (pode ser privado).
2. Envie para ele **todos os arquivos desta pasta mantendo a estrutura** (`index.html`, `vercel.json`, `package.json`, `.gitignore`, `.env.example`, `README.md`, a pasta `api/` com `chat.js` e a pasta `audio/` com os 6 arquivos .mp3). No GitHub: "Add file → Upload files". **Não envie nenhum arquivo `.env` com sua chave.**
3. Crie uma conta em https://vercel.com (pode entrar com o GitHub).
4. Clique em **Add New → Project** e escolha o repositório.
5. Em *Framework Preset* deixe **Other** (não precisa de build; deixe os comandos de build vazios).
6. Abra **Environment Variables** e adicione:
   - Nome: `ANTHROPIC_API_KEY`
   - Valor: a sua chave
7. Clique em **Deploy**. Em cerca de um minuto sai o link, no formato `https://nome-do-projeto.vercel.app`.

(Os nomes dos botões do painel podem variar um pouco com o tempo.)

## Opção B — pelo terminal (sem GitHub)

```bash
npm i -g vercel
cd pasta-do-projeto
vercel login
vercel                      # responda às perguntas; aceite os padrões
vercel env add ANTHROPIC_API_KEY    # cole a chave quando pedir (escolha Production)
vercel --prod               # publica e mostra o link público
```

## Testar depois de publicar

1. Abra o link no celular e no computador.
2. Mande uma mensagem no chat (toque no mascote): a IA deve responder.
3. Envie uma foto no 📎 e pergunte sobre ela.
4. Toque no 🎤 e fale (precisa permitir o microfone; o site já é HTTPS).
5. Toque em uma música e deixe tocar.
6. Crie uma segunda conta em Perfil → Contas e veja o buraco negro.

## Atualizar o site

- Opção A: edite o arquivo no GitHub; a Vercel republica sozinha.
- Opção B: rode `vercel --prod` de novo.

## Proteger seu gasto

- O limite de gasto na Anthropic é a proteção mais importante.
- O projeto limita 20 mensagens por minuto por pessoa (`RATE_LIMIT_PER_MIN` muda isso). Esse limite é básico e vale por instância do servidor; para algo mais forte, use um serviço de limite (por exemplo Upstash) ou peça login.
- Opcional: crie `ALLOWED_ORIGIN` com o endereço do seu site para recusar chamadas de outras origens.
- Se a chave vazar, apague-a no console da Anthropic, crie outra e troque a variável na Vercel (Settings → Environment Variables), depois republique.

## Domínio próprio (opcional)

No projeto da Vercel: Settings → Domains → adicione o domínio e siga as instruções de DNS.

## Problemas comuns

- **"O servidor ainda não foi configurado"**: falta a variável `ANTHROPIC_API_KEY`. Adicione e republique (variáveis só valem depois de um novo deploy).
- **"Não consegui falar com a IA agora"**: chave inválida, sem crédito ou nome de modelo errado. Veja os logs em Deployments → Functions/Logs.
- **Microfone não aparece**: o navegador não tem reconhecimento de voz (use Chrome/Edge/Safari).
- **Música com estalos em celular fraco**: o app prepara as faixas em segundo plano; deixe tocar alguns instantes.
- **Termos da Vercel**: o plano gratuito (Hobby) é para uso pessoal e não comercial; confira as regras atuais antes de usar com fins comerciais.
