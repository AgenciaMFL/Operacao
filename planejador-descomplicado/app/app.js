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
let sem = N.segunda(), dia = N.diaSemana(), aba = 'semana', verSt = 'comprar', visao = 'semana';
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
// Fotos: a do catálogo tem prioridade; as demais só entram quando o nome da refeição combina.
const FOTOS = [['frango legume', 'frango-legumes'], ['crepioca', 'crepioca'], ['omelete', 'omelete'], ['iogurte', 'iogurte'], ['panqueca banana', 'panqueca-banana']];
const FOTO_CAT = Object.fromEntries(CAT.filter(r => r.foto).map(r => [N.normal(r.nome), r.foto]));
function foto(nome) {
  const n = N.normal(nome), p = n.split(' '), f = FOTOS.find(([t]) => t.split(' ').every(w => p.includes(w)));
  const src = FOTO_CAT[n] || (f && `fotos/${f[1]}.jpg`);
  return src ? `<img class="foto" src="${esc(src)}" alt="" loading="lazy">` : '';
}
const DIA_LONGO = i => N.DIAS[i] + (i < 5 ? '-feira' : '');
const press = v => `aria-pressed="${!!v}"`;

function vistaDia(dif, hoje) {
  return `<div class="dias" role="group" aria-label="Dias da semana">${N.DIAS.map((n, i) => { const q = refeicoes().filter(r => r.dia === i).length, d = N.somaDias(sem, i); return `<button data-a="dia" data-v="${i}" data-k="d${i}" class="${!dif && i === hoje ? 'hj' : ''}" ${press(i === dia)} aria-label="${DIA_LONGO(i)}, ${N.curta(d)}, ${plural(q, 'refeição', 'refeições')}">${n.slice(0, 3)}<b>${N.data(d).getDate()}</b><i>${'<u></u>'.repeat(Math.min(q, 4))}</i></button>`; }).join('')}</div>
    <h3 class="dia-nome">${DIA_LONGO(dia)}${!dif && dia === hoje ? '<span>hoje</span>' : ''}</h3>
    ${N.TIPOS.map(t => noTipo(dia, t.id).map(r => `<div class="ref"><button class="abre" data-a="editar" data-id="${esc(r.id)}" data-k="e${esc(r.id)}">${foto(r.nome) || `<span class="foto sem">${ic('prato')}</span>`}<span>${t.nome}${exemplo ? ' (exemplo)' : ''}<b>${esc(r.nome)}</b></span></button>
      <button class="ic" data-a="opcoes" data-id="${esc(r.id)}" data-k="o${esc(r.id)}" aria-label="Opções de ${esc(r.nome)}">${ic('pontos')}</button></div>`).join('')
      || `<button class="ref nada" data-a="nova" data-dia="${dia}" data-tipo="${t.id}" data-k="a${t.id}" aria-label="Adicionar ${t.nome.toLowerCase()}"><span><b>${t.nome}</b>Nenhuma refeição adicionada.</span><em>Adicionar</em></button>`).join('')}`;
}
function vistaSemana(dif, hoje) {
  return `<div class="grade"><div class="gcab"><span></span>${N.TIPOS.map(t => `<span>${t.nome.replace(' da tarde', '')}</span>`).join('')}</div>${N.DIAS.map((n, i) => `<div class="glin"><button class="gdia ${!dif && i === hoje ? 'hj' : ''}" data-a="abreDia" data-v="${i}" aria-label="Ver ${DIA_LONGO(i)}">${n.slice(0, 3)}<b>${N.data(N.somaDias(sem, i)).getDate()}</b></button>${N.TIPOS.map(t => {
    const l = noTipo(i, t.id);
    return l.length ? `<div class="cel">${l.map(r => { const f = foto(r.nome); return `<button class="${f ? '' : 'so'}" data-a="opcoes" data-id="${esc(r.id)}" data-k="o${esc(r.id)}">${f}<span>${esc(r.nome)}${exemplo ? '<small>exemplo</small>' : ''}</span></button>`; }).join('')}</div>`
      : `<button class="cel nova" data-a="nova" data-dia="${i}" data-tipo="${t.id}" data-k="a${i}${t.id}" aria-label="Adicionar ${t.nome.toLowerCase()} de ${n.toLowerCase()}">${ic('mais')}</button>`;
  }).join('')}</div>`).join('')}</div>`;
}
function desenhar() {
  if ($('app').hidden) return;
  const foco = document.activeElement?.dataset?.k, dif = Math.round((N.data(sem) - N.data(N.segunda())) / 6048e5), hoje = N.diaSemana(), D = largo.matches, L = aba === 'lista', e = exemplo ? 'disabled' : '';
  const seta = (v, k, c = 'ic') => `<button class="${c}" data-a="sem" data-v="${v}" data-k="${k}${v}" aria-label="${v < 0 ? 'Semana anterior' : 'Próxima semana'}" ${e}>${ic(v < 0 ? 'esq' : 'dir')}</button>`;
  const nav = k => D ? '' : `<div class="nav">${seta(-1, k)}<span class="pilula">${N.periodo(sem)}</span>${seta(1, k)}</div>${dif && !exemplo ? '<button class="link" data-a="hoje">Voltar para a semana atual</button>' : ''}`;
  $('faixa').innerHTML = exemplo ? `<div class="ex"><p><b>Semana de exemplo.</b> Mexa à vontade: nada aqui entra no seu planejamento.</p><button class="btn sec" data-a="sairEx">Voltar para a minha semana</button></div>` : '';
  $('cabeca').innerHTML = D ? `<div class="tit"><div><h2>${L ? 'Lista de compras' : 'Minha semana'}</h2><p>${N.periodo(sem)}</p></div>${L ? '' : `<button class="btn" data-a="nova">${ic('mais')}Adicionar refeição</button>`}</div>
    <div class="ferr">${seta(-1, 'f', 'q')}<button class="q" data-a="hoje" ${e}>Hoje</button>${seta(1, 'f', 'q')}${L ? '' : `<i></i><div class="seg" role="group" aria-label="Visualização"><button data-a="visao" data-v="semana" ${press(visao === 'semana')}>Semana</button><button data-a="visao" data-v="dia" ${press(visao === 'dia')}>Dia</button></div>`}</div>` : '';
  const nunca = !exemplo && !Object.values(dados.semanas).some(s => N.vivos(s.refeicoes).length || N.vivos(s.itens).length);
  $('painel-semana').innerHTML = (D ? '' : `<h2>Minha semana</h2>${nav('s')}`)
    + (nunca ? `<div class="ini"><p><b>Comece pelo que mais aperta.</b> Dois ou três jantares já ajudam.</p><button class="btn sec" data-a="verEx">Ver exemplo</button></div>` : '')
    + (D && visao === 'semana' ? vistaSemana(dif, hoje) : vistaDia(dif, hoje))
    + `<div class="rodape"><button class="link" data-a="folha">${ic('imp')}Imprimir ou salvar PDF</button>${nunca || exemplo ? '' : '<button class="link" data-a="verEx">Ver semana de exemplo</button>'}</div>`;
  $('nav-lista').innerHTML = nav('l');
  desenharLista();
  for (const b of document.querySelectorAll('.abas button')) b.setAttribute('aria-pressed', b.dataset.v === aba);
  $('app').dataset.aba = aba; $('acao').hidden = L;
  if (foco) document.querySelector(`[data-k="${CSS.escape(foco)}"]`)?.focus({ preventScroll: true });
}

const fichasCat = (sel, a) => `<div class="fichas">${N.CATEGORIAS.map(c => `<button type="button" data-a="${a}" data-v="${c}" ${press(c === sel)}>${c}</button>`).join('')}</div>`;
function linhaItem(i) {
  const c = i.st === 'comprar', id = esc(i.id), nm = esc(i.nome);
  return `<li class="item ${esc(i.st)}"><button class="mk" data-a="marca" data-id="${id}" data-k="m${id}" aria-label="${c ? `Marcar ${nm} como comprado` : `Voltar ${nm} para a comprar`}"><span>${ic('ok')}</span></button>
    <button class="nome" data-a="item" data-id="${id}" data-k="i${id}"><span>${nm}</span><small>${esc(N.fmtQtd(i))}</small></button>
    <button class="ic" data-a="item" data-id="${id}" data-k="p${id}" aria-label="Opções de ${nm}">${ic('pontos')}</button></li>`;
}
function desenharLista() {
  const L = itens(), por = { comprar: [], tenho: [], comprado: [] }; for (const i of L) por[i.st].push(i);
  const f = por.comprado.length, total = f + por.comprar.length, l = por[verSt];
  $('progresso').innerHTML = `<p>${f} de ${plural(total, 'item comprado', 'itens comprados')}</p><div class="prog"><i style="width:${total ? f / total * 100 : 0}%"></i></div>`;
  for (const b of $('seg-lista').children) { b.setAttribute('aria-pressed', b.dataset.v === verSt); b.title = plural(por[b.dataset.v].length, 'item', 'itens'); }
  const vazio = !L.length ? ['Sua lista está vazia', 'Adicione um item acima ou inclua ingredientes ao anotar uma refeição.']
    : { comprar: ['Nada a comprar', 'Todos os itens desta semana estão em casa ou no carrinho.'], tenho: ['Nada marcado aqui', 'Toque nos três pontos de um item e escolha “Já tenho em casa”.'], comprado: ['Nada comprado ainda', 'Marque o quadradinho do item quando colocar no carrinho.'] }[verSt];
  $('lista').innerHTML = (l.length ? N.porCategoria(l).map(([c, x]) => `<section class="cat"><h3>${c}</h3><ul>${x.map(linhaItem).join('')}</ul></section>`).join('') : `<div class="vazio"><b>${vazio[0]}</b><p>${vazio[1]}</p></div>`)
    + `<button class="btn sec largo" data-a="copiar" ${por.comprar.length ? '' : 'disabled'}>${ic('copia')}Copiar lista</button>${aba === 'lista' ? `<div class="rodape"><button class="link" data-a="folha">${ic('imp')}Imprimir ou salvar PDF</button></div>` : ''}`;
}

/* ================= janelas ================= */
const D1 = $('dlg'), D2 = $('dlg2');
function abrir(html, cheio) { D1.className = cheio ? 'cheio' : ''; D1.innerHTML = `<div class="dlg">${html}</div>`; if (!D1.open) D1.showModal(); D1.scrollTop = 0; }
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
let ed = null; // rascunho aberto: {id, linhas: [{nome, qtd (texto), cat}]}
const opcoes = (l, sel) => l.map(([v, t]) => `<option value="${v}" ${v === sel ? 'selected' : ''}>${t}</option>`).join('');
function janelaRefeicao(r, d, t) {
  ed = { id: r?.id || null, linhas: [{ nome: '', qtd: '' }] };
  const usados = [...new Set(Object.values(dados.semanas).flatMap(s => N.vivos(s.refeicoes)).map(x => x.nome))].slice(-60);
  abrir(`<header class="volta"><button type="button" class="ic" data-a="fechar" aria-label="Voltar">${ic('esq')}</button><h2>${r ? 'Editar refeição' : 'Adicionar refeição'}</h2></header><form id="f-ref" autocomplete="off">
    <label class="campo">Dia<select id="m-dia">${opcoes(N.DIAS.map((n, i) => [i, DIA_LONGO(i)]), d)}</select></label>
    <label class="campo">Refeição<select id="m-tipo">${opcoes(N.TIPOS.map(x => [x.id, x.nome]), t)}</select></label>
    <div><label class="campo">Nome da refeição<input id="m-nome" list="usados" maxlength="120" placeholder="Ex.: Frango com legumes" value="${esc(r?.nome)}" enterkeyhint="done"></label>
      <datalist id="usados">${usados.map(u => `<option value="${esc(u)}">`).join('')}</datalist>
      <p class="erro" id="m-erro" role="alert"></p>
      <div class="fichas">${ATALHOS.map(x => `<button type="button" data-a="atalho" data-v="${x}">${x}</button>`).join('')}</div></div>
    ${CAT.length ? `<button type="button" class="btn sec" data-a="catalogo">Escolher receita do e-book</button><div id="cat-lista" hidden></div>` : ''}
    <section class="cat ings"><h3>Ingredientes para a lista</h3><div id="g-lista"></div>
      <button type="button" class="link" data-a="ingMais">${ic('mais')}Adicionar ingrediente</button></section>
    <div class="pe"><button class="btn largo" id="m-salvar">Salvar refeição</button></div></form>`, true);
  desenharIngs(); if (!r && matchMedia('(pointer:fine)').matches) $('m-nome').focus();
}
function desenharIngs() {
  const ja = (ed.id && refeicao(ed.id)?.ing) || [];
  $('g-lista').innerHTML = ja.map(g => `<p class="ja"><span>${esc(g.nome)} ${esc(N.fmtQtd(g))}</span><small>já enviado</small></p>`).join('')
    + ed.linhas.map((g, i) => `<div class="ing"><input id="g-n${i}" data-g="${i}" data-c="nome" maxlength="400" placeholder="Ingrediente" aria-label="Ingrediente ${i + 1}" value="${esc(g.nome)}" enterkeyhint="next"><input id="g-q${i}" data-g="${i}" data-c="qtd" maxlength="24" placeholder="Ex.: 2 un." aria-label="Quantidade do ingrediente ${i + 1}, opcional" value="${esc(g.qtd)}" enterkeyhint="next"><button type="button" class="ic" data-a="ingMenos" data-v="${i}" aria-label="Tirar ingrediente ${i + 1}">${ic('x')}</button></div>`).join('');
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
function lerLinhas() {
  const r = [];
  for (const [i, g] of ed.linhas.entries()) {
    const q = N.lerQtd(g.qtd), nome = g.nome.trim();
    if (!q || (q.qtd && !nome)) { const c = $((q ? 'g-n' : 'g-q') + i); c.focus(); toast(q ? 'Escreva o nome do ingrediente' : 'Quantidade não reconhecida. Use algo como 500 g, 2 un. ou 1 pacote.'); return null; }
    if (!nome) continue;
    // Um nome com vírgulas vira vários ingredientes; a quantidade do campo vale quando é um só.
    const l = N.lerVarios(nome); if (l.length === 1 && q.qtd) Object.assign(l[0], q);
    r.push(...l.map(x => ({ ...x, ...(g.cat ? { cat: g.cat } : {}) })));
  }
  return r;
}
let ocupado = false;
async function salvarRefeicao(nomeAtalho) {
  if (ocupado) return;
  if (nomeAtalho) $('m-nome').value = nomeAtalho;
  const nome = $('m-nome').value.trim();
  if (!nome) { $('m-erro').textContent = 'Escreva o nome da refeição.'; $('m-nome').focus(); return; }
  const n = lerLinhas(); if (!n) return;
  ocupado = true;
  try {
    const tipo = $('m-tipo').value, d = +$('m-dia').value, id = ed.id || uid();
    // Ingredientes primeiro: cancelar o aviso de repetidos volta ao formulário sem perder nada.
    if (n.length && !await adicionar(n, id)) return;
    const velha = ed.id ? refeicao(ed.id) : { id, ordem: Date.now(), ing: [] };
    por('refeicoes', { ...velha, nome, tipo, dia: d, ing: [...(velha.ing || []), ...n] });
    dia = d;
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
  const de = [...new Set(i.src.map(refeicao).filter(r => r && !r.x).map(r => r.nome))], c = i.st === 'comprar';
  abrir(`${cab(i.nome)}${de.length ? `<p>Para ${esc(de.join(', '))}</p>` : ''}
    <button class="btn sec" data-a="${c ? 'tenho' : 'marca'}" data-id="${esc(i.id)}">${c ? 'Já tenho em casa' : 'Voltar para “A comprar”'}</button>
    <form id="f-item" autocomplete="off">
    <div id="e-cat"><h3>Categoria</h3>${fichasCat(i.cat, 'mudaCat')}</div>
    <div><label class="campo">Nome<input id="e-nome" maxlength="120" value="${esc(i.nome)}"></label><p class="erro" id="e-erro" role="alert"></p></div>
    <div class="linha extra"><label>Quantidade<input id="e-qtd" inputmode="decimal" maxlength="9" placeholder="opcional" value="${i.qtd == null ? '' : esc(String(i.qtd).replace('.', ','))}"></label><label>Unidade<select id="e-un">${opUn(i.un)}</select></label></div>
    <div class="pe"><button class="btn">Salvar item</button><button type="button" class="btn perigo" data-a="apagaItem" data-id="${esc(i.id)}">Remover da lista</button></div></form>`);
}

/* ================= impressão ================= */
function abrirFolha() {
  const L = itens(), a = L.filter(i => i.st === 'comprar'), t = L.filter(i => i.st === 'tenho');
  $('folha').innerHTML = `<div class="folha-ac">${naPrevia() ? '' : `<button class="btn" data-a="imprimir">${ic('imp')}Imprimir</button>`}<button class="btn ${naPrevia() ? '' : 'sec'}" data-a="pdf">Baixar PDF</button><button class="btn sec" data-a="fechaFolha">Voltar</button></div>
  <article class="a4"><header><img src="icones/logo.png" alt="Receitas Descomplicadas"><h2>Planejador da semana</h2><span>${N.periodo(sem)}${exemplo ? ' (exemplo)' : ''}</span></header>
    <h3>Cardápio</h3><div class="rola"><table><thead><tr><th></th>${N.TIPOS.map(x => `<th>${x.nome.replace(" da tarde", "")}</th>`).join('')}</tr></thead><tbody>${N.DIAS.map((n, i) => `<tr><th>${n}</th>${N.TIPOS.map(x => `<td>${noTipo(i, x.id).map(r => esc(r.nome)).join('<br>')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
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
  const R = [[0, 'almoco', 'Frango com legumes', '500 g de frango, 2 cenouras, 1 brócolis'], [0, 'jantar', 'Crepioca de ricota', '100 g de ricota, 2 ovos, 1 pacote de goma de tapioca'], [1, 'cafe', 'Iogurte com frutas', '1 pote de iogurte, 1 bandeja de morangos'],
    [1, 'jantar', 'Omelete de tomate', '3 tomates'], [3, 'cafe', 'Panqueca de banana', '3 bananas, aveia'], [4, 'jantar', 'Reaproveitar sobras', '']];
  const s = N.vazia(), agora = Date.now();
  R.forEach(([d, tipo, nome, ing], n) => {
    const l = N.lerVarios(ing), id = 'ex' + n; s.refeicoes[id] = { id, dia: d, tipo, nome: nome, ing: l, ordem: n, u: agora };
    l.forEach((g, j) => { const i = `${id}i${j}`; s.itens[i] = { id: i, ...g, cat: N.categoria(g.nome), st: g.nome === 'Aveia' ? 'tenho' : /Ovos|Iogurte/.test(g.nome) ? 'comprado' : 'comprar', src: [id], u: agora }; });
  });
  return s;
}

/* ================= ações ================= */
const A = {
  aba: d => { aba = d.v; desenhar(); scrollTo(0, 0); },
  sem: d => { sem = N.somaDias(sem, 7 * d.v); dia = sem === N.segunda() ? N.diaSemana() : 0; desenhar(); },
  hoje: () => { sem = N.segunda(); dia = N.diaSemana(); desenhar(); },
  dia: d => { dia = +d.v; desenhar(); },
  abreDia: d => { dia = +d.v; visao = 'dia'; desenhar(); },
  visao: d => { visao = d.v; desenhar(); },
  verSt: d => { verSt = d.v; desenhar(); },
  nova: d => janelaRefeicao(null, d.dia ? +d.dia : dia, d.tipo || 'jantar'),
  editar: d => { const r = refeicao(d.id); r && !r.x && janelaRefeicao(r, r.dia, r.tipo); },
  opcoes: d => {
    const r = refeicao(d.id), b = (a, t, c = 'sec') => `<button class="btn ${c}" data-a="${a}" data-id="${esc(d.id)}">${t}</button>`;
    abrir(`${cab(r.nome)}<p>${N.DIAS[r.dia]}, ${nomeTipo(r.tipo).toLowerCase()}</p><div class="acoes">${b('editar', 'Editar e adicionar ingredientes')}<button class="btn sec" data-a="nova" data-dia="${r.dia}" data-tipo="${r.tipo}">Adicionar outra no mesmo horário</button>${b('mover', 'Mover para outro dia')}${b('repetir', 'Repetir em outro dia')}${b('remover', 'Remover refeição', 'perigo')}</div>`);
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
  ingMais: () => { let i = ed.linhas.findIndex(g => !g.nome.trim()); if (i < 0) { i = ed.linhas.push({ nome: '', qtd: '' }) - 1; desenharIngs(); } $('g-n' + i).focus(); },
  ingMenos: d => { ed.linhas.splice(d.v, 1); if (!ed.linhas.length) ed.linhas.push({ nome: '', qtd: '' }); desenharIngs(); },
  catalogo: () => { const c = $('cat-lista'); c.hidden = !c.hidden; if (!c.hidden) { c.innerHTML = `<input id="c-busca" placeholder="Buscar receita" aria-label="Buscar receita"><div class="rec" id="c-res" style="margin-top:8px"></div>`; desenharCatalogo(); } },
  receita: d => {
    const r = CAT[d.v]; $('m-nome').value = r.nome; $('cat-lista').hidden = true;
    ed.linhas = (r.ingredientes || []).map(g => ({ nome: g.nome, qtd: [g.quantidade ?? '', g.unidade || ''].join(' ').trim().replace('.', ','), cat: N.CATEGORIAS.includes(g.categoria) ? g.categoria : undefined }));
    if (!ed.linhas.length) ed.linhas.push({ nome: '', qtd: '' });
    desenharIngs();
  },
  marca: d => { D1.open && D1.close(); const i = item(d.id), c = i.st === 'comprar'; mudar(() => por('itens', { ...i, st: c ? 'comprado' : 'comprar' }), c ? `${i.nome}: comprado` : `${i.nome} voltou para a comprar`); },
  tenho: d => { D1.close(); const i = item(d.id); mudar(() => por('itens', { ...i, st: 'tenho' }), `${i.nome}: já tem em casa`); },
  // Um toque na categoria já salva o item, com o que mais tiver sido alterado.
  mudaCat: (d, b) => { A.ficha(d, b); $('f-item').requestSubmit(); },
  item: d => janelaItem(item(d.id)),
  apagaItem: d => { D1.close(); const i = item(d.id); mudar(() => tirar('itens', i), `${i.nome} saiu da lista`); },
  copiar: copiarLista, folha: abrirFolha, imprimir: () => print(), pdf: (d, b) => baixarPdf(b),
  fechaFolha: () => { $('folha').hidden = true; document.body.classList.remove('vendo'); scrollTo(0, 0); },
  verEx: () => { semanaAntes = [sem, dia]; sem = N.segunda(); dia = 0; exemplo = { semanas: { [sem]: criarExemplo() } }; aba = 'semana'; verSt = 'comprar'; desenhar(); scrollTo(0, 0); },
  sairEx: () => { exemplo = null; [sem, dia] = semanaAntes; verSt = 'comprar'; $('toast').matches(':popover-open') && $('toast').hidePopover(); desenhar(); scrollTo(0, 0); },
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
  const sujo = $('f-ref') && (ed.linhas.some(g => g.nome.trim() || g.qtd.trim()) || $('m-nome').value.trim() !== ((ed.id && refeicao(ed.id)?.nome) || ''));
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
    mudar(() => por('itens', { ...i, nome, qtd: qtd ?? (un ? 1 : null), un, cat }), cat !== i.cat ? `${nome} foi para ${cat}` : 'Item atualizado');
  }
  if (e.target.id === 'rapido' && !ocupado) {
    const l = lerCampos('r'); if (!l || !l.length) return $('r-nome').focus();
    if ($('r-cat').value) l.forEach(i => i.cat = $('r-cat').value);
    ocupado = true;
    try { if (!await adicionar(l, 'avulso')) return; } finally { ocupado = false; }
    e.target.reset(); $('r-extra').hidden = true; verSt = 'comprar'; salvar(); desenhar(); $('r-nome').focus(); toast(l.length > 1 ? `${l.length} itens adicionados` : `${l[0].nome} na lista`);
  }
});
document.addEventListener('keydown', e => {
  const g = e.target.dataset.g; if (e.key !== 'Enter' || g == null) return;
  e.preventDefault(); if (e.target.dataset.c === 'nome') $('g-q' + g).focus(); else A.ingMais();
});
document.addEventListener('input', e => {
  if (e.target.id === 'r-nome') $('r-extra').hidden = !e.target.value.trim();
  if (e.target.dataset.g) ed.linhas[e.target.dataset.g][e.target.dataset.c] = e.target.value;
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
  else if (!Nuvem.ativa) a.textContent = 'Demonstração: seus dados ficam só neste aparelho.';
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
if (!Nuvem.ativa) { try { localStorage.setItem('pd:teste', '1'); localStorage.removeItem('pd:teste'); } catch { falhou = true; } abrirApp(); }
else if (Nuvem.sessao) { if (Nuvem.sessao.liberado) abrirApp(); verificar(); }
else telaEntrar();
if (!naPrevia() && 'serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { });
}
