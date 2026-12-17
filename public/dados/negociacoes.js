/*
 * Painel de negociações · dados da central da B2Brazil
 *
 * Este é o único arquivo que precisa mudar para a seção "Quem está pedindo
 * cotação agora" ficar em dia. O site lê ele e reescreve os números, a barra,
 * a lista de países, a data e os pedidos. O HTML da seção guarda a última
 * versão conhecida, que é o que aparece para quem está sem JavaScript e para
 * os robôs de busca.
 *
 * Campos:
 *   data     — quando os dados foram lidos da B2Brazil (AAAA-MM-DD).
 *   numeros  — ativas (= novas + negociando), novas, negociando, concluidas e inativas.
 *   pedidos  — do mais novo para o mais antigo. pais, sigla (2 letras), assunto,
 *              detalhe (opcional), data (AAAA-MM-DD) e tags (para os filtros).
 *
 * Nada aqui é inventado: cada linha sai de um pedido que chegou de verdade.
 * O nome e o contato de quem pede não entram neste arquivo.
 */
window.NEGOCIACOES = {
  data: '2026-12-17',
  numeros: { ativas: 622, novas: 558, negociando: 64, concluidas: 4, inativas: 2 },
  pedidos: [
    { pais: 'Itália', sigla: 'IT', assunto: 'Cotação de soja e milho', detalhe: '25 t de milho e 25 t de soja', data: '2026-12-17', tags: 'soja milho' },
    { pais: 'Brasil', sigla: 'BR', assunto: 'Cotação de soja GMO', data: '2026-12-16', tags: 'soja' },
    { pais: 'Brasil', sigla: 'BR', assunto: 'Cotação de soja GMO grau 2 e não GMO', data: '2026-12-10', tags: 'soja' },
    { pais: 'Taiwan', sigla: 'TW', assunto: 'Solicitação de cotação', data: '2026-12-09', tags: '' },
    { pais: 'Brasil', sigla: 'BR', assunto: 'Milho branco para consumo humano', data: '2026-12-05', tags: 'milho' }
  ]
};
