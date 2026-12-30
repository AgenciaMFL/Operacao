// Fluxo completo no Chromium (celular e desktop) + versão paga contra um servidor simulado.
// Uso: node testes/navegador.cjs [pasta-para-capturas]
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), eq = require('assert/strict');
const raiz = path.join(__dirname, '../app'), fotos = process.argv[2];
const tipos = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png' };
const srv = http.createServer((q, r) => { const f = path.join(raiz, q.url === '/' ? 'index.html' : q.url.split('?')[0]); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'Content-Type': tipos[f.split('.').pop()] || 'application/octet-stream' }); r.end(d); }); });
let erros = [];
const vigia = p => { p.setDefaultTimeout(8000); p.on('pageerror', e => erros.push(e.message)); return p; };
const foto = (p, n, o) => fotos && p.screenshot({ path: `${fotos}/${n}.png`, ...o });
const semTransbordo = async (p, n) => eq.equal(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 0, true, 'rolagem lateral: ' + n);
const botao = (p, n, exact = false) => p.getByRole('button', { name: n, exact });

async function fluxo(b, url, opc, n) {
  const cel = n !== 'desktop', c = await b.newContext({ ...opc, locale: 'pt-BR', permissions: ['clipboard-read', 'clipboard-write'] }), p = vigia(await c.newPage());
  const R = cel ? '.ref:not(.nada)' : '.cel:not(.nova)', aba = t => cel ? p.locator('.abas').getByText(t).click() : null;
  const op = nome => cel ? botao(p, 'Opções de ' + nome) : p.locator('.cel button', { hasText: nome });
  await p.goto(url); await foto(p, n + '-1-inicio'); await semTransbordo(p, 'inicio');
  eq.match(await p.locator('#aviso').textContent(), /só neste aparelho/);
  // refeição + ingredientes
  await botao(p, 'Adicionar refeição', true).click();
  await p.selectOption('#m-dia', '1'); await p.selectOption('#m-tipo', 'jantar');
  await p.fill('#m-nome', 'Frango com legumes'); await p.fill('#g-n0', '500 g de frango, 2 cenouras'); await botao(p, 'Adicionar ingrediente').click();
  await p.fill('#g-n1', 'Leite'); await p.fill('#g-q1', 'muito'); await p.click('#m-salvar'); await p.getByText('Quantidade não reconhecida').waitFor(); await p.fill('#g-q1', '1 L');
  await foto(p, n + '-2-refeicao'); await p.click('#m-salvar');
  await p.locator(R).getByText('Frango com legumes').waitFor(); await semTransbordo(p, 'semana');
  // atalho
  await botao(p, 'Adicionar refeição', true).click(); await p.selectOption('#m-dia', '4'); await p.locator('dialog').getByText('Comer fora').click(); await p.locator(R).getByText('Comer fora').waitFor();
  if (cel) await p.locator('.dias button').nth(1).click();
  // repetir somando, mover, desfazer
  await op('Frango').first().click(); await p.getByText('Repetir em outro dia').click(); await p.locator('#f-dia').getByText('Quinta').click(); await botao(p, 'Repetir', true).click();
  if (cel) await p.locator('.dias button').nth(3).click();
  await op('Frango').last().click(); await p.getByText('Mover para outro dia').click(); await p.locator('#f-dia').getByText('Sábado').click(); await p.locator('dialog').getByRole('button', { name: 'Mover', exact: true }).click();
  await p.locator('#toast').getByText('Desfazer').click();
  const estado = () => p.evaluate(() => { const d = JSON.parse(localStorage.getItem('pd:dados:demo')).semanas, o = {}; for (const k in d) o[k] = { r: Nucleo.vivos(d[k].refeicoes).map(r => `${r.dia}${r.tipo} ${r.nome}`).sort(), i: Nucleo.vivos(d[k].itens).map(i => `${i.nome}|${Nucleo.fmtQtd(i)}|${i.cat}|${i.st}`).sort() }; return o; });
  const sem = await p.evaluate(() => Nucleo.segunda()); let e = (await estado())[sem];
  eq.deepEqual(e.r, ['1jantar Frango com legumes', '3jantar Frango com legumes', '4jantar Comer fora']);
  eq.deepEqual(e.i, ['Cenouras|4 un.|Hortifruti|comprar', 'Frango|1 kg|Proteínas|comprar', 'Leite|2 L|Laticínios|comprar']);
  // lista: juntar, separar, unidade incompatível
  await aba('Compras');
  const add = async t => { await p.waitForFunction(() => !document.getElementById('r-nome').value && !document.querySelector('dialog[open]')); await p.fill('#r-nome', t); await p.keyboard.press('Enter'); };
  await add('500 g de frango'); await p.getByText('1 kg na lista + 500 g = 1,5 kg').waitFor(); await foto(p, n + '-3-juntar'); await botao(p, 'Continuar').click();
  await add('1 pacote de frango'); await p.locator('.item', { hasText: '1 pacote' }).waitFor();
  await add('1 cenoura'); await p.locator('#j0').uncheck(); await botao(p, 'Continuar').click();
  await add('sal'); await add('<img src=x onerror=alert(1)>'); await p.locator('.item', { hasText: '<img' }).waitFor();
  await botao(p, 'Opções de Sal').click(); await p.locator('#e-cat').getByText('Outros').click();
  await botao(p, 'Opções de Sal').click(); await botao(p, 'Já tenho em casa').click();
  await botao(p, 'Marcar Leite como comprado').click(); await botao(p, 'Comprado', true).click(); await p.locator('.comprado', { hasText: 'Leite' }).waitFor();
  await botao(p, 'Voltar Leite para a comprar').click(); await botao(p, 'A comprar', true).click(); await botao(p, 'Marcar Leite como comprado').click();
  await semTransbordo(p, 'lista'); await foto(p, n + '-4-lista', { fullPage: true });
  e = (await estado())[sem];
  eq.deepEqual(e.i, ['<img src=x onerror=alert(1)>||Outros|comprar', 'Cenouras|4 un.|Hortifruti|comprar', 'Cenoura|1 un.|Hortifruti|comprar', 'Frango|1 pacote|Proteínas|comprar', 'Frango|1,5 kg|Proteínas|comprar', 'Leite|2 L|Laticínios|comprado', 'Sal||Outros|tenho']);
  await botao(p, 'Copiar lista').click(); await p.getByText('Lista copiada').waitFor();
  const txt = await p.evaluate(() => navigator.clipboard.readText()); eq.match(txt, /\*Proteínas\*\n• Frango \(1/); eq.doesNotMatch(txt, /Leite|Sal/);
  // semana, recarregar, exemplo
  await aba('Planejador'); await botao(p, 'Próxima semana').click(); eq.equal(await p.locator(R).count(), 0);
  await botao(p, 'Adicionar refeição', true).click(); await p.fill('#m-nome', 'Sopa'); await p.click('#m-salvar'); await p.locator(R).getByText('Sopa').waitFor();
  await botao(p, cel ? 'Voltar para a semana atual' : 'Hoje', !cel).click(); const antes = await estado();
  await p.reload(); eq.deepEqual(await estado(), antes); if (cel) await p.locator('.dias button').nth(1).click(); await p.locator(R).getByText('Frango com legumes').first().waitFor();
  await botao(p, 'Ver semana de exemplo').click(); await p.getByText('nada aqui entra').waitFor(); await p.waitForFunction(() => [...document.querySelectorAll('.foto:not(.sem)')].every(i => i.complete && i.naturalWidth)); await foto(p, n + '-5-exemplo', { fullPage: !cel });
  await aba('Compras'); await botao(p, 'como comprado').first().click(); await aba('Planejador'); await botao(p, 'Voltar para a minha semana').click(); eq.deepEqual(await estado(), antes);
  if (!cel) { await p.locator('.seg').getByText('Dia', { exact: true }).click(); await p.locator('.dias button').nth(1).click(); await foto(p, n + '-7-dia'); await p.locator('.seg').getByText('Semana', { exact: true }).click(); await p.locator('.abas').getByText('Compras').click(); eq.equal(await p.locator('#painel-semana').isVisible(), false); await p.locator('.abas').getByText('Planejador').click(); }
  // remover com ingredientes ligados, cancelar descarte
  await botao(p, 'Adicionar refeição', true).click(); await p.fill('#m-nome', 'x'); await p.keyboard.press('Escape'); await p.getByText('Descartar o que').waitFor(); await botao(p, 'Continuar editando').click(); await p.keyboard.press('Escape'); await botao(p, 'Descartar', true).click();
  // folha e PDF
  await botao(p, 'Imprimir ou salvar PDF').click(); await semTransbordo(p, 'folha'); await foto(p, n + '-6-folha', { fullPage: true });
  const paginas = b => (b.toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length;
  eq.equal(paginas(await p.pdf({ preferCSSPageSize: true, printBackground: true, path: fotos && `${fotos}/${n}-imp.pdf` })), 1, 'impressão em 1 página');
  const [dl] = await Promise.all([p.waitForEvent('download'), botao(p, 'Baixar PDF').click()]), arq = await dl.path(); eq.equal(paginas(fs.readFileSync(arq)), 1, 'PDF em 1 página'); if (fotos) fs.copyFileSync(arq, `${fotos}/${n}.pdf`);
  await botao(p, 'Voltar', true).click();
  await c.close(); console.log('ok', n);
}

async function catalogo(b, url) {
  const p = vigia(await b.newPage());
  await p.route('**/catalogo.js', r => r.fulfill({ contentType: 'text/javascript', body: `window.CATALOGO=[{nome:'Receita de teste',pagina:7,ingredientes:[{nome:'Abobrinha',quantidade:2,unidade:'unidades'},{nome:'Molho',quantidade:'1/2',unidade:'xícara',categoria:'Outros'}]}]` }));
  await p.goto(url); await botao(p, 'Adicionar refeição', true).click(); await p.getByText('Escolher receita do e-book').click(); await p.fill('#c-busca', 'TÉSTE'); await p.locator('#c-res button').click(); await p.click('#m-salvar');
  await p.locator('.item', { hasText: 'Abobrinha' }).waitFor({ state: 'attached' });
  eq.deepEqual(await p.evaluate(() => Object.values(Object.values(JSON.parse(localStorage['pd:dados:demo']).semanas)[0].itens).map(i => [i.nome, i.qtd, i.un, i.cat])), [['Abobrinha', 2, 'un', 'Hortifruti'], ['Molho', .5, 'xicara', 'Outros']]); console.log('ok catálogo');
}

async function paga(b, url) { // servidor simulado: NÃO é o Supabase real
  const base = {}; let compra = true, rede = true;
  const abrir = async () => {
    const c = await b.newContext({ viewport: { width: 1280, height: 800 } }), p = vigia(await c.newPage());
    await p.route('**/config.js', r => r.fulfill({ contentType: 'text/javascript', body: `window.CONFIG={supabaseUrl:'https://falso.supabase.co',supabaseKey:'k'}` }));
    await p.route('https://falso.supabase.co/**', async r => {
      const q = r.request(), u = q.url(), h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }, j = (x, s = 200) => r.fulfill({ status: s, headers: h, json: x });
      if (!rede) return r.abort(); if (q.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: h });
      if (u.includes('/otp')) return j({}); if (u.includes('/verify')) return q.postDataJSON().token === '123456' ? j({ access_token: 't', refresh_token: 'r', expires_in: 3600, user: { id: 'u1', email: q.postDataJSON().email } }) : j({ msg: 'x' }, 403);
      if (u.includes('/logout')) return j({}); if (u.includes('tem_acesso')) return j(compra);
      if (q.method() === 'GET') return j(compra ? Object.entries(base).map(([semana, dados]) => ({ semana, dados })) : []);
      if (!compra) return j({}, 403); for (const l of q.postDataJSON()) base[l.semana] = l.dados; return j(null, 201);
    });
    await p.goto(url); return p;
  };
  const entrar = async p => { await p.fill('#l-email', 'ana@x.com'); await botao(p, 'Receber código').click(); await p.fill('#l-cod', '000000'); await botao(p, 'Entrar', true).click(); await p.getByText('Código inválido').waitFor(); await p.fill('#l-cod', '123456'); await botao(p, 'Entrar', true).click(); };
  compra = false; const s = await abrir(); eq.equal(await s.locator('#app').isVisible(), false); await entrar(s); await s.getByText('Compra não encontrada').waitFor(); eq.equal(await s.locator('#app').isVisible(), false);
  compra = true; await botao(s, 'Verificar de novo').click(); await s.locator('#rapido').waitFor();
  const add = async (p, t) => { await p.fill('#r-nome', t); await p.keyboard.press('Enter'); await p.locator('.item', { hasText: new RegExp(t, 'i') }).waitFor(); };
  await add(s, 'arroz'); await s.getByText('Salvo e sincronizado').waitFor(); await s.waitForTimeout(1800);
  const d = await abrir(); await entrar(d); await d.locator('.item', { hasText: 'Arroz' }).waitFor();
  rede = false; await add(s, 'feijão'); await s.reload(); await s.locator('.item', { hasText: 'Feijão' }).waitFor(); // offline segue funcionando
  rede = true; await botao(d, 'Marcar Arroz').click(); await d.waitForTimeout(2000); await s.reload(); await botao(s, 'Comprado', true).click(); await s.locator('.comprado', { hasText: 'Arroz' }).waitFor(); await s.waitForTimeout(1500);
  await d.reload(); await d.locator('.item', { hasText: 'Feijão' }).waitFor();
  compra = false; await d.reload(); await d.getByText('Compra não encontrada').waitFor(); compra = true;
  await botao(s, 'Sair').click(); await s.getByText('Entre no seu planejador').waitFor(); eq.equal(await s.evaluate(() => localStorage.length), 0); console.log('ok versão paga (simulada)');
}

(async () => {
  await new Promise(r => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/`, b = await chromium.launch();
  try {
    const r = await Promise.allSettled([fluxo(b, url, devices['iPhone 13'], 'celular'), fluxo(b, url, { viewport: { width: 360, height: 640 }, hasTouch: true }, 'celular-pequeno'), fluxo(b, url, { viewport: { width: 1440, height: 860 } }, 'desktop'), catalogo(b, url), paga(b, url)]);
    const f = r.filter(x => x.status === 'rejected'); if (f.length) throw new AggregateError(f.map(x => x.reason));
    eq.deepEqual(erros, []); console.log('TUDO OK');
  } catch (e) { console.error(e, erros); process.exitCode = 1; } finally { await b.close(); srv.close(); }
})();
