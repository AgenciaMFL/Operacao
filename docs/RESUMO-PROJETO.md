# Bazar Brinquelândia: resumo do projeto (02/12/2026)

Arquivo de passagem: tudo o que foi feito até aqui e o que falta, para continuar numa conversa nova.

## 1. O projeto

- **Site:** https://bazarbrinquelandia.com.br. WordPress + WooCommerce + Elementor Pro (tema Hello Elementor), na Hostinger (plano Cloud Startup, compartilhado com outros sites da agência).
- **Modelo:** catálogo com carrinho. O cliente finaliza e o pedido vai para o **WhatsApp da loja** (5521971281678), onde a venda é fechada. Não há pagamento online nem cálculo de frete.
- **Loja:** Av. Ataulfo de Paiva, 1060 Lj D, Leblon/RJ · Instagram @bazarbrinquelandia.
- **ERP da loja:** Uniplus (Intelidata), versão web, tenant `brinquelandia`.
- **Forma de trabalho:** eu (Claude, nesta sessão em nuvem) escrevo o plugin e os prompts. O **Claude Code local** do usuário executa no site (MCP do WooCommerce, MCP do Elementor e senha de aplicativo do admin). Branch: `claude/compassionate-cerf-exzcps`.
- **Figma:** arquivo `C23ByCz4hyo8cvyeKY4CPx`. Telas:

  | Tela | Nó |
  |---|---|
  | Header | 3119-82 |
  | Menu lateral | 3140-622 |
  | Loja | 3129-3 |
  | Produto | 3145-79 |
  | Carrinho | 3131-57 |
  | Checkout | 3131-845 |
  | Rodapés | 3145-2, 3176-160, 3175-535 |

## 2. Situação do site

- **No ar** desde 14/10/2026: "Em breve" desligado, indexação liberada, LiteSpeed Cache ativo.
- **Catálogo:** a loja apagou os 260 produtos do lote 1 (fotos ilustrativas) e está cadastrando à mão. Em 30/11 eram **56 produtos**, todos simples e todos com SKU = **código do Uniplus**. A lista está em `docs/produtos-site-uniplus.csv`.
- **Usuários admin:**

  | ID | Quem | Observação |
  |---|---|---|
  | 1 | Bazar Brinquelândia | dono |
  | 20 | bazarbrinquelandia@hotmail.com | da loja |
  | 21 | beatriz.rts@gmail.com | da loja |

  Recomendado passar o 20 e o 21 para "Gerente de loja".
- **Visual:**
  - fontes: só Baloo 2 (títulos) e Arimo (textos);
  - menu lateral com categorias em sanfona (automático pelo plugin);
  - rodapés com dinossauro: Loja azul, Produto lilás, Carrinho amarelo;
  - ajustes de mobile feitos.
- **Performance:** home no celular passou de 71 para 92–95 no PageSpeed. O "JS atrasado" do LiteSpeed quebrava o carrossel e o header, e foi **desligado** (não religar).
- **Guia de cadastro** para a loja: `docs/guia-cadastrar-produto.md`.

## 3. Plugin "MFL Pedido pelo WhatsApp" (v0.8.0)

Código em `plugins/mfl-pedido-whatsapp/`. O zip é gerado com `cd plugins && zip -qr mfl-pedido-whatsapp.zip mfl-pedido-whatsapp` (o `*.zip` está no `.gitignore`).

- **Checkout e pedido:**
  - gateway "Combinar pelo WhatsApp" e status "Aguardando contato";
  - checkout simplificado e recibo no WhatsApp com quebras de linha;
  - página "Pedido recebido" própria.
- **Loja:**
  - botão "Adicionar carrinho";
  - "Não encontrou?" e registro de buscas sem resultado;
  - filtros Destaques e Promoção, e preço e ordenação no Loop Grid;
  - menu automático `[mfl_menu_categorias]`, com o campo "Cor no menu" na categoria.
- **Segurança:**
  - XML-RPC desligado e versão do WordPress oculta;
  - `/wp-json/wp/v2/users` bloqueado sem login, e `?author=` redireciona para a home;
  - limite de tentativas de login e mensagem de erro genérica;
  - `DISALLOW_FILE_EDIT` e cabeçalhos de segurança;
  - sem emoji nem oEmbed, máximo de 5 revisões;
  - título das páginas com "|".
- **Porteiro Uniplus** (`includes/class-mfl-pw-uniplus.php`). Vale para chamadas autenticadas com a chave REST de descrição exatamente **"Uniplus"**:
  - aplica só estoque (liga `manage_stock`) e preço normal;
  - casa o produto pelo SKU. Por ID, só se o produto tiver a caixinha **"Vinculado ao Uniplus"** (aba Estoque);
  - recusa criar produto inexistente (404);
  - pedidos: GET devolve lista vazia, escrita devolve 403;
  - bloqueia categorias, exclusões e outras escritas;
  - detecta conflito de ID;
  - tela **WooCommerce → Uniplus** com registro, contadores e **Diagnóstico** (toda resposta a chamadas com chave ck_: IP, código e motivo).

## 4. Integração Uniplus → site (objetivo: zerou no Uniplus, some do site; voltou, aparece)

Detalhes em `docs/integracao-uniplus.md`.

**Pronto:**
- WooCommerce com controle de estoque ligado, "ocultar fora de estoque" ligado e fuso São Paulo.
- O porteiro foi testado: simulação com a chave do Uniplus deixou o BLOCO APARAS (ID 2649, SKU 15685) com estoque 2791.
- **BLOCO APARAS vinculado:** no Uniplus, o Código no E-commerce é 2649; no site, a caixinha está marcada.
- O Uniplus conecta sozinho **a cada ~3 h** (00h, 03h, 06h, 09h…). O IP é **177.72.162.12**.

**O problema (sem solução pelo acesso atual):**
- A configuração WooCommerce "Brinquelandia" do Uniplus tem **7.766 produtos marcados** (herança do site antigo), com IDs do site antigo.
- A loja usa **limite 1–2 produtos por passada**, então a fila nunca chega nos 56 do site.
- O Uniplus aceita só **uma** configuração WooCommerce.
- A configuração **não pode ser excluída**: tem referências no cadastro do produto por filial no e-commerce e no Roteador de transação financeira.
- A Alteração em massa **só adiciona** configuração, não remove.
- A seleção de produtos na lista se perde a cada pesquisa.

**Incidentes:**
- 27/11: a sincronização com limite 10000 gerou centenas de chamadas, deixou o servidor lento e o **IP do Uniplus foi bloqueado** na Hostinger (403 antes do PHP). A tarefa travou e o TI da loja cancelou.
- Depois disso, um técnico humano da Hostinger resolveu (~18h de 27/11).
- **Nunca** usar limite alto.

**Caminho escolhido (aguardando):**
- **API do Uniplus** (Ferramentas → Configuração da API): o site **consulta** o saldo dos seus produtos (pelos SKUs) a cada ~15 min e esconde ou mostra.
- Foi enviada mensagem à loja (02/12) pedindo **Conta + Chave de acesso** (de preferência só leitura), URL e documentação.
- Atenção: gerar chave nova obriga a reautorizar o PDV e o Unimobile. Usar a chave existente ou gerar fora do horário de movimento.
- O que se sabe da API (busca na web; documentação oficial fora do ar):
  - OAuth2 `client_credentials`, `scope=public-api`, endpoint `/oauth/token`, token válido por 60 min;
  - endpoint "saldo-estoque" (v1/v2) em `/public-api/...`;
  - na tela, o "Código de autorização" é o base64 de `brinquelandia:` (conta sem chave).
- **Módulo construído (02/12, v0.8.0):** `includes/class-mfl-pw-uniplus-api.php`, tela **WooCommerce → Uniplus API**. Tem IP de saída do site, campos Conta/Chave/Código/Servidor/Filial (chave só no banco), modos Desligado/Simular/Aplicar, WP-Cron de 15 min, teste de conexão, freio de "tudo zerado" e registro. Usa `GET /public-api/v2/saldo-estoque?produto={SKU}&filial=`, token OAuth2 `client_credentials` em `/oauth/token`, servidor pelo roteador `server-portal.intelidata.inf.br/roteador/endereco-servidor/{conta}`. Lógica testada com stubs.
  - **Falta:** a chave da loja e o **IP fixo público liberado** no Uniplus (ver abaixo); depois: Verificar IP → passar ao TI → Testar → Simular → Aplicar, começando pelo BLOCO APARAS (15685).
- **Alternativas, se a API não sair:**
  - o TI da loja remover em massa as marcações de e-commerce dos produtos fora do site (mensagem pronta no histórico);
  - subir o limite por uns dias para esvaziar a fila (a loja prefere 1–2).
- **Enquanto isso:** produto que acabar é tirado à mão (produto → Estoque → "Fora de estoque").

## 5. Pendências

1. **Chave da API do Uniplus + IP fixo:** aguardando a loja. O módulo já está pronto (seção 4). O TI informou (02/12) que o uso da API exige **IP estático público** liberado — a tela "Uniplus API" mostra o IP de saída do servidor para passar ao TI. Como o plano é compartilhado na Hostinger, confirmar que o IP de saída é fixo (se mudar, a liberação quebra).
2. **Trocar a chave REST "Uniplus" do WooCommerce.** Ela apareceu nos logs da Hostinger (o Uniplus a manda na URL) e no chat.
   1. Revogar a antiga.
   2. Criar outra com descrição **exatamente "Uniplus"**.
   3. Colar no Uniplus (App key e App secret).

   O usuário pediu para fazer só depois de tudo funcionar.
3. **LiteSpeed:** desligar "Cache REST API" e excluir `/wp-json/` do cache. O prompt para o Claude local está pronto (precisa de admin temporário). Não aplicado.
4. **Acesso desconhecido:** em 30/11 às 07:03, o IP 187.126.111.30 tentou ler produtos, categorias e pedidos com a chave ck_…a108990, que não existe, e recebeu 401. Perguntar à loja se reconhece; monitorar no Diagnóstico.
5. **Claude local:** o MCP do WooCommerce dele ainda aponta para a chave revogada …c45d19f (ele usa a senha de aplicativo). Atualizar a configuração quando der.
6. **Hostinger, outros sites do mesmo plano com malware:**
   - difiverentalcar.agenciamfl.com.br, com reinfecção ativa;
   - briefing.agenciamfl.com.br;
   - english2day e reajusteemfoco (limpos em 19/11).

   A Brinquelândia está limpa. Recomendado limpar esses sites e trocar as senhas da conta (hospedagem, FTP, banco e admins).
7. **Publicar** a política de privacidade em português (LGPD) e entregar o guia de cadastro à loja.
8. **Opcionais:** 2FA no admin; teste "produto de teste zerado some" via Claude local (prompt pronto no histórico).

## 6. Regras combinadas para o Claude local

- Só publicar. Sem prints, sem pedidos de teste e sem pedir pré-visualização (o usuário testa).
- Não mexer no git. Não salvar chaves, backups nem dados de clientes no repositório. Backups em `D:\Projetos Claude Code\backups-brinquelandia\`.
- Não usar o link privado. Não religar o "JS atrasado" do LiteSpeed. Nada de teste de carga.
- Administrador temporário só com autorização explícita do usuário, apagado no fim de cada tarefa.
- Nunca clicar em "Sincronizar pedidos" no Uniplus. Nunca usar limite alto na sincronização.

## 7. Arquivos úteis

- `ROADMAP.md`: fases do projeto.
- `docs/integracao-uniplus.md`: histórico detalhado da integração.
- `docs/produtos-site-uniplus.csv`: os 56 produtos (SKU e nome).
- `docs/guia-cadastrar-produto.md`: guia da loja.
- `prompts/`: prompts das fases de layout.
- `catalogo/`: CSV do lote 1 e correções de opções.
