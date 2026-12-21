// ==UserScript==
// @name         Romance | Ajuste automático de região (Notas Perdidas Detalhadas)
// @namespace    central-github-romance
// @version      1.3.1
// @description  Módulo da Central Master: efetua a correção "ajuste de região" e altera a região das notas pendentes.
// @central-id   romance-ajuste-automatico-regiao-notas-perdidas
// @central-name Romance | Ajuste automático de região (Notas Perdidas Detalhadas)
// @central-version 1.3.1
// @central-match https://sistema.romancemoda.com.br/apex/*
// @central-enabled true
// ==/UserScript==

// Sem o botão "Alterar Região" na nota: primeiro Efetuar Correção ("ajuste de região"), depois Alterar Região.
// Com o botão já na nota: vai direto para Alterar Região.
// Precisa do painel "Conferência de semanas" (romance-conferencia-semanas) ativo na mesma página.

(function () {
  'use strict';

  /* ================== CONFIGURAÇÃO ================== */
  const APP_ID = '2001';
  const TITULO_REGIAO_APEX = 'Notas Perdidas Detalhadas';
  const MOTIVO_CORRECAO = 'ajuste de região';
  const PAG_CORRECAO = '40';        // dialog "Incluir Correção"
  const PAG_ALTERAR_REGIAO = '127'; // dialog "Alterar Região"
  const TEMPO_MAX = 30000;          // ms de espera por cada etapa

  /* ================== GUARDA ================== */
  const flow = document.getElementById('pFlowId');
  if (location.hostname !== 'sistema.romancemoda.com.br' || !flow || flow.value !== APP_ID) return;
  if (window.__centralAjusteRegiaoNotasPerdidas) return;

  const norm = (t) => (t || '').replace(/\s+/g, ' ').trim();
  const chave = (t) => norm(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

  function acharRegiaoApex() {
    for (const h of document.querySelectorAll('.t-Region-title')) {
      if (norm(h.textContent) === TITULO_REGIAO_APEX) return h.closest('.t-Region');
    }
    return null;
  }
  if (!acharRegiaoApex()) return;
  window.__centralAjusteRegiaoNotasPerdidas = true;

  /* ================== ESTILO ================== */
  const style = document.createElement('style');
  style.id = 'rma-css';
  style.dataset.centralModule = 'romance-ajuste-automatico-regiao-notas-perdidas';
  style.textContent = `
  #rma-btn.rma-rodando{background:#6f42c1!important;color:#fff!important;border-color:transparent!important}
  #rma-status{font:600 12px "Segoe UI",system-ui,sans-serif;color:#6f42c1;white-space:nowrap}
  #rma-ver{font:600 11px "Segoe UI",system-ui,sans-serif;color:#8a84a6;display:inline-flex;gap:4px;align-items:center;cursor:pointer}
  #rma-frame{position:fixed;left:-20000px;top:0;width:1280px;height:900px;border:0;opacity:0;pointer-events:none}
  #rma-frame.rma-visivel{left:auto;right:12px;bottom:12px;top:auto;width:760px;height:560px;opacity:1;pointer-events:auto;
    border:3px solid #6f42c1;border-radius:10px;z-index:99998;background:#fff;box-shadow:0 10px 40px rgba(0,0,0,.35)}
  #rma-fundo{position:fixed;inset:0;background:rgba(30,20,50,.45);z-index:99999;display:flex;align-items:center;justify-content:center}
  #rma-modal{background:#fff;border-radius:18px;padding:22px 26px;width:min(460px,92vw);box-shadow:0 20px 60px rgba(0,0,0,.35);
    font-family:"Segoe UI",system-ui,sans-serif;text-align:center}
  #rma-modal .rma-ic{font-size:40px;line-height:1}
  #rma-modal h3{margin:10px 0 6px;font-size:18px;color:#3a3366}
  #rma-modal p{margin:6px 0;font-size:13px;color:#555}
  #rma-modal ul{text-align:left;max-height:180px;overflow:auto;font-size:12px;color:#c62828;margin:8px 0;padding-left:18px}
  #rma-modal .rma-bts{display:flex;gap:10px;justify-content:center;margin-top:16px}
  #rma-modal button{border:0;border-radius:999px;padding:8px 22px;font:700 13px "Segoe UI",system-ui,sans-serif;cursor:pointer}
  #rma-modal .rma-sim{background:#6f42c1;color:#fff}
  #rma-modal .rma-nao{background:#eee;color:#333}
  #rma-modal kbd{font:600 10px monospace;background:rgba(0,0,0,.12);border-radius:4px;padding:1px 4px;margin-left:6px}
  `;
  document.head.appendChild(style);

  /* ================== ESTADO ================== */
  let rodando = false;
  let parar = false;
  let verProcesso = false;
  let statusTxt = '';

  /* ================== BOTÃO NO PAINEL ================== */
  function garantirBotao() {
    const acoes = document.querySelector('#rmc-painel .rmc-acoes');
    if (!acoes) return;
    let btn = document.getElementById('rma-btn');
    if (btn && acoes.contains(btn)) { atualizarBotao(); return; }
    btn?.remove(); document.getElementById('rma-status')?.remove(); document.getElementById('rma-ver')?.remove();

    btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'rma-btn';
    btn.className = 'rmc-btn';
    btn.addEventListener('click', () => (rodando ? (parar = true, atualizarBotao()) : iniciar()));

    const ver = document.createElement('label');
    ver.id = 'rma-ver';
    ver.title = 'Mostra a janela onde o processo está rodando (útil para conferir na primeira vez)';
    ver.innerHTML = `<input type="checkbox" ${verProcesso ? 'checked' : ''}> ver processo`;
    ver.querySelector('input').addEventListener('change', (e) => {
      verProcesso = e.target.checked;
      document.getElementById('rma-frame')?.classList.toggle('rma-visivel', verProcesso);
    });

    const st = document.createElement('span');
    st.id = 'rma-status';

    acoes.append(btn, ver, st);
    atualizarBotao();
  }

  function atualizarBotao() {
    const btn = document.getElementById('rma-btn');
    if (!btn) return;
    const qtd = coletarFila().length;
    btn.classList.toggle('rma-rodando', rodando);
    if (rodando) {
      btn.disabled = false;
      btn.textContent = parar ? 'Parando…' : '■ Parar';
    } else {
      btn.disabled = qtd === 0;
      btn.textContent = `▶ Iniciar ajustes${qtd ? ' (' + qtd + ')' : ''}`;
    }
    const st = document.getElementById('rma-status');
    if (st) st.textContent = statusTxt;
  }

  function status(t) { statusTxt = t; atualizarBotao(); console.log('[ajuste-regioes]', t); }

  let agendado = false;
  new MutationObserver(() => {
    if (agendado) return;
    agendado = true;
    requestAnimationFrame(() => { agendado = false; garantirBotao(); });
  }).observe(document.body, { childList: true, subtree: true });
  garantirBotao();

  /* ================== FILA (linhas a ajustar) ================== */
  function textoCelula(td) {
    let t = '';
    td.childNodes.forEach((n) => { if (!(n.nodeType === 1 && n.classList.contains('rmc-badge'))) t += n.textContent; });
    return norm(t);
  }

  function coletarFila() {
    const regiao = acharRegiaoApex();
    const tabela = regiao?.querySelector('table.a-IRR-table');
    if (!tabela) return [];
    const ids = {};
    tabela.querySelectorAll('th[id]').forEach((th) => {
      const k = chave(th.textContent);
      if (k === 'nr nota') ids.nota = th.id;
      else if (k === 'cobranca') ids.cob = th.id;
      else if (k === 'distribuicao') ids.dist = th.id;
      else if (k === 'ir p/ nota') ids.link = th.id;
    });
    const cel = (tr, id) => [...tr.children].find((td) => td.tagName === 'TD' && (td.getAttribute('headers') || '').split(/\s+/)[0] === id);

    const fila = [];
    tabela.querySelectorAll('tr.rmc-ajustar').forEach((tr) => {
      const tdLink = ids.link ? cel(tr, ids.link) : null;
      const a = (tdLink || tr).querySelector('a[href*="P37_IDNOTAVENDA"]');
      const m = a?.getAttribute('href')?.match(/(f\?p=[^'"]*P37_IDNOTAVENDA[^'"]*)/);
      if (!m) return;
      fila.push({
        tr,
        url: new URL(m[1], location.href).href,
        idNota: (m[1].match(/P37_IDNOTAVENDA:(\d+)/) || [])[1] || '',
        nota: ids.nota && cel(tr, ids.nota) ? textoCelula(cel(tr, ids.nota)) : '',
        dist: ids.dist && cel(tr, ids.dist) ? textoCelula(cel(tr, ids.dist)) : '',
        cob: ids.cob && cel(tr, ids.cob) ? textoCelula(cel(tr, ids.cob)) : '',
      });
    });
    return fila;
  }

  /* ================== AJUDANTES DO IFRAME ================== */
  async function esperar(fn, descricao, tempo = TEMPO_MAX, passo = 150) {
    const fim = Date.now() + tempo;
    for (;;) {
      if (parar) throw new Error('interrompido pelo usuário');
      let v = null;
      try { v = fn(); } catch (e) { v = null; }
      if (v) return v;
      if (Date.now() > fim) throw new Error('tempo esgotado esperando ' + descricao);
      await dormir(passo);
    }
  }

  function frame() {
    let f = document.getElementById('rma-frame');
    if (!f) {
      f = document.createElement('iframe');
      f.id = 'rma-frame';
      f.setAttribute('aria-hidden', 'true');
      document.body.appendChild(f);
    }
    f.classList.toggle('rma-visivel', verProcesso);
    return f;
  }

  // Impede que alert/confirm nativos travem o processo em segundo plano.
  function domar(win) {
    if (!win || win.__rmaDomado) return;
    win.__rmaDomado = true;
    win.alert = (msg) => console.log('[ajuste-regioes] alert:', msg);
    win.confirm = (msg) => { console.log('[ajuste-regioes] confirm aceito:', msg); return true; };
  }

  function prontoApex(win, seletor) {
    const doc = win?.document;
    if (!doc || doc.readyState !== 'complete' || !win.apex?.jQuery) return null;
    if (doc.location.href === 'about:blank') return null;
    if (seletor && !doc.querySelector(seletor)) return null;
    domar(win);
    return doc;
  }

  // Tira o aviso de "alterações não salvas" antes de trocar a página do iframe.
  function semAviso(win) {
    try { win.apex?.page?.cancelWarnOnUnsavedChanges?.(); } catch (e) { /* ignora */ }
    try { win.onbeforeunload = null; } catch (e) { /* ignora */ }
  }

  // Carrega uma URL no iframe oculto e espera a página APEX ficar pronta.
  async function carregar(url, seletor, descricao) {
    const f = frame();
    try { semAviso(f.contentWindow); f.contentWindow.__rmaVelha = true; } catch (e) { /* página ainda não carregada */ }
    f.src = url;
    // A marca some quando a nova página substitui a anterior.
    await esperar(() => (f.contentWindow && !f.contentWindow.__rmaVelha ? true : null), descricao + ' começar a abrir', 15000);
    await esperar(() => prontoApex(f.contentWindow, seletor), descricao + ' carregar');
    await dormir(400);
    return f.contentWindow;
  }

  function abrirNota(item) {
    return carregar(item.url, '#P37_IDNOTAVENDA', 'a nota ' + item.nota);
  }

  function erroNaPagina(doc) {
    const partes = [];
    doc.querySelectorAll('#APEX_ERROR_MESSAGE:not(.u-hidden), .t-Alert--danger, .a-Notification--error, .a-Form-error')
      .forEach((el) => { const t = norm(el.textContent); if (t) partes.push(t); });
    return partes.join(' | ');
  }

  function botao(doc, otel, rotulo) {
    return doc.querySelector(`button[data-otel-label="${otel}"]`) ||
      [...doc.querySelectorAll('button')].find((b) => chave(b.textContent) === chave(rotulo)) || null;
  }

  // '#action$a-dialog-open?url=f%3Fp%3D2001%3A127...&appId=...' -> URL completa da página do diálogo
  function urlDoAction(acao, base) {
    const s = String(acao || '');
    const i = s.indexOf('?');
    if (i < 0) return null;
    const u = new URLSearchParams(s.slice(i + 1)).get('url');
    return u ? new URL(u, base).href : null;
  }

  // O APEX abre os diálogos na janela de cima (a tela principal), não dentro do iframe.
  // Por isso o diálogo NÃO é aberto: o clique é interceptado só para pegar a URL dele,
  // e a página do diálogo é carregada direto no iframe oculto.
  function urlDialogo(win, otel, rotulo, pagina) {
    const doc = win.document;
    const b = botao(doc, otel, rotulo);
    if (!b) throw new Error(`botão "${rotulo}" não encontrado na nota`);
    const nav = win.apex.navigation;
    const original = nav.redirect;
    let capturada = null;
    nav.redirect = (alvo) => { capturada = alvo; };
    try { b.click(); } finally { nav.redirect = original; }
    let url = urlDoAction(capturada, win.location.href);

    if (!url) { // plano B: lê o script do botão na página
      for (const sc of doc.querySelectorAll('script:not([src])')) {
        const t = sc.textContent;
        const p = t.indexOf(b.id + '")');
        if (p < 0) continue;
        const m = t.slice(p).match(/redirect\('([^']*)'\)/);
        if (!m) continue;
        try { url = urlDoAction(JSON.parse('"' + m[1].replace(/"/g, '\\"') + '"'), win.location.href); } catch (e) { /* tenta o próximo */ }
        if (url) break;
      }
    }
    if (!url || !new RegExp('p=' + APP_ID + ':' + pagina + ':').test(decodeURIComponent(url))) {
      throw new Error(`não consegui o endereço de "${rotulo}" (${capturada || 'sem resposta do botão'})`);
    }
    return url;
  }

  async function abrirDialogo(win, otel, rotulo, pagina, seletor) {
    const url = urlDialogo(win, otel, rotulo, pagina);
    const dwin = await carregar(url, seletor, `"${rotulo}"`);
    // Sem diálogo de verdade: "fechar diálogo" só marca que gravou.
    try {
      const dlg = dwin.apex.navigation.dialog;
      dlg.close = () => { dwin.__rmaFechou = true; };
      dlg.cancel = () => { dwin.__rmaFechou = true; };
    } catch (e) { /* ignora */ }
    return dwin;
  }

  function definir(dwin, el, valor) {
    try { dwin.apex.item(el.id).setValue(valor); }
    catch (e) {
      el.value = valor;
      el.dispatchEvent(new dwin.Event('input', { bubbles: true }));
      dwin.apex.jQuery(el).trigger('change');
    }
  }

  // Clica em Salvar e espera: o "fechar diálogo" (gravou), a página recarregar
  // ou aparecer erro. Se nada acontecer, segue: a conferência real é feita reabrindo a nota.
  async function salvarDialogo(dwin, otel, nome) {
    const f = frame();
    const b = botao(dwin.document, otel, 'Salvar');
    if (!b) throw new Error(`botão Salvar não encontrado em "${nome}"`);
    const ddoc = dwin.document;
    b.click();

    try {
      await esperar(() => {
        if (dwin.__rmaFechou) return true;
        const erroAqui = erroNaPagina(ddoc);
        if (erroAqui) throw new Error(`"${nome}" recusou: ${erroAqui}`);
        const w = f.contentWindow, d = f.contentDocument;
        if (w && d && d !== ddoc && d.readyState === 'complete' && d.location.href !== 'about:blank') {
          domar(w);
          const erro = erroNaPagina(d);
          if (erro) throw new Error(`"${nome}" recusou: ${erro}`);
          return true; // recarregou sem erro = gravou
        }
        return null;
      }, `"${nome}" salvar`, 20000);
    } catch (e) {
      if (/recusou|interrompido/.test(e.message)) throw e;
      console.warn(`[ajuste-regioes] "${nome}": sem confirmação da tela, vou conferir na nota`);
    }
    await dormir(800);
  }

  /* ================== ETAPAS ================== */
  // "51/2026" -> 202651 (para comparar semanas com ou sem zero à esquerda)
  function numSemana(t) {
    const m = String(t || '').match(/(\d{1,2})\s*\/\s*(\d{4})/);
    return m ? Number(m[2]) * 100 + Number(m[1]) : null;
  }

  // Espera a lista de regiões ter a opção da semana e devolve essa opção.
  async function opcaoDaSemana(sel, semana) {
    const alvo = numSemana(semana);
    let ops = [];
    try {
      await esperar(() => {
        ops = [...sel.options].filter((o) => o.value && numSemana(o.textContent) === alvo);
        return ops.length ? true : null;
      }, 'a lista de regiões', 10000);
    } catch (e) {
      if (/interrompido/.test(e.message)) throw e;
    }
    const todas = [...sel.options].filter((o) => o.value).map((o) => norm(o.textContent)).join('; ');
    if (!ops.length) throw new Error(`nenhuma região na semana ${semana} (opções: ${todas || 'lista vazia'})`);
    if (ops.length > 1) throw new Error(`mais de uma região na semana ${semana}: ${ops.map((o) => norm(o.textContent)).join(', ')}`);
    return ops[0];
  }

  // O botão "Alterar Região" só aparece na nota depois que existe a correção.
  function temBotaoAlterar(doc) {
    const b = botao(doc, 'ALTERAR_regiao', 'Alterar Região');
    if (!b || b.disabled || b.closest('.u-hidden')) return false;
    const cs = doc.defaultView.getComputedStyle(b);
    return cs.display !== 'none' && cs.visibility !== 'hidden';
  }

  async function efetuarCorrecao(win) {
    const dwin = await abrirDialogo(win, 'INCLUI_CORRECAO', 'Efetuar Correção', PAG_CORRECAO, '#P40_MOTIVO');
    const campo = dwin.document.getElementById('P40_MOTIVO');
    definir(dwin, campo, MOTIVO_CORRECAO);
    await dormir(300);
    if (norm(campo.value) !== MOTIVO_CORRECAO) throw new Error('não consegui escrever o motivo da correção');
    await salvarDialogo(dwin, 'CREATE', 'Efetuar Correção');
  }

  // Abre "Alterar Região", escolhe a região cuja semana é a da cobrança e salva.
  async function alterarRegiao(win, semana) {
    const dwin = await abrirDialogo(win, 'ALTERAR_regiao', 'Alterar Região', PAG_ALTERAR_REGIAO, '#P127_IDREGIAOVENDA');
    const sel = dwin.document.getElementById('P127_IDREGIAOVENDA');
    const op = await opcaoDaSemana(sel, semana);
    const regiao = { id: op.value, nome: norm(op.textContent) };
    if (sel.value === regiao.id) throw new Error(`a nota já está na região ${regiao.nome}`);
    definir(dwin, sel, regiao.id);
    await dormir(400);
    if (sel.value !== regiao.id) { sel.value = regiao.id; dwin.apex.jQuery(sel).trigger('change'); await dormir(300); }
    if (sel.value !== regiao.id) throw new Error(`não consegui selecionar a região ${regiao.nome}`);
    await salvarDialogo(dwin, 'SAVE', 'Alterar Região');
    return regiao;
  }

  async function processar(item) {
    let win = await abrirNota(item);
    let doc = win.document;
    const nr = norm(doc.getElementById('P37_NUMERONOTA')?.value);
    if (item.nota && nr && nr !== item.nota) throw new Error(`abriu a nota ${nr}, esperava ${item.nota}`);

    const semana = norm(doc.getElementById('P37_SEMANACOBRANCA')?.value) || item.cob;
    if (!numSemana(semana)) throw new Error(`semana de cobrança inválida: "${semana}"`);

    // 1) CONDIÇÃO: se a nota JÁ tem o botão "Alterar Região", não efetua correção.
    //    Se NÃO tem, primeiro "Efetuar Correção" -> "ajuste de região" -> Salvar,
    //    e reabre a nota até o botão "Alterar Região" aparecer.
    if (temBotaoAlterar(doc)) {
      console.log(`[ajuste-regioes] nota ${item.nota}: já tem "Alterar Região", pulei a correção`);
    } else {
      status(`Nota ${item.nota}: efetuando correção…`);
      await efetuarCorrecao(win);
      for (let t = 1; ; t++) {
        win = await abrirNota(item);
        if (temBotaoAlterar(win.document)) break;
        if (t >= 3) throw new Error('salvei a correção, mas o botão "Alterar Região" não apareceu na nota');
        await dormir(1500);
      }
    }

    // 2) Alterar Região para a semana da cobrança
    status(`Nota ${item.nota}: alterando região para a semana ${semana}…`);
    const regiao = await alterarRegiao(win, semana);

    // 3) Confere
    win = await abrirNota(item);
    doc = win.document;
    const regAgora = doc.getElementById('P37_IDREGIAOVENDA')?.value;
    if (regAgora && regAgora !== regiao.id) throw new Error(`a região não mudou (continua ${norm(doc.getElementById('P37_IDREGIAOVENDA')?.selectedOptions[0]?.textContent)})`);
    const distAgora = norm(doc.getElementById('P37_SEMANADISTRIBUICAO')?.value);
    return { semana, regiao: regiao.nome, distAgora };
  }
  /* ================== EXECUÇÃO ================== */
  async function iniciar() {
    const fila = coletarFila();
    if (!fila.length || rodando) return;
    rodando = true; parar = false;
    const ok = [], falhas = [];
    try {
      for (let i = 0; i < fila.length; i++) {
        if (parar) break;
        const item = fila[i];
        status(`${i + 1}/${fila.length} · nota ${item.nota}…`);
        try {
          const r = await processar(item);
          ok.push({ ...item, ...r });
          console.log(`[ajuste-regioes] nota ${item.nota} ok: região ${r.regiao} (cobrança ${r.semana}, distribuição agora ${r.distAgora || '?'})`);
        } catch (e) {
          if (parar) break;
          falhas.push({ ...item, erro: e.message });
          console.warn(`[ajuste-regioes] nota ${item.nota} falhou:`, e);
        }
      }
    } finally {
      const f = document.getElementById('rma-frame');
      if (f) { f.src = 'about:blank'; f.classList.remove('rma-visivel'); }
      rodando = false;
      const interrompido = parar;
      parar = false;
      status(interrompido ? `Interrompido: ${ok.length} ajustadas` : '');
      mostrarFim(ok, falhas, fila.length, interrompido);
    }
  }

  /* ================== AVISO FINAL ================== */
  function mostrarFim(ok, falhas, total, interrompido) {
    document.getElementById('rma-fundo')?.remove();
    const tudo = !falhas.length && !interrompido && ok.length === total;
    const fundo = document.createElement('div');
    fundo.id = 'rma-fundo';
    fundo.innerHTML = `
      <div id="rma-modal" role="dialog" aria-modal="true" aria-labelledby="rma-tit">
        <div class="rma-ic">${tudo ? '✅' : '⚠️'}</div>
        <h3 id="rma-tit">${tudo ? `Todas as ${total} notas foram ajustadas` : `${ok.length} de ${total} notas ajustadas`}</h3>
        ${interrompido ? '<p>O processo foi interrompido.</p>' : ''}
        ${falhas.length ? `<p>Não foi possível ajustar:</p><ul>${falhas.map((f) => `<li><b>Nota ${esc(f.nota)}</b>: ${esc(f.erro)}</li>`).join('')}</ul>` : ''}
        <p>Deseja atualizar a tela agora?</p>
        <div class="rma-bts">
          <button type="button" class="rma-sim">Sim<kbd>Enter</kbd></button>
          <button type="button" class="rma-nao">Não<kbd>Esc</kbd></button>
        </div>
      </div>`;
    document.body.appendChild(fundo);

    const fechar = (atualizar) => {
      document.removeEventListener('keydown', teclas, true);
      fundo.remove();
      if (atualizar) atualizarTela();
    };
    function teclas(e) {
      if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); fechar(true); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fechar(false); }
    }
    document.addEventListener('keydown', teclas, true);
    fundo.querySelector('.rma-sim').addEventListener('click', () => fechar(true));
    fundo.querySelector('.rma-nao').addEventListener('click', () => fechar(false));
    fundo.querySelector('.rma-sim').focus();
  }

  // Atualiza só o relatório (evita reenviar o formulário de filtros); se não der, recarrega a página.
  function atualizarTela() {
    try {
      const reg = acharRegiaoApex();
      if (reg?.id && window.apex?.region(reg.id)) { window.apex.region(reg.id).refresh(); return; }
    } catch (e) { /* cai no reload */ }
    location.reload();
  }
})();