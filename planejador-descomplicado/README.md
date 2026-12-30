# Planejador Descomplicado

App web (HTML, CSS e JavaScript, sem etapa de build). A pasta `app/` é o site inteiro.

| Pasta | O que é |
|---|---|
| `app/` | O aplicativo. `config.js` liga a versão paga, `catalogo.js` recebe as receitas do e-book |
| `supabase/` | Banco, regras de acesso e webhook da Cakto (versão paga) |
| `testes/` | Testes automáticos |

## Situação

- **Pronto e testado:** modo demonstração (dados no navegador), planejador, lista, copiar, imprimir e PDF.
- **Escrito, mas não ligado:** login por código no e-mail, sincronização e liberação por compra. Testado só com servidor simulado e Postgres local, nunca com Supabase ou Cakto reais.

## Publicar

1. Envie a pasta `app/` para uma hospedagem de site estático com HTTPS (Netlify, Cloudflare Pages ou Vercel). Na Netlify, basta arrastar a pasta em "Deploy manually".
2. Opcional: aponte um subdomínio, como `planejador.seudominio.com.br`.
3. Ao mudar arquivos em `app/`, publique a pasta de novo.

Com `config.js` vazio, qualquer pessoa com o link usa a demonstração. Não venda por esse link antes de ligar a versão paga.

## Ligar a versão paga

1. Crie um projeto no Supabase e, com a CLI dele, rode nesta pasta:
   `supabase link`, `supabase db push` e `supabase functions deploy cakto-webhook`.
2. Em Authentication: mantenha a confirmação de e-mail ligada, configure um SMTP próprio (o envio padrão é só para testes) e inclua `{{ .Token }}` nos modelos "Magic Link" e "Confirm signup". Sem isso o e-mail chega sem o código.
3. Crie os segredos da função:
   `supabase secrets set CAKTO_SEGREDO=... CAKTO_PRODUTOS=id-do-upsell`
   (ID do produto ou da oferta de R$ 17; separe vários por vírgula. Não use o ID do pacote de R$ 37.)
4. Na Cakto, crie um webhook só para o upsell, com os eventos `purchase_approved`, `refund` e `chargeback`, apontando para
   `https://SEU-PROJETO.supabase.co/functions/v1/cakto-webhook`.
5. Faça um envio de teste e confira na tabela `compras`. **Confirme os nomes dos campos** em `regras.mjs`: `secret`, `event`, `data.id`, `data.customer.email`, `data.product.id`. Confirme também que o reembolso traz o mesmo `data.id` da compra; se não trouxer, o acesso não será bloqueado.
6. Preencha `app/config.js` com a URL e a chave pública do projeto e publique `app/` de novo.
7. Teste com uma compra real e com um reembolso antes de vender.

Quem comprou antes do webhook, ou errou o e-mail, pode ser liberado no SQL Editor:

```sql
select registrar_compra('manual-001', 'cliente@email.com', 'manual', 'manual', 'aprovada');
```

O código do app é público no navegador, como em todo site. O que fica protegido no servidor são os dados e a sincronização.

## Logo e catálogo

- Logo: `app/icones/logo.png` é um recorte provisório da imagem de referência. Troque pelo arquivo oficial com o mesmo nome (fundo branco ou transparente).
- Fotos: `app/fotos/` também tem recortes provisórios, em baixa resolução. Aparecem quando o nome da refeição combina (lista `FOTOS` em `app.js`); as demais refeições ficam com um ícone. No catálogo, cada receita pode ter o campo `foto`.
- Catálogo: siga o formato no topo de `app/catalogo.js`. Tudo ali fica visível a quem abrir o link, então inclua só nomes e ingredientes, não o modo de preparo.

## Testes

```bash
node --test testes/nucleo.test.mjs
node testes/navegador.cjs
node testes/pdf-longo.cjs
psql -f testes/banco.sql   # em um banco vazio e descartável
```
