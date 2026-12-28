// @central-id romance-guardar-liberacoes-de-sync
// @central-name Romance | Guardar Liberações de Sync
// @central-version 1.0.0
// @central-match https://sistema.romancemoda.com.br/apex/*
// @central-enabled true

// Módulo da Central. Envie este arquivo para scripts/ no GitHub.
// Página 284 (Iniciar Sync): lê a lista "Últimas liberações", que só mostra 20 linhas,
// e guarda as que ainda não existem no histórico (Firebase, nó liberacoes-sync-sistema).
// Só lê a página: não inicia sync nem altera nada no sistema.
(function () {
  'use strict';

  if (document.getElementById('pFlowId')?.value !== '2001' || document.getElementById('pFlowStepId')?.value !== '284') return;
  if (document.getElementById('ls-faixa')) return;   // já está rodando nesta página

  const BANCO = 'https://acompanhamentos-reta-final-default-rtdb.firebaseio.com/liberacoes-sync-sistema';
  const COLUNAS = ['DISTRIBUIDOR', 'SEMANA', 'DATA', 'PROCESSO'], CHEIA = 20;
  const limpo = t => String(t ?? '').replace(/\s+/g, ' ').trim();
  const chave = t => limpo(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  /* ── leitura: mesma ordem da página ── */
  const acharTabela = () => [...document.querySelectorAll('table.t-Report-report')].find(t => t.querySelector('td') && COLUNAS.every(c => t.querySelector(`td[headers="${c}"]`))) || null;
  function ler() {
    const tabela = acharTabela(), linhas = [];
    let estranhas = 0;
    for (const tr of tabela ? tabela.tBodies[0].rows : []) {
      const [nome, semana, data, processo] = COLUNAS.map(c => limpo(tr.querySelector(`td[headers="${c}"]`)?.textContent));
      const d = /^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2}):(\d{2})$/.exec(data), s = /^(\d{1,2})\/(\d{4})$/.exec(semana), n = /^(.+?)\s*-\s*(\d+)$/.exec(nome);
      if (!d || !s || !nome || !processo) { estranhas++; continue; }
      const codigo = n ? n[2] : '';
      linhas.push({
        tr,
        // mesma liberação = mesma chave, em qualquer computador; começa pela data para o banco manter a ordem
        k: `${d[3]}${d[2]}${d[1]}${d[4]}${d[5]}${d[6]}_${codigo || chave(nome)}_${s[2]}-${s[1].padStart(2, '0')}_${chave(processo)}`,
        r: { distribuidor: n ? n[1] : nome, codigo, semana, data: `${d[3]}-${d[2]}-${d[1]}T${d[4]}:${d[5]}:${d[6]}`, processo, filial: limpo(document.getElementById('P284_IDFILIAL')?.value), pos: linhas.length }
      });
    }
    return { linhas, estranhas };
  }

  function pedir(metodo, caminho, dados) {
    return new Promise((ok, falha) => GM_xmlhttpRequest({
      method: metodo, url: BANCO + caminho, timeout: 20000,
      headers: { 'Content-Type': 'application/json' },
      data: dados === undefined ? undefined : JSON.stringify(dados),
      onload: r => {
        if (r.status < 200 || r.status >= 300) return falha(Error(`O banco recusou (${r.status}).`));
        try { ok(JSON.parse(r.responseText || 'null')); } catch (e) { falha(Error('Resposta inválida do banco.')); }
      },
      onerror: () => falha(Error('Sem conexão com o banco.')),
      ontimeout: () => falha(Error('O banco demorou demais.'))
    }));
  }
  const faixaDeChaves = o => '/registros.json?' + Object.entries({ orderBy: '$key', ...o }).map(([k, v]) => `${k}=${encodeURIComponent(JSON.stringify(v))}`).join('&');

  /* ── faixa de situação acima da lista e marca em cada linha ── */
  const cor = document.createElement('style');
  cor.textContent = `#ls-faixa{--b:#e4ebee;--t:#14232b;--v:#0a6549;--r:#9c3f00;--e:#a3162a;display:flex;align-items:center;gap:12px;margin:0 0 10px;padding:8px 8px 8px 14px;border-radius:7px;background:var(--b);color:var(--t);font:600 14px/1.3 "Segoe UI",system-ui,Arial,sans-serif}
    [data-romance-theme="dark"] #ls-faixa{--b:#1c2e37;--t:#e6eef1;--v:#83dfbd;--r:#ffb47e;--e:#ff9aa7}
    #ls-faixa p{flex:1;min-width:0;margin:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    #ls-faixa .v{color:var(--v)}#ls-faixa .r{color:var(--r)}#ls-faixa .e{color:var(--e)}
    #ls-faixa button{height:32px;padding:0 14px;border:0;border-radius:6px;background:#1b5367;color:#fff;font:inherit;white-space:nowrap;cursor:pointer}
    #ls-faixa button:hover{background:#123b4a}#ls-faixa button:disabled{opacity:.6;cursor:default}#ls-faixa button:focus-visible{outline:3px solid #6cc6ee;outline-offset:2px}
    tr[data-ls] td[headers="PROCESSO"]{white-space:nowrap}
    tr[data-ls] td[headers="PROCESSO"]::after{margin-left:10px;padding:2px 8px;border-radius:4px;font-size:12px;font-weight:600}
    tr[data-ls="nova"] td[headers="PROCESSO"]::after{content:"Guardada agora";background:#d8f1e7;color:#0a6549}
    tr[data-ls="repetida"] td[headers="PROCESSO"]::after{content:"Repetida";background:#fde7d6;color:#9c3f00}`;
  document.head.append(cor);
  const faixa = document.createElement('div'), texto = document.createElement('p'), botao = document.createElement('button');
  faixa.id = 'ls-faixa';
  texto.setAttribute('role', 'status');
  botao.type = 'button';
  botao.textContent = 'Enviar de novo';
  botao.addEventListener('click', () => enviar(true));
  faixa.append(texto, botao);
  function dizer(...partes) {
    texto.replaceChildren(...partes.flatMap(([t, c], i) => { const s = document.createElement('span'); if (c) s.className = c; s.textContent = t; return i ? [' · ', s] : [s]; }));
    texto.title = texto.textContent;
  }

  let ocupado = false, assinatura = '', marcas = new Map();
  const marcar = linhas => { for (const { tr, k } of linhas) { const m = marcas.get(k); if (m && tr.dataset.ls !== m) tr.dataset.ls = m; } };

  async function enviar(pedido) {
    if (ocupado) return;
    const { linhas, estranhas } = ler(), jeito = linhas.map(l => l.k).join() + '|' + estranhas;
    if (!pedido && jeito === assinatura) return marcar(linhas);   // a lista só foi redesenhada
    assinatura = jeito;
    const aviso = estranhas ? [[`${estranhas} ${estranhas === 1 ? 'linha não entendida, ficou' : 'linhas não entendidas, ficaram'} de fora`, 'e']] : [];
    if (!linhas.length) return dizer(...(aviso.length ? aviso : [['Nenhuma liberação na lista']]));
    ocupado = botao.disabled = true;
    dizer(['Conferindo o que já está guardado…']);
    try {
      const chaves = linhas.map(l => l.k), ordem = [...chaves].sort(), menor = ordem[0], maior = ordem[ordem.length - 1];
      const tem = await pedir('GET', faixaDeChaves({ startAt: menor, endAt: maior })) || {};
      const gravar = {}, novas = [], repetidas = [];
      marcas = new Map();
      for (const { k, r } of linhas) {
        if (tem[k] || novas.includes(k)) { repetidas.push(k); if (!marcas.has(k)) marcas.set(k, 'repetida'); continue; }
        novas.push(k);
        marcas.set(k, 'nova');
        gravar['registros/' + k] = { ...r, recebidoEm: { '.sv': 'timestamp' } };
      }
      // lista cheia e nada em comum com o histórico: alguma liberação pode ter sumido da página antes deste envio
      let furo = false;
      if (linhas.length + estranhas >= CHEIA && !repetidas.length) {
        const [ultimo] = Object.values(await pedir('GET', faixaDeChaves({ endAt: menor, limitToLast: 1 })) || {});
        if (ultimo) { furo = true; gravar['lacunas/' + menor] = { de: ultimo.data, ate: linhas.find(l => l.k === menor).r.data }; }
      }
      gravar.ultimoEnvio = { em: { '.sv': 'timestamp' }, novas, repetidas };
      await pedir('PATCH', '.json', gravar);   // tudo junto: ou grava tudo, ou nada
      marcar(linhas);
      const n = novas.length, q = repetidas.length;
      dizer(n ? [`${n} ${n === 1 ? 'guardada' : 'guardadas'} no histórico`, 'v'] : ['Nada novo para guardar'],
        ...(q ? [[`${q} ${q === 1 ? 'repetida, não entrou' : 'repetidas, não entraram'} de novo`, 'r']] : []), ...(furo ? [['pode faltar registro mais antigo', 'e']] : []), ...aviso);
    } catch (x) {
      marcas = new Map();
      dizer([`${x.message || x} Clique em Enviar de novo.`, 'e']);
    }
    ocupado = botao.disabled = false;
  }

  /* a lista pode ser redesenhada pelo sistema: a faixa volta e linha nova é enviada */
  function acompanhar() {
    const tabela = acharTabela();
    if (!tabela) return;
    const lugar = tabela.closest('[id^="report_"][id$="_catch"]') || tabela;
    if (faixa.nextElementSibling !== lugar) lugar.before(faixa);
    enviar(false);
  }
  acompanhar();
  setInterval(acompanhar, 1500);
})();
