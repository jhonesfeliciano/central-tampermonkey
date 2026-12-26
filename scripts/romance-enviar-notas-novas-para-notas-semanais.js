// @central-id romance-enviar-notas-novas-para-notas-semanais
// @central-name Romance | Enviar Notas Novas para o Notas Semanais
// @central-version 1.1.1
// @central-match https://sistema.romancemoda.com.br/apex/*
// @central-enabled true

// Módulo da Central. Envie este arquivo para scripts/ no GitHub.
// Página 188 (Relatório de Cobranças): lê o total de "Notas Novas" de cada distribuidor
// e manda para o HTML Notas Semanais, na semana do campo "Até".
// Só lê o relatório: não altera nada no sistema. O botão abre uma janela de conferência
// e o envio só acontece ao clicar em "Enviar" nela.
// 1.1.0: botão no formato do Filtrar, fixo logo abaixo dele (volta sozinho se a página o tirar)
//        e janela de conferência com os nomes e totais.
(function () {
  'use strict';

  // Identifica a página pelo número ou pelos campos dela, o que existir.
  const passo = document.getElementById('pFlowStepId')?.value;
  if (passo ? passo !== '188' : !document.getElementById('P188_IDFECHAMENTOFIM')) return;
  if (document.getElementById('ns-modal')) return;   // já está rodando nesta página

  const BANCO = 'https://acompanhamentos-reta-final-default-rtdb.firebaseio.com/notas-semanais-sistema/';
  const SEMANAS = 6;
  const espera = ms => new Promise(r => setTimeout(r, ms));
  const limpo = t => String(t || '').replace(/\s+/g, ' ').trim();
  const semanaDe = t => /\b(\d{1,2}\/20\d{2})\b/.exec(limpo(t))?.[1].padStart(7, '0') || null;

  /* ── botão: cópia visual do Filtrar, sempre logo abaixo dele ── */
  const acharFiltrar = () => document.getElementById('B533482169146927073')
    || document.querySelector('button[data-otel-label="FILTRAR"]')
    || [...document.querySelectorAll('button.t-Button')].find(b => b.id !== 'ns-enviar' && /^filtrar$/i.test(limpo(b.textContent))) || null;
  const botao = document.createElement('button');
  botao.type = 'button';
  botao.id = 'ns-enviar';
  botao.title = 'Conferir e enviar o total de Notas Novas para o Notas Semanais';
  botao.addEventListener('click', () => abrir());
  function fixar() {
    const filtrar = acharFiltrar();
    if (!filtrar) return;
    if (botao.className !== filtrar.className) {
      botao.className = filtrar.className;
      botao.innerHTML = filtrar.innerHTML;
      const r = botao.querySelector('.t-Button-label') || botao;
      r.textContent = 'Enviar Notas Novas';
      r.style.whiteSpace = 'nowrap';
    }
    if (filtrar.nextElementSibling !== botao) filtrar.after(botao);
  }
  fixar();
  setInterval(fixar, 1000);

  // Mesmo formato do Filtrar, em azul para não confundir os dois
  const cor = document.createElement('style');
  cor.textContent = `#ns-enviar{background:#1d5fbf !important;border-color:#1d5fbf !important;color:#fff !important}
    #ns-enviar .t-Button-label{color:#fff !important}
    #ns-enviar:hover,#ns-enviar:active{background:#174c99 !important;border-color:#174c99 !important}
    #ns-enviar:focus-visible{outline:2px solid #1d5fbf !important;outline-offset:2px}`;
  document.head.append(cor);
  /* ── janela de conferência (isolada do visual da página) ── */
  const casa = document.createElement('div');
  casa.id = 'ns-modal';
  const raiz = casa.attachShadow({ mode: 'open' });
  raiz.innerHTML = `<style>
    dialog{--f:#fff;--t:#1d2430;--m:#5d6878;--l:#e2e6ec;--z:#f5f7f9;--c:#1d5fbf;--a:#fdf3e1;--at:#7d4a05;--e:#b42318;--o:#1b7a3d;
      width:min(520px,calc(100vw - 32px));max-height:min(86vh,720px);padding:0;border:0;border-radius:12px;background:var(--f);color:var(--t);
      font:14px/1.45 "Segoe UI",system-ui,Arial,sans-serif;box-shadow:0 24px 60px rgba(0,0,0,.35)}
    dialog.escuro{--f:#1c222b;--t:#eef1f5;--m:#a3adbb;--l:#343d4a;--z:#242c37;--a:#3a2b12;--at:#f3c277;--e:#ff9d94;--o:#6fd996}
    dialog[open]{display:grid;grid-template-rows:auto minmax(0,1fr) auto}
    dialog::backdrop{background:rgba(12,17,25,.55)}
    header{padding:18px 22px 12px}
    h2{margin:0;font-size:18px;font-weight:700}
    p{margin:0}.m{color:var(--m)}
    main{overflow:auto;padding:0 22px 14px;scrollbar-width:thin}
    main>*+*{margin-top:12px}
    .r{display:grid;grid-template-columns:1fr auto;gap:2px 16px;align-items:end;padding:12px 14px;border-radius:8px;background:var(--z)}
    .r b{font-size:22px;line-height:1.2;white-space:nowrap;font-variant-numeric:tabular-nums}.r span{font-size:12.5px;color:var(--m);white-space:nowrap}
    .r :nth-child(even){text-align:right}
    .d{padding:9px 12px;border-radius:8px;background:var(--a);color:var(--at);font-weight:600}
    .s{padding:18px 0;font-weight:600}.s.e{color:var(--e)}.s.o{color:var(--o)}
    table{width:100%;border-collapse:collapse}
    td{padding:7px 0;border-top:1px solid var(--l);white-space:nowrap}
    td:first-child{max-width:0;width:100%;overflow:hidden;text-overflow:ellipsis}
    td:last-child{padding-left:14px;text-align:right;font-weight:700;font-variant-numeric:tabular-nums}
    footer{display:flex;justify-content:flex-end;gap:8px;padding:12px 22px 16px;border-top:1px solid var(--l)}
    button{min-height:38px;padding:0 16px;border-radius:6px;border:1px solid var(--l);background:transparent;color:inherit;font:inherit;font-weight:600;white-space:nowrap;cursor:pointer}
    button:hover{background:var(--z)}button.p{background:var(--c);border-color:var(--c);color:#fff}button.p:hover{filter:brightness(.92)}
    button:focus-visible{outline:2px solid var(--c);outline-offset:2px}[hidden]{display:none!important}
  </style><dialog aria-labelledby="t"><header><h2 id="t">Enviar Notas Novas</h2><p class="m">Para o HTML Notas Semanais</p></header><main></main><footer><button id="x">Cancelar</button><button id="v" class="p" hidden></button></footer></dialog>`;
  document.body.append(casa);
  const janela = raiz.querySelector('dialog'), corpo = raiz.querySelector('main'), fechar = raiz.querySelector('#x'), enviarBt = raiz.querySelector('#v');
  let vez = 0, dados = null, vigia = 0;
  const el = (tag, classe, texto) => { const e = document.createElement(tag); if (classe) e.className = classe; if (texto !== undefined) e.textContent = texto; return e; };
  const br = n => n.toLocaleString('pt-BR');
  function mostrar(texto, tipo = '') { corpo.replaceChildren(el('p', 's ' + tipo, texto)); enviarBt.hidden = true; }
  fechar.addEventListener('click', () => janela.close());
  janela.addEventListener('close', () => { vez++; clearTimeout(vigia); });
  enviarBt.addEventListener('click', () => mandar());

  /* ── leitura do relatório ── */
  const tabelaAtual = () => [...document.querySelectorAll('table.a-IRR-table')].find(t =>
    [...t.querySelectorAll('th')].some(th => th.id === 'QTDNOTASNOVAS')) || null;
  const temMaisPaginas = regiao => [...regiao.querySelectorAll('.a-IRR-pagination-item:not(.is-disabled)')].some(i => i.querySelector('button:not([disabled]),a'));
  const carregando = regiao => [...document.querySelectorAll('.u-Processing')].some(e => e.getClientRects().length) || !!regiao.querySelector('[aria-busy="true"]');

  function numero(texto, onde) {
    const t = limpo(texto);
    if (t === '' || /^[-–—]$/.test(t)) return 0;
    if (!/^(\d+|\d{1,3}(\.\d{3})+)$/.test(t)) throw Error(`Número estranho em Notas Novas (${onde}): ${t}`);
    return Number(t.replace(/\./g, ''));
  }

  async function mostrarTudo() {
    const tabela = tabelaAtual();
    if (!tabela) throw Error('Não achei a coluna Notas Novas. Deixe o tipo Detalhado e clique em Filtrar.');
    const regiao = tabela.closest('.a-IRR-container');
    if (!temMaisPaginas(regiao)) return;
    const linhas = regiao.querySelector('.a-IRR-rowSelector select');
    const tudo = linhas && [...linhas.options].find(o => /^(tudo|todos|all)$/i.test(limpo(o.textContent)));
    if (!tudo) throw Error('O relatório tem mais páginas. Escolha Linhas = Tudo e envie de novo.');
    mostrar('Carregando todas as linhas…');
    linhas.value = tudo.value;
    const jq = unsafeWindow.apex?.jQuery;
    if (jq) jq(linhas).trigger('change');
    else linhas.dispatchEvent(new Event('change', { bubbles: true }));
    for (let i = 0; i < 300; i++) {           // até 90 s
      await espera(300);
      const t = tabelaAtual(), r = t?.closest('.a-IRR-container');
      if (t && t !== tabela && !temMaisPaginas(r) && !carregando(r)) return;
    }
    throw Error('O relatório demorou para carregar tudo. Tente enviar de novo.');
  }

  function ler() {
    const tabela = tabelaAtual();
    if (!tabela) throw Error('O relatório ainda está carregando. Tente de novo.');
    if (temMaisPaginas(tabela.closest('.a-IRR-container'))) throw Error('O relatório está em páginas. Escolha Linhas = Tudo e envie de novo.');
    const celula = (tr, coluna) => [...tr.children].find(td => (td.getAttribute('headers') || '').split(/\s+/).includes(coluna));
    const grupos = [];
    let g = null;
    for (const tr of tabela.querySelectorAll('tr')) {
      if (tr.closest('table') !== tabela) continue;
      const titulo = tr.querySelector('th.a-IRR-header--group');
      if (titulo) {
        const nome = /^Distribuidor\s*:\s*(.+)$/i.exec(limpo(titulo.textContent))?.[1];
        if (!nome) throw Error('O relatório precisa estar separado por Distribuidor.');
        if (grupos.some(x => x.nome === nome)) throw Error(`${nome} aparece duas vezes no relatório.`);
        grupos.push(g = { nome, soma: 0, total: null, semanas: new Set() });
        continue;
      }
      const td = celula(tr, 'QTDNOTASNOVAS');
      if (!td) continue;
      if (!g) throw Error('O relatório precisa estar separado por Distribuidor.');
      if (td.classList.contains('a-IRR-aggregate')) {
        const v = td.querySelector('.a-IRR-aggregate-value');
        if (v && g.total === null && /^\s*(soma|sum)/i.test(td.querySelector('.a-IRR-aggregate-type')?.textContent || '')) g.total = numero(v.textContent, g.nome);
        continue;
      }
      const s = semanaDe(celula(tr, 'SEMANA')?.textContent);
      if (!s) throw Error('Não achei a coluna Semana. Ela precisa aparecer no relatório.');
      g.semanas.add(s);
      g.soma += numero(td.textContent, g.nome);
    }
    if (!grupos.length) throw Error('Nenhum distribuidor no relatório. Clique em Filtrar primeiro.');
    // O total da linha "Soma" tem que ser igual à soma das semanas; se não for, falta linha na tela.
    for (const x of grupos) {
      if (x.total === null) throw Error(`${x.nome} está sem a linha de total. Nada foi enviado.`);
      if (x.total !== x.soma) throw Error(`O total de ${x.nome} (${x.total}) não bate com as semanas (${x.soma}). Nada foi enviado.`);
    }
    return grupos;
  }

  /* Semanas do filtro, da mais antiga para a mais nova */
  function periodo() {
    const ini = document.getElementById('P188_IDFECHAMENTOINI'), fim = document.getElementById('P188_IDFECHAMENTOFIM');
    const de = semanaDe(ini?.selectedOptions?.[0]?.textContent), ate = semanaDe(fim?.selectedOptions?.[0]?.textContent);
    if (!de || !ate) throw Error('Escolha a semana em De e em Até.');
    const ordem = s => Number(s.slice(3)) * 100 + Number(s.slice(0, 2));
    if (ordem(de) > ordem(ate)) throw Error('A semana De está depois da semana Até.');
    const todas = [...new Set([...ini.options, ...fim.options].map(o => semanaDe(o.textContent)).filter(Boolean))]
      .filter(s => ordem(s) >= ordem(de) && ordem(s) <= ordem(ate)).sort((a, b) => ordem(a) - ordem(b));
    return { de, ate, todas };
  }

  function codigos() {
    const mapa = new Map();
    for (const o of document.getElementById('P188_IDREPRESENTANTE')?.options || []) {
      const nome = /^(.*?) - (?:Ativo|Inativo) -/i.exec(limpo(o.textContent) + ' ')?.[1];
      if (!nome || !/^\d+$/.test(o.value)) continue;
      mapa.set(nome, mapa.has(nome) ? '' : o.value);   // nome repetido na lista: não confia no código
    }
    return mapa;
  }

  function pedir(metodo, caminho, dados) {
    return new Promise((ok, falha) => GM_xmlhttpRequest({
      method: metodo, url: BANCO + caminho + '.json', timeout: 20000,
      headers: { 'Content-Type': 'application/json' },
      data: dados === undefined ? undefined : JSON.stringify(dados),
      onload: r => {
        if (r.status < 200 || r.status >= 300) return falha(Error(`O banco recusou o envio (${r.status}).`));
        try { ok(JSON.parse(r.responseText || 'null')); } catch (e) { falha(Error('Resposta inválida do banco.')); }
      },
      onerror: () => falha(Error('Sem conexão com o banco. Tente de novo.')),
      ontimeout: () => falha(Error('O envio demorou demais. Tente de novo.'))
    }));
  }
  async function impressao(texto) {
    const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto));
    return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
  }

  /* Avisa quando as notas forem lançadas no HTML, enquanto a janela estiver aberta */
  function acompanhar(chave, id, n = 0) {
    clearTimeout(vigia);
    if (n > 60 || !janela.open) return;
    vigia = setTimeout(async () => {
      try {
        const a = await pedir('GET', 'aplicados/' + chave);
        if (!janela.open) return;
        if (a?.id === id) return mostrar(a.descartado ? 'O envio foi descartado no Notas Semanais.' : 'Notas já lançadas no Notas Semanais.', a.descartado ? '' : 'o');
      } catch (e) { /* tenta na próxima */ }
      acompanhar(chave, id, n + 1);
    }, n ? 10000 : 1500);
  }

  /* Lê e confere tudo; ainda não envia nada */
  async function preparar() {
    await mostrarTudo();
    const foto = l => JSON.stringify(l.map(x => [x.nome, x.total, [...x.semanas]]));
    const primeira = foto(ler());
    await espera(500);
    const grupos = ler();
    if (foto(grupos) !== primeira) throw Error('O relatório ainda está mudando. Tente de novo.');

    const p = periodo(), vistas = new Set(grupos.flatMap(x => [...x.semanas]));
    if ([...vistas].some(s => !p.todas.includes(s))) throw Error('A tabela não é do período escolhido em De e Até. Clique em Filtrar e envie de novo.');
    const duvidas = [];
    if (p.todas.length !== SEMANAS) duvidas.push(`O filtro está com ${p.todas.length} semana${p.todas.length === 1 ? '' : 's'}, e não ${SEMANAS}.`);
    if (!vistas.has(p.de) || !vistas.has(p.ate)) duvidas.push(`Nenhuma linha da semana ${!vistas.has(p.ate) ? p.ate : p.de}. Se mudou o período, clique em Filtrar antes.`);
    if ([...tabelaAtual().closest('.a-IRR-container').querySelectorAll('.a-IRR-controls-item--filter,.a-IRR-controls-item--search')]
      .some(i => i.querySelector('input[type="checkbox"]')?.checked !== false)) duvidas.push('Há um filtro ou pesquisa extra na tabela, e o total pode estar menor.');

    const reps = codigos(), filial = document.getElementById('P0_IDFILIAL');
    const linhas = grupos.map(x => ({ nome: x.nome, total: x.total, semanas: x.semanas.size, rep: reps.get(x.nome) || '' }));
    const [semana, ano] = p.ate.split('/').map(Number);
    const idFilial = /^\w{1,20}$/.test(filial?.value || '') ? filial.value : '0';
    const chave = `${ano}_${String(semana).padStart(2, '0')}_${idFilial}`;
    const id = await impressao(JSON.stringify([chave, p.de, linhas]));
    return { chave, duvidas, envio: { id, semana, ano, de: p.de, ate: p.ate, filial: limpo(filial?.selectedOptions?.[0]?.textContent).slice(0, 60), enviadoEm: { '.sv': 'timestamp' }, linhas } };
  }

  async function abrir() {
    if (janela.open) return;
    const minha = ++vez;
    dados = null;
    fechar.textContent = 'Cancelar';
    janela.classList.toggle('escuro', document.documentElement.getAttribute('data-romance-theme') === 'dark');
    mostrar('Lendo o relatório…');
    janela.showModal();
    try {
      const d = await preparar();
      if (minha !== vez) return;               // fechou a janela enquanto lia
      dados = d;
      const e = d.envio, r = el('div', 'r'), tab = el('table');
      r.append(el('span', '', 'Vai para a semana'), el('span', '', 'Total de Notas Novas'), el('b', '', e.ate), el('b', '', br(e.linhas.reduce((s, l) => s + l.total, 0))),
        el('span', '', `Soma de ${e.de} até ${e.ate}`), el('span', '', e.filial));
      for (const l of e.linhas) { const tr = tab.insertRow(); const n = tr.insertCell(); n.textContent = n.title = l.nome; tr.insertCell().textContent = br(l.total); }
      corpo.replaceChildren(r, ...d.duvidas.map(t => el('p', 'd', t)), tab);
      corpo.scrollTop = 0;
      enviarBt.textContent = `Enviar ${e.linhas.length} ${e.linhas.length === 1 ? 'nome' : 'nomes'}`;
      enviarBt.hidden = false;
      enviarBt.focus();
    } catch (x) {
      if (minha === vez) { mostrar(x.message || String(x), 'e'); fechar.textContent = 'Fechar'; }
    }
  }

  async function mandar() {
    const d = dados, minha = vez;
    if (!d) return;
    dados = null;                              // um clique, um envio
    mostrar('Enviando…');
    try {
      await pedir('PUT', 'envios/' + d.chave, d.envio);
      if (minha !== vez) return;
      mostrar(`Semana ${d.envio.ate} enviada. Abra o Notas Semanais para conferir e lançar.`, 'o');
      acompanhar(d.chave, d.envio.id);
    } catch (x) {
      if (minha === vez) mostrar(x.message || String(x), 'e');
    }
    fechar.textContent = 'Fechar';
  }
})();
