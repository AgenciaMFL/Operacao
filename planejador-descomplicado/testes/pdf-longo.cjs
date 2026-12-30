// Lista longa: tudo cabe nas páginas e nada some do PDF.
const { chromium } = require('playwright'), path = require('path'), eq = require('assert/strict');
(async () => { const b = await chromium.launch(), p = await b.newPage(); await p.goto('file://' + path.join(__dirname, '../app/index.html'));
  for (const n of [0, 25, 70, 260]) { const r = await p.evaluate(async n => { const C = Nucleo.CATEGORIAS, r = await Pdf.gerar({ semana: '2026-12-28', refeicoes: Array.from({ length: 28 }, (_, i) => ({ dia: i % 7, tipo: Nucleo.TIPOS[i >> 2 & 3].id, nome: 'Frango com legumes ao forno' })), itens: Array.from({ length: n }, (_, i) => ({ nome: 'Item' + i + 'z', qtd: 2, un: 'kg', cat: C[i % 6], st: 'comprar' })) });
      const t = new TextDecoder('latin1').decode(await r.blob.arrayBuffer()), ys = [...t.matchAll(/([\d.]+) ([\d.]+) Td/g)].map(m => +m[2]); return { p: r.paginas, falta: Array.from({ length: n }, (_, i) => i).filter(i => !t.includes(`(Item${i}z`)).length, min: Math.min(...ys) }; }, n);
    console.log(n, r); eq.equal(r.falta, 0); eq.ok(r.min > 20); if (n <= 25) eq.equal(r.p, 1); }
  await b.close(); })();
