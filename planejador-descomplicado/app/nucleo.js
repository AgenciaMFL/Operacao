// Regras do app sem interface: datas, ingredientes, categorias, mesclagem e texto da lista.
const Nucleo = (() => {
  const DIAS = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];
  const TIPOS = [
    { id: 'cafe', nome: 'Café da manhã' }, { id: 'almoco', nome: 'Almoço' },
    { id: 'lanche', nome: 'Lanche da tarde' }, { id: 'jantar', nome: 'Jantar' }
  ];
  const CATEGORIAS = ['Hortifruti', 'Proteínas', 'Laticínios', 'Mercearia', 'Congelados', 'Outros'];
  const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

  // id: [singular, plural, apelidos aceitos ao digitar (sem acento)]
  const UNIDADES = {
    un: ['un.', 'un.', 'un|und|unid|unidade|unidades'],
    g: ['g', 'g', 'g|gr|grs|grama|gramas'],
    kg: ['kg', 'kg', 'kg|kgs|quilo|quilos|kilo|kilos'],
    ml: ['ml', 'ml', 'ml|mililitro|mililitros'],
    l: ['L', 'L', 'l|lt|lts|litro|litros'],
    duzia: ['dúzia', 'dúzias', 'duzia|duzias'],
    pacote: ['pacote', 'pacotes', 'pacote|pacotes|pct|pcts'],
    caixa: ['caixa', 'caixas', 'caixa|caixas|cx'],
    lata: ['lata', 'latas', 'lata|latas'],
    pote: ['pote', 'potes', 'pote|potes'],
    garrafa: ['garrafa', 'garrafas', 'garrafa|garrafas'],
    bandeja: ['bandeja', 'bandejas', 'bandeja|bandejas'],
    maco: ['maço', 'maços', 'maco|macos'],
    dente: ['dente', 'dentes', 'dente|dentes'],
    fatia: ['fatia', 'fatias', 'fatia|fatias'],
    xicara: ['xícara', 'xícaras', 'xicara|xicaras|xic'],
    sopa: ['colher (sopa)', 'colheres (sopa)', 'colher de sopa|colheres de sopa|colher (sopa)|colheres (sopa)'],
    cha: ['colher (chá)', 'colheres (chá)', 'colher de cha|colheres de cha|colher (cha)|colheres (cha)']
  };
  const BASE = { g: ['massa', 1], kg: ['massa', 1000], ml: ['volume', 1], l: ['volume', 1000], un: ['un', 1], duzia: ['un', 12] };

  /* ---------- datas (sempre no fuso local) ---------- */
  const p2 = n => String(n).padStart(2, '0');
  const chave = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
  const data = k => { const [a, m, d] = k.split('-').map(Number); return new Date(a, m - 1, d); };
  const somaDias = (k, n) => { const d = data(k); d.setDate(d.getDate() + n); return chave(d); };
  const segunda = (d = new Date()) => { const k = chave(d); return somaDias(k, -((d.getDay() + 6) % 7)); };
  const diaSemana = (d = new Date()) => (d.getDay() + 6) % 7;
  const curta = k => { const d = data(k); return `${d.getDate()} ${MESES[d.getMonth()]}`; };
  const LONGOS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const periodo = k => { const a = data(k), b = data(somaDias(k, 6)); return a.getMonth() === b.getMonth() ? `${a.getDate()} a ${b.getDate()} de ${LONGOS[b.getMonth()]}` : `${curta(k)} a ${curta(somaDias(k, 6))}`; };
  const periodoNum = k => { const f = x => { const d = data(x); return `${p2(d.getDate())}/${p2(d.getMonth() + 1)}`; }; return `${f(k)} a ${f(somaDias(k, 6))}`; };

  /* ---------- texto ---------- */
  const semAcento = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const singular = w => w.length < 4 ? w
    : w.replace(/(oes|aes)$/, 'ao').replace(/ais$/, 'al').replace(/eis$/, 'el').replace(/ns$/, 'm').replace(/([rz])es$/, '$1').replace(/s$/, '');
  const normal = s => semAcento(s).replace(/[^a-z0-9 ]+/g, ' ').trim().split(/\s+/).map(singular).join(' ');
  const maiuscula = s => s ? s[0].toUpperCase() + s.slice(1) : s;

  const numero = t => {
    if (t == null) return null;
    t = String(t).trim().replace('½', ' 1/2').replace('¼', ' 1/4').replace('¾', ' 3/4').trim();
    if (!t) return null;
    let m = t.match(/^(?:(\d+)\s+)?(\d+)\/(\d+)$/);
    if (m) return +m[3] ? arred((+m[1] || 0) + m[2] / m[3]) : null;
    if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) t = t.replace(/\./g, '');
    t = t.replace(',', '.');
    return /^\d+(\.\d+)?$/.test(t) && +t > 0 ? arred(+t) : null;
  };
  const arred = n => Math.round(n * 1000) / 1000;
  const fmtNum = n => n.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
  const fmtQtd = i => i.qtd == null ? '' : `${fmtNum(i.qtd)} ${UNIDADES[i.un || 'un'][i.qtd > 1 ? 1 : 0]}`;

  const APELIDOS = Object.entries(UNIDADES).flatMap(([id, u]) => u[2].split('|').map(a => [a, id])).sort((a, b) => b[0].length - a[0].length);
  const reUn = APELIDOS.map(a => a[0].replace(/[()]/g, '\\$&')).join('|');
  const reNum = '\\d+\\s+\\d+/\\d+|\\d+/\\d+|\\d*[½¼¾]|\\d+(?:[.,]\\d+)*';
  const reInicio = new RegExp(`^(${reNum})\\s*(?:(${reUn})\\.?(?=\\s|$))?\\s*(?:d[eoa]s?\\s+)?(.+)$`);
  const reFim = new RegExp(`^(.+?)[\\s:-]+(${reNum})\\s*(${reUn})?\\.?$`);
  const reQtd = new RegExp(`^(${reNum})?\\s*(${reUn})?\\.?$`);

  // Campo único de quantidade: "500 g", "2", "pacote" -> {qtd, un}; null se não der para entender.
  function lerQtd(txt) {
    const t = semAcento(txt.trim()); if (!t) return { qtd: null, un: '' };
    const m = t.match(reQtd), q = m && (m[1] ? numero(m[1]) : 1);
    return q ? { qtd: q, un: m[2] ? APELIDOS.find(x => x[0] === m[2])[1] : '' } : null;
  }

  // "500 g de frango", "frango 500g", "2 cebolas" -> {nome, qtd, un}
  function lerIngrediente(txt) {
    const bruto = txt.trim().replace(/\s+/g, ' ').normalize('NFC');
    // Tira acentos sem mudar o tamanho, para recortar o nome original pela posição.
    const t = [...bruto].map(c => semAcento(c)).join('');
    if (t.length !== bruto.length) return { nome: maiuscula(bruto), qtd: null, un: '' };
    const un = a => (APELIDOS.find(x => x[0] === a) || [, ''])[1];
    let m = t.match(reInicio);
    if (m && numero(m[1]) && !un(m[3]) && /[a-z]/.test(m[3])) return { nome: maiuscula(bruto.slice(bruto.length - m[3].length)), qtd: numero(m[1]), un: un(m[2]) };
    m = t.match(reFim);
    if (m && numero(m[2]) && /[a-z]/.test(m[1])) return { nome: maiuscula(bruto.slice(0, m[1].length)), qtd: numero(m[2]), un: un(m[3]) };
    return { nome: maiuscula(bruto), qtd: null, un: '' };
  }
  const lerVarios = txt => txt.split(/\n|;|,(?!\d)/).map(s => s.trim()).filter(Boolean).map(lerIngrediente);

  /* ---------- categorias ---------- */
  const PALAVRAS = {
    Congelados: 'congelado|congelada|nugget|sorvete|polpa de fruta|lasanha pronta|pizza pronta|hamburguer|gelo|acai',
    Mercearia: 'leite de coco|leite condensado|creme de leite|leite em po|molho de tomate|extrato de tomate|molho|pimenta do reino|farinha|farinha de milho|milho em lata|ervilha em lata|arroz|feijao|macarrao|massa|espaguete|azeite|oleo|sal|acucar|cafe|cha|aveia|granola|pao|torrada|biscoito|bolacha|vinagre|tempero|oregano|canela|mel|chocolate|cacau|fermento|amido|grao de bico|lentilha|fuba|cuscuz|tapioca|azeitona|castanha|amendoim|pasta de amendoim|caldo|mostarda|ketchup|catchup|maionese|farofa|quinoa|chia|linhaca|suco|agua|refrigerante|wrap|gelatina|uva passa|polvilho|curry|colorau|cominho|paprica|louro|coco ralado|bolo',
    Proteínas: 'frango|carne|bife|patinho|acem|musculo|alcatra|picanha|carne moida|peixe|tilapia|salmao|atum|sardinha|bacalhau|camarao|ovo|porco|lombo|costelinha|pernil|linguica|salsicha|bacon|presunto|peru|peito de peru|tofu|mortadela|sobrecoxa|file|carne seca|calabresa|merluza',
    Laticínios: 'leite|queijo|iogurte|manteiga|margarina|requeijao|mussarela|mucarela|parmesao|ricota|nata|cream cheese|coalhada|kefir|cottage',
    Hortifruti: 'alface|tomate|cebola|alho|batata|cenoura|brocolis|brocoli|abobrinha|abobora|berinjela|pepino|pimentao|couve|couve flor|espinafre|rucula|agriao|repolho|beterraba|mandioca|aipim|macaxeira|inhame|chuchu|vagem|quiabo|milho|ervilha|limao|laranja|banana|maca|mamao|manga|melancia|melao|abacaxi|abacate|uva|morango|pera|kiwi|maracuja|goiaba|tangerina|mexerica|cheiro verde|cheiro|salsa|salsinha|cebolinha|coentro|manjericao|hortela|alecrim|gengibre|cogumelo|champignon|legume|verdura|fruta|salada|folha|pimenta|palmito|coco|ameixa|pessego'
  };
  const TERMOS = Object.entries(PALAVRAS).flatMap(([c, p]) => p.split('|').map(t => [normal(t), c])).sort((a, b) => b[0].length - a[0].length);
  function categoria(nome) {
    const n = ` ${normal(nome)} `;
    if (/ congelad[oa] /.test(n)) return 'Congelados';
    const comp = TERMOS.find(([t]) => t.includes(' ') && n.includes(` ${t} `));
    if (comp) return comp[1];
    // A primeira palavra conhecida costuma ser o produto: "pão de queijo", "molho de alho".
    for (const w of n.trim().split(' ')) { const a = TERMOS.find(([t]) => t === w); if (a) return a[1]; }
    return 'Outros';
  }

  /* ---------- juntar quantidades ---------- */
  function compativeis(a, b) {
    if (a.qtd == null || b.qtd == null) return true; // só uma tem quantidade: fica a conhecida
    const x = a.un || 'un', y = b.un || 'un';
    return x === y || !!(BASE[x] && BASE[y] && BASE[x][0] === BASE[y][0]);
  }
  function somar(a, b) {
    if (a.qtd == null) return { qtd: b.qtd, un: b.un };
    if (b.qtd == null) return { qtd: a.qtd, un: a.un };
    const x = a.un || 'un', y = b.un || 'un';
    if (x === y) {
      const q = arred(a.qtd + b.qtd);
      if (x === 'g' && q >= 1000) return { qtd: arred(q / 1000), un: 'kg' };
      if (x === 'ml' && q >= 1000) return { qtd: arred(q / 1000), un: 'l' };
      return { qtd: q, un: a.un || b.un };
    }
    const q = arred(a.qtd * BASE[x][1] + b.qtd * BASE[y][1]), f = BASE[x][0];
    if (f === 'un') return { qtd: q, un: 'un' };
    const [menor, maior] = f === 'massa' ? ['g', 'kg'] : ['ml', 'l'];
    return q >= 1000 ? { qtd: arred(q / 1000), un: maior } : { qtd: q, un: menor };
  }

  /* ---------- dados ---------- */
  const vivos = o => Object.values(o || {}).filter(e => !e.x);
  const vazia = () => ({ refeicoes: {}, itens: {} });
  // JSON com chaves ordenadas: o Postgres (jsonb) não preserva a ordem.
  const canon = v => Array.isArray(v) ? `[${v.map(canon)}]` : v && typeof v === 'object'
    ? `{${Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + canon(v[k]))}}` : JSON.stringify(v ?? null);
  // Une duas cópias da semana; em cada registro vence a edição mais recente. "x" marca remoção.
  function mesclar(a, b) {
    const r = vazia();
    for (const g of ['refeicoes', 'itens']) for (const lado of [a, b]) for (const [id, e] of Object.entries((lado && lado[g]) || {})) {
      const t = r[g][id];
      if (!t || e.u > t.u || (e.u === t.u && canon(e) > canon(t))) r[g][id] = e;
    }
    return r;
  }
  function porCategoria(itens) {
    return CATEGORIAS.map(c => [c, itens.filter(i => i.cat === c).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))]).filter(g => g[1].length);
  }
  function textoLista(semana, itens) {
    const g = porCategoria(itens.filter(i => i.st === 'comprar'));
    return `*Lista de compras* (${periodoNum(semana)})\n\n` + g.map(([c, l]) => `*${c}*\n` + l.map(i => `• ${i.nome}${i.qtd != null ? ` (${fmtQtd(i)})` : ''}`).join('\n')).join('\n\n');
  }

  return { DIAS, TIPOS, CATEGORIAS, UNIDADES, chave, data, somaDias, segunda, diaSemana, curta, periodo, periodoNum, semAcento, normal, maiuscula, numero, fmtNum, fmtQtd,
    lerIngrediente, lerVarios, lerQtd, categoria, compativeis, somar, vivos, vazia, canon, mesclar, porCategoria, textoLista };
})();
if (typeof module !== 'undefined') module.exports = Nucleo;
