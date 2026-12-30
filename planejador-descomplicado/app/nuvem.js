// Versão paga: login por código no e-mail e sincronização (Supabase). Só liga com config.js preenchido.
const Nuvem = (() => {
  const C = window.CONFIG || {}, url = (C.supabaseUrl || '').replace(/\/$/, ''), K = 'pd:sessao';
  const ativa = !!(url && C.supabaseKey);
  let sessao = null;
  try { sessao = JSON.parse(localStorage.getItem(K)); } catch { }
  const guarda = s => { sessao = s; try { s ? localStorage.setItem(K, JSON.stringify(s)) : localStorage.removeItem(K); } catch { } };

  class Erro extends Error { constructor(status, msg) { super(msg); this.status = status; } }
  async function http(caminho, { method = 'POST', body, token, headers = {} } = {}) {
    let r;
    try {
      r = await fetch(url + caminho, { method, headers: { apikey: C.supabaseKey, 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
    } catch { throw new Erro(0, 'Sem conexão'); }
    const t = await r.text(); let j = null; try { j = t ? JSON.parse(t) : null; } catch { }
    if (!r.ok) throw new Erro(r.status, (j && (j.msg || j.message || j.error_description)) || `Erro ${r.status}`);
    return j;
  }
  const deResposta = j => ({ token: j.access_token, renova: j.refresh_token, expira: Date.now() + (j.expires_in - 60) * 1000, id: j.user.id, email: j.user.email, liberado: sessao && sessao.id === j.user.id ? sessao.liberado : false });
  let renovando = null;
  async function token() {
    if (!sessao) throw new Erro(401, 'Sessão encerrada');
    if (Date.now() < sessao.expira) return sessao.token;
    renovando ||= http('/auth/v1/token?grant_type=refresh_token', { body: { refresh_token: sessao.renova } })
      .then(j => guarda(deResposta(j)), e => { if (e.status >= 400 && e.status < 500 && e.status !== 429) { guarda(null); e.status = 401; } throw e; })
      .finally(() => renovando = null);
    await renovando;
    return sessao.token;
  }

  return {
    ativa, get sessao() { return sessao; },
    enviarCodigo: email => http('/auth/v1/otp', { body: { email, create_user: true } }),
    entrar: async (email, codigo) => guarda(deResposta(await http('/auth/v1/verify', { body: { type: 'email', email, token: codigo } }))),
    // Pergunta ao servidor se existe compra aprovada para o e-mail confirmado.
    async conferirAcesso() {
      const ok = await http('/rest/v1/rpc/tem_acesso', { body: {}, token: await token() }) === true;
      if (sessao) guarda({ ...sessao, liberado: ok });
      return ok;
    },
    async sair() {
      const t = sessao && sessao.token; guarda(null);
      if (t) await http('/auth/v1/logout', { token: t }).catch(() => { });
    },
    // Baixa, mescla e devolve o que falta no servidor. "ler" é chamado depois da rede para não perder edições.
    async sincronizar(ler) {
      const t = await token(), id = sessao.id;
      const linhas = await http('/rest/v1/semanas?select=semana,dados', { method: 'GET', token: t });
      const remoto = Object.fromEntries(linhas.map(l => [l.semana, l.dados])), local = ler(), envia = [], junto = {};
      for (const k of new Set([...Object.keys(remoto), ...Object.keys(local)])) {
        const m = junto[k] = Nucleo.mesclar(local[k], remoto[k]);
        const tem = Object.keys(m.refeicoes).length || Object.keys(m.itens).length;
        if (tem && Nucleo.canon(m) !== Nucleo.canon(remoto[k])) envia.push({ user_id: id, semana: k, dados: m });
      }
      if (envia.length) await http('/rest/v1/semanas?on_conflict=user_id,semana', { token: t, body: envia, headers: { Prefer: 'resolution=merge-duplicates,return=minimal' } });
      return junto;
    }
  };
})();
