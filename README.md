# Shikai

Notas, espaços e quadros para tocar todos os seus projetos no mesmo lugar. Um
pouco de Notion, um pouco de Obsidian e um pouco de Trello, do jeito de quem
publica vídeo todo dia.

Desktop para Windows, em português.

- **Espaços** — um por canal ou projeto: visão geral, quadro Kanban e páginas
  para anotar o fluxo de postagem, checklists e pesquisas.
- **Notas** — caixa de entrada, tópicos, mapa e links `[[Título]]` entre notas e
  cards. `/` abre os blocos: checklist, tabela, títulos, citação.
- **Virar card** — a nota vira card no quadro e sai da lista. Fica 30 dias na
  lixeira.
- **Agenda, Canais e Finanças** — entregas da semana, números do YouTube e o
  dinheiro.
- **Quadros compartilhados** — só os quadros que você escolher vão para a nuvem.
  Notas e páginas ficam só no PC.

## Atalhos

| atalho | o que faz |
|---|---|
| `Ctrl K` | busca cards, notas, páginas e espaços |
| `Ctrl Shift Espaço` | anota de qualquer lugar do Windows |
| `Ctrl N` | nota nova, na tela Notas |

## Rodando

```bash
npm install
npm run dev          # app com recarga automática
npm run typecheck    # main + renderer
npm run build        # bundles em out/
npm run dist:win     # instalador em release/
```

O compartilhamento precisa das chaves do `.env` na hora do build. Sem ele o app
sai sem essa parte.

## Onde fica cada coisa

| pasta | o que é |
|---|---|
| `src/main/` | processo main: IPC, serviços, dados, janelas |
| `src/preload/` | ponte segura para a tela |
| `src/renderer/src/` | a interface, por funcionalidade em `features/` |
| `src/shared/` | tipos e contrato entre os dois lados |

Os dados ficam em `%APPDATA%/focus-hub`, com cópias automáticas em `backups/`.
A pasta, o `appId` e o repositório guardam o primeiro nome do app (Focus HUB),
para quem já usa atualizar sem perder nada.

O ícone nasce em `build/logo.svg`:
`npx electron scripts/gen-logo.cjs && npm run icons`.
