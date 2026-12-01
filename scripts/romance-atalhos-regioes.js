// @central-id romance-atalhos-regioes
// @central-name Romance | Atalhos de Regiões (Notas Perdidas Detalhadas)
// @central-version 1.1.0
// @central-match https://sistema.romancemoda.com.br/*
// @central-enabled true

// Módulo da Central GitHub. Envie para scripts/; não instale separadamente.
// Mantém os atalhos, totalizadores e visual do original.

(function () {
  'use strict';

  /* ================== CONFIGURAÇÃO ================== */
  const TITULO_REGIAO_APEX = 'Notas Perdidas Detalhadas'; // título da região onde os atalhos ficam
  const ROTULO_QUEBRA = /^regi[aã]o$/i;                    // rótulo da quebra ("Região: ...")
  const APP_ID = '2001';                                   // app do sistema (só roda nele)

  /* ================== GUARDA: só roda na página certa ================== */
  const flow = document.getElementById('pFlowId');
  if (location.hostname !== 'sistema.romancemoda.com.br' || !flow || flow.value !== APP_ID) return;

  const norm = (t) => (t || '').replace(/\s+/g, ' ').trim();

  function acharRegiaoApex() {
    const titulos = document.querySelectorAll('.t-Region-title');
    for (const h of titulos) {
      if (norm(h.textContent) === TITULO_REGIAO_APEX) return h.closest('.t-Region');
    }
    return null;
  }

  let regiaoApex = acharRegiaoApex();
  if (!regiaoApex) return;
  // Protege contra carregamentos repetidos, inclusive com a versão individual ativa.
  if (document.getElementById('rm-atalhos-css') ||
      document.getElementById('rm-atalhos') ||
      document.getElementById('rm-flutuante')) return;

  /* ================== ESTILO ================== */
  const css = `
  #rm-atalhos{margin:10px 12px 4px;padding:12px 14px;border-radius:16px;background:#fff;
    border:1px solid #e7e1f3;box-shadow:0 4px 14px rgba(58,51,102,.10);font-family:"Segoe UI",system-ui,sans-serif}
  #rm-atalhos .rm-top{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:10px}
  #rm-atalhos .rm-tit{font-weight:700;font-size:14px;color:#3a3366;display:flex;align-items:center;gap:8px}
  #rm-atalhos .rm-tit i{font-style:normal;display:inline-flex;width:26px;height:26px;border-radius:50%;align-items:center;justify-content:center;
    background:linear-gradient(135deg,#e83e8c,#6f42c1);color:#fff;font-size:13px}
  #rm-atalhos .rm-sub{font-size:12px;color:#7a7396;font-weight:500}
  #rm-atalhos .rm-info{display:flex;gap:6px;flex-wrap:wrap}
  #rm-atalhos .rm-tag{font-size:12px;padding:3px 10px;border-radius:999px;background:#f4f0fb;color:#3a3366;font-weight:600;white-space:nowrap}
  #rm-atalhos .rm-tag.rm-warn{background:#fff4e5;color:#a35a00}
  #rm-atalhos .rm-chips{display:flex;flex-wrap:wrap;gap:8px}
  .rm-chip{display:inline-flex;align-items:center;gap:8px;padding:7px 8px 7px 14px;border-radius:999px;cursor:pointer;
    border:1px solid #d9cff0;background:#fbf9ff;color:#3a3366;font:600 13px "Segoe UI",system-ui,sans-serif;
    transition:transform .12s ease, box-shadow .12s ease, background .12s ease}
  .rm-chip:hover{transform:translateY(-1px);box-shadow:0 4px 12px rgba(111,66,193,.22);background:#fff}
  .rm-chip:focus-visible{outline:2px solid #6f42c1;outline-offset:2px}
  .rm-chip .rm-n{white-space:nowrap}
  .rm-chip .rm-q{min-width:24px;text-align:center;padding:2px 8px;border-radius:999px;font-size:12px;color:#fff;
    background:linear-gradient(135deg,#e83e8c,#6f42c1)}
  .rm-chip .rm-v{font-size:12px;color:#6b6489;font-weight:600;padding-right:6px;white-space:nowrap}
  .rm-chip .rm-k{font-size:10px;color:#a79fc4;font-weight:700}
  .rm-chip.rm-ativo{background:linear-gradient(135deg,#e83e8c,#6f42c1);color:#fff;border-color:transparent}
  .rm-chip.rm-ativo .rm-v,.rm-chip.rm-ativo .rm-k{color:#fde8f3}
  .rm-chip.rm-ativo .rm-q{background:#fff;color:#6f42c1}
  #rm-atalhos .rm-vazio{font-size:13px;color:#7a7396}

  .rm-voltar{margin-left:12px;font-size:11px;font-weight:600;padding:2px 9px;border-radius:999px;text-decoration:none!important;
    background:#f4f0fb;color:#6f42c1!important;border:1px solid #d9cff0;vertical-align:middle}
  .rm-voltar:hover{background:#6f42c1;color:#fff!important}

  @keyframes rmFlash{0%,100%{background-color:inherit;box-shadow:none}
    20%,60%{background-color:#fde3f0;box-shadow:inset 4px 0 0 #e83e8c}}
  th.rm-flash{animation:rmFlash 1.8s ease}

  #rm-flutuante{position:fixed;right:18px;bottom:18px;z-index:9999;font-family:"Segoe UI",system-ui,sans-serif;
    display:none;flex-direction:column;align-items:flex-end;gap:8px}
  #rm-flutuante.rm-show{display:flex}
  #rm-flutuante .rm-fbtn{display:flex;align-items:center;gap:8px;border:none;cursor:pointer;padding:10px 16px;border-radius:999px;
    color:#fff;font:700 13px "Segoe UI",system-ui,sans-serif;background:linear-gradient(135deg,#e83e8c,#6f42c1);
    box-shadow:0 6px 18px rgba(111,66,193,.35)}
  #rm-flutuante .rm-fbtn small{font-weight:500;opacity:.85}
  #rm-flutuante .rm-menu{display:none;flex-direction:column;gap:6px;padding:10px;border-radius:16px;background:#fff;
    border:1px solid #e7e1f3;box-shadow:0 10px 28px rgba(58,51,102,.22);max-height:60vh;overflow:auto;min-width:240px}
  #rm-flutuante.rm-aberto .rm-menu{display:flex}
  #rm-flutuante .rm-menu .rm-chip{justify-content:space-between;width:100%}
  #rm-flutuante .rm-menu .rm-topo{border:none;background:none;color:#6f42c1;font:600 12px "Segoe UI",system-ui,sans-serif;
    cursor:pointer;padding:4px;text-align:left}
  @media print{#rm-atalhos,#rm-flutuante,.rm-voltar{display:none!important}}
  `;
  const style = document.createElement('style');
  style.id = 'rm-atalhos-css';
  style.textContent = css;
  document.head.appendChild(style);

  /* ================== UTILITÁRIOS ================== */
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function brlParaNumero(txt) {
    if (!txt) return NaN;
    const limpo = txt.replace(/[^\d,.-]/g, '').replace(/\./g, '').replace(',', '.');
    return limpo ? parseFloat(limpo) : NaN;
  }
  const fmtBRL = (n) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

  // Texto do cabeçalho da quebra SEM o botão "↑ atalhos" que o script injeta
  function textoQuebra(th) {
    // Lê o texto atual: o APEX pode reutilizar o mesmo cabeçalho após filtrar.
    let t = '';
    th.childNodes.forEach((n) => { if (!(n.nodeType === 1 && n.classList.contains('rm-voltar'))) t += n.textContent; });
    return norm(t);
  }

  function nivelDaQuebra(th) {
    const m = th.className.match(/groupLevel(\d+)/);
    return m ? parseInt(m[1], 10) : 1;
  }

  function nomeColuna(td) {
    const id = (td.getAttribute('headers') || '').split(/\s+/)[0];
    const th = id && document.getElementById(id);
    return th ? norm(th.textContent) : '';
  }

  // Altura de barras fixas no topo (cabeçalho do APEX), para o alvo não ficar escondido
  function alturaFixaTopo() {
    let h = 0;
    document.querySelectorAll('#t_Header, .t-Header, .t-Body-title').forEach((el) => {
      const cs = getComputedStyle(el);
      if ((cs.position === 'fixed' || cs.position === 'sticky') && el.getBoundingClientRect().top <= 5) {
        h = Math.max(h, el.getBoundingClientRect().bottom);
      }
    });
    return h;
  }

  /* ================== MAPEAMENTO DA TABELA ================== */
  function mapear() {
    const tabela = regiaoApex.querySelector('table.a-IRR-table');
    if (!tabela) return { regioes: [], distribuidores: [] };

    const quebras = [...tabela.querySelectorAll('th.a-IRR-header--group')];
    // Descobre em qual nível está a quebra "Região"; se não houver, usa o nível mais profundo
    let nivelRegiao = 0;
    quebras.forEach((th) => {
      const rot = textoQuebra(th).split(':')[0];
      if (ROTULO_QUEBRA.test(norm(rot))) nivelRegiao = nivelDaQuebra(th);
    });
    if (!nivelRegiao) quebras.forEach((th) => { nivelRegiao = Math.max(nivelRegiao, nivelDaQuebra(th)); });

    const regioes = [];
    const distribuidores = [];
    let contexto = '';
    let atual = null;

    tabela.querySelectorAll('tr').forEach((tr) => {
      const thq = tr.querySelector('th.a-IRR-header--group');
      if (thq) {
        const txt = textoQuebra(thq);
        const i = txt.indexOf(':');
        const valor = i >= 0 ? norm(txt.slice(i + 1)) : txt;
        const nivel = nivelDaQuebra(thq);
        if (nivel === nivelRegiao) {
          atual = { nome: valor, th: thq, contexto, linhas: 0, contagem: null, soma: null, somaCol: '' };
          regioes.push(atual);
        } else if (nivel < nivelRegiao) {
          contexto = valor;
          if (!distribuidores.includes(valor)) distribuidores.push(valor);
          atual = null;
        }
        return;
      }
      if (!atual) return;
      if (tr.querySelector('td.a-IRR-aggregate')) {
        tr.querySelectorAll('.a-IRR-aggregate-type').forEach((sp) => {
          const tipo = norm(sp.textContent).replace(':', '').trim().toLowerCase();
          const val = sp.nextElementSibling ? norm(sp.nextElementSibling.textContent) : '';
          if (tipo.startsWith('contagem') && atual.contagem == null) atual.contagem = val;
          else if (tipo.startsWith('soma') && atual.soma == null) {
            atual.soma = val;
            atual.somaCol = nomeColuna(sp.closest('td'));
          }
        });
        return;
      }
      if (tr.querySelector('td')) atual.linhas++;
    });

    regioes.forEach((r, i) => {
      r.idx = i;
      r.qtd = r.contagem != null ? parseInt(r.contagem.replace(/\D/g, ''), 10) || r.linhas : r.linhas;
    });
    return { regioes, distribuidores };
  }

  function infoPaginacao() {
    const lab = regiaoApex.querySelector('.a-IRR-pagination-label');
    const texto = lab ? norm(lab.textContent) : '';
    const temProxima = [...regiaoApex.querySelectorAll('.a-IRR-pagination button, .a-IRR-pagination a')]
      .some((b) => /pr[oó]x|next|seguinte/i.test((b.getAttribute('aria-label') || '') + (b.title || '') + b.textContent));
    return { texto, temProxima };
  }

  /* ================== NAVEGAÇÃO ================== */
  let dados = { regioes: [], distribuidores: [] };
  let ativo = -1;

  function irPara(idx) {
    const r = dados.regioes[idx];
    if (!r || !r.th.isConnected) return;
    r.th.style.scrollMarginTop = (alturaFixaTopo() + 10) + 'px';
    r.th.scrollIntoView({ behavior: 'smooth', block: 'start' });
    r.th.classList.remove('rm-flash');
    void r.th.offsetWidth; // reinicia a animação
    r.th.classList.add('rm-flash');
    setTimeout(() => r.th.classList.remove('rm-flash'), 1900);
    fecharMenu();
  }

  function voltarAosAtalhos() {
    const bar = document.getElementById('rm-atalhos');
    if (!bar) return;
    bar.style.scrollMarginTop = (alturaFixaTopo() + 10) + 'px';
    bar.scrollIntoView({ behavior: 'smooth', block: 'start' });
    fecharMenu();
  }

  /* ================== BARRA DE ATALHOS ================== */
  function chipHTML(r, comTecla) {
    const tecla = comTecla && r.idx < 9 ? `<span class="rm-k">Alt+${r.idx + 1}</span>` : '';
    const valor = r.soma ? `<span class="rm-v">${esc(r.soma)}</span>` : '';
    const tip = `${r.contexto ? r.contexto + ' — ' : ''}${r.nome}: ${r.qtd} nota(s)${r.soma ? ' · ' + (r.somaCol || 'Soma') + ' ' + r.soma : ''}`;
    return `<button type="button" class="rm-chip${r.idx === ativo ? ' rm-ativo' : ''}" data-rm-idx="${r.idx}" title="${esc(tip)}">
      <span class="rm-n">${esc(r.nome)}</span>${tecla}<span class="rm-q">${r.qtd}</span>${valor}</button>`;
  }

  function chipsAgrupados(comTecla) {
    const { regioes, distribuidores } = dados;
    if (distribuidores.length <= 1) return `<div class="rm-chips">${regioes.map((r) => chipHTML(r, comTecla)).join('')}</div>`;
    return distribuidores.map((d) => {
      const doGrupo = regioes.filter((r) => r.contexto === d);
      if (!doGrupo.length) return '';
      return `<div class="rm-sub" style="margin:6px 0 4px">${esc(d)}</div>
              <div class="rm-chips">${doGrupo.map((r) => chipHTML(r, comTecla)).join('')}</div>`;
    }).join('');
  }

  function renderBarra() {
    let bar = document.getElementById('rm-atalhos');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'rm-atalhos';
      const header = regiaoApex.querySelector('.t-Region-header');
      if (header) header.insertAdjacentElement('afterend', bar);
      else regiaoApex.prepend(bar);
      bar.addEventListener('click', (e) => {
        const b = e.target.closest('[data-rm-idx]');
        if (b) irPara(+b.dataset.rmIdx);
      });
    }

    const { regioes, distribuidores } = dados;
    const pag = infoPaginacao();
    const totalNotas = regioes.reduce((s, r) => s + r.qtd, 0);
    const somas = regioes.map((r) => brlParaNumero(r.soma));
    const totalValor = somas.length && somas.every((n) => !isNaN(n)) ? somas.reduce((a, b) => a + b, 0) : NaN;
    const colSoma = (regioes.find((r) => r.somaCol) || {}).somaCol || '';

    const sub = distribuidores.length === 1 ? `<span class="rm-sub">· ${esc(distribuidores[0])}</span>` : '';
    const tags = [];
    if (regioes.length) {
      tags.push(`<span class="rm-tag">${regioes.length} ${regioes.length === 1 ? 'região' : 'regiões'}</span>`);
      tags.push(`<span class="rm-tag">${totalNotas} notas</span>`);
      if (!isNaN(totalValor)) tags.push(`<span class="rm-tag" title="${esc(colSoma)}">${fmtBRL(totalValor)}</span>`);
    }
    if (pag.texto) tags.push(`<span class="rm-tag" title="Linhas exibidas nesta página">Linhas ${esc(pag.texto)}</span>`);
    if (pag.temProxima) tags.push(`<span class="rm-tag rm-warn" title="O relatório tem mais páginas">⚠ Há mais páginas — algumas regiões podem estar na próxima</span>`);

    bar.innerHTML = `
      <div class="rm-top">
        <div class="rm-tit"><i>📍</i>Ir direto para a região ${sub}</div>
        <div class="rm-info">${tags.join('')}</div>
      </div>
      ${regioes.length ? chipsAgrupados(true)
        : `<div class="rm-vazio">Nenhuma quebra por <b>Região</b> encontrada no relatório desta página.</div>`}`;
  }

  /* ================== LINK "↑ atalhos" EM CADA REGIÃO ================== */
  function injetarVoltar() {
    dados.regioes.forEach((r) => {
      if (r.th.querySelector('.rm-voltar')) return;
      const a = document.createElement('a');
      a.href = '#';
      a.className = 'rm-voltar';
      a.textContent = '↑ atalhos';
      a.title = 'Voltar para os atalhos de regiões (Alt+0)';
      a.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); voltarAosAtalhos(); });
      r.th.appendChild(a);
    });
  }

  /* ================== BOTÃO FLUTUANTE ================== */
  let flut = null;
  function criarFlutuante() {
    flut = document.createElement('div');
    flut.id = 'rm-flutuante';
    flut.innerHTML = `<div class="rm-menu"></div>
      <button type="button" class="rm-fbtn" title="Atalhos de regiões">📍 <span class="rm-fnome">Regiões</span> <small>▾</small></button>`;
    document.body.appendChild(flut);
    flut.querySelector('.rm-fbtn').addEventListener('click', (e) => {
      e.stopPropagation();
      if (!flut.classList.contains('rm-aberto')) renderMenu();
      flut.classList.toggle('rm-aberto');
    });
    flut.querySelector('.rm-menu').addEventListener('click', (e) => {
      e.stopPropagation();
      const b = e.target.closest('[data-rm-idx]');
      if (b) irPara(+b.dataset.rmIdx);
      if (e.target.closest('.rm-topo')) voltarAosAtalhos();
    });
    document.addEventListener('click', fecharMenu);
  }
  function renderMenu() {
    flut.querySelector('.rm-menu').innerHTML =
      `<button type="button" class="rm-topo">↑ Voltar aos atalhos</button>${chipsAgrupados(false)}`;
  }
  function fecharMenu() { if (flut) flut.classList.remove('rm-aberto'); }

  /* ================== REGIÃO ATUAL (conforme rola a página) ================== */
  function atualizarAtivo() {
    if (!regiaoApex?.isConnected) {
      flut?.classList.remove('rm-show', 'rm-aberto');
      return;
    }
    const lim = alturaFixaTopo() + 40;
    let novo = -1;
    dados.regioes.forEach((r) => {
      if (r.th.isConnected && r.th.getBoundingClientRect().top <= lim) novo = r.idx;
    });
    // Se a tabela já terminou (passou do fim do relatório), não marca nada
    const tabela = regiaoApex.querySelector('table.a-IRR-table');
    if (tabela && tabela.getBoundingClientRect().bottom < lim) novo = -1;

    const bar = document.getElementById('rm-atalhos');
    const barVisivel = bar && bar.getBoundingClientRect().bottom > alturaFixaTopo() && bar.getBoundingClientRect().top < innerHeight;
    if (flut) {
      flut.classList.toggle('rm-show', !barVisivel && dados.regioes.length > 0);
      if (barVisivel) fecharMenu();
      const nome = novo >= 0 ? dados.regioes[novo].nome : 'Regiões';
      const rotulo = flut.querySelector('.rm-fnome');
      if (rotulo.textContent !== nome) rotulo.textContent = nome;
    }
    if (novo !== ativo) {
      ativo = novo;
      document.querySelectorAll('#rm-atalhos .rm-chip, #rm-flutuante .rm-chip').forEach((c) => {
        c.classList.toggle('rm-ativo', +c.dataset.rmIdx === ativo);
      });
    }
  }
  let rafPend = false;
  window.addEventListener('scroll', () => {
    if (rafPend) return;
    rafPend = true;
    requestAnimationFrame(() => { rafPend = false; atualizarAtivo(); });
  }, { passive: true });
  window.addEventListener('resize', atualizarAtivo);

  /* ================== ATALHOS DE TECLADO ================== */
  // Alt+1..9 = vai para a região 1..9 | Alt+0 = volta aos atalhos
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') fecharMenu();
    if (!regiaoApex?.isConnected || !e.altKey || e.ctrlKey || e.metaKey) return;
    const m = (e.code || '').match(/^(?:Digit|Numpad)(\d)$/);
    if (!m) return;
    const n = +m[1];
    if (n === 0) { e.preventDefault(); voltarAosAtalhos(); return; }
    if (dados.regioes[n - 1]) { e.preventDefault(); irPara(n - 1); }
  });

  /* ================== (RE)CONSTRUÇÃO ================== */
  let assinatura = '';
  function construir() {
    // O APEX pode substituir a região inteira, não só as linhas da tabela.
    const atual = acharRegiaoApex();
    if (atual !== regiaoApex) {
      document.getElementById('rm-atalhos')?.remove();
      regiaoApex = atual;
      assinatura = '';
      ativo = -1;
    }
    if (!regiaoApex) {
      dados = { regioes: [], distribuidores: [] };
      atualizarAtivo();
      return;
    }
    dados = mapear();
    const nova = JSON.stringify([
      dados.regioes.map(r => [r.contexto, r.nome, r.qtd, r.soma, r.somaCol]),
      dados.distribuidores, infoPaginacao()
    ]);
    injetarVoltar();
    if (nova !== assinatura || !document.getElementById('rm-atalhos')) {
      assinatura = nova;
      ativo = -1;
      renderBarra();
      if (flut && flut.classList.contains('rm-aberto')) renderMenu();
    }
    atualizarAtivo();
  }

  // Reconstrói após filtro, paginação, ordenação ou troca completa da região.
  // Ignora alterações da Central e dos próprios atalhos para evitar redesenhos em loop.
  let timer = null;
  const interfacePropria = '#rm-atalhos, #rm-flutuante, .rm-voltar, #central-github-interface';
  const proprio = node => {
    const el = node.nodeType === 1 ? node : node.parentElement;
    return !!el?.closest(interfacePropria);
  };
  function agendar() {
    clearTimeout(timer);
    timer = setTimeout(construir, 250);
  }
  new MutationObserver(records => {
    if (!regiaoApex?.isConnected || !regiaoApex.contains(document.getElementById('rm-atalhos'))) {
      if (records.some(r => !proprio(r.target))) agendar();
      return;
    }
    if (records.some(r => {
      if (!regiaoApex.contains(r.target) || proprio(r.target)) return false;
      if (r.type === 'characterData') return true;
      const alterados = [...r.addedNodes, ...r.removedNodes];
      return alterados.some(node => !proprio(node));
    })) agendar();
  }).observe(document.body, { childList: true, subtree: true, characterData: true });

  criarFlutuante();
  construir();
})();
