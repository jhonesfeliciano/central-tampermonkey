// @central-id romance-acompanhamento-notas
// @central-name Romance | Acompanhamento de Notas
// @central-version 2.0.1
// @central-match https://sistema.romancemoda.com.br/apex/*
// @central-enabled true

// Módulo Central GitHub: enviar para scripts/ do repositório.
// Não instalar separadamente no Tampermonkey.

(function () {
  'use strict';

  const CONFIG = {
    databaseUrl: 'https://acompanhamentos-reta-final-default-rtdb.firebaseio.com',
    reportRegionId: 'R2995421561866842',
    defaultYear: 2026,
    pageSignature: '2001:183:',
    buttonId: 'lm-integrador-acomp-btn',
    modalId: 'lm-integrador-acomp-modal',
    styleId: 'lm-integrador-acomp-style'
  };

  // Convivência com "Acertos Pendentes - Ferramentas da tabela".
  // Antes de ler, avisamos por evento no document; aquele script tira as colunas
  // extras, os totais e os ícones e fica parado. Depois da leitura avisamos de
  // novo e ele se reconstrói. Os eventos funcionam mesmo com os scripts em
  // contextos separados do Tampermonkey, porque passam pelo DOM.
  const CAPTURE_START_EVENT = 'lm:captura:inicio';
  const CAPTURE_END_EVENT = 'lm:captura:fim';

  // Tudo o que o script de Ferramentas acrescenta na tabela. A leitura é feita
  // numa cópia sem esses elementos, então funciona mesmo se ele não responder.
  const FOREIGN_TABLE_ARTIFACTS = [
    '.tm-weekly-total-row',
    '[data-tm-weekly-total-row]',
    '[data-tm-column-type]:not([data-tm-column-type="original"])',
    '.tm-week-sort-icon',
    '.tm-sync-checkbox'
  ].join(', ');

  const ICONS = {
    chart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
    send: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m22 2-7 20-4-9-9-4 20-7Z"/><path d="M22 2 11 13"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>',
    alert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/></svg>',
    link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/></svg>'
  };

  const state = {
    extractedWeeks: [],
    selectedWeekKey: '',
    firebaseWeekData: null,
    preview: [],
    busy: false,
    toolsStatus: 'ausente'
  };

  function isTargetPage() {
    if (location.origin !== 'https://sistema.romancemoda.com.br') return false;
    const p = new URL(window.location.href).searchParams.get('p') || '';
    const app = document.getElementById('pFlowId')?.value || p.split(':')[0];
    const page = document.getElementById('pFlowStepId')?.value ||
      document.body?.className.match(/\bpage-(\d+)\b/)?.[1];
    if (app && app !== '2001') return false;
    if (page) return String(page) === '183';
    return p.startsWith(CONFIG.pageSignature) || Boolean(document.getElementById(CONFIG.reportRegionId));
  }

  if (!isTargetPage()) return;
  const moduleRoot = document.documentElement;
  if (moduleRoot.dataset.centralAcompanhamentoNotas || document.getElementById(CONFIG.buttonId)) return;
  moduleRoot.dataset.centralAcompanhamentoNotas = '1';

  function cleanText(value) {
    return String(value ?? '')
      .replace(/ /g, ' ')
      .replace(/[​-‍﻿]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function normalizeText(value) {
    return cleanText(value)
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase();
  }

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function parseInteger(value) {
    const text = cleanText(value)
      .replace(/\./g, '')
      .replace(',', '.')
      .replace(/[^0-9.-]/g, '');
    const number = Number(text);
    return Number.isFinite(number) ? Math.max(0, Math.trunc(number)) : 0;
  }

  function weekToTab(week, year) {
    return year === CONFIG.defaultYear ? `s${week}` : `s${week}-${year}`;
  }

  function tabToWeek(tab) {
    const match = String(tab || '').match(/^s(\d+)(?:-(\d{4}))?$/);
    if (!match) return null;
    return {
      week: Number(match[1]),
      year: Number(match[2] || CONFIG.defaultYear)
    };
  }

  function sortTabs(tabs) {
    return [...new Set(tabs)].sort((a, b) => {
      const wa = tabToWeek(a) || { year: 0, week: 0 };
      const wb = tabToWeek(b) || { year: 0, week: 0 };
      return wa.year - wb.year || wa.week - wb.week;
    });
  }

  function getReportTable() {
    const region = document.getElementById(CONFIG.reportRegionId);
    if (region) {
      const table = region.querySelector('table.a-IRR-table');
      if (table) return table;
    }

    return [...document.querySelectorAll('table.a-IRR-table')].find(table => {
      const text = normalizeText(table.textContent);
      return text.includes('distribuidor') && text.includes('notas novas');
    }) || null;
  }

  // Texto do cabeçalho sem ícones ou subtítulos que outros scripts coloquem.
  function headerLabel(cell) {
    const preferred = cell.querySelector('.a-IRR-headerLabel, .a-IRR-headerLink');
    return normalizeText(preferred ? preferred.textContent : cell.textContent);
  }

  // Avisa o script de Ferramentas, lê a tabela e libera de novo, tudo na mesma
  // tarefa do navegador (a tela não chega a mostrar a tabela sem as colunas extras).
  function withToolsPaused(read) {
    const root = document.documentElement;
    const toolsInstalled = Boolean(root.dataset.lmFerramentas);

    root.dataset.lmCaptura = 'ativa';
    document.dispatchEvent(new CustomEvent(CAPTURE_START_EVENT, { detail: 'acompanhamento' }));

    state.toolsStatus = !toolsInstalled
      ? 'ausente'
      : root.dataset.lmFerramentas === 'pausado' ? 'pausado' : 'sem-resposta';

    try {
      return read();
    } finally {
      delete root.dataset.lmCaptura;
      document.dispatchEvent(new CustomEvent(CAPTURE_END_EVENT, { detail: 'acompanhamento' }));
    }
  }

  function extractReportData() {
    const liveTable = getReportTable();
    if (!liveTable) {
      throw new Error('A tabela de Acertos Distribuidores ainda não foi carregada. Aguarde a página terminar de carregar.');
    }

    const table = liveTable.cloneNode(true);
    table.querySelectorAll(FOREIGN_TABLE_ARTIFACTS).forEach(element => element.remove());

    const groups = new Map();
    let currentWeek = null;
    let headerMap = null;

    for (const row of table.querySelectorAll('tr')) {
      const children = [...row.children].filter(cell => /^(TH|TD)$/.test(cell.tagName));
      if (!children.length) continue;

      const rowText = cleanText(children.map(cell => cell.textContent).join(' '));
      const weekMatch = rowText.match(/Semana\s*:\s*(\d{1,2})\s*\/\s*(\d{4})/i);

      if (weekMatch && children.length <= 2) {
        const week = Number(weekMatch[1]);
        const year = Number(weekMatch[2]);
        currentWeek = `${week}/${year}`;
        headerMap = null;
        if (!groups.has(currentWeek)) {
          groups.set(currentWeek, {
            key: currentWeek,
            week,
            year,
            tab: weekToTab(week, year),
            rows: [],
            duplicates: []
          });
        }
        continue;
      }

      const headerCells = children.filter(cell => cell.tagName === 'TH');
      if (headerCells.length) {
        const headers = headerCells.map(headerLabel);
        const distributorIndex = headers.findIndex(text => text === 'distribuidor');
        const newNotesIndex = headers.findIndex(text => text === 'notas novas');

        if (distributorIndex >= 0 && newNotesIndex >= 0) {
          headerMap = { distributorIndex, newNotesIndex };
        }
        continue;
      }

      const dataCells = children.filter(cell => cell.tagName === 'TD');
      if (!currentWeek || !headerMap || dataCells.length <= Math.max(headerMap.distributorIndex, headerMap.newNotesIndex)) {
        continue;
      }

      const distributor = cleanText(dataCells[headerMap.distributorIndex].textContent);
      const quantity = parseInteger(dataCells[headerMap.newNotesIndex].textContent);
      if (!distributor || normalizeText(distributor) === 'distribuidor') continue;
      if (/^total da semana$/i.test(distributor)) continue;

      groups.get(currentWeek).rows.push({
        distributor,
        quantity,
        inactive: /\(\s*inativ[oa]\s*\)/i.test(distributor)
      });
    }

    const result = [...groups.values()]
      .filter(group => group.rows.length > 0)
      .sort((a, b) => a.year - b.year || a.week - b.week);

    if (!result.length) {
      throw new Error('Nenhuma semana com as colunas Distribuidor e Notas novas foi encontrada no relatório atual.');
    }

    return result;
  }

  function gmJsonRequest(method, path, payload) {
    const normalizedPath = String(path).replace(/^\/+|\/+$/g, '');
    const url = `${CONFIG.databaseUrl}/${normalizedPath}.json`;

    return new Promise((resolve, reject) => {
      GM_xmlhttpRequest({
        method,
        url,
        headers: { 'Content-Type': 'application/json;charset=UTF-8' },
        data: payload === undefined ? undefined : JSON.stringify(payload),
        timeout: 30000,
        onload(response) {
          if (response.status >= 200 && response.status < 300) {
            if (!response.responseText) {
              resolve(null);
              return;
            }
            try {
              resolve(JSON.parse(response.responseText));
            } catch (_error) {
              resolve(response.responseText);
            }
            return;
          }
          reject(new Error(`Firebase respondeu ${response.status}: ${response.responseText || 'sem detalhes'}`));
        },
        onerror() {
          reject(new Error('Não foi possível conectar ao Firebase. Verifique a internet e a permissão do Tampermonkey.'));
        },
        ontimeout() {
          reject(new Error('A conexão com o Firebase excedeu o tempo limite.'));
        }
      });
    });
  }

  function peopleEntries(firebaseData) {
    const raw = firebaseData?.people || {};
    return Object.entries(raw).map(([key, person]) => ({
      key,
      id: person?.id ?? key,
      nome: cleanText(person?.nome),
      obj: Number(person?.obj || 0),
      qtd: Number(person?.qtd || 0),
      raw: { ...(person || {}) }
    })).filter(person => person.nome);
  }

  function bestMatch(sourceName, people, alreadyUsed) {
    const sourceNorm = normalizeText(sourceName).replace(/\(\s*inativ[oa]\s*\)/g, '').trim();

    let person = people.find(candidate =>
      !alreadyUsed.has(candidate.key) && normalizeText(candidate.nome) === sourceNorm
    );
    if (person) return { person, score: 'exato' };

    const sourceParts = sourceNorm.split(' ').filter(Boolean);
    if (sourceParts.length >= 2) {
      const first = sourceParts[0];
      const last = sourceParts[sourceParts.length - 1];
      person = people.find(candidate => {
        if (alreadyUsed.has(candidate.key)) return false;
        const parts = normalizeText(candidate.nome).split(' ').filter(Boolean);
        return parts.length >= 2 && parts[0] === first && parts[parts.length - 1] === last;
      });
      if (person) return { person, score: 'parcial' };
    }

    person = people.find(candidate => {
      if (alreadyUsed.has(candidate.key)) return false;
      const candidateNorm = normalizeText(candidate.nome);
      return sourceNorm.length >= 5 && (sourceNorm.includes(candidateNorm) || candidateNorm.includes(sourceNorm));
    });
    if (person) return { person, score: 'parcial' };

    return { person: null, score: 'nenhum' };
  }

  function buildPreview(group, firebaseData) {
    const people = peopleEntries(firebaseData);
    const alreadyUsed = new Set();

    return group.rows.map(row => {
      if (row.inactive) {
        return {
          ...row,
          score: 'inativo',
          person: null
        };
      }

      const match = bestMatch(row.distributor, people, alreadyUsed);
      if (match.person) alreadyUsed.add(match.person.key);
      return {
        ...row,
        score: match.score,
        person: match.person
      };
    });
  }

  async function ensureWeekExists(group) {
    let config = await gmJsonRequest('GET', 'acomp_notas_semanas_config');
    let tabs = Array.isArray(config?.tabs) ? config.tabs : [];
    let targetData = await gmJsonRequest('GET', `acomp_notas/${group.tab}`);

    if (targetData?.people) {
      if (!tabs.includes(group.tab)) {
        tabs = sortTabs([...tabs, group.tab]);
        await gmJsonRequest('PUT', 'acomp_notas_semanas_config', { tabs });
      }
      return targetData;
    }

    const availableSources = sortTabs(tabs)
      .map(tab => ({ tab, info: tabToWeek(tab) }))
      .filter(item => item.info && (item.info.year < group.year || (item.info.year === group.year && item.info.week < group.week)))
      .reverse();

    let sourceTab = null;
    let sourceData = null;
    for (const item of availableSources) {
      const candidate = await gmJsonRequest('GET', `acomp_notas/${item.tab}`);
      if (candidate?.people && Object.keys(candidate.people).length) {
        sourceTab = item.tab;
        sourceData = candidate;
        break;
      }
    }

    if (!sourceData) {
      throw new Error(`A semana ${group.key} não existe no acompanhamento e nenhuma semana anterior com nomes cadastrados foi encontrada para copiar.`);
    }

    const confirmed = window.confirm(
      `A semana ${group.key} ainda não existe no acompanhamento.\n\n` +
      `Deseja criá-la agora copiando nomes, objetivos e Objetivo Geral da semana ${formatTab(sourceTab)}?\n` +
      `As quantidades serão iniciadas em zero e depois atualizadas com o relatório.`
    );

    if (!confirmed) throw new Error('Criação da nova semana cancelada pelo usuário.');

    const clonedPeople = {};
    for (const [key, person] of Object.entries(sourceData.people || {})) {
      clonedPeople[key] = {
        ...(person || {}),
        qtd: 0
      };
    }

    targetData = {
      objGeral: Number(sourceData.objGeral || 0),
      sortCol: sourceData.sortCol || 'pct',
      sortDir: sourceData.sortDir || 'desc',
      people: clonedPeople
    };

    await gmJsonRequest('PUT', `acomp_notas/${group.tab}`, targetData);
    tabs = sortTabs([...tabs, group.tab]);
    await gmJsonRequest('PUT', 'acomp_notas_semanas_config', { tabs });
    return targetData;
  }

  function formatTab(tab) {
    const info = tabToWeek(tab);
    return info ? `${info.week}/${info.year}` : tab;
  }

  async function loadPreview() {
    const group = state.extractedWeeks.find(item => item.key === state.selectedWeekKey);
    if (!group) return;

    setStatus('Carregando dados da semana no Firebase…', 'loading');
    renderPreviewSkeleton();
    setActionDisabled(true);

    try {
      const data = await gmJsonRequest('GET', `acomp_notas/${group.tab}`);
      state.firebaseWeekData = data;

      if (!data?.people) {
        state.preview = group.rows.map(row => ({ ...row, person: null, score: row.inactive ? 'inativo' : 'semana-ausente' }));
        renderPreview(group, true);
        setStatus(`A semana ${group.key} ainda não existe no acompanhamento. Ela poderá ser criada ao enviar.`, 'warning');
      } else {
        state.preview = buildPreview(group, data);
        renderPreview(group, false);
        setStatus('Prévia pronta. Confira os nomes antes de enviar.', 'success');
      }
    } catch (error) {
      setStatus(error.message, 'error');
      renderPreviewError(error.message);
    } finally {
      setActionDisabled(false);
    }
  }

  function setActionDisabled(disabled) {
    const sendButton = document.getElementById('lm-integrador-send');
    const weekSelect = document.getElementById('lm-integrador-week');
    if (sendButton) sendButton.disabled = disabled;
    if (weekSelect) weekSelect.disabled = disabled;
  }

  function setSendLabel(kind) {
    const sendButton = document.getElementById('lm-integrador-send');
    if (!sendButton) return;
    sendButton.classList.toggle('lm-done', kind === 'done');
    sendButton.innerHTML = kind === 'done'
      ? `${ICONS.check}<span>Enviado com sucesso</span>`
      : `${ICONS.send}<span>Enviar ao Firebase</span>`;
  }

  function setStatus(message, type = 'info') {
    const element = document.getElementById('lm-integrador-status');
    if (!element) return;
    element.className = `lm-integrador-status lm-${type}`;
    element.innerHTML = `<span class="lm-status-dot" aria-hidden="true"></span><span>${escapeHtml(message)}</span>`;
  }

  function renderPreviewSkeleton() {
    const wrap = document.getElementById('lm-integrador-preview');
    if (!wrap) return;
    wrap.innerHTML = `
      <div class="lm-summary-grid">${'<div class="lm-skel"></div>'.repeat(4)}</div>
      <div class="lm-skel lm-skel-table"></div>`;
  }

  function renderPreviewError(message) {
    const wrap = document.getElementById('lm-integrador-preview');
    if (!wrap) return;
    wrap.innerHTML = `<div class="lm-integrador-empty lm-error">${ICONS.alert}<span>${escapeHtml(message)}</span></div>`;
  }

  function renderPreview(group, weekMissing) {
    const wrap = document.getElementById('lm-integrador-preview');
    if (!wrap) return;

    const matched = state.preview.filter(item => item.score === 'exato' || item.score === 'parcial');
    const exact = state.preview.filter(item => item.score === 'exato').length;
    const partial = state.preview.filter(item => item.score === 'parcial').length;
    const notFound = state.preview.filter(item => item.score === 'nenhum').length;
    const inactive = state.preview.filter(item => item.score === 'inativo').length;
    const total = matched.reduce((sum, item) => sum + item.quantity, 0);

    const rows = state.preview.map(item => {
      let status;
      let associated;

      if (item.score === 'exato') {
        status = '<span class="lm-chip lm-ok">Exato</span>';
        associated = escapeHtml(item.person.nome);
      } else if (item.score === 'parcial') {
        status = '<span class="lm-chip lm-warn">Parcial</span>';
        associated = escapeHtml(item.person.nome);
      } else if (item.score === 'inativo') {
        status = '<span class="lm-chip lm-muted">Ignorado</span>';
        associated = '<span class="lm-faint">Nome inativo</span>';
      } else if (weekMissing) {
        status = '<span class="lm-chip lm-muted">Aguardando</span>';
        associated = '<span class="lm-faint">A semana será criada primeiro</span>';
      } else {
        status = '<span class="lm-chip lm-error">Não encontrado</span>';
        associated = '<span class="lm-faint">—</span>';
      }

      return `
        <tr class="lm-row-${escapeHtml(item.score)}">
          <td>${escapeHtml(item.distributor)}</td>
          <td>${associated}</td>
          <td class="lm-number">${item.quantity}</td>
          <td>${status}</td>
        </tr>`;
    }).join('');

    wrap.innerHTML = `
      <div class="lm-summary-grid">
        <div><span>Semana</span><strong>${escapeHtml(group.key)}</strong></div>
        <div><span>Linhas lidas</span><strong>${group.rows.length}</strong></div>
        <div><span>Associados</span><strong>${weekMissing ? '—' : matched.length}</strong></div>
        <div class="lm-summary-accent"><span>Total associado</span><strong>${weekMissing ? '—' : total}</strong></div>
      </div>
      ${weekMissing ? '' : `
        <div class="lm-match-line">
          <span class="lm-pill lm-ok">${exact} exatos</span>
          <span class="lm-pill lm-warn">${partial} parciais</span>
          <span class="lm-pill lm-error">${notFound} não encontrados</span>
          <span class="lm-pill lm-muted">${inactive} inativos ignorados</span>
        </div>`}
      <div class="lm-table-wrap">
        <table>
          <thead><tr><th>Nome no sistema</th><th>Associado no acompanhamento</th><th class="lm-number">Notas novas</th><th>Status</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
      <label class="lm-checkbox">
        <input type="checkbox" id="lm-integrador-zero-missing">
        <span>
          <strong>Zerar os nomes que não aparecem no relatório desta semana</strong>
          <small>Por segurança vem desmarcado. Sem marcar, o envio atualiza só os nomes associados.</small>
        </span>
      </label>`;
  }

  async function sendSelectedWeek() {
    if (state.busy) return;
    const group = state.extractedWeeks.find(item => item.key === state.selectedWeekKey);
    if (!group) return;

    state.busy = true;
    setActionDisabled(true);
    setStatus('Preparando a atualização…', 'loading');

    try {
      const firebaseData = await ensureWeekExists(group);
      state.firebaseWeekData = firebaseData;
      state.preview = buildPreview(group, firebaseData);

      const matched = state.preview.filter(item => item.person && (item.score === 'exato' || item.score === 'parcial'));
      if (!matched.length) {
        throw new Error('Nenhum nome do relatório foi associado aos nomes cadastrados no acompanhamento.');
      }

      const people = { ...(firebaseData.people || {}) };
      const updatedKeys = new Set();

      for (const item of matched) {
        const key = item.person.key;
        people[key] = {
          ...(people[key] || item.person.raw),
          qtd: item.quantity
        };
        updatedKeys.add(key);
      }

      const zeroMissing = Boolean(document.getElementById('lm-integrador-zero-missing')?.checked);
      if (zeroMissing) {
        for (const [key, person] of Object.entries(people)) {
          if (!updatedKeys.has(key)) {
            people[key] = { ...(person || {}), qtd: 0 };
          }
        }
      }

      await gmJsonRequest('PUT', `acomp_notas/${group.tab}/people`, people);

      const total = matched.reduce((sum, item) => sum + item.quantity, 0);
      const auditKey = new Date().toISOString().replace(/[.#$\[\]:]/g, '-');
      await gmJsonRequest('PUT', `acomp_notas_importacoes/${group.tab}/${auditKey}`, {
        origem: 'Oracle APEX - Acertos Pendentes',
        pagina: 183,
        semana: group.key,
        tab: group.tab,
        atualizadoEm: new Date().toISOString(),
        usuarioPagina: cleanText(document.querySelector('.t-Button--headerUser .t-Button-label')?.textContent),
        nomesLidos: group.rows.length,
        nomesAtualizados: matched.length,
        totalNotasNovas: total,
        zerouAusentes: zeroMissing,
        naoEncontrados: state.preview
          .filter(item => item.score === 'nenhum')
          .map(item => item.distributor)
      });

      renderPreview(group, false);
      setStatus(`Atualização concluída: ${matched.length} nomes e ${total} notas enviados para a semana ${group.key}.`, 'success');
      setSendLabel('done');
    } catch (error) {
      console.error('[Integrador Romance]', error);
      setStatus(error.message, 'error');
      window.alert(`Não foi possível concluir a atualização.\n\n${error.message}`);
    } finally {
      state.busy = false;
      setActionDisabled(false);
    }
  }

  function currentFilterWarning() {
    const select = document.getElementById('P183_IDREPRESENTANTEFILTRO_N');
    if (!select) return '';
    if (String(select.value) === '-1') return '';
    const label = cleanText(select.options[select.selectedIndex]?.textContent || 'filtro atual');
    return `O filtro de Distribuidor está em “${label}”. Apenas as linhas exibidas no relatório serão lidas.`;
  }

  function toolsNote() {
    if (state.toolsStatus === 'pausado') {
      return `<div class="lm-note">${ICONS.link}<span>As <strong>Ferramentas da tabela</strong> foram pausadas durante a leitura e já voltaram a funcionar.</span></div>`;
    }
    if (state.toolsStatus === 'sem-resposta') {
      return `<div class="lm-note">${ICONS.link}<span>As <strong>Ferramentas da tabela</strong> não responderam à pausa. A leitura ignorou as colunas e totais criados por elas.</span></div>`;
    }
    return '';
  }

  function openModal() {
    try {
      state.extractedWeeks = withToolsPaused(extractReportData);
    } catch (error) {
      window.alert(error.message);
      return;
    }

    closeModal();
    const filterWarning = currentFilterWarning();
    const overlay = document.createElement('div');
    overlay.id = CONFIG.modalId;
    overlay.className = 'lm-integrador-overlay';
    overlay.dataset.lmUi = 'acompanhamento';
    overlay.innerHTML = `
      <div class="lm-integrador-modal" role="dialog" aria-modal="true" aria-labelledby="lm-integrador-title">
        <div class="lm-integrador-header">
          <div class="lm-title">
            <span class="lm-title-icon">${ICONS.chart}</span>
            <div>
              <h2 id="lm-integrador-title">Enviar para o Acompanhamento</h2>
              <p>Leitura das colunas Distribuidor e Notas novas desta página.</p>
            </div>
          </div>
          <button type="button" class="lm-close" id="lm-integrador-close" title="Fechar" aria-label="Fechar">×</button>
        </div>
        <div class="lm-integrador-body">
          <div class="lm-integrador-controls">
            <label for="lm-integrador-week">Semana encontrada no relatório</label>
            <select id="lm-integrador-week">
              ${state.extractedWeeks.map(group => `<option value="${escapeHtml(group.key)}">Semana ${escapeHtml(group.key)} — ${group.rows.length} linha(s)</option>`).join('')}
            </select>
          </div>
          ${filterWarning ? `<div class="lm-filter-warning">${ICONS.alert}<span>${escapeHtml(filterWarning)}</span></div>` : ''}
          ${toolsNote()}
          <div id="lm-integrador-status" class="lm-integrador-status lm-info"></div>
          <div id="lm-integrador-preview"></div>
        </div>
        <div class="lm-integrador-actions">
          <button type="button" class="lm-secondary" id="lm-integrador-cancel">Cancelar</button>
          <button type="button" class="lm-primary" id="lm-integrador-send"></button>
        </div>
      </div>`;

    document.body.appendChild(overlay);
    document.body.style.overflow = 'hidden';
    setSendLabel('idle');
    setStatus('Preparando a prévia…', 'info');

    const latest = state.extractedWeeks[state.extractedWeeks.length - 1];
    state.selectedWeekKey = latest.key;
    document.getElementById('lm-integrador-week').value = latest.key;

    document.getElementById('lm-integrador-close').addEventListener('click', closeModal);
    document.getElementById('lm-integrador-cancel').addEventListener('click', closeModal);
    document.getElementById('lm-integrador-send').addEventListener('click', sendSelectedWeek);
    document.getElementById('lm-integrador-week').addEventListener('change', event => {
      state.selectedWeekKey = event.target.value;
      setSendLabel('idle');
      loadPreview();
    });
    overlay.addEventListener('click', event => {
      if (event.target === overlay) closeModal();
    });

    requestAnimationFrame(() => overlay.classList.add('lm-open'));
    document.getElementById('lm-integrador-week').focus();
    loadPreview();
  }

  function closeModal() {
    const existing = document.getElementById(CONFIG.modalId);
    if (existing) existing.remove();
    document.body.style.overflow = '';
    state.busy = false;
  }

  function injectStyles() {
    if (document.getElementById(CONFIG.styleId)) return;
    const style = document.createElement('style');
    style.id = CONFIG.styleId;
    style.dataset.lmUi = 'acompanhamento';
    style.textContent = `
      #${CONFIG.buttonId}, #${CONFIG.modalId} {
        --lm-font: "Inter", "Segoe UI", system-ui, -apple-system, Arial, sans-serif;
        --lm-ink: #0f172a; --lm-ink-2: #334155; --lm-muted: #64748b;
        --lm-line: #e2e8f0; --lm-line-2: #cbd5e1; --lm-soft: #f8fafc;
        --lm-accent: #059669; --lm-accent-ink: #047857; --lm-accent-soft: #ecfdf5;
        --lm-ring: 0 0 0 3px rgba(5,150,105,.25);
      }

      #${CONFIG.buttonId} {
        position: fixed; right: 24px; bottom: 24px; z-index: 99990;
        display: inline-flex; align-items: center; gap: 9px;
        border: 0; border-radius: 999px; padding: 8px 18px 8px 8px;
        background: linear-gradient(135deg, #0f766e, #059669); color: #fff;
        font: 700 13.5px/1 var(--lm-font); letter-spacing: -.005em;
        cursor: pointer;
        box-shadow: 0 1px 2px rgba(15,23,42,.1), 0 14px 30px -10px rgba(5,150,105,.65);
        transition: transform .18s ease, box-shadow .18s ease, filter .18s ease;
      }
      #${CONFIG.buttonId} .lm-btn-icon {
        display: grid; place-items: center; width: 30px; height: 30px; border-radius: 999px;
        background: rgba(255,255,255,.18);
      }
      #${CONFIG.buttonId} svg { width: 16px; height: 16px; }
      #${CONFIG.buttonId}:hover { transform: translateY(-2px); filter: brightness(1.05); box-shadow: 0 1px 2px rgba(15,23,42,.1), 0 18px 36px -10px rgba(5,150,105,.75); }
      #${CONFIG.buttonId}:focus-visible { outline: none; box-shadow: 0 14px 30px -10px rgba(5,150,105,.65), var(--lm-ring); }

      .lm-integrador-overlay {
        position: fixed; inset: 0; z-index: 999999; padding: 24px;
        display: flex; align-items: center; justify-content: center;
        background: rgba(15,23,42,.55);
        -webkit-backdrop-filter: blur(5px); backdrop-filter: blur(5px);
        font-family: var(--lm-font); color: var(--lm-ink);
        opacity: 0; transition: opacity .2s ease;
      }
      .lm-integrador-overlay.lm-open { opacity: 1; }
      .lm-integrador-overlay *, .lm-integrador-overlay *::before, .lm-integrador-overlay *::after { box-sizing: border-box; }

      .lm-integrador-modal {
        width: min(1050px, 96vw); max-height: 92vh;
        display: flex; flex-direction: column; overflow: hidden;
        background: #fff; border: 1px solid var(--lm-line); border-radius: 20px;
        box-shadow: 0 40px 100px -30px rgba(15,23,42,.55);
        transform: translateY(12px) scale(.98);
        transition: transform .24s cubic-bezier(.2,.8,.2,1);
      }
      .lm-integrador-overlay.lm-open .lm-integrador-modal { transform: none; }

      .lm-integrador-header {
        display: flex; justify-content: space-between; gap: 18px; align-items: center;
        padding: 18px 22px; border-bottom: 1px solid var(--lm-line);
        background: linear-gradient(180deg, #f6fdf9, #fff);
      }
      .lm-title { display: flex; align-items: center; gap: 13px; min-width: 0; }
      .lm-title-icon {
        display: grid; place-items: center; width: 42px; height: 42px; flex: 0 0 42px;
        border-radius: 13px; background: var(--lm-accent); color: #fff;
        box-shadow: 0 8px 18px -6px rgba(5,150,105,.6);
      }
      .lm-title-icon svg { width: 21px; height: 21px; }
      .lm-integrador-header h2 { margin: 0 0 3px; font-size: 18px; font-weight: 750; letter-spacing: -.015em; color: var(--lm-ink); }
      .lm-integrador-header p { margin: 0; color: var(--lm-muted); font-size: 12.5px; }
      .lm-close {
        display: grid; place-items: center; width: 36px; height: 36px; flex: 0 0 36px;
        border: 0; border-radius: 10px; background: transparent; color: var(--lm-muted);
        font-size: 24px; line-height: 1; cursor: pointer; transition: background-color .15s ease, color .15s ease;
      }
      .lm-close:hover { background: #f1f5f9; color: var(--lm-ink); }
      .lm-close:focus-visible { outline: none; box-shadow: var(--lm-ring); }

      .lm-integrador-body { padding: 18px 22px 6px; overflow: auto; min-height: 0; }

      .lm-integrador-controls { display: grid; gap: 6px; }
      .lm-integrador-controls label { font-weight: 650; font-size: 12.5px; color: var(--lm-ink-2); }
      .lm-integrador-controls select {
        width: 100%; min-height: 42px; padding: 9px 12px;
        border: 1px solid var(--lm-line-2); border-radius: 11px;
        font: 600 14px var(--lm-font); color: var(--lm-ink); background: #fff;
        transition: border-color .15s ease, box-shadow .15s ease;
      }
      .lm-integrador-controls select:hover { border-color: #94a3b8; }
      .lm-integrador-controls select:focus { outline: none; border-color: var(--lm-accent); box-shadow: var(--lm-ring); }

      .lm-filter-warning, .lm-note {
        display: flex; align-items: flex-start; gap: 9px;
        margin-top: 12px; padding: 10px 13px; border-radius: 11px;
        font-size: 12.5px; line-height: 1.45;
      }
      .lm-filter-warning svg, .lm-note svg { width: 16px; height: 16px; flex: 0 0 16px; margin-top: 1px; }
      .lm-filter-warning { background: #fffbeb; border: 1px solid #fde68a; color: #92400e; font-weight: 600; }
      .lm-note { background: var(--lm-soft); border: 1px solid var(--lm-line); color: var(--lm-ink-2); }

      .lm-integrador-status {
        display: flex; align-items: center; gap: 9px;
        margin: 14px 0; padding: 10px 13px; border-radius: 11px;
        font-size: 12.5px; font-weight: 650; border: 1px solid transparent;
      }
      .lm-status-dot { width: 8px; height: 8px; flex: 0 0 8px; border-radius: 999px; background: currentColor; }
      .lm-integrador-status.lm-loading .lm-status-dot { animation: lm-pulse 1s ease-in-out infinite; }
      @keyframes lm-pulse { 50% { opacity: .25; } }
      .lm-integrador-status.lm-info { background: #eff6ff; border-color: #dbeafe; color: #1d4ed8; }
      .lm-integrador-status.lm-loading { background: var(--lm-soft); border-color: var(--lm-line); color: var(--lm-muted); }
      .lm-integrador-status.lm-success { background: var(--lm-accent-soft); border-color: #a7f3d0; color: var(--lm-accent-ink); }
      .lm-integrador-status.lm-warning { background: #fff7ed; border-color: #fed7aa; color: #c2410c; }
      .lm-integrador-status.lm-error { background: #fef2f2; border-color: #fecaca; color: #b91c1c; }

      .lm-summary-grid { display: grid; grid-template-columns: repeat(4, minmax(130px, 1fr)); gap: 10px; margin-bottom: 12px; }
      .lm-summary-grid > div { background: var(--lm-soft); border: 1px solid var(--lm-line); border-radius: 14px; padding: 13px 14px; }
      .lm-summary-grid span { display: block; color: var(--lm-muted); font-size: 11px; text-transform: uppercase; letter-spacing: .05em; font-weight: 700; margin-bottom: 6px; }
      .lm-summary-grid strong { font-size: 22px; font-weight: 800; color: var(--lm-ink); letter-spacing: -.02em; font-variant-numeric: tabular-nums; }
      .lm-summary-grid .lm-summary-accent { background: var(--lm-accent-soft); border-color: #a7f3d0; }
      .lm-summary-grid .lm-summary-accent strong { color: var(--lm-accent-ink); }

      .lm-skel { height: 72px; border-radius: 14px; background: linear-gradient(90deg, #f1f5f9 25%, #e2e8f0 50%, #f1f5f9 75%); background-size: 200% 100%; animation: lm-shimmer 1.2s linear infinite; }
      .lm-skel-table { height: 260px; }
      @keyframes lm-shimmer { to { background-position: -200% 0; } }

      .lm-match-line { display: flex; flex-wrap: wrap; gap: 7px; margin: 4px 0 12px; }
      .lm-pill { display: inline-flex; align-items: center; padding: 5px 11px; border-radius: 999px; font-size: 12px; font-weight: 700; }
      .lm-pill.lm-ok { background: #d1fae5; color: #047857; }
      .lm-pill.lm-warn { background: #fef3c7; color: #b45309; }
      .lm-pill.lm-error { background: #fee2e2; color: #b91c1c; }
      .lm-pill.lm-muted { background: #f1f5f9; color: #475569; }

      .lm-table-wrap { border: 1px solid var(--lm-line); border-radius: 14px; max-height: 390px; overflow: auto; scrollbar-width: thin; }
      .lm-table-wrap table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
      .lm-table-wrap th {
        position: sticky; top: 0; z-index: 1; background: #f8fafc; color: var(--lm-muted);
        text-align: left; padding: 10px 12px; border-bottom: 1px solid var(--lm-line);
        font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: .04em;
      }
      .lm-table-wrap td { padding: 9px 12px; border-bottom: 1px solid #f1f5f9; vertical-align: middle; color: var(--lm-ink-2); }
      .lm-table-wrap tbody tr:hover td { background: #fafcff; }
      .lm-table-wrap tr:last-child td { border-bottom: 0; }
      .lm-table-wrap tr.lm-row-nenhum td:first-child { box-shadow: inset 3px 0 0 #ef4444; }
      .lm-table-wrap tr.lm-row-parcial td:first-child { box-shadow: inset 3px 0 0 #f59e0b; }
      .lm-table-wrap th.lm-number, .lm-number { text-align: center; }
      td.lm-number { font-size: 14px; font-weight: 800; color: var(--lm-ink); font-variant-numeric: tabular-nums; }
      .lm-faint { color: #94a3b8; }

      .lm-chip { display: inline-block; padding: 3px 9px; border-radius: 999px; font-size: 10.5px; font-weight: 800; white-space: nowrap; }
      .lm-chip.lm-ok { background: #d1fae5; color: #047857; }
      .lm-chip.lm-warn { background: #fef3c7; color: #b45309; }
      .lm-chip.lm-error { background: #fee2e2; color: #b91c1c; }
      .lm-chip.lm-muted { background: #f1f5f9; color: #475569; }

      .lm-checkbox {
        display: flex; align-items: flex-start; gap: 10px; margin: 14px 0 12px; padding: 11px 13px;
        border: 1px solid var(--lm-line); border-radius: 12px; cursor: pointer;
        transition: border-color .15s ease, background-color .15s ease;
      }
      .lm-checkbox:hover { border-color: #fca5a5; background: #fffafa; }
      .lm-checkbox input { width: 17px; height: 17px; margin: 1px 0 0; accent-color: #dc2626; cursor: pointer; flex: 0 0 17px; }
      .lm-checkbox strong { display: block; font-size: 13px; color: var(--lm-ink); }
      .lm-checkbox small { display: block; margin-top: 3px; font-size: 11.5px; color: var(--lm-muted); }

      .lm-integrador-actions {
        display: flex; justify-content: flex-end; gap: 10px;
        padding: 14px 22px; border-top: 1px solid var(--lm-line); background: var(--lm-soft);
      }
      .lm-integrador-actions button {
        display: inline-flex; align-items: center; gap: 8px; min-height: 42px;
        border-radius: 11px; padding: 10px 18px; font: 700 13px var(--lm-font); cursor: pointer;
        transition: background-color .15s ease, border-color .15s ease, box-shadow .15s ease, transform .15s ease;
      }
      .lm-integrador-actions button svg { width: 16px; height: 16px; }
      .lm-integrador-actions button:focus-visible { outline: none; box-shadow: var(--lm-ring); }
      .lm-integrador-actions button:disabled { opacity: .55; cursor: wait; }
      .lm-secondary { border: 1px solid var(--lm-line-2); background: #fff; color: var(--lm-ink-2); }
      .lm-secondary:hover { background: #f1f5f9; }
      .lm-primary { border: 1px solid var(--lm-accent); background: var(--lm-accent); color: #fff; box-shadow: 0 8px 18px -8px rgba(5,150,105,.8); }
      .lm-primary:hover:not(:disabled) { background: var(--lm-accent-ink); transform: translateY(-1px); }
      .lm-primary.lm-done { background: #047857; border-color: #047857; }

      .lm-integrador-empty {
        display: flex; align-items: center; justify-content: center; gap: 10px;
        padding: 32px; text-align: center; border: 1px dashed var(--lm-line-2); border-radius: 14px; color: var(--lm-muted);
      }
      .lm-integrador-empty svg { width: 18px; height: 18px; flex: 0 0 18px; }
      .lm-integrador-empty.lm-error { background: #fef2f2; border-color: #fecaca; color: #b91c1c; }

      @media (prefers-reduced-motion: reduce) {
        #${CONFIG.buttonId}, .lm-integrador-overlay, .lm-integrador-modal, .lm-skel, .lm-status-dot { transition: none !important; animation: none !important; }
      }
      @media (max-width: 700px) {
        #${CONFIG.buttonId} { right: 12px; bottom: 12px; }
        .lm-integrador-overlay { padding: 8px; }
        .lm-integrador-modal { max-height: 97vh; border-radius: 16px; }
        .lm-integrador-header, .lm-integrador-body, .lm-integrador-actions { padding-left: 15px; padding-right: 15px; }
        .lm-summary-grid { grid-template-columns: repeat(2, 1fr); }
        .lm-table-wrap { max-height: 330px; }
      }
    `;
    document.head.appendChild(style);
  }

  function ensureButton() {
    injectStyles();
    if (document.getElementById(CONFIG.buttonId)) return;
    if (!getReportTable()) return;

    const button = document.createElement('button');
    button.id = CONFIG.buttonId;
    button.type = 'button';
    button.dataset.lmUi = 'acompanhamento';
    button.title = 'Ler a tabela e enviar Notas novas para o Acompanhamento';
    button.innerHTML = `<span class="lm-btn-icon">${ICONS.chart}</span><span>Enviar para Acompanhamento</span>`;
    button.addEventListener('click', openModal);
    document.body.appendChild(button);
  }

  let attempts = 0;
  const timer = window.setInterval(() => {
    attempts += 1;
    ensureButton();
    if (document.getElementById(CONFIG.buttonId) || attempts >= 120) {
      window.clearInterval(timer);
    }
  }, 500);

  const observer = new MutationObserver(() => {
    if (document.getElementById(CONFIG.buttonId)) return;
    window.clearTimeout(observer._timer);
    observer._timer = window.setTimeout(ensureButton, 250);
  });
  observer.observe(document.body, { childList: true, subtree: true });
  ensureButton();

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && document.getElementById(CONFIG.modalId)) closeModal();
  });
})();
