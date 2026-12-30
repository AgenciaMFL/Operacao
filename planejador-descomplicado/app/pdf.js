// PDF A4 com cardápio e lista. A biblioteca só é carregada quando a usuária pede o arquivo.
const Pdf = (() => {
  let lib;
  const carregar = () => lib ||= new Promise((ok, erro) => {
    const s = document.createElement('script'); s.src = 'lib/jspdf.umd.min.js';
    s.onload = () => ok(window.jspdf.jsPDF); s.onerror = () => { lib = null; s.remove(); erro(new Error('pdf')); }; document.head.append(s);
  });
  // As fontes padrão do PDF cobrem o português, mas não emojis.
  const limpo = s => String(s).replace(/[–—]/g, '-').replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[^\x20-\x7e\xa0-\xff]/g, '').trim();

  async function gerar({ semana, refeicoes, itens, exemplo }) {
    const N = Nucleo, Doc = await carregar(), d = new Doc({ unit: 'mm', format: 'a4' });
    const X = 12, L = 186, FIM = 285, folha = [31, 74, 51], tinta = [32, 43, 35], suave = [90, 105, 93];
    let y = 18;
    const fonte = (t, b, c = tinta) => { d.setFont('helvetica', b ? 'bold' : 'normal'); d.setFontSize(t); d.setTextColor(...c); };
    fonte(17, 1, folha); d.text('Planejador Descomplicado', X, y);
    fonte(10, 0, suave); d.text(`Semana de ${N.periodoNum(semana)}${exemplo ? ' (exemplo)' : ''}`, X + L, y, { align: 'right' });
    y += 9; fonte(12, 1, folha); d.text('Cardápio', X, y); y += 3;
    const c0 = 26, cw = (L - c0) / 4;
    d.setFillColor(223, 232, 214); d.rect(X, y, L, 7, 'F'); fonte(9, 1);
    N.TIPOS.forEach((t, i) => d.text(t.nome, X + c0 + i * cw + 2, y + 4.8)); y += 7;
    N.DIAS.forEach((dia, n) => {
      fonte(9, 0);
      const cel = N.TIPOS.map(t => refeicoes.filter(r => r.dia === n && r.tipo === t.id).flatMap(r => d.splitTextToSize(limpo(r.nome), cw - 4)));
      const h = Math.max(8, Math.max(...cel.map(c => c.length)) * 4 + 4);
      if (y + h > FIM) { d.addPage(); y = 14; }
      fonte(9, 1); d.text(dia, X + 1, y + 5); fonte(9, 0);
      cel.forEach((c, i) => c.length && d.text(c, X + c0 + i * cw + 2, y + 5, { lineHeightFactor: 1.26 }));
      y += h; d.setDrawColor(200, 212, 192); d.line(X, y, X + L, y);
    });
    y += 10; if (y > FIM - 20) { d.addPage(); y = 18; }
    fonte(12, 1, folha); d.text('Lista de compras', X, y); y += 6;
    // Linhas da lista, distribuídas em três colunas equilibradas.
    const W = (L - 12) / 3, linhas = [];
    fonte(9.5, 0);
    N.porCategoria(itens.filter(i => i.st === 'comprar')).forEach(([c, l], n) => {
      linhas.push({ t: c, cab: 1, h: n ? 8 : 6 });
      l.forEach(i => { const t = d.splitTextToSize(limpo(i.nome + (i.qtd != null ? ` (${N.fmtQtd(i)})` : '')), W - 6); linhas.push({ t, h: t.length * 4.2 + 1.4 }); });
    });
    if (!linhas.length) { fonte(9.5, 0, suave); d.text('Nenhum item a comprar nesta semana.', X, y); y += 6; }
    const total = linhas.reduce((s, l) => s + l.h, 0);
    let col = 0, topo = y, yy = y, base = y, alvo = Math.min(FIM - topo, total / 3 + 9), resta = total;
    linhas.forEach((l, n) => {
      const junto = l.h + (l.cab && linhas[n + 1] ? linhas[n + 1].h : 0);
      if (yy + junto > topo + alvo && yy > topo) {
        col++; yy = topo;
        if (col > 2) { d.addPage(); col = 0; topo = yy = base = 16; alvo = Math.min(FIM - topo, resta / 3 + 9); }
      }
      if (l.cab && yy === topo && l.h > 6) { resta -= l.h - 6; l.h = 6; }
      const x = X + col * (W + 6);
      if (l.cab) { fonte(9.5, 1, folha); d.text(l.t, x, yy + l.h - 2); }
      else { fonte(9.5, 0); d.setDrawColor(...suave); d.rect(x, yy + .4, 3, 3); d.text(l.t, x + 5, yy + 3.1, { lineHeightFactor: 1.25 }); }
      yy += l.h; resta -= l.h; base = Math.max(base, yy);
    });
    const casa = itens.filter(i => i.st === 'tenho').map(i => i.nome);
    if (casa.length) {
      fonte(9, 0, suave); const t = d.splitTextToSize(limpo(`Já tenho em casa: ${casa.join(', ')}`), L);
      base += 5; if (base + t.length * 4 > FIM) { d.addPage(); base = 16; }
      d.text(t, X, base);
    }
    return { blob: d.output('blob'), paginas: d.getNumberOfPages(), nome: `planejador-${semana}.pdf` };
  }
  return { gerar };
})();
