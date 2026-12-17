/*
 * Comportamento do site · [nome do cliente]
 *
 * Primeiro vem o rastreamento, o destino do botão e o formulário. Depois, na área de
 * efeitos, entram os blocos do efeitos.md, começando pela base. O script encontra os
 * elementos por atributos data-, nunca por classes.
 */
(() => {
  // O destino do botão principal: WhatsApp da mesa de negócios (+55 66 99915-5742).
  const DESTINO = 'https://api.whatsapp.com/send?phone=556699155742&text='
    + encodeURIComponent('Olá, estou vindo do site e queria ter mais informações. ');

  // [opcional] O endereço que recebe os formulários, num POST em JSON: '/api/formulario', o Worker
  // da planilha e do aviso por e-mail, ou o webhook da ferramenta de e-mail, do Make ou do n8n.
  // Enquanto estiver vazio, o formulário vai direto para a confirmação, em modo de teste, sem guardar nada.
  const FORM_ENDPOINT = '';
  const CONFIRMACAO_URL = 'obrigado.html';

  // Os parâmetros de campanha da URL seguem junto para o destino e para a confirmação
  const PARAMETROS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'src', 'sck'];
  const campanha = () => {
    const atual = new URLSearchParams(location.search);
    const dados = {};
    PARAMETROS.forEach((p) => { if (atual.has(p)) dados[p] = atual.get(p); });
    return dados;
  };
  const comCampanha = (endereco) => {
    const url = new URL(endereco, location.href);
    Object.entries(campanha()).forEach(([p, v]) => url.searchParams.set(p, v));
    return url.toString();
  };

  // ---------------------------------------------------------- rastreamento

  // Os eventos vão para o dataLayer, e o Google Tag Manager repassa para o GA4 e o
  // pixel da Meta. A página não carrega nenhum código de rastreamento direto.
  window.dataLayer = window.dataLayer || [];
  const rastrear = (evento, dados = {}) => window.dataLayer.push({ event: evento, ...dados });

  // Botões com data-evento="destino" levam ao DESTINO, com os parâmetros de campanha
  document.querySelectorAll('[data-evento="destino"]').forEach((botao) => {
    if (DESTINO) botao.href = comCampanha(DESTINO);
  });
  // Todo elemento com data-evento registra o clique, com a seção de origem
  document.querySelectorAll('[data-evento]').forEach((el) => {
    el.addEventListener('click', () => rastrear(el.dataset.evento, { origem: el.dataset.origem }));
  });

  // ------------------------------------------------------------ formulário

  // <form data-form data-origem="hero"> com um input type="email" e um elemento
  // data-form-erro (escondido com hidden) para a mensagem de erro. O e-mail nunca vai no
  // endereço da página: a confirmação recebe só os parâmetros de campanha.
  document.querySelectorAll('[data-form]').forEach((form) => {
    const campo = form.querySelector('input[type="email"]');
    const erro = form.querySelector('[data-form-erro]');
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      if (campo && !campo.checkValidity()) { campo.reportValidity(); return; }
      form.setAttribute('data-enviando', '');
      if (erro) erro.hidden = true;
      try {
        if (FORM_ENDPOINT) {
          const resposta = await fetch(FORM_ENDPOINT, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: campo ? campo.value.trim() : '', origem: form.dataset.origem, pagina: location.href.split('?')[0], ...campanha() }),
          });
          if (!resposta.ok) throw new Error('status ' + resposta.status);
        }
        rastrear('lead', { origem: form.dataset.origem });
        location.href = comCampanha(CONFIRMACAO_URL);
      } catch {
        form.removeAttribute('data-enviando');
        if (erro) erro.hidden = false;
      }
    });
  });
})();

/* ===== menu ===== */
(() => {
  const nav = document.querySelector('[data-menu]');
  const burger = nav && nav.querySelector('[data-menu-burger]');
  if (!nav) return;
  /* abre e fecha o painel no celular */
  if (burger) {
    const fechar = () => { nav.removeAttribute('data-aberto'); burger.setAttribute('aria-expanded', 'false'); };
    burger.addEventListener('click', () => {
      const aberto = nav.toggleAttribute('data-aberto');
      burger.setAttribute('aria-expanded', aberto ? 'true' : 'false');
    });
    nav.querySelectorAll('a').forEach((a) => a.addEventListener('click', fechar));
    document.addEventListener('click', (ev) => { if (!nav.contains(ev.target)) fechar(); });
    document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') fechar(); });
  }
  /* depois da primeira dobra o menu troca de cor, para ter contraste nas seções claras */
  /* o menu e sempre o mesmo: assim que a pagina sai do topo ele sobe para a borda da
     tela e troca de cor. Nao existe um segundo menu entrando. */
  /* o verde escuro do menu some em cima de uma secao de fundo escuro. Quando uma delas
     passa debaixo da barra, o menu volta ao branco, e o CSS faz a troca com transicao. */
  const escuras = Array.from(document.querySelectorAll('[data-fundo="escuro"]'));

  const marcar = () => {
    if (scrollY > 24) nav.setAttribute('data-rolado', '');
    else nav.removeAttribute('data-rolado');

    const barra = nav.getBoundingClientRect();
    const meio = barra.top + barra.height / 2;
    const emEscuro = escuras.some((sec) => {
      const r = sec.getBoundingClientRect();
      return r.top <= meio && r.bottom >= meio;
    });
    if (emEscuro) nav.setAttribute('data-claro', '');
    else nav.removeAttribute('data-claro');
  };
  marcar();
  addEventListener('scroll', marcar, { passive: true });
  addEventListener('resize', marcar);
})();
/* ===== fim do menu ===== */

/* ===== efeitos ===== */

/* efeito: painel-negociacoes (próprio) */
/* Lê o dados/negociacoes.js e reescreve o quadro da seção "Quem está pedindo
   cotação agora": os números, a barra das ativas, a data, a lista de países e os
   pedidos. Roda antes dos contadores e do tempo-relativo, para os dois já
   trabalharem em cima dos dados novos. Sem o arquivo, fica o que está no HTML,
   que é a última versão conhecida. */
(() => {
  const dados = window.NEGOCIACOES;
  const quadro = document.querySelector('[data-negociacoes]');
  if (!dados || !quadro) return;
  const n = dados.numeros || {};
  const br = (v) => v.toLocaleString('pt-BR');

  const contadores = quadro.querySelectorAll('[data-contador]');
  [['ativas', 0], ['novas', 1], ['negociando', 2]].forEach(([chave, i]) => {
    if (contadores[i] && typeof n[chave] === 'number') {
      contadores[i].dataset.contador = n[chave];
      contadores[i].textContent = br(n[chave]);
    }
  });

  if (typeof n.ativas === 'number' && n.ativas > 0) {
    ['novas', 'negociando'].forEach((chave) => {
      if (typeof n[chave] !== 'number') return;
      const parte = (n[chave] / n.ativas) * 100;
      const texto = parte.toFixed(1).replace('.', ',') + '%';
      const pct = quadro.querySelector('[data-negociacoes-pct="' + chave + '"]');
      if (pct) pct.textContent = texto;
      const faixa = quadro.querySelector('[data-negociacoes-barra="' + chave + '"]');
      if (faixa) faixa.style.flexBasis = parte + '%';
    });
    const barra = quadro.querySelector('.pbarra');
    if (barra) barra.setAttribute('aria-label', 'Das ' + br(n.ativas) + ' negociações ativas, ' + br(n.novas) + ' são solicitações novas e ' + br(n.negociando) + ' estão em negociação');
  }

  const fechadas = quadro.querySelector('[data-negociacoes-fechadas]');
  if (fechadas && typeof n.concluidas === 'number' && typeof n.inativas === 'number') {
    fechadas.textContent = n.concluidas + (n.concluidas === 1 ? ' negociação concluída' : ' negociações concluídas')
      + ' e ' + n.inativas + (n.inativas === 1 ? ' inativa' : ' inativas');
  }

  const dia = quadro.querySelector('[data-negociacoes-data]');
  if (dia && dados.data) {
    const [ano, mes, d] = dados.data.split('-');
    dia.setAttribute('datetime', dados.data);
    dia.textContent = d + '/' + mes + '/' + ano;
  }

  const pedidos = Array.isArray(dados.pedidos) ? dados.pedidos : [];
  const lista = quadro.querySelector('[data-negociacoes-lista]');
  if (lista && pedidos.length) {
    lista.textContent = '';
    pedidos.forEach((item) => {
      const li = document.createElement('li');
      li.className = 'pped';
      li.dataset.tags = item.tags || '';
      const pais = document.createElement('span');
      pais.className = 'pped__pais';
      const sigla = document.createElement('span');
      sigla.className = 'pped__sigla';
      sigla.setAttribute('aria-hidden', 'true');
      sigla.textContent = item.sigla || '';
      pais.append(sigla, document.createTextNode(item.pais || ''));
      const corpo = document.createElement('span');
      corpo.className = 'pped__corpo';
      const forte = document.createElement('b');
      forte.textContent = item.assunto || '';
      corpo.appendChild(forte);
      if (item.detalhe) {
        const det = document.createElement('span');
        det.className = 'pped__det';
        det.textContent = item.detalhe;
        corpo.appendChild(det);
      }
      const quando = document.createElement('time');
      quando.className = 'pped__quando';
      quando.setAttribute('data-desde', '');
      if (item.data) {
        const [ano, mes, d] = item.data.split('-');
        quando.setAttribute('datetime', item.data);
        quando.textContent = d + '/' + mes + '/' + ano;
      }
      li.append(pais, corpo, quando);
      lista.appendChild(li);
    });
  }

  /* de onde chegaram: a conta sai da própria lista de pedidos */
  const paises = quadro.querySelector('[data-negociacoes-paises]');
  if (paises && pedidos.length) {
    const conta = new Map();
    pedidos.forEach((item) => { if (item.pais) conta.set(item.pais, (conta.get(item.pais) || 0) + 1); });
    const ordem = [...conta.entries()].sort((a, b) => b[1] - a[1]);
    const maior = ordem[0][1];
    paises.textContent = '';
    ordem.forEach(([pais, quantas]) => {
      const li = document.createElement('li');
      const nome = document.createElement('span');
      nome.className = 'ppais__nome';
      nome.textContent = pais;
      const barra = document.createElement('span');
      barra.className = 'ppais__barra';
      const dentro = document.createElement('i');
      dentro.style.width = (quantas / maior) * 100 + '%';
      barra.appendChild(dentro);
      const valor = document.createElement('b');
      valor.textContent = quantas;
      li.append(nome, barra, valor);
      paises.appendChild(li);
    });
    const nota = paises.closest('.pcard').querySelector('.pcard__nota');
    if (nota) nota.textContent = 'últimos ' + pedidos.length + ' pedidos';
  }

  const total = quadro.querySelector('[data-filtro-total]');
  const vistos = quadro.querySelector('[data-filtro-conta]');
  if (pedidos.length) {
    if (total) total.textContent = pedidos.length;
    if (vistos) vistos.textContent = pedidos.length;
  }
})();
/* fim do efeito: painel-negociacoes */

/* efeito: filtro-de-pedidos (próprio) */
/* Os botões de produto escondem as linhas que não têm a tag pedida. Sem
   JavaScript os botões não aparecem, e a lista fica inteira, que é o estado certo. */
(() => {
  const grupo = document.querySelector('[data-filtro-pedidos]');
  const lista = document.querySelector('[data-negociacoes-lista]');
  if (!grupo || !lista) return;
  const conta = document.querySelector('[data-filtro-conta]');
  const botoes = [...grupo.querySelectorAll('[data-filtro]')];
  grupo.hidden = false;
  grupo.addEventListener('click', (e) => {
    const botao = e.target.closest('[data-filtro]');
    if (!botao) return;
    const alvo = botao.dataset.filtro;
    botoes.forEach((b) => b.setAttribute('aria-pressed', String(b === botao)));
    let vistos = 0;
    [...lista.children].forEach((li) => {
      const tem = !alvo || (' ' + (li.dataset.tags || '') + ' ').includes(' ' + alvo + ' ');
      li.hidden = !tem;
      if (tem) vistos++;
    });
    if (conta) conta.textContent = vistos;
  });
})();
/* fim do efeito: filtro-de-pedidos */
/* efeito: base */
(() => {
  document.documentElement.classList.add('js');
  const aoCarregar = () => {
    if (!window.gsap) { document.documentElement.classList.remove('js'); return; }
    if (window.ScrollTrigger && document.fonts) document.fonts.ready.then(() => window.ScrollTrigger.refresh());
  };
  if (document.readyState === 'complete') aoCarregar(); else window.addEventListener('load', aoCarregar, { once: true });
  if (window.ScrollTrigger) {
    window.ScrollTrigger.addEventListener('refreshInit', () => window.ScrollTrigger.sort((a, b) => {
      if (!a.trigger || !b.trigger || a.trigger === b.trigger) return 0;
      return a.trigger.compareDocumentPosition(b.trigger) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
    }));
  }
  if (window.CriativiaAtrasado && window.gsap) {
    requestAnimationFrame(() => {
      const { gsap, ScrollTrigger } = window;
      if (ScrollTrigger) {
        ScrollTrigger.refresh();
        ScrollTrigger.getAll().forEach((st) => {
          if (st.vars.scrub || st.vars.pin || !st.trigger || st.progress > 0 || !st.vars.onEnter) return;
          const r = st.trigger.getBoundingClientRect();
          if (r.top < innerHeight && r.bottom > 0) st.vars.onEnter(st);
        });
      }
      for (let volta = 0; volta < 5; volta++) {
        const andando = gsap.globalTimeline.getChildren(false, true, true).filter((a) => !a.paused() && a.repeat() === 0 && a.progress() < 1);
        if (!andando.length) break;
        andando.forEach((a) => a.progress(1));
      }
    });
  }
})();
/* fim do efeito: base */

/* efeito: rolagem-suave */
(() => {
  const Lenis = window.Lenis;
  if (!Lenis || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const lenis = new Lenis({ duration: 1.2 });
  const { gsap, ScrollTrigger } = window;
  if (gsap && ScrollTrigger) {
    gsap.registerPlugin(ScrollTrigger);
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((tempo) => lenis.raf(tempo * 1000));
    gsap.ticker.lagSmoothing(0);
  } else {
    const quadro = (tempo) => { lenis.raf(tempo); requestAnimationFrame(quadro); };
    requestAnimationFrame(quadro);
  }
  document.querySelectorAll('a[href^="#"]').forEach((link) => link.addEventListener('click', (ev) => {
    const id = link.getAttribute('href');
    const alvo = id.length > 1 && document.querySelector(id);
    if (!alvo) return;
    ev.preventDefault();
    lenis.scrollTo(alvo);
  }));
  window.lenis = lenis;
})();
/* fim do efeito: rolagem-suave */

/* efeito: entrada-ao-rolar */
(() => {
  const { gsap, ScrollTrigger } = window;
  const blocos = document.querySelectorAll('[data-entra]');
  if (!gsap || !ScrollTrigger || !blocos.length) return;
  gsap.registerPlugin(ScrollTrigger);
  gsap.matchMedia().add('(prefers-reduced-motion: no-preference)', () => {
    ScrollTrigger.batch(blocos, {
      start: 'top 80%',
      onEnter: (lote) => gsap.fromTo(lote, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.8, ease: 'expo.out', stagger: 0.08, overwrite: true }),
      onLeaveBack: (lote) => gsap.to(lote, { opacity: 0, y: 14, duration: 0.3, ease: 'power1.in', stagger: 0.03, overwrite: true })
    });
  });
})();
/* fim do efeito: entrada-ao-rolar */

/* efeito: entrada-em-cascata */
(() => {
  const { gsap, ScrollTrigger } = window;
  const grupos = [...document.querySelectorAll('[data-cascata]')];
  if (!gsap || !ScrollTrigger || !grupos.length) return;
  gsap.registerPlugin(ScrollTrigger);
  gsap.matchMedia().add('(prefers-reduced-motion: no-preference)', () => {
    const entradas = grupos.map((grupo) => {
      /* no celular o card ocupa a largura toda: encolher a escala na entrada o
         deixava mais estreito que o texto ao lado, como se estivesse desalinhado */
      const estreito = matchMedia('(max-width: 767px)').matches;
      const tl = gsap.timeline({ paused: true }).fromTo(grupo.children,
        { opacity: 0, y: 14, scale: estreito ? 1 : 0.96 },
        { opacity: 1, y: 0, scale: 1, duration: 0.8, ease: 'expo.out', stagger: 0.07 });
      ScrollTrigger.create({
        trigger: grupo, start: 'top 80%',
        onEnter: () => tl.timeScale(1).play(),
        onLeaveBack: () => tl.timeScale(2.5).reverse()
      });
      return tl;
    });
    return () => entradas.forEach((tl) => tl.progress(1).kill());
  });
})();
/* fim do efeito: entrada-em-cascata */

/* efeito: troca-de-idioma (próprio) — PT/EN sem recarregar a página e sem serviço externo */
(() => {
  const grupo = document.querySelector('[data-idioma]');
  if (!grupo) return;

  /* O inglês de cada texto da página. A chave é o texto em português, exatamente como
     ele está no HTML. O que não estiver aqui continua em português. */
  const EN = {
    /* seção negociacoes */
    'Demanda do mercado': 'Market demand',
    'Quem está pedindo cotação agora': 'Who is asking for a quote right now',
    'A Agrosementes também recebe pedidos pela B2Brazil, a plataforma brasileira de comércio exterior. Este é o quadro da nossa conta por lá.': 'Agrosementes also receives requests through B2Brazil, the Brazilian foreign trade platform. This is the picture of our account there.',
    'Central de negociações': 'Negotiation central',
    'Ativas': 'Active', 'Novas': 'New', 'Em negociação': 'Under negotiation',
    'Fora das ativas,': 'Outside the active ones,',
    '4 negociações concluídas e 2 inativas': '4 closed and 2 inactive negotiations',
    '. Conta verificada da Agrosementes · dados de': '. Agrosementes verified account · data from',
    'De onde chegaram': 'Where they came from', 'últimos 5 pedidos': 'last 5 requests',
    'Conferir o nosso perfil na B2Brazil': 'Check our B2Brazil profile',
    'Pedidos recentes': 'Recent requests',
    'o nome e o contato de quem pede ficam ocultos': 'buyer names and contacts are hidden',
    'Filtrar os pedidos por produto': 'Filter requests by product',
    'Todos': 'All', 'Soja': 'Soybean', 'Milho': 'Corn',
    'pedidos · o mais novo primeiro': 'requests · newest first',
    'Itália': 'Italy', 'Brasil': 'Brazil',
    'Cotação de soja e milho': 'Soybean and corn quote',
    '25 t de milho e 25 t de soja': '25 t of corn and 25 t of soybean',
    'Cotação de soja GMO': 'GMO soybean quote',
    'Cotação de soja GMO grau 2 e não GMO': 'GMO grade 2 and non-GMO soybean quote',
    'Solicitação de cotação': 'Quote request',
    'Milho branco para consumo humano': 'White corn for human consumption',
    'hoje': 'today', 'ontem': 'yesterday',
    'Agrosementes · Compra, venda e exportação de grãos e sementes': 'Agrosementes · Grain and seed trading, buying, selling and export',
    'Mercado': 'Market', 'Empresa': 'Company', 'Produtos': 'Products', 'Rede': 'Network',
    'Canal Agro': 'Agro Channel', 'Fale com a mesa': 'Talk to the desk',
    'Navegação principal': 'Main navigation', 'Agrosementes, página inicial': 'Agrosementes, home',
    'Abrir menu': 'Open menu', 'Idioma do site': 'Site language',
    'Plantando': 'Planting', 'um': 'a', 'futuro': 'better', 'melhor': 'future',
    'Plantando um futuro melhor': 'Planting a better future',
    'Compra, venda e exportação de grãos e sementes —': 'Buying, selling and exporting grain and seed —',
    'de Sinop (MT) para o Brasil, a Argentina e o Paraguai.': 'from Sinop (MT) to Brazil, Argentina and Paraguay.',
    'Ver cotações': 'See prices', 'Mercado agora': 'Market right now', 'Cotações ao vivo': 'Live prices',
    'Soja · Chicago': 'Soybean · Chicago', 'CBOT jan/27 · US$/bushel': 'CBOT Jan/27 · US$/bushel',
    'Dólar comercial': 'US dollar', 'USD/BRL': 'USD/BRL', 'Soja Paranaguá': 'Soybean Paranaguá',
    'Esalq/B3 · R$/saca': 'Esalq/B3 · R$/bag', 'Ao vivo': 'Live', 'ao vivo': 'live',
    'Mesa de cotações': 'Price desk',
    'Chicago, B3, físico em Paranaguá e câmbio num só lugar. O gráfico e as cotações atualizam sozinhos enquanto a página fica aberta.': 'Chicago, B3, the physical market in Paranaguá and FX in one place. The chart and the quotes update on their own while the page is open.',
    'Atualizado às': 'Updated at', 'às 10:46': 'at 10:46',
    'USD/BRL · referência do dia': 'USD/BRL · reference of the day',
    'Esalq/B3 · R$/saca de 60 kg': 'Esalq/B3 · R$ per 60 kg bag',
    'Soja · gráfico ao vivo': 'Soybean · live chart',
    'candles · 1 h · fuso de Cuiabá': 'candles · 1 h · Cuiabá time',
    'ao vivo · TradingView': 'live · TradingView', 'Grãos & câmbio': 'Grain & FX',
    'último · variação': 'last · change', 'Ver o gráfico da soja': 'See the soybean chart',
    'Gráfico de candles da soja, ao vivo': 'Live soybean candlestick chart',
    'Cotações ao vivo de grãos e câmbio': 'Live grain and FX prices',
    'Vencimentos · Soja · Bolsa de Chicago (CBOT)': 'Contracts · Soybean · Chicago Board of Trade (CBOT)',
    'Fonte: CME Group · US$/bushel · fechamento de referência': 'Source: CME Group · US$/bushel · reference close',
    'Contrato': 'Contract', 'Fechamento': 'Close', 'Variação': 'Change',
    'Janeiro/27': 'January/27', 'Março/27': 'March/27', 'Maio/27': 'May/27', 'Julho/27': 'July/27',
    'Chicago em reais por saca': 'Chicago in reais per bag',
    'Conta rápida com o dólar de agora': 'Quick math with today\u2019s dollar',
    'Soja': 'Soybean', 'Milho': 'Corn', 'Sorgo': 'Sorghum', 'Milheto': 'Millet', 'Feijão': 'Beans',
    'Trigo mourisco': 'Buckwheat', 'Farelo de soja': 'Soybean meal', 'Óleo degomado': 'Degummed oil',
    'Óleo de soja degomado': 'Degummed soybean oil', 'Sementes': 'Seeds', 'Fertilizantes': 'Fertilizers',
    '/saca': '/bag', 'Chicago': 'Chicago', 'Prêmio Paranaguá · US$/bu': 'Paranaguá premium · US$/bu',
    'Bushels por saca de 60 kg': 'Bushels per 60 kg bag', 'Dólar agora': 'Dollar now',
    'Quanto custa o frete da sua carga': 'What the freight on your load costs',
    'O piso mínimo que a lei manda pagar ao transportador. Serve de base para a negociação.': 'The legal minimum the carrier must be paid. It is the starting point for the negotiation.',
    'Tabela ANTT · Portaria SUROC nº 22/2026': 'ANTT table · SUROC Ordinance no. 22/2026',
    'De onde sai a carga': 'Where the load leaves from',
    'Sinop – MT (matriz)': 'Sinop – MT (head office)', 'Santarém – PA': 'Santarém – PA',
    'Barracão – PR': 'Barracão – PR', 'Nova Andradina – MS': 'Nova Andradina – MS',
    'Jaguarão – RS': 'Jaguarão – RS', 'Para onde vai': 'Where it goes',
    'Porto de Santos – SP': 'Port of Santos – SP', 'Porto de Paranaguá – PR': 'Port of Paranaguá – PR',
    'Porto de Miritituba – PA': 'Port of Miritituba – PA', 'Porto de Santarém – PA': 'Port of Santarém – PA',
    'Rondonópolis – MT': 'Rondonópolis – MT', 'Rio Verde – GO': 'Rio Verde – GO',
    'Outro destino…': 'Another destination…', 'Distância da viagem': 'Trip distance',
    'Preenche sozinho quando você escolhe um destino da lista.': 'Fills in by itself when you pick a destination from the list.',
    'Tipo de caminhão': 'Truck type',
    'Toco · leva até 12 t': 'Single axle · carries up to 12 t',
    'Truck · leva até 20 t': 'Twin axle · carries up to 20 t',
    'Carreta · leva até 28 t': 'Semi-trailer · carries up to 28 t',
    'Carreta · leva até 33 t': 'Semi-trailer · carries up to 33 t',
    'Carreta LS · leva até 37 t': 'Semi-trailer LS · carries up to 37 t',
    'Bitrem · leva até 37 t': 'B-train · carries up to 37 t',
    'Rodotrem · leva até 45 t': 'Road train · carries up to 45 t',
    'Na dúvida, deixe o bitrem: é o mais usado para grão.': 'In doubt, leave the B-train: it is the one most used for grain.',
    'Você paga pela viagem': 'You pay for the trip',
    'só a ida, caminhão cheio': 'one way only, full truck',
    'Isso dá, por tonelada': 'That comes to, per tonne',
    'dividido pela carga do caminhão': 'divided by the truck load',
    'Isso dá, por saca': 'That comes to, per bag', 'saca de 60 kg': '60 kg bag',
    'Negociar esse frete': 'Negotiate this freight',
    'Gráfico e cotações ao vivo: TradingView. Valores das calculadoras são de referência — não constituem oferta.': 'Live chart and quotes: TradingView. The calculator figures are for reference only — they are not an offer.',
    'A TV do agronegócio rodando aqui dentro, sem você sair da página: boletins de mercado ao vivo, previsão do tempo para as regiões produtoras, safra e entrevistas com quem entende — 24 horas por dia, direto para quem vive o campo.': 'Agribusiness TV running right here, without leaving the page: live market reports, weather for the growing regions, crop news and interviews with people who know the field — 24 hours a day.',
    'Boletins de mercado ao longo do pregão': 'Market reports throughout the trading session',
    'Previsão do tempo para as regiões produtoras': 'Weather for the growing regions',
    'Entrevistas com produtores, analistas e indústria': 'Interviews with farmers, analysts and industry',
    'Safra e logística acompanhadas de perto': 'Crop and logistics followed closely',
    'Assistir em tela cheia': 'Watch full screen',
    'Assistir ao Canal Agro ao vivo': 'Watch the Agro Channel live',
    'Transmissão do Canal Agro': 'Agro Channel broadcast',
    'Uma empresa de família com os pés na lavoura.': 'A family company with its feet in the field.',
    'Desde 2000 a Agrosementes compra, vende e comercializa grãos e sementes, com matriz em Sinop, um dos maiores polos do agronegócio brasileiro.': 'Since 2000 Agrosementes has bought, sold and traded grain and seed, with its head office in Sinop, one of the biggest agribusiness hubs in Brazil.',
    'Trabalhamos com': 'We work with', 'operações casadas': 'back-to-back deals',
    ': compra e venda simultâneas, que dão agilidade à negociação e segurança para os dois lados.': ': buying and selling at the same time, which speeds up the deal and protects both sides.',
    'Todo negócio é formalizado em contrato assinado. É assim que construímos mais de duas décadas de relacionamento no campo.': 'Every deal is formalised in a signed contract. That is how we built more than two decades of relationships in the field.',
    'ano em que a operação familiar começou em Sinop': 'the year the family operation started in Sinop',
    'países: Brasil, Argentina e Paraguai': 'countries: Brazil, Argentina and Paraguay',
    'estados brasileiros com negócios ativos': 'Brazilian states with active business',
    'foto documental · em breve': 'documentary photo · coming soon',
    'Foto da lavoura — em breve': 'Field photo — coming soon',
    'Como uma carga sai da sua fazenda': 'How a load leaves your farm',
    'O produtor entrega na porteira, a gente cuida do resto e acompanha cada etapa de perto.': 'The farmer delivers at the gate, we take care of the rest and follow every step closely.',
    'Negociação': 'Negotiation',
    'Preço, volume e prazo fechados com a mesa e registrados em contrato assinado.': 'Price, volume and deadline closed with the desk and put in a signed contract.',
    'Classificação': 'Grading',
    'Nosso classificador confere o grão na fazenda antes de qualquer caminhão carregar.': 'Our grader checks the grain on the farm before any truck is loaded.',
    'Carga FOB': 'FOB load',
    'A mercadoria é entregue na fazenda; o transporte fica por conta do comprador.': 'The goods are delivered on the farm; transport is on the buyer.',
    'Destino': 'Destination',
    'Acompanhamos a carga até o destino, no mercado interno ou na exportação.': 'We follow the load to its destination, in the home market or in export.',
    'Negociação da carga com a mesa': 'Negotiating the load with the desk',
    'Classificação do grão na fazenda': 'Grading the grain on the farm',
    'Carga FOB saindo da fazenda': 'FOB load leaving the farm',
    'Carga chegando ao destino de exportação': 'Load arriving at the export destination',
    'O que a gente negocia': 'What we trade',
    'Grãos padrão e fora de padrão, derivados, sementes e fertilizantes. Também atendemos pedidos específicos.': 'Standard and off-standard grain, by-products, seed and fertilizers. We also take specific requests.',
    'Grão · padrão e avariada': 'Grain · standard and damaged',
    'Compra no campo, venda para indústria e exportação.': 'Bought in the field, sold to industry and export.',
    'Negociar agora': 'Negotiate now', 'Grão · pronta entrega': 'Grain · prompt delivery',
    'Padrão e pronta entrega para o mercado interno.': 'Standard and prompt delivery for the home market.',
    'Grão · nutrição animal': 'Grain · animal feed',
    'Sorgo vermelho para nutrição animal.': 'Red sorghum for animal feed.',
    'Grão · mercado interno': 'Grain · home market',
    'Compra e venda para o mercado interno.': 'Buying and selling for the home market.',
    'Insumo · solo e foliar': 'Input · soil and foliar',
    'Linha de solo e foliar. Peça a recomendação para a sua área.': 'Soil and foliar line. Ask for the recommendation for your area.',
    'Produto anterior': 'Previous product', 'Próximo produto': 'Next product',
    'Soja a granel': 'Bulk soybean', 'Milho a granel': 'Bulk corn', 'Sorgo a granel': 'Bulk sorghum',
    'Feijão a granel': 'Bulk beans', 'Sacas de fertilizantes': 'Bags of fertilizer',
    'Ofertas da semana': 'This week\u2019s lots',
    'Lotes disponíveis para pronta entrega. Os volumes mudam rápido — confirme pelo WhatsApp.': 'Lots available for prompt delivery. Volumes move fast — confirm on WhatsApp.',
    'Ver todas as ofertas': 'See all lots', 'Disponível': 'Available',
    'Arraste para o lado': 'Drag sideways',
    'A transmissão ao vivo entra assim que o endereço do canal for configurado.': 'The live stream goes in as soon as the channel address is set.',
    'Trigo mourisco · sacas de 40 kg': 'Buckwheat · 40 kg bags',
    'Quero trigo mourisco': 'I want buckwheat',
    'Milho padrão · pronta entrega': 'Standard corn · prompt delivery',
    'Quero milho padrão': 'I want standard corn',
    'Lote de trigo mourisco ensacado, pronto para carregamento': 'Lot of bagged buckwheat, ready to load',
    'Lote de milho padrão': 'Lot of standard corn',
    'De Sinop até Santiago del Estero': 'From Sinop to Santiago del Estero',
    'Oito praças de operação e negócios em onze estados. Onde tem grão para mover, a gente está perto.': 'Eight operating bases and business in eleven states. Wherever there is grain to move, we are close by.',
    'Abrir no mapa ↗': 'Open in maps ↗', 'Brasil': 'Brazil', 'Argentina': 'Argentina',
    'Paraguai': 'Paraguay', '5 praças': '5 bases', '2 praças': '2 bases', '1 praça': '1 base',
    'Sinop · MT (matriz)': 'Sinop · MT (head office)', 'Santarém · PA': 'Santarém · PA',
    'Barracão · PR': 'Barracão · PR', 'Jaguarão · RS': 'Jaguarão · RS',
    'Nova Andradina · MS': 'Nova Andradina · MS', 'Também com operações em': 'Also operating in',
    'Goiás': 'Goiás', 'Tocantins': 'Tocantins', 'Santa Catarina': 'Santa Catarina',
    'São Paulo': 'São Paulo', 'Bahia': 'Bahia', 'Rondônia': 'Rondônia',
    'Charata': 'Charata', 'Santiago del Estero': 'Santiago del Estero', 'Assunção': 'Asunción',
    'Sinop · MT — matriz': 'Sinop · MT — head office',
    'Av. Magda de Cássia Pissinatti, 1312 · Residencial Florença': 'Av. Magda de Cássia Pissinatti, 1312 · Residencial Florença',
    'Mapa da América do Sul com as oito praças de operação da Agrosementes': 'Map of South America with the eight Agrosementes operating bases',
    'Fachada da matriz da Agrosementes em Sinop, Mato Grosso': 'Front of the Agrosementes head office in Sinop, Mato Grosso',
    'Abrir o mapa da sede em Sinop, MT, numa nova aba': 'Open the head office map in Sinop, MT, in a new tab',
    'No que a gente acredita': 'What we believe in',
    'Mais de duas décadas movendo grão perto de quem produz. Trabalhamos com negócio transparente, do primeiro contato ao contrato assinado, e com gente que entende de lavoura dos dois lados da mesa. Estes são os princípios que guiam cada operação da\u00a0Agrosementes.': 'More than two decades moving grain close to the people who grow it. We work with transparent deals, from the first contact to the signed contract, and with people who know farming on both sides of the table. These are the principles behind every Agrosementes deal.',
    'Missão': 'Mission',
    'Grãos e sementes de qualidade, fortalecendo a parceria com o campo.': 'Quality grain and seed, strengthening the partnership with the field.',
    'Visão': 'Vision',
    'Ser referência no agronegócio e ajudar o setor a crescer.': 'To be a reference in agribusiness and help the sector grow.',
    'Qualidade': 'Quality',
    'Do grão à logística, cada carga nos padrões mais altos.': 'From grain to logistics, every load to the highest standard.',
    'Ética': 'Ethics',
    'Toda operação em contrato assinado. Legalidade inegociável.': 'Every deal in a signed contract. Legality is non-negotiable.',
    'Parceria': 'Partnership',
    'Relações de longo prazo com produtores, fornecedores e clientes.': 'Long-term relationships with farmers, suppliers and clients.',
    'Sustentabilidade': 'Sustainability',
    'Práticas que reduzem o impacto e fortalecem a economia local.': 'Practices that cut the impact and strengthen the local economy.',
    'Técnico classificando uma amostra de soja numa balança, no pátio da unidade': 'Technician grading a soybean sample on a scale, in the yard',
    'Navio graneleiro sendo carregado de grãos no porto': 'Bulk carrier being loaded with grain at the port',
    'Colheitadeira descarregando grãos na carroceria do caminhão, na lavoura': 'Combine unloading grain into the truck body, in the field',
    'Produtor e comprador assinando o contrato de compra na mesa do escritório': 'Farmer and buyer signing the purchase contract at the office desk',
    'Saca de aniagem aberta, cheia de grãos de soja': 'Open burlap bag full of soybeans',
    'Lavoura de soja ao entardecer, com o horizonte aberto': 'Soybean field at dusk, with an open horizon',
    'Conteúdo e notícias do agro': 'Agribusiness news and content',
    'As manchetes mais recentes do mercado e da safra, atualizadas automaticamente ao longo do dia.': 'The latest headlines from the market and the crop, updated automatically through the day.',
    'Ver mais conteúdos': 'See more content', 'Ler mais': 'Read more',
    'Notícias Agrícolas': 'Notícias Agrícolas', 'Reuters': 'Reuters', 'Cepea': 'Cepea',
    'Lula sanciona com três vetos lei de renegociação das dívidas rurais; juros variam de 5% a 12% ao ano': 'Lula signs the rural debt renegotiation law with three vetoes; interest ranges from 5% to 12% a year',
    'Tesouro anuncia emissão de primeiro título soberano em iuanes': 'Treasury announces the first sovereign bond issue in yuan',
    'China e Rússia prometem estreitar coordenação estratégica em negociações sobre segurança em Pequim': 'China and Russia promise closer strategic coordination in security talks in Beijing',
    'Café recua mais de 1% em NY e Londres nesta terça-feira, com oferta global no radar': 'Coffee falls more than 1% in NY and London on Tuesday, with global supply in focus',
    'Açúcar/Cepea: oferta restrita sustenta alta dos preços no mercado paulista': 'Sugar/Cepea: tight supply holds prices up in the São Paulo market',
    'Etanol/Cepea: início de dezembro é marcado por baixa liquidez': 'Ethanol/Cepea: early December marked by low liquidity',
    'Ler no Notícias Agrícolas': 'Read on Notícias Agrícolas',
    'Manchetes e imagens de': 'Headlines and images from',
    '. Cada card abre a matéria no site da fonte.': '. Each card opens the story on the source site.',
    'Câmbio': 'Currency', 'Tempo e clima': 'Weather',
    'Política agrícola': 'Farm policy', 'Agronegócio': 'Agribusiness',
    'Boletim de mercado, tempo e safra · 24 h no ar': 'Market, weather and crop news · on air 24/7',

    'Tem grão para vender': 'Do you have grain to sell', 'ou precisa comprar?': 'or do you need to buy?',
    'Fale direto com a mesa — compra, venda, frete e exportação. A gente responde no mesmo dia útil, passa preço e condição na hora e': 'Talk straight to the desk — buying, selling, freight and export. We answer on the same business day, give you price and terms right away and',
    'acompanha do primeiro contato ao contrato assinado.': 'follow it from the first contact to the signed contract.',
    'Ligar para a mesa': 'Call the desk',
    'Insumos agrícolas e cereais. Compra, venda e exportação de grãos e sementes desde 2000.': 'Agricultural inputs and grain. Buying, selling and exporting grain and seed since 2000.',
    'Sobre nós': 'About us', 'Como trabalhamos': 'How we work', 'Nossa sede': 'Our head office',
    'Ofertas': 'Lots', 'Sorgo e milheto': 'Sorghum and millet', 'Contato': 'Contact',
    'WhatsApp da mesa': 'Desk WhatsApp', 'Sinop · MT': 'Sinop · MT',
    'Área restrita (SGC)': 'Restricted area (SGC)',
    '© 2026 Agrosementes. Todos os direitos reservados.': '© 2026 Agrosementes. All rights reserved.',
    'Cotações para referência. Não constituem oferta.': 'Prices for reference. They are not an offer.',
    'Mesa de negócios': 'Trading desk', 'Monte o seu pedido': 'Build your request',
    'Leva menos de um minuto. A mensagem chega pronta no WhatsApp da mesa, com tudo o que você escolher aqui.': 'It takes less than a minute. The message arrives ready on the desk\u2019s WhatsApp, with everything you choose here.',
    'Fechar o painel': 'Close the panel', 'Você quer': 'You want',
    'O que você quer fazer': 'What you want to do',
    'Vender': 'Sell', 'tenho produto': 'I have product',
    'Comprar': 'Buy', 'preciso de produto': 'I need product',
    'O produto': 'The product', 'Produto': 'Product', 'opcional': 'optional',
    'Padrão': 'Standard', 'Avariada': 'Damaged', 'Semente': 'Seed',
    'Quanto e onde': 'How much and where', 'Volume': 'Volume',
    'Unidade do volume': 'Volume unit',
    'sacas de 60 kg': '60 kg bags', 'sacas de 40 kg': '40 kg bags',
    'toneladas': 'tonnes', 'caminhões': 'truckloads',
    'Cidade e estado': 'City and state', 'Entrega': 'Delivery', 'Quando': 'When',
    'Imediata': 'Immediate', 'Em até 15 dias': 'Within 15 days', 'Em até 30 dias': 'Within 30 days',
    'A combinar': 'To be agreed', 'Frete': 'Freight',
    'Por conta da Agrosementes': 'Paid by Agrosementes', 'Por minha conta': 'Paid by me',
    'Quer adiantar alguma coisa?': 'Anything you want to tell us up front?',
    'Umidade, impureza, prazo de pagamento, local de carregamento…': 'Moisture, foreign matter, payment terms, loading point…',
    'Ver a mensagem que vai ser enviada': 'See the message that will be sent',
    'Enviar para a mesa': 'Send to the desk', 'Tirar dúvidas agora': 'Ask a question now',
    'Agrosementes': 'Agrosementes'
  };

  const ATRIBUTOS = ['alt', 'placeholder', 'aria-label', 'title'];
  const original = new WeakMap();   // nó de texto -> texto em português
  const origAttr = new WeakMap();   // elemento -> { atributo: valor em português }
  const tituloPt = document.title;

  const trocarTextos = (paraIngles) => {
    const caminhante = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode: (no) => {
        const pai = no.parentNode;
        if (!pai || /^(SCRIPT|STYLE|NOSCRIPT)$/.test(pai.nodeName)) return NodeFilter.FILTER_REJECT;
        return no.nodeValue.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
      }
    });
    const nos = [];
    while (caminhante.nextNode()) nos.push(caminhante.currentNode);
    nos.forEach((no) => {
      if (!original.has(no)) original.set(no, no.nodeValue);
      const pt = original.get(no);
      if (!paraIngles) { no.nodeValue = pt; return; }
      const chave = pt.trim();
      const en = EN[chave];
      if (en) no.nodeValue = pt.replace(chave, en);
    });

    document.querySelectorAll('[alt], [placeholder], [aria-label], [title]').forEach((el) => {
      if (!origAttr.has(el)) {
        const guarda = {};
        ATRIBUTOS.forEach((a) => { if (el.hasAttribute(a)) guarda[a] = el.getAttribute(a); });
        origAttr.set(el, guarda);
      }
      const guarda = origAttr.get(el);
      Object.keys(guarda).forEach((a) => {
        const pt = guarda[a];
        if (!paraIngles) { el.setAttribute(a, pt); return; }
        const en = EN[pt.trim()];
        if (en) el.setAttribute(a, en);
      });
    });

    document.title = paraIngles && EN[tituloPt] ? EN[tituloPt] : tituloPt;
    document.documentElement.lang = paraIngles ? 'en' : 'pt-BR';
    // os blocos que montam texto sozinhos (frete e painel da mesa) leem este aviso
    document.dispatchEvent(new CustomEvent('idioma', { detail: { en: paraIngles } }));
  };

  /* o seletor e um botao com globo e bandeira que abre a lista dos idiomas: a bandeira
     diz o idioma sem a pessoa precisar entender a sigla */
  const botao = grupo.querySelector('[data-idioma-botao]');
  const lista = grupo.querySelector('[data-idioma-lista]');
  const sigla = grupo.querySelector('[data-idioma-sigla]');
  const opcoes = lista ? Array.from(lista.querySelectorAll('button[data-lang]')) : [];
  const NOMES = { pt: 'Português', en: 'English' };

  const fechar = () => { grupo.removeAttribute('data-aberto'); if (botao) botao.setAttribute('aria-expanded', 'false'); };
  const abrir = () => { grupo.setAttribute('data-aberto', ''); if (botao) botao.setAttribute('aria-expanded', 'true'); };

  const aplicar = (lang, guardar) => {
    const en = lang === 'en';
    trocarTextos(en);
    if (sigla) sigla.textContent = lang.toUpperCase();
    if (botao) botao.setAttribute('aria-label', (en ? 'Site language: ' : 'Idioma do site: ') + NOMES[lang]);
    opcoes.forEach((b) => b.setAttribute('aria-current', String(b.dataset.lang === lang)));
    if (guardar) { try { localStorage.setItem('agro-idioma', lang); } catch (e) { /* sem armazenamento */ } };
  };

  if (botao) botao.addEventListener('click', (ev) => {
    ev.stopPropagation();
    if (grupo.hasAttribute('data-aberto')) fechar(); else abrir();
  });
  opcoes.forEach((b) => b.addEventListener('click', () => { aplicar(b.dataset.lang, true); fechar(); }));
  document.addEventListener('click', (ev) => { if (!grupo.contains(ev.target)) fechar(); });
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') fechar(); });

  let guardado = null;
  try { guardado = localStorage.getItem('agro-idioma'); } catch (e) { /* sem armazenamento */ }
  if (!guardado && !/^pt/i.test(navigator.language || '')) guardado = 'en';
  if (guardado === 'en') aplicar('en', false);
})();
/* fim do efeito: troca-de-idioma */

/* efeito: painel-da-mesa (próprio) — o painel lateral que monta a mensagem do WhatsApp */
(() => {
  const painel = document.querySelector('[data-mesa]');
  if (!painel) return;
  const ZAP = 'https://api.whatsapp.com/send?phone=556699155742&text=';

  const q = (s) => painel.querySelector(s);
  const escolhas = { intencao: 'vender', produto: '', qualidade: '' };
  const volume = q('[data-mesa-volume]');
  const unidade = q('[data-mesa-unidade]');
  const cidade = q('[data-mesa-cidade]');
  const entrega = q('[data-mesa-entrega]');
  const frete = q('[data-mesa-frete]');
  const obs = q('[data-mesa-obs]');
  const previa = q('[data-mesa-previa]');
  const enviar = q('[data-mesa-enviar]');

  // ---- a mensagem: só entra na linha o que a pessoa escolheu
  const montar = () => {
    const en = document.documentElement.lang === 'en';
    const comprar = escolhas.intencao === 'comprar';
    // os rótulos da mensagem acompanham o idioma escolhido no menu
    const r = en
      ? { ola: 'Hello, Agrosementes desk!', quero: comprar ? '*I want to buy: ' : '*I want to sell: ',
          padrao: 'grain', qualidade: 'Quality: ', volume: 'Volume: ',
          onde: comprar ? 'Deliver to: ' : 'Product in: ', entrega: 'Delivery: ', frete: 'Freight: ',
          fim: '_Sent from the Agrosementes website._' }
      : { ola: 'Olá, mesa da Agrosementes!', quero: comprar ? '*Quero comprar: ' : '*Quero vender: ',
          padrao: 'grãos', qualidade: 'Qualidade: ', volume: 'Volume: ',
          onde: comprar ? 'Entrega em: ' : 'Produto em: ', entrega: 'Entrega: ', frete: 'Frete: ',
          fim: '_Vim pelo site da Agrosementes._' };
    const produto = escolhas.produto || r.padrao;
    const linhas = [r.ola, ''];
    linhas.push(r.quero + produto + '*');
    if (escolhas.qualidade) linhas.push(r.qualidade + escolhas.qualidade);
    const vol = (volume.value || '').trim();
    if (vol) linhas.push(r.volume + vol + ' ' + unidade.value);
    const cid = (cidade.value || '').trim();
    if (cid) linhas.push(r.onde + cid);
    linhas.push(r.entrega + entrega.value);
    linhas.push(r.frete + frete.value);
    const livre = (obs.value || '').trim();
    if (livre) { linhas.push(''); linhas.push(livre); }
    linhas.push('');
    linhas.push(r.fim);
    return linhas.join('\n');
  };

  const atualizar = () => {
    const texto = montar();
    previa.textContent = texto;
    enviar.href = ZAP + encodeURIComponent(texto);
  };

  // ---- os grupos de escolha: pílulas e os dois botões da intenção
  painel.querySelectorAll('[data-mesa-campo]').forEach((grupo) => {
    const campo = grupo.dataset.mesaCampo;
    grupo.querySelectorAll('button').forEach((botao) => {
      botao.addEventListener('click', () => {
        const ja = botao.getAttribute('aria-pressed') === 'true';
        // a intenção é sempre uma das duas; produto e qualidade podem ser desmarcados
        if (ja && campo === 'intencao') return;
        grupo.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', 'false'));
        if (!ja) botao.setAttribute('aria-pressed', 'true');
        escolhas[campo] = ja ? '' : botao.dataset.valor;
        atualizar();
      });
    });
  });
  [volume, unidade, cidade, entrega, frete, obs].forEach((el) => {
    el.addEventListener('input', atualizar);
    el.addEventListener('change', atualizar);
  });

  const marcar = (campo, valor) => {
    const grupo = painel.querySelector('[data-mesa-campo="' + campo + '"]');
    if (!grupo || !valor) return;
    let achou = false;
    grupo.querySelectorAll('button').forEach((b) => {
      const igual = b.dataset.valor.toLowerCase() === String(valor).toLowerCase();
      b.setAttribute('aria-pressed', igual ? 'true' : 'false');
      if (igual) achou = true;
    });
    if (achou) escolhas[campo] = valor;
  };

  // ---- abrir e fechar
  let quemAbriu = null;
  const abrir = (gatilho) => {
    quemAbriu = gatilho || null;
    if (gatilho) {
      marcar('produto', gatilho.dataset.produto);
      marcar('qualidade', gatilho.dataset.qualidade);
      if (gatilho.dataset.intencao) marcar('intencao', gatilho.dataset.intencao);
    }
    atualizar();
    painel.hidden = false;
    // a trava precisa alcancar a rolagem suave: so o overflow nao segura o Lenis
    document.documentElement.classList.add('mesa-aberta');
    if (window.lenis) window.lenis.stop();
    requestAnimationFrame(() => painel.setAttribute('data-aberto', ''));
    const primeiro = painel.querySelector('.mesa__fechar');
    if (primeiro) setTimeout(() => primeiro.focus(), 60);
  };
  const fechar = () => {
    painel.removeAttribute('data-aberto');
    document.documentElement.classList.remove('mesa-aberta');
    if (window.lenis) window.lenis.start();
    const esconder = () => { painel.hidden = true; };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) esconder();
    else setTimeout(esconder, 320);
    if (quemAbriu) quemAbriu.focus();
  };
  painel.querySelectorAll('[data-mesa-fechar]').forEach((el) => el.addEventListener('click', fechar));
  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && !painel.hidden) fechar();
  });
  // o foco não escapa do painel enquanto ele está aberto
  painel.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Tab') return;
    const focaveis = [...painel.querySelectorAll('a[href], button, input, select, textarea, summary')]
      .filter((el) => !el.disabled && el.offsetParent !== null);
    if (!focaveis.length) return;
    const primeiro = focaveis[0];
    const ultimo = focaveis[focaveis.length - 1];
    if (ev.shiftKey && document.activeElement === primeiro) { ev.preventDefault(); ultimo.focus(); }
    else if (!ev.shiftKey && document.activeElement === ultimo) { ev.preventDefault(); primeiro.focus(); }
  });

  // ---- todo botão de contato passa a abrir o painel. O href do WhatsApp continua
  //      no elemento, então sem JavaScript o clique leva direto para a conversa.
  // delegacao no documento: o carrossel de produtos clona os cards, e os clones
  // nao teriam o escutador se ele fosse preso a cada botao.
  document.addEventListener('click', (ev) => {
    // o caminho do evento é mais confiável que o alvo: um elemento que capturou o
    // ponteiro passa a ser o alvo do clique no lugar do botão
    const caminho = typeof ev.composedPath === 'function' ? ev.composedPath() : [ev.target];
    let botao = caminho.find((el) => el.matches && el.matches('[data-evento="destino"]'));
    if (!botao && ev.clientX) {
      const sob = document.elementFromPoint(ev.clientX, ev.clientY);
      botao = sob && sob.closest ? sob.closest('[data-evento="destino"]') : null;
    }
    if (!botao || painel.contains(botao)) return;
    ev.preventDefault();
    abrir(botao);
  });

  document.addEventListener('idioma', atualizar);
  atualizar();
})();
/* fim do efeito: painel-da-mesa */

/* efeito: entrada-pelos-lados (próprio) — em cada linha, o card entra pelo lado em que ele fica */
(() => {
  const { gsap, ScrollTrigger } = window;
  const grupos = [...document.querySelectorAll('[data-lados]')];
  if (!gsap || !ScrollTrigger || !grupos.length) return;
  gsap.registerPlugin(ScrollTrigger);
  gsap.matchMedia().add('(prefers-reduced-motion: no-preference)', () => {
    const entradas = [];
    grupos.forEach((grupo) => {
      [...grupo.children].forEach((linha) => {
        const pecas = [...linha.children];
        if (!pecas.length) return;
        /* o lado vem da posição real na tela, e não da ordem no HTML:
           nas linhas alternadas a foto e o card trocam de lugar pelo CSS */
        const caixa = linha.getBoundingClientRect();
        const meio = caixa.left + caixa.width / 2;
        /* no celular a linha vira uma coluna so: entrar pelo lado jogaria o card
           56px para fora da tela e abriria rolagem lateral. Ali a entrada e de baixo. */
        const umaColuna = pecas.every((peca) => peca.getBoundingClientRect().width > caixa.width - 2);
        const tl = gsap.timeline({ paused: true });
        pecas.forEach((peca) => {
          const r = peca.getBoundingClientRect();
          const daEsquerda = r.left + r.width / 2 < meio;
          tl.fromTo(peca,
            umaColuna ? { opacity: 0, y: 24 } : { opacity: 0, x: daEsquerda ? -56 : 56 },
            umaColuna ? { opacity: 1, y: 0, duration: 0.9, ease: 'expo.out' }
                      : { opacity: 1, x: 0, duration: 0.9, ease: 'expo.out' }, 0);
        });
        ScrollTrigger.create({
          trigger: linha, start: 'top 85%',
          onEnter: () => tl.timeScale(1).play(),
          onLeaveBack: () => tl.timeScale(2.5).reverse()
        });
        entradas.push(tl);
      });
    });
    return () => entradas.forEach((tl) => tl.progress(1).kill());
  });
})();
/* fim do efeito: entrada-pelos-lados */

/* efeito: contadores */
(() => {
  const numeros = [...document.querySelectorAll('[data-contador]')];
  if (!numeros.length || !('IntersectionObserver' in window)) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const formatar = (el, v) => {
    const casas = +el.dataset.casas || 0;
    return (el.dataset.prefixo || '') + v.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas }) + (el.dataset.sufixo || '');
  };
  const contar = (el) => {
    const alvo = parseFloat(el.dataset.contador) || 0;
    const t0 = performance.now();
    cancelAnimationFrame(el._contagem);
    const passo = (t) => {
      const p = Math.min(1, (t - t0) / 1600);
      el.textContent = formatar(el, alvo * (1 - Math.pow(1 - p, 4)));
      if (p < 1) el._contagem = requestAnimationFrame(passo);
    };
    el._contagem = requestAnimationFrame(passo);
  };
  numeros.forEach((el) => {
    const leitor = document.createElement('span');
    leitor.className = 'contador-leitor';
    leitor.textContent = el.textContent.trim();
    el.after(leitor);
    el.setAttribute('aria-hidden', 'true');
    el.textContent = formatar(el, 0);
  });
  const ver = new IntersectionObserver((es) => es.forEach((e) => {
    if (e.isIntersecting) contar(e.target);
    else if (e.boundingClientRect.top > 0) { cancelAnimationFrame(e.target._contagem); e.target.textContent = formatar(e.target, 0); }
  }), { rootMargin: '0px 0px -20% 0px' });
  numeros.forEach((el) => ver.observe(el));
})();
/* fim do efeito: contadores */

/* efeito: faixa-de-frases */
(() => {
  const faixas = [...document.querySelectorAll('[data-faixa]')];
  if (!faixas.length) return;
  const montar = (faixa) => {
    const trilho = faixa.querySelector('[data-faixa-trilho]');
    const grupo = trilho && trilho.querySelector('[data-faixa-grupo]');
    if (!grupo) return;
    trilho.querySelectorAll('[data-faixa-copia]').forEach((c) => c.remove());
    grupo.querySelectorAll('[data-faixa-repeticao]').forEach((c) => c.remove());
    const itens = [...grupo.children];
    let voltas = 0;
    while (grupo.scrollWidth < faixa.clientWidth && voltas < 10) {
      itens.forEach((item) => {
        const copia = item.cloneNode(true);
        copia.setAttribute('data-faixa-repeticao', '');
        copia.setAttribute('aria-hidden', 'true');
        grupo.appendChild(copia);
      });
      voltas++;
    }
    const copia = grupo.cloneNode(true);
    copia.setAttribute('data-faixa-copia', '');
    copia.setAttribute('aria-hidden', 'true');
    trilho.appendChild(copia);
    const velocidade = +faixa.dataset.velocidade || 60;
    faixa.style.setProperty('--faixa-duracao', (grupo.offsetWidth / velocidade) + 's');
    faixa.setAttribute('data-pronta', '');
  };
  const iniciar = () => faixas.forEach(montar);
  if (document.fonts) document.fonts.ready.then(iniciar); else iniciar();
  let largura = window.innerWidth;
  window.addEventListener('resize', () => {
    if (window.innerWidth === largura) return;
    largura = window.innerWidth;
    iniciar();
  });
  if ('IntersectionObserver' in window) {
    const ver = new IntersectionObserver((es) => es.forEach((e) => e.target.toggleAttribute('data-pausada', !e.isIntersecting)));
    faixas.forEach((f) => ver.observe(f));
  }
})();
/* fim do efeito: faixa-de-frases */

/* efeito: video-hero (próprio) — carrega e roda o vídeo de fundo do hero depois da 1ª interação */
(() => {
  const v = document.querySelector('[data-hero-video]');
  if (!v) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  /* no celular roda o corte vertical, bem mais leve (o arquivo do desktop tem 3,7 MB);
     os dois só entram depois da primeira interação, e a capa segura o lugar se o
     navegador não tocar o vídeo */
  const celular = matchMedia('(max-width: 767px)').matches;
  const fonte = v.querySelector('source[data-src]');
  if (fonte && !fonte.src) {
    fonte.src = (celular && fonte.dataset.srcCelular) ? fonte.dataset.srcCelular : fonte.dataset.src;
    v.load();
  }
  const tocar = () => { v.play().then(() => v.setAttribute('data-ativo', '')).catch(() => {}); };
  if (v.readyState >= 3) tocar(); else v.addEventListener('canplay', tocar, { once: true });
})();
/* fim do efeito: video-hero */

/* efeito: video-perto (próprio) — o vídeo da seção carrega e toca quando chega perto
   da tela, e para quando sai. Assim os vídeos do cliente não pesam na carga da página. */
(() => {
  const videos = Array.from(document.querySelectorAll('[data-video-perto]'));
  if (!videos.length) return;
  const parado = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const ligar = (v) => {
    const fonte = v.querySelector('source[data-src]');
    if (fonte && !fonte.src) { fonte.src = fonte.dataset.src; v.load(); }
    if (parado) return;                       // com movimento reduzido fica só o poster
    const tocar = () => { v.play().then(() => v.setAttribute('data-ativo', '')).catch(() => {}); };
    if (v.readyState >= 3) tocar(); else v.addEventListener('canplay', tocar, { once: true });
  };

  if (!('IntersectionObserver' in window)) { videos.forEach(ligar); return; }
  const olho = new IntersectionObserver((itens) => {
    itens.forEach((item) => {
      const v = item.target;
      if (item.isIntersecting) ligar(v);
      else if (!v.paused) { v.pause(); v.removeAttribute('data-ativo'); }
    });
  }, { rootMargin: '300px 0px' });
  videos.forEach((v) => olho.observe(v));
})();
/* fim do efeito: video-perto */

/* efeito: cotacoes-relogio (próprio) — hora de "atualizado às" */
(() => {
  const alvo = document.querySelector('[data-relogio]');
  if (!alvo) return;
  const tique = () => { alvo.textContent = new Date().toLocaleTimeString('pt-BR'); };
  tique();
  setInterval(tique, 1000);
})();
/* fim do efeito: cotacoes-relogio */

/* efeito: cotacoes-chicago (próprio) — Chicago em reais por saca */
(() => {
  const bloco = document.querySelector('[data-calc-chicago]');
  if (!bloco) return;
  const DOLAR = 5.6887, PREMIO = 1.30; // valores de referência (trocar pelos ao vivo na etapa funcional)
  const cfg = {
    soja:  { chi: 12.58,  bu: 2.2046, rotulo: 'Chicago janeiro/27', unidade: 'US$ 12,5800/bu' },
    milho: { chi: 4.4450, bu: 2.3622, rotulo: 'Milho janeiro/27',   unidade: 'US$ 4,4450/bu' }
  };
  const reais = (n) => 'R$ ' + n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const res = bloco.querySelector('[data-calc-resultado]');
  const rot = bloco.querySelector('[data-chi-rotulo]');
  const val = bloco.querySelector('[data-chi-valor]');
  const bus = bloco.querySelector('[data-bu-valor]');
  const calcular = (p) => {
    const c = cfg[p]; if (!c) return;
    res.textContent = reais((c.chi + PREMIO) * c.bu * DOLAR);
    rot.textContent = c.rotulo;
    val.textContent = c.unidade;
    bus.textContent = '× ' + c.bu.toFixed(4).replace('.', ',');
  };
  bloco.querySelectorAll('[data-calc-produto] button').forEach((b) => b.addEventListener('click', () => {
    bloco.querySelectorAll('[data-calc-produto] button').forEach((x) => x.classList.remove('on'));
    b.classList.add('on');
    calcular(b.dataset.produto);
  }));
  calcular('soja');
})();
/* fim do efeito: cotacoes-chicago */

/* efeito: cotacoes-frete (próprio) — piso mínimo ANTT (granel sólido · carga lotação) */
(() => {
  const bloco = document.querySelector('[data-frete]');
  if (!bloco) return;
  // coeficientes de referência SUROC (CCD R$/km, CC R$, cap. em t) — conferir tabela ANTT vigente
  const antt = {
    2: { ccd: 1.5674, cc: 329.69, cap: 12 }, 3: { ccd: 1.9372, cc: 364.92, cap: 20 },
    4: { ccd: 2.2659, cc: 400.04, cap: 28 }, 5: { ccd: 2.4664, cc: 426.73, cap: 33 },
    6: { ccd: 2.7676, cc: 453.26, cap: 37 }, 7: { ccd: 2.9532, cc: 479.50, cap: 37 },
    9: { ccd: 3.3736, cc: 515.29, cap: 45 }
  };
  const dist = bloco.querySelector('[data-frete-distancia]');
  const veic = bloco.querySelector('[data-frete-veiculo]');
  const dest = bloco.querySelector('[data-frete-destino]');
  const orig = bloco.querySelector('[data-frete-origem]');
  const resumo = bloco.querySelector('[data-frete-resumo]');
  const elTotal = bloco.querySelector('[data-frete-total]');
  const elT = bloco.querySelector('[data-frete-t]');
  const elSc = bloco.querySelector('[data-frete-sc]');
  const reais = (n) => 'R$ ' + n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const semTag = (t) => { const d = document.createElement('div'); d.innerHTML = t; return d.textContent; };
  const calcular = () => {
    const d = +dist.value || 0;
    const a = antt[veic.value] || antt[7];
    const total = a.ccd * d + a.cc;
    const porT = total / a.cap;
    elTotal.textContent = reais(total);
    elT.textContent = reais(porT);
    elSc.textContent = reais(porT * 0.06); // saca de 60 kg
    // a frase em linguagem comum, para quem não lê tabela de frete
    const en = document.documentElement.lang === 'en';
    const onde = dest.value ? semTag(dest.value) : (en ? 'the destination you typed' : 'o destino que você digitou');
    const caminhao = veic.options[veic.selectedIndex].textContent.split('·')[0].trim();
    resumo.innerHTML = en
      ? 'From <b>' + semTag(orig.value) + '</b> to <b>' + onde + '</b> is <b>'
        + d.toLocaleString('pt-BR') + ' km</b>. A full <b>' + caminhao + '</b> carries <b>' + a.cap
        + ' tonnes</b>, and by law the freight on this trip cannot be less than <b>' + reais(total) + '</b>.'
      : 'De <b>' + semTag(orig.value) + '</b> até <b>' + onde + '</b> são <b>'
        + d.toLocaleString('pt-BR') + ' km</b>. Um <b>' + caminhao + '</b> cheio leva <b>' + a.cap
        + ' toneladas</b>, e por lei o frete dessa viagem não pode sair por menos de <b>' + reais(total) + '</b>.';
  };
  dist.addEventListener('input', calcular);
  veic.addEventListener('change', calcular);
  if (orig) orig.addEventListener('change', calcular);
  document.addEventListener('idioma', calcular);
  dest.addEventListener('change', () => {
    const km = dest.options[dest.selectedIndex].dataset.km;
    if (km) dist.value = km;
    calcular();
    if (!km) dist.focus(); // em "outro destino" a pessoa digita a distância
  });
  calcular();
})();
/* fim do efeito: cotacoes-frete */

/* efeito: cotacoes-tradingview (próprio) — carrega os widgets ao vivo só quando a seção aparece */
(() => {
  if (!('IntersectionObserver' in window)) return;
  const FUNDO = '#FFFFFF';
  const configs = {
    fita: {
      src: 'embed-widget-ticker-tape.js',
      dados: {
        symbols: [
          { proName: 'FX_IDC:EURBRL', title: 'Euro' },
          { proName: 'FX_IDC:USDBRL', title: 'Dólar' },
          { proName: 'CAPITALCOM:SOYBEAN', title: 'Soja' },
          { proName: 'CAPITALCOM:CORN', title: 'Milho' },
          { proName: 'CAPITALCOM:WHEAT', title: 'Trigo' },
          { proName: 'CAPITALCOM:SUGAR', title: 'Açúcar' }
        ],
        showSymbolLogo: false, isTransparent: true,
        /* no celular a fita anda (modo 'regular'): no 'adaptive' ela monta uma linha fixa
           e, na largura estreita, a última cotação ficava cortada na borda */
        displayMode: matchMedia('(max-width: 767px)').matches ? 'regular' : 'adaptive',
        colorTheme: 'dark', locale: 'br'
      }
    },
    grafico: {
      src: 'embed-widget-advanced-chart.js',
      dados: {
        autosize: true, symbol: 'CAPITALCOM:SOYBEAN', interval: '60', timezone: 'America/Cuiaba',
        theme: 'light', style: '1', locale: 'br', hide_side_toolbar: true, allow_symbol_change: false,
        save_image: false, withdateranges: true, backgroundColor: FUNDO, gridColor: 'rgba(28,38,20,0.06)',
        support_host: 'https://www.tradingview.com'
      }
    },
    cotacao: {
      src: 'embed-widget-single-quote.js',
      /* uma cotacao por widget: o nome e o valor saem grandes, legiveis de longe */
      dados: { width: '100%', colorTheme: 'light', isTransparent: true, locale: 'br' }
    }
  };
  /* Compensacao da densidade da tela: no iframe da TradingView o viewport interno sai
     dividido pelo devicePixelRatio (medido: caixa de 355px com innerWidth de 118 num
     celular de densidade 3). Por isso o widget desenha so no canto esquerdo da caixa,
     corta as cotacoes e joga o selo da TradingView para o meio da fita. A caixa e
     esticada pela densidade, e quem corta o excesso e o elemento pai, com overflow
     hidden: assim o viewport interno volta a medir a largura real do espaco. */
  /* FATIA: a parte da largura que sobra para o widget depois da esticada (medido num
     celular de densidade 2). O gráfico desenha só nessa parte e é aumentado de volta
     pela escala; a fita e as cotações já ocupam a largura toda e não levam escala. */
  const FATIA = 0.75;
  const densidade = () => {
    if (!matchMedia('(max-width: 767px)').matches) return 1;
    const d = window.devicePixelRatio || 1;
    return d > 1.2 ? Math.min(d * FATIA, 2.25) : 1;
  };
  const montar = (el) => {
    const cfg = configs[el.dataset.tv];
    if (!cfg || el.dataset.pronto) return;
    el.dataset.pronto = '1';
    let dados = el.dataset.tvSimbolo ? Object.assign({}, cfg.dados, { symbol: el.dataset.tvSimbolo }) : cfg.dados;
    const k = densidade();
    /* a esticada vai numa moldura propria: o script da TradingView reescreve o estilo
       da .tradingview-widget-container, e o que fosse posto nela se perderia */
    let onde = el;
    if (k !== 1) {
      el.style.overflow = 'hidden';
      el.style.position = 'relative';
      onde = document.createElement('div');
      onde.className = 'tv-escala';
      /* presa no canto de cima: solta, a moldura esticada ficava centrada no pai e o
         widget desenhava fora da parte visível */
      /* na fita a altura vai esticada pela densidade cheia: assim o viewport de dentro
         fica com a altura real da faixa, e o valor embaixo do nome não sai cortado */
      const kAltura = el.dataset.tv === 'fita' ? k / FATIA : k;
      const kLargura = el.dataset.tv === 'fita' ? k / FATIA : k;
      onde.style.cssText = 'position:absolute;top:0;left:0;transform-origin:0 0;'
        + 'width:calc(100% * ' + kLargura + ');height:calc(100% * ' + kAltura + ');'
        + (el.dataset.tv === 'grafico' ? 'transform:scale(' + (1 / FATIA) + ')' : '');
      el.appendChild(onde);
    }
    const caixa = document.createElement('div');
    caixa.className = 'tradingview-widget-container';
    caixa.style.cssText = 'width:100%;height:100%';
    const widget = document.createElement('div');
    widget.className = 'tradingview-widget-container__widget';
    widget.style.cssText = 'width:100%;height:100%';
    caixa.appendChild(widget);
    const s = document.createElement('script');
    s.src = 'https://s3.tradingview.com/external-embedding/' + cfg.src;
    s.async = true;
    s.textContent = JSON.stringify(dados);
    caixa.appendChild(s);
    onde.appendChild(caixa);
  };
  /* cada widget entra quando chega perto da tela, e nunca antes da primeira interacao */
  /* cada widget entra quando chega perto da tela, e nunca antes da primeira interacao */
  const ver = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return;
    montar(e.target);
    ver.unobserve(e.target);
  }), { rootMargin: '250px' });
  document.querySelectorAll('[data-tv]').forEach((el) => ver.observe(el));
})();
/* fim do efeito: cotacoes-tradingview */

/* efeito: produtos-carrossel (próprio) — carrossel infinito com setas (gira os nós, sem clonar) */
(() => {
  const area = document.querySelector('[data-carrossel]');
  if (!area) return;
  const trilho = area.querySelector('[data-carrossel-trilho]');
  const prev = document.querySelector('[data-carrossel-prev]');
  const next = document.querySelector('[data-carrossel-next]');
  if (!trilho || !prev || !next) return;
  const reduz = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* duplica os cards para preencher sempre o trilho e permitir laço infinito sem buracos.
     O clone copia o href do WhatsApp (já definido antes); só o rastreamento é religado aqui. */
  const originais = Array.from(trilho.children);
  originais.forEach((n, k) => { n.dataset.i = k; });
  const passos = document.querySelector('[data-carrossel-passos]');
  const dica = document.querySelector('[data-carrossel-dica]');
  if (passos) {
    originais.forEach(() => passos.appendChild(document.createElement('i')));
  }
  const conta = document.querySelector('[data-carrossel-conta]');
  const total = document.querySelector('[data-carrossel-total]');
  if (total) total.textContent = originais.length;
  // o índice é contado aqui, e não lido do DOM: assim a barra responde no clique,
  // antes de a animação terminar
  let indice = 0;
  const marcarPasso = () => {
    const n = originais.length;
    indice = ((indice % n) + n) % n;
    if (conta) conta.textContent = indice + 1;
    if (!passos) return;
    [...passos.children].forEach((el, k) => {
      if (k === indice) el.setAttribute('data-aqui', '');
      else el.removeAttribute('data-aqui');
    });
  };
  const andarPasso = (quanto) => { indice += quanto; marcarPasso(); };
  originais.forEach((n) => {
    const c = n.cloneNode(true);
    c.querySelectorAll('[data-evento]').forEach((el) => {
      el.addEventListener('click', () => { (window.dataLayer = window.dataLayer || []).push({ event: el.dataset.evento, origem: el.dataset.origem }); });
    });
    trilho.appendChild(c);
  });
  trilho.querySelectorAll('img').forEach((i) => { i.draggable = false; });

  const passo = () => {
    const card = trilho.querySelector('.produto');
    const gap = parseFloat(getComputedStyle(trilho).columnGap) || 0;
    return card ? card.offsetWidth + gap : trilho.clientWidth * 0.8;
  };

  let pos = 0;              // deslocamento em px (positivo = conteúdo para a esquerda)
  let animando = false;
  let tween = null;
  const g = () => window.gsap;
  const aplicar = () => { trilho.style.transform = 'translate3d(' + (-pos) + 'px,0,0)'; };
  const girarSePreciso = () => {
    const p = passo(); if (!p) return;
    while (pos >= p) { trilho.appendChild(trilho.firstElementChild); pos -= p; }
    while (pos < 0) { trilho.insertBefore(trilho.lastElementChild, trilho.firstElementChild); pos += p; }
    aplicar();
  };

  /* setas */
  const mover = (dir) => {
    if (animando) return;
    const p = passo(); if (!p) return;
    if (dir < 0) { trilho.insertBefore(trilho.lastElementChild, trilho.firstElementChild); pos += p; aplicar(); }
    animando = true;
    const obj = { v: pos };
    const fim = () => { girarSePreciso(); animando = false; };
    if (g() && !reduz) {
      tween = g().to(obj, { v: pos + dir * p, duration: 0.6, ease: 'power3.out', onUpdate: () => { pos = obj.v; aplicar(); }, onComplete: fim });
    } else { pos += dir * p; aplicar(); fim(); }
  };
  // a dica de arrastar sai depois do primeiro uso: ela já cumpriu o papel
  const usou = () => { if (dica) dica.hidden = true; };
  next.addEventListener('click', () => { usou(); andarPasso(1); mover(1); });
  prev.addEventListener('click', () => { usou(); andarPasso(-1); mover(-1); });

  /* arrasto — pega e puxa, com laço contínuo e encaixe ao soltar */
  let presso = false, baseX = 0, basePos = 0, moveu = false, pid = null, recuou = false;
  const descer = (e) => {
    if (e.button != null && e.button > 0) return;
    /* começou em cima de um link ou botão: não captura o ponteiro, senão o clique
       chega no trilho em vez do botão e o painel da mesa não abre */
    if (e.target.closest && e.target.closest('a, button')) return;
    if (tween) { tween.kill(); tween = null; }
    animando = false; presso = true; moveu = false; baseX = e.clientX; basePos = pos; pid = e.pointerId;
    usou();
    try { trilho.setPointerCapture(pid); } catch (_) {}
    trilho.classList.add('arrastando');
  };
  const arrastar = (e) => {
    if (!presso) return;
    const p = passo();
    pos = basePos + (baseX - e.clientX);
    if (Math.abs(baseX - e.clientX) > 4) moveu = true;
    if (p) {
      while (pos >= p) { trilho.appendChild(trilho.firstElementChild); pos -= p; basePos -= p; andarPasso(1); }
      while (pos < 0) { trilho.insertBefore(trilho.lastElementChild, trilho.firstElementChild); pos += p; basePos += p; recuou = true; andarPasso(-1); }
    }
    aplicar();
    e.preventDefault();
  };
  const subir = () => {
    if (!presso) return;
    presso = false; trilho.classList.remove('arrastando');
    if (recuou) { andarPasso(-1); recuou = false; }
    try { if (pid != null) trilho.releasePointerCapture(pid); } catch (_) {}
    const p = passo(); if (!p) return;
    const alvo = pos > p / 2 ? p : 0;
    if (alvo === p) andarPasso(1);
    if (g() && !reduz && alvo !== pos) {
      const obj = { v: pos };
      tween = g().to(obj, { v: alvo, duration: 0.3, ease: 'power2.out', onUpdate: () => { pos = obj.v; aplicar(); }, onComplete: girarSePreciso });
    } else { pos = alvo; girarSePreciso(); }
  };
  trilho.addEventListener('pointerdown', descer);
  trilho.addEventListener('pointermove', arrastar);
  trilho.addEventListener('pointerup', subir);
  trilho.addEventListener('pointercancel', subir);
  trilho.addEventListener('click', (e) => { if (moveu) { e.preventDefault(); e.stopPropagation(); } }, true);

  addEventListener('resize', girarSePreciso);
  aplicar();
  marcarPasso();
})();
/* fim do efeito: produtos-carrossel */

/* efeito: ofertas-trator (próprio) — o trator atravessa a cena conforme a rolagem (só desktop) */
(() => {
  const trator = document.querySelector('[data-trator]');
  if (!trator) return;
  const cena = trator.closest('[data-ofertas-cena]') || trator.parentElement;
  const desktop = matchMedia('(min-width: 768px)');
  const reduz = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let ligado = false, agendado = false;
  const atualizar = () => {
    agendado = false;
    const r = cena.getBoundingClientRect();
    const vh = innerHeight || document.documentElement.clientHeight;
    // progresso: 0 quando a cena entra pela base, 1 quando sai pelo topo
    let p = (vh - r.top) / (r.height + vh);
    p = p < 0 ? 0 : p > 1 ? 1 : p;
    const curso = Math.max(0, cena.clientWidth - trator.offsetWidth);
    trator.style.transform = 'translate3d(' + (p * curso).toFixed(1) + 'px,0,0)';
  };
  const aoRolar = () => { if (!agendado) { agendado = true; requestAnimationFrame(atualizar); } };
  const ligar = () => {
    if (desktop.matches && !reduz) {
      if (!ligado) { ligado = true; addEventListener('scroll', aoRolar, { passive: true }); addEventListener('resize', aoRolar); }
      atualizar();
    } else if (ligado) {
      ligado = false; removeEventListener('scroll', aoRolar); removeEventListener('resize', aoRolar);
      trator.style.transform = '';
    }
  };
  if (desktop.addEventListener) desktop.addEventListener('change', ligar); else desktop.addListener(ligar);
  ligar();
})();
/* fim do efeito: ofertas-trator */

/* efeito: canal-player (próprio) — a capa vira o player ao vivo no clique, no mesmo lugar */
(() => {
  const capa = document.querySelector('[data-canal]');
  const botaoCheia = document.querySelector('[data-canal-cheia]');
  if (!capa) return;

  /* o player ao vivo do Canal Agro, na EquipeA. O autoplay=1 entra abaixo, junto com
     a troca da capa pelo iframe. */
  const CANAL_URL = 'https://equipea.com.br/player/?canal=agrocanal';

  const quadro = capa.parentElement;
  if (quadro) quadro.classList.add('canal__quadro');
  let player = null;

  const ligar = () => {
    if (player) return player;
    if (!CANAL_URL) {
      const aviso = document.createElement('p');
      aviso.className = 'canal__aviso';
      aviso.textContent = 'A transmissão ao vivo entra assim que o endereço do canal for configurado.';
      if (!quadro.querySelector('.canal__aviso')) quadro.appendChild(aviso);
      return null;
    }
    const frame = document.createElement('iframe');
    frame.src = CANAL_URL + (CANAL_URL.indexOf('?') > -1 ? '&' : '?') + 'autoplay=1';
    frame.title = 'Canal Agro ao vivo';
    frame.allow = 'autoplay; fullscreen; picture-in-picture';
    frame.allowFullscreen = true;
    /* o iframe entra por cima da capa e aparece quando carrega: assim ninguem ve uma
       caixa preta enquanto a transmissao nao chega */
    quadro.appendChild(frame);
    quadro.setAttribute('data-ligando', '');
    const mostrar = () => {
      quadro.setAttribute('data-ligado', '');
      quadro.removeAttribute('data-ligando');
      setTimeout(() => { if (capa.parentNode) capa.remove(); }, 600);
    };
    frame.addEventListener('load', mostrar, { once: true });
    setTimeout(mostrar, 6000); // rede ruim: a capa nao fica presa para sempre
    player = frame;
    return frame;
  };

  capa.addEventListener('click', ligar);

  /* A previa ao vivo, muda: quando a secao chega perto da tela, a transmissao comeca a
     rodar na propria capa, sem som. A pessoa ve que a TV esta no ar de verdade, e o
     clique troca pelo player completo, com som e tela cheia.
     O som nao pode entrar sozinho: o player de fora roda dentro de um iframe, e dali
     nao da para garantir o mudo. Por isso a previa e um video nosso, com muted. */
  const STREAM = 'https://aovivo.equipea.com.br:5443/aovivort/streams/XT6hlO589zFW5BUy24694603645904969.m3u8';
  const previa = capa.querySelector('[data-canal-previa]');
  const noCelular = matchMedia('(max-width: 767px)').matches;
  const paradoDeProposito = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const tocarPrevia = () => {
    if (!previa || previa.dataset.ligada) return;
    previa.dataset.ligada = '1';
    /* a capa so sai quando a imagem esta mesmo andando: se o navegador barrar o autoplay
       ou nao der conta do codec, a foto continua no lugar em vez de um quadro preto */
    const andando = () => {
      if (previa.currentTime > 0.2) {
        quadro.setAttribute('data-previa', '');
        previa.removeEventListener('timeupdate', andando);
      }
    };
    previa.addEventListener('timeupdate', andando);
    const rodar = () => previa.play().catch(() => { /* o navegador barrou: fica a capa */ });

    if (previa.canPlayType('application/vnd.apple.mpegurl')) { previa.src = STREAM; rodar(); return; }
    const script = document.createElement('script');
    script.src = 'js/hls.js';
    script.onload = () => {
      if (!window.Hls || !window.Hls.isSupported()) return;
      const hls = new window.Hls({ liveDurationInfinity: true, enableWorker: true });
      hls.on(window.Hls.Events.MANIFEST_PARSED, rodar);
      hls.on(window.Hls.Events.ERROR, (e, dado) => { if (dado && dado.fatal) hls.destroy(); });
      hls.loadSource(STREAM);
      hls.attachMedia(previa);
    };
    document.head.appendChild(script);
  };

  /* no celular a previa nao entra sozinha: transmissao ao vivo gasta o dado de quem
     esta na rua, e o toque continua abrindo o player completo */
  if (previa && !noCelular && !paradoDeProposito && 'IntersectionObserver' in window) {
    const olho = new IntersectionObserver((itens, obs) => {
      itens.forEach((item) => { if (item.isIntersecting) { tocarPrevia(); obs.disconnect(); } });
    }, { rootMargin: '200px 0px' });
    olho.observe(quadro || capa);
  }

  /* a tela cheia é a do navegador, sobre o quadro do player: nada de painel lateral */
  if (botaoCheia) botaoCheia.addEventListener('click', () => {
    ligar();
    const alvo = quadro || player;
    if (!alvo) return;
    const pedir = alvo.requestFullscreen || alvo.webkitRequestFullscreen;
    if (pedir) pedir.call(alvo);
  });
})();
/* fim do efeito: canal-player */

/* o mapa da sede abre no Google Maps, numa aba nova: o card da rede é um link
   (antes ele trocava a capa por um iframe dentro da própria página) */

/* efeito: mapa-das-pracas (próprio) — liga cada praça do mapa à cidade da lista
   A pílula da cidade e o pino no mapa são o mesmo item em dois lugares: acender um acende
   o outro, nos dois sentidos, no mouse, no foco do teclado e no toque. No celular o mapa
   só mostra os pinos acesos pela lista, porque não existe passar o mouse. */
(() => {
  const mapa = document.querySelector('[data-mapa-rede]');
  if (!mapa) return;
  const rotulo = mapa.querySelector('[data-mapa-rotulo]');
  const cartao = mapa.querySelector('[data-mapa-foto]');
  const svg = mapa.querySelector('svg');
  const pracas = [...mapa.querySelectorAll('[data-praca]')];
  const pills = [...document.querySelectorAll('[data-cidade]')];
  if (!svg || !pracas.length) return;

  const caixa = svg.viewBox.baseVal;
  const porId = new Map(pracas.map((g) => [g.dataset.praca, g]));

  /* o cartao so some depois de um instante: assim da tempo de levar o mouse ate ele e clicar */
  let relogio;
  const apagar = () => {
    clearTimeout(relogio);
    pracas.forEach((g) => g.classList.remove('acesa'));
    pills.forEach((b) => b.classList.remove('acesa'));
    if (rotulo) rotulo.classList.remove('visivel');
    if (cartao) cartao.classList.remove('visivel');
  };
  const apagarDepois = () => { clearTimeout(relogio); relogio = setTimeout(apagar, 220); };
  if (cartao) {
    cartao.addEventListener('mouseenter', () => clearTimeout(relogio));
    cartao.addEventListener('mouseleave', apagar);
  }

  /* a praça com data-foto troca o rótulo pelo cartão com a foto, no mesmo ponto do pino */
  const mostrarFoto = (g, esquerda, topo) => {
    if (!cartao) return false;
    const fonte = g.dataset.foto;
    if (!fonte) return false;
    const img = cartao.querySelector('img');
    if (img && img.getAttribute('src') !== fonte) {
      /* enquanto o arquivo da foto não existe, o quadro fica com o aviso "imagem · em breve" */
      img.onerror = () => img.removeAttribute('src');
      img.setAttribute('src', fonte);
      img.alt = g.dataset.fotoAlt || '';
    }
    cartao.querySelector('.mapa__foto-nome').textContent = g.dataset.nome || '';
    cartao.querySelector('.mapa__foto-legenda').textContent = g.dataset.fotoLegenda || '';
    if (g.dataset.link) cartao.setAttribute('href', g.dataset.link);
    else cartao.removeAttribute('href');
    cartao.style.left = esquerda + 'px';
    cartao.style.top = topo + 'px';
    cartao.classList.add('visivel');
    return true;
  };

  const acender = (id) => {
    apagar();
    const g = porId.get(id);
    if (!g) return;
    g.classList.add('acesa');
    pills.filter((b) => b.dataset.cidade === id).forEach((b) => b.classList.add('acesa'));
    /* O pino está em unidades do viewBox. O rótulo e o cartão são HTML, filhos da figure,
       e o SVG nem sempre ocupa a figure inteira (no desktop ele fica colado à direita),
       então a conta mede o SVG na tela e devolve pixels, não porcentagem da figure. */
    const m = /translate\(([-\d.]+) ([-\d.]+)\)/.exec(g.getAttribute('transform') || '');
    if (!m) return;
    const rs = svg.getBoundingClientRect();
    const rm = mapa.getBoundingClientRect();
    const esquerda = (rs.left - rm.left) + ((+m[1] - caixa.x) / caixa.width) * rs.width;
    const topo = (rs.top - rm.top) + ((+m[2] - caixa.y) / caixa.height) * rs.height;
    if (mostrarFoto(g, esquerda, topo)) return;
    if (!rotulo) return;
    rotulo.textContent = g.dataset.nome;
    rotulo.style.left = esquerda + 'px';
    rotulo.style.top = topo + 'px';
    rotulo.classList.add('visivel');
  };

  pills.forEach((b) => {
    b.addEventListener('mouseenter', () => acender(b.dataset.cidade));
    b.addEventListener('focus', () => acender(b.dataset.cidade));
    b.addEventListener('click', () => acender(b.dataset.cidade));
    b.addEventListener('mouseleave', apagarDepois);
    b.addEventListener('blur', apagarDepois);
  });

  pracas.forEach((g) => {
    g.addEventListener('mouseenter', () => acender(g.dataset.praca));
    g.addEventListener('mouseleave', apagarDepois);
  });

  /* o card da matriz, embaixo da lista, acende a mesma praça e abre a foto no mapa */
  const sede = document.querySelector('[data-mapa]');
  if (sede) {
    sede.addEventListener('mouseenter', () => acender('sinop'));
    sede.addEventListener('focus', () => acender('sinop'));
    sede.addEventListener('mouseleave', apagarDepois);
    sede.addEventListener('blur', apagarDepois);
  }

  /* o teclado sai da seção: nada fica aceso para trás */
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') apagar(); });

})();
/* fim do efeito: mapa-das-pracas */

/* botões no estilo da hero (pílula + badge de seta) — padroniza os CTAs das seções */
(() => {
  const SETA = 'M6 18 18 6M8 6h10v10';
  const badge = () => {
    const sp = document.createElement('span');
    sp.className = 'btn-acre__badge';
    sp.setAttribute('aria-hidden', 'true');
    sp.innerHTML =
      '<svg class="btn-acre__seta btn-acre__seta--1" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="' + SETA + '"/></svg>' +
      '<svg class="btn-acre__seta btn-acre__seta--2" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="' + SETA + '"/></svg>';
    return sp;
  };
  document.querySelectorAll('.btn-principal, .btn-fantasma, .btn-secundario').forEach((b) => {
    if (b.classList.contains('btn-acre')) return;      // hero já tem
    if (b.closest('.hero')) return;                     // não mexe no hero
    if (b.querySelector('.btn-acre__badge')) return;
    b.classList.add('btn-acre');
    b.appendChild(badge());
  });
})();
/* fim dos botões estilo hero */

/* efeito: carrossel-no-celular (próprio) — as setas andam um card no trilho que o CSS
   já deixa rolando com o dedo. Sem o script, o trilho continua funcionando no toque. */
(() => {
  const grupos = [...document.querySelectorAll('[data-carrossel-setas]')];
  if (!grupos.length) return;
  grupos.forEach((grupo) => {
    const trilho = document.querySelector('[data-carrossel-id="' + grupo.dataset.carrosselSetas + '"]');
    if (!trilho) return;
    const botoes = [...grupo.querySelectorAll('[data-carrossel-ir]')];
    const passo = () => {
      const card = trilho.firstElementChild;
      if (!card) return trilho.clientWidth;
      const vao = parseFloat(getComputedStyle(trilho).columnGap) || 0;
      return card.getBoundingClientRect().width + vao;
    };
    const marcar = () => {
      const fim = trilho.scrollWidth - trilho.clientWidth - 2;
      botoes.forEach((b) => {
        const paraTras = b.dataset.carrosselIr === '-1';
        b.disabled = paraTras ? trilho.scrollLeft <= 2 : trilho.scrollLeft >= fim;
      });
    };
    botoes.forEach((b) => b.addEventListener('click', () => {
      trilho.scrollBy({ left: passo() * Number(b.dataset.carrosselIr), behavior: 'smooth' });
    }));
    trilho.addEventListener('scroll', marcar, { passive: true });
    addEventListener('resize', marcar);
    marcar();
  });
})();
/* fim do efeito: carrossel-no-celular */

/* efeito: titulo-na-rolagem (próprio) — o titulo da seção sobe palavra por palavra quando aparece */
(() => {
  const titulos = [...document.querySelectorAll('[data-titulo]')];
  if (!titulos.length) return;
  /* quebra o titulo em palavras, cada uma dentro de uma mascara, e guarda o texto
     inteiro no aria-label para o leitor de tela continuar lendo a frase */
  const quebrar = (el) => {
    if (el.dataset.quebrado) return;
    el.dataset.quebrado = '1';
    if (!el.getAttribute('aria-label')) el.setAttribute('aria-label', el.textContent.trim().replace(/\s+/g, ' '));
    let i = 0;
    const monta = (no, destino) => {
      no.childNodes.forEach((filho) => {
        if (filho.nodeType === 3) {
          filho.textContent.split(/(\s+)/).forEach((pedaco) => {
            if (!pedaco) return;
            if (/^\s+$/.test(pedaco)) { destino.appendChild(document.createTextNode(' ')); return; }
            const mascara = document.createElement('span');
            mascara.className = 'palavra';
            const dentro = document.createElement('span');
            dentro.style.setProperty('--i', i++);
            dentro.textContent = pedaco;
            mascara.appendChild(dentro);
            destino.appendChild(mascara);
          });
        } else if (filho.nodeName === 'BR') {
          destino.appendChild(filho.cloneNode());
        } else {
          const copia = filho.cloneNode(false);
          monta(filho, copia);
          destino.appendChild(copia);
        }
      });
    };
    const novo = document.createDocumentFragment();
    monta(el, novo);
    el.textContent = '';
    el.appendChild(novo);
    el.setAttribute('aria-hidden', 'false');
    [...el.querySelectorAll('.palavra')].forEach((m) => m.setAttribute('aria-hidden', 'true'));
  };
  const pronto = (el) => { quebrar(el); el.setAttribute('data-visivel', ''); };
  if (!('IntersectionObserver' in window)) { titulos.forEach(pronto); return; }
  const observador = new IntersectionObserver((entradas) => {
    entradas.forEach((e) => {
      if (!e.isIntersecting) return;
      pronto(e.target);
      observador.unobserve(e.target);
    });
  }, { rootMargin: '0px 0px -12% 0px', threshold: 0.2 });
  titulos.forEach((el) => {
    /* o que ja esta na tela quando o script carrega entra na hora, sem segurar o texto */
    const r = el.getBoundingClientRect();
    if (r.top < innerHeight && r.bottom > 0) { pronto(el); return; }
    quebrar(el);
    observador.observe(el);
  });
})();
/* fim do efeito: titulo-na-rolagem */

/* efeito: tempo-relativo (próprio) */
/* a data certa fica no datetime; aqui ela vira "hoje", "ontem" ou "há N dias",
   calculado no navegador, para a lista nunca mostrar um "hoje" que ficou velho.
   Roda de novo quando a página troca de idioma, depois do dicionário. */
(() => {
  const dia = 86400000;
  const alvos = [...document.querySelectorAll('time[data-desde]')];
  if (!alvos.length) return;
  const frase = (dias, en) => {
    if (dias === 0) return en ? 'today' : 'hoje';
    if (dias === 1) return en ? 'yesterday' : 'ontem';
    if (dias < 14) return en ? dias + ' days ago' : 'há ' + dias + ' dias';
    if (dias < 60) {
      const n = Math.round(dias / 7);
      return en ? n + ' weeks ago' : 'há ' + n + ' semanas';
    }
    const n = Math.round(dias / 30);
    return en ? n + ' months ago' : 'há ' + n + ' meses';
  };
  const escrever = (en) => {
    const hoje = new Date(); hoje.setHours(12, 0, 0, 0);
    alvos.forEach((el) => {
      const quando = new Date(el.getAttribute('datetime') + 'T12:00:00');
      if (isNaN(quando)) return;
      const dias = Math.round((hoje - quando) / dia);
      if (dias < 0) return;
      if (!el.dataset.data) el.dataset.data = el.textContent.trim();
      el.title = el.dataset.data;
      el.textContent = frase(dias, en);
    });
  };
  escrever(document.documentElement.lang === 'en');
  document.addEventListener('idioma', (e) => escrever(!!(e.detail && e.detail.en)));
})();
/* fim do efeito: tempo-relativo */

/* ===== fim dos efeitos ===== */
