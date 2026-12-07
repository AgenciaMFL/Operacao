/**
 * Briefing – Página de Vendas
 * Cria automaticamente um Google Forms com as perguntas do briefing.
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
    'Este briefing é a base da sua página de vendas. Quanto mais detalhes, melhor será a copy.\n' +
    'Capriche principalmente na promessa: ela vira o título (headline) da página.'
  );
  form.setCollectEmail(true);
  form.setAllowResponseEdits(true);
  form.setConfirmationMessage(
    'Obrigado! Recebemos seu briefing. Nossa equipe vai analisar e entrar em contato caso precise de algo a mais.'
  );

  var perguntas = [
    {
      titulo: 'Qual é a oferta (produto/serviço) que a página vai vender?',
      ajuda: 'Nome do produto/serviço, formato e o que exatamente o cliente recebe.',
      obrigatoria: true
    },
    {
      titulo: 'Qual a principal promessa/transformação que o lead vai obter?',
      ajuda: 'Isso vira o título/headline da página. Seja específico: use números e prazos sempre que possível.',
      obrigatoria: true
    },
    {
      titulo: 'Qual é a principal dor, problema ou desejo do lead que o produto resolve?',
      ajuda: 'Como o lead se sente hoje? O que o incomoda ou o que ele sonha conquistar?',
      obrigatoria: true
    },
    {
      titulo: 'Quais os principais benefícios (não apenas características) que devem ser destacados?',
      ajuda: 'Benefício é o que muda na vida do cliente. Ex.: em vez de "10 aulas", "aprenda a fechar vendas sozinho".',
      obrigatoria: true
    },
    {
      titulo: 'Por que o lead deveria escolher esse produto e não o de um concorrente?',
      ajuda: 'Diferenciais, método próprio, experiência, resultados, atendimento...',
      obrigatoria: true
    },
    {
      titulo: 'Existe alguma garantia (devolução do dinheiro, teste grátis, etc.) que possa ser oferecida?',
      ajuda: 'Descreva o tipo e o prazo da garantia. Se não houver, escreva "não".',
      obrigatoria: true
    },
    {
      titulo: 'Há bônus, condições especiais ou descontos que devem aparecer na página?',
      ajuda: 'Bônus, preço "de/por", parcelamento, cupons, condições para pagamento à vista...',
      obrigatoria: false
    },
    {
      titulo: 'Existe algum motivo de urgência ou escassez (vagas limitadas, prazo, estoque) para incentivar a decisão?',
      ajuda: 'Só cite motivos reais: datas de encerramento, número de vagas, aumento de preço...',
      obrigatoria: false
    },
    {
      titulo: 'Existem sites de concorrentes ou referências visuais que vocês admiram? (pode colar links)',
      ajuda: 'Cole os links e, se quiser, diga o que gosta em cada um.',
      obrigatoria: false
    }
  ];

  perguntas.forEach(function (p) {
    form.addParagraphTextItem()
      .setTitle(p.titulo)
      .setHelpText(p.ajuda)
      .setRequired(p.obrigatoria);
  });

  Logger.log('Formulário criado!');
  Logger.log('Link para EDITAR: ' + form.getEditUrl());
  Logger.log('Link para ENVIAR ao cliente: ' + form.getPublishedUrl());
}
