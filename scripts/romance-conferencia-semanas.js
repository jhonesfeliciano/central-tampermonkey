// @central-id romance-conferencia-semanas
// @central-name Romance | Conferência de Semanas (Notas Perdidas Detalhadas)
// @central-version 1.2.1
// @central-match https://sistema.romancemoda.com.br/*
// @central-enabled true

// Módulo Central GitHub: enviar para scripts/; não instalar separadamente.
// Preserva a análise original e funciona com ou sem Atalhos de Regiões.

(function () {
  'use strict';

  /* ================== CONFIGURAÇÃO ================== */
  const TITULO_REGIAO_APEX = 'Notas Perdidas Detalhadas';
  const APP_ID = '2001';
  const SEMANAS_NO_ANO = 52;
  const DIFERENCA_PADRAO = 6;          // usado quando a região não tem uma maioria clara
  const ROTULO_QUEBRA = /^regiao$/;    // rótulo da quebra ("Região: ...")
  const COL_DIST = 'distribuicao';
  const COL_COB = 'cobranca';
  const COL_REM = 'qtd remarcada';

  /* ================== GUARDA ================== */
  const flow = document.getElementById('pFlowId');
  if (location.hostname !== 'sistema.romancemoda.com.br' || !flow || flow.value !== APP_ID) return;

  const norm = (t) => (t || '').replace(/\s+/g, ' ').trim();
  const chave = (t) => norm(t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

  function acharRegiaoApex() {
    for (const h of document.querySelectorAll('.t-Region-title')) {
      if (norm(h.textContent) === TITULO_REGIAO_APEX) return h.closest('.t-Region');
    }
    return null;
  }
  let regiaoApex = acharRegiaoApex();
  if (!regiaoApex) return;
  // O CSS permanece mesmo se o APEX substituir a região inteira.
  if (document.getElementById('rmc-css') || document.getElementById('rmc-painel')) return;

  /* ================== ESTILO ================== */
  const style = document.createElement('style');
  style.id = 'rmc-css';
  style.textContent = `
  tr.rmc-ajustar > td{background:#fde4e4!important;font-weight:700!important}
  tr.rmc-ajustar:hover > td{background:#fbd3d3!important}
  .rmc-badge{display:inline-block;margin-left:6px;padding:1px 7px;border-radius:999px;font-size:11px;font-weight:700;
    background:#e5484d;color:#fff;white-space:nowrap;vertical-align:middle}
  table.rmc-so-ajustar tr.rmc-linha:not(.rmc-ajustar){display:none}
  @keyframes rmcFlash{0%,100%{outline:0 solid transparent}25%,65%{outline:3px solid #e5484d}}
  tr.rmc-flash{animation:rmcFlash 1.6s ease}

  #rmc-painel{margin:10px 12px 4px;padding:12px 14px;border-radius:16px;background:#fff;border:1px solid #f1dede;
    box-shadow:0 4px 14px rgba(120,40,40,.08);font-family:"Segoe UI",system-ui,sans-serif}
  #rmc-painel .rmc-top{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:10px}
  #rmc-painel .rmc-tit{font-weight:700;font-size:14px;color:#3a3366;display:flex;align-items:center;gap:8px}
  #rmc-painel .rmc-tit i{font-style:normal;display:inline-flex;width:26px;height:26px;border-radius:50%;align-items:center;justify-content:center;
    background:linear-gradient(135deg,#e5484d,#6f42c1);color:#fff;font-size:13px}
  #rmc-painel .rmc-acoes{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
  #rmc-painel .rmc-tag{font-size:12px;padding:3px 10px;border-radius:999px;font-weight:600;white-space:nowrap}
  .rmc-ok{background:#e8f6ee;color:#1e7a46}
  .rmc-atr{background:#fff4e5;color:#a35a00}
  .rmc-aj{background:#fde4e4;color:#c62828}
  #rmc-painel .rmc-btn{border:1px solid #d9cff0;background:#fbf9ff;color:#3a3366;border-radius:999px;padding:5px 12px;cursor:pointer;
    font:600 12px "Segoe UI",system-ui,sans-serif}
  #rmc-painel .rmc-btn:hover{background:#fff;box-shadow:0 3px 10px rgba(111,66,193,.18)}
  #rmc-painel .rmc-btn.rmc-on{background:#e5484d;color:#fff;border-color:transparent}
  #rmc-painel .rmc-btn:disabled{opacity:.45;cursor:default;box-shadow:none}
  #rmc-painel .rmc-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}
  #rmc-painel .rmc-reg{display:flex;flex-direction:column;gap:6px;padding:10px 12px;border-radius:14px;border:1px solid #eee7f7;
    background:#fcfbff;font-size:12px;min-width:0}
  #rmc-painel .rmc-reg b{color:#3a3366;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  #rmc-painel .rmc-reg .rmc-pad{color:#8a84a6;font-size:11px;margin-top:-4px;margin-bottom:2px}
  #rmc-painel .rmc-reg .rmc-lin{display:flex;align-items:center;justify-content:space-between;gap:6px;width:100%;
    padding:5px 10px;border-radius:10px;font:600 12px "Segoe UI",system-ui,sans-serif;border:none;text-align:left;box-sizing:border-box}
  #rmc-painel .rmc-reg .rmc-lin strong{font-size:14px}
  #rmc-painel .rmc-reg button.rmc-lin{cursor:pointer}
  #rmc-painel .rmc-reg button.rmc-lin:hover{filter:brightness(.95)}
  #rmc-painel .rmc-reg .rmc-lin.rmc-zero{opacity:.5}
  #rmc-painel .rmc-reg.rmc-tem{border-color:#f3b9b9;background:#fff8f8}
  #rmc-painel .rmc-leg{margin-top:8px;font-size:11px;color:#8a84a6}
  @media print{#rmc-painel,.rmc-badge{display:none!important}}
  `;
  document.head.appendChild(style);

  /* ================== UTILITÁRIOS ================== */
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // "47/2026" -> número absoluto de semanas (ano com 52 semanas)
  function semanaAbs(txt) {
    const m = norm(txt).match(/^(\d{1,2})\s*\/\s*(\d{4})$/);
    if (!m) return null;
    return parseInt(m[2], 10) * SEMANAS_NO_ANO + parseInt(m[1], 10);
  }

  // Texto da célula sem o selo que o script injeta
  function textoCelula(td) {
    let t = '';
    td.childNodes.forEach((n) => { if (!(n.nodeType === 1 && n.classList.contains('rmc-badge'))) t += n.textContent; });
    return norm(t);
  }
  function textoQuebra(th) {
    // Lê o texto atual, ignorando o link do módulo Atalhos de Regiões.
    let t = '';
    th.childNodes.forEach((n) => { if (!(n.nodeType === 1 && n.classList.contains('rm-voltar'))) t += n.textContent; });
    return norm(t);
  }
  const nivelDaQuebra = (th) => { const m = th.className.match(/groupLevel(\d+)/); return m ? +m[1] : 1; };

  function alturaFixaTopo() {
    let h = 0;
    document.querySelectorAll('#t_Header, .t-Header, .t-Body-title').forEach((el) => {
      const cs = getComputedStyle(el);
      if ((cs.position === 'fixed' || cs.position === 'sticky') && el.getBoundingClientRect().top <= 5) h = Math.max(h, el.getBoundingClientRect().bottom);
    });
    return h;
  }

  /* ================== ANÁLISE ================== */
  // Descobre os IDs das colunas pelo nome do cabeçalho (não depende da ordem das colunas)
  function idsColunas(tabela) {
    const ids = {};
    tabela.querySelectorAll('th[id]').forEach((th) => {
      const k = chave(th.textContent);
      if (k === COL_DIST) ids.dist = th.id;
      else if (k === COL_COB) ids.cob = th.id;
      else if (k === COL_REM) ids.rem = th.id;
    });
    return ids;
  }

  function celulaDaColuna(tr, id) {
    for (const td of tr.children) {
      if (td.tagName === 'TD' && (td.getAttribute('headers') || '').split(/\s+/)[0] === id) return td;
    }
    return null;
  }

  // Combinação Distribuição → Cobrança que mais se repete (maioria) nas linhas informadas.
  // Empate -> prefere a combinação com a diferença padrão (+6).
  function maioria(linhas) {
    const cont = new Map();
    linhas.forEach((l) => {
      const k = l.d + '>' + l.c;
      const item = cont.get(k) || { chave: k, d: l.d, c: l.c, dist: l.distTxt, cob: l.cobTxt, dif: l.dif, qtd: 0 };
      item.qtd++;
      cont.set(k, item);
    });
    let melhor = null;
    cont.forEach((item) => {
      if (!melhor || item.qtd > melhor.qtd ||
        (item.qtd === melhor.qtd && item.dif === DIFERENCA_PADRAO && melhor.dif !== DIFERENCA_PADRAO)) melhor = item;
    });
    return melhor; // { chave, d, c, dist, cob, dif, qtd } ou null
  }

  function analisar() {
    const tabela = regiaoApex.querySelector('table.a-IRR-table');
    if (!tabela) return null;
    const ids = idsColunas(tabela);
    if (!ids.dist || !ids.cob || !ids.rem) return { tabela, erro: 'Não encontrei as colunas Distribuição, Cobrança e Qtd Remarcada no relatório.', regioes: [] };

    // nível da quebra "Região"
    const quebras = [...tabela.querySelectorAll('th.a-IRR-header--group')];
    let nivelRegiao = 0;
    quebras.forEach((th) => { if (ROTULO_QUEBRA.test(chave(textoQuebra(th).split(':')[0]))) nivelRegiao = nivelDaQuebra(th); });

    const regioes = [];
    let atual = null;
    const semQuebra = { nome: 'Relatório', linhas: [] };

    tabela.querySelectorAll('tr').forEach((tr) => {
      const thq = tr.querySelector('th.a-IRR-header--group');
      if (thq) {
        if (nivelRegiao && nivelDaQuebra(thq) === nivelRegiao) {
          const txt = textoQuebra(thq);
          const i = txt.indexOf(':');
          atual = { nome: i >= 0 ? norm(txt.slice(i + 1)) : txt, linhas: [] };
          regioes.push(atual);
        } else if (nivelRegiao && nivelDaQuebra(thq) < nivelRegiao) {
          atual = null;
        }
        return;
      }
      if (tr.querySelector('td.a-IRR-aggregate') || !tr.querySelector('td')) return;

      const tdD = celulaDaColuna(tr, ids.dist), tdC = celulaDaColuna(tr, ids.cob), tdR = celulaDaColuna(tr, ids.rem);
      if (!tdD || !tdC || !tdR) return;
      const d = semanaAbs(textoCelula(tdD)), c = semanaAbs(textoCelula(tdC));
      const remTxt = textoCelula(tdR).replace(/\D/g, '');
      const rem = remTxt === '' ? null : parseInt(remTxt, 10);
      const linha = { tr, tdC, d, c, distTxt: textoCelula(tdD), cobTxt: textoCelula(tdC), rem, dif: d != null && c != null ? c - d : null };
      (atual || (nivelRegiao ? null : semQuebra))?.linhas.push(linha);
    });
    if (!nivelRegiao && semQuebra.linhas.length) regioes.push(semQuebra);

    // Classificação por região:
    // padrão = combinação Distribuição → Cobrança da MAIORIA das notas com Qtd Remarcada 0
    regioes.forEach((r) => {
      const semRemarcacao = r.linhas.filter((l) => l.rem === 0 && l.dif != null);
      r.padrao = maioria(semRemarcacao);
      const difPadrao = r.padrao ? r.padrao.dif : DIFERENCA_PADRAO;
      r.normais = 0; r.atrasadas = 0; r.ajustar = [];
      r.linhas.forEach((l) => {
        l.status = '';
        if (l.dif == null || l.rem == null) return;
        if (l.rem === 0) {
          if (r.padrao && l.d === r.padrao.d && l.c === r.padrao.c) { l.status = 'normal'; r.normais++; }
          else { l.status = 'ajustar'; r.ajustar.push(l); }
        } else if (l.dif > difPadrao) {
          l.status = 'atrasada'; r.atrasadas++;
        }
      });
    });
    return { tabela, regioes };
  }

  /* ================== APLICAR DESTAQUE ================== */
  function aplicar(res) {
    res.regioes.forEach((r) => r.linhas.forEach((l) => {
      const tr = l.tr;
      tr.classList.add('rmc-linha');
      const deveMarcar = l.status === 'ajustar';
      tr.classList.toggle('rmc-ajustar', deveMarcar);
      let badge = l.tdC.querySelector('.rmc-badge');
      if (deveMarcar) {
        const texto = 'fora do padrão';
        if (!badge) { badge = document.createElement('span'); badge.className = 'rmc-badge'; l.tdC.appendChild(badge); }
        if (badge.textContent !== texto) badge.textContent = texto;
        tr.title = `AJUSTAR: Distribuição ${l.distTxt} → Cobrança ${l.cobTxt} com Qtd Remarcada 0. ` +
          `Padrão da região ${r.nome}: ${r.padrao.dist} → ${r.padrao.cob} (${r.padrao.qtd} notas)`;
      } else {
        if (badge) badge.remove();
        if (tr.title.startsWith('AJUSTAR:')) tr.removeAttribute('title');
      }
    }));
  }

  /* ================== PAINEL ================== */
  let resultado = null;
  let soAjustar = false;
  const ponteiro = {}; // próxima linha a ajustar por região

  function irParaLinha(l) {
    if (!l || !l.tr.isConnected) return;
    l.tr.style.scrollMarginTop = (alturaFixaTopo() + 60) + 'px';
    l.tr.scrollIntoView({ behavior: 'smooth', block: 'center' });
    l.tr.classList.remove('rmc-flash'); void l.tr.offsetWidth; l.tr.classList.add('rmc-flash');
    setTimeout(() => l.tr.classList.remove('rmc-flash'), 1700);
  }

  function proximaDaRegiao(idx) {
    const r = resultado?.regioes[idx];
    if (!r || !r.ajustar.length) return;
    const k = 'r' + idx;
    ponteiro[k] = ((ponteiro[k] ?? -1) + 1) % r.ajustar.length;
    irParaLinha(r.ajustar[ponteiro[k]]);
  }

  function proximaGeral() {
    const todas = resultado?.regioes.flatMap((r) => r.ajustar) || [];
    if (!todas.length) return;
    ponteiro.g = ((ponteiro.g ?? -1) + 1) % todas.length;
    irParaLinha(todas[ponteiro.g]);
  }

  function renderPainel() {
    let p = document.getElementById('rmc-painel');
    if (!p) {
      p = document.createElement('div');
      p.id = 'rmc-painel';
      p.addEventListener('click', (e) => {
        const b = e.target.closest('[data-rmc]');
        if (!b) return;
        const acao = b.dataset.rmc;
        if (acao === 'prox') proximaGeral();
        else if (acao === 'filtro') { soAjustar = !soAjustar; aplicarFiltro(); renderPainel(); }
        else if (acao === 'reg') proximaDaRegiao(+b.dataset.idx);
      });
    }

    posicionarPainel(p);
    if (resultado.erro) {
      p.innerHTML = `<div class="rmc-tit"><i>🔎</i>Conferência de semanas</div><div style="font-size:13px;color:#c62828;margin-top:6px">${esc(resultado.erro)}</div>`;
      return;
    }

    const regs = resultado.regioes;
    const tot = regs.reduce((a, r) => ({ n: a.n + r.normais, at: a.at + r.atrasadas, aj: a.aj + r.ajustar.length }), { n: 0, at: 0, aj: 0 });

    p.innerHTML = `
      <div class="rmc-top">
        <div class="rmc-tit"><i>🔎</i>Conferência de semanas (Distribuição → Cobrança)</div>
        <div class="rmc-acoes">
          <span class="rmc-tag rmc-ok">✔ ${tot.n} normais</span>
          <span class="rmc-tag rmc-atr">⏱ ${tot.at} atrasadas</span>
          <span class="rmc-tag rmc-aj">⚠ ${tot.aj} a ajustar</span>
          <button type="button" class="rmc-btn" data-rmc="prox" ${tot.aj ? '' : 'disabled'}>Próxima a ajustar ▸</button>
          <button type="button" class="rmc-btn${soAjustar ? ' rmc-on' : ''}" data-rmc="filtro" ${tot.aj || soAjustar ? '' : 'disabled'}>
            ${soAjustar ? 'Mostrar todas as linhas' : 'Mostrar só as linhas a ajustar'}</button>
        </div>
      </div>
      <div class="rmc-grid" style="grid-template-columns:repeat(${Math.max(regs.length, 1)},minmax(0,1fr))">
        ${regs.map((r, i) => `
          <div class="rmc-reg${r.ajustar.length ? ' rmc-tem' : ''}">
            <b title="${esc(r.nome)}">${esc(r.nome)}</b>
            <span class="rmc-pad" title="Distribuição → Cobrança da maioria das notas sem remarcação${r.padrao ? ' (' + r.padrao.qtd + ' notas)' : ''}">padrão ${r.padrao ? esc(r.padrao.dist + ' → ' + r.padrao.cob) : '—'}</span>
            <span class="rmc-lin rmc-ok" title="Normais">✔ Normais <strong>${r.normais}</strong></span>
            <span class="rmc-lin rmc-atr" title="Atrasadas (remarcadas)">⏱ Atrasadas <strong>${r.atrasadas}</strong></span>
            ${r.ajustar.length
              ? `<button type="button" class="rmc-lin rmc-aj" data-rmc="reg" data-idx="${i}" title="Clique para ir às linhas a ajustar desta região">⚠ A ajustar <strong>${r.ajustar.length}</strong></button>`
              : `<span class="rmc-lin rmc-aj rmc-zero" title="Nada a ajustar">⚠ A ajustar <strong>0</strong></span>`}
          </div>`).join('')}
      </div>
      <div class="rmc-leg">Verde = normais (Qtd Remarcada 0 e mesma Distribuição → Cobrança da maioria da região) · Laranja = atrasadas (Qtd Remarcada &gt; 0) · Vermelho = Qtd Remarcada 0 mas com Distribuição → Cobrança diferente da maioria da região.</div>`;
  }

  // Mantém a conferência logo abaixo dos atalhos, qualquer que seja a ordem de carga.
  function posicionarPainel(p) {
    const ref = regiaoApex.querySelector('#rm-atalhos') || regiaoApex.querySelector('.t-Region-header');
    if (ref) {
      if (ref.nextElementSibling !== p) ref.insertAdjacentElement('afterend', p);
    } else if (regiaoApex.firstElementChild !== p) regiaoApex.prepend(p);
  }

  function limparLinha(tr) {
    tr.classList.remove('rmc-linha', 'rmc-ajustar', 'rmc-flash');
    tr.querySelectorAll('.rmc-badge').forEach(b => b.remove());
    if (tr.title.startsWith('AJUSTAR:')) tr.removeAttribute('title');
  }

  function aplicarFiltro() {
    if (resultado && resultado.tabela) resultado.tabela.classList.toggle('rmc-so-ajustar', soAjustar && !resultado.erro);
  }

  /* ================== (RE)CONSTRUÇÃO ================== */
  let assinatura = '';
  let timer = null;
  let linhasMarcadas = new Set();
  const limparPonteiros = () => Object.keys(ponteiro).forEach(k => delete ponteiro[k]);

  function construir() {
    const atual = acharRegiaoApex();
    if (atual !== regiaoApex) {
      document.getElementById('rmc-painel')?.remove();
      regiaoApex = atual;
      assinatura = '';
      limparPonteiros();
    }
    const res = regiaoApex ? analisar() : null;
    const tabelaAnterior = resultado?.tabela;
    if (tabelaAnterior && tabelaAnterior !== res?.tabela) {
      tabelaAnterior.classList.remove('rmc-so-ajustar');
      limparPonteiros();
    }
    // Remove destaques antigos de linhas que deixaram de fazer parte da análise.
    const novasLinhas = new Set(res ? res.regioes.flatMap(r => r.linhas.map(l => l.tr)) : []);
    for (const tr of linhasMarcadas) if (!novasLinhas.has(tr)) limparLinha(tr);
    linhasMarcadas = novasLinhas;
    resultado = res;
    if (!res) {
      document.getElementById('rmc-painel')?.remove();
      assinatura = '';
      limparPonteiros();
      return;
    }
    aplicar(res);
    aplicarFiltro();
    const nova = JSON.stringify([res.erro || '', res.regioes.map(r => [r.nome, r.padrao?.chave, r.padrao?.qtd, r.normais, r.atrasadas, r.ajustar.length])]);
    const painel = document.getElementById('rmc-painel');
    if (nova !== assinatura || !painel || tabelaAnterior !== res.tabela) {
      assinatura = nova;
      limparPonteiros();
      renderPainel();
    } else posicionarPainel(painel);
  }

  // Observa a região mesmo quando o APEX troca o relatório completo.
  // Não reanalisa a tabela por mudanças na Central, nos atalhos ou nos próprios selos.
  const interfacePropria = '#rmc-painel, .rmc-badge, #rm-atalhos, .rm-voltar, #rm-flutuante, #central-github-interface';
  function proprio(node) {
    const el = node.nodeType === 1 ? node : node.parentElement;
    return !!el?.closest(interfacePropria);
  }
  function agendar() {
    clearTimeout(timer);
    timer = setTimeout(construir, 300);
  }
  const observer = new MutationObserver(records => {
    if (!regiaoApex?.isConnected) {
      if (records.some(r => !proprio(r.target))) agendar();
      return;
    }
    const painel = document.getElementById('rmc-painel');
    const atalhos = regiaoApex.querySelector('#rm-atalhos');
    if (painel && atalhos && atalhos.nextElementSibling !== painel) { agendar(); return; }
    if (records.some(r => {
      if (!regiaoApex.contains(r.target) || proprio(r.target)) return false;
      if (r.type === 'characterData') return true;
      const alterados = [...r.addedNodes, ...r.removedNodes];
      // A remoção do painel ou da barra exige conferir a posição novamente.
      if (alterados.some(n => n.nodeType === 1 && (n.id === 'rmc-painel' || n.id === 'rm-atalhos'))) return true;
      return alterados.some(n => !proprio(n));
    })) agendar();
  });
  observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  construir();
})();
