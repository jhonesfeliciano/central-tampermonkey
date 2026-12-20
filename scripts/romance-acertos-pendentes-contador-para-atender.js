// ==UserScript==
// @name         Romance | Contador Para Atender por Distribuidor
// @namespace    central-github-romance
// @version      2.0.1
// @description  Módulo da Central Master: conta os clientes Para Atender por distribuidor e permite enviar os valores ao Acompanhamento de Notas.
// @central-id   romance-acertos-pendentes-contador-para-atender
// @central-name Romance | Contador Para Atender por Distribuidor
// @central-version 2.0.1
// @central-match https://sistema.romancemoda.com.br/apex/*
// @central-match http://sistema.romancemoda.com.br/apex/*
// @central-enabled true
// ==/UserScript==

(function () {
  'use strict';

  // Compatibilidade com a Central Master: somente Romance, app 2001, página 183.
  const urlParams = new URL(location.href).searchParams;
  const urlParts = (urlParams.get('p') || '').split(':');
  const appId = document.getElementById('pFlowId')?.value || urlParts[0] || '';
  const pageId = document.getElementById('pFlowStepId')?.value ||
    document.body?.className.match(/\bpage-(\d+)\b/)?.[1] ||
    (urlParts[0] === '2001' ? urlParts[1] : '');
  if (location.hostname !== 'sistema.romancemoda.com.br') return;
  if (appId && appId !== '2001') return;
  if (String(pageId) !== '183') return;

  // O Mestre injeta estas APIs no escopo do módulo. Não executar parcialmente
  // caso o módulo seja instalado fora da Central ou sem as permissões necessárias.
  if (typeof GM_xmlhttpRequest !== 'function' ||
      typeof GM_getValue !== 'function' || typeof GM_setValue !== 'function') {
    console.warn('[Central Master] Contador Para Atender: APIs GM indisponíveis.');
    return;
  }

  const moduleRoot = document.documentElement;
  if (moduleRoot.dataset.centralContadorParaAtender ||
      document.querySelector('.pa-fab, .pa-panel')) return;
  moduleRoot.dataset.centralContadorParaAtender = '1';

  const CONCORRENCIA = 3;          // quantas páginas abre ao mesmo tempo
  const COL_PARA_ATENDER = 'C40697346288134629';
  const COL_DISTRIBUIDOR = 'C6932948105267717';
  const CHAVE_ABERTO = 'pa-contador-aberto';

  // =====================================================================
  // Coleta dos links "Para Atender"
  // =====================================================================
  function coletarLinks() {
    const itens = [];
    document.querySelectorAll(`td[headers^="${COL_PARA_ATENDER}"] a`).forEach(a => {
      const m = (a.getAttribute('href') || '').match(/window\.open\('([^']+)'/);
      if (!m) return;
      const url = new URL(m[1], location.href).href;
      const fp = decodeURIComponent((url.split('p=')[1] || '').split('&')[0]);
      const valores = fp.split(':').pop().split(',');
      const tr = a.closest('tr');
      const nomeTd = tr && tr.querySelector(`td[headers^="${COL_DISTRIBUIDOR}"]`);
      itens.push({
        id: valores[0],
        semana: decodeURIComponent(valores[1] || ''),
        nome: nomeTd ? nomeTd.textContent.trim() : valores[0],
        url,
      });
    });
    return itens;
  }

  // =====================================================================
  // Leitura da página 576 em segundo plano
  // =====================================================================
  function parseNumeroBR(txt) {
    const n = parseFloat(String(txt).replace(/\./g, '').replace(',', '.').replace(/[^\d.-]/g, ''));
    return isNaN(n) ? 0 : n;
  }

  async function lerParaAtender(item) {
    const resp = await fetch(item.url, { credentials: 'include', cache: 'no-store' });
    if (!resp.ok) throw new Error('HTTP ' + resp.status);
    const doc = new DOMParser().parseFromString(await resp.text(), 'text/html');

    const idPagina = doc.getElementById('P576_IDREPRESENTANTE');
    if (!idPagina) throw new Error('Página não carregou (sessão expirada?)');
    if (idPagina.value !== item.id) throw new Error('Resposta trocada');

    const celulas = doc.querySelectorAll('table.a-IRR-table td[headers^="Vendedora"]:not(.a-IRR-aggregate)');
    let qtd = celulas.length;
    const pag = doc.querySelector('.a-IRR-pagination-label');
    const mPag = pag && pag.textContent.match(/de\s+(\d+)/);
    if (mPag) qtd = parseInt(mPag[1], 10);

    let saldo = 0;
    doc.querySelectorAll('table.a-IRR-table td[headers^="SALDO"]:not(.a-IRR-aggregate)')
      .forEach(td => { saldo += parseNumeroBR(td.textContent); });

    return { qtd, saldo };
  }

  async function processar(itens, aoProgredir) {
    const resultados = new Array(itens.length);
    let proximo = 0, feitos = 0;
    async function trabalhador() {
      while (proximo < itens.length) {
        const i = proximo++;
        for (let tentativa = 1; ; tentativa++) {
          try { resultados[i] = { ...itens[i], ...(await lerParaAtender(itens[i])) }; break; }
          catch (e) {
            if (tentativa >= 3) { resultados[i] = { ...itens[i], erro: e.message }; break; }
            await new Promise(r => setTimeout(r, 300 * tentativa));
          }
        }
        aoProgredir(++feitos, itens.length);
      }
    }
    await Promise.all(Array.from({ length: Math.min(CONCORRENCIA, itens.length) }, trabalhador));
    return resultados;
  }

  // =====================================================================
  // Acompanhamento de Notas (Firebase) — só grava em
  // acomp_notas_gestora/g-<semana>/patender/<id da pessoa>
  // =====================================================================
  const FB_URL = 'https://acompanhamentos-reta-final-default-rtdb.firebaseio.com';
  const CHAVE_MAPA = 'pa-mapa-nomes';   // { idDistribuidor: { sis: 'Nome sistema', rel: 'Nome relatório' } }

  function fb(metodo, caminho, corpo) {
    return new Promise((ok, falha) => {
      GM_xmlhttpRequest({
        method: metodo,
        url: `${FB_URL}/${caminho}.json`,
        headers: { 'Content-Type': 'application/json' },
        data: corpo === undefined ? undefined : JSON.stringify(corpo),
        timeout: 20000,
        onload: r => {
          if (r.status >= 200 && r.status < 300) {
            try { ok(r.responseText ? JSON.parse(r.responseText) : null); } catch (e) { ok(null); }
          } else {
            let msg = 'HTTP ' + r.status;
            try { msg = JSON.parse(r.responseText).error || msg; } catch (e) {}
            falha(new Error(msg));
          }
        },
        onerror: () => falha(new Error('Sem conexão com o banco')),
        ontimeout: () => falha(new Error('Banco não respondeu')),
      });
    });
  }

  // '49/2026' -> 's49' ; '3/2027' -> 's3-2027'  (mesma regra do relatório)
  function semanaParaAba(semana) {
    const m = String(semana).match(/^(\d+)\/(\d{4})$/);
    if (!m) return null;
    const num = parseInt(m[1], 10), ano = parseInt(m[2], 10);
    return ano === 2026 ? `s${num}` : `s${num}-${ano}`;
  }

  const normalizar = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/\(.*?\)/g, ' ').toLowerCase().replace(/\s+/g, ' ').trim();

  const lerMapa = () => GM_getValue(CHAVE_MAPA, {}) || {};
  const gravarMapa = m => GM_setValue(CHAVE_MAPA, m);

  async function abasDoRelatorio() {
    const cfg = await fb('GET', 'acomp_notas_semanas_config');
    return (cfg && Array.isArray(cfg.tabs)) ? cfg.tabs : [];
  }

  async function pessoasDaAba(aba) {
    const d = await fb('GET', `acomp_notas/${aba}/people`);
    return d ? Object.values(d).filter(p => p && p.nome).map(p => ({ id: String(p.id), nome: p.nome })) : [];
  }

  // Sugestão automática: todas as palavras do nome do relatório existem no nome do sistema,
  // e a primeira palavra bate. Só sugere se houver um único candidato.
  function sugerir(nomeSistema, nomesRelatorio) {
    const sis = normalizar(nomeSistema).split(' ');
    const cand = nomesRelatorio.filter(n => {
      const rel = normalizar(n).split(' ').filter(Boolean);
      return rel.length && rel[0] === sis[0] && rel.every(w => sis.includes(w));
    });
    if (cand.length === 1) return cand[0];
    const exato = cand.find(n => normalizar(n) === normalizar(nomeSistema));
    return exato || '';
  }

  // =====================================================================
  // Estilo
  // =====================================================================
  const css = document.createElement('style');
  css.setAttribute('data-central-module', 'romance-acertos-pendentes-contador-para-atender');
  css.textContent = `
  .pa-fab{position:fixed;right:18px;top:var(--pa-top,64px);z-index:99999;display:flex;align-items:center;gap:8px;
    background:linear-gradient(135deg,#0459a1,#0a7bd6);color:#fff;border:none;border-radius:999px;
    padding:10px 16px 10px 12px;font:600 13px/1 Arial,sans-serif;cursor:pointer;
    box-shadow:0 6px 18px rgba(4,89,161,.35);transition:transform .15s,box-shadow .15s}
  .pa-fab:hover{transform:translateY(2px);box-shadow:0 10px 24px rgba(4,89,161,.45)}
  .pa-fab .pa-ico{width:22px;height:22px;border-radius:50%;background:rgba(255,255,255,.2);
    display:flex;align-items:center;justify-content:center;font-size:12px}
  .pa-fab .pa-badge{background:#fff;color:#0459a1;border-radius:999px;padding:3px 7px;font-size:11px}
  .pa-panel{position:fixed;right:18px;top:var(--pa-top,64px);z-index:99999;width:460px;max-height:calc(100vh - var(--pa-top,64px) - 16px);display:flex;
    flex-direction:column;background:#fff;border-radius:14px;overflow:hidden;font:13px Arial,sans-serif;color:#1f2937;
    box-shadow:0 18px 48px rgba(15,23,42,.28);animation:pa-in .18s ease-out}
  @keyframes pa-in{from{opacity:0;transform:translateY(-12px) scale(.98)}to{opacity:1;transform:none}}
  .pa-head{background:linear-gradient(135deg,#0459a1,#0a7bd6);color:#fff;padding:12px 14px;display:flex;
    align-items:center;justify-content:space-between}
  .pa-head h3{margin:0;font-size:15px;font-weight:700;color:#fff}
  .pa-head small{display:block;opacity:.85;font-size:11px;margin-top:2px}
  .pa-head button{background:rgba(255,255,255,.18);border:none;color:#fff;width:28px;height:28px;border-radius:8px;
    cursor:pointer;font-size:14px;line-height:28px}
  .pa-head button:hover{background:rgba(255,255,255,.32)}
  .pa-body{padding:12px 14px;overflow:auto}
  .pa-ctrl{display:flex;gap:8px;align-items:center}
  .pa-ctrl select{flex:1;padding:7px 8px;border:1px solid #cbd5e1;border-radius:8px;font-size:13px;background:#f8fafc}
  .pa-btn{background:#0459a1;color:#fff;border:none;border-radius:8px;padding:8px 14px;font-weight:600;cursor:pointer}
  .pa-btn:hover{background:#034a86}
  .pa-btn:disabled{background:#94a3b8;cursor:wait}
  .pa-btn.pa-sec{background:#eef2f7;color:#0459a1}
  .pa-btn.pa-sec:hover{background:#dde6f0}
  .pa-status{margin:10px 0 6px;color:#64748b;font-size:12px}
  .pa-bar{height:6px;background:#e2e8f0;border-radius:999px;overflow:hidden;display:none}
  .pa-bar>div{height:100%;width:0;background:linear-gradient(90deg,#0a7bd6,#22c55e);transition:width .2s}
  .pa-cards{display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin:12px 0}
  .pa-card{background:#f1f6fc;border-radius:10px;padding:8px 10px}
  .pa-card span{display:block;font-size:11px;color:#64748b}
  .pa-card b{font-size:18px;color:#0459a1}
  .pa-table{width:100%;border-collapse:collapse;font-size:12.5px}
  .pa-table th{position:sticky;top:0;background:#fff;text-align:left;font-size:11px;text-transform:uppercase;
    letter-spacing:.03em;color:#64748b;padding:6px;border-bottom:2px solid #e2e8f0}
  .pa-table td{padding:6px;border-bottom:1px solid #f1f5f9}
  .pa-table tr:hover td{background:#f8fafc}
  .pa-table .pa-num{text-align:right;white-space:nowrap}
  .pa-pill{display:inline-block;min-width:28px;text-align:center;border-radius:999px;padding:2px 8px;font-weight:700}
  .pa-zero{background:#dcfce7;color:#15803d}
  .pa-low{background:#fef9c3;color:#a16207}
  .pa-high{background:#fee2e2;color:#b91c1c}
  .pa-err{color:#b91c1c;font-size:11px}
  .pa-total td{font-weight:700;background:#f1f6fc;border-top:2px solid #cbd5e1}
  .pa-foot{display:flex;justify-content:flex-end;gap:8px;margin-top:10px;flex-wrap:wrap}
  .pa-head .pa-hbtns{display:flex;gap:6px}
  .pa-btn.pa-ok{background:#15803d}
  .pa-btn.pa-ok:hover{background:#126b33}
  .pa-sec-title{font-weight:700;color:#0459a1;margin:4px 0 8px;font-size:13px}
  .pa-help{font-size:11.5px;color:#64748b;margin:0 0 10px;line-height:1.4}
  .pa-map td select{width:100%;padding:4px 6px;border:1px solid #cbd5e1;border-radius:6px;font-size:12px;background:#fff}
  .pa-map td select.pa-vazio{border-color:#f59e0b;background:#fffbeb}
  .pa-map td:first-child{width:50%}
  .pa-tag{display:inline-block;font-size:10.5px;border-radius:999px;padding:1px 7px;font-weight:700}
  .pa-tag.pa-novo{background:#dbeafe;color:#1d4ed8}
  .pa-tag.pa-igual{background:#f1f5f9;color:#64748b}
  .pa-tag.pa-pula{background:#fef3c7;color:#92400e}
  .pa-box{border:1px solid #e2e8f0;border-radius:10px;padding:10px;margin-top:12px;background:#fcfdff}
  `;
  document.head.appendChild(css);

  // =====================================================================
  // Interface
  // =====================================================================
  const todos = coletarLinks();
  const semanas = [...new Set(todos.map(i => i.semana))];

  // Botão flutuante (quando oculto)
  const fab = document.createElement('button');
  fab.className = 'pa-fab';
  fab.title = 'Abrir contador Para Atender';
  fab.innerHTML = '<span class="pa-ico">▤</span><span>Para Atender</span><span class="pa-badge" data-badge></span>';
  fab.querySelector('[data-badge]').textContent = todos.length;

  // Painel
  const painel = document.createElement('div');
  painel.className = 'pa-panel';
  painel.innerHTML = `
    <div class="pa-head">
      <div><h3>Para Atender</h3><small data-sub></small></div>
      <div class="pa-hbtns">
        <button data-cfg title="Associar nomes (sistema → relatório)">⚙</button>
        <button data-min title="Ocultar">—</button>
      </div>
    </div>
    <div class="pa-body" data-cfgview style="display:none"></div>
    <div class="pa-body" data-mainview>
      <div class="pa-ctrl">
        <select data-sem></select>
        <button class="pa-btn" data-go>Contar</button>
      </div>
      <div class="pa-status" data-status></div>
      <div class="pa-bar" data-bar><div></div></div>
      <div data-res></div>
    </div>`;

  const $ = s => painel.querySelector(s);
  $('[data-sub]').textContent = `${todos.length} distribuidores · ${semanas.length} semana(s)`;

  const sel = $('[data-sem]');
  semanas.forEach(s => sel.add(new Option('Semana ' + s, s)));
  sel.add(new Option('Todas as semanas', '*'));
  const maisComum = semanas.slice().sort((a, b) =>
    todos.filter(i => i.semana === b).length - todos.filter(i => i.semana === a).length)[0];
  if (maisComum) sel.value = maisComum;
  $('[data-status]').textContent = 'Escolha a semana e clique em Contar.';

  function mostrar(aberto) {
    localStorage.setItem(CHAVE_ABERTO, aberto ? '1' : '0');
    painel.style.display = aberto ? 'flex' : 'none';
    fab.style.display = aberto ? 'none' : 'flex';
  }
  fab.onclick = () => mostrar(true);
  $('[data-min]').onclick = () => mostrar(false);
  document.body.append(fab, painel);

  // Posiciona logo abaixo do botão Logout (fim do cabeçalho)
  function posicionar() {
    const logout = [...document.querySelectorAll('.t-NavigationBar-item a')]
      .find(a => /logout/i.test(a.textContent));
    const ref = logout || document.getElementById('t_Header');
    const r = ref ? ref.getBoundingClientRect() : null;
    const top = r ? Math.max(8, Math.round(r.bottom + 8)) : 64;
    document.documentElement.style.setProperty('--pa-top', top + 'px');
    if (logout) {
      const right = Math.max(8, Math.round(window.innerWidth - r.right));
      fab.style.right = painel.style.right = right + 'px';
    }
  }
  posicionar();
  window.addEventListener('resize', posicionar);
  setTimeout(posicionar, 800); // depois que o tema terminar de montar o cabeçalho
  mostrar(localStorage.getItem(CHAVE_ABERTO) === '1'); // começa oculto por padrão

  $('[data-go]').onclick = async () => {
    const itens = sel.value === '*' ? todos : todos.filter(i => i.semana === sel.value);
    if (!itens.length) return;
    const btn = $('[data-go]'), bar = $('[data-bar]'), fill = bar.firstElementChild;
    btn.disabled = true; btn.textContent = 'Lendo...';
    $('[data-res]').innerHTML = '';
    bar.style.display = 'block'; fill.style.width = '0';
    const inicio = Date.now();

    const res = await processar(itens, (f, t) => {
      $('[data-status]').textContent = `Lendo ${f} de ${t} distribuidores...`;
      fill.style.width = (f / t * 100) + '%';
      fab.querySelector('[data-badge]').textContent = `${f}/${t}`;
    });

    btn.disabled = false; btn.textContent = 'Contar';
    setTimeout(() => { bar.style.display = 'none'; }, 600);
    $('[data-status]').textContent = `Concluído em ${((Date.now() - inicio) / 1000).toFixed(1)}s · ` +
      (sel.value === '*' ? 'todas as semanas' : 'semana ' + sel.value);
    montarResultado(res, sel.value === '*');
  };

  let ultimosResultados = [];

  function montarResultado(res, mostrarSemana) {
    ultimosResultados = res;
    const fmt = n => n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const ok = res.filter(r => !r.erro).sort((a, b) => b.qtd - a.qtd);
    const erros = res.filter(r => r.erro);
    const totalQtd = ok.reduce((s, r) => s + r.qtd, 0);
    const totalSaldo = ok.reduce((s, r) => s + r.saldo, 0);
    const pendentes = ok.filter(r => r.qtd > 0).length;
    fab.querySelector('[data-badge]').textContent = totalQtd;

    const area = $('[data-res]');
    area.innerHTML = '';

    // Cartões de resumo
    const cards = document.createElement('div');
    cards.className = 'pa-cards';
    [['Clientes p/ atender', totalQtd], ['Distrib. pendentes', `${pendentes}/${ok.length}`], ['Saldo total', fmt(totalSaldo)]]
      .forEach(([rotulo, valor]) => {
        const c = document.createElement('div');
        c.className = 'pa-card';
        const s = document.createElement('span'); s.textContent = rotulo;
        const b = document.createElement('b'); b.textContent = valor;
        c.append(s, b); cards.appendChild(c);
      });
    area.appendChild(cards);

    // Tabela
    const tabela = document.createElement('table');
    tabela.className = 'pa-table';
    tabela.innerHTML = `<thead><tr>${mostrarSemana ? '<th>Sem.</th>' : ''}<th>Distribuidor</th>
      <th class="pa-num">Para atender</th><th class="pa-num">Saldo</th></tr></thead><tbody></tbody>`;
    const tbody = tabela.querySelector('tbody');

    const td = (txt, cls) => { const c = document.createElement('td'); if (cls) c.className = cls; c.textContent = txt; return c; };

    ok.forEach(r => {
      const tr = document.createElement('tr');
      if (mostrarSemana) tr.appendChild(td(r.semana));
      tr.appendChild(td(r.nome));
      const cQtd = td('', 'pa-num');
      const pill = document.createElement('span');
      pill.className = 'pa-pill ' + (r.qtd === 0 ? 'pa-zero' : r.qtd <= 5 ? 'pa-low' : 'pa-high');
      pill.textContent = r.qtd;
      cQtd.appendChild(pill);
      tr.append(cQtd, td(fmt(r.saldo), 'pa-num'));
      tbody.appendChild(tr);
    });
    erros.forEach(r => {
      const tr = document.createElement('tr');
      if (mostrarSemana) tr.appendChild(td(r.semana));
      tr.append(td(r.nome), td('erro', 'pa-num pa-err'), td(r.erro, 'pa-err'));
      tbody.appendChild(tr);
    });
    const tot = document.createElement('tr');
    tot.className = 'pa-total';
    if (mostrarSemana) tot.appendChild(td(''));
    tot.append(td('TOTAL'), td(String(totalQtd), 'pa-num'), td(fmt(totalSaldo), 'pa-num'));
    tbody.appendChild(tot);
    area.appendChild(tabela);

    // Rodapé com copiar
    const foot = document.createElement('div');
    foot.className = 'pa-foot';
    const copiar = document.createElement('button');
    copiar.className = 'pa-btn pa-sec';
    copiar.textContent = 'Copiar lista';
    copiar.onclick = () => {
      const txt = ok.map(r => `${mostrarSemana ? r.semana + '\t' : ''}${r.nome}\t${r.qtd}\t${fmt(r.saldo)}`).join('\n') +
        `\n${mostrarSemana ? '\t' : ''}TOTAL\t${totalQtd}\t${fmt(totalSaldo)}`;
      navigator.clipboard.writeText(txt).then(() => {
        copiar.textContent = 'Copiado ✓';
        setTimeout(() => { copiar.textContent = 'Copiar lista'; }, 1500);
      });
    };
    const enviar = document.createElement('button');
    enviar.className = 'pa-btn pa-ok';
    enviar.textContent = 'Enviar p/ Acompanhamento';
    enviar.onclick = () => prepararEnvio(enviar);
    foot.append(copiar, enviar);
    area.appendChild(foot);
    const envioBox = document.createElement('div');
    envioBox.setAttribute('data-envio', '');
    area.appendChild(envioBox);
  }

  // =====================================================================
  // Envio para o Acompanhamento (com pré-visualização)
  // =====================================================================
  async function prepararEnvio(btn) {
    const box = $('[data-envio]');
    box.innerHTML = '';
    btn.disabled = true; btn.textContent = 'Conferindo...';
    try {
      const mapa = lerMapa();
      const abas = await abasDoRelatorio();
      const cachePessoas = {}, cacheAtual = {};
      const plano = [], pulados = [];

      for (const r of ultimosResultados.filter(x => !x.erro)) {
        const aba = semanaParaAba(r.semana);
        const rel = mapa[r.id] && mapa[r.id].rel;
        if (!rel) { pulados.push([r.nome, 'sem associação (use ⚙)']); continue; }
        if (!aba || !abas.includes(aba)) { pulados.push([r.nome, `semana ${r.semana} não existe no relatório`]); continue; }
        if (!cachePessoas[aba]) cachePessoas[aba] = await pessoasDaAba(aba);
        const pessoa = cachePessoas[aba].find(p => normalizar(p.nome) === normalizar(rel));
        if (!pessoa) { pulados.push([r.nome, `"${rel}" não está na semana ${r.semana}`]); continue; }
        if (!(aba in cacheAtual)) cacheAtual[aba] = (await fb('GET', `acomp_notas_gestora/g-${aba}/patender`)) || {};
        const atual = cacheAtual[aba][pessoa.id];
        plano.push({ aba, semana: r.semana, idPessoa: pessoa.id, sis: r.nome, rel: pessoa.nome,
                     atual: atual === undefined ? null : Number(atual), novo: r.qtd });
      }
      mostrarPlano(box, plano, pulados);
    } catch (e) {
      box.innerHTML = '';
      const p = document.createElement('div'); p.className = 'pa-err';
      p.textContent = 'Erro ao ler o relatório: ' + e.message;
      box.appendChild(p);
    } finally {
      btn.disabled = false; btn.textContent = 'Enviar p/ Acompanhamento';
    }
  }

  function mostrarPlano(box, plano, pulados) {
    const mudar = plano.filter(p => p.atual !== p.novo);
    const wrap = document.createElement('div');
    wrap.className = 'pa-box';
    const t = document.createElement('div'); t.className = 'pa-sec-title';
    t.textContent = `Conferência: ${mudar.length} alteração(ões), ${plano.length - mudar.length} igual(is), ${pulados.length} pulado(s)`;
    wrap.appendChild(t);

    const tab = document.createElement('table'); tab.className = 'pa-table';
    tab.innerHTML = '<thead><tr><th>Relatório</th><th>Sem.</th><th class="pa-num">Atual</th><th class="pa-num">Novo</th><th></th></tr></thead><tbody></tbody>';
    const tb = tab.querySelector('tbody');
    const cel = (txt, cls) => { const c = document.createElement('td'); if (cls) c.className = cls; c.textContent = txt; return c; };
    plano.forEach(p => {
      const tr = document.createElement('tr');
      const nome = cel(p.rel); nome.title = 'Sistema: ' + p.sis;
      const tag = document.createElement('span');
      const igual = p.atual === p.novo;
      tag.className = 'pa-tag ' + (igual ? 'pa-igual' : 'pa-novo');
      tag.textContent = igual ? 'igual' : 'muda';
      const cTag = cel(''); cTag.appendChild(tag);
      tr.append(nome, cel(p.semana), cel(p.atual === null ? '—' : String(p.atual), 'pa-num'), cel(String(p.novo), 'pa-num'), cTag);
      tb.appendChild(tr);
    });
    pulados.forEach(([n, motivo]) => {
      const tr = document.createElement('tr');
      const tag = document.createElement('span'); tag.className = 'pa-tag pa-pula'; tag.textContent = 'pulado';
      const cTag = cel(''); cTag.appendChild(tag);
      const c = cel(motivo, 'pa-err'); c.colSpan = 3;
      tr.append(cel(n), c, cTag);
      tb.appendChild(tr);
    });
    wrap.appendChild(tab);

    const foot = document.createElement('div'); foot.className = 'pa-foot';
    const cancelar = document.createElement('button'); cancelar.className = 'pa-btn pa-sec'; cancelar.textContent = 'Cancelar';
    cancelar.onclick = () => { box.innerHTML = ''; };
    const confirmar = document.createElement('button'); confirmar.className = 'pa-btn pa-ok';
    confirmar.textContent = `Confirmar envio (${mudar.length})`;
    confirmar.disabled = !mudar.length;
    confirmar.onclick = async () => {
      confirmar.disabled = true; cancelar.disabled = true; confirmar.textContent = 'Enviando...';
      try {
        // Um PATCH por semana: altera só as pessoas listadas, nada mais
        const porAba = {};
        mudar.forEach(p => { (porAba[p.aba] = porAba[p.aba] || {})[p.idPessoa] = p.novo; });
        for (const [aba, valores] of Object.entries(porAba)) {
          await fb('PATCH', `acomp_notas_gestora/g-${aba}/patender`, valores);
        }
        t.textContent = `✓ Enviado: ${mudar.length} valor(es) atualizado(s) na coluna P/ Atender.`;
        foot.remove();
      } catch (e) {
        t.textContent = 'Erro ao enviar: ' + e.message;
        confirmar.disabled = false; cancelar.disabled = false; confirmar.textContent = 'Tentar de novo';
      }
    };
    foot.append(cancelar, confirmar);
    wrap.appendChild(foot);
    box.innerHTML = '';
    box.appendChild(wrap);
  }

  // =====================================================================
  // Configuração: associar nome do sistema -> nome do relatório
  // =====================================================================
  function distribuidoresDoSistema() {
    const lista = new Map();
    document.querySelectorAll('#P183_IDREPRESENTANTEFILTRO_N option').forEach(o => {
      if (o.value && o.value !== '-1') lista.set(o.value, o.textContent.trim());
    });
    todos.forEach(i => { if (!lista.has(i.id)) lista.set(i.id, i.nome); });
    return [...lista.entries()].sort((a, b) => a[1].localeCompare(b[1], 'pt-BR'));
  }

  let cfgAberta = false;
  $('[data-cfg]').onclick = () => {
    cfgAberta = !cfgAberta;
    $('[data-cfgview]').style.display = cfgAberta ? 'block' : 'none';
    $('[data-mainview]').style.display = cfgAberta ? 'none' : 'block';
    if (cfgAberta) abrirConfig();
  };

  async function abrirConfig() {
    const view = $('[data-cfgview]');
    view.innerHTML = '<div class="pa-sec-title">Associar nomes</div><div class="pa-status">Carregando nomes do relatório...</div>';
    let nomesRel = [];
    try {
      const abas = await abasDoRelatorio();
      // Junta os nomes das últimas 6 semanas do relatório
      const ultimas = abas.slice(-6);
      const conj = new Map();
      for (const aba of ultimas) (await pessoasDaAba(aba)).forEach(p => conj.set(normalizar(p.nome), p.nome));
      nomesRel = [...conj.values()].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    } catch (e) {
      view.innerHTML = '';
      const d = document.createElement('div'); d.className = 'pa-err';
      d.textContent = 'Não foi possível ler o relatório: ' + e.message;
      view.appendChild(d);
      return;
    }

    const mapa = lerMapa();
    const dist = distribuidoresDoSistema();
    view.innerHTML = `
      <div class="pa-sec-title">Associar nomes</div>
      <p class="pa-help">Escolha, para cada distribuidor do sistema, o nome que aparece no Acompanhamento de Notas.
      Campos em amarelo estão sem associação e não serão enviados.</p>
      <table class="pa-table pa-map"><thead><tr><th>Sistema</th><th>Relatório</th></tr></thead><tbody></tbody></table>
      <div class="pa-foot">
        <button class="pa-btn pa-sec" data-sug>Sugerir automaticamente</button>
        <button class="pa-btn pa-sec" data-voltar>Voltar</button>
        <button class="pa-btn pa-ok" data-salvar>Salvar</button>
      </div>
      <div class="pa-status" data-cfgmsg></div>`;
    const tb = view.querySelector('tbody');
    const selects = [];

    dist.forEach(([id, nomeSis]) => {
      const tr = document.createElement('tr');
      const c1 = document.createElement('td'); c1.textContent = nomeSis;
      const c2 = document.createElement('td');
      const s = document.createElement('select');
      s.add(new Option('— não enviar —', ''));
      nomesRel.forEach(n => s.add(new Option(n, n)));
      const salvo = mapa[id] && mapa[id].rel;
      if (salvo && !nomesRel.some(n => normalizar(n) === normalizar(salvo))) s.add(new Option(salvo + ' (não encontrado)', salvo));
      s.value = salvo ? (nomesRel.find(n => normalizar(n) === normalizar(salvo)) || salvo) : '';
      const marcar = () => s.classList.toggle('pa-vazio', !s.value);
      s.onchange = marcar; marcar();
      c2.appendChild(s);
      tr.append(c1, c2); tb.appendChild(tr);
      selects.push({ id, nomeSis, s, marcar });
    });

    view.querySelector('[data-sug]').onclick = () => {
      let n = 0;
      selects.forEach(x => { if (!x.s.value) { const v = sugerir(x.nomeSis, nomesRel); if (v) { x.s.value = v; x.marcar(); n++; } } });
      view.querySelector('[data-cfgmsg]').textContent = `${n} sugestão(ões) preenchida(s). Confira e clique em Salvar.`;
    };
    view.querySelector('[data-voltar]').onclick = () => $('[data-cfg]').click();
    view.querySelector('[data-salvar]').onclick = () => {
      const novo = {};
      selects.forEach(x => { if (x.s.value) novo[x.id] = { sis: x.nomeSis, rel: x.s.value }; });
      gravarMapa(novo);
      view.querySelector('[data-cfgmsg]').textContent = `✓ Salvo: ${Object.keys(novo).length} associação(ões).`;
    };
  }
})();
