// @central-id romance-dashboard-acertos
// @central-name Romance | Dashboard de Acertos Pendentes
// @central-version 1.1.1
// @central-match https://sistema.romancemoda.com.br/apex/*
// @central-enabled true

// Módulo Central GitHub: enviar para scripts/ do repositório.
// Não instalar separadamente no Tampermonkey.

(() => {
  'use strict';

  // O Mestre carrega módulos por domínio. Preservar @noframes e restringir ao app 2001 / página 183.
  const FILTER_ID = 'P183_IDREPRESENTANTEFILTRO_N';
  const REGION_ID = 'R2995421561866842';
  const LAUNCHER_ID = 'acertos-semana-launcher';
  const MODAL_ID = 'acertos-semana-modal-host';
  if (window.top !== window.self || location.origin !== 'https://sistema.romancemoda.com.br' ||
      !location.pathname.startsWith('/apex/')) return;
  const urlPage = (new URL(location.href).searchParams.get('p') || '').split(':');
  const app = document.querySelector('input[name="p_flow_id"]')?.value ||
    document.getElementById('pFlowId')?.value || urlPage[0];
  const page = document.querySelector('input[name="p_flow_step_id"]')?.value ||
    document.getElementById('pFlowStepId')?.value || urlPage[1];
  if (app !== '2001' || page !== '183' || !document.body ||
      document.documentElement.dataset.centralDashboardAcertos ||
      document.getElementById(LAUNCHER_ID) || document.getElementById(MODAL_ID)) return;

  // A leitura é independente das colunas e totais das Ferramentas da tabela.
  // Não é necessário pausar ou modificar a tabela original.
  const EXTRA_ROW = '.tm-weekly-total-row, [data-tm-weekly-total-row]';
  const EXTRA_CELL = '[data-tm-column-type]:not([data-tm-column-type="original"])';
  const EXTRA_LABEL = '.tm-week-sort-icon, .tm-sync-checkbox, .tm-calculated-subtitle';
  function originalText(cell) {
    if (!cell.querySelector(EXTRA_LABEL)) return clean(cell.textContent);
    const copy = cell.cloneNode(true);
    copy.querySelectorAll(EXTRA_LABEL).forEach(node => node.remove());
    return clean(copy.textContent);
  }

  const integer = new Intl.NumberFormat('pt-BR');
  const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  const collator = new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true });
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const clean = value => (value ?? '').replace(/\s+/g, ' ').trim();
  const normalize = value => clean(value).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const columnKey = value => normalize(value).replace(/[^a-z0-9]/g, '');
  const format = (value, formatter) => value == null ? '—' : formatter.format(value);

  function readNumber(value) {
    const text = clean(value).replace(/^R\$\s*/i, '').replace(/^−/, '-');
    if (!/^-?(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d+)?$/.test(text)) return null;
    const number = Number(text.replace(/\./g, '').replace(',', '.'));
    return Number.isFinite(number) ? number : null;
  }

  function readWeek(value) {
    const parts = value.match(/\b(\d{1,2})\s*\/\s*(\d{4})\b/);
    const week = Number(parts?.[1]);
    return week >= 1 && week <= 53 ? `${String(week).padStart(2, '0')}/${parts[2]}` : '';
  }

  function weekOrder(week) {
    const [number, year] = week.split('/').map(Number);
    return year * 100 + number;
  }

  const fieldNames = {
    id: 'iddistribuidor', name: 'distribuidor', region: 'regiao', total: 'totalcobranca',
    debt: 'debitospendentes', open: 'notasemaberto', settled: 'acertadas',
    pending: 'paraatender', newNotes: 'notasnovas', extra: 'notasadicionais',
  };
  const noteMetrics = [
    ['open', 'Em aberto', 'amber'], ['pending', 'Para atender', 'violet'],
    ['settled', 'Acertadas', 'mint'], ['newNotes', 'Novas', 'blue'],
    ['extra', 'Adicionais', 'pink'],
  ];
  const sortColumns = {
    name: ['Distribuidor', null], total: ['Total cobrança', money],
    debt: ['Débitos pendentes', money], open: ['Notas em aberto', integer],
    newNotes: ['Notas novas', integer],
  };

  function readReport(region, filter) {
    const result = { distributor: '—', report: '', range: '', groups: {}, unassigned: 0 };
    if (filter?.value === '-1') result.distributor = 'Todos os distribuidores';
    else if (filter) result.distributor = clean(filter.selectedOptions[0]?.textContent) || 'Sem seleção';

    const table = [...(region?.querySelectorAll('.a-IRR-tableContainer table.a-IRR-table') ?? [])]
      .find(candidate => candidate.getClientRects().length);
    if (!table) return result;

    result.report = clean(table.getAttribute('aria-label')?.match(/Relatório\s*=\s*(.*?)(?:,\s*View\s*=|$)/i)?.[1]);
    result.range = clean(region.querySelector('.a-IRR-pagination-label')?.textContent);
    const breakWeeks = new Map();
    let activeWeek = '';
    let columns = [];

    for (const row of table.rows) {
      if (row.matches(EXTRA_ROW)) continue;
      const cells = [...row.cells].filter(cell => !cell.matches(EXTRA_CELL));
      const group = cells.length === 1 && cells[0].matches('th[colspan]') ? cells[0] : null;
      if (group) {
        if (/^semana\b/.test(normalize(group.textContent))) {
          activeWeek = readWeek(group.textContent);
          if (group.id) breakWeeks.set(group.id, activeWeek);
        }
        continue;
      }
      if (cells.length && cells.every(cell => cell.tagName === 'TH')) {
        columns = cells.map(cell => {
          const preferred = cell.querySelector('.a-IRR-headerLabel, .a-IRR-headerLink');
          const label = originalText(preferred || cell);
          return { label, key: columnKey(label) };
        });
        continue;
      }
      if (!columns.length || cells.length !== columns.length || !cells.every(cell => cell.tagName === 'TD')) continue;

      const details = columns.map(({ label, key }, index) => ({ label, key, value: originalText(cells[index]) }));
      const values = new Map(details.map(({ key, value }) => [key, value]));
      const id = values.get(fieldNames.id);
      const name = values.get(fieldNames.name);
      if (!/^\d+$/.test(id ?? '') || !name) continue;

      // Primeiro, use a semana da própria linha ou a quebra referenciada por ela.
      const rowBreak = (cells[0].getAttribute('headers') ?? '').split(/\s+/).find(header => breakWeeks.has(header));
      const week = readWeek(values.get('semana') ?? '') || (rowBreak ? breakWeeks.get(rowBreak) : activeWeek);
      if (!week) {
        result.unassigned++;
        continue;
      }

      const record = { id, name, region: values.get(fieldNames.region) || '', details };
      for (const [key, label] of Object.entries(fieldNames)) {
        if (!(key in record)) record[key] = readNumber(values.get(label));
      }
      (result.groups[week] ??= []).push(record);
    }
    return result;
  }

  function sum(rows, field, currency = false) {
    const values = rows.map(row => row[field]).filter(value => value != null);
    if (!values.length) return null;
    // Somar em centavos preserva as duas casas decimais da origem.
    if (currency) return values.reduce((total, value) => total + Math.round(value * 100), 0) / 100;
    return values.reduce((total, value) => total + value, 0);
  }

  const glyphs = {
    dashboard: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    close: '<path d="m6 6 12 12M18 6 6 18"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18m-13 5h2m4 0h2"/>',
    chevron: '<path d="m6 9 6 6 6-6"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/>',
    wallet: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 9h18m-14 6h4"/>',
    debt: '<path d="M4 19h16M5 7l5 5 4-4 5 5m-5 0h5V8"/>',
    notes: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6m-6 4h6m-6 4h4"/>',
    newNotes: '<path d="M12 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7M9 11h3m-3 5h6M18 2v6m-3-3h6"/>',
    people: '<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2m2-15a3 3 0 0 1 0 6m4 9v-2a4 4 0 0 0-3-3.87"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5"/>',
    moon: '<path d="M20.8 14.1A9 9 0 0 1 9.9 3.2a9 9 0 1 0 10.9 10.9Z"/>',
  };
  const icon = name => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${glyphs[name]}</svg>`;

  const css = `
    :host { all: initial; }
    :host([data-launcher]) { display: inline-flex; flex: 0 0 auto; margin-inline-start: 8px; align-self: center; vertical-align: middle; }
    *, *::before, *::after { box-sizing: border-box; }
    button, input, select { font: inherit; color: inherit; }
    button, select { cursor: pointer; }
    button:disabled, select:disabled { cursor: default; }
    :focus-visible { outline: 2px solid var(--focus, #6945d2); outline-offset: 3px; }
    svg { display: block; width: 19px; height: 19px; flex-shrink: 0; }
    [hidden] { display: none !important; }
    .launch {
      display: inline-flex; align-items: center; gap: 8px; min-height: 40px;
      padding: 7px 13px; border: 1px solid #3d2c93; border-radius: 8px;
      background: #4937a7; color: #fff; white-space: nowrap;
      font: 650 13px/1.2 system-ui, sans-serif;
      transition: background .18s ease, transform .18s ease, box-shadow .18s ease;
    }
    .launch svg { width: 16px; height: 16px; }
    .launch:hover { background: #382786; box-shadow: 0 4px 14px #38278640; }
    .launch:active { transform: scale(.98); }
    dialog {
      --bg: #111220; --panel: #191b2c; --panel-raised: #20223a; --line: #32344c; --edge: #484862;
      --text: #f5f4ff; --muted: #b6b7cb; --quiet: #999bb5; --violet: #b6a5ff;
      --mint: #76dfbb; --amber: #ffc782; --blue: #91bcff; --pink: #f1a7d9;
      --focus: #b4a7ff; --scroll-thumb: #646080; --shadow: #060610a8; --scrim: #080819ac;
      --header-start: #211b39; --header-end: #191a2d; --toolbar: #151626;
      --control: #202239; --control-hover: #31324c; --control-border: #6f7190;
      --table-head: #1e2034; --track: #2b2c44;
      --notice-bg: #2e252a; --notice-border: #705744;
      --ease: cubic-bezier(.2,.78,.26,1);
      position: fixed; inset: 0; padding: 0; margin: auto; overflow: hidden;
      width: calc(100% - 28px); max-width: none;
      height: calc(100vh - 24px); height: calc(100dvh - 24px); max-height: none;
      border: 1px solid var(--edge); border-radius: 20px; background: var(--bg); color: var(--text);
      box-shadow: 0 22px 80px var(--shadow); color-scheme: dark;
      font: 400 14px/1.45 system-ui, -apple-system, 'Segoe UI', sans-serif;
      text-align: start; font-variant-numeric: tabular-nums;
    }
    dialog[data-theme="light"] {
      --bg: #f1f3fa; --panel: #fff; --panel-raised: #edf0fb; --line: #d8dcec; --edge: #b6bfd6;
      --text: #20233d; --muted: #4c526d; --quiet: #555d78; --violet: #5636b2;
      --mint: #07664e; --amber: #934900; --blue: #184eae; --pink: #9a2b72;
      --focus: #5636b2; --scroll-thumb: #858dac; --shadow: #1a23464d; --scrim: #19163280;
      --header-start: #ede7ff; --header-end: #fff; --toolbar: #f9faff;
      --control: #fff; --control-hover: #ebe8f9; --control-border: #8089a8;
      --table-head: #f0f1f9; --track: #e3e7f3;
      --notice-bg: #fff4e4; --notice-border: #c98a3e;
      color-scheme: light;
    }
    dialog[open] { display: grid; grid-template-rows: auto minmax(0, 1fr); animation: open .32s var(--ease) both; }
    dialog::backdrop { background: var(--scrim,#080819ac); backdrop-filter: blur(5px); animation: backdrop-in .24s ease both; }
    dialog[data-closing] { animation: close .17s ease-in both; }
    dialog[data-closing]::backdrop { animation: backdrop-out .17s ease-in both; }
    .masthead {
      display: flex; align-items: center; gap: 14px; padding: 18px 26px;
      border-bottom: 1px solid var(--line); background: linear-gradient(112deg,var(--header-start),var(--header-end) 72%);
    }
    .emblem {
      display: grid; place-items: center; width: 42px; height: 42px; flex: 0 0 42px;
      border: 1px solid color-mix(in srgb,var(--violet) 56%,var(--panel)); border-radius: 13px;
      color: var(--violet); background: color-mix(in srgb,var(--violet) 15%,var(--panel));
    }
    .heading { min-width: 0; flex: 1; }
    h1, h2, h3, p { margin: 0; }
    h1 { font-size: clamp(22px, 3vw, 30px); font-weight: 700; letter-spacing: -.045em; line-height: 1.15; }
    h2 { font-size: 17px; letter-spacing: -.022em; line-height: 1.25; }
    .subtitle { color: var(--muted); margin-top: 4px; font-size: 13px; overflow-wrap: anywhere; }
    .header-actions { display: flex; align-items: center; gap: 8px; }
    .icon-button, .theme-button {
      display: inline-flex; align-items: center; justify-content: center; min-width: 44px; height: 44px;
      border: 1px solid var(--control-border); border-radius: 12px; color: var(--muted); background: var(--control);
      transition: background .18s ease, color .18s ease;
    }
    .icon-button { padding: 0; }
    .theme-button { gap: 7px; padding: 0 11px; white-space: nowrap; font-weight: 650; font-size: 13px; }
    .theme-button svg { width: 17px; height: 17px; color: var(--violet); }
    :is(.icon-button,.theme-button):hover { background: var(--control-hover); color: var(--text); }
    .body { min-width: 0; overflow: auto; overscroll-behavior: contain; scrollbar-color: var(--scroll-thumb) var(--bg); }
    .toolbar {
      position: sticky; top: 0; z-index: 1; display: flex; align-items: center; justify-content: space-between;
      gap: 12px 20px; padding: 14px 26px; border-bottom: 1px solid var(--line); background: var(--toolbar);
    }
    .source { display: grid; min-width: 0; gap: 2px; }
    .label { font-size: 12px; font-weight: 650; color: var(--muted); }
    .source strong { font-size: 14px; font-weight: 650; overflow-wrap: anywhere; }
    .period { display: grid; gap: 4px; }
    .select-wrap { position: relative; display: flex; align-items: center; }
    .select-wrap > svg { position: absolute; left: 12px; pointer-events: none; color: var(--violet); }
    .select-wrap > svg:last-child { left: auto; right: 12px; width: 15px; height: 15px; }
    .week-select, .rank-select, .search input {
      min-height: 44px; border: 1px solid var(--control-border); border-radius: 9px; background: var(--control);
      color: var(--text); transition: border-color .18s ease, background .18s ease;
    }
    .week-select { appearance: none; min-width: 170px; padding: 6px 35px 6px 39px; font-weight: 700; }
    .week-select:hover:not(:disabled), .rank-select:hover, .search input:hover { border-color: var(--violet); background: var(--control-hover); }
    .week-select:disabled { color: var(--muted); }
    .content { display: grid; gap: 16px; padding: 20px 26px 26px; }
    .metrics { display: grid; grid-template-columns: minmax(0,1.25fr) repeat(4,minmax(0,1fr)); gap: 12px; }
    .metric, .card { min-width: 0; border: 1px solid var(--line); border-radius: 16px; background: var(--panel); }
    .metric {
      --accent: var(--violet);
      min-height: 124px; padding: 14px 15px;
      border-color: color-mix(in srgb,var(--accent) 25%,var(--line));
      background: linear-gradient(150deg,color-mix(in srgb,var(--accent) 10%,var(--panel)),var(--panel) 73%);
    }
    .metric[data-tone="amber"] { --accent: var(--amber); }
    .metric[data-tone="mint"] { --accent: var(--mint); }
    .metric[data-tone="blue"] { --accent: var(--blue); }
    .metric.primary {
      --accent: #fff;
      border-color: #7965c3;
      background: radial-gradient(ellipse at 106% -30%,#6e4fbb 0%,transparent 67%), linear-gradient(128deg,#38256f,#49328d);
    }
    .metric-label { display: flex; align-items: center; gap: 8px; color: var(--muted); font-size: 13px; font-weight: 620; }
    .metric-label span { min-width: 0; }
    .metric.primary .metric-label { color: #eae1ff; }
    .metric-icon {
      display: grid; place-items: center; width: 30px; height: 30px; flex: 0 0 30px; border-radius: 8px;
      background: color-mix(in srgb,var(--accent) 16%,var(--panel)); color: var(--accent);
    }
    .metric-icon svg { width: 16px; height: 16px; }
    .primary .metric-icon { background: #ffffff24; color: #eee5ff; }
    .metric-value {
      display: block; margin-top: 10px; overflow-wrap: anywhere; font-weight: 700; color: var(--accent);
      font-size: clamp(19px, 2.45vw, 30px); letter-spacing: -.04em; line-height: 1.13;
    }
    .metric-caption { display: block; margin-top: 5px; color: var(--muted); font-size: 12px; }
    .primary .metric-caption { color: #eae1ff; }
    .charts { display: grid; grid-template-columns: minmax(0,1.4fr) minmax(0,1fr); gap: 14px; }
    .chart { padding: 16px; }
    .card-header { display: flex; align-items: center; justify-content: space-between; gap: 10px 16px; }
    .card-header p { margin-top: 4px; color: var(--muted); font-size: 12px; }
    .rank-select { max-width: 100%; padding: 0 8px; font-size: 12px; }
    .bar-list { display: grid; gap: 10px; list-style: none; margin: 14px 0 0; padding: 0; }
    .bar-row { min-width: 0; }
    .bar-label { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; font-size: 13px; }
    .bar-label span { min-width: 0; overflow-wrap: anywhere; }
    .bar-label strong { flex-shrink: 0; font-size: 12px; font-weight: 700; }
    .track { display: block; height: 6px; margin-top: 4px; border-radius: 8px; background: var(--track); }
    .fill {
      display: block; height: 100%; border-radius: inherit; transform-origin: left center;
      background: linear-gradient(90deg,#8064df,var(--violet)); animation: bar-in .52s var(--ease) both;
    }
    .fill[data-tone="mint"] { background: var(--mint); }
    .fill[data-tone="amber"] { background: var(--amber); }
    .fill[data-tone="blue"] { background: var(--blue); }
    .fill[data-tone="pink"] { background: var(--pink); }
    .muted, .notice { color: var(--muted); font-size: 13px; }
    .notice { padding: 9px 12px; border: 1px solid var(--notice-border); border-radius: 8px; background: var(--notice-bg); }
    .empty { padding: 24px; }
    .empty p { margin-top: 8px; max-width: 60ch; color: var(--muted); }
    .data { overflow: hidden; }
    .data .card-header { padding: 13px 16px; }
    .search { position: relative; display: flex; align-items: center; width: min(255px, 100%); }
    .search svg { position: absolute; left: 11px; color: var(--violet); pointer-events: none; width: 16px; height: 16px; }
    .search input { width: 100%; padding: 6px 9px 6px 34px; font-size: 13px; }
    .search input::placeholder { color: var(--quiet); }
    .table-wrap { overflow: auto; }
    table { width: 100%; border-collapse: collapse; text-align: left; }
    th, td { padding: 10px 12px; border-top: 1px solid var(--line); }
    th { padding-block: 0; background: var(--table-head); color: var(--muted); font-size: 12px; font-weight: 650; }
    th:first-child, td:first-child { padding-inline-start: 16px; }
    th:last-child, td:last-child { padding-inline-end: 16px; }
    th:not(:first-child), td.metric-cell { text-align: right; }
    td.metric-cell { white-space: nowrap; font-size: 13px; }
    table [data-column="newNotes"] {
      background: color-mix(in srgb,var(--blue) 10%,var(--panel)); color: var(--blue); font-weight: 700;
    }
    .sort {
      display: inline-flex; align-items: center; gap: 6px; padding: 5px 0; min-height: 44px; border: 0;
      background: transparent; color: inherit; font-weight: inherit; text-align: inherit;
    }
    .sort:hover, th[aria-sort] .sort { color: var(--text); }
    .sort span { color: var(--violet); min-width: 10px; }
    .person {
      display: flex; align-items: center; gap: 8px; padding: 0; min-height: 44px; border: 0;
      background: transparent; color: var(--text); text-align: left; font-size: 13px;
    }
    .person:hover { color: var(--violet); }
    .person svg { width: 14px; height: 14px; color: var(--violet); transition: transform .2s var(--ease); }
    .person[aria-expanded="true"] svg { transform: rotate(180deg); }
    .person strong, .person small { display: block; overflow-wrap: anywhere; }
    .person small { margin-top: 2px; color: var(--muted); font-size: 12px; }
    .detail-cell { background: var(--panel-raised); }
    .details { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(140px,100%),1fr)); gap: 12px; margin: 4px 0; }
    .details dt { color: var(--muted); font-size: 12px; }
    .details dd { margin: 3px 0 0; color: var(--text); font-weight: 620; overflow-wrap: anywhere; }
    .result-note { padding: 12px 16px; color: var(--muted); font-size: 12px; border-top: 1px solid var(--line); }
    .visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
    @keyframes open { from { opacity: 0; transform: translateY(12px) scale(.985); } }
    @keyframes close { to { opacity: 0; transform: translateY(8px) scale(.99); } }
    @keyframes backdrop-in { from { opacity: 0; } }
    @keyframes backdrop-out { to { opacity: 0; } }
    @keyframes bar-in { from { transform: scaleX(0); } }
    @media (max-width: 1050px) {
      .metrics { grid-template-columns: repeat(6,minmax(0,1fr)); }
      .metric { grid-column: span 2; min-height: 112px; }
      .metric:nth-last-child(-n+2) { grid-column: span 3; }
      .metric-value { font-size: clamp(20px, 3.4vw, 29px); }
    }
    @media (max-width: 670px) {
      .metrics { grid-template-columns: repeat(2,minmax(0,1fr)); }
      .metric, .metric:nth-last-child(-n+2) { grid-column: auto; }
      .metric.primary { grid-column: 1 / -1; min-height: 0; }
      :host([data-launcher]) { margin-inline-start: 5px; }
      .launch { padding-inline: 9px; min-height: 38px; }
      dialog { width: calc(100% - 12px); height: calc(100vh - 12px); height: calc(100dvh - 12px); border-radius: 15px; }
      .masthead { padding: 10px 12px; gap: 9px; }
      .toolbar { padding: 9px 12px; }
      .emblem { width: 34px; height: 34px; flex-basis: 34px; border-radius: 10px; }
      .emblem svg { width: 16px; height: 16px; }
      .content { padding: 12px; gap: 12px; }
      .metrics { gap: 8px; }
      .metric { padding: 10px; }
      .metric-label { gap: 6px; font-size: 12px; }
      .metric-icon { width: 25px; height: 25px; flex-basis: 25px; }
      .metric-value { font-size: 20px; }
      .week-select { min-width: 146px; }
      .charts { grid-template-columns: 1fr; gap: 12px; }
      .data .card-header { align-items: stretch; flex-direction: column; }
      .search { width: 100%; }
      .search input, .week-select, .rank-select { font-size: 16px; }
      .rank-select { font-size: 13px; }
      table [data-column="open"] { display: none; }
    }
    @media (max-width: 440px) {
      table [data-column="debt"] { display: none; }
      .theme-button { padding: 0; }
      .theme-button span { display: none; }
      th, td { padding-inline: 8px; }
      th:first-child, td:first-child { padding-inline-start: 10px; }
      th:last-child, td:last-child { padding-inline-end: 10px; }
      .chart { padding: 12px; }
    }
    @media (max-height: 490px) and (orientation: landscape) {
      .toolbar { position: static; }
    }
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after, dialog::backdrop { animation: none !important; transition: none !important; }
    }
  `;

  const stylesheet = new CSSStyleSheet();
  stylesheet.replaceSync(css);

  const launcherHost = document.createElement('span');
  launcherHost.id = LAUNCHER_ID;
  launcherHost.dataset.launcher = '';
  launcherHost.dataset.lmUi = 'dashboard-acertos';
  const launcherShadow = launcherHost.attachShadow({ mode: 'open' });
  launcherShadow.adoptedStyleSheets = [stylesheet];
  launcherShadow.innerHTML = `<button type="button" class="launch" aria-haspopup="dialog">${icon('dashboard')}Dashboard</button>`;
  const launcher = launcherShadow.querySelector('button');

  const modalHost = document.createElement('div');
  modalHost.id = MODAL_ID;
  modalHost.dataset.lmUi = 'dashboard-acertos';
  const root = modalHost.attachShadow({ mode: 'open' });
  root.adoptedStyleSheets = [stylesheet];
  root.innerHTML = `
    <dialog aria-labelledby="dash-title" lang="pt-BR">
      <header class="masthead">
        <span class="emblem">${icon('dashboard')}</span>
        <div class="heading"><h1 id="dash-title">Acertos pendentes</h1><p class="subtitle" id="report"></p></div>
        <div class="header-actions">
          <button class="theme-button" id="theme" type="button"></button>
          <button class="icon-button" id="close" type="button" aria-label="Fechar dashboard">${icon('close')}</button>
        </div>
      </header>
      <div class="body" id="body" tabindex="0" role="region" aria-label="Indicadores e distribuidores">
        <div class="toolbar">
          <div class="source"><span class="label">Distribuidor no relatório</span><strong id="source"></strong></div>
          <div class="period">
            <label class="label" for="week">Semana de referência</label>
            <span class="select-wrap">${icon('calendar')}<select class="week-select" id="week"></select>${icon('chevron')}</span>
          </div>
        </div>
        <div class="content">
          <p class="notice" id="notice" role="status" hidden></p>
          <section class="card empty" id="empty" hidden><h2 id="empty-title"></h2><p id="empty-message"></p></section>
          <div class="metrics" id="metrics" aria-label="Indicadores da semana"></div>
          <div class="charts" id="charts">
            <section class="card chart" aria-labelledby="rank-title">
              <div class="card-header">
                <div><h2 id="rank-title">Maiores valores</h2><p>Até 5 distribuidores por indicador</p></div>
                <select class="rank-select" id="rank-by" aria-label="Indicador do ranking">
                  <option value="total">Total cobrança</option><option value="debt">Débitos pendentes</option>
                </select>
              </div>
              <ol class="bar-list" id="ranking"></ol><p class="muted" id="rank-empty" hidden></p>
            </section>
            <section class="card chart" aria-labelledby="notes-title">
              <div class="card-header"><div><h2 id="notes-title">Volume de notas</h2><p>Contagem por coluna do relatório</p></div></div>
              <ul class="bar-list" id="notes"></ul>
            </section>
          </div>
          <section class="card data" id="data" aria-labelledby="data-title">
            <div class="card-header">
              <div><h2 id="data-title">Distribuidores da semana</h2><p>Selecione um distribuidor para ver os detalhes</p></div>
              <label class="search">${icon('search')}<span class="visually-hidden">Buscar na tabela de distribuidores</span><input id="search" type="search" placeholder="Nome, ID ou região"></label>
            </div>
            <div class="table-wrap">
              <table aria-label="Distribuidores da semana selecionada">
                <thead><tr id="table-head"></tr></thead><tbody id="table-body"></tbody>
              </table>
            </div>
            <p class="result-note" id="row-count" role="status"></p>
          </section>
        </div>
      </div>
    </dialog>`;

  const byId = id => root.getElementById(id);
  const dialog = root.querySelector('dialog');
  const weekSelect = byId('week');
  const rankSelect = byId('rank-by');
  const search = byId('search');
  const tableBody = byId('table-body');
  const themeButton = byId('theme');
  const themeKey = 'acertos-semana-tema';
  const snapshots = { signature: '', report: null, week: '', weekOptions: '' };
  let sort = { key: 'total', descending: true };

  function setTheme(theme) {
    const light = theme === 'light';
    const next = light ? 'Tema escuro' : 'Tema claro';
    dialog.dataset.theme = light ? 'light' : 'dark';
    themeButton.setAttribute('aria-label', `Ativar ${next.toLowerCase()}`);
    themeButton.innerHTML = `${icon(light ? 'moon' : 'sun')}<span>${next}</span>`;
  }

  let savedTheme;
  try { savedTheme = localStorage.getItem(themeKey); } catch { /* Armazenamento indisponível. */ }
  setTheme(savedTheme);
  themeButton.addEventListener('click', () => {
    const theme = dialog.dataset.theme === 'light' ? 'dark' : 'light';
    setTheme(theme);
    try { localStorage.setItem(themeKey, theme); } catch { /* O tema segue disponível neste painel. */ }
  });

  function make(tag, className, value) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value != null) node.textContent = value;
    return node;
  }

  function metric(label, value, caption, symbol, tone = '') {
    const card = make('div', tone === 'primary' ? 'metric primary' : 'metric');
    const title = make('div', 'metric-label');
    const symbolBox = make('span', 'metric-icon');
    symbolBox.innerHTML = icon(symbol);
    title.append(symbolBox, make('span', '', label));
    card.dataset.tone = tone;
    card.append(title, make('strong', 'metric-value', value), make('span', 'metric-caption', caption));
    return card;
  }

  function bar(label, value, maximum, formatter, tone) {
    const row = make('li', 'bar-row');
    const title = make('div', 'bar-label');
    const track = make('span', 'track');
    const fill = make('span', 'fill');
    track.setAttribute('aria-hidden', 'true');
    fill.dataset.tone = tone;
    fill.style.width = `${maximum > 0 && value > 0 ? 100 * value / maximum : 0}%`;
    track.append(fill);
    title.append(make('span', '', label), make('strong', '', format(value, formatter)));
    row.append(title, track);
    return row;
  }

  const currentRows = () => snapshots.report?.groups[snapshots.week] ?? [];

  function renderRanking() {
    const key = rankSelect.value;
    const leaders = currentRows().filter(row => row[key] > 0)
      .sort((a, b) => b[key] - a[key] || collator.compare(a.name, b.name)).slice(0, 5);
    const list = byId('ranking');
    list.hidden = !leaders.length;
    list.replaceChildren(...leaders.map(row => bar(row.name, row[key], leaders[0][key], money, 'violet')));
    byId('rank-empty').textContent = 'Sem valores positivos para este indicador.';
    byId('rank-empty').hidden = !!leaders.length;
  }

  function renderDetails(record, key) {
    const row = make('tr');
    const cell = make('td', 'detail-cell');
    const list = make('dl', 'details');
    row.id = `detail-${key}`;
    row.hidden = true;
    cell.colSpan = Object.keys(sortColumns).length;
    for (const { label, key: field, value } of record.details) {
      if (!label || field === 'semana' || field === 'liberarproxsemana') continue;
      const item = make('div');
      item.append(make('dt', '', label), make('dd', '', value || '—'));
      list.append(item);
    }
    cell.append(list);
    row.append(cell);
    return row;
  }

  function renderTable() {
    const rows = currentRows();
    const terms = normalize(search.value).split(' ').filter(Boolean);
    const result = rows.filter(row => {
      const text = normalize(`${row.name} ${row.id} ${row.region}`);
      return terms.every(term => text.includes(term));
    });
    const { key, descending } = sort;
    result.sort((a, b) => {
      if (a[key] == null || b[key] == null) return Number(a[key] == null) - Number(b[key] == null);
      const comparison = key === 'name' ? collator.compare(a.name, b.name) : a[key] - b[key];
      return (descending ? -comparison : comparison) || collator.compare(a.name, b.name);
    });

    for (const heading of byId('table-head').cells) {
      const selected = heading.dataset.column === key;
      if (selected) heading.setAttribute('aria-sort', descending ? 'descending' : 'ascending');
      else heading.removeAttribute('aria-sort');
      heading.querySelector('span').textContent = selected ? (descending ? '↓' : '↑') : '';
    }

    const fragment = document.createDocumentFragment();
    result.forEach((record, index) => {
      const row = make('tr');
      const person = make('button', 'person');
      const name = make('span');
      const cell = make('td');
      const detail = renderDetails(record, index);
      person.type = 'button';
      person.innerHTML = icon('chevron');
      person.setAttribute('aria-expanded', 'false');
      person.setAttribute('aria-controls', detail.id);
      name.append(make('strong', '', record.name), make('small', '', [record.id, record.region].filter(Boolean).join(' · ')));
      person.append(name);
      person.addEventListener('click', () => {
        detail.hidden = !detail.hidden;
        person.setAttribute('aria-expanded', String(!detail.hidden));
      });
      cell.append(person);
      row.append(cell);
      for (const [field, [, formatter]] of Object.entries(sortColumns)) {
        if (!formatter) continue;
        const value = make('td', 'metric-cell', format(record[field], formatter));
        value.dataset.column = field;
        row.append(value);
      }
      fragment.append(row, detail);
    });
    tableBody.replaceChildren(fragment);
    byId('row-count').textContent = !result.length ? 'Nenhum distribuidor encontrado na busca.'
      : `${integer.format(result.length)} de ${integer.format(rows.length)} ${rows.length === 1 ? 'registro' : 'registros'} da semana na página atual do relatório.`;
  }

  for (const [field, [label]] of Object.entries(sortColumns)) {
    const heading = make('th');
    const button = make('button', 'sort', label);
    const arrow = make('span');
    heading.scope = 'col';
    heading.dataset.column = field;
    button.type = 'button';
    arrow.setAttribute('aria-hidden', 'true');
    button.append(arrow);
    button.addEventListener('click', () => {
      sort = { key: field, descending: sort.key === field ? !sort.descending : field !== 'name' };
      renderTable();
    });
    heading.append(button);
    byId('table-head').append(heading);
  }

  function renderWeek(animate = false) {
    const { report, week } = snapshots;
    const rows = currentRows();
    const hasRows = !!rows.length;
    for (const id of ['metrics', 'charts', 'data']) byId(id).hidden = !hasRows;
    byId('empty').hidden = hasRows;
    byId('notice').hidden = !report.unassigned || !hasRows;
    if (report.unassigned && hasRows) {
      byId('notice').textContent = report.unassigned === 1
        ? '1 registro sem semana identificada ficou fora dos totais.'
        : `${integer.format(report.unassigned)} registros sem semana identificada ficaram fora dos totais.`;
    }
    if (!hasRows) {
      byId('empty-title').textContent = report.unassigned ? 'Semana indisponível no relatório' : 'Nenhum acerto para exibir';
      byId('empty-message').textContent = report.unassigned
        ? 'No relatório do APEX, habilite a quebra por Semana ou exiba a coluna Semana.'
        : 'Exiba a tabela de acertos no relatório e confira os filtros para carregar os registros.';
      return;
    }

    const distributorCount = new Set(rows.map(row => row.id)).size;
    byId('metrics').replaceChildren(
      metric('Total cobrança', format(sum(rows, 'total', true), money), `Semana ${week}`, 'wallet', 'primary'),
      metric('Débitos pendentes', format(sum(rows, 'debt', true), money), 'Valor na semana', 'debt', 'amber'),
      metric('Notas em aberto', format(sum(rows, 'open'), integer), 'Notas na semana', 'notes', 'mint'),
      metric('Notas novas', format(sum(rows, 'newNotes'), integer), 'Notas na semana', 'newNotes', 'blue'),
      metric('Distribuidores', integer.format(distributorCount), `${integer.format(rows.length)} ${rows.length === 1 ? 'registro' : 'registros'}`, 'people'),
    );
    const notes = noteMetrics.map(([key, label, tone]) => ({ label, tone, value: sum(rows, key) }));
    const maximum = Math.max(0, ...notes.map(note => note.value ?? 0));
    byId('notes').replaceChildren(...notes.map(note => bar(note.label, note.value, maximum, integer, note.tone)));
    renderRanking();
    renderTable();

    if (animate && !motion.matches) {
      for (const id of ['metrics', 'charts', 'data']) {
        const section = byId(id);
        section.getAnimations().forEach(animation => animation.cancel());
        section.animate([{ opacity: .45, transform: 'translateY(5px)' }, { opacity: 1, transform: 'translateY(0)' }],
          { duration: 235, easing: 'cubic-bezier(.2,.78,.26,1)' });
      }
    }
  }

  function syncReport() {
    const report = readReport(document.getElementById(REGION_ID), document.getElementById(FILTER_ID));
    const signature = JSON.stringify(report);
    if (signature === snapshots.signature) return;
    snapshots.signature = signature;
    snapshots.report = report;
    const weeks = Object.keys(report.groups).sort((a, b) => weekOrder(b) - weekOrder(a));
    const optionsKey = weeks.join('|');
    if (!weeks.includes(snapshots.week)) snapshots.week = weeks[0] ?? '';
    if (weekSelect.options.length === 0 || snapshots.weekOptions !== optionsKey) {
      weekSelect.replaceChildren(...(weeks.length ? weeks.map(week => new Option(week, week)) : [new Option('Indisponível', '')]));
      snapshots.weekOptions = optionsKey;
    }
    weekSelect.value = snapshots.week;
    weekSelect.disabled = !weeks.length;
    byId('source').textContent = report.distributor;
    byId('report').textContent = [report.report || 'Acertos Distribuidores', report.range ? `Linhas ${report.range}` : 'Página atual do relatório'].join(' · ');
    renderWeek();
  }

  function closeDashboard() {
    if (!dialog.open || dialog.hasAttribute('data-closing')) return;
    if (motion.matches) {
      dialog.close();
      return;
    }
    dialog.dataset.closing = '';
    setTimeout(() => {
      dialog.close();
      delete dialog.dataset.closing;
    }, 170);
  }

  launcher.addEventListener('click', () => {
    if (dialog.open) return;
    if (!modalHost.isConnected) document.body.append(modalHost);
    syncReport();
    dialog.showModal();
    byId('body').scrollTop = 0;
    (weekSelect.disabled ? byId('close') : weekSelect).focus({ preventScroll: true });
  });
  byId('close').addEventListener('click', closeDashboard);
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    closeDashboard();
  });
  dialog.addEventListener('close', () => launcher.focus({ preventScroll: true }));
  let backdropPress = false;
  dialog.addEventListener('pointerdown', event => { backdropPress = event.target === dialog; });
  dialog.addEventListener('click', event => {
    if (event.target === dialog && backdropPress) closeDashboard();
    backdropPress = false;
  });

  weekSelect.addEventListener('change', () => {
    if (!Object.hasOwn(snapshots.report.groups, weekSelect.value)) return;
    snapshots.week = weekSelect.value;
    byId('body').scrollTop = 0;
    renderWeek(true);
  });
  rankSelect.addEventListener('change', renderRanking);
  search.addEventListener('input', renderTable);

  let mountedFilter = null;
  function needsMount(filter) {
    return Boolean(filter && (!launcherHost.isConnected || mountedFilter !== filter ||
      launcherHost.parentElement !== filter.parentElement));
  }
  function mountLauncher() {
    const filter = document.getElementById(FILTER_ID);
    // Não disputar a posição imediatamente após o filtro com outros módulos.
    if (needsMount(filter)) {
      filter.after(launcherHost);
      mountedFilter = filter;
    }
  }

  let pendingRefresh;
  function scheduleRefresh() {
    if (pendingRefresh) return;
    pendingRefresh = setTimeout(() => {
      pendingRefresh = undefined;
      mountLauncher();
      if (dialog.open) syncReport();
    }, 90);
  }

  document.documentElement.dataset.centralDashboardAcertos = '1';
  mountLauncher();
  document.addEventListener('change', event => {
    if (event.target.id === FILTER_ID) scheduleRefresh();
  });
  // APEX pode substituir a tabela, a paginação e os filtros por AJAX.
  new MutationObserver(records => {
    const region = document.getElementById(REGION_ID);
    const filter = document.getElementById(FILTER_ID);
    if (needsMount(filter) ||
        (dialog.open && records.some(({ target }) => {
          const element = target.nodeType === Node.ELEMENT_NODE ? target : target.parentElement;
          if (element?.closest('[data-lm-ui], #central-github-interface')) return false;
          return !region || region.contains(target) || target.contains(region) || filter?.contains(target);
        }))) {
      scheduleRefresh();
    }
  }).observe(document.body, {
    childList: true, subtree: true, characterData: true, attributes: true,
    attributeFilter: ['aria-busy', 'aria-hidden', 'class', 'hidden', 'selected', 'style'],
  });
})();
