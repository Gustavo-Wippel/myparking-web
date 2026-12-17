# MyParking Web

As telas do MyParking para a apresentação do PDI de backend do Gustavo. O front existe para mostrar a API: login com cookie `HttpOnly` e CSRF, a escolha da **Empresa**, os **Perfis** e o isolamento entre **Empresas**.

A análise, as decisões e o plano ficam no repositório da API (ADR 0018):
- [Análise 004: o front](../api/docs/analises/004-front.md)
- [Plano 004](../api/docs/planos/004-front.md)
- ADRs [0017](../api/docs/decisoes/0017-front-e-api-na-mesma-origem.md) (uma origem só), [0018](../api/docs/decisoes/0018-front-em-repositorio-separado.md) (este repositório) e [0019](../api/docs/decisoes/0019-pilha-do-front.md) (a pilha)

Os links supõem a API clonada em `../api`, ao lado desta pasta.

## Pilha
React 19, TypeScript 7, Vite 8, HeroUI v3 com Tailwind v4, React Router 8 (modo declarativo) e axios. Toda versão é exata (`save-exact` no `.npmrc`): atualizar uma dependência é uma decisão, não um acidente do `npm install`.

## Como subir
Precisa do **Node 22.22 ou mais novo** (o React Router 8 pede; o `.npmrc` faz o install falhar num Node mais velho).

No Linux, o passo a passo do zero, da instalação às telas abertas, está em [rodar-no-linux.md](../api/docs/rodar-no-linux.md), no repositório da API.

1. No [repositório da API](https://github.com/Gustavo-Wippel/myparking-api), com o `.env` dos segredos preenchido (ADR 0004 de lá), suba os bancos e o Mailpit e depois a API:
   ```bash
   docker compose up -d --wait
   ./mvnw spring-boot:run
   ```
   A API fica na `8080`; o Mailpit, onde chegam os e-mails de Convite e de senha, em `http://localhost:8025`.
2. Aqui:
   ```bash
   npm ci --ignore-scripts
   npm run dev
   ```
3. Abra `http://localhost:5173`.

## Uma origem só
O navegador fala só com a `5173`. O Vite repassa para a API os caminhos dela (`/auth`, `/platform`, `/units`, `/stays`, `/users` e `/vehicle-catalog`, em `vite.config.ts`), e o resto é o front. Por isso o cookie da **Sessão** e o `XSRF-TOKEN` valem para as telas sem CORS (ADR 0017). As rotas do front têm nomes em português (`/login`, `/empresas`, `/estadias`...), para nunca colidirem com a API.

## Scripts
- `npm run dev`: o servidor do Vite, com recarga a cada mudança.
- `npm run typecheck`: confere os tipos (o Vite transforma o TypeScript sem conferir).
- `npm test`: os testes de unidade (`src/**/*.test.ts`), no `node:test` do próprio Node, sem navegador e sem biblioteca de teste.
- `npm run build`: confere os tipos e gera o *bundle* em `dist/`.

## Testes de ponta a ponta (Playwright)
Os testes abrem as telas no Chromium, falando com a API de verdade no `dev`. Precisam da API, dos bancos e do Mailpit no ar.

Na primeira vez, baixe o navegador do Playwright:
```bash
npx playwright install chromium
```

Depois:
```bash
npm run e2e
```

O que acontece:
1. **setup**: o **Admin** cria, pela API, uma **Empresa** `e2e-<data e hora>`. Depois cria um **Gestor** e, pelo Gestor, um **Operador**, os dois com e-mails `@e2e.test`. Cada um define a senha pelo link do **Convite**, lido na API do Mailpit. As **Sessões** ficam em `playwright/.auth`, fora do git.
2. **chromium**: os testes abrem as telas já logados.
3. **cleanup**: no fim, mesmo se algum teste falhar, roda o `docs/scripts/limpar-e2e.sh` da API, que apaga só o que tem a marca `e2e`.

Variáveis:
- `API_DIR`: o repositório da API (padrão `../api`).
- `ADMIN_EMAIL` e `ADMIN_PASSWORD`: o **Admin** da plataforma. Sem elas, os testes leem as mesmas chaves do `.env` da API. Nunca entram neste repositório.
- `MAILPIT_URL`: padrão `http://localhost:8025`.

No Windows, o cleanup usa o Bash do Git, e não o do WSL.
