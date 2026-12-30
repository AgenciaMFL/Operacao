// Decide o que fazer com um aviso da Cakto. Sem rede, para poder ser testado sozinho.
// ATENÇÃO: os nomes de campos abaixo precisam ser confirmados com um envio de teste real da Cakto.
const LIBERA = ['purchase_approved'], BLOQUEIA = ['refund', 'chargeback'];

export function igual(a, b) {
  a = new TextEncoder().encode(String(a ?? '')); b = new TextEncoder().encode(String(b ?? ''));
  let d = a.length ^ b.length; for (let i = 0; i < b.length; i++) d |= (a[i] ?? 0) ^ b[i];
  return d === 0 && b.length > 0;
}

export function interpretar(corpo, { segredo, produtos }) {
  if (!segredo || !produtos.length) return { http: 500, motivo: 'função sem CAKTO_SEGREDO ou CAKTO_PRODUTOS' };
  if (!igual(corpo?.secret, segredo)) return { http: 401, motivo: 'segredo inválido' };
  const { event, data } = corpo;
  const status = LIBERA.includes(event) ? 'aprovada' : BLOQUEIA.includes(event) ? 'cancelada' : null;
  if (!status) return { http: 200, motivo: `evento ignorado: ${event}` };
  const ids = [data?.product?.id, data?.product?.short_id, data?.offer?.id].filter(Boolean).map(String);
  const produto = ids.find(i => produtos.includes(i));
  if (!produto) return { http: 200, motivo: `outro produto: ${ids.join(', ') || 'sem id'}` };
  const pedido = data.id, email = data.customer?.email;
  if (!pedido || !/^\S+@\S+$/.test(String(email ?? '').trim())) return { http: 422, motivo: 'aviso sem pedido ou e-mail' };
  return { http: 200, gravar: { p_pedido: String(pedido), p_email: String(email).trim().toLowerCase(), p_produto: produto, p_evento: event, p_status: status } };
}
