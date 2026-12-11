# Projeto Sbelt Laser — Agência MFL

> Resumo curto para carregar rápido. O histórico completo, mensagem a mensagem,
> está em `docs/historico-sbelt-completo.md` (~256 KB). **Só abra esse arquivo
> completo quando precisar de um detalhe específico** — para economizar créditos,
> use este resumo como ponto de partida e procure (grep) no arquivo pela data ou
> termo exato em vez de ler tudo.

## O que é
Integração **WordPress + GHL (GoHighLevel) + Spa Solutions** para duas unidades da
Sbelt Laser:
- **Imperatriz** — `franquiaId 9` — formulário GHL `OJvrvOV5y52QOhjmkWx0`
- **Pátio Alcântara** — `franquiaId 10` — formulário GHL `6YYXRBcLpkQnT8VuiqGP`

Fluxo: formulário na landing → webhook do GHL → snippet PHP no WordPress
("Integração Spa Solutions") → cria lead/agendamento na Spa. Páginas `/sucesso/`
(redireciona ao calendário por `franquiaId`) e `/obrigado/` (comprovante) são
compartilhadas pelas duas unidades e têm 2 GTM + eventos `lead_cadastrado` e
`agendamento_confirmado`.

## Versão em produção
- **Snippet PHP: v6.4** — corrigiu a duplicação de lead da Pátio (telefone vinha
  com/sem `55`; agora casa pelo contato do GHL e por telefone normalizado).
  Confirmada em produção em 04/12.
- Telas internas no WP: Reprocessar Spa, **Conferência Spa (v3)**, Faltas Spa.
- Tags usadas: `whatsapp`, `formulario`, `axila`/`buço`, `em andamento na spa`,
  `faltaram`.

## Regras importantes (não repetir erros)
- **GHL `PUT /calendars/{id}`: sempre enviar TODOS os campos do GET**
  (duração, intervalo, durationOptions, formSubmitType/RedirectURL `/obrigado/`,
  vagas, formId). Mandar só `allowBookingFor` fez o GHL resetar os outros campos.
- Agenda da Spa trabalha com **avaliação de 15 min**; o calendário do GHL precisa
  bater, senão a Spa recusa ("Não é possível agendar neste dia/horário").
- **`DELETE` de lead na API da Spa está quebrado** (404). Limpeza de leads só pelo
  painel da Spa ou pelo TI deles.
- "Em Andamento" é **status da AVALIAÇÃO**, não do lead. A API da Spa não lista
  leads por status/unidade — sempre partir de fontes da unidade (avaliações da
  franquia, cache do site, GHL). Nunca varrer ids (expõe leads de outras franquias).
- Tokens do GHL/Spa ficam em arquivo temporário no ambiente efêmero e **se perdem
  no reinício**. Sem eles, acesso ao GHL/Spa cai; o cliente recoloca pelo zip
  "sbelt-laser-projeto-completo". **Nunca pedir nem guardar os tokens no repositório.**

## Pendências em aberto (em 11/12/2026)
1. **Calendário da Pátio: Date range de 11 → 3 dias.** Cliente escolheu "Jeito A"
   (janela rolante; Date range = 3, o GHL abre um dia novo por dia). Decisão de
   fazer pela tela do GHL ou pelo Claude (precisa do zip com acessos). Ambiente
   estava sem acesso ao GHL.
2. **Limpar 159 leads duplicados** da Pátio (`patio-leads-duplicados.csv`) pelo
   painel da Spa / TI — apagar o lead **original sem avaliação**, nunca o que tem
   a avaliação.
3. Alinhar a agenda de avaliação da Spa com a do GHL.
4. Workflow automático de tag `whatsapp` para contatos novos (ainda no manual).

## Ambiente
- Repositório `Operacao` (branch de trabalho `claude/loving-davinci-djzcqi`).
  O código do WordPress/PHP e os zips **não estão** neste repo — chegam pelo zip
  "sbelt-laser-projeto-completo" que o cliente envia quando precisa.
- Container efêmero: o que não for commitado se perde no reinício.
