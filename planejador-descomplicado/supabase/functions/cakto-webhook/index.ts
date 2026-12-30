import { interpretar } from './regras.mjs';

const env = (n: string) => Deno.env.get(n) ?? '';

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return new Response('use POST', { status: 405 });
  let corpo; try { corpo = await req.json(); } catch { return new Response('JSON inválido', { status: 400 }); }
  const r = interpretar(corpo, { segredo: env('CAKTO_SEGREDO'), produtos: env('CAKTO_PRODUTOS').split(',').map((s) => s.trim()).filter(Boolean) });
  if (!r.gravar) { console.log(r.http, r.motivo); return new Response(r.motivo, { status: r.http }); }
  const chave = env('SUPABASE_SERVICE_ROLE_KEY');
  const g = await fetch(`${env('SUPABASE_URL')}/rest/v1/rpc/registrar_compra`, {
    method: 'POST', headers: { apikey: chave, Authorization: `Bearer ${chave}`, 'Content-Type': 'application/json' }, body: JSON.stringify(r.gravar),
  });
  if (!g.ok) { console.error('falha ao gravar', g.status, await g.text()); return new Response('falha ao gravar', { status: 500 }); }
  console.log(r.gravar.p_evento, r.gravar.p_pedido); // sem dados pessoais no log
  return new Response('ok');
});
