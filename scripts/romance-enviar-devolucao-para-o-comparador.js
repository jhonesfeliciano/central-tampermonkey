// @central-id romance-enviar-devolucao-para-o-comparador
// @central-name Romance | Enviar Devolução para o Comparador de Quantidades
// @central-version 1.0.0
// @central-match https://sistema.romancemoda.com.br/apex/*
// @central-enabled true

// Módulo da Central. Envie este arquivo para scripts/ no GitHub.
// Página 115 (Devoluções de Distribuidor): lê Código, Produto e Qtd Total dos itens
// e manda para o prato da Franquia no Comparador de Quantidades.
// Só lê a página: não altera nada no sistema. O botão abre uma prévia com os totais
// e o envio só acontece ao clicar em "Enviar" nela.
(function () {
  'use strict';

  if (document.getElementById('pFlowStepId')?.value !== '115') return;
  if (document.getElementById('cq-modal')) return;   // já está rodando nesta página

  const BANCO = 'https://acompanhamentos-reta-final-default-rtdb.firebaseio.com/comparador-balanco-sistema';
  const limpo = t => String(t ?? '').replace(/\s+/g, ' ').trim();
  const br = n => n.toLocaleString('pt-BR');
  const el = (tag, classe, texto) => { const e = document.createElement(tag); if (classe) e.className = classe; if (texto !== undefined) e.textContent = texto; return e; };

  /* ── leitura da página ── */
  const colunaDe = c => limpo(c.getAttribute('headers') || c.id);
  const acharTabela = () => [...document.querySelectorAll('table.t-Report-report')].find(t => {
    const cs = [...t.querySelectorAll('thead th')].map(colunaDe);
    return ['Código', 'Produto', 'Qtd Total'].every(c => cs.includes(c));
  }) || null;

  /* campo que pode ser digitável ou só leitura, conforme a situação da devolução */
  function campo(id) {
    const e = document.getElementById(id), visto = document.getElementById(id + '_DISPLAY');
    if (visto) return limpo(visto.textContent);
    if (!e) return '';
    if (e.tagName === 'SELECT') return limpo(e.selectedOptions[0]?.textContent);
    return limpo('value' in e ? e.value : e.textContent);
  }
  const vazio = t => t === '' || /^[-–—]$/.test(t);
  function numero(texto, onde) {
    if (!/^(\d+|\d{1,3}(\.\d{3})+)$/.test(texto)) throw Error(`Quantidade estranha em ${onde}: ${texto || 'vazia'}. Nada foi enviado.`);
    return Number(texto.replace(/\./g, ''));
  }

  function ler() {
    const tabela = acharTabela();
    if (!tabela) throw Error('Não achei a tabela com Código, Produto e Qtd Total.');
    const itens = [];
    let total = null;
    for (const tr of tabela.tBodies[0]?.rows || []) {
      const valor = c => { const td = [...tr.cells].find(x => colunaDe(x) === c), i = td?.querySelector('input:not([type="hidden"]),select'); return limpo(i ? i.value : td?.textContent); };
      const cod = valor('Código'), prod = valor('Produto'), qtd = valor('Qtd Total');
      if (tr.id.startsWith('init_row')) continue;                       // linha-modelo escondida do sistema
      if (vazio(cod)) {
        if (vazio(prod) && vazio(qtd)) continue;
        if (!vazio(prod)) throw Error(`${prod} está sem código. Nada foi enviado.`);
        if (total !== null) throw Error('A tabela tem mais de uma linha de total. Nada foi enviado.');
        total = numero(qtd, 'total');                                   // última linha: só os totais
        continue;
      }
      itens.push([cod, vazio(prod) ? '' : prod, numero(qtd, `${cod} ${prod}`)]);
    }
    if (!itens.length) throw Error('Esta devolução ainda não tem itens.');

    const pecas = itens.reduce((s, i) => s + i[2], 0), codigos = new Set(itens.map(i => i[0])).size, naPagina = campo('P115_QUANTIDADE');
    if (/^\d[\d.]*$/.test(naPagina)) {
      const q = Number(naPagina.replace(/\./g, ''));
      if (q !== itens.length && q !== codigos) throw Error(`A tabela mostra ${br(itens.length)} itens e a devolução tem ${br(q)}. Nada foi enviado.`);
    }
    if (total === null) throw Error('Não achei a linha de total da tabela, então não dá para conferir. Nada foi enviado.');
    if (total !== pecas) throw Error(`A soma dos itens (${br(pecas)}) não bate com o total da página (${br(total)}). Nada foi enviado.`);

    const devolucao = campo('P115_IDDEVOLUCAOREPRES'), semana = campo('P115_SEMANA'), rep = campo('P115_IDREPRESENTANTE');
    if (!/^\d{1,15}$/.test(devolucao)) throw Error('Não achei o número da devolução. Grave a devolução antes de enviar.');
    return {
      itens, pecas, codigos, situacao: campo('P115_SITUACAO'),
      resumo: {
        devolucao, semana: semana.slice(0, 12), codDistribuidor: limpo(document.getElementById('P115_IDREPRESENTANTE')?.value).slice(0, 20),
        distribuidor: rep.replace(/\s*\(\d+\).*$/, '').slice(0, 80), totalItens: itens.length, totalPecas: pecas
      }
    };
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

  /* ── botão no título de "Itens da Devolução"; volta sozinho se a página o tirar ── */
  const cor = el('style');
  cor.textContent = `#cq-enviar{display:inline-flex;align-items:center;height:34px;margin:0 4px;padding:0 16px;border:1px solid #fff;border-radius:6px;background:#0f4d42;color:#fff;font:600 14px/1 "Segoe UI",system-ui,Arial,sans-serif;white-space:nowrap;cursor:pointer}
    #cq-enviar:hover{background:#1a6355}#cq-enviar:focus-visible{outline:3px solid #e3b341;outline-offset:2px}`;
  document.head.append(cor);
  const botao = el('button', '', 'Enviar para o Comparador');
  botao.type = 'button';
  botao.id = 'cq-enviar';
  botao.title = 'Ver a prévia e enviar os itens para o prato da Franquia';
  botao.addEventListener('click', () => abrir());
  function fixar() {
    const tabela = acharTabela(), regiao = tabela?.closest('.t-Region');
    if (!tabela) return;
    const lugar = regiao?.querySelector('.t-Region-headerItems--buttons');
    if (lugar) { if (botao.parentElement !== lugar) lugar.prepend(botao); }
    else if (botao.nextElementSibling !== tabela) tabela.before(botao);
  }
  fixar();
  setInterval(fixar, 1000);

  /* ── prévia (isolada do visual da página) ── */
  const casa = el('div');
  casa.id = 'cq-modal';
  const raiz = casa.attachShadow({ mode: 'open' });
  raiz.innerHTML = `<style>
    dialog{--f:#fbfdfc;--t:#12241f;--m:#4d625b;--l:#dfe8e4;--z:#f0f5f3;--c:#0f4d42;--c2:#1a6355;--a:#fbeecb;--at:#5c4207;--e:#b3182f;--o:#11713f;
      width:min(640px,calc(100vw - 32px));max-height:min(88vh,780px);padding:0;border:0;border-radius:12px;background:var(--f);color:var(--t);
      font:14px/1.45 "Segoe UI",system-ui,Arial,sans-serif;box-shadow:0 24px 60px rgba(0,0,0,.35)}
    dialog.escuro{color-scheme:dark;--f:#131d1a;--t:#e8f1ee;--m:#a0b4ad;--l:#2b3d37;--z:#1a2723;--c:#1a6355;--c2:#23806e;--a:#3d300d;--at:#f7dc8e;--e:#ff8c99;--o:#6bd79a}
    dialog[open]{display:grid;grid-template-rows:auto minmax(0,1fr) auto}
    dialog::backdrop{background:rgba(5,20,16,.5)}
    *{box-sizing:border-box}p{margin:0}
    header{padding:18px 22px 12px}h2{margin:0;font-size:19px;font-weight:600;white-space:nowrap}
    header p{color:var(--m);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    main{display:flex;flex-direction:column;gap:12px;min-height:0;padding:0 22px 14px}
    .r{display:grid;grid-template-columns:1fr 1fr;border-radius:8px;background:var(--z)}
    .r div{padding:11px 16px}.r div+div{border-left:1px solid var(--l)}
    .r span{display:block;font-size:13px;color:var(--m);white-space:nowrap}.r b{display:block;font-size:26px;line-height:1.2;font-weight:600;white-space:nowrap;font-variant-numeric:tabular-nums}
    .d{padding:9px 12px;border-radius:8px;background:var(--a);color:var(--at);font-weight:600}
    .s{padding:18px 0;font-weight:600}.s.e{color:var(--e)}.s.o{color:var(--o)}
    .q{overflow:auto;min-height:120px;border:1px solid var(--l);border-radius:8px;scrollbar-width:thin}
    table{width:100%;border-collapse:collapse}
    th{position:sticky;top:0;background:var(--z);color:var(--m);font-size:12.5px;font-weight:600}
    th,td{padding:7px 12px;text-align:left;white-space:nowrap;border-bottom:1px solid var(--l)}
    tr:last-child td{border-bottom:0}
    td:first-child{font-weight:600;font-variant-numeric:tabular-nums}
    td:nth-child(2){max-width:0;width:100%;overflow:hidden;text-overflow:ellipsis}
    th:last-child,td:last-child{text-align:right;font-variant-numeric:tabular-nums}td:last-child{font-weight:600}
    footer{display:flex;justify-content:flex-end;gap:8px;padding:12px 22px 16px;border-top:1px solid var(--l)}
    button{min-height:38px;padding:0 16px;border-radius:7px;border:1px solid var(--l);background:transparent;color:inherit;font:inherit;font-weight:600;white-space:nowrap;cursor:pointer}
    button:hover{background:var(--z)}button.p{background:var(--c);border-color:var(--c);color:#fff}button.p:hover{background:var(--c2)}
    button:focus-visible,.q:focus-visible{outline:3px solid #e3b341;outline-offset:2px}[hidden]{display:none!important}
    @media(max-width:480px){header{padding-inline:16px}main{padding-inline:16px}footer{padding-inline:16px}}
  </style><dialog aria-labelledby="t"><header><h2 id="t">Enviar para o Comparador</h2><p id="q"></p></header><main aria-live="polite"></main><footer><button id="x">Cancelar</button><button id="v" class="p" hidden></button></footer></dialog>`;
  document.body.append(casa);
  const janela = raiz.querySelector('dialog'), quem = raiz.querySelector('#q'), corpo = raiz.querySelector('main'), fechar = raiz.querySelector('#x'), enviar = raiz.querySelector('#v');
  let vez = 0, dados = null;
  function mostrar(texto, tipo = '') { corpo.replaceChildren(el('p', 's ' + tipo, texto)); enviar.hidden = true; }
  fechar.addEventListener('click', () => janela.close());
  janela.addEventListener('close', () => { if (janela.open) return; vez++; dados = null; });
  enviar.addEventListener('click', () => mandar());
  for (const tipo of ['keydown', 'keyup', 'keypress']) janela.addEventListener(tipo, e => e.stopPropagation());   // atalhos da página não reagem à prévia

  function abrir() {
    if (janela.open) return;
    const minha = ++vez;
    fechar.textContent = 'Cancelar';
    quem.textContent = '';
    janela.classList.toggle('escuro', document.documentElement.getAttribute('data-romance-theme') === 'dark');
    janela.showModal();
    try {
      const d = dados = ler(), r = d.resumo;
      quem.textContent = quem.title = [`Devolução ${r.devolucao}`, r.semana && `Semana ${r.semana}`, r.distribuidor].filter(Boolean).join(' · ');
      const caixa = el('div', 'r');
      for (const [rot, n] of [['Total de itens', r.totalItens], ['Total de peças', r.totalPecas]]) { const c = el('div'); c.append(el('span', '', rot), el('b', '', br(n))); caixa.append(c); }
      const avisos = [];
      if (d.situacao && !/^conclu[ií]da$/i.test(d.situacao)) avisos.push(`A devolução está "${d.situacao}". Se mudar algum item, envie de novo.`);
      const repetidos = d.itens.length - d.codigos;
      if (repetidos) avisos.push(`${br(repetidos)} ${repetidos === 1 ? 'linha repete um código' : 'linhas repetem códigos'}. O Comparador soma as quantidades.`);
      const tab = el('table'), cab = tab.createTHead().insertRow(), linhas = tab.createTBody();
      for (const c of ['Código', 'Produto', 'Qtd Total']) cab.append(el('th', '', c));
      for (const [cod, prod, qtd] of d.itens) { const tr = linhas.insertRow(); tr.insertCell().textContent = cod; const n = tr.insertCell(); n.textContent = n.title = prod || 'Sem nome'; tr.insertCell().textContent = br(qtd); }
      const rola = el('div', 'q');
      rola.tabIndex = 0;
      rola.append(tab);
      corpo.replaceChildren(caixa, ...avisos.map(t => el('p', 'd', t)), rola);
      enviar.textContent = `Enviar ${br(r.totalItens)} ${r.totalItens === 1 ? 'item' : 'itens'}`;
      enviar.hidden = false;
      enviar.focus();
      pedir('GET', '/resumos/' + r.devolucao).then(a => {
        if (minha !== vez || dados !== d || !a) return;
        caixa.after(el('p', 'd', `Já enviada antes, com ${br(Number(a.totalItens) || 0)} itens e ${br(Number(a.totalPecas) || 0)} peças. Este envio substitui aquele.`));
      }).catch(() => { /* só o aviso de envio anterior; o envio mostra o próprio erro */ });
    } catch (x) {
      mostrar(x.message || String(x), 'e');
      fechar.textContent = 'Fechar';
    }
  }

  async function mandar() {
    const d = dados, minha = vez;
    if (!d) return;
    dados = null;                              // um clique, um envio
    mostrar('Enviando…');
    try {
      const { devolucao } = d.resumo, id = await impressao(JSON.stringify([d.resumo, d.itens]));
      // resumo e itens entram juntos: ou grava os dois, ou nenhum
      await pedir('PATCH', '', {
        ['resumos/' + devolucao]: { ...d.resumo, id, enviadoEm: { '.sv': 'timestamp' } },
        ['itens/' + devolucao]: { id, linhas: d.itens }
      });
      if (minha !== vez) return;
      mostrar(`Enviado: ${br(d.resumo.totalItens)} itens e ${br(d.pecas)} peças. Abra o Comparador e clique no prato da Franquia.`, 'o');
    } catch (x) {
      if (minha === vez) mostrar(x.message || String(x), 'e');
    }
    fechar.textContent = 'Fechar';
  }
})();
