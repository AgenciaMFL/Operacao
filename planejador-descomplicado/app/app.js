{
const N = Nucleo, $ = id => document.getElementById(id), CAT = window.CATALOGO || [], CFG = window.CONFIG || {};
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const ic = n => `<svg aria-hidden="true"><use href="#i-${n}"/></svg>`;
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const largo = matchMedia('(min-width:1000px)');
const naPrevia = () => !!window.claude?.use; // dentro da prévia do Claude a impressão do navegador é bloqueada
const ATALHOS = ['Comer fora', 'Reaproveitar sobras', 'Pedir delivery'];
const copia = o => JSON.parse(JSON.stringify(o));

/* ================= estado e gravação ================= */
let dados = { semanas: {} }, exemplo = null, semanaAntes = null;
let sem = N.segunda(), dia = N.diaSemana(), aba = 'semana', catAberta = null;
let hojeVisto = N.chave(new Date());
const chaveLocal = () => Nuvem.ativa ? 'pd:dados:' + Nuvem.sessao.id : 'pd:dados:demo';

const lerLocal = () => { try { const d = JSON.parse(localStorage.getItem(chaveLocal())); return d && d.semanas ? d : { semanas: {} }; } catch { return { semanas: {} }; } };
let tSalvo, falhou = false;
function status(t, fixo) {
  clearTimeout(tSalvo); $('salvo').textContent = t; $('salvo').style.opacity = 1;
  if (!fixo) tSalvo = setTimeout(() => $('salvo').style.opacity = 0, 2200);
}
function unir(sems) { for (const k in sems) dados.semanas[k] = N.mesclar(dados.semanas[k], sems[k]); }
function salvar() {
  if (exemplo) return status('Exemplo: não é salvo');
  try {
    unir(lerLocal().semanas); // outra aba do navegador pode ter gravado algo
    localStorage.setItem(chaveLocal(), JSON.stringify(dados)); falhou = false;
    status(Nuvem.ativa ? 'Salvo no aparelho' : 'Salvo');
  } catch { falhou = true; status('Não foi possível salvar', true); aviso(); }
  if (Nuvem.ativa) agendarSync(1200);
}
const fonte = () => exemplo || dados;
const semana = () => fonte().semanas[sem] || N.vazia();
const refeicoes = () => N.vivos(semana().refeicoes), itens = () => N.vivos(semana().itens);
const refeicao = id => semana().refeicoes[id], item = id => semana().itens[id];
function por(grupo, ...es) {
  const s = fonte().semanas[sem] ||= N.vazia();
  // O relógio nunca anda para trás em relação ao registro que está sendo alterado.
  for (const e of es) s[grupo][e.id] = { ...e, u: Math.max(Date.now(), (s[grupo][e.id]?.u || 0) + 1) };
}
const tirar = (g, e) => por(g, { id: e.id, x: 1 });

// Executa a mudança, salva, redesenha e oferece "Desfazer".
function mudar(fn, msg) {
  const k = sem, alvo = fonte(), antes = copia(semana()); fn(); salvar(); desenhar();
  if (msg) toast(msg, () => {
    const agora = alvo.semanas[k] || N.vazia();
    for (const g of ['refeicoes', 'itens']) for (const id of Object.keys(agora[g])) {
      const a = antes[g][id];
      if (!a || a.u !== agora[g][id].u) agora[g][id] = { ...(a || { id, x: 1 }), u: Math.max(Date.now(), agora[g][id].u + 1) };
    }
    salvar(); desenhar();
  });
}
let tToast;
function toast(msg, desfazer) {
  const t = $('toast'); clearTimeout(tToast);
  t.innerHTML = `<span>${esc(msg)}</span>${desfazer ? '<button>Desfazer</button>' : ''}`;
  const fecha = () => { try { t.hidePopover(); } catch { } };
  if (desfazer) t.lastChild.onclick = () => { fecha(); desfazer(); };
  try { t.hidePopover(); } catch { }
  try { t.showPopover(); } catch { }
  tToast = setTimeout(fecha, desfazer ? 6000 : 3200);
}

/* ================= lista: adicionar e juntar ================= */
function catDe(nome) { // respeita a última correção feita para o mesmo item
  const n = N.normal(nome); let m = null;
  for (const s of Object.values(fonte().semanas)) for (const i of N.vivos(s.itens)) if (N.normal(i.nome) === n && (!m || i.u > m.u)) m = i;
  return m ? m.cat : N.categoria(nome);
}
const gemeo = (n, lista) => lista.find(i => i.st === 'comprar' && N.normal(i.nome) === N.normal(n.nome) && N.compativeis(i, n));
// novos: [{nome,qtd,un,cat}]; origem: id da refeição ou 'avulso'; modo: 'perguntar' | 'juntar'
async function adicionar(novos, origem, modo = 'perguntar') {
  // Repetidos dentro da própria digitação entram já somados.
  const unicos = [];
  for (const n of novos) {
    const r = unicos.find(o => N.normal(o.nome) === N.normal(n.nome) && N.compativeis(o, n));
    r ? Object.assign(r, N.somar(r, n)) : unicos.push({ ...n, cat: n.cat || catDe(n.nome) });
  }
  const pares = unicos.map(n => ({ n, a: gemeo(n, itens()) })), dup = pares.filter(p => p.a);
  let juntar = new Set(dup);
  if (dup.length && modo === 'perguntar') {
    const r = await perguntar(`<h2>${dup.length > 1 ? 'Estes itens já estão na lista' : 'Este item já está na lista'}</h2>
      ${dup.map((p, i) => `<label class="marca-ok"><input type="checkbox" id="j${i}" checked><span>Juntar ${esc(p.n.nome.toLowerCase())}
        <small>${esc(N.fmtQtd(p.a) || 'sem quantidade')} na lista + ${esc(N.fmtQtd(p.n) || 'sem quantidade')} = ${esc(N.fmtQtd(N.somar(p.a, p.n)) || 'um item só')}</small></span></label>`).join('')}
      <p>Desmarque para manter separado.</p>`, [['ok', 'Continuar', ''], ['', 'Cancelar', 'sec']],
      d => dup.filter((p, i) => d.querySelector('#j' + i).checked));
    if (!r) return false;
    juntar = new Set(r);
  }
  for (const p of pares) {
    if (juntar.has(p)) { const a = item(p.a.id); por('itens', { ...a, ...N.somar(a, p.n), src: [...new Set([...a.src, origem])] }); }
    else por('itens', { id: uid(), nome: p.n.nome, qtd: p.n.qtd ?? null, un: p.n.un || '', cat: p.n.cat, st: 'comprar', src: [origem] });
  }
  return true;
}
const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;

/* ================= desenho ================= */
const nomeTipo = t => N.TIPOS.find(x => x.id === t).nome;
const ordenar = l => l.sort((a, b) => a.ordem - b.ordem);
const noTipo = (d, t) => ordenar(refeicoes().filter(r => r.dia === d && r.tipo === t));
const cartao = r => `<div class="ref"><button class="nome" data-a="editar" data-id="${esc(r.id)}" data-k="e${esc(r.id)}">${esc(r.nome)}${exemplo ? '<small>exemplo</small>' : r.ing?.length && !largo.matches ? `<small>${plural(r.ing.length, 'ingrediente', 'ingredientes')}</small>` : ''}</button>
  <button class="ic" data-a="opcoes" data-id="${esc(r.id)}" data-k="o${esc(r.id)}" aria-label="Opções de ${esc(r.nome)}">${ic('pontos')}</button></div>`;

function desenhar() {
  if ($('app').hidden) return;
  const foco = document.activeElement?.dataset?.k, atual = N.segunda(), dif = Math.round((N.data(sem) - N.data(atual)) / 6048e5), hoje = N.diaSemana(), D = largo.matches;
  $('faixa').innerHTML = exemplo ? `<div class="ex"><p><b>Semana de exemplo.</b> Mexa à vontade: nada aqui entra no seu planejamento.</p><button class="btn" data-a="sairEx">Voltar para a minha semana</button></div>` : '';
  $('semana').innerHTML = `<button class="ic" data-a="sem" data-v="-1" data-k="s-" aria-label="Semana anterior" ${exemplo ? 'hidden' : ''}>${ic('esq')}</button>
    <div class="rot"><b>${{ '-1': 'Semana passada', 0: 'Esta semana', 1: 'Próxima semana' }[dif] || 'Semana'}</b><span>${N.periodo(sem)}</span></div>
    <button class="ic" data-a="sem" data-v="1" data-k="s+" aria-label="Próxima semana" ${exemplo ? 'hidden' : ''}>${ic('dir')}</button>
    ${dif && !exemplo ? '<button class="hoje" data-a="hoje">Voltar para hoje</button>' : ''}
    ${D ? `<button class="btn prim" data-a="nova">${ic('mais')}Adicionar refeição</button>` : ''}`;

  const nunca = !exemplo && !Object.values(dados.semanas).some(s => N.vivos(s.refeicoes).length || N.vivos(s.itens).length);
  const ini = nunca ? `<div class="ini"><b>Comece pelo que mais aperta</b><p>Planeje só as refeições que precisa resolver. Dois ou três jantares já ajudam.</p><button class="btn sec" data-a="verEx">Ver uma semana de exemplo</button></div>` : '';
  const pe = `<div class="rodape"><button class="btn sec" data-a="folha">${ic('imp')}Imprimir ou salvar PDF</button>${nunca || exemplo ? '' : '<button class="btn sec" data-a="verEx">Ver semana de exemplo</button>'}</div>`;
  $('painel-semana').innerHTML = ini + (D ? `<div class="grade"><div class="cb"></div>${N.TIPOS.map(t => `<div class="cb">${t.nome}</div>`).join('')}${N.DIAS.map((n, i) => {
    const h = !dif && i === hoje ? ' hj' : '';
    return `<div class="dd${h}">${n}<span>${N.curta(N.somaDias(sem, i))}${h ? ', hoje' : ''}</span></div>` + N.TIPOS.map(t => `<div class="cel${h}">${noTipo(i, t.id).map(cartao).join('')}<button class="add" data-a="nova" data-dia="${i}" data-tipo="${t.id}" data-k="a${i}${t.id}" aria-label="Adicionar ${t.nome.toLowerCase()} de ${n.toLowerCase()}">${ic('mais')}</button></div>`).join('');
  }).join('')}</div>` : `<div class="dias" role="group" aria-label="Dias da semana">${N.DIAS.map((n, i) => { const q = refeicoes().filter(r => r.dia === i).length; return `<button data-a="dia" data-v="${i}" data-k="d${i}" class="${!dif && i === hoje ? 'hj' : ''}" aria-pressed="${i === dia}" aria-label="${n}, ${N.curta(N.somaDias(sem, i))}, ${plural(q, 'refeição', 'refeições')}">${n.slice(0, 3)}<b>${N.data(N.somaDias(sem, i)).getDate()}</b><i style="--n:${Math.min(q, 4) * 6}px"></i></button>`; }).join('')}</div>
    <div class="dia-nome"><h2>${N.DIAS[dia]}</h2><span>${!dif && dia === hoje ? 'hoje, ' : ''}${N.curta(N.somaDias(sem, dia))}</span></div>
    ${N.TIPOS.map(t => `<div class="tipo"><button class="abre" data-a="nova" data-dia="${dia}" data-tipo="${t.id}" data-k="a${t.id}" aria-label="Adicionar ${t.nome.toLowerCase()}">${t.nome}<span>${ic('mais')}</span></button>${noTipo(dia, t.id).map(cartao).join('')}</div>`).join('')}`) + pe;

  desenharLista();
  for (const b of document.querySelectorAll('.abas button')) b.setAttribute('aria-pressed', b.dataset.v === aba);
  $('painel-semana').hidden = !D && aba !== 'semana'; $('painel-lista').hidden = !D && aba !== 'lista';
  if (foco) document.querySelector(`[data-k="${CSS.escape(foco)}"]`)?.focus({ preventScroll: true });
}

const fichasCat = (sel, a, id = '') => `<div class="fichas">${N.CATEGORIAS.map(c => `<button type="button" data-a="${a}" data-id="${esc(id)}" data-v="${c}" aria-pressed="${c === sel}">${c}</button>`).join('')}</div>`;
function linhaItem(i) {
  const c = i.st === 'comprar', de = i.src.map(s => refeicao(s)).filter(r => r && !r.x).map(r => r.nome), id = esc(i.id), nm = esc(i.nome);
  return `<li class="item ${esc(i.st)}"><div><button class="mk" data-a="marca" data-id="${id}" data-k="m${id}" aria-label="${c ? `Marcar ${nm} como comprado` : `Voltar ${nm} para a comprar`}"><span>${ic('ok')}</span></button>
    <button class="nome" data-a="item" data-id="${id}" data-k="i${id}">${nm}${N.fmtQtd(i) || de.length ? `<small>${esc([N.fmtQtd(i), c && de.length ? 'para ' + [...new Set(de)].join(', ') : ''].filter(Boolean).join(' · '))}</small>` : ''}</button>
    ${c ? `<button class="casa" data-a="tenho" data-id="${id}" aria-label="Já tenho ${nm} em casa"><em>Já </em>tenho</button><button class="ic" data-a="cat" data-id="${id}" data-k="c${id}" aria-expanded="${catAberta === i.id}" aria-label="Mudar categoria de ${nm}">${ic('tag')}</button>`
      : `<button class="casa" data-a="marca" data-id="${id}">Desfazer</button>`}</div>${c && catAberta === i.id ? fichasCat(i.cat, 'mudaCat', i.id) : ''}</li>`;
}
function desenharLista() {
  const L = itens(), a = L.filter(i => i.st === 'comprar'), t = L.filter(i => i.st === 'tenho'), f = L.filter(i => i.st === 'comprado');
  $('badge').textContent = a.length || '';
  $('conta').textContent = L.length ? (a.length ? `${plural(a.length, 'item', 'itens')} a comprar` : 'Tudo resolvido') : '';
  const total = a.length + f.length, bloco = (nome, l, extra) => l.length ? `<h3 class="sec-t">${nome} <span>${l.length}</span></h3>${extra || `<ul class="itens">${l.sort((x, y) => x.nome.localeCompare(y.nome, 'pt-BR')).map(linhaItem).join('')}</ul>`}` : '';
  $('lista').innerHTML = (!L.length ? `<div class="vazio"><b>Sua lista está vazia</b><p>Adicione um item acima ou inclua ingredientes ao anotar uma refeição.</p></div>` : '')
    + (f.length ? `<div class="prog" role="img" aria-label="${f.length} de ${total} comprados"><i style="width:${f.length / total * 100}%"></i></div>` : '')
    + bloco('A comprar', a, N.porCategoria(a).map(([c, l]) => `<h4 class="cat">${c}</h4><ul class="itens">${l.map(linhaItem).join('')}</ul>`).join(''))
    + (L.length && !a.length ? `<div class="vazio"><b>Nada a comprar</b><p>Todos os itens desta semana estão em casa ou no carrinho.</p></div>` : '')
    + bloco('Já tenho em casa', t) + bloco('Comprado', f)
    + (L.length ? `<div class="rodape">${largo.matches ? `<button class="btn" data-a="copiar" ${a.length ? '' : 'disabled'}>${ic('copia')}Copiar lista</button>` : `<button class="btn sec" data-a="folha">${ic('imp')}Imprimir ou salvar PDF</button>`}</div>` : '');
  const p = $('principal'), li = aba === 'lista';
  p.innerHTML = li ? `${ic('copia')}Copiar lista` : `${ic('mais')}Adicionar refeição`; p.dataset.a = li ? 'copiar' : 'nova'; p.disabled = li && !a.length;
}

/* ================= janelas ================= */
const D1 = $('dlg'), D2 = $('dlg2');
function abrir(html) { D1.innerHTML = `<div class="dlg">${html}</div>`; if (!D1.open) D1.showModal(); D1.scrollTop = 0; }
const cab = t => `<header><h2>${esc(t)}</h2><button type="button" class="ic" data-a="fechar" aria-label="Fechar">${ic('x')}</button></header>`;
function perguntar(html, botoes, colher = () => true) {
  return new Promise(ok => {
    D2.innerHTML = `<div class="dlg">${html}<div class="pe">${botoes.map(([v, t, c]) => `<button type="button" class="btn ${c}" data-r="${v}">${t}</button>`).join('')}</div></div>`;
    // Resolve na hora, sem esperar o evento "close": ele chega atrasado e poderia fechar a pergunta seguinte.
    const fim = r => { D2.onclick = D2.oncancel = D2.onmousedown = null; D2.close(); ok(r); };
    D2.onclick = e => { const b = e.target.closest('[data-r]'); if (b) fim(b.dataset.r === 'ok' ? colher(D2) : b.dataset.r || null); };
    D2.oncancel = e => { e.preventDefault(); fim(null); };
    D2.onmousedown = e => { if (e.target === D2) fim(null); };
    D2.showModal();
  });
}
const opUn = s => `<option value="">sem unidade</option>` + Object.entries(N.UNIDADES).map(([k, u]) => `<option value="${k}" ${k === s ? 'selected' : ''}>${u[0]}</option>`).join('');
const fichasTipo = (sel) => `<div class="fichas" id="f-tipo">${N.TIPOS.map(t => `<button type="button" data-a="ficha" data-v="${t.id}" aria-pressed="${t.id === sel}">${t.nome}</button>`).join('')}</div>`;
const fichasDia = (sel, multi) => `<div class="fichas" id="f-dia" ${multi ? 'data-multi' : ''}>${N.DIAS.map((n, i) => `<button type="button" data-a="ficha" data-v="${i}" aria-pressed="${i === sel}">${n}</button>`).join('')}</div>`;
const escolha = id => [...document.querySelectorAll(`#${id} [aria-pressed=true]`)].map(b => b.dataset.v);

/* ---------- refeição ---------- */
let ed = null; // rascunho aberto: {id, dia, novos:[]}
function janelaRefeicao(r, d, t) {
  ed = { id: r?.id || null, dia: d, novos: [] };
  const usados = [...new Set(Object.values(dados.semanas).flatMap(s => N.vivos(s.refeicoes)).map(x => x.nome))].slice(-60);
  abrir(`${cab(r ? 'Editar refeição' : 'Nova refeição')}<form id="f-ref" autocomplete="off" class="dlg" style="padding:0">
    <div><label class="campo" for="m-nome">O que vai ser?</label><input id="m-nome" list="usados" maxlength="120" placeholder="Ex.: Frango com legumes" value="${esc(r?.nome)}" enterkeyhint="done">
      <datalist id="usados">${usados.map(u => `<option value="${esc(u)}">`).join('')}</datalist>
      <p class="erro" id="m-erro" role="alert"></p>
      <div class="fichas" style="margin-top:8px">${ATALHOS.map(x => `<button type="button" data-a="atalho" data-v="${x}">${x}</button>`).join('')}</div></div>
    ${CAT.length ? `<button type="button" class="btn sec" data-a="catalogo">Escolher receita do e-book</button><div id="cat-lista" hidden></div>` : ''}
    ${r ? '' : `<div><h3>Dia</h3>${fichasDia(d)}</div>`}
    <div><h3>Refeição</h3>${fichasTipo(t)}</div>
    <div class="bloco"><h3>Adicionar ingredientes à lista</h3><p>Escreva um por vez ou separe por vírgula. Quantidade é opcional.</p>
      <input id="g-nome" maxlength="400" placeholder="Ex.: 500 g de frango, cebola" aria-label="Ingrediente" enterkeyhint="next">
      <div class="linha extra"><label>Quantidade<input id="g-qtd" inputmode="decimal" maxlength="9" placeholder="opcional"></label><label>Unidade<select id="g-un">${opUn()}</select></label></div>
      <button type="button" class="btn sec largo" data-a="ingMais" style="margin-top:8px">${ic('mais')}Incluir ingrediente</button>
      <ul class="ings" id="g-lista"></ul></div>
    <div class="pe"><button class="btn" id="m-salvar">Salvar refeição</button></div></form>`);
  desenharIngs(); if (!r && matchMedia('(pointer:fine)').matches) $('m-nome').focus();
}
function desenharIngs() {
  const ja = (ed.id && refeicao(ed.id)?.ing) || [];
  $('g-lista').innerHTML = ed.novos.map((g, i) => `<li><span>${esc(g.nome)} <small>${esc(N.fmtQtd(g))}</small></span><button type="button" class="ic" data-a="ingMenos" data-v="${i}" aria-label="Tirar ${esc(g.nome)}">${ic('x')}</button></li>`).join('')
    + ja.map(g => `<li><span>${esc(g.nome)} <small>${esc(N.fmtQtd(g))}</small></span><small>enviado à lista</small></li>`).join('');
  $('m-salvar').textContent = ed.novos.length ? `Salvar e enviar ${plural(ed.novos.length, 'ingrediente', 'ingredientes')}` : 'Salvar refeição';
}
// Lê nome + quantidade + unidade de um trio de campos. Devolve null se a quantidade for inválida.
function lerCampos(p) {
  const nome = $(p + '-nome').value.trim(), q = $(p + '-qtd').value.trim(), un = $(p + '-un').value;
  if (!nome) return [];
  const l = N.lerVarios(nome), qtd = N.numero(q);
  if (q && qtd == null) { $(p + '-qtd').focus(); toast('Use só números na quantidade, ex.: 1,5'); return null; }
  if (l.length === 1 && (q || un)) { if (q) l[0].qtd = qtd; if (un) l[0].un = un; if (l[0].un && l[0].qtd == null) l[0].qtd = 1; }
  return l;
}
function incluirIng() {
  const l = lerCampos('g'); if (!l) return false;
  ed.novos.push(...l); $('g-nome').value = $('g-qtd').value = $('g-un').value = '';
  desenharIngs(); return true;
}
let ocupado = false;
async function salvarRefeicao(nomeAtalho) {
  if (ocupado) return;
  if (nomeAtalho) $('m-nome').value = nomeAtalho;
  const nome = $('m-nome').value.trim();
  if (!nome) { $('m-erro').textContent = 'Escreva o nome da refeição.'; $('m-nome').focus(); return; }
  if (!incluirIng()) return;
  ocupado = true;
  try {
    const tipo = escolha('f-tipo')[0], d = ed.id ? refeicao(ed.id).dia : +escolha('f-dia')[0], id = ed.id || uid(), n = ed.novos;
    // Ingredientes primeiro: cancelar o aviso de repetidos volta ao formulário sem perder nada.
    if (n.length && !await adicionar(n, id)) return;
    const velha = ed.id ? refeicao(ed.id) : { id, ordem: Date.now(), ing: [] };
    por('refeicoes', { ...velha, nome, tipo, dia: d, ing: [...(velha.ing || []), ...n] });
    if (!ed.id) dia = d;
    D1.close(); salvar(); desenhar();
    toast(n.length ? `Refeição salva. ${plural(n.length, 'ingrediente foi', 'ingredientes foram')} para a lista.` : 'Refeição salva');
  } finally { ocupado = false; }
}
function desenharCatalogo(q = '') {
  const l = CAT.map((r, i) => [r, i]).filter(([r]) => N.semAcento(r.nome).includes(N.semAcento(q.trim()))).slice(0, 60);
  $('c-res').innerHTML = l.map(([r, i]) => `<button type="button" class="btn sec" style="justify-content:flex-start;text-align:left" data-a="receita" data-v="${i}"><span>${esc(r.nome)}${r.pagina ? `<br><small>página ${esc(r.pagina)}</small>` : ''}</span></button>`).join('') || '<p>Nenhuma receita com esse nome.</p>';
}

/* ---------- item ---------- */
function janelaItem(i) {
  ed = { item: i.id };
  abrir(`${cab('Editar item')}<form id="f-item" autocomplete="off" class="dlg" style="padding:0">
    <div><label class="campo" for="e-nome">Nome</label><input id="e-nome" maxlength="120" value="${esc(i.nome)}"><p class="erro" id="e-erro" role="alert"></p></div>
    <div class="linha extra" style="margin:0"><label>Quantidade<input id="e-qtd" inputmode="decimal" maxlength="9" placeholder="opcional" value="${i.qtd == null ? '' : esc(String(i.qtd).replace('.', ','))}"></label><label>Unidade<select id="e-un">${opUn(i.un)}</select></label></div>
    <div id="e-cat"><h3>Categoria</h3>${fichasCat(i.cat, 'ficha')}</div>
    <div class="pe"><button class="btn">Salvar item</button><button type="button" class="btn perigo" data-a="apagaItem" data-id="${esc(i.id)}">Remover da lista</button></div></form>`);
}

/* ================= impressão ================= */
function abrirFolha() {
  const L = itens(), a = L.filter(i => i.st === 'comprar'), t = L.filter(i => i.st === 'tenho');
  $('folha').innerHTML = `<div class="folha-ac">${naPrevia() ? '' : `<button class="btn" data-a="imprimir">${ic('imp')}Imprimir</button>`}<button class="btn ${naPrevia() ? '' : 'sec'}" data-a="pdf">Baixar PDF</button><button class="btn sec" data-a="fechaFolha">Voltar</button></div>
  <article class="a4"><header><h2>Planejador Descomplicado</h2><span>Semana de ${N.periodoNum(sem)}${exemplo ? ' (exemplo)' : ''}</span></header>
    <h3>Cardápio</h3><div class="rola"><table><thead><tr><th></th>${N.TIPOS.map(x => `<th>${x.nome}</th>`).join('')}</tr></thead><tbody>${N.DIAS.map((n, i) => `<tr><th>${n}</th>${N.TIPOS.map(x => `<td>${noTipo(i, x.id).map(r => esc(r.nome)).join('<br>')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
    <h3>Lista de compras</h3>${a.length ? `<div class="cols">${N.porCategoria(a).map(([c, l]) => `<h4>${c}</h4><ul>${l.map(i => `<li><span>${esc(i.nome)}${i.qtd != null ? ` (${esc(N.fmtQtd(i))})` : ''}</span></li>`).join('')}</ul>`).join('')}</div>` : '<p>Nenhum item a comprar nesta semana.</p>'}
    ${t.length ? `<p class="casa-p">Já tenho em casa: ${esc(t.map(i => i.nome).join(', '))}</p>` : ''}</article>`;
  $('folha').hidden = false; document.body.classList.add('vendo'); scrollTo(0, 0);
}
async function baixarPdf(b) {
  b.disabled = true;
  try {
    const { blob, nome } = await Pdf.gerar({ semana: sem, refeicoes: ordenar(refeicoes()), itens: itens(), exemplo: !!exemplo });
    if (naPrevia()) {
      const d = await window.claude.use('downloads');
      if (!d) return toast('Esta prévia não permite baixar arquivos. No app publicado o PDF funciona.');
      await d.save({ filename: nome, data: blob });
    } else {
      const u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = nome; a.click(); setTimeout(() => URL.revokeObjectURL(u), 6e4);
    }
    toast('PDF pronto');
  } catch { toast('O PDF não foi salvo. Tente de novo.'); } finally { b.disabled = false; }
}
async function copiarLista() {
  const txt = N.textoLista(sem, itens());
  try { await navigator.clipboard.writeText(txt); return toast('Lista copiada. É só colar no WhatsApp.'); } catch { }
  await perguntar(`<h2>Copie a lista</h2><p>Seu navegador não deixou copiar sozinho. Toque no texto, selecione tudo e copie.</p><textarea rows="10" readonly onfocus="this.select()">${esc(txt)}</textarea>`, [['', 'Fechar', 'sec']]);
}

/* ================= exemplo ================= */
function criarExemplo() {
  const R = [[0, 'jantar', 'Frango com legumes', '500 g de frango, 2 cenouras, 1 brócolis, 1 cebola'], [1, 'almoco', 'Reaproveitar sobras', ''], [2, 'cafe', 'Iogurte com banana e aveia', '1 pote de iogurte, 3 bananas, aveia'],
    [2, 'jantar', 'Omelete com salada', '6 ovos, 1 alface, 2 tomates'], [4, 'jantar', 'Macarrão com molho de tomate', '1 pacote de macarrão, 2 latas de molho de tomate, 100 g de queijo parmesão'], [5, 'almoco', 'Comer fora', '']];
  const s = N.vazia(), agora = Date.now();
  R.forEach(([d, tipo, nome, ing], n) => {
    const l = N.lerVarios(ing), id = 'ex' + n; s.refeicoes[id] = { id, dia: d, tipo, nome: nome, ing: l, ordem: n, u: agora };
    l.forEach((g, j) => { const i = `${id}i${j}`; s.itens[i] = { id: i, ...g, cat: N.categoria(g.nome), st: g.nome === 'Aveia' ? 'tenho' : g.nome === 'Ovos' ? 'comprado' : 'comprar', src: [id], u: agora }; });
  });
  return s;
}

/* ================= ações ================= */
const A = {
  aba: d => { aba = d.v; catAberta = null; desenhar(); scrollTo(0, 0); },
  sem: d => { sem = N.somaDias(sem, 7 * d.v); dia = sem === N.segunda() ? N.diaSemana() : 0; catAberta = null; desenhar(); },
  hoje: () => { sem = N.segunda(); dia = N.diaSemana(); desenhar(); },
  dia: d => { dia = +d.v; desenhar(); },
  nova: d => janelaRefeicao(null, d.dia ? +d.dia : dia, d.tipo || 'jantar'),
  editar: d => { const r = refeicao(d.id); r && !r.x && janelaRefeicao(r, r.dia, r.tipo); },
  opcoes: d => {
    const r = refeicao(d.id), b = (a, t, c = 'sec') => `<button class="btn ${c}" data-a="${a}" data-id="${esc(d.id)}">${t}</button>`;
    abrir(`${cab(r.nome)}<p>${N.DIAS[r.dia]}, ${nomeTipo(r.tipo).toLowerCase()}</p><div class="acoes">${b('editar', 'Editar e adicionar ingredientes')}${b('mover', 'Mover para outro dia')}${b('repetir', 'Repetir em outro dia')}${b('remover', 'Remover refeição', 'perigo')}</div>`);
  },
  mover: d => { const r = refeicao(d.id); abrir(`${cab('Mover ' + r.nome)}<div><h3>Para qual dia?</h3>${fichasDia(r.dia)}</div><div><h3>Refeição</h3>${fichasTipo(r.tipo)}</div><div class="pe"><button class="btn" data-a="moverOk" data-id="${esc(r.id)}">Mover</button></div>`); },
  moverOk: d => {
    const n = +escolha('f-dia')[0], t = escolha('f-tipo')[0]; D1.close(); dia = n;
    mudar(() => por('refeicoes', { ...refeicao(d.id), dia: n, tipo: t, ordem: Date.now() }), `Movida para ${N.DIAS[n].toLowerCase()}, ${nomeTipo(t).toLowerCase()}`);
  },
  repetir: d => {
    const r = refeicao(d.id); abrir(`${cab('Repetir ' + r.nome)}<div><h3>Em quais dias?</h3>${fichasDia(-1, true)}</div><div><h3>Refeição</h3>${fichasTipo(r.tipo)}</div>
      ${r.ing?.length ? `<label class="marca-ok"><input type="checkbox" id="rep-ing" checked><span>Somar os ingredientes à lista<small>${esc(r.ing.map(g => g.nome).join(', '))}</small></span></label>` : ''}<p class="erro" id="rep-erro" role="alert"></p>
      <div class="pe"><button class="btn" data-a="repetirOk" data-id="${esc(r.id)}">Repetir</button></div>`);
  },
  repetirOk: d => {
    const ds = escolha('f-dia').map(Number), t = escolha('f-tipo')[0], com = $('rep-ing')?.checked, r = refeicao(d.id);
    if (!ds.length) return $('rep-erro').textContent = 'Escolha pelo menos um dia.';
    D1.close();
    mudar(() => ds.forEach((n, j) => { const id = uid(); por('refeicoes', { id, nome: r.nome, dia: n, tipo: t, ordem: Date.now() + j, ing: com ? copia(r.ing) : [] }); if (com) adicionar(copia(r.ing), id, 'juntar'); }),
      `Repetida em ${ds.map(n => N.DIAS[n].toLowerCase()).join(', ')}`);
  },
  remover: async d => {
    const r = refeicao(d.id), so = itens().filter(i => i.st === 'comprar' && i.src.length === 1 && i.src[0] === r.id); D1.close();
    let v = 'ref';
    if (so.length) v = await perguntar(`<h2>Remover ${esc(r.nome)}?</h2><p>Os ingredientes só desta refeição ainda a comprar: ${esc(so.map(i => i.nome).join(', '))}.</p>`, [['tudo', 'Remover também da lista', ''], ['ref', 'Manter ingredientes na lista', 'sec'], ['', 'Cancelar', 'sec']]);
    if (v) mudar(() => { tirar('refeicoes', r); if (v === 'tudo') so.forEach(i => tirar('itens', i)); }, 'Refeição removida');
  },
  fechar: () => fecharD1(),
  ficha: (d, b) => { const g = b.parentNode; if ('multi' in g.dataset) return b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'); for (const o of g.children) o.setAttribute('aria-pressed', o === b); },
  atalho: d => { if (ed.id) { $('m-nome').value = d.v; } else salvarRefeicao(d.v); },
  ingMais: () => { if (!$('g-nome').value.trim()) return $('g-nome').focus(); if (incluirIng()) $('g-nome').focus(); },
  ingMenos: d => { ed.novos.splice(d.v, 1); desenharIngs(); },
  catalogo: () => { const c = $('cat-lista'); c.hidden = !c.hidden; if (!c.hidden) { c.innerHTML = `<input id="c-busca" placeholder="Buscar receita" aria-label="Buscar receita"><div class="rec" id="c-res" style="margin-top:8px"></div>`; desenharCatalogo(); } },
  receita: d => {
    const r = CAT[d.v]; $('m-nome').value = r.nome; $('cat-lista').hidden = true;
    ed.novos = (r.ingredientes || []).map(g => ({ nome: g.nome, qtd: N.numero(g.quantidade), un: g.unidade in N.UNIDADES ? g.unidade : (N.lerIngrediente(`1 ${g.unidade || ''} de x`).un || ''), cat: N.CATEGORIAS.includes(g.categoria) ? g.categoria : undefined }));
    desenharIngs();
  },
  marca: d => { const i = item(d.id), c = i.st === 'comprar'; mudar(() => por('itens', { ...i, st: c ? 'comprado' : 'comprar' }), c ? `${i.nome}: comprado` : `${i.nome} voltou para a comprar`); },
  tenho: d => { const i = item(d.id); mudar(() => por('itens', { ...i, st: 'tenho' }), `${i.nome}: já tem em casa`); },
  cat: d => { catAberta = catAberta === d.id ? null : d.id; desenhar(); },
  mudaCat: d => { catAberta = null; const i = item(d.id); mudar(() => por('itens', { ...i, cat: d.v }), `${i.nome} foi para ${d.v}`); },
  item: d => janelaItem(item(d.id)),
  apagaItem: d => { D1.close(); const i = item(d.id); mudar(() => tirar('itens', i), `${i.nome} saiu da lista`); },
  copiar: copiarLista, folha: abrirFolha, imprimir: () => print(), pdf: (d, b) => baixarPdf(b),
  fechaFolha: () => { $('folha').hidden = true; document.body.classList.remove('vendo'); scrollTo(0, 0); },
  verEx: () => { semanaAntes = [sem, dia]; sem = N.segunda(); dia = 0; exemplo = { semanas: { [sem]: criarExemplo() } }; aba = 'semana'; desenhar(); scrollTo(0, 0); },
  sairEx: () => { exemplo = null; [sem, dia] = semanaAntes; $('toast').matches(':popover-open') && $('toast').hidePopover(); desenhar(); scrollTo(0, 0); },
  sair: async () => {
    status('Sincronizando…', true);
    const ok = await sync();
    if (!ok && !await perguntar('<h2>Sair sem sincronizar?</h2><p>Não foi possível enviar as últimas mudanças. Se sair agora, elas serão apagadas deste aparelho.</p>', [['', 'Continuar no app', ''], ['sim', 'Sair mesmo assim', 'perigo']])) return;
    try { localStorage.removeItem(chaveLocal()); } catch { }
    clearTimeout(tSync); await Nuvem.sair(); dados = { semanas: {} }; exemplo = null; telaEntrar();
  }
};
// Fechar com algo digitado pede confirmação.
async function fecharD1() {
  const sujo = $('f-ref') && (ed.novos.length || $('g-nome').value.trim() || $('m-nome').value.trim() !== ((ed.id && refeicao(ed.id)?.nome) || ''));
  if (!sujo || await perguntar('<h2>Descartar o que você digitou?</h2>', [['', 'Continuar editando', ''], ['sim', 'Descartar', 'perigo']])) D1.close();
}
D1.addEventListener('cancel', e => { e.preventDefault(); fecharD1(); });
D1.addEventListener('mousedown', e => e.target === D1 && fecharD1());
D1.addEventListener('close', () => { if (!D1.open) D1.innerHTML = ''; });

document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) A[b.dataset.a](b.dataset, b); });
document.addEventListener('submit', async e => {
  e.preventDefault();
  if (e.target.id === 'f-ref') salvarRefeicao();
  if (e.target.id === 'f-item') {
    const nome = $('e-nome').value.trim(), q = $('e-qtd').value.trim(), qtd = N.numero(q), un = $('e-un').value, i = item(ed.item);
    if (!nome) return $('e-erro').textContent = 'Escreva o nome do item.';
    if (q && qtd == null) return $('e-erro').textContent = 'Use só números na quantidade, ex.: 1,5.';
    const cat = document.querySelector('#e-cat [aria-pressed=true]').dataset.v; D1.close();
    mudar(() => por('itens', { ...i, nome, qtd: qtd ?? (un ? 1 : null), un, cat }), 'Item atualizado');
  }
  if (e.target.id === 'rapido' && !ocupado) {
    const l = lerCampos('r'); if (!l || !l.length) return $('r-nome').focus();
    if ($('r-cat').value) l.forEach(i => i.cat = $('r-cat').value);
    ocupado = true;
    try { if (!await adicionar(l, 'avulso')) return; } finally { ocupado = false; }
    e.target.reset(); $('r-extra').hidden = true; salvar(); desenhar(); $('r-nome').focus(); toast(l.length > 1 ? `${l.length} itens adicionados` : `${l[0].nome} na lista`);
  }
});
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter' || !/^(g-nome|g-qtd)$/.test(e.target.id)) return;
  e.preventDefault(); A.ingMais();
});
document.addEventListener('input', e => {
  if (e.target.id === 'r-nome') $('r-extra').hidden = !e.target.value.trim();
  if (e.target.id === 'c-busca') desenharCatalogo(e.target.value);
  if (e.target.id === 'm-nome') $('m-erro').textContent = '';
});
largo.addEventListener('change', () => desenhar());
addEventListener('storage', e => { if (!$('app').hidden && e.key === chaveLocal() && e.newValue) { unir(lerLocal().semanas); desenhar(); } });
document.addEventListener('visibilitychange', () => {
  if (document.hidden || $('app').hidden) return;
  const h = N.chave(new Date()); if (h !== hojeVisto) { hojeVisto = h; if (!exemplo && !D1.open) { sem = N.segunda(); dia = N.diaSemana(); } desenhar(); }
  if (Nuvem.ativa) sync();
});

/* ================= acesso e sincronização ================= */
function aviso() {
  const a = $('aviso');
  if (falhou) a.textContent = 'Este navegador bloqueou o armazenamento. O que você anotar some ao fechar a página.';
  else if (!Nuvem.ativa) a.textContent = 'Modo demonstração: seus dados ficam salvos só neste aparelho, neste navegador.';
  else if (Nuvem.sessao) a.innerHTML = `${esc(Nuvem.sessao.email)} <button data-a="sair">Sair</button>`;
  else a.textContent = '';
  a.hidden = !a.textContent;
}
function abrirApp() {
  dados = lerLocal(); $('entrada').hidden = true; $('app').hidden = false; aviso(); desenhar();
}
function telaEntrar(msg = '') {
  if (D1.open) D1.close();
  $('app').hidden = true; const E = $('entrada'); E.hidden = false; aviso(); let email = '';
  const passo1 = m => {
    E.innerHTML = `<div class="login"><h2>Entre no seu planejador</h2><p>Use o mesmo e-mail da compra. Enviaremos um código de acesso.</p><form><label class="campo">E-mail<input id="l-email" type="email" required autocomplete="email" value="${esc(email)}"></label><p class="erro" role="alert">${esc(m)}</p><button class="btn">Receber código</button></form></div>`;
    E.querySelector('form').onsubmit = async e => {
      e.preventDefault(); const b = E.querySelector('button'); b.disabled = true; email = $('l-email').value.trim().toLowerCase();
      try { await Nuvem.enviarCodigo(email); passo2(); }
      catch (x) { E.querySelector('.erro').textContent = x.status === 429 ? 'Muitas tentativas. Aguarde um minuto e tente de novo.' : x.status ? 'Não foi possível enviar o código. Confira o e-mail.' : 'Sem conexão. Verifique a internet.'; b.disabled = false; }
    };
  };
  const passo2 = () => {
    E.innerHTML = `<div class="login"><h2>Digite o código</h2><p>Enviado para <b>${esc(email)}</b>. Confira também o spam.</p><form><label class="campo">Código<input id="l-cod" inputmode="numeric" autocomplete="one-time-code" required maxlength="10"></label><p class="erro" role="alert"></p><button class="btn">Entrar</button><button type="button" class="btn sec" id="l-volta">Usar outro e-mail</button></form></div>`;
    $('l-volta').onclick = () => passo1(''); $('l-cod').focus();
    E.querySelector('form').onsubmit = async e => {
      e.preventDefault(); const b = E.querySelector('button'); b.disabled = true;
      try { await Nuvem.entrar(email, $('l-cod').value.replace(/\D/g, '')); }
      catch (x) { E.querySelector('.erro').textContent = x.status ? 'Código inválido ou vencido.' : 'Sem conexão. Verifique a internet.'; b.disabled = false; return; }
      verificar();
    };
  };
  passo1(msg);
}
function telaSemAcesso(texto) {
  $('app').hidden = true; const E = $('entrada'); E.hidden = false; aviso();
  E.innerHTML = `<div class="login"><h2>${texto ? 'Não deu para confirmar o acesso' : 'Compra não encontrada'}</h2><p>${texto || `Não há uma compra ativa do Planejador para <b>${esc(Nuvem.sessao.email)}</b>. Se comprou com outro e-mail, saia e entre com ele.`}</p>${CFG.suporte ? `<p>Suporte: ${esc(CFG.suporte)}</p>` : ''}<button class="btn" id="l-de-novo">Verificar de novo</button><button class="btn sec" id="l-sair">Entrar com outro e-mail</button></div>`;
  $('l-de-novo').onclick = verificar; $('l-sair').onclick = async () => { await Nuvem.sair(); telaEntrar(); };
}
async function verificar() {
  try { if (!await Nuvem.conferirAcesso()) return telaSemAcesso(); }
  catch (e) {
    if (e.status === 401) return telaEntrar('Sua sessão terminou. Entre de novo.');
    if (!Nuvem.sessao?.liberado) return telaSemAcesso('Verifique a internet e tente outra vez.'); // já liberado antes: segue offline
  }
  if ($('app').hidden) abrirApp(); sync();
}
let tSync, emSync = null, denovo = false;
function agendarSync(ms) { clearTimeout(tSync); tSync = setTimeout(sync, ms); }
function sync() {
  if (emSync) { denovo = true; return emSync; }
  return emSync = (async () => {
    try {
      const antes = N.canon(dados.semanas), junto = await Nuvem.sincronizar(() => dados.semanas); unir(junto);
      if (N.canon(dados.semanas) !== antes) { try { localStorage.setItem(chaveLocal(), JSON.stringify(dados)); } catch { } if (!exemplo) desenhar(); }
      status('Salvo e sincronizado'); return true;
    } catch (e) {
      if (e.status === 401) { telaEntrar('Sua sessão terminou. Entre de novo.'); return false; }
      if (e.status === 403) { verificar403(); return false; }
      status(e.status ? 'Salvo só neste aparelho por enquanto' : 'Sem internet: salvo no aparelho', true); agendarSync(30000); return false;
    } finally { emSync = null; if (denovo) { denovo = false; agendarSync(300); } }
  })();
}
async function verificar403() { try { if (!await Nuvem.conferirAcesso()) telaSemAcesso(); } catch { } }
if (Nuvem.ativa) {
  addEventListener('online', () => Nuvem.sessao && !$('app').hidden && sync());
  setInterval(() => !document.hidden && !$('app').hidden && sync(), 60000);
}

/* ================= início ================= */
$('r-un').innerHTML = opUn(); $('r-cat').innerHTML = '<option value="">automática</option>' + N.CATEGORIAS.map(c => `<option>${c}</option>`).join('');
if (CFG.logo) { const i = new Image(); i.alt = 'Receitas Descomplicadas'; i.onload = () => $('logo').replaceChildren(i); i.src = CFG.logo; }
if (!Nuvem.ativa) { try { localStorage.setItem('pd:teste', '1'); localStorage.removeItem('pd:teste'); } catch { falhou = true; } abrirApp(); }
else if (Nuvem.sessao) { if (Nuvem.sessao.liberado) abrirApp(); verificar(); }
else telaEntrar();
if (!naPrevia() && 'serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { });
}
