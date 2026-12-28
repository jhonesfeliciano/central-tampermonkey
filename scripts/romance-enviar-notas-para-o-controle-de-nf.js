// @central-id romance-enviar-notas-para-o-controle-de-nf
// @central-name Romance | Enviar notas para o Controle de NF
// @central-version 1.0.1
// @central-match https://sistema.romancemoda.com.br/apex/*
// @central-enabled true

// Descrição: Página 22 (Recebimento de Compras): envia número, data, emitente e valor das notas para o Controle de NF por Recebimento.
// Origem: lm-controle-nf
// Módulo da Central: não instale este arquivo direto no Tampermonkey.

(function () {
const centralDados = (() => {
    const VAZIO = '\u0000central-vazio';
    const INDICE = '__central_chaves__';
    const { get, set, delete: apagar } = API.storage; // gaveta só deste módulo
    const chaves = () => { const c = get(INDICE, null); return Array.isArray(c) ? c : []; };
    const ouvintes = new Map();
    const avisar = (chave, antigo, novo, deFora) => ouvintes.forEach(o => {
        if (o.chave !== chave) return;
        o.ultimo = JSON.stringify(novo);
        o.funcao(chave, antigo, novo, deFora);
    });
    const dados = {
        ler(chave, padrao) { const v = get(chave, VAZIO); return v === VAZIO ? padrao : v; },
        gravar(chave, valor) {
            const antigo = ouvintes.size ? dados.ler(chave) : undefined;
            set(chave, valor);
            const c = chaves();
            if (!c.includes(chave)) set(INDICE, [...c, chave]);
            avisar(chave, antigo, valor, false);
        },
        apagar(chave) {
            const antigo = ouvintes.size ? dados.ler(chave) : undefined;
            apagar(chave);
            const c = chaves();
            if (c.includes(chave)) set(INDICE, c.filter(k => k !== chave));
            avisar(chave, antigo, undefined, false);
        },
        listar: chaves,
        ouvir(chave, funcao) {
            const o = { chave, funcao, ultimo: JSON.stringify(dados.ler(chave)) };
            o.relogio = setInterval(() => { // percebe mudanças feitas em outras guias
                const novo = dados.ler(chave);
                if (JSON.stringify(novo) === o.ultimo) return;
                const antigo = o.ultimo === undefined ? undefined : JSON.parse(o.ultimo);
                o.ultimo = JSON.stringify(novo);
                funcao(chave, antigo, novo, true);
            }, 1000);
            const id = Math.random().toString(36).slice(2);
            ouvintes.set(id, o);
            return id;
        },
        desligar(id) { const o = ouvintes.get(id); if (o) { clearInterval(o.relogio); ouvintes.delete(id); } }
    };
    return dados;
})();

const GM_getValue = centralDados.ler;

const GM_setValue = centralDados.gravar;

const centralIniciar = () => (function () {
// ======== CÓDIGO ORIGINAL ========
// Só lê a tabela: não altera nada no Romance.
// Envia apenas o número, a data, o emitente e o valor de cada nota. Situação, data de recebimento,
// data de confirmação e quem recebeu são do estoque e não são lidos: a chegada é marcada no relatório.
// Quem decide o que é nota nova e o que é repetida é o relatório, que tem os dados atualizados.
(function () {
  'use strict';

  const passo = document.getElementById('pFlowStepId')?.value;
  if (passo ? passo !== '22' : !document.getElementById('P22_NUMERONF')) return;
  if (document.getElementById('cnf-janela')) return;   // já está rodando nesta página

  const ENDERECO = 'cnf_endereco_relatorio', GUIA = 'controle-nf-lm', COLA = 'NOTAS-DO-ROMANCE:';
  const REGIAO = 'R3094647205567339490';
  const espera = ms => new Promise(r => setTimeout(r, ms));
  const limpo = t => String(t || '').replace(/\s+/g, ' ').trim();
  const br = v => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const notas = n => n === 1 ? '1 nota' : `${n} notas`;

  /* ── botão: mesmo formato do Filtrar, em azul, sempre logo abaixo dele ── */
  const acharFiltrar = () => document.getElementById('B1483830624472864718')
    || document.querySelector('button[data-otel-label="FILTRAR"]')
    || [...document.querySelectorAll('button.t-Button')].find(b => b.id !== 'cnf-enviar' && /^filtrar$/i.test(limpo(b.textContent))) || null;
  const botao = document.createElement('button');
  botao.type = 'button';
  botao.id = 'cnf-enviar';
  botao.title = 'Conferir e enviar as notas desta lista para o Controle de NF por Recebimento';
  botao.addEventListener('click', () => abrir());
  function fixar() {
    const filtrar = acharFiltrar();
    if (!filtrar) return;
    if (botao.className !== filtrar.className) {
      botao.className = filtrar.className;
      botao.innerHTML = '<span class="t-Button-label">Enviar para o Controle de NF</span>';
    }
    if (filtrar.nextElementSibling !== botao) filtrar.after(botao);
  }
  const cor = document.createElement('style');
  cor.textContent = `#cnf-enviar{background:#1d5fbf !important;border-color:#1d5fbf !important;color:#fff !important;white-space:nowrap}
    #cnf-enviar .t-Button-label{color:#fff !important;white-space:nowrap}
    #cnf-enviar:hover,#cnf-enviar:active{background:#174c99 !important;border-color:#174c99 !important}
    #cnf-enviar:focus-visible{outline:2px solid #1d5fbf !important;outline-offset:2px}`;
  document.head.append(cor);
  fixar();
  setInterval(fixar, 1000);

  /* ── janela de conferência (isolada do visual da página) ── */
  const casa = document.createElement('div');
  casa.id = 'cnf-janela';
  const raiz = casa.attachShadow({ mode: 'open' });
  raiz.innerHTML = `<style>
    dialog{--f:#fff;--t:#1d2430;--m:#5d6878;--l:#e2e6ec;--b:#8a96a8;--z:#f5f7f9;--c:#1d5fbf;--a:#fdf3e1;--at:#7d4a05;--e:#b42318;--o:#1b7a3d;
      width:min(680px,calc(100vw - 32px));max-height:min(86vh,760px);padding:0;border:0;border-radius:12px;background:var(--f);color:var(--t);
      font:14px/1.45 "Segoe UI",system-ui,Arial,sans-serif;box-shadow:0 24px 60px rgba(0,0,0,.35)}
    dialog.escuro{--f:#1c222b;--t:#eef1f5;--m:#a3adbb;--l:#343d4a;--b:#6b7789;--z:#242c37;--a:#3a2b12;--at:#f3c277;--e:#ff9d94;--o:#6fd996}
    dialog[open]{display:grid;grid-template-rows:auto minmax(0,1fr) auto}
    dialog::backdrop{background:rgba(12,17,25,.55)}
    header{padding:18px 22px 12px}
    h2{margin:0;font-size:18px;font-weight:700;white-space:nowrap}
    p{margin:0}.m{color:var(--m)}
    main{overflow:auto;padding:0 22px 14px;scrollbar-width:thin}
    main>*+*{margin-top:12px}
    .r{display:flex;justify-content:space-between;gap:16px;align-items:baseline;padding:12px 14px;border-radius:8px;background:var(--z);white-space:nowrap}
    .r b{font-size:22px;line-height:1.2;font-variant-numeric:tabular-nums}
    .d{padding:9px 12px;border-radius:8px;background:var(--a);color:var(--at);font-weight:600}
    .s{padding:14px 0 4px;font-weight:600;font-size:15px}.s.e{color:var(--e)}.s.o{color:var(--o)}
    table{width:100%;border-collapse:collapse}
    td{padding:7px 0;border-top:1px solid var(--l);white-space:nowrap;font-variant-numeric:tabular-nums}
    td+td{padding-left:14px}
    td:nth-child(1){font-weight:700}td:nth-child(2){max-width:0;width:100%;overflow:hidden;text-overflow:ellipsis}td:nth-child(3){color:var(--m)}td:nth-child(4){text-align:right;font-weight:600}
    form{display:grid;gap:6px}label{font-weight:600}
    input{height:38px;padding:0 10px;border:1px solid var(--b);border-radius:6px;background:var(--f);color:inherit;font:inherit;min-width:0;width:100%;box-sizing:border-box}
    footer{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:8px;padding:12px 22px 16px;border-top:1px solid var(--l)}
    button{min-height:38px;padding:0 16px;border-radius:6px;border:1px solid var(--l);background:transparent;color:inherit;font:inherit;font-weight:600;white-space:nowrap;cursor:pointer}
    button:hover{background:var(--z)}button.p{background:var(--c);border-color:var(--c);color:#fff}button.p:hover{filter:brightness(.92)}
    button.t{border-color:transparent;margin-right:auto;padding:0 8px;margin-left:-8px;color:var(--m)}
    :is(button,input):focus-visible{outline:2px solid var(--c);outline-offset:2px}[hidden]{display:none!important}
  </style><dialog aria-labelledby="t"><header><h2 id="t">Enviar para o Controle de NF</h2><p class="m">Vão só número, data, emitente e valor. A chegada você marca no relatório.</p></header><main></main>
  <footer><button id="e" class="t" hidden>Trocar endereço</button><button id="x">Cancelar</button><button id="c" hidden>Copiar</button><button id="v" class="p" hidden>Enviar</button></footer></dialog>`;
  document.body.append(casa);
  const q = s => raiz.querySelector(s), janela = q('dialog'), corpo = q('main'), fechar = q('#x'), copiarBt = q('#c'), enviarBt = q('#v'), enderecoBt = q('#e');
  let vez = 0, lido = null, conversa = null;
  const el = (tag, classe, texto) => { const e = document.createElement(tag); if (classe) e.className = classe; if (texto !== undefined) e.textContent = texto; return e; };
  function mostrar(textos, tipo = '') {
    corpo.replaceChildren(...[].concat(textos).map((t, i) => el('p', i ? 'm' : 's ' + tipo, t)));
    copiarBt.hidden = enviarBt.hidden = enderecoBt.hidden = true;
  }
  fechar.addEventListener('click', () => janela.close());
  janela.addEventListener('close', () => { vez++; conversa = null; });
  copiarBt.addEventListener('click', copiar);
  enviarBt.addEventListener('click', enviar);
  enderecoBt.addEventListener('click', () => pedirEndereco());

  /* ── leitura da tabela ── */
  // O cabeçalho fixo do APEX cria uma segunda tabela, só com os títulos, antes da verdadeira: vale a que tem linhas de notas.
  const regiao = () => document.getElementById(REGIAO) || document.querySelector('.a-IRR-table')?.closest('.t-Region') || null;
  const tabelaAtual = () => {
    const l = [...(regiao()?.querySelectorAll('table.a-IRR-table') || [])];
    return l.find(t => t.querySelector('td[headers~="DOCUMENTO"]')) || l.find(t => t.querySelector('td')) || l[0] || null;
  };
  const temMaisPaginas = r => [...r.querySelectorAll('.a-IRR-pagination-item:not(.is-disabled)')].some(i => i.querySelector('button:not([disabled]),a'));
  const carregando = r => [...document.querySelectorAll('.u-Processing')].some(e => e.getClientRects().length) || !!r.querySelector('[aria-busy="true"]');

  async function mostrarTudo() {
    const r = regiao(), tabela = tabelaAtual();
    if (!tabela) throw Error(r?.querySelector('.a-IRR-noDataMsg') ? 'A lista está vazia. Mude o filtro e clique em Filtrar.' : 'Não achei a tabela de notas. Clique em Filtrar e tente de novo.');
    if (!temMaisPaginas(r)) return;
    const linhas = document.getElementById(REGIAO + '_row_select') || r.querySelector('.a-IRR-rowSelector select');
    const tudo = linhas && [...linhas.options].find(o => /^(tudo|todos|all)$/i.test(limpo(o.textContent)));
    if (!tudo) throw Error('A lista tem mais páginas. Em Linhas, escolha Tudo e envie de novo.');
    mostrar('Carregando todas as linhas…');
    linhas.value = tudo.value;
    const jq = unsafeWindow.apex?.jQuery;
    if (jq) jq(linhas).trigger('change'); else linhas.dispatchEvent(new Event('change', { bubbles: true }));
    for (let i = 0; i < 300; i++) {           // até 90 s
      await espera(300);
      const t = tabelaAtual(), n = regiao();
      if (t && t !== tabela && !temMaisPaginas(n) && !carregando(n)) return;
    }
    throw Error('A lista demorou para carregar tudo. Tente enviar de novo.');
  }

  // [código da coluna, título na tela]. As colunas de recebimento não entram aqui de propósito.
  const COLUNAS = { numero: ['DOCUMENTO', 'Nr NF'], data: ['DTNF', 'Data NF'], emitente: ['EMITENTE', 'Emitente'], valor: ['C5210123682174334307', 'Valor Total'] };
  function ler() {
    const tabela = tabelaAtual();
    if (!tabela) throw Error('A lista ainda está carregando. Tente de novo.');
    if (temMaisPaginas(regiao())) throw Error('A lista está em páginas. Em Linhas, escolha Tudo e envie de novo.');
    const ths = [...tabela.querySelectorAll('th')], col = {};
    for (const [k, [id, titulo]] of Object.entries(COLUNAS)) {
      const th = ths.find(t => t.id === id) || ths.find(t => limpo(t.textContent).toLowerCase() === titulo.toLowerCase());
      if (!th) throw Error(`A coluna ${titulo} não está na tabela. Mostre essa coluna em Ações e tente de novo.`);
      col[k] = th.id;
    }
    const boas = new Map(), ruins = [];
    for (const tr of tabela.querySelectorAll('tr')) {
      if (tr.closest('table') !== tabela) continue;
      const cel = id => [...tr.children].find(td => td.tagName === 'TD' && (td.getAttribute('headers') || '').split(/\s+/).includes(id));
      const c = cel(col.numero);
      if (!c || c.classList.contains('a-IRR-aggregate')) continue;
      const t = k => limpo(cel(col[k])?.textContent), numero = t('numero'), emitente = t('emitente');
      const link = [...tr.querySelectorAll('a[href]')].map(a => /P25_IDNOTAFISCAL(?::|%3A)(\d+)/i.exec(a.getAttribute('href'))?.[1]).find(Boolean);
      const d = /^(\d\d)\/(\d\d)\/(\d{4})$/.exec(t('data')), v = t('valor');
      const valor = /^(\d{1,3}(\.\d{3})+|\d+)(,\d{1,2})?$/.test(v) ? Number(v.replace(/\./g, '').replace(',', '.')) : null;
      if (!link || !/^\d+$/.test(numero) || !emitente || emitente === '-' || !d || valor === null) { ruins.push(numero || '?'); continue; }
      boas.set(link, { id: link, numero, emissao: `${d[3]}-${d[2]}-${d[1]}`, emitente, valor });
    }
    if (!boas.size && !ruins.length) throw Error('Nenhuma nota na lista. Mude o filtro e clique em Filtrar.');
    return { notas: [...boas.values()], ruins };
  }

  async function abrir() {
    if (janela.open) return;
    const minha = ++vez;
    lido = null;
    fechar.textContent = 'Cancelar';
    janela.classList.toggle('escuro', document.documentElement.getAttribute('data-romance-theme') === 'dark');
    mostrar('Lendo a lista…');
    janela.showModal();
    try {
      await mostrarTudo();
      const a = JSON.stringify(ler());
      await espera(300);
      const b = ler();
      if (JSON.stringify(b) !== a) throw Error('A lista ainda está mudando. Tente de novo.');
      if (minha !== vez) return;
      lido = b;
      GM_getValue(ENDERECO, '') ? lista() : pedirEndereco();
    } catch (x) {
      if (minha === vez) { mostrar(x.message || String(x), 'e'); fechar.textContent = 'Fechar'; }
    }
  }

  function lista() {
    const l = lido.notas, r = el('div', 'r'), tab = el('table');
    r.append(el('b', '', notas(l.length)), el('b', '', br(l.reduce((s, n) => s + n.valor, 0))));
    for (const n of l) {
      const tr = tab.insertRow(), c = t => { const td = tr.insertCell(); td.textContent = t; return td; };
      c(n.numero); c(n.emitente).title = n.emitente; c(n.emissao.split('-').reverse().join('/')); c(br(n.valor));
    }
    corpo.replaceChildren(r, ...(lido.ruins.length ? [el('p', 'd', `Não consegui ler ${notas(lido.ruins.length)} e elas não vão: ${lido.ruins.slice(0, 8).join(', ')}.`)] : []), tab);
    corpo.scrollTop = 0;
    const arquivo = GM_getValue(ENDERECO, '') === 'arquivo';
    fechar.textContent = 'Cancelar';
    copiarBt.hidden = !l.length; copiarBt.classList.toggle('p', arquivo);
    enviarBt.hidden = !l.length || arquivo; enviarBt.textContent = `Enviar ${notas(l.length)}`;
    enderecoBt.hidden = false;
    (arquivo ? copiarBt : enviarBt).focus();
  }

  /* Endereço do relatório: perguntado uma vez e guardado só neste navegador */
  function pedirEndereco() {
    mostrar('Qual é o endereço do Controle de NF?');
    const f = el('form'), i = el('input'), lb = el('label', '', 'Endereço do relatório'), aviso = el('p', 'm', 'Abra o relatório, copie o endereço da barra do navegador e cole aqui. Só precisa fazer isso uma vez.'), salvar = el('button', 'p', 'Salvar endereço');
    i.id = 'end'; lb.htmlFor = 'end'; i.placeholder = 'https://'; i.autocomplete = 'off'; i.spellcheck = false;
    const atual = GM_getValue(ENDERECO, ''); if (/^http/.test(atual)) i.value = atual;
    f.append(lb, i, aviso, salvar);
    f.addEventListener('submit', e => {
      e.preventDefault();
      const v = i.value.trim().replace(/^"|"$/g, '');
      let u = null;
      try { u = new URL(/^[\w-]+(\.[\w-]+)+(\/|$)/.test(v) ? 'https://' + v : v); } catch (x) { /* avisa abaixo */ }
      if (u?.protocol === 'file:' || /^[a-z]:[\\/]/i.test(v)) GM_setValue(ENDERECO, 'arquivo');   // arquivo no computador: o navegador não deixa abrir daqui, então copia e cola
      else if (u && /^https?:$/.test(u.protocol) && !/romancemoda\.com\.br$/i.test(u.hostname)) { u.hash = ''; GM_setValue(ENDERECO, u.href); }
      else { aviso.textContent = 'Este endereço não serve. Copie o endereço da página do Controle de NF.'; aviso.className = 'd'; return i.focus(); }
      lista();
    });
    corpo.append(f);
    i.focus();
  }

  /* ── envio ── */
  const pacote = () => ({ app: 'controle-nf-recebimento', versao: 1, notas: lido.notas });
  function copiar() {
    GM_setClipboard(COLA + JSON.stringify(pacote()), 'text');
    mostrar([`${notas(lido.notas.length)} ${lido.notas.length === 1 ? 'copiada' : 'copiadas'}.`, 'Agora abra o Controle de NF e aperte Ctrl+V em qualquer parte da tela.'], 'o');
    fechar.textContent = 'Fechar';
  }

  // Abre o relatório em outra guia (ou reaproveita a que este botão já abriu) e entrega as notas a ele.
  async function enviar() {
    const url = GM_getValue(ENDERECO, ''), origem = new URL(url).origin, minha = vez;
    let guia = window.open('', GUIA), nova = true;
    if (!guia) return naoDeu('O navegador bloqueou a abertura do relatório. Libere os pop-ups do Romance e tente de novo.');
    try { nova = guia.location.href === 'about:blank'; } catch (e) { nova = false; }   // guia de outro site: é o relatório já aberto
    if (nova) guia.location.href = url;
    guia.focus();
    mostrar(['Enviando…', 'O relatório está abrindo na outra guia.']);
    const c = conversa = { pedido: `${Date.now()}-${Math.random().toString(36).slice(2)}`, origem, recebeu: false };
    const lote = pacote();
    for (let i = 0; i < 150 && !c.recebeu; i++) {   // até 45 s
      if (minha !== vez) return;
      if (guia.closed) return naoDeu('A guia do relatório foi fechada antes de receber as notas.');
      if (!nova && i === 12) { guia.location.href = url; nova = true; }   // a guia existe, mas saiu do relatório
      try { guia.postMessage({ cnf: 'notas', pedido: c.pedido, lote }, origem); } catch (e) { /* ainda abrindo */ }
      await espera(300);
    }
    if (minha === vez && !c.recebeu) naoDeu('O relatório não respondeu. Confira se o endereço está certo e se o arquivo novo do Controle de NF já foi publicado.');
  }
  function naoDeu(texto) {
    conversa = null;
    mostrar([texto, 'Se preferir, clique em Copiar, abra o Controle de NF e aperte Ctrl+V.'], 'e');
    copiarBt.hidden = enderecoBt.hidden = enviarBt.hidden = false; copiarBt.classList.remove('p');
    enviarBt.textContent = 'Tentar de novo'; fechar.textContent = 'Fechar';
  }
  window.addEventListener('message', e => {
    const c = conversa, m = e.data;
    if (!c || !m || e.origin !== c.origem || m.pedido !== c.pedido) return;
    if (m.cnf === 'recebi') {
      if (!c.recebeu) { c.recebeu = true; mostrar(['As notas chegaram no relatório.', 'Confira e clique em Adicionar na outra guia.'], 'o'); fechar.textContent = 'Fechar'; }
    } else if (m.cnf === 'resposta' && Number.isInteger(m.adicionadas)) {
      mostrar(m.adicionadas === 1 ? '1 nota adicionada ao relatório.' : `${m.adicionadas} notas adicionadas ao relatório.`, 'o');
    } else if (m.cnf === 'resposta' && Number.isInteger(m.novas) && Number.isInteger(m.tem)) {
      const t = [m.novas ? `${notas(m.novas)} ${m.novas === 1 ? 'nova' : 'novas'}. Confira e clique em Adicionar na outra guia.` : 'Nenhuma nota nova para adicionar.'];
      if (m.tem) t.push(m.tem === 1 ? '1 já estava no relatório e foi ignorada.' : `${m.tem} já estavam no relatório e foram ignoradas.`);
      if (m.ver) t.push(`${notas(m.ver)} para conferir no relatório.`);
      mostrar(t, 'o');
    }
  });
})();
// ======== FIM DO CÓDIGO ORIGINAL ========
}).call(window);

centralIniciar();
})();
