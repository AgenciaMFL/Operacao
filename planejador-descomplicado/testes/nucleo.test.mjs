import test from 'node:test'; import eq from 'node:assert/strict'; import { createRequire } from 'node:module';
import { interpretar } from '../supabase/functions/cakto-webhook/regras.mjs';
const N = createRequire(import.meta.url)('../app/nucleo.js');
const le = t => { const i = N.lerIngrediente(t); return [i.nome, i.qtd, i.un]; };
test('lê ingredientes digitados', () => {
  for (const [t, r] of [['500 g de frango', ['Frango', 500, 'g']], ['500g frango', ['Frango', 500, 'g']], ['frango 500g', ['Frango', 500, 'g']], ['2 cebolas', ['Cebolas', 2, '']], ['1,5 kg de batata', ['Batata', 1.5, 'kg']],
    ['2 latas de atum', ['Atum', 2, 'lata']], ['1 L de leite', ['Leite', 1, 'l']], ['3 limões', ['Limões', 3, '']], ['1/2 xícara de açúcar', ['Açúcar', .5, 'xicara']], ['½ abóbora', ['Abóbora', .5, '']], ['1 colher de sopa de azeite', ['Azeite', 1, 'sopa']],
    ['1.500 g de carne', ['Carne', 1500, 'g']], ['pão de queijo', ['Pão de queijo', null, '']], ['1 dúzia de ovos', ['Ovos', 1, 'duzia']], ['2 maçãs', ['Maçãs', 2, '']], ['1 maço de couve', ['Couve', 1, 'maco']]]) eq.deepEqual(le(t), r, t);
  eq.deepEqual(N.lerVarios('1,5 kg de batata, alho; sal\nfeijão').map(i => i.nome), ['Batata', 'Alho', 'Sal', 'Feijão']);
});
test('campo de quantidade', () => {
  for (const [t, q] of [['500 g', [500, 'g']], ['2 un.', [2, 'un']], ['3', [3, '']], ['1,5kg', [1.5, 'kg']], ['pacote', [1, 'pacote']], ['', [null, '']], ['1/2 xícara', [.5, 'xicara']]]) eq.deepEqual(Object.values(N.lerQtd(t)), q, t);
  eq.equal(N.lerQtd('muito'), null); eq.equal(N.lerQtd('0'), null);
});
test('categorias', () => {
  for (const [n, c] of Object.entries({ Cebolas: 'Hortifruti', 'Peito de frango': 'Proteínas', Ovos: 'Proteínas', 'Leite condensado': 'Mercearia', Leite: 'Laticínios', 'Molho de tomate': 'Mercearia', Tomates: 'Hortifruti', 'Pão de queijo': 'Mercearia', 'Brócolis congelado': 'Congelados', Detergente: 'Outros', Limões: 'Hortifruti', Maçãs: 'Hortifruti', 'Queijo parmesão': 'Laticínios', Pães: 'Mercearia', 'Carne moída': 'Proteínas', Brócolis: 'Hortifruti', Feijões: 'Mercearia', Legumes: 'Hortifruti', 'Pimenta-do-reino': 'Mercearia', Macarrão: 'Mercearia', Arroz: 'Mercearia', 'Hambúrguer': 'Congelados' })) eq.equal(N.categoria(n), c, n);
});
test('soma só unidades compatíveis', () => {
  eq.deepEqual(N.somar({ qtd: 500, un: 'g' }, { qtd: .75, un: 'kg' }), { qtd: 1.25, un: 'kg' });
  eq.deepEqual(N.somar({ qtd: 1, un: 'duzia' }, { qtd: 2, un: '' }), { qtd: 14, un: 'un' });
  eq.equal(N.compativeis({ qtd: 1, un: 'kg' }, { qtd: 1, un: 'pacote' }), false); eq.equal(N.compativeis({ qtd: 1, un: 'g' }, { qtd: 1, un: 'ml' }), false);
});
test('semana começa na segunda e atravessa o ano', () => {
  eq.equal(N.segunda(new Date(2027, 0, 3)), '2026-12-28'); eq.equal(N.segunda(new Date(2026, 11, 28)), '2026-12-28'); eq.equal(N.periodoNum('2026-12-28'), '28/12 a 03/01');
});
test('mesclagem: edição mais recente vence, remoção não ressuscita, ordem não importa', () => {
  const a = { refeicoes: { 1: { id: '1', nome: 'a', u: 1 }, 2: { id: '2', x: 1, u: 9 } }, itens: {} }, b = { refeicoes: { 1: { id: '1', nome: 'b', u: 2 }, 2: { id: '2', nome: 'z', u: 5 } }, itens: { 3: { id: '3', u: 1 } } };
  const m = N.mesclar(a, b); eq.equal(m.refeicoes[1].nome, 'b'); eq.equal(m.refeicoes[2].x, 1); eq.equal(N.canon(m), N.canon(N.mesclar(b, a)));
});
test('texto da lista só com itens a comprar', () => {
  const t = N.textoLista('2026-12-28', [{ nome: 'Leite', qtd: 2, un: 'l', cat: 'Laticínios', st: 'comprar' }, { nome: 'Alho', qtd: null, cat: 'Hortifruti', st: 'comprar' }, { nome: 'Sal', qtd: null, cat: 'Mercearia', st: 'comprado' }]);
  eq.equal(t, '*Lista de compras* (28/12 a 03/01)\n\n*Hortifruti*\n• Alho\n\n*Laticínios*\n• Leite (2 L)');
});
test('webhook da Cakto', () => {
  const c = { segredo: 's3', produtos: ['P17'] }, b = (event, x = {}, secret = 's3') => ({ secret, event, data: { id: 'o1', customer: { email: ' Ana@X.com ' }, product: { id: 'P17' }, ...x } });
  eq.deepEqual(interpretar(b('purchase_approved'), c).gravar, { p_pedido: 'o1', p_email: 'ana@x.com', p_produto: 'P17', p_evento: 'purchase_approved', p_status: 'aprovada' });
  eq.equal(interpretar(b('refund'), c).gravar.p_status, 'cancelada'); eq.equal(interpretar(b('purchase_approved', {}, 'x'), c).http, 401); eq.equal(interpretar({}, c).http, 401);
  eq.equal(interpretar(b('purchase_approved', { product: { id: 'P37' } }), c).gravar, undefined); eq.equal(interpretar(b('pix_gerado'), c).gravar, undefined);
  eq.equal(interpretar(b('purchase_approved'), { segredo: '', produtos: ['P17'] }).http, 500);
});
