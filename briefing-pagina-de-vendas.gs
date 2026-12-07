/**
 * Briefing – Página de Vendas
 * Cria automaticamente um Google Forms com todas as perguntas do briefing.
 *
 * Como usar:
 * 1. Acesse https://script.google.com e clique em "Novo projeto".
 * 2. Apague o conteúdo e cole este arquivo inteiro.
 * 3. Clique em "Executar" (função criarBriefingPaginaDeVendas) e autorize o acesso.
 * 4. Veja em "Registro de execução" os links do formulário (edição e resposta).
 */
function criarBriefingPaginaDeVendas() {
  var form = FormApp.create('Briefing – Página de Vendas');
  form.setDescription(
    'Este briefing é a base da sua página de vendas. Quanto mais detalhes, melhor a copy.\n' +
    'Capriche principalmente na seção "Promessa": é ela que vai sustentar toda a página.\n' +
    'Tempo médio de preenchimento: 20 a 30 minutos.'
  );
  form.setCollectEmail(true);
  form.setProgressBar(true);
  form.setAllowResponseEdits(true);
  form.setConfirmationMessage(
    'Obrigado! Recebemos seu briefing. Nossa equipe vai analisar e entrar em contato caso precise de algo a mais.'
  );

  function curta(titulo, ajuda, obrigatoria) {
    var i = form.addTextItem().setTitle(titulo).setRequired(!!obrigatoria);
    if (ajuda) i.setHelpText(ajuda);
    return i;
  }
  function longa(titulo, ajuda, obrigatoria) {
    var i = form.addParagraphTextItem().setTitle(titulo).setRequired(!!obrigatoria);
    if (ajuda) i.setHelpText(ajuda);
    return i;
  }
  function escolha(titulo, opcoes, ajuda, obrigatoria, outro) {
    var i = form.addMultipleChoiceItem().setTitle(titulo).setChoiceValues(opcoes).setRequired(!!obrigatoria);
    if (ajuda) i.setHelpText(ajuda);
    if (outro) i.showOtherOption(true);
    return i;
  }
  function caixas(titulo, opcoes, ajuda, obrigatoria, outro) {
    var i = form.addCheckboxItem().setTitle(titulo).setChoiceValues(opcoes).setRequired(!!obrigatoria);
    if (ajuda) i.setHelpText(ajuda);
    if (outro) i.showOtherOption(true);
    return i;
  }
  function secao(titulo, descricao) {
    form.addPageBreakItem().setTitle(titulo).setHelpText(descricao || '');
  }

  // 1. Dados do cliente
  form.addSectionHeaderItem().setTitle('1. Seus dados');
  curta('Nome completo', '', true);
  curta('Nome da empresa / marca', '', true);
  curta('WhatsApp', 'Com DDD', true);
  curta('Instagram / site', 'Links das redes e site atuais');

  // 2. Produto / oferta
  secao('2. Produto e oferta', 'Conte o que exatamente será vendido nesta página.');
  curta('Nome do produto ou serviço', '', true);
  escolha('Tipo de produto',
    ['Curso online', 'Mentoria / consultoria', 'Serviço', 'Produto físico', 'Evento / imersão', 'Assinatura / comunidade', 'Software / app'],
    '', true, true);
  longa('Descreva o produto em detalhes', 'O que a pessoa recebe? Módulos, entregas, formato, duração, acesso, suporte...', true);
  longa('Como o cliente acessa / recebe o produto?', 'Plataforma, área de membros, entrega física, encontros ao vivo etc.');

  // 3. Promessa (seção principal)
  secao('3. A PROMESSA ⭐',
    'A parte mais importante do briefing. A promessa é a transformação que o cliente vai ter ao comprar. Seja específico, use números e prazos sempre que possível.');
  longa('Qual é a grande promessa do seu produto?',
    'Em uma frase: o que o cliente conquista? Ex.: "Perca 5 kg em 30 dias sem academia" ou "Feche seus 3 primeiros clientes em 60 dias".', true);
  longa('Qual é o resultado concreto e mensurável?', 'Números, metas, conquistas que podem ser medidas.', true);
  curta('Em quanto tempo o cliente vê os primeiros resultados?', 'Ex.: 7 dias, 30 dias, 3 meses', true);
  longa('Qual é a transformação ANTES x DEPOIS?', 'Como é a vida do cliente antes de comprar e como fica depois?', true);
  longa('Por que essa promessa é crível?', 'O que torna possível entregar esse resultado? Experiência, método, dados, casos reais...', true);
  longa('Existe algo que você NÃO pode prometer?', 'Restrições legais, de plataforma (Meta/Google) ou do seu nicho que devemos evitar.');
  longa('Se o cliente só pudesse lembrar de UMA frase da página, qual seria?', '', true);

  // 4. Mecanismo único
  secao('4. Mecanismo / método', 'O "como" por trás da promessa.');
  curta('Seu método tem um nome?', 'Ex.: Método X, Protocolo Y, Sistema Z');
  longa('Explique o passo a passo do seu método', 'Quais são as etapas / pilares?', true);
  longa('O que torna seu método diferente do que já existe no mercado?', '', true);

  // 5. Público-alvo
  secao('5. Público-alvo', 'Quem é a pessoa ideal para comprar.');
  longa('Quem é o seu cliente ideal?', 'Idade, gênero, profissão, renda, momento de vida, região...', true);
  longa('Quais são as principais DORES dele hoje?', 'O que tira o sono dele? O que o incomoda no dia a dia?', true);
  longa('Quais são os principais DESEJOS dele?', 'O que ele sonha conquistar?', true);
  longa('O que ele já tentou antes e não funcionou? Por quê?', '', true);
  longa('Para quem o produto NÃO é?', 'Quem você não quer como cliente?');
  longa('Quais palavras e expressões seu público usa?', 'Frases que ele fala, gírias, termos técnicos, como descreve o próprio problema.');

  // 6. Objeções
  secao('6. Objeções', 'Por que alguém deixaria de comprar?');
  caixas('Quais objeções você mais ouve?',
    ['Está caro / não tenho dinheiro', 'Não tenho tempo', 'Não sei se funciona para mim', 'Já tentei e não deu certo',
     'Não conheço você / falta de confiança', 'Vou pensar / deixar para depois', 'Preciso falar com cônjuge / sócio'],
    '', true, true);
  longa('Como você responde a essas objeções?', 'Escreva os argumentos que você normalmente usa.');

  // 7. Provas
  secao('7. Provas e autoridade', 'Elementos que geram confiança.');
  longa('Conte sua história / do especialista', 'Trajetória, formação, conquistas, o que te levou a criar esse produto.', true);
  longa('Números de autoridade', 'Alunos/clientes atendidos, anos de mercado, faturamento, prêmios, mídia...');
  escolha('Você tem depoimentos de clientes?',
    ['Sim, em vídeo', 'Sim, em texto / print', 'Sim, em vídeo e texto', 'Ainda não'], '', true);
  longa('Descreva 2 ou 3 casos de sucesso', 'Nome (ou iniciais), situação antes, resultado alcançado e em quanto tempo.');
  curta('Link para pasta com depoimentos, fotos e materiais', 'Google Drive, Dropbox etc.');

  // 8. Oferta
  secao('8. Oferta, preço e garantia');
  curta('Preço cheio (de)', 'Ex.: R$ 1.997', true);
  curta('Preço promocional (por)', 'Ex.: R$ 997');
  curta('Condições de pagamento', 'Ex.: 12x de R$ 97,00 / Pix com desconto', true);
  longa('Bônus oferecidos', 'Nome de cada bônus, o que é e quanto vale.');
  curta('Garantia', 'Ex.: 7 dias incondicional, 30 dias condicional...', true);
  longa('Existe escassez ou urgência real?', 'Vagas limitadas, prazo de carrinho, aumento de preço, turma fechada...');
  curta('Plataforma de checkout', 'Hotmart, Kiwify, Eduzz, Stripe, outra...');
  curta('Link do checkout (se já existir)');

  // 9. Mercado
  secao('9. Mercado e concorrência');
  longa('Quem são seus principais concorrentes?', 'Nomes, links ou perfis.');
  longa('Por que o cliente deve escolher você e não eles?', '', true);

  // 10. Identidade e referências
  secao('10. Identidade visual e referências');
  escolha('Você já tem identidade visual definida?',
    ['Sim, tenho manual da marca', 'Tenho logo e cores', 'Não tenho'], '', true);
  curta('Link para logo, fontes e manual da marca');
  caixas('Tom de voz desejado',
    ['Próximo e informal', 'Profissional e sério', 'Inspirador / motivacional', 'Direto e agressivo', 'Técnico / educativo', 'Divertido / bem-humorado'],
    '', true, true);
  longa('Páginas de vendas que você admira (links)', 'E o que você gosta em cada uma.');
  longa('O que você NÃO quer de jeito nenhum na página?');

  // 11. Finalização
  secao('11. Finalização');
  curta('Prazo desejado para a página ficar pronta');
  escolha('Para onde virá o tráfego da página?',
    ['Anúncios pagos (Meta/Google)', 'Orgânico (Instagram, YouTube...)', 'Lista de e-mail / WhatsApp', 'Lançamento', 'Vários canais'],
    '', false, true);
  longa('Algo mais que devemos saber?');

  Logger.log('Formulário criado!');
  Logger.log('Link para EDITAR: ' + form.getEditUrl());
  Logger.log('Link para ENVIAR ao cliente: ' + form.getPublishedUrl());
}
