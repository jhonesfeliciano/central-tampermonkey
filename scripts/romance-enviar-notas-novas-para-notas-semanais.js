// @central-id romance-enviar-notas-novas-para-notas-semanais
// @central-name Romance | Enviar Notas Novas para o Notas Semanais
// @central-version 1.0.0
// @central-match https://sistema.romancemoda.com.br/apex/*
// @central-enabled true

// Módulo da Central. Envie este arquivo para scripts/ no GitHub.
// Página 188 (Relatório de Cobranças): lê o total de "Notas Novas" de cada distribuidor
// e manda para o HTML Notas Semanais, na semana do campo "Até".
// Só lê o relatório: não altera nada no sistema. Só envia quando o botão é clicado.
(function () {
  'use strict';

  const valor = id => document.getElementById(id)?.value;
  if (valor('pFlowId') !== '2001' || valor('pFlowStepId') !== '188') return;
  if (document.getElementById('ns-envio')) return;

  const BANCO = 'https://acompanhamentos-reta-final-default-rtdb.firebaseio.com/notas-semanais-sistema/';
  const SEMANAS = 6;
  const espera = ms => new Promise(r => setTimeout(r, ms));
  const limpo = t => String(t || '').replace(/\s+/g, ' ').trim();
  const semanaDe = t => /\b(\d{1,2}\/20\d{2})\b/.exec(limpo(t))?.[1].padStart(7, '0') || null;

  /* ── tela ── */
  const caixa = document.createElement('div');
  caixa.id = 'ns-envio';
  caixa.style.cssText = 'margin-top:8px';
  const botao = document.createElement('button');
  botao.type = 'button';
  botao.id = 'ns-enviar';
  botao.className = 't-Button t-Button--hot t-Button--stretch';
  const rotulo = document.createElement('span');
  rotulo.className = 't-Button-label';
  rotulo.textContent = 'Enviar para Notas Semanais';
  rotulo.style.whiteSpace = 'nowrap';
  botao.append(rotulo);
  const aviso = document.createElement('div');
  aviso.id = 'ns-status';
  aviso.setAttribute('role', 'status');
  aviso.style.cssText = 'margin-top:6px;font-size:12px;line-height:1.45;font-weight:600';
  caixa.append(botao, aviso);

  function mostrar(linhas, tipo = '') {
    aviso.replaceChildren(...[].concat(linhas).map(t => { const d = document.createElement('div'); d.textContent = t; return d; }));
    aviso.style.color = { erro: '#c0392b', ok: '#1e8449' }[tipo] || 'inherit';
  }

  const filtrar = document.getElementById('B533482169146927073') || document.querySelector('button[data-otel-label="FILTRAR"]');
  if (filtrar) filtrar.after(caixa);
  else document.querySelector('.a-IRR-container')?.before(caixa);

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

  let vigia = 0;
  function acompanhar(chave, id, base, vez = 0) {
    clearTimeout(vigia);
    if (vez > 60) return;                      // para depois de uns 10 minutos
    vigia = setTimeout(async () => {
      try {
        const a = await pedir('GET', 'aplicados/' + chave);
        if (a?.id === id) return mostrar([base, a.descartado ? 'Descartado no HTML' : 'Já lançado no HTML'], a.descartado ? '' : 'ok');
      } catch (e) { /* tenta na próxima */ }
      acompanhar(chave, id, base, vez + 1);
    }, vez ? 10000 : 1500);
  }

  async function enviar() {
    if (botao.disabled) return;
    botao.disabled = true;
    clearTimeout(vigia);
    try {
      mostrar('Lendo o relatório…');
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
      if (!vistas.has(p.de) || !vistas.has(p.ate)) duvidas.push(`A tabela não tem nenhuma linha da semana ${!vistas.has(p.ate) ? p.ate : p.de}. Se você mudou o período, cancele e clique em Filtrar.`);
      if ([...tabelaAtual().closest('.a-IRR-container').querySelectorAll('.a-IRR-controls-item--filter,.a-IRR-controls-item--search')]
        .some(i => i.querySelector('input[type="checkbox"]')?.checked !== false)) duvidas.push('Há um filtro ou pesquisa extra na tabela, e o total pode estar menor.');
      if (duvidas.length && !confirm(`Confira antes de enviar para a semana ${p.ate}:\n\n${duvidas.map(d => '• ' + d).join('\n')}\n\nEnviar mesmo assim?`)) { mostrar('Envio cancelado.'); return; }

      const reps = codigos(), filial = document.getElementById('P0_IDFILIAL');
      const linhas = grupos.map(x => ({ nome: x.nome, total: x.total, semanas: x.semanas.size, rep: reps.get(x.nome) || '' }));
      const [semana, ano] = p.ate.split('/').map(Number);
      const idFilial = /^\w{1,20}$/.test(filial?.value || '') ? filial.value : '0';
      const chave = `${ano}_${String(semana).padStart(2, '0')}_${idFilial}`;
      const id = await impressao(JSON.stringify([chave, p.de, linhas]));
      mostrar('Enviando…');
      await pedir('PUT', 'envios/' + chave, {
        id, semana, ano, de: p.de, ate: p.ate, filial: limpo(filial?.selectedOptions?.[0]?.textContent).slice(0, 60),
        enviadoEm: { '.sv': 'timestamp' }, linhas
      });
      const base = `Semana ${p.ate}: ${linhas.length} nomes`;
      mostrar([base, 'Enviado. Confira no HTML'], 'ok');
      acompanhar(chave, id, base);
    } catch (e) {
      mostrar(e.message || String(e), 'erro');
    } finally {
      botao.disabled = false;
    }
  }
  botao.addEventListener('click', enviar);
})();
