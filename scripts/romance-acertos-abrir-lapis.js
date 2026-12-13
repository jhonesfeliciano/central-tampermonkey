// @central-id romance-acertos-abrir-lapis
// @central-name Romance | Acertos - Abrir todos os lápis
// @central-version 1.1.1
// @central-match https://sistema.romancemoda.com.br/apex/*
// @central-match http://sistema.romancemoda.com.br/apex/*
// @central-enabled true

// Módulo da Central GitHub. Não instalar separadamente no Tampermonkey.
(function () {
  'use strict';
  const flow = document.getElementById('pFlowId');
  const step = document.getElementById('pFlowStepId');
  if (location.hostname !== 'sistema.romancemoda.com.br' ||
      !flow || !step || flow.value !== '2001' || step.value !== '74') return;
  const root = document.documentElement;
  if (root.dataset.centralAcertosLapis || document.getElementById('lm-lapis-grupo')) return;
  root.dataset.centralAcertosLapis = '1';

  const INTERVALO_MS = 120;
  const CONFIRMAR_ACIMA_DE = 25;
  const abertos = new Set();
  let rodando = false;
  let cancelar = false;
  const normaliza = (s) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ').trim().toLowerCase();

  function ehLapis(a) {
    if (!a || !/P75_IDFECHAMENTOREPRES/i.test(a.getAttribute('href') || '')) return false;
    try { const url = new URL(a.href); return url.origin === location.origin && /^https?:$/.test(url.protocol); }
    catch { return false; }
  }
  function lerLapis() {
    const lista = [];
    const vistos = new Set();
    document.querySelectorAll('td.a-IRR-linkCol a[href]').forEach((a) => {
      if (!ehLapis(a)) return;
      const tr = a.closest('tr');
      const tdNome = tr && tr.querySelector('td[headers^="REPRESENTANTE"]');
      let nome = tdNome ? tdNome.textContent.trim() : '';
      if (!nome) {
        let href = a.href;
        try { href = decodeURIComponent(href); } catch { /* mantém URL original */ }
        const m = href.match(/P75_IDREPRESENTANTE[^:]*:\d+,(\d+)/i);
        nome = m ? 'ID ' + m[1] : a.href;
      }
      const chave = normaliza(nome);
      if (vistos.has(chave)) return;
      vistos.add(chave);
      lista.push({ nome, chave, url: a.href, link: a });
    });
    return lista;
  }

  const abas = [];
  function abrirAba(url) {
    const aba = (typeof GM_openInTab === 'function')
      ? GM_openInTab(url, { active: false, insert: false, setParent: true })
      : window.open(url, '_blank');
    if (!aba) return false;
    abas.push(aba);
    try { aba.onclose = () => { if (!rodando) atualizarBotao(); else atualizarFechar(); }; } catch { /* ignora */ }
    return true;
  }
  const abasAbertas = () => abas.filter((t) => t && !t.closed);
  function fecharTodas() {
    const lista = abasAbertas();
    if (rodando) cancelar = true;
    let fechadas = 0;
    lista.forEach((t) => { try { t.close(); fechadas++; } catch { /* mantém aba no controle */ } });
    for (let i = abas.length - 1; i >= 0; i--) if (abas[i].closed) abas.splice(i, 1);
    abertos.clear();
    document.querySelectorAll('.lm-lapis-ok').forEach((el) => el.remove());
    avisar(`${fechadas} solicitação(ões) de fechamento de aba.`);
    atualizarBotao();
    setTimeout(atualizarFechar, 300);
  }
  function marcar(item) {
    const td = item.link.closest('td');
    if (td && !td.querySelector('.lm-lapis-ok')) {
      const ok = document.createElement('span');
      ok.className = 'lm-lapis-ok';
      ok.setAttribute('data-lm-ui', '');
      ok.textContent = '✓';
      ok.title = 'Já aberto em outra aba';
      td.appendChild(ok);
    }
  }
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  async function abrirTodos() {
    if (rodando) { cancelar = true; return; }
    const todos = lerLapis();
    if (!todos.length) { avisar('Nenhum lápis encontrado na tabela.'); return; }
    let fila = todos.filter((i) => !abertos.has(i.chave));
    if (!fila.length) {
      if (!confirm(`Os ${todos.length} distribuidores já foram abertos.\nAbrir todos de novo?`)) return;
      fila = todos;
    }
    if (fila.length > CONFIRMAR_ACIMA_DE && !confirm(`Vão abrir ${fila.length} abas. Continuar?`)) return;
    rodando = true; cancelar = false;
    let n = 0, falhas = 0, processados = 0;
    try {
      atualizarBotao(`0/${fila.length}`);
      for (const item of fila) {
        if (cancelar) break;
        try {
          if (abrirAba(item.url)) { abertos.add(item.chave); marcar(item); n++; }
          else falhas++;
        } catch (e) { falhas++; console.warn('[Central | Acertos lápis]', e); }
        processados++;
        atualizarBotao(`${processados}/${fila.length}`);
        if (processados < fila.length) await espera(INTERVALO_MS);
      }
      avisar((cancelar ? `Parado: ${n} de ${fila.length} abertos.` : `${n} aba(s) aberta(s).`) + (falhas ? ` ${falhas} falha(s).` : ''));
    } finally { rodando = false; cancelar = false; atualizarBotao(); }
  }

  const css = document.createElement('style');
  css.setAttribute('data-lm-ui', '');
  css.textContent = `
    #lm-lapis-grupo{display:inline-flex;gap:4px;margin-left:4px;vertical-align:middle}
    #lm-lapis-grupo.lm-flutuante{position:fixed;right:16px;bottom:16px;z-index:9999}
    #lm-lapis-grupo[hidden],#lm-lapis-fechar[hidden]{display:none}
    #lm-lapis-btn.t-Button{
      --a-button-background-color:#1e8e3e;--a-button-hover-background-color:#187a34;
      --a-button-active-background-color:#146a2c;--a-button-border-color:#1e8e3e;--a-button-text-color:#fff;
      --a-button-hover-text-color:#fff;
      background-color:#1e8e3e;border-color:#1e8e3e;color:#fff}
    #lm-lapis-btn.t-Button:hover{background-color:#187a34;border-color:#187a34;color:#fff}
    #lm-lapis-btn.lm-rodando{--a-button-background-color:#c2410c;background-color:#c2410c;border-color:#c2410c}
    #lm-lapis-grupo .lm-qtd{display:inline-block;margin-left:6px;padding:0 6px;border-radius:10px;
      background:rgba(255,255,255,.25);font-variant-numeric:tabular-nums}
    #lm-lapis-fechar .lm-qtd{background:rgba(0,0,0,.1)}
    .lm-lapis-ok{margin-left:4px;color:#16a34a;font-weight:700}
    #lm-lapis-aviso{position:fixed;right:16px;bottom:64px;z-index:10000;padding:8px 12px;border-radius:6px;
      background:#111827;color:#fff;font:13px system-ui,sans-serif;box-shadow:0 2px 8px rgba(0,0,0,.3);
      transition:opacity .3s;pointer-events:none}
  `;
  document.head.appendChild(css);
  function criarBotao(id, classes, titulo, acao) {
    const b = document.createElement('button');
    b.type = 'button'; b.id = id; b.className = classes;
    b.setAttribute('data-lm-ui', ''); b.title = titulo;
    b.innerHTML = '<span class="t-Button-label"></span>';
    b.addEventListener('click', acao);
    return b;
  }
  function rotulo(b, texto, qtd) {
    const label = b.querySelector('.t-Button-label');
    const html = texto + '<span class="lm-qtd">' + qtd + '</span>';
    if (label.innerHTML !== html) label.innerHTML = html;
  }
  const grupo = document.createElement('span');
  grupo.id = 'lm-lapis-grupo';
  grupo.setAttribute('data-lm-ui', '');
  const btn = criarBotao('lm-lapis-btn', 't-Button t-Button--hot',
    'Abre o lápis de cada distribuidor em uma aba nova (um por nome).\nDica: Shift + clique em qualquer lápis faz o mesmo.', abrirTodos);
  const btnFechar = criarBotao('lm-lapis-fechar', 't-Button',
    'Fecha as abas que foram abertas pelo botão "Abrir".', fecharTodas);
  grupo.append(btn, btnFechar);
  function colocarBotao() {
    const lugar = document.querySelector('.a-IRR-buttons');
    const alvo = lugar || document.body;
    grupo.classList.toggle('lm-flutuante', !lugar);
    if (grupo.parentElement !== alvo) alvo.appendChild(grupo);
  }
  function atualizarFechar() {
    const qtdAbas = abasAbertas().length;
    btnFechar.hidden = qtdAbas === 0;
    rotulo(btnFechar, 'Fechar', qtdAbas);
  }
  function atualizarBotao(progresso) {
    btn.classList.toggle('lm-rodando', rodando);
    if (progresso) rotulo(btn, 'Parar', progresso);
    else if (!rodando) {
      const todos = lerLapis();
      const falta = todos.filter((i) => !abertos.has(i.chave)).length;
      rotulo(btn, 'Abrir', falta || todos.length);
    }
    atualizarFechar();
  }
  let timerAviso;
  function avisar(msg) {
    let el = document.getElementById('lm-lapis-aviso');
    if (!el) {
      el = document.createElement('div'); el.id = 'lm-lapis-aviso';
      el.setAttribute('data-lm-ui', ''); el.setAttribute('role', 'status');
      document.body.appendChild(el);
    }
    el.textContent = msg; el.style.opacity = '1';
    clearTimeout(timerAviso);
    timerAviso = setTimeout(() => { el.style.opacity = '0'; }, 3000);
  }
  document.addEventListener('click', (e) => {
    if (!e.shiftKey) return;
    const a = e.target.closest?.('td.a-IRR-linkCol a[href]');
    if (!ehLapis(a)) return;
    e.preventDefault(); e.stopPropagation(); abrirTodos();
  }, true);

  // Ignora a UI da Central e os controles dos demais módulos marcados com data-lm-ui.
  const UI = '[data-lm-ui], #central-github-interface, [id^="lm-integrador-"]';
  const relevante = 'table.a-IRR-table, .a-IRR-buttons, .a-IRR-linkCol';
  const elemento = (n) => n.nodeType === 1 ? n : n.parentElement;
  let timerObs;
  function atualizarRelatorio() {
    clearTimeout(timerObs);
    timerObs = setTimeout(() => {
      colocarBotao();
      if (!rodando) atualizarBotao();
      lerLapis().forEach((i) => { if (abertos.has(i.chave)) marcar(i); });
    }, 250);
  }
  new MutationObserver((muts) => {
    if (!grupo.isConnected) { atualizarRelatorio(); return; }
    const mudou = muts.some(m => {
      const target = elemento(m.target);
      if (target?.closest(UI)) return false;
      const nodes = [...m.addedNodes, ...m.removedNodes];
      return nodes.some(n => {
        const el = elemento(n);
        if (el?.closest(UI)) return false;
        return Boolean(target?.closest(relevante) || el?.matches(relevante) || el?.querySelector(relevante));
      });
    });
    if (mudou) atualizarRelatorio();
  }).observe(document.body, { childList: true, subtree: true });
  try {
    const apex = window.apex || (typeof unsafeWindow !== 'undefined' ? unsafeWindow.apex : null);
    apex?.jQuery?.(document).on('apexafterrefresh', atualizarRelatorio);
  } catch { /* MutationObserver permanece ativo */ }
  colocarBotao(); atualizarBotao();
})();
