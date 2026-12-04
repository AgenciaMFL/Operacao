# Hebraica School: resumo do projeto (para continuar em outro chat)

> Documento de passagem de contexto. Cole no novo chat ou peça: "Leia docs/HANDOFF-hebraica-school.md".
> Repositório: `agenciamfl/operacao`, branch `claude/ecstatic-curie-cs8spn`.
> Última atualização: 04/12/2026.

---

## 1. O projeto

- **Cliente:** Hebraica School, a Escola Maternal e Infantil da Associação Brasileira A Hebraica de São Paulo.
- **Agência:** MFL, responsável pelo site, pelo CRM (GHL) e pelo Instagram.
- **Site:** https://hebraicaschool.org.br. Começou no subdomínio `hebraicaschool.mflsales.com.br`, que não é mais usado.
- **Stack:** WordPress com o tema **Hello Elementor** e o **Elementor**. Hospedagem em **VPS na Oracle Cloud**.
- **Formulário de agendamento:** GHL / LeadConnector (`https://api.leadconnectorhq.com/widget/form/jF3lIMK8jKXF6b2zsZSL`).
- **Figma:** https://www.figma.com/design/C23ByCz4hyo8cvyeKY4CPx/Agencia-MFL (página "Hebraica Scholl", `3696:2534`).

### Frames do Figma

| Página | node-id |
|---|---|
| Home (desktop) | `3855-318` |
| Home – hero mobile ("Mobile") | `3932-592` |
| A Escola | `3718-6996` |
| Proposta Pedagógica | `3746-9858` |
| Educação Bilíngue | `3746-9863` |
| Cultura Judaica | `3746-9868` |
| Contraturno | `3746-9875` |
| Header de referência | `3915-600` |
| Ajustes de texto da Proposta Pedagógica (anotações) | `4486-963`; anotações `4486:902`, `:945`, `:948`, `:951`, `:955` |

**Atenção:** os frames têm muitas camadas ocultas (`hidden="true"`) com versões antigas. O Claude Code deve **ignorar essas camadas** e ler o Figma **seção por seção**, nunca o frame inteiro.

### Design tokens

| Nome | Hex | Uso |
|---|---|---|
| Navy | `#022169` | Cor principal, títulos e fundos escuros |
| Cyan | `#00ADE9` | Destaques, botões e o "H" da marca |
| Muted | `#5C6885` | Texto corrido |
| Ice | `#D8E5EF` | Fundos claros |
| Cream | `#F5EFE4` | Fundo da seção Cultura Judaica |
| White | `#FFFFFF` | — |

- **Faixa "Educação bilíngue":** rosa/vermelha. O hex exato não está nas variáveis do Figma.
- **Fonte:** Fira Sans (confirmar no CLAUDE.md do site).
- **Botões:** formato pílula com seta em círculo.

---

## 2. Como trabalhamos (fluxo)

1. O usuário manda o link do frame no Figma.
2. Este chat lê o frame (screenshot e metadados) e gera um **prompt** em `prompts/`.
3. O usuário roda o prompt no **Claude Code**, uma página por sessão, para economizar crédito. Se a sessão estiver no repositório, basta escrever `Execute o prompt em prompts/<arquivo>.md`.
4. O Claude Code mantém um **CLAUDE.md** no projeto do site com os tokens, as classes e os templates (`.hs-btn`, `.hs-marquee`, `.hs-ribbon`, `.hs-open-form`, `.hs-hero-title`).

**Regras aprendidas, que não podem se repetir:**
- **Efeitos de entrada:** foram **removidos** por estarem exagerados. Manter só o hover dos botões, o carrossel contínuo e a faixa.
- **Heros:** foto à direita, degradê navy à esquerda e altura definida pelo conteúdo (sem 100vh). O título fica grande (`.hs-hero-title`: 60–72px no desktop, 40–44px no celular). O botão **não** pode ocupar a largura toda e não pode ter contorno grosso.
- **Celular:** barra fixa inferior "Agendar visita", só no celular.
- **Popup do formulário:** carregado pelo mini plugin (não por widget HTML), com delegação de clique e o link `#agendar` mais a classe `hs-open-form`.
- **Carrossel "Nosso Espaço":** marquee contínuo, com 2 cópias do conjunto de fotos, sem `gap` (usar margin), imagens com carregamento `eager` e sem bolinhas de paginação.
- **Fontes:** sempre a fonte global do site. Os problemas recorrentes de "cara de site antigo" vieram de textos que caíram na fonte do sistema (Arial).
- **Textos aprovados pelo cliente:** usar **palavra por palavra**. Nunca completar nem reescrever.

---

## 3. Histórico de prompts (em `prompts/`)

| Arquivo | O que faz | Status |
|---|---|---|
| `home-hebraica-elementor.md` | Home inicial no Elementor | ✅ executado |
| `home-ajustes-1.md` | Faixa curva, carrossel infinito, animações e hover dos botões | ✅ |
| `escola-elementor.md` | Página A Escola | ✅ |
| `proposta-pedagogica-elementor.md` | Página Proposta Pedagógica | ✅ |
| `educacao-bilingue-elementor.md` | Educação Bilíngue e correção da hero da Escola | ✅ |
| `cultura-judaica-elementor.md` | Cultura Judaica | ✅ |
| `contraturno-elementor.md` | Contraturno (os textos dos 4 cards estavam repetidos no Figma) | ✅ |
| `_hero-checklist.md` | Checklist da hero, reutilizável | referência |
| `home-ajustes-2.md` | Formulário GHL na Home, popup, animações e bug do carrossel | ✅ |
| `ajustes-3-heros-mobile.md` | Tira as animações, títulos maiores, imagem mobile da Home e barra fixa no celular | ✅ |
| `fix-popup-formulario.md` | Popup que não abria (diagnóstico e tabela por botão) | ✅ |
| `menu-dropdown-e-remocao-secao.md` | Menu novo com dropdown e remoção da seção "O futuro não pedia..." | ✅ |
| `fix-menu-visual.md` | Menu moderno, numa linha, fonte certa e botão cyan | ✅ (o print de 04/12 mostra o menu certo) |
| `pagina-politica-privacidade.md` | Página de Política de Privacidade e aviso no formulário | ✅ aparentemente (o banner tem link para a política) |
| `cookies-banner.md` | Banner de cookies LGPD (CookieYes) | ✅ (o banner aparece no site) |
| Arquivo enviado pelo usuário: "HEBRAICA-prompt-ajustes-proposta-pedagogica.md" | Troca de textos da Proposta Pedagógica conforme anotações do Figma | ⏳ ver pendências |

Na menu-dropdown, a estrutura do menu é:
- **A Escola:** Quem somos / Nossa História / Missão e Visão
- **Proposta Pedagógica:** Nossa Proposta / Educação Bilíngue
- **Cultura Judaica:** Pertencimento e identidade / Celebrações e Calendário Judaico (por enquanto aponta para "Tradições que atravessam gerações")
- **Contraturno**
- **Nosso Espaço** (`/#nosso-espaco`)
- **Botão "Agende sua visita"** (abre o popup)

---

## 4. LGPD (e-mail da Silvia / jurídico da Hebraica)

O e-mail pediu:
1. a Política de Privacidade no site;
2. aviso e gerenciamento de cookies;
3. aviso de privacidade no formulário;
4. cláusulas de LGPD no contrato com a MFL;
5. onde ficam os dados;
6. como os dados entram na ferramenta de envio;
7. se a MFL acessa a base.

**Decisões:**
- **Política própria da Hebraica School:** `docs/politica-de-privacidade-hebraica-school.md`. Ela foi necessária porque a política geral da Hebraica (`docs/politica-de-privacidade-hebraica.md`, só para referência) **não cobre** cookies, o GHL nem a transferência internacional. A política própria complementa a geral e tem um link para ela.
- **Controladora:** a Hebraica. **Operadora:** a MFL. **Suboperador:** o HighLevel (GHL), hospedado no **Google Cloud, nos EUA** (transferência internacional, art. 33 da LGPD). O fornecedor informa SOC 2 Tipo II, TLS 1.2+, AES-256, 2FA e logs de auditoria.
- **Encarregado de dados da Hebraica:** Grant Thornton Corporate Consultores de Negócios Ltda., representada por Alline Benfatti. Contato: `lgpd@hebraica.org.br`.
- **Endereço:** Rua Hungria, 1000 – Pinheiros – SP – CEP 01455-000. **CNPJ:** desconhecido, por isso foi omitido.
- **Texto do aviso no formulário** (o sugerido pela Silvia): "Os dados pessoais fornecidos neste formulário serão utilizados para gerenciar o agendamento da visita, entrar em contato com os responsáveis, compreender o interesse da família na Hebraica School e prestar as informações solicitadas. Os dados serão tratados de forma segura, em conformidade com a legislação aplicável e com a nossa Política de Privacidade."
- **Rascunho da resposta à Silvia:** `prompts/lgpd-resposta-email-rascunho.md`.
  - **Item 5:** GHL nos EUA, apresentado de forma completa, com base legal e medidas de segurança. Decidimos **não omitir** a transferência internacional.
  - **Item 6:** a lista tem só os dados mínimos, é enviada por link restrito, recebe uma etiqueta no GHL, o arquivo é apagado em 7 dias e todo comunicado tem link de descadastro.
  - **Item 7:** Fred e Yaan são os 2 administradores da MFL.
  - **Item 4:** depende do contrato. Foi gerado um texto explicativo para o comercial verificar.

---

## 5. Pendências

**Site**
- [ ] **Proposta Pedagógica, frase cortada:** o texto da hero termina em "...autonomia, tornando-se". O final precisa vir do cliente antes de rodar o prompt de ajustes de texto.
- [ ] **Proposta Pedagógica, fotos novas:** as seções "Nossa Proposta" e "A importância do brincar" pedem fotos novas. Confirmar se o cliente já mandou.
- [ ] **Achados no print da Home (04/12):**
  - hero com título, texto e botão em **fonte do sistema (Arial)**, com as letras apertadas;
  - falta o **ponto final** em "...família pertencer";
  - **banner de cookies no celular** muito grande (3 botões empilhados ocupam metade da tela);
  - **botão da hero no celular** grande de novo;
  - conferir se a **barra fixa "Agendar visita"** aparece depois que a pessoa responde ao banner.
- [ ] Oferecido e ainda não feito: uma **revisão completa do site** (todas as páginas, no desktop e no celular), entregue em formato de prompt.
- [ ] **Região da VPS da Oracle:** se for fora do Brasil, ajustar o item 5 da política.
- [ ] Colocar o aviso de privacidade **dentro** do formulário no painel do GHL (manual).
- [ ] Possível página futura "Celebrações e Calendário Judaico".

**LGPD / comercial**
- [ ] O comercial precisa verificar o contrato da MFL com a Hebraica: tem cláusula de LGPD, precisa de aditivo ou de um Acordo de Tratamento de Dados? Uma minuta pode ser redigida, com revisão de advogado.
- [ ] Pedir ao GHL o **DPA** (acordo de proteção de dados) e a região dos servidores.
- [ ] Confirmar se Fred e Yaan usam verificação em duas etapas no GHL.
- [ ] A Hebraica (Silvia ou o encarregado de dados) precisa **aprovar** o texto da política antes ou logo depois da publicação.
- [ ] Definir a data de entrega e quem assina a resposta à Silvia.

---

## 6. Ferramentas e plugins

- **Plugins instalados no claude.ai** (aparecem nas sessões em nuvem): **UI Design Review** (`/ui-design-review:review`, `polish`, `compare`), **frontend-design**, **Design** (`design-critique`, `accessibility-review`, `ux-copy`...).
- **No Claude Code do terminal:** precisa instalar à parte.
  - `/plugin install frontend-design@claude-plugins-official`
  - `/plugin marketplace add anthropics/knowledge-work-plugins` e depois `/plugin install design@knowledge-work-plugins`
  - Escolher **user scope** e reiniciar o Claude Code.
- **Sugeridos para texto e diagramação:** Copyedit & Proofreading, VectorLab UI/UX Skills e Proofread. Usar sempre no modo **"só apontar"**, porque os textos foram aprovados pelo cliente.
- **Sites de referência de efeitos:** Awwwards, Godly, Land-book, Uiverse, Animista, Hover.css, Codrops e CodePen. Preferir efeitos **sutis**.
- **Ideia oferecida:** criar uma **skill própria da MFL** com as regras do item 2, para o Claude Code seguir sem precisar repetir nos prompts.
