// @central-id romance-acertos-pendentes-ferramentas-tabela
// @central-name Romance | Acertos Pendentes - Ferramentas da tabela
// @central-version 6.0.1
// @central-match https://sistema.romancemoda.com.br/apex/*
// @central-enabled true

// Módulo Central GitHub: enviar para scripts/ do repositório.
// Não instalar separadamente no Tampermonkey.

(function () {
    'use strict';

    const TABLE_SELECTOR = 'table.a-IRR-table';
    const STYLE_ID = 'tm-weekly-tools-style-v5';
    const PANEL_ID = 'tm-weekly-tools-panel';
    const BUTTON_ID = 'tm-weekly-tools-button';
    const TOAST_CLASS = 'tm-weekly-tools-toast';
    const TRANSFER_BUTTON_ID = 'tm-send-40-days-button';
    const TRANSFER_MODAL_ID = 'tm-send-40-days-modal';
    const FORTY_DAYS_COLUMN_KEY = 'system::feitas-a-40-dias';
    const FORTY_DAYS_STORAGE_KEY = `tm-feitas-a-40-dias:${location.origin}`;
    const ACERTOS_PAGE_ID = '74';
    const PENDENTES_PAGE_ID = '183';

    // Convivência com o script "Romance → Acompanhamento de Notas".
    // Ele avisa por eventos no document antes e depois de ler a tabela;
    // durante a leitura este script devolve a tabela ao original e fica parado.
    const CAPTURE_START_EVENT = 'lm:captura:inicio';
    const CAPTURE_END_EVENT = 'lm:captura:fim';
    const CAPTURE_FAILSAFE_MS = 15000;
    const FOREIGN_UI_SELECTOR = '[data-lm-ui], [id^="lm-integrador-"], #central-github-interface';
    let pausedForCapture = false;
    let captureFailsafeTimer = null;

    const ICON_TABLE =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
        'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M3 9.5h18M9 9.5V20M15 9.5V20"/></svg>';
    const ICON_UPLOAD =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
        'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<path d="M12 15V4M7.5 8.5 12 4l4.5 4.5"/><path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/></svg>';

    // O Mestre carrega os módulos por domínio; restringir às páginas corretas.
    const urlPage = (new URL(location.href).searchParams.get('p') || '').split(':');
    const appId = document.getElementById('pFlowId')?.value || urlPage[0];
    const PAGE_ID =
        document.querySelector('#pFlowStepId')?.value ||
        document.body?.className.match(/\bpage-(\d+)\b/)?.[1] ||
        (urlPage[0] === '2001' ? urlPage[1] : '');

    if (location.origin !== 'https://sistema.romancemoda.com.br') return;
    if (appId && appId !== '2001') return;
    if (![ACERTOS_PAGE_ID, PENDENTES_PAGE_ID].includes(String(PAGE_ID))) return;

    const moduleRoot = document.documentElement;
    if (moduleRoot.dataset.centralFerramentasTabela || moduleRoot.dataset.lmFerramentas) return;
    moduleRoot.dataset.centralFerramentasTabela = '1';

    const STORAGE_PREFIX = `${location.origin}:${PAGE_ID}`;
    const HIDDEN_STORAGE_KEY = `tm-weekly-hidden-columns:${STORAGE_PREFIX}`;
    const CALCULATED_STORAGE_KEY = `tm-weekly-calculated-columns:${STORAGE_PREFIX}`;
    const TOTALS_STORAGE_KEY = `tm-weekly-total-columns:${STORAGE_PREFIX}`;
    const SYNC_STORAGE_KEY = `tm-sync-state:${STORAGE_PREFIX}`;

    const collator = new Intl.Collator('pt-BR', {
        sensitivity: 'base',
        numeric: true
    });

    let initializationTimer = null;
    let rebuilding = false;
    let observer = null;
    let hiddenColumns = loadJsonSet(HIDDEN_STORAGE_KEY);
    let calculatedColumns = loadCalculatedColumns();
    let totalColumns = loadJsonSet(TOTALS_STORAGE_KEY);
    let syncState = loadJsonSet(SYNC_STORAGE_KEY);
    let editingCalculatedId = null;

    function cleanText(value) {
        return String(value ?? '')
            .replace(/\u00A0/g, ' ')
            .replace(/[\u200B-\u200D\uFEFF]/g, '')
            .replace(/\s+/g, ' ')
            .trim();
    }

    function normalizeText(value) {
        return cleanText(value)
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLocaleLowerCase('pt-BR');
    }

    function escapeHtml(value) {
        return String(value ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    function loadJsonSet(key) {
        try {
            const saved = JSON.parse(localStorage.getItem(key) || '[]');
            return new Set(Array.isArray(saved) ? saved : []);
        } catch (error) {
            console.warn('[TM Tabela] Não foi possível ler as configurações.', error);
            return new Set();
        }
    }

    function normalizeDistributorName(value) {
        return normalizeText(value)
            .replace(/[^a-z0-9]+/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
    }

    function normalizeWeekKey(value) {
        const match = cleanText(value).match(/(\d{1,2})\s*\/\s*(\d{4})/);
        if (!match) return '';

        const week = String(Number(match[1])).padStart(2, '0');
        return `${week}/${match[2]}`;
    }

    function loadFortyDaysStore() {
        try {
            const parsed = JSON.parse(
                localStorage.getItem(FORTY_DAYS_STORAGE_KEY) || '{}'
            );

            return {
                version: 1,
                weeks:
                    parsed &&
                    typeof parsed === 'object' &&
                    parsed.weeks &&
                    typeof parsed.weeks === 'object'
                        ? parsed.weeks
                        : {}
            };
        } catch (error) {
            console.warn(
                '[TM 40 dias] Não foi possível ler os dados enviados.',
                error
            );

            return {
                version: 1,
                weeks: {}
            };
        }
    }

    function saveFortyDaysWeek(targetWeek, sourceWeek, records) {
        const normalizedTarget = normalizeWeekKey(targetWeek);
        const normalizedSource = normalizeWeekKey(sourceWeek);

        if (!normalizedTarget) {
            throw new Error('Semana de destino inválida.');
        }

        const store = loadFortyDaysStore();

        store.weeks[normalizedTarget] = {
            targetWeek: normalizedTarget,
            sourceWeek: normalizedSource || cleanText(sourceWeek),
            sentAt: new Date().toISOString(),
            records: records.map(record => ({
                distributorId: cleanText(record.distributorId || ''),
                distributorName: cleanText(record.distributorName || ''),
                normalizedName:
                    normalizeDistributorName(
                        record.normalizedName || record.distributorName
                    ),
                value: Number(record.value) || 0
            }))
        };

        localStorage.setItem(
            FORTY_DAYS_STORAGE_KEY,
            JSON.stringify(store)
        );

        return store.weeks[normalizedTarget];
    }

    function getFortyDaysWeekData(weekKey) {
        const normalized = normalizeWeekKey(weekKey);
        if (!normalized) return null;

        return loadFortyDaysStore().weeks[normalized] || null;
    }

    function formatTransferDate(value) {
        if (!value) return '';

        const date = new Date(value);
        if (Number.isNaN(date.getTime())) return '';

        return new Intl.DateTimeFormat('pt-BR', {
            dateStyle: 'short',
            timeStyle: 'short'
        }).format(date);
    }

    function saveHiddenColumns() {
        try {
            localStorage.setItem(
                HIDDEN_STORAGE_KEY,
                JSON.stringify(Array.from(hiddenColumns))
            );
        } catch (error) {
            console.warn('[TM Tabela] Não foi possível salvar as colunas ocultas.', error);
        }
    }

    function saveTotalColumns() {
        try {
            localStorage.setItem(
                TOTALS_STORAGE_KEY,
                JSON.stringify(Array.from(totalColumns))
            );
        } catch (error) {
            console.warn(
                '[TM Tabela] Não foi possível salvar as colunas dos totais.',
                error
            );
        }
    }

    function saveSyncState() {
        try {
            localStorage.setItem(
                SYNC_STORAGE_KEY,
                JSON.stringify(Array.from(syncState))
            );
        } catch (error) {
            console.warn('[TM Tabela] Não foi possível salvar o status de sync.', error);
        }
    }

    function loadCalculatedColumns() {
        try {
            const saved = JSON.parse(
                localStorage.getItem(CALCULATED_STORAGE_KEY) || '[]'
            );

            if (!Array.isArray(saved)) return [];

            return saved
                .filter(item => item && item.id && item.title && item.operation)
                .map(item => sanitizeCalculatedConfig(item));
        } catch (error) {
            console.warn('[TM Tabela] Não foi possível ler as colunas calculadas.', error);
            return [];
        }
    }

    function saveCalculatedColumns() {
        try {
            localStorage.setItem(
                CALCULATED_STORAGE_KEY,
                JSON.stringify(calculatedColumns)
            );
        } catch (error) {
            console.warn('[TM Tabela] Não foi possível salvar as colunas calculadas.', error);
        }
    }

    function createId() {
        if (window.crypto?.randomUUID) {
            return window.crypto.randomUUID();
        }

        return `calc-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    }

    function calculatedKey(id) {
        return `calc::${id}`;
    }

    function sanitizeCalculatedConfig(config) {
        const operation = ['sum', 'average', 'division', 'percentage'].includes(
            config.operation
        ) ? config.operation : 'sum';

        const format = ['number', 'currency', 'percent'].includes(config.format)
            ? config.format
            : operation === 'percentage'
                ? 'percent'
                : 'number';

        return {
            id: String(config.id || createId()),
            title: cleanText(config.title || 'Nova coluna'),
            subtitle: cleanText(config.subtitle || ''),
            insertAfterKey: String(config.insertAfterKey || ''),
            operation,
            sourceKeys: Array.isArray(config.sourceKeys)
                ? config.sourceKeys.map(String)
                : [],
            numeratorKey: String(config.numeratorKey || ''),
            denominatorKey: String(config.denominatorKey || ''),
            format,
            decimals: Math.min(4, Math.max(0, Number(config.decimals) || 0))
        };
    }

    function getHeaderText(header) {
        if (!header) return '';

        const titleElement = header.querySelector('.tm-calculated-title');
        if (titleElement) return cleanText(titleElement.textContent);

        const preferred = header.querySelector(
            '.a-IRR-headerLabel, .a-IRR-headerLink'
        );

        if (preferred) return cleanText(preferred.textContent);

        const clone = header.cloneNode(true);
        clone.querySelectorAll(
            '.tm-week-sort-icon, .tm-calculated-subtitle'
        ).forEach(element => element.remove());

        return cleanText(clone.textContent);
    }

    function originalColumnKey(header, originalIndex) {
        if (header.dataset.tmColumnKey) return header.dataset.tmColumnKey;

        const label = normalizeText(getHeaderText(header)) ||
            `coluna-${originalIndex + 1}`;
        // Mantém o mesmo formato da versão anterior para preservar as colunas ocultas.
        const key = `${originalIndex}::${label}`;

        header.dataset.tmColumnKey = key;
        header.dataset.tmColumnType = 'original';
        return key;
    }

    function isWeekGroupRow(row) {
        if (!row || !row.cells || row.cells.length !== 1) return false;

        const cell = row.cells[0];

        return (
            cell.tagName === 'TH' &&
            (
                cell.classList.contains('a-IRR-header--group') ||
                cell.getAttribute('scope') === 'colgroup'
            ) &&
            /^semana\s*:/i.test(cleanText(cell.textContent))
        );
    }

    function isColumnHeaderRow(row) {
        if (!row || !row.cells || row.cells.length < 2) return false;
        return Array.from(row.cells).every(cell => cell.tagName === 'TH');
    }

    function isWeeklyTotalRow(row) {
        return Boolean(
            row &&
            (
                row.dataset?.tmWeeklyTotalRow === '1' ||
                row.classList?.contains('tm-weekly-total-row')
            )
        );
    }

    function isDataRow(row) {
        if (
            !row ||
            !row.cells ||
            !row.cells.length ||
            isWeeklyTotalRow(row)
        ) {
            return false;
        }

        return Array.from(row.cells).some(cell => cell.tagName === 'TD');
    }

    function getWeekLabel(headerRow) {
        let row = headerRow.previousElementSibling;

        while (row) {
            if (isWeekGroupRow(row)) {
                return cleanText(row.cells[0].textContent);
            }
            row = row.previousElementSibling;
        }

        return 'Semana';
    }

    function collectDataRows(headerRow) {
        const rows = [];
        let row = headerRow.nextElementSibling;

        while (row && !isWeekGroupRow(row)) {
            if (isDataRow(row)) rows.push(row);
            row = row.nextElementSibling;
        }

        return rows;
    }

    function findNextWeekRow(headerRow) {
        let row = headerRow.nextElementSibling;

        while (row) {
            if (isWeekGroupRow(row)) return row;
            row = row.nextElementSibling;
        }

        return null;
    }

    function findWeeklyTotalRow(headerRow) {
        let row = headerRow.nextElementSibling;

        while (row && !isWeekGroupRow(row)) {
            if (isWeeklyTotalRow(row)) return row;
            row = row.nextElementSibling;
        }

        return null;
    }

    function findDataRowsEndAnchor(headerRow) {
        return findWeeklyTotalRow(headerRow) || findNextWeekRow(headerRow);
    }

    function getWeeklySections(table) {
        const rows = Array.from(table.rows);
        const sections = [];

        rows.forEach((row, index) => {
            if (!isWeekGroupRow(row)) return;

            const headerRow = rows[index + 1];

            if (isColumnHeaderRow(headerRow)) {
                sections.push({
                    groupRow: row,
                    headerRow,
                    dataRows: collectDataRows(headerRow),
                    totalRow: findWeeklyTotalRow(headerRow)
                });
            }
        });

        return sections;
    }

    function removeWeeklyTotalRows(table) {
        table.querySelectorAll('.tm-weekly-total-row').forEach(
            row => row.remove()
        );
    }

    function updateCellTooltip(cell, headerText) {
        if (!cell || !headerText) return;

        const cleanHeader = cleanText(headerText);
        if (!cleanHeader) return;

        const currentTitle = cleanText(cell.title || '');
        const savedDetail = cleanText(cell.dataset.tmTooltipDetail || '');

        if (
            !savedDetail &&
            currentTitle &&
            currentTitle !== cleanHeader
        ) {
            cell.dataset.tmTooltipDetail = currentTitle;
        }

        const detail = cleanText(cell.dataset.tmTooltipDetail || '');

        cell.dataset.tmColumnTooltip = cleanHeader;
        cell.title = detail
            ? `${cleanHeader}
${detail}`
            : cleanHeader;
    }

    function applyColumnTooltips(table) {
        const sections = getWeeklySections(table);

        sections.forEach(section => {
            const headerMap = new Map();

            Array.from(section.headerRow.cells).forEach(header => {
                const key = header.dataset.tmColumnKey;
                if (!key) return;
                headerMap.set(key, getHeaderText(header));
            });

            section.dataRows.forEach(row => {
                Array.from(row.cells).forEach(cell => {
                    const key = cell.dataset.tmColumnKey;
                    if (!key) return;
                    updateCellTooltip(cell, headerMap.get(key));
                });
            });

            if (section.totalRow) {
                Array.from(section.totalRow.cells).forEach(cell => {
                    const key = cell.dataset.tmColumnKey;
                    if (!key) return;
                    updateCellTooltip(cell, headerMap.get(key));
                });
            }
        });
    }

    function removeFortyDaysCells(table) {
        table
            .querySelectorAll('[data-tm-column-type="forty-days"]')
            .forEach(element => element.remove());
    }

    function getSectionColumnKey(section, predicate) {
        const header = Array.from(section.headerRow.cells).find(cell => {
            return predicate(
                normalizeText(getHeaderText(cell)),
                cell
            );
        });

        return header?.dataset.tmColumnKey || '';
    }

    function getDestinationWeekKey(section) {
        return normalizeWeekKey(getWeekLabel(section.headerRow));
    }

    function buildFortyDaysIndexes(weekData) {
        const byId = new Map();
        const byName = new Map();

        (weekData?.records || []).forEach(record => {
            const id = cleanText(record.distributorId || '');
            const name = normalizeDistributorName(
                record.normalizedName || record.distributorName || ''
            );

            if (id) byId.set(id, record);
            if (name) byName.set(name, record);
        });

        return { byId, byName };
    }

    function formatFortyDaysValue(value) {
        if (!Number.isFinite(value)) return '—';

        return new Intl.NumberFormat('pt-BR', {
            minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
            maximumFractionDigits: Number.isInteger(value) ? 0 : 2
        }).format(value);
    }

    function createFortyDaysHeader(referenceHeader, anchorKey) {
        const header = document.createElement('th');

        header.className =
            referenceHeader?.className ||
            'a-IRR-header u-tC';

        header.classList.add('tm-forty-days-header');
        header.setAttribute('scope', 'col');
        header.dataset.tmColumnType = 'forty-days';
        header.dataset.tmColumnKey = FORTY_DAYS_COLUMN_KEY;
        header.dataset.tmInsertBeforeKey = anchorKey;

        const label = document.createElement('span');
        label.className =
            'a-IRR-headerLabel tm-forty-days-header-label';
        label.textContent = 'Feitas a 40 dias';

        header.appendChild(label);
        return header;
    }

    function createFortyDaysCell(
        referenceCell,
        record,
        weekData,
        destinationWeek
    ) {
        const cell = document.createElement('td');

        cell.className = referenceCell?.className || 'u-tC';
        cell.classList.remove('u-tL', 'u-tR');
        cell.classList.add('u-tC', 'tm-forty-days-cell');

        cell.dataset.tmColumnType = 'forty-days';
        cell.dataset.tmColumnKey = FORTY_DAYS_COLUMN_KEY;

        if (record && Number.isFinite(Number(record.value))) {
            const value = Number(record.value);

            cell.textContent = formatFortyDaysValue(value);
            cell.dataset.tmNumericValue = String(value);

            const source = weekData?.sourceWeek
                ? `Origem: Acertos ${weekData.sourceWeek}.`
                : 'Origem: página Acertos.';

            const sentAt = formatTransferDate(weekData?.sentAt);

            cell.dataset.tmTooltipDetail =
                `${source}` +
                (sentAt ? ` Enviado em ${sentAt}.` : '');
        } else {
            cell.textContent = '—';

            cell.dataset.tmTooltipDetail = weekData
                ? `Não foi encontrada correspondência para este distribuidor nos dados enviados para ${destinationWeek}.`
                : `Nenhum dado foi enviado para a semana ${destinationWeek}.`;
        }

        return cell;
    }

    function insertFortyDaysColumn(section) {
        const anchorKey =
            getSectionColumnKey(
                section,
                label => label === 'notas novas'
            ) ||
            getSectionColumnKey(
                section,
                label => label.includes('notas novas')
            );

        if (!anchorKey) return;

        const anchorHeader = findCellByKey(
            section.headerRow,
            anchorKey
        );

        if (!anchorHeader) return;

        const distributorKey = getSectionColumnKey(
            section,
            label => label === 'distribuidor'
        );

        const distributorIdKey = getSectionColumnKey(
            section,
            label =>
                label.includes('id') &&
                label.includes('distribuidor')
        );

        const destinationWeek = getDestinationWeekKey(section);
        const weekData = getFortyDaysWeekData(destinationWeek);
        const indexes = buildFortyDaysIndexes(weekData);

        const header = createFortyDaysHeader(
            anchorHeader,
            anchorKey
        );

        section.headerRow.insertBefore(
            header,
            anchorHeader
        );

        section.dataRows.forEach(row => {
            const distributorName = distributorKey
                ? cleanText(
                    findCellByKey(row, distributorKey)?.innerText ||
                    findCellByKey(row, distributorKey)?.textContent ||
                    ''
                )
                : '';

            const distributorId = distributorIdKey
                ? cleanText(
                    findCellByKey(row, distributorIdKey)?.innerText ||
                    findCellByKey(row, distributorIdKey)?.textContent ||
                    ''
                )
                : '';

            const record =
                (distributorId &&
                    indexes.byId.get(distributorId)) ||
                indexes.byName.get(
                    normalizeDistributorName(distributorName)
                ) ||
                null;

            const anchorCell = findCellByKey(row, anchorKey);

            const cell = createFortyDaysCell(
                anchorCell,
                record,
                weekData,
                destinationWeek
            );

            if (anchorCell) {
                row.insertBefore(cell, anchorCell);
            } else {
                row.appendChild(cell);
            }
        });
    }

    function removeCalculatedCells(table) {
        table.querySelectorAll('[data-tm-column-type="calculated"]').forEach(
            element => element.remove()
        );
    }

    function assignOriginalColumnMetadata(section) {
        const originalHeaders = Array.from(section.headerRow.cells).filter(
            header =>
                !header.dataset.tmColumnType ||
                header.dataset.tmColumnType === 'original'
        );

        originalHeaders.forEach((header, originalIndex) => {
            const key = originalColumnKey(header, originalIndex);
            header.dataset.tmColumnKey = key;
            header.dataset.tmColumnType = 'original';

            section.dataRows.forEach(row => {
                const originalCells = Array.from(row.cells).filter(
                    cell => cell.dataset.tmColumnType !== 'calculated'
                );
                const cell = originalCells[originalIndex];

                if (cell) {
                    cell.dataset.tmColumnKey = key;
                    cell.dataset.tmColumnType = 'original';
                }
            });
        });
    }

    function findCellByKey(row, key) {
        return Array.from(row.cells).find(
            cell => cell.dataset.tmColumnKey === key
        ) || null;
    }

    function insertCellAfter(row, cell, anchorKey) {
        const anchor = findCellByKey(row, anchorKey);

        if (anchor?.nextSibling) {
            row.insertBefore(cell, anchor.nextSibling);
        } else if (anchor) {
            row.appendChild(cell);
        } else {
            row.appendChild(cell);
        }
    }

    function parseDate(text) {
        const match = cleanText(text).match(
            /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/
        );

        if (!match) return null;

        let year = Number(match[3]);
        if (year < 100) year += 2000;

        const month = Number(match[2]);
        const day = Number(match[1]);
        const hour = Number(match[4] || 0);
        const minute = Number(match[5] || 0);
        const second = Number(match[6] || 0);
        const date = new Date(year, month - 1, day, hour, minute, second);

        if (
            date.getFullYear() !== year ||
            date.getMonth() !== month - 1 ||
            date.getDate() !== day
        ) {
            return null;
        }

        return date.getTime();
    }

    function parseBrazilianNumber(text) {
        let value = cleanText(text);

        if (!value) return null;

        let negativeByParentheses = false;

        if (/^\(.*\)$/.test(value)) {
            negativeByParentheses = true;
            value = value.slice(1, -1);
        }

        value = value
            .replace(/^R\$\s*/i, '')
            .replace(/\s*%$/, '')
            .replace(/\s/g, '');

        const validBrazilianNumber =
            /^[+-]?(?:(?:\d{1,3}(?:\.\d{3})+)|\d+)(?:,\d+)?$/;

        if (!validBrazilianNumber.test(value)) return null;

        const number = Number(value.replace(/\./g, '').replace(',', '.'));

        if (!Number.isFinite(number)) return null;
        return negativeByParentheses ? -number : number;
    }

    function numericValueFromCell(cell) {
        if (!cell) return null;

        if (cell.dataset.tmNumericValue !== undefined) {
            const value = Number(cell.dataset.tmNumericValue);
            return Number.isFinite(value) ? value : null;
        }

        const field = cell.querySelector('input, select, textarea');
        const rawValue = field?.value || cell.innerText || cell.textContent || '';
        return parseBrazilianNumber(rawValue);
    }

    function readRowNumericValue(row, columnKey) {
        return numericValueFromCell(findCellByKey(row, columnKey));
    }

    function calculateRowValue(row, config) {
        if (config.operation === 'sum') {
            const values = config.sourceKeys
                .map(key => readRowNumericValue(row, key))
                .filter(value => value !== null);

            if (!values.length) return null;
            return values.reduce((total, value) => total + value, 0);
        }

        if (config.operation === 'average') {
            const values = config.sourceKeys
                .map(key => readRowNumericValue(row, key))
                .filter(value => value !== null);

            if (!values.length) return null;
            return values.reduce((total, value) => total + value, 0) / values.length;
        }

        const numerator = readRowNumericValue(row, config.numeratorKey);
        const denominator = readRowNumericValue(row, config.denominatorKey);

        if (numerator === null || denominator === null || denominator === 0) {
            return null;
        }

        const division = numerator / denominator;
        return config.operation === 'percentage' ? division * 100 : division;
    }

    function formatCalculatedValue(value, config) {
        if (value === null || !Number.isFinite(value)) return '—';

        const options = {
            minimumFractionDigits: config.decimals,
            maximumFractionDigits: config.decimals
        };

        if (config.format === 'currency') {
            return new Intl.NumberFormat('pt-BR', {
                style: 'currency',
                currency: 'BRL',
                ...options
            }).format(value);
        }

        const formatted = new Intl.NumberFormat('pt-BR', options).format(value);
        return config.format === 'percent' ? `${formatted}%` : formatted;
    }

    function decimalsFromDisplayedText(text) {
        const normalized = cleanText(text)
            .replace(/^R\$\s*/i, '')
            .replace(/\s*%$/, '');

        const match = normalized.match(/,(\d+)$/);
        return match ? Math.min(4, match[1].length) : 0;
    }

    function inferWeeklyTotalFormat(section, columnKey) {
        const calculatedId = columnKey.startsWith('calc::')
            ? columnKey.slice('calc::'.length)
            : '';

        const calculatedConfig = calculatedColumns.find(
            item => item.id === calculatedId
        );

        if (calculatedConfig) {
            return {
                format: calculatedConfig.format,
                decimals: calculatedConfig.decimals
            };
        }

        const samples = section.dataRows
            .map(row => findCellByKey(row, columnKey))
            .filter(Boolean)
            .map(cell => cleanText(
                cell.querySelector('input, select, textarea')?.value ||
                cell.innerText ||
                cell.textContent ||
                ''
            ))
            .filter(text => parseBrazilianNumber(text) !== null);

        const header = Array.from(section.headerRow.cells).find(
            cell => cell.dataset.tmColumnKey === columnKey
        );
        const headerLabel = normalizeText(getHeaderText(header));

        const format = samples.some(text => /^R\$\s*/i.test(text))
            ? 'currency'
            : (
                samples.some(text => /%\s*$/.test(text)) ||
                /(^|[\s.])perc([.\s]|$)|percentual|%/.test(headerLabel)
            )
                ? 'percent'
                : 'number';

        const decimals = samples.length
            ? Math.max(...samples.map(decimalsFromDisplayedText))
            : 2;

        return {
            format,
            decimals: Math.min(4, Math.max(0, decimals))
        };
    }

    function formatWeeklyTotal(value, formatConfig) {
        if (value === null || !Number.isFinite(value)) return '—';

        const options = {
            minimumFractionDigits: formatConfig.decimals,
            maximumFractionDigits: formatConfig.decimals
        };

        if (formatConfig.format === 'currency') {
            return new Intl.NumberFormat('pt-BR', {
                style: 'currency',
                currency: 'BRL',
                ...options
            }).format(value);
        }

        const formatted = new Intl.NumberFormat('pt-BR', options).format(value);
        return formatConfig.format === 'percent'
            ? `${formatted}%`
            : formatted;
    }

    function cleanupTotalColumnKeys() {
        const validKeys = new Set(
            getAllColumnDefinitions().map(column => column.key)
        );

        let changed = false;

        Array.from(totalColumns).forEach(key => {
            if (!validKeys.has(key)) {
                totalColumns.delete(key);
                changed = true;
            }
        });

        if (changed) saveTotalColumns();
    }

    function chooseWeeklyTotalLabelKey(section, selectedKeys) {
        const headers = Array.from(section.headerRow.cells);
        const visibleHeaders = headers.filter(header => {
            const key = header.dataset.tmColumnKey;
            return key && !hiddenColumns.has(key);
        });

        const unselectedVisible = visibleHeaders.filter(
            header => !selectedKeys.has(header.dataset.tmColumnKey)
        );

        const preferred = unselectedVisible.find(header => {
            const label = normalizeText(getHeaderText(header));
            return label === 'distribuidor' ||
                (
                    label.includes('distribuidor') &&
                    !label.includes('id')
                );
        });

        return (
            preferred ||
            unselectedVisible[0] ||
            visibleHeaders[0] ||
            headers[0] ||
            null
        )?.dataset.tmColumnKey || '';
    }

    function createWeeklyTotalRow(section) {
        const headers = Array.from(section.headerRow.cells);
        const availableKeys = new Set(
            headers.map(header => header.dataset.tmColumnKey).filter(Boolean)
        );

        const selectedKeys = new Set(
            Array.from(totalColumns).filter(key => availableKeys.has(key))
        );

        if (!selectedKeys.size) return null;

        const row = document.createElement('tr');
        row.className = 'tm-weekly-total-row';
        row.dataset.tmWeeklyTotalRow = '1';
        row.setAttribute(
            'aria-label',
            `Totais de ${getWeekLabel(section.headerRow)}`
        );

        const labelKey = chooseWeeklyTotalLabelKey(section, selectedKeys);
        const firstDataRow = section.dataRows[0] || null;

        headers.forEach(header => {
            const columnKey = header.dataset.tmColumnKey || '';
            const referenceCell = firstDataRow
                ? findCellByKey(firstDataRow, columnKey)
                : null;

            const cell = document.createElement('td');
            cell.className = referenceCell?.className || '';
            cell.classList.add('tm-weekly-total-cell');
            cell.dataset.tmColumnKey = columnKey;
            cell.dataset.tmColumnType =
                header.dataset.tmColumnType || 'original';

            if (columnKey === labelKey) {
                const label = document.createElement('span');
                label.className = 'tm-weekly-total-label';
                label.textContent = 'TOTAL DA SEMANA';
                cell.appendChild(label);
            }

            if (selectedKeys.has(columnKey)) {
                const values = section.dataRows
                    .map(dataRow => readRowNumericValue(dataRow, columnKey))
                    .filter(value => value !== null);

                const total = values.length
                    ? values.reduce((sum, value) => sum + value, 0)
                    : null;

                const valueElement = document.createElement('span');
                valueElement.className = 'tm-weekly-total-value';
                valueElement.textContent = formatWeeklyTotal(
                    total,
                    inferWeeklyTotalFormat(section, columnKey)
                );

                cell.appendChild(valueElement);

                if (total !== null && Number.isFinite(total)) {
                    cell.dataset.tmNumericValue = String(total);
                }

                const columnName = getHeaderText(header) || 'Coluna';
                cell.title = values.length
                    ? `${columnName}: soma de ${values.length} registro(s)`
                    : `${columnName}: nenhum valor numérico encontrado`;
            }

            row.appendChild(cell);
        });

        return row;
    }

    function insertWeeklyTotalRow(section) {
        const row = createWeeklyTotalRow(section);
        if (!row) return;

        const parent = section.headerRow.parentNode;
        parent.insertBefore(row, findNextWeekRow(section.headerRow));
    }

    function createCalculatedHeader(referenceHeader, config) {
        const header = document.createElement('th');
        header.className = referenceHeader?.className || 'a-IRR-header';
        header.classList.add('tm-calculated-header');
        header.setAttribute('scope', 'col');
        header.dataset.tmColumnType = 'calculated';
        header.dataset.tmColumnKey = calculatedKey(config.id);
        header.dataset.tmCalculatedId = config.id;

        const content = document.createElement('span');
        content.className = 'tm-calculated-header-content';

        const title = document.createElement('span');
        title.className = 'tm-calculated-title';
        title.textContent = config.title;
        content.appendChild(title);

        if (config.subtitle) {
            const subtitle = document.createElement('small');
            subtitle.className = 'tm-calculated-subtitle';
            subtitle.textContent = config.subtitle;
            content.appendChild(subtitle);
        }

        header.appendChild(content);
        return header;
    }

    function createCalculatedDataCell(referenceCell, row, config) {
        const cell = document.createElement('td');
        cell.className = referenceCell?.className || '';
        cell.classList.add('tm-calculated-cell');
        cell.dataset.tmColumnType = 'calculated';
        cell.dataset.tmColumnKey = calculatedKey(config.id);
        cell.dataset.tmCalculatedId = config.id;

        const value = calculateRowValue(row, config);
        cell.textContent = formatCalculatedValue(value, config);

        if (value !== null && Number.isFinite(value)) {
            cell.dataset.tmNumericValue = String(value);
        }

        cell.title = buildFormulaDescription(config);
        return cell;
    }

    function buildFormulaDescription(config) {
        const definitions = getAllColumnDefinitions();
        const labels = new Map(definitions.map(item => [item.key, item.label]));

        if (config.operation === 'sum' || config.operation === 'average') {
            const operation = config.operation === 'sum' ? 'Soma' : 'Média';
            const selected = config.sourceKeys
                .map(key => labels.get(key) || key)
                .join(' + ');
            return `${operation}: ${selected}`;
        }

        const numerator = labels.get(config.numeratorKey) || config.numeratorKey;
        const denominator = labels.get(config.denominatorKey) || config.denominatorKey;

        return config.operation === 'percentage'
            ? `Percentual: ${numerator} ÷ ${denominator} × 100`
            : `Divisão: ${numerator} ÷ ${denominator}`;
    }

    function insertCalculatedColumns(section) {
        const insertionTailByAnchor = new Map();

        calculatedColumns.forEach(config => {
            const effectiveAnchorKey =
                insertionTailByAnchor.get(config.insertAfterKey) ||
                config.insertAfterKey;

            const anchorHeader = findCellByKey(
                section.headerRow,
                effectiveAnchorKey
            );
            const referenceHeader = anchorHeader ||
                section.headerRow.cells[section.headerRow.cells.length - 1];
            const header = createCalculatedHeader(referenceHeader, config);

            insertCellAfter(
                section.headerRow,
                header,
                effectiveAnchorKey
            );

            section.dataRows.forEach(row => {
                const anchorCell = findCellByKey(row, effectiveAnchorKey);
                const referenceCell = anchorCell || row.cells[row.cells.length - 1];
                const cell = createCalculatedDataCell(referenceCell, row, config);

                insertCellAfter(row, cell, effectiveAnchorKey);
            });

            insertionTailByAnchor.set(
                config.insertAfterKey,
                calculatedKey(config.id)
            );
        });
    }

    function sameRowSet(rows, originalSet) {
        return (
            originalSet &&
            rows.length === originalSet.size &&
            rows.every(row => originalSet.has(row))
        );
    }

    function ensureSortState(headerRow, currentRows) {
        let state = headerRow.__tmWeekSortState;

        if (!state || !sameRowSet(currentRows, state.originalSet)) {
            state = {
                originalRows: currentRows.slice(),
                originalSet: new Set(currentRows),
                activeColumnKey: '',
                direction: null
            };
            headerRow.__tmWeekSortState = state;
        }

        return state;
    }

    function extractSortValue(row, columnKey) {
        const cell = findCellByKey(row, columnKey);

        if (cell?.dataset.tmNumericValue !== undefined) {
            const numeric = Number(cell.dataset.tmNumericValue);

            if (Number.isFinite(numeric)) {
                return { empty: false, type: 'number', value: numeric };
            }
        }

        const text = cleanText(cell?.innerText || cell?.textContent || '');

        if (
            !text ||
            /^[\-–—]+$/.test(text) ||
            /^(n\/a|não informado|nao informado)$/i.test(text)
        ) {
            return { empty: true, type: 'empty', value: null };
        }

        const date = parseDate(text);
        if (date !== null) return { empty: false, type: 'date', value: date };

        const number = parseBrazilianNumber(text);
        if (number !== null) {
            return { empty: false, type: 'number', value: number };
        }

        return {
            empty: false,
            type: 'text',
            value: normalizeText(text)
        };
    }

    function compareValues(left, right) {
        if (left.empty && right.empty) return 0;
        if (left.empty) return 1;
        if (right.empty) return -1;

        if (left.type === right.type) {
            if (left.type === 'number' || left.type === 'date') {
                return left.value - right.value;
            }
            return collator.compare(left.value, right.value);
        }

        const typeOrder = { number: 1, date: 2, text: 3 };
        return (typeOrder[left.type] || 9) - (typeOrder[right.type] || 9);
    }

    function moveRows(headerRow, rows) {
        const parent = headerRow.parentNode;
        const endAnchor = findDataRowsEndAnchor(headerRow);

        observer?.disconnect();
        try {
            rows.forEach(row => parent.insertBefore(row, endAnchor));
        } finally {
            observePage();
        }
    }

    function restoreOriginalOrder(headerRow, state) {
        const currentRows = collectDataRows(headerRow);
        const currentSet = new Set(currentRows);
        const knownRows = state.originalRows.filter(row => currentSet.has(row));
        const newRows = currentRows.filter(row => !state.originalSet.has(row));
        const restoredRows = knownRows.concat(newRows);

        moveRows(headerRow, restoredRows);
        state.originalRows = restoredRows.slice();
        state.originalSet = new Set(restoredRows);
        state.activeColumnKey = '';
        state.direction = null;
    }

    function updateHeaderIndicators(headerRow) {
        const state = headerRow.__tmWeekSortState;

        Array.from(headerRow.cells).forEach(header => {
            const key = header.dataset.tmColumnKey || '';
            const icon = header.querySelector('.tm-week-sort-icon');
            const active = state && state.activeColumnKey === key && state.direction;

            header.classList.toggle('tm-week-sort-active', Boolean(active));

            if (active) {
                const ascending = state.direction === 'asc';
                if (icon) icon.textContent = ascending ? '▲' : '▼';
                header.setAttribute(
                    'aria-sort',
                    ascending ? 'ascending' : 'descending'
                );
            } else {
                if (icon) icon.textContent = '⇅';
                header.setAttribute('aria-sort', 'none');
            }
        });
    }

    function sortWeek(headerRow, columnKey) {
        const currentRows = collectDataRows(headerRow);
        if (currentRows.length < 2) return;

        const state = ensureSortState(headerRow, currentRows);
        let nextDirection;

        if (state.activeColumnKey !== columnKey || !state.direction) {
            nextDirection = 'asc';
        } else if (state.direction === 'asc') {
            nextDirection = 'desc';
        } else {
            nextDirection = null;
        }

        if (!nextDirection) {
            restoreOriginalOrder(headerRow, state);
            updateHeaderIndicators(headerRow);
            return;
        }

        const originalPosition = new Map(
            state.originalRows.map((row, index) => [row, index])
        );

        const preparedRows = currentRows.map((row, currentIndex) => ({
            row,
            sortValue: extractSortValue(row, columnKey),
            originalIndex:
                originalPosition.get(row) ??
                state.originalRows.length + currentIndex
        }));

        preparedRows.sort((left, right) => {
            const comparison = compareValues(left.sortValue, right.sortValue);

            if (comparison !== 0) {
                return nextDirection === 'asc' ? comparison : -comparison;
            }

            return left.originalIndex - right.originalIndex;
        });

        moveRows(headerRow, preparedRows.map(item => item.row));
        state.activeColumnKey = columnKey;
        state.direction = nextDirection;
        updateHeaderIndicators(headerRow);
    }

    function createSortIcon() {
        const icon = document.createElement('span');
        icon.className = 'tm-week-sort-icon';
        icon.textContent = '⇅';
        icon.setAttribute('aria-hidden', 'true');
        return icon;
    }

    function addHeaderBehavior(headerRow, header) {
        const columnKey = header.dataset.tmColumnKey;
        if (!columnKey) return;

        if (header.dataset.tmWeekSortReady === '1') {
            // O ícone é retirado durante a captura do outro script; recoloca aqui.
            if (!header.querySelector('.tm-week-sort-icon')) {
                header.appendChild(createSortIcon());
            }
            return;
        }

        header.dataset.tmWeekSortReady = '1';
        header.classList.add('tm-week-sortable');
        header.tabIndex = 0;

        const label = getHeaderText(header) || 'Coluna';
        const week = getWeekLabel(headerRow);

        header.title =
            `Ordenar “${label}” somente dentro de ${week}. ` +
            '1º clique: crescente; 2º: decrescente; 3º: ordem original.';

        header.appendChild(createSortIcon());

        header.addEventListener('click', event => {
            if (event.target.closest('button, input, select')) return;

            event.preventDefault();
            event.stopPropagation();
            event.stopImmediatePropagation();
            sortWeek(headerRow, columnKey);
        }, true);

        header.addEventListener('keydown', event => {
            if (event.key !== 'Enter' && event.key !== ' ') return;

            event.preventDefault();
            event.stopPropagation();
            event.stopImmediatePropagation();
            sortWeek(headerRow, columnKey);
        }, true);
    }

    function enhanceHeaderRow(headerRow) {
        ensureSortState(headerRow, collectDataRows(headerRow));
        Array.from(headerRow.cells).forEach(header => {
            addHeaderBehavior(headerRow, header);
        });
        updateHeaderIndicators(headerRow);
    }

    function isTargetTable(table) {
        const rows = Array.from(table.rows);
        if (!rows.some(isWeekGroupRow)) return false;

        const headerTexts = rows
            .filter(isColumnHeaderRow)
            .flatMap(row => Array.from(row.cells).map(cell =>
                normalizeText(getHeaderText(cell))
            ));

        return (
            headerTexts.some(text => text.includes('id distribuidor')) &&
            headerTexts.some(text => text === 'distribuidor') &&
            headerTexts.some(text => text.includes('regiao'))
        );
    }

    function getTargetTables() {
        return Array.from(document.querySelectorAll(TABLE_SELECTOR))
            .filter(isTargetTable);
    }

    function applyColumnVisibility(table) {
        getWeeklySections(table).forEach(section => {
            let visibleCount = 0;

            Array.from(section.headerRow.cells).forEach(header => {
                const key = header.dataset.tmColumnKey;
                const hidden = key ? hiddenColumns.has(key) : false;

                header.classList.toggle('tm-column-hidden', hidden);
                if (!hidden) visibleCount += 1;

                section.dataRows.forEach(row => {
                    const cell = key ? findCellByKey(row, key) : null;
                    cell?.classList.toggle('tm-column-hidden', hidden);
                });

                const totalCell = key && section.totalRow
                    ? findCellByKey(section.totalRow, key)
                    : null;
                totalCell?.classList.toggle('tm-column-hidden', hidden);
            });

            if (section.groupRow.cells[0]) {
                section.groupRow.cells[0].colSpan = Math.max(1, visibleCount);
            }
        });
    }

    function getOriginalColumnDefinitions() {
        const table = getTargetTables()[0];
        const section = table ? getWeeklySections(table)[0] : null;
        if (!section) return [];

        return Array.from(section.headerRow.cells)
            .filter(header =>
                header.dataset.tmColumnType === 'original' ||
                header.dataset.tmColumnType === 'forty-days'
            )
            .map(header => ({
                key: header.dataset.tmColumnKey,
                label: getHeaderText(header),
                type: 'original'
            }));
    }

    function getAllColumnDefinitions() {
        const table = getTargetTables()[0];
        const section = table ? getWeeklySections(table)[0] : null;
        if (!section) return [];

        return Array.from(section.headerRow.cells).map(header => ({
            key: header.dataset.tmColumnKey,
            label: getHeaderText(header),
            type: header.dataset.tmColumnType || 'original',
            calculatedId: header.dataset.tmCalculatedId || ''
        })).filter(item => item.key);
    }

    function isAcertosGroupRow(row) {
        if (!row || row.cells.length !== 1) return false;

        const text = cleanText(row.cells[0]?.textContent || '');

        return (
            row.cells[0]?.tagName === 'TH' &&
            /ano\s*:/i.test(text) &&
            /semana\s*:/i.test(text)
        );
    }

    function parseAcertosGroupWeek(text) {
        const normalized = cleanText(text);

        const grouped = normalized.match(
            /ano\s*:\s*(\d{4}).*semana\s*:\s*(\d{1,2})/i
        );

        if (grouped) {
            return normalizeWeekKey(
                `${grouped[2]}/${grouped[1]}`
            );
        }

        return normalizeWeekKey(normalized);
    }

    function isAcertosDataTable(table) {
        const headers = Array.from(
            table.querySelectorAll('th')
        );

        return (
            headers.some(header =>
                header.id === 'REPRESENTANTE' ||
                normalizeText(header.textContent) === 'distribuidor'
            ) &&
            headers.some(header =>
                header.id === 'QTDNOTASNOVAS' ||
                normalizeText(header.textContent) === 'novas'
            )
        );
    }

    function getAcertosDataTable() {
        return Array.from(
            document.querySelectorAll(TABLE_SELECTOR)
        ).find(isAcertosDataTable) || null;
    }

    function getAcertosSections(table) {
        if (!table) return [];

        const rows = Array.from(table.rows);
        const sections = [];

        rows.forEach((groupRow, groupIndex) => {
            if (!isAcertosGroupRow(groupRow)) return;

            const headerRow = rows[groupIndex + 1];
            if (!headerRow) return;

            const headers = Array.from(headerRow.cells);
            const distributorIndex = headers.findIndex(
                header =>
                    header.id === 'REPRESENTANTE' ||
                    normalizeText(header.textContent) ===
                        'distribuidor'
            );

            const novasIndex = headers.findIndex(
                header =>
                    header.id === 'QTDNOTASNOVAS' ||
                    normalizeText(header.textContent) ===
                        'novas'
            );

            if (
                distributorIndex < 0 ||
                novasIndex < 0
            ) {
                return;
            }

            const dataRows = [];
            let rowIndex = groupIndex + 2;

            while (
                rowIndex < rows.length &&
                !isAcertosGroupRow(rows[rowIndex])
            ) {
                const row = rows[rowIndex];

                if (
                    row.cells.length &&
                    Array.from(row.cells).some(
                        cell => cell.tagName === 'TD'
                    )
                ) {
                    dataRows.push(row);
                }

                rowIndex += 1;
            }

            const week = parseAcertosGroupWeek(
                groupRow.textContent
            );

            if (week) {
                sections.push({
                    week,
                    groupRow,
                    headerRow,
                    dataRows,
                    distributorIndex,
                    novasIndex
                });
            }
        });

        return sections;
    }

    function extractDistributorIdFromAcertosRow(row) {
        const links = Array.from(
            row.querySelectorAll('a[href]')
        );

        for (const link of links) {
            let href = link.getAttribute('href') || '';

            try {
                href = decodeURIComponent(href);
            } catch {
                // Mantém o conteúdo original quando não for possível decodificar.
            }

            if (
                !/P75_IDREPRESENTANTE/i.test(href)
            ) {
                continue;
            }

            const match = href.match(
                /P75_IDFECHAMENTOREPRES,P75_IDREPRESENTANTE[^:]*:([^&]+)/i
            );

            if (!match) continue;

            const values = match[1].split(',');

            if (values.length >= 2) {
                return cleanText(values[1]);
            }
        }

        return '';
    }

    function collectAcertosRecords(section) {
        const grouped = new Map();

        section.dataRows.forEach(row => {
            const cells = Array.from(row.cells);

            const distributorName = cleanText(
                cells[section.distributorIndex]?.innerText ||
                cells[section.distributorIndex]?.textContent ||
                ''
            );

            const value = parseBrazilianNumber(
                cells[section.novasIndex]?.innerText ||
                cells[section.novasIndex]?.textContent ||
                ''
            );

            if (
                !distributorName ||
                value === null
            ) {
                return;
            }

            const distributorId =
                extractDistributorIdFromAcertosRow(row);

            const normalizedName =
                normalizeDistributorName(distributorName);

            const groupingKey = distributorId
                ? `id:${distributorId}`
                : `name:${normalizedName}`;

            const existing = grouped.get(groupingKey);

            if (existing) {
                existing.value += value;
            } else {
                grouped.set(groupingKey, {
                    distributorId,
                    distributorName,
                    normalizedName,
                    value
                });
            }
        });

        return Array.from(grouped.values()).sort(
            (left, right) =>
                collator.compare(
                    left.distributorName,
                    right.distributorName
                )
        );
    }

    function getCurrentSelectedAcertosWeek() {
        const selected = document.querySelector(
            '#P0_IDFECHAMENTO option:checked'
        );

        return normalizeWeekKey(
            selected?.textContent || ''
        );
    }

    function getCurrentSystemWeek() {
        const labels = Array.from(
            document.querySelectorAll(
                '.t-NavigationBar .t-Button-label'
            )
        );

        for (const label of labels) {
            const week = normalizeWeekKey(
                label.textContent
            );

            if (week) return week;
        }

        return '';
    }

    function getTargetWeekOptions() {
        const select = document.getElementById(
            'P0_IDFECHAMENTO'
        );

        const weeks = [];

        Array.from(select?.options || []).forEach(
            option => {
                const week = normalizeWeekKey(
                    option.textContent
                );

                if (
                    week &&
                    !weeks.includes(week)
                ) {
                    weeks.push(week);
                }
            }
        );

        const systemWeek = getCurrentSystemWeek();

        if (
            systemWeek &&
            !weeks.includes(systemWeek)
        ) {
            weeks.unshift(systemWeek);
        }

        return weeks;
    }

    function closeTransferModal() {
        document
            .getElementById(TRANSFER_MODAL_ID)
            ?.classList.remove('tm-open');
    }

    function ensureTransferModal() {
        let modal = document.getElementById(
            TRANSFER_MODAL_ID
        );

        if (modal) return modal;

        modal = document.createElement('div');
        modal.id = TRANSFER_MODAL_ID;
        modal.setAttribute('role', 'dialog');
        modal.setAttribute('aria-modal', 'true');
        modal.setAttribute(
            'aria-label',
            'Enviar dados de notas novas'
        );

        modal.innerHTML = `
            <div class="tm-transfer-backdrop"></div>

            <div class="tm-transfer-dialog">
                <div class="tm-transfer-header">
                    <div class="tm-tools-title">
                        <span class="tm-tools-title-icon tm-green">${ICON_UPLOAD}</span>
                        <div>
                            <strong>Enviar dados — Feitas a 40 dias</strong>
                            <small>
                                Lê Distribuidor e Novas da página Acertos
                            </small>
                        </div>
                    </div>

                    <button
                        type="button"
                        class="tm-transfer-close"
                        aria-label="Fechar"
                        title="Fechar"
                    >×</button>
                </div>

                <form class="tm-transfer-form">
                    <label class="tm-field">
                        <span>Semana lida na página Acertos</span>
                        <select name="sourceWeek" required></select>
                    </label>

                    <label class="tm-field">
                        <span>
                            Semana que será atualizada em Acertos Pendentes
                        </span>
                        <select name="targetWeek" required></select>
                    </label>

                    <div class="tm-transfer-summary"></div>

                    <div class="tm-transfer-actions">
                        <button
                            type="button"
                            class="tm-transfer-cancel"
                        >Cancelar</button>

                        <button
                            type="submit"
                            class="tm-transfer-submit"
                        >Enviar dados</button>
                    </div>
                </form>
            </div>
        `;

        modal
            .querySelector('.tm-transfer-close')
            .addEventListener(
                'click',
                closeTransferModal
            );

        modal
            .querySelector('.tm-transfer-cancel')
            .addEventListener(
                'click',
                closeTransferModal
            );

        modal
            .querySelector('.tm-transfer-backdrop')
            .addEventListener(
                'click',
                closeTransferModal
            );

        modal
            .querySelector(
                'select[name="sourceWeek"]'
            )
            .addEventListener(
                'change',
                refreshTransferSummary
            );

        modal
            .querySelector('.tm-transfer-form')
            .addEventListener(
                'submit',
                handleTransferSubmit
            );

        document.body.appendChild(modal);
        return modal;
    }

    function refreshTransferSummary() {
        const modal = document.getElementById(
            TRANSFER_MODAL_ID
        );

        const table = getAcertosDataTable();
        const sections = getAcertosSections(table);
        const sourceWeek = normalizeWeekKey(
            modal
                ?.querySelector(
                    'select[name="sourceWeek"]'
                )
                ?.value || ''
        );

        const section = sections.find(
            item => item.week === sourceWeek
        );

        const records = section
            ? collectAcertosRecords(section)
            : [];

        const summary = modal?.querySelector(
            '.tm-transfer-summary'
        );

        if (!summary) return;

        summary.innerHTML = records.length
            ? `<strong>${records.length}</strong> distribuidor(es) reconhecido(s). A coluna <strong>Novas</strong> será enviada.`
            : 'Nenhum distribuidor com valor válido foi encontrado nessa semana.';
    }

    function openTransferModal() {
        const table = getAcertosDataTable();
        const sections = getAcertosSections(table);

        if (!sections.length) {
            showTemporaryMessage(
                'Não foi possível localizar Distribuidor e Novas na tabela.'
            );
            return;
        }

        const modal = ensureTransferModal();
        const sourceSelect = modal.querySelector(
            'select[name="sourceWeek"]'
        );
        const targetSelect = modal.querySelector(
            'select[name="targetWeek"]'
        );

        const selectedSource =
            getCurrentSelectedAcertosWeek();

        sourceSelect.replaceChildren();

        sections.forEach(section => {
            const option =
                document.createElement('option');

            option.value = section.week;
            option.textContent = section.week;
            option.selected =
                section.week === selectedSource;

            sourceSelect.appendChild(option);
        });

        targetSelect.replaceChildren();

        const targetWeeks =
            getTargetWeekOptions();

        targetWeeks.forEach(week => {
            const option =
                document.createElement('option');

            option.value = week;
            option.textContent = week;
            targetSelect.appendChild(option);
        });

        const systemWeek = getCurrentSystemWeek();
        const preferredTarget =
            systemWeek ||
            selectedSource ||
            targetWeeks[0] ||
            '';

        targetSelect.value = preferredTarget;

        if (!targetSelect.value && targetWeeks[0]) {
            targetSelect.value = targetWeeks[0];
        }

        refreshTransferSummary();
        modal.classList.add('tm-open');
    }

    function handleTransferSubmit(event) {
        event.preventDefault();

        const form = event.currentTarget;
        const sourceWeek = normalizeWeekKey(
            form.elements.sourceWeek.value
        );
        const targetWeek = normalizeWeekKey(
            form.elements.targetWeek.value
        );

        if (!sourceWeek || !targetWeek) {
            showTemporaryMessage(
                'Selecione a semana de origem e a semana de destino.'
            );
            return;
        }

        const section = getAcertosSections(
            getAcertosDataTable()
        ).find(item => item.week === sourceWeek);

        if (!section) {
            showTemporaryMessage(
                'A semana escolhida não está disponível na tabela.'
            );
            return;
        }

        const records = collectAcertosRecords(
            section
        );

        if (!records.length) {
            showTemporaryMessage(
                'Nenhum dado válido foi encontrado para enviar.'
            );
            return;
        }

        saveFortyDaysWeek(
            targetWeek,
            sourceWeek,
            records
        );

        closeTransferModal();

        showTemporaryMessage(
            `${records.length} distribuidor(es) enviados para ${targetWeek}.`
        );
    }

    function initializeAcertosTransfer() {
        const table = getAcertosDataTable();
        if (!table) return;

        const report = table.closest('.a-IRR');
        const actionsButton =
            report?.querySelector(
                '.a-IRR-button--actions'
            ) ||
            document.querySelector(
                '.a-IRR-button--actions'
            );

        if (!actionsButton) return;

        let button = document.getElementById(
            TRANSFER_BUTTON_ID
        );

        if (!button) {
            button = document.createElement('button');
            button.id = TRANSFER_BUTTON_ID;
            button.type = 'button';
            button.className =
                'a-Button a-IRR-button tm-send-40-days-button';
            button.innerHTML =
                '<span class="a-Icon icon-upload" aria-hidden="true"></span>' +
                '<span>Enviar dados 40 dias</span>';
            button.title =
                'Enviar Distribuidor e Novas para Acertos Pendentes';

            button.addEventListener(
                'click',
                openTransferModal
            );

            actionsButton.insertAdjacentElement(
                'afterend',
                button
            );
        }

        ensureTransferModal();
    }

    function observePage() {
        if (!observer || pausedForCapture) return;

        observer.observe(document.documentElement, {
            childList: true,
            subtree: true
        });
    }

    function injectSyncCheckboxes(section) {
        const distributorIdKey = getSectionColumnKey(
            section,
            label => label.includes('id') && label.includes('distribuidor')
        );

        if (!distributorIdKey) return;

        const week = getDestinationWeekKey(section);

        section.dataRows.forEach(row => {
            const cell = findCellByKey(row, distributorIdKey);
            if (!cell) return;

            const existingCheckbox = cell.querySelector('.tm-sync-checkbox');
            if (existingCheckbox) existingCheckbox.remove();

            let id = cell.dataset.tmDistributorId;
            if (!id) {
                id = cleanText(cell.textContent);
                cell.dataset.tmDistributorId = id;
            }

            if (!id) return;

            const stateKey = `${week}::${id}`;
            const isSynced = syncState.has(stateKey);

            row.classList.toggle('tm-sync-done', isSynced);

            const checkbox = document.createElement('input');
            checkbox.type = 'checkbox';
            checkbox.className = 'tm-sync-checkbox';
            checkbox.checked = isSynced;
            checkbox.title = 'Marcar como Sync realizado';

            checkbox.addEventListener('change', (event) => {
                event.stopPropagation();
                if (checkbox.checked) {
                    syncState.add(stateKey);
                    row.classList.add('tm-sync-done');
                } else {
                    syncState.delete(stateKey);
                    row.classList.remove('tm-sync-done');
                }
                saveSyncState();
            });

            checkbox.addEventListener('click', event => event.stopPropagation());

            cell.insertBefore(checkbox, cell.firstChild);
        });
    }

    function rebuildTables() {
        if (rebuilding || pausedForCapture) return;
        rebuilding = true;
        observer?.disconnect();

        try {
            const tables = getTargetTables();

            tables.forEach(table => {
                removeWeeklyTotalRows(table);
                removeCalculatedCells(table);
                removeFortyDaysCells(table);

                const sections = getWeeklySections(table);
                sections.forEach(assignOriginalColumnMetadata);
                sections.forEach(insertFortyDaysColumn);
                sections.forEach(insertCalculatedColumns);
                sections.forEach(injectSyncCheckboxes);
                cleanupTotalColumnKeys();
                sections.forEach(insertWeeklyTotalRow);
                sections.forEach(section => enhanceHeaderRow(section.headerRow));
                applyColumnVisibility(table);
                applyColumnTooltips(table);
                table.dataset.tmWeeklyToolsEnabled = '1';
            });
        } finally {
            rebuilding = false;
            observePage();
        }
    }

    function showTemporaryMessage(message) {
        let toast = document.querySelector(`.${TOAST_CLASS}`);

        if (!toast) {
            toast = document.createElement('div');
            toast.className = TOAST_CLASS;
            document.body.appendChild(toast);
        }

        toast.textContent = message;
        toast.classList.add('tm-show');
        window.clearTimeout(toast.__tmTimer);
        toast.__tmTimer = window.setTimeout(
            () => toast.classList.remove('tm-show'),
            2600
        );
    }

    function setActiveTab(tabName) {
        const panel = document.getElementById(PANEL_ID);
        if (!panel) return;

        panel.querySelectorAll('.tm-tools-tab').forEach(button => {
            button.classList.toggle(
                'tm-active',
                button.dataset.tab === tabName
            );
        });

        panel.querySelectorAll('.tm-tools-tab-content').forEach(content => {
            content.classList.toggle(
                'tm-active',
                content.dataset.tabContent === tabName
            );
        });
    }

    function createFloatingButton() {
        let button = document.getElementById(BUTTON_ID);
        if (button) return button;

        button = document.createElement('button');
        button.id = BUTTON_ID;
        button.type = 'button';
        button.innerHTML =
            `<span class="tm-tools-main-icon" aria-hidden="true">${ICON_TABLE}</span>` +
            '<span class="tm-tools-main-label">Tabela</span>';
        button.title = 'Ordenação, visibilidade, cálculos, totais e dados de 40 dias';
        button.setAttribute('aria-expanded', 'false');

        button.addEventListener('click', event => {
            event.preventDefault();
            event.stopPropagation();
            if (pausedForCapture) return;

            const panel = document.getElementById(PANEL_ID);
            if (!panel) return;

            const opening = !panel.classList.contains('tm-open');
            panel.classList.toggle('tm-open', opening);
            button.classList.toggle('tm-open', opening);
            button.setAttribute('aria-expanded', String(opening));

            if (opening) refreshToolsPanel();
        });

        document.body.appendChild(button);
        return button;
    }

    function createToolsPanel() {
        let panel = document.getElementById(PANEL_ID);
        if (panel) return panel;

        panel = document.createElement('aside');
        panel.id = PANEL_ID;
        panel.setAttribute('aria-label', 'Ferramentas da tabela');

        panel.innerHTML = `
            <div class="tm-tools-panel-header">
                <div class="tm-tools-title">
                    <span class="tm-tools-title-icon">${ICON_TABLE}</span>
                    <div>
                        <strong>Ferramentas da tabela</strong>
                        <small>Configurações salvas neste navegador</small>
                    </div>
                </div>
                <button type="button" class="tm-tools-close" title="Fechar" aria-label="Fechar">×</button>
            </div>

            <div class="tm-tools-tabs">
                <button type="button" class="tm-tools-tab tm-active" data-tab="visibility">Visibilidade</button>
                <button type="button" class="tm-tools-tab" data-tab="calculated">Colunas calculadas</button>
                <button type="button" class="tm-tools-tab" data-tab="totals">Totais semanais</button>
            </div>

            <div class="tm-tools-body">
                <section class="tm-tools-tab-content tm-active" data-tab-content="visibility">
                    <p class="tm-tools-help">Marque para mostrar e desmarque para ocultar. A escolha vale para todas as semanas.</p>
                    <div class="tm-columns-list"></div>
                    <div class="tm-tools-inline-actions">
                        <button type="button" class="tm-show-all-columns">Mostrar todas</button>
                    </div>
                </section>

                <section class="tm-tools-tab-content" data-tab-content="calculated">
                    <div class="tm-calculated-list-wrap">
                        <div class="tm-section-title-row">
                            <strong>Colunas criadas</strong>
                            <button type="button" class="tm-new-calculated">+ Nova coluna</button>
                        </div>
                        <div class="tm-calculated-list"></div>
                    </div>

                    <form class="tm-calculated-form" autocomplete="off">
                        <input type="hidden" name="calculatedId">

                        <label class="tm-field">
                            <span>Nome do cabeçalho *</span>
                            <input type="text" name="title" maxlength="60" placeholder="Ex.: Total pendente" required>
                        </label>

                        <label class="tm-field">
                            <span>Descrição abaixo do cabeçalho</span>
                            <input type="text" name="subtitle" maxlength="100" placeholder="Ex.: Débitos + valor recebido">
                        </label>

                        <label class="tm-field">
                            <span>Criar depois da coluna *</span>
                            <select name="insertAfterKey" required></select>
                        </label>

                        <label class="tm-field">
                            <span>Tipo de cálculo *</span>
                            <select name="operation" required>
                                <option value="sum">Soma das colunas escolhidas</option>
                                <option value="average">Média das colunas escolhidas</option>
                                <option value="division">Divisão: coluna A ÷ coluna B</option>
                                <option value="percentage">Percentual: coluna A ÷ coluna B × 100</option>
                            </select>
                        </label>

                        <div class="tm-operation-fields tm-operation-multiple">
                            <span class="tm-field-label">Colunas usadas no cálculo *</span>
                            <div class="tm-source-columns-list"></div>
                        </div>

                        <div class="tm-operation-fields tm-operation-pair tm-hidden">
                            <label class="tm-field">
                                <span>Coluna A — numerador *</span>
                                <select name="numeratorKey"></select>
                            </label>
                            <label class="tm-field">
                                <span>Coluna B — denominador *</span>
                                <select name="denominatorKey"></select>
                            </label>
                        </div>

                        <div class="tm-fields-row">
                            <label class="tm-field">
                                <span>Formato do resultado</span>
                                <select name="format">
                                    <option value="number">Número</option>
                                    <option value="currency">Moeda (R$)</option>
                                    <option value="percent">Percentual (%)</option>
                                </select>
                            </label>

                            <label class="tm-field">
                                <span>Casas decimais</span>
                                <select name="decimals">
                                    <option value="0">0</option>
                                    <option value="1">1</option>
                                    <option value="2" selected>2</option>
                                    <option value="3">3</option>
                                    <option value="4">4</option>
                                </select>
                            </label>
                        </div>

                        <div class="tm-formula-preview"></div>

                        <div class="tm-form-actions">
                            <button type="button" class="tm-cancel-calculated">Cancelar</button>
                            <button type="submit" class="tm-save-calculated">Salvar coluna</button>
                        </div>
                    </form>
                </section>

                <section class="tm-tools-tab-content" data-tab-content="totals">
                    <p class="tm-tools-help">
                        Selecione somente as colunas que devem ser somadas.
                        O total será calculado separadamente em cada semana e
                        aparecerá antes da linha da próxima semana.
                    </p>

                    <div class="tm-weekly-totals-list"></div>

                    <div class="tm-tools-inline-actions">
                        <button type="button" class="tm-clear-weekly-totals">
                            Limpar seleção
                        </button>
                    </div>
                </section>
            </div>
        `;

        panel.querySelector('.tm-tools-close').addEventListener('click', closePanel);

        panel.querySelectorAll('.tm-tools-tab').forEach(button => {
            button.addEventListener('click', () => setActiveTab(button.dataset.tab));
        });

        panel.querySelector('.tm-show-all-columns').addEventListener('click', () => {
            hiddenColumns.clear();
            saveHiddenColumns();
            rebuildTables();
            refreshVisibilityList();
        });

        panel.querySelector('.tm-clear-weekly-totals').addEventListener('click', () => {
            totalColumns.clear();
            saveTotalColumns();
            rebuildTables();
            refreshWeeklyTotalsList();
            showTemporaryMessage('Seleção dos totais removida.');
        });

        panel.querySelector('.tm-new-calculated').addEventListener('click', () => {
            resetCalculatedForm();
            panel.querySelector('.tm-calculated-form').scrollIntoView({
                behavior: 'smooth',
                block: 'start'
            });
        });

        panel.querySelector('.tm-cancel-calculated').addEventListener('click', () => {
            resetCalculatedForm();
        });

        const form = panel.querySelector('.tm-calculated-form');
        form.addEventListener('submit', handleCalculatedFormSubmit);
        form.querySelector('[name="operation"]').addEventListener('change', () => {
            updateOperationFields();
            updateFormulaPreview();
        });
        form.addEventListener('input', updateFormulaPreview);
        form.addEventListener('change', updateFormulaPreview);

        document.body.appendChild(panel);

        document.addEventListener('keydown', event => {
            if (event.key === 'Escape') closePanel();
        });

        return panel;
    }

    function closePanel() {
        const panel = document.getElementById(PANEL_ID);
        const button = document.getElementById(BUTTON_ID);

        panel?.classList.remove('tm-open');
        button?.classList.remove('tm-open');
        button?.setAttribute('aria-expanded', 'false');
    }

    function refreshVisibilityList() {
        const panel = document.getElementById(PANEL_ID);
        const list = panel?.querySelector('.tm-columns-list');
        if (!list) return;

        const definitions = getAllColumnDefinitions();
        const fragment = document.createDocumentFragment();

        definitions.forEach(column => {
            const label = document.createElement('label');
            label.className = 'tm-column-option';

            const checkbox = document.createElement('input');
            checkbox.type = 'checkbox';
            checkbox.checked = !hiddenColumns.has(column.key);

            checkbox.addEventListener('change', () => {
                const visibleCount = definitions.filter(
                    item => item.key === column.key
                        ? checkbox.checked
                        : !hiddenColumns.has(item.key)
                ).length;

                if (!checkbox.checked && visibleCount < 1) {
                    checkbox.checked = true;
                    showTemporaryMessage('Mantenha pelo menos uma coluna visível.');
                    return;
                }

                if (checkbox.checked) hiddenColumns.delete(column.key);
                else hiddenColumns.add(column.key);

                saveHiddenColumns();
                rebuildTables();
                updateFloatingButtonBadge();
            });

            const textWrap = document.createElement('span');
            const text = document.createElement('span');
            text.textContent = column.label;
            textWrap.appendChild(text);

            if (column.type === 'calculated') {
                const badge = document.createElement('small');
                badge.textContent = 'Calculada';
                textWrap.appendChild(badge);
            }

            label.append(checkbox, textWrap);
            fragment.appendChild(label);
        });

        list.replaceChildren(fragment);
        updateFloatingButtonBadge();
    }

    function updateFloatingButtonBadge() {
        const button = document.getElementById(BUTTON_ID);
        if (!button) return;

        const currentKeys = new Set(
            getAllColumnDefinitions().map(column => column.key)
        );
        const count = Array.from(hiddenColumns).filter(
            key => currentKeys.has(key)
        ).length;
        button.dataset.hiddenCount = String(count);
        button.classList.toggle('tm-has-hidden-columns', count > 0);
        button.title = count
            ? `${count} coluna(s) oculta(s) — abrir ferramentas`
            : 'Ordenação, visibilidade, cálculos e totais semanais';
    }

    function refreshWeeklyTotalsList() {
        const panel = document.getElementById(PANEL_ID);
        const list = panel?.querySelector('.tm-weekly-totals-list');
        if (!list) return;

        const definitions = getAllColumnDefinitions();
        const validKeys = new Set(definitions.map(column => column.key));
        let cleaned = false;

        Array.from(totalColumns).forEach(key => {
            if (!validKeys.has(key)) {
                totalColumns.delete(key);
                cleaned = true;
            }
        });

        if (cleaned) saveTotalColumns();

        if (!definitions.length) {
            list.innerHTML =
                '<div class="tm-empty-state">Nenhuma coluna disponível.</div>';
            return;
        }

        const fragment = document.createDocumentFragment();

        definitions.forEach(column => {
            const label = document.createElement('label');
            label.className = 'tm-column-option tm-weekly-total-option';

            const checkbox = document.createElement('input');
            checkbox.type = 'checkbox';
            checkbox.checked = totalColumns.has(column.key);

            checkbox.addEventListener('change', () => {
                if (checkbox.checked) {
                    totalColumns.add(column.key);
                } else {
                    totalColumns.delete(column.key);
                }

                saveTotalColumns();
                rebuildTables();
                refreshWeeklyTotalsList();

                showTemporaryMessage(
                    totalColumns.size
                        ? 'Linha de totais atualizada.'
                        : 'A linha de totais foi removida.'
                );
            });

            const textWrap = document.createElement('span');
            const text = document.createElement('span');
            text.textContent = column.label;
            textWrap.appendChild(text);

            const badge = document.createElement('small');
            badge.textContent = column.type === 'calculated'
                ? 'Calculada'
                : 'Somar';
            textWrap.appendChild(badge);

            label.append(checkbox, textWrap);
            fragment.appendChild(label);
        });

        list.replaceChildren(fragment);
    }

    function createColumnOptions(select, definitions, selectedKey = '') {
        select.replaceChildren();

        definitions.forEach(column => {
            const option = document.createElement('option');
            option.value = column.key;
            option.textContent = column.type === 'calculated'
                ? `${column.label} (calculada)`
                : column.label;
            option.selected = column.key === selectedKey;
            select.appendChild(option);
        });
    }

    function refreshCalculatedFormOptions(config = null) {
        const panel = document.getElementById(PANEL_ID);
        const form = panel?.querySelector('.tm-calculated-form');
        if (!form) return;

        const allDefinitions = getAllColumnDefinitions().filter(column => {
            return !config || column.calculatedId !== config.id;
        });
        const sourceDefinitions = getOriginalColumnDefinitions();

        createColumnOptions(
            form.elements.insertAfterKey,
            allDefinitions,
            config?.insertAfterKey || allDefinitions.at(-1)?.key || ''
        );
        createColumnOptions(
            form.elements.numeratorKey,
            sourceDefinitions,
            config?.numeratorKey || sourceDefinitions[0]?.key || ''
        );
        createColumnOptions(
            form.elements.denominatorKey,
            sourceDefinitions,
            config?.denominatorKey || sourceDefinitions[1]?.key || sourceDefinitions[0]?.key || ''
        );

        const sourceList = form.querySelector('.tm-source-columns-list');
        const selectedSourceKeys = new Set(config?.sourceKeys || []);
        const fragment = document.createDocumentFragment();

        sourceDefinitions.forEach(column => {
            const label = document.createElement('label');
            label.className = 'tm-source-column-option';

            const checkbox = document.createElement('input');
            checkbox.type = 'checkbox';
            checkbox.name = 'sourceKeys';
            checkbox.value = column.key;
            checkbox.checked = selectedSourceKeys.has(column.key);

            const text = document.createElement('span');
            text.textContent = column.label;

            label.append(checkbox, text);
            fragment.appendChild(label);
        });

        sourceList.replaceChildren(fragment);
    }

    function updateOperationFields() {
        const form = document.querySelector(`#${PANEL_ID} .tm-calculated-form`);
        if (!form) return;

        const operation = form.elements.operation.value;
        const multiple = form.querySelector('.tm-operation-multiple');
        const pair = form.querySelector('.tm-operation-pair');
        const usesMultiple = operation === 'sum' || operation === 'average';

        multiple.classList.toggle('tm-hidden', !usesMultiple);
        pair.classList.toggle('tm-hidden', usesMultiple);

        if (operation === 'percentage' && form.elements.format.value === 'number') {
            form.elements.format.value = 'percent';
        }
    }

    function getDefinitionLabel(key) {
        return getAllColumnDefinitions().find(item => item.key === key)?.label || key;
    }

    function updateFormulaPreview() {
        const form = document.querySelector(`#${PANEL_ID} .tm-calculated-form`);
        if (!form) return;

        const preview = form.querySelector('.tm-formula-preview');
        const operation = form.elements.operation.value;
        let description = '';

        if (operation === 'sum' || operation === 'average') {
            const keys = Array.from(
                form.querySelectorAll('input[name="sourceKeys"]:checked')
            ).map(input => input.value);
            const labels = keys.map(getDefinitionLabel);

            if (labels.length) {
                description = operation === 'sum'
                    ? `Resultado = ${labels.join(' + ')}`
                    : `Resultado = média de ${labels.join(', ')}`;
            }
        } else {
            const numerator = getDefinitionLabel(form.elements.numeratorKey.value);
            const denominator = getDefinitionLabel(form.elements.denominatorKey.value);

            description = operation === 'percentage'
                ? `Resultado = (${numerator} ÷ ${denominator}) × 100`
                : `Resultado = ${numerator} ÷ ${denominator}`;
        }

        preview.textContent = description || 'Escolha as colunas para visualizar o cálculo.';
    }

    function resetCalculatedForm() {
        editingCalculatedId = null;

        const panel = document.getElementById(PANEL_ID);
        const form = panel?.querySelector('.tm-calculated-form');
        if (!form) return;

        form.reset();
        form.elements.calculatedId.value = '';
        form.elements.operation.value = 'sum';
        form.elements.format.value = 'number';
        form.elements.decimals.value = '2';
        form.querySelector('.tm-save-calculated').textContent = 'Salvar coluna';
        form.classList.remove('tm-editing');

        refreshCalculatedFormOptions();
        updateOperationFields();
        updateFormulaPreview();
    }

    function editCalculatedColumn(id) {
        const config = calculatedColumns.find(item => item.id === id);
        if (!config) return;

        editingCalculatedId = id;
        const panel = document.getElementById(PANEL_ID);
        const form = panel?.querySelector('.tm-calculated-form');
        if (!form) return;

        form.elements.calculatedId.value = config.id;
        form.elements.title.value = config.title;
        form.elements.subtitle.value = config.subtitle;
        form.elements.operation.value = config.operation;
        form.elements.format.value = config.format;
        form.elements.decimals.value = String(config.decimals);

        refreshCalculatedFormOptions(config);
        form.elements.insertAfterKey.value = config.insertAfterKey;
        form.elements.numeratorKey.value = config.numeratorKey;
        form.elements.denominatorKey.value = config.denominatorKey;

        form.querySelectorAll('input[name="sourceKeys"]').forEach(input => {
            input.checked = config.sourceKeys.includes(input.value);
        });

        form.querySelector('.tm-save-calculated').textContent = 'Atualizar coluna';
        form.classList.add('tm-editing');
        updateOperationFields();
        updateFormulaPreview();
        form.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    function deleteCalculatedColumn(id) {
        const config = calculatedColumns.find(item => item.id === id);
        if (!config) return;

        if (!window.confirm(`Excluir a coluna calculada “${config.title}”?`)) return;

        const removedKey = calculatedKey(id);
        calculatedColumns = calculatedColumns
            .filter(item => item.id !== id)
            .map(item => item.insertAfterKey === removedKey
                ? { ...item, insertAfterKey: config.insertAfterKey }
                : item
            );
        hiddenColumns.delete(removedKey);
        totalColumns.delete(removedKey);
        saveCalculatedColumns();
        saveHiddenColumns();
        saveTotalColumns();
        rebuildTables();
        refreshToolsPanel();
        resetCalculatedForm();
        showTemporaryMessage('Coluna calculada excluída.');
    }

    function refreshCalculatedList() {
        const panel = document.getElementById(PANEL_ID);
        const list = panel?.querySelector('.tm-calculated-list');
        if (!list) return;

        if (!calculatedColumns.length) {
            list.innerHTML = '<div class="tm-empty-state">Nenhuma coluna calculada criada.</div>';
            return;
        }

        const fragment = document.createDocumentFragment();

        calculatedColumns.forEach(config => {
            const card = document.createElement('div');
            card.className = 'tm-calculated-card';

            const info = document.createElement('div');
            info.className = 'tm-calculated-card-info';
            info.innerHTML = `
                <strong>${escapeHtml(config.title)}</strong>
                <small>${escapeHtml(config.subtitle || operationLabel(config.operation))}</small>
            `;

            const actions = document.createElement('div');
            actions.className = 'tm-calculated-card-actions';

            const editButton = document.createElement('button');
            editButton.type = 'button';
            editButton.textContent = 'Editar';
            editButton.addEventListener('click', () => editCalculatedColumn(config.id));

            const deleteButton = document.createElement('button');
            deleteButton.type = 'button';
            deleteButton.className = 'tm-danger-button';
            deleteButton.textContent = 'Excluir';
            deleteButton.addEventListener('click', () => deleteCalculatedColumn(config.id));

            actions.append(editButton, deleteButton);
            card.append(info, actions);
            fragment.appendChild(card);
        });

        list.replaceChildren(fragment);
    }

    function operationLabel(operation) {
        return {
            sum: 'Soma',
            average: 'Média',
            division: 'Divisão',
            percentage: 'Percentual'
        }[operation] || operation;
    }

    function handleCalculatedFormSubmit(event) {
        event.preventDefault();

        const form = event.currentTarget;
        const operation = form.elements.operation.value;
        const title = cleanText(form.elements.title.value);
        const sourceKeys = Array.from(
            form.querySelectorAll('input[name="sourceKeys"]:checked')
        ).map(input => input.value);

        if (!title) {
            showTemporaryMessage('Informe o nome do cabeçalho.');
            form.elements.title.focus();
            return;
        }

        if ((operation === 'sum' || operation === 'average') && sourceKeys.length < 1) {
            showTemporaryMessage('Escolha pelo menos uma coluna para o cálculo.');
            return;
        }

        const numeratorKey = form.elements.numeratorKey.value;
        const denominatorKey = form.elements.denominatorKey.value;

        if (
            (operation === 'division' || operation === 'percentage') &&
            (!numeratorKey || !denominatorKey)
        ) {
            showTemporaryMessage('Escolha as duas colunas da divisão.');
            return;
        }

        const existing = editingCalculatedId
            ? calculatedColumns.find(item => item.id === editingCalculatedId)
            : null;

        const config = sanitizeCalculatedConfig({
            id: existing?.id || createId(),
            title,
            subtitle: form.elements.subtitle.value,
            insertAfterKey: form.elements.insertAfterKey.value,
            operation,
            sourceKeys,
            numeratorKey,
            denominatorKey,
            format: form.elements.format.value,
            decimals: form.elements.decimals.value
        });

        if (existing) {
            calculatedColumns = calculatedColumns.map(item =>
                item.id === existing.id ? config : item
            );
        } else {
            calculatedColumns.push(config);
        }

        saveCalculatedColumns();
        rebuildTables();
        refreshToolsPanel();
        resetCalculatedForm();
        setActiveTab('calculated');
        showTemporaryMessage(existing ? 'Coluna atualizada.' : 'Coluna criada.');
    }

    function refreshToolsPanel() {
        createFloatingButton();
        createToolsPanel();
        refreshVisibilityList();
        refreshCalculatedList();
        refreshWeeklyTotalsList();

        if (!editingCalculatedId) {
            resetCalculatedForm();
        }
    }

    function injectStyles() {
        if (document.getElementById(STYLE_ID)) return;

        const style = document.createElement('style');
        style.id = STYLE_ID;
        style.textContent = `
            :root {
                --tmx-font: "Inter", "Segoe UI", system-ui, -apple-system, Arial, sans-serif;
                --tmx-ink: #0f172a;
                --tmx-ink-2: #334155;
                --tmx-muted: #64748b;
                --tmx-line: #e2e8f0;
                --tmx-line-2: #cbd5e1;
                --tmx-surface: #ffffff;
                --tmx-soft: #f8fafc;
                --tmx-accent: #2563eb;
                --tmx-accent-ink: #1d4ed8;
                --tmx-accent-soft: #eff6ff;
                --tmx-calc: #4f46e5;
                --tmx-calc-soft: #eef2ff;
                --tmx-green: #16a34a;
                --tmx-green-ink: #166534;
                --tmx-green-soft: #f0fdf4;
                --tmx-danger: #dc2626;
                --tmx-radius: 14px;
                --tmx-shadow: 0 1px 2px rgba(15, 23, 42, .06), 0 18px 40px -12px rgba(15, 23, 42, .28);
                --tmx-ring: 0 0 0 3px rgba(37, 99, 235, .22);
            }

            /* ---------- Cabeçalhos ordenáveis ---------- */

            th.tm-week-sortable {
                position: relative !important;
                cursor: pointer !important;
                padding-right: 24px !important;
                user-select: none !important;
                transition: background-color .15s ease, box-shadow .15s ease;
            }

            th.tm-week-sortable:hover {
                background-color: rgba(37, 99, 235, .06) !important;
                box-shadow: inset 0 -2px 0 rgba(37, 99, 235, .45);
            }

            th.tm-week-sortable:focus-visible {
                outline: 2px solid var(--tmx-accent) !important;
                outline-offset: -2px !important;
            }

            th.tm-week-sortable.tm-week-sort-active {
                background-color: rgba(37, 99, 235, .10) !important;
                box-shadow: inset 0 -2px 0 var(--tmx-accent);
            }

            .tm-week-sort-icon {
                position: absolute;
                top: 50%;
                right: 6px;
                transform: translateY(-50%);
                display: inline-grid;
                place-items: center;
                width: 15px;
                height: 15px;
                border-radius: 4px;
                font-size: 10px;
                line-height: 1;
                opacity: .45;
                pointer-events: none;
                transition: opacity .15s ease, background-color .15s ease, color .15s ease;
            }

            th.tm-week-sortable:hover .tm-week-sort-icon {
                opacity: .8;
            }

            th.tm-week-sort-active .tm-week-sort-icon {
                opacity: 1;
                background: var(--tmx-accent);
                color: #fff;
                font-weight: 700;
            }

            .tm-column-hidden {
                display: none !important;
            }

            /* ---------- Colunas calculadas ---------- */

            .tm-calculated-header {
                min-width: 105px !important;
                background: var(--tmx-calc-soft) !important;
                box-shadow: inset 0 2px 0 var(--tmx-calc);
                font-family: inherit !important;
                font-size: inherit !important;
                text-align: center !important;
            }

            .tm-calculated-header-content {
                display: flex;
                flex-direction: column;
                align-items: center;
                justify-content: center;
                gap: 2px;
                min-height: 46px;
                pointer-events: none;
                font-family: inherit !important;
                font-size: inherit !important;
                text-align: center !important;
            }

            .tm-calculated-title {
                display: block;
                color: #312e81;
                font-family: inherit !important;
                font-size: inherit !important;
                font-weight: 700;
                line-height: inherit;
                text-align: center !important;
            }

            .tm-calculated-subtitle {
                display: block;
                max-width: 135px;
                color: #6366f1;
                font-family: inherit !important;
                font-size: inherit !important;
                font-weight: 400;
                line-height: inherit;
                text-align: center !important;
                white-space: normal;
            }

            .tm-calculated-cell {
                min-width: 105px;
                font-family: inherit !important;
                font-size: inherit !important;
                text-align: center !important;
                vertical-align: middle !important;
                font-weight: 700;
                color: #3730a3;
                background: rgba(79, 70, 229, .035);
                white-space: nowrap;
                font-variant-numeric: tabular-nums;
            }

            /* ---------- Totais semanais ---------- */

            .tm-weekly-total-row {
                position: relative;
            }

            .tm-weekly-total-cell {
                min-height: 42px;
                padding-top: 9px !important;
                padding-bottom: 9px !important;
                border-top: 2px solid var(--tmx-accent) !important;
                border-bottom: 1px solid #bfdbfe !important;
                background: linear-gradient(180deg, #eff6ff, #f8fbff) !important;
                color: #1e3a8a !important;
                font-family: inherit !important;
                font-size: inherit !important;
                font-weight: 700 !important;
                text-align: center !important;
                vertical-align: middle !important;
                white-space: nowrap;
                font-variant-numeric: tabular-nums;
            }

            .tm-weekly-total-label,
            .tm-weekly-total-value {
                display: block;
            }

            .tm-weekly-total-label {
                color: var(--tmx-accent-ink);
                font-family: inherit !important;
                font-size: inherit !important;
                font-weight: 800;
                letter-spacing: 0;
                line-height: inherit;
                text-align: center !important;
                white-space: normal;
            }

            .tm-weekly-total-value {
                color: #172554;
                font-family: inherit !important;
                font-size: inherit !important;
                font-weight: 800;
                line-height: inherit;
                text-align: center !important;
            }

            .tm-weekly-total-label + .tm-weekly-total-value {
                margin-top: 3px;
            }

            .tm-weekly-total-option small {
                background: var(--tmx-green-soft) !important;
                color: var(--tmx-green-ink) !important;
            }

            td[data-tm-column-tooltip] {
                cursor: help;
            }

            /* ---------- Botão lateral ---------- */

            #${BUTTON_ID} {
                position: fixed;
                right: 0;
                top: 48%;
                z-index: 10020;
                min-width: 50px;
                display: flex;
                flex-direction: column;
                align-items: center;
                gap: 5px;
                padding: 10px 7px 9px;
                border: 1px solid var(--tmx-line);
                border-right: 0;
                border-radius: 14px 0 0 14px;
                background: rgba(255, 255, 255, .92);
                -webkit-backdrop-filter: blur(10px);
                backdrop-filter: blur(10px);
                color: var(--tmx-ink-2);
                box-shadow: var(--tmx-shadow);
                cursor: pointer;
                font: 700 10.5px/1.1 var(--tmx-font);
                letter-spacing: .02em;
                transition: transform .18s ease, background-color .18s ease, color .18s ease, opacity .18s ease;
            }

            #${BUTTON_ID}:hover,
            #${BUTTON_ID}.tm-open {
                color: var(--tmx-accent-ink);
                background: #fff;
                transform: translateX(-3px);
            }

            #${BUTTON_ID}:focus-visible {
                outline: none;
                box-shadow: var(--tmx-shadow), var(--tmx-ring);
            }

            .tm-tools-main-icon {
                display: grid;
                place-items: center;
                width: 30px;
                height: 30px;
                border-radius: 9px;
                background: var(--tmx-accent-soft);
                color: var(--tmx-accent);
                transition: background-color .18s ease, color .18s ease;
            }

            .tm-tools-main-icon svg {
                width: 17px;
                height: 17px;
            }

            #${BUTTON_ID}:hover .tm-tools-main-icon,
            #${BUTTON_ID}.tm-open .tm-tools-main-icon {
                background: var(--tmx-accent);
                color: #fff;
            }

            #${BUTTON_ID}.tm-has-hidden-columns::after {
                content: attr(data-hidden-count);
                position: absolute;
                top: -7px;
                left: -7px;
                min-width: 20px;
                height: 20px;
                padding: 0 5px;
                border: 2px solid #fff;
                border-radius: 999px;
                background: var(--tmx-danger);
                color: #fff;
                font: 700 10px/16px var(--tmx-font);
                text-align: center;
                box-sizing: border-box;
                box-shadow: 0 2px 6px rgba(220, 38, 38, .35);
            }

            #${BUTTON_ID}.tm-paused {
                opacity: .55;
                cursor: progress;
                transform: none;
            }

            #${BUTTON_ID}.tm-paused .tm-tools-main-icon {
                background: #f1f5f9;
                color: var(--tmx-muted);
            }

            /* ---------- Painel ---------- */

            #${PANEL_ID} {
                position: fixed;
                top: 70px;
                right: 14px;
                z-index: 10030;
                width: min(470px, calc(100vw - 28px));
                max-height: calc(100vh - 92px);
                display: flex;
                flex-direction: column;
                overflow: hidden;
                border: 1px solid var(--tmx-line);
                border-radius: 18px;
                background: var(--tmx-surface);
                color: var(--tmx-ink);
                box-shadow: var(--tmx-shadow);
                opacity: 0;
                visibility: hidden;
                transform: translateX(18px) scale(.98);
                transform-origin: top right;
                transition: opacity .2s ease, transform .2s cubic-bezier(.2, .8, .2, 1), visibility .2s ease;
                font-family: var(--tmx-font);
            }

            #${PANEL_ID}.tm-open {
                opacity: 1;
                visibility: visible;
                transform: translateX(0) scale(1);
            }

            .tm-tools-panel-header,
            .tm-transfer-header {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 12px;
                padding: 16px 16px 14px;
                border-bottom: 1px solid var(--tmx-line);
                background: linear-gradient(180deg, #f8fbff, #fff);
                color: var(--tmx-ink);
            }

            .tm-tools-title {
                display: flex;
                align-items: center;
                gap: 11px;
                min-width: 0;
            }

            .tm-tools-title-icon {
                display: grid;
                place-items: center;
                width: 36px;
                height: 36px;
                flex: 0 0 36px;
                border-radius: 11px;
                background: var(--tmx-accent);
                color: #fff;
                box-shadow: 0 6px 14px -4px rgba(37, 99, 235, .55);
            }

            .tm-tools-title-icon svg {
                width: 18px;
                height: 18px;
            }

            .tm-tools-title-icon.tm-green {
                background: var(--tmx-green);
                box-shadow: 0 6px 14px -4px rgba(22, 163, 74, .5);
            }

            .tm-tools-panel-header strong,
            .tm-transfer-header strong {
                display: block;
                margin-bottom: 2px;
                font-size: 14.5px;
                font-weight: 750;
                letter-spacing: -.01em;
            }

            .tm-tools-panel-header small,
            .tm-transfer-header small {
                display: block;
                color: var(--tmx-muted);
                font-size: 11.5px;
                font-weight: 400;
            }

            .tm-tools-close,
            .tm-transfer-close {
                display: grid;
                place-items: center;
                width: 32px;
                height: 32px;
                flex: 0 0 32px;
                border: 1px solid transparent;
                border-radius: 9px;
                background: transparent;
                color: var(--tmx-muted);
                cursor: pointer;
                font-size: 22px;
                line-height: 1;
                transition: background-color .15s ease, color .15s ease;
            }

            .tm-tools-close:hover,
            .tm-transfer-close:hover {
                background: #f1f5f9;
                color: var(--tmx-ink);
            }

            .tm-tools-close:focus-visible,
            .tm-transfer-close:focus-visible {
                outline: none;
                box-shadow: var(--tmx-ring);
            }

            .tm-tools-tabs {
                display: grid;
                grid-template-columns: repeat(3, minmax(0, 1fr));
                gap: 4px;
                margin: 12px 14px 2px;
                padding: 4px;
                border-radius: 12px;
                background: #f1f5f9;
            }

            .tm-tools-tab {
                padding: 8px 6px;
                border: 0;
                border-radius: 9px;
                background: transparent;
                color: var(--tmx-muted);
                cursor: pointer;
                font: 650 12px var(--tmx-font);
                transition: background-color .15s ease, color .15s ease, box-shadow .15s ease;
            }

            .tm-tools-tab:hover {
                color: var(--tmx-ink);
            }

            .tm-tools-tab.tm-active {
                background: #fff;
                color: var(--tmx-accent-ink);
                box-shadow: 0 1px 2px rgba(15, 23, 42, .08), 0 1px 6px rgba(15, 23, 42, .06);
            }

            .tm-tools-tab:focus-visible {
                outline: none;
                box-shadow: var(--tmx-ring);
            }

            .tm-tools-body {
                min-height: 0;
                overflow: auto;
                scrollbar-width: thin;
            }

            .tm-tools-tab-content {
                display: none;
                padding: 12px 14px 16px;
            }

            .tm-tools-tab-content.tm-active {
                display: block;
                animation: tmx-fade .18s ease;
            }

            @keyframes tmx-fade {
                from { opacity: 0; transform: translateY(4px); }
                to { opacity: 1; transform: none; }
            }

            .tm-tools-help {
                margin: 0 0 10px;
                color: var(--tmx-muted);
                font-size: 12px;
                line-height: 1.45;
            }

            .tm-columns-list,
            .tm-weekly-totals-list {
                max-height: 420px;
                overflow: auto;
                padding: 4px;
                border: 1px solid var(--tmx-line);
                border-radius: 12px;
                background: var(--tmx-soft);
                scrollbar-width: thin;
            }

            .tm-column-option {
                display: flex;
                align-items: center;
                gap: 10px;
                min-height: 38px;
                padding: 6px 10px;
                border-radius: 9px;
                color: var(--tmx-ink-2);
                cursor: pointer;
                font-size: 12.5px;
                line-height: 1.25;
                transition: background-color .12s ease;
            }

            .tm-column-option:hover {
                background: #fff;
                box-shadow: 0 1px 2px rgba(15, 23, 42, .06);
            }

            .tm-column-option input,
            .tm-source-column-option input {
                width: 17px;
                height: 17px;
                flex: 0 0 17px;
                margin: 0;
                accent-color: var(--tmx-accent);
                cursor: pointer;
            }

            .tm-column-option > span {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 8px;
                width: 100%;
            }

            .tm-column-option small {
                padding: 2px 8px;
                border-radius: 999px;
                background: var(--tmx-calc-soft);
                color: var(--tmx-calc);
                font-size: 10px;
                font-weight: 700;
                white-space: nowrap;
            }

            .tm-tools-inline-actions,
            .tm-form-actions {
                display: flex;
                justify-content: flex-end;
                gap: 8px;
                margin-top: 12px;
            }

            .tm-tools-inline-actions button,
            .tm-form-actions button,
            .tm-section-title-row button,
            .tm-calculated-card-actions button {
                min-height: 34px;
                padding: 7px 13px;
                border: 1px solid var(--tmx-line-2);
                border-radius: 9px;
                background: #fff;
                color: var(--tmx-ink-2);
                cursor: pointer;
                font: 650 12px var(--tmx-font);
                transition: background-color .15s ease, border-color .15s ease, color .15s ease, box-shadow .15s ease;
            }

            .tm-tools-inline-actions button:hover,
            .tm-form-actions button:hover,
            .tm-section-title-row button:hover,
            .tm-calculated-card-actions button:hover {
                border-color: #94a3b8;
                background: var(--tmx-soft);
                color: var(--tmx-ink);
            }

            .tm-tools-inline-actions button:focus-visible,
            .tm-form-actions button:focus-visible,
            .tm-section-title-row button:focus-visible,
            .tm-calculated-card-actions button:focus-visible,
            .tm-transfer-actions button:focus-visible {
                outline: none;
                box-shadow: var(--tmx-ring);
            }

            .tm-save-calculated,
            .tm-new-calculated {
                border-color: var(--tmx-accent) !important;
                background: var(--tmx-accent) !important;
                color: #fff !important;
                box-shadow: 0 4px 10px -4px rgba(37, 99, 235, .6);
            }

            .tm-save-calculated:hover,
            .tm-new-calculated:hover {
                border-color: var(--tmx-accent-ink) !important;
                background: var(--tmx-accent-ink) !important;
            }

            .tm-section-title-row {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 10px;
                margin-bottom: 10px;
                color: var(--tmx-ink);
                font-size: 13px;
            }

            .tm-calculated-list {
                display: grid;
                gap: 7px;
                margin-bottom: 14px;
            }

            .tm-calculated-card {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 10px;
                padding: 10px 12px;
                border: 1px solid var(--tmx-line);
                border-left: 3px solid var(--tmx-calc);
                border-radius: 11px;
                background: #fff;
                transition: box-shadow .15s ease;
            }

            .tm-calculated-card:hover {
                box-shadow: 0 4px 14px -6px rgba(15, 23, 42, .2);
            }

            .tm-calculated-card-info {
                min-width: 0;
            }

            .tm-calculated-card-info strong,
            .tm-calculated-card-info small {
                display: block;
                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
            }

            .tm-calculated-card-info strong {
                color: var(--tmx-ink);
                font-size: 12.5px;
            }

            .tm-calculated-card-info small {
                margin-top: 3px;
                color: var(--tmx-muted);
                font-size: 11px;
            }

            .tm-calculated-card-actions {
                display: flex;
                flex: 0 0 auto;
                gap: 5px;
            }

            .tm-calculated-card-actions button {
                min-height: 28px;
                padding: 5px 9px;
                font-size: 11px;
            }

            .tm-danger-button {
                border-color: #fecaca !important;
                color: #b91c1c !important;
            }

            .tm-danger-button:hover {
                border-color: #fca5a5 !important;
                background: #fef2f2 !important;
            }

            .tm-empty-state {
                padding: 18px 14px;
                border: 1px dashed var(--tmx-line-2);
                border-radius: 12px;
                color: var(--tmx-muted);
                font-size: 12px;
                text-align: center;
                background: var(--tmx-soft);
            }

            .tm-calculated-form {
                padding: 14px;
                border: 1px solid var(--tmx-line);
                border-radius: 14px;
                background: var(--tmx-soft);
            }

            .tm-calculated-form.tm-editing {
                border-color: #a5b4fc;
                background: #fafaff;
                box-shadow: 0 0 0 3px rgba(99, 102, 241, .12);
            }

            .tm-field {
                display: block;
                margin-bottom: 11px;
            }

            .tm-field > span,
            .tm-field-label {
                display: block;
                margin-bottom: 5px;
                color: var(--tmx-ink-2);
                font-size: 11.5px;
                font-weight: 650;
            }

            .tm-field input,
            .tm-field select {
                width: 100%;
                min-height: 38px;
                padding: 8px 10px;
                border: 1px solid var(--tmx-line-2);
                border-radius: 9px;
                background: #fff;
                color: var(--tmx-ink);
                box-sizing: border-box;
                font: 12.5px var(--tmx-font);
                transition: border-color .15s ease, box-shadow .15s ease;
            }

            .tm-field input::placeholder {
                color: #94a3b8;
            }

            .tm-field input:hover,
            .tm-field select:hover {
                border-color: #94a3b8;
            }

            .tm-field input:focus,
            .tm-field select:focus {
                outline: none;
                border-color: var(--tmx-accent);
                box-shadow: var(--tmx-ring);
            }

            .tm-fields-row {
                display: grid;
                grid-template-columns: 1fr 1fr;
                gap: 10px;
            }

            .tm-source-columns-list {
                display: grid;
                grid-template-columns: 1fr 1fr;
                gap: 4px;
                max-height: 210px;
                overflow: auto;
                margin-bottom: 11px;
                padding: 6px;
                border: 1px solid var(--tmx-line);
                border-radius: 10px;
                background: #fff;
                scrollbar-width: thin;
            }

            .tm-source-column-option {
                display: flex;
                align-items: center;
                gap: 7px;
                min-height: 32px;
                padding: 4px 7px;
                border-radius: 7px;
                color: var(--tmx-ink-2);
                cursor: pointer;
                font-size: 11px;
            }

            .tm-source-column-option:hover {
                background: var(--tmx-accent-soft);
            }

            .tm-formula-preview {
                min-height: 36px;
                padding: 9px 11px;
                border: 1px solid #c7d2fe;
                border-radius: 10px;
                background: var(--tmx-calc-soft);
                color: #3730a3;
                font: 600 11.5px/1.4 ui-monospace, "Cascadia Code", Consolas, monospace;
            }

            .tm-hidden {
                display: none !important;
            }

            /* ---------- Aviso flutuante ---------- */

            .${TOAST_CLASS} {
                position: fixed;
                left: 50%;
                bottom: 28px;
                z-index: 10050;
                display: flex;
                align-items: center;
                gap: 9px;
                max-width: calc(100vw - 32px);
                padding: 10px 16px 10px 12px;
                border-radius: 999px;
                background: rgba(15, 23, 42, .94);
                color: #fff;
                box-shadow: 0 12px 30px -8px rgba(15, 23, 42, .45);
                opacity: 0;
                pointer-events: none;
                transform: translate(-50%, 12px);
                transition: opacity .2s ease, transform .2s cubic-bezier(.2, .8, .2, 1);
                font: 600 12.5px/1.35 var(--tmx-font);
                text-align: center;
            }

            .${TOAST_CLASS}::before {
                content: "";
                width: 8px;
                height: 8px;
                flex: 0 0 8px;
                border-radius: 999px;
                background: #60a5fa;
                box-shadow: 0 0 0 4px rgba(96, 165, 250, .25);
            }

            .${TOAST_CLASS}.tm-show {
                opacity: 1;
                transform: translate(-50%, 0);
            }

            /* ---------- Coluna Feitas a 40 dias ---------- */

            .tm-forty-days-header {
                min-width: 105px !important;
                background: var(--tmx-green-soft) !important;
                box-shadow: inset 0 2px 0 var(--tmx-green);
                font-family: inherit !important;
                font-size: inherit !important;
                text-align: center !important;
            }

            .tm-forty-days-header-label {
                display: block;
                color: var(--tmx-green-ink);
                font-family: inherit !important;
                font-size: inherit !important;
                font-weight: 700;
                line-height: inherit;
                text-align: center !important;
                white-space: normal;
            }

            .tm-forty-days-cell {
                min-width: 105px;
                background: rgba(22, 163, 74, .04);
                color: var(--tmx-green-ink);
                font-family: inherit !important;
                font-size: inherit !important;
                font-weight: 700;
                text-align: center !important;
                vertical-align: middle !important;
                white-space: nowrap;
                font-variant-numeric: tabular-nums;
            }

            /* ---------- Botão e janela de envio (página Acertos) ---------- */

            #${TRANSFER_BUTTON_ID} {
                display: inline-flex;
                align-items: center;
                justify-content: center;
                gap: 6px;
                margin-left: 6px;
                white-space: nowrap;
            }

            #${TRANSFER_BUTTON_ID} .a-Icon {
                font-size: 14px;
            }

            #${TRANSFER_MODAL_ID} {
                position: fixed;
                inset: 0;
                z-index: 10080;
                display: flex;
                align-items: center;
                justify-content: center;
                padding: 18px;
                opacity: 0;
                visibility: hidden;
                transition: opacity .2s ease, visibility .2s ease;
                font-family: var(--tmx-font);
            }

            #${TRANSFER_MODAL_ID}.tm-open {
                opacity: 1;
                visibility: visible;
            }

            .tm-transfer-backdrop {
                position: absolute;
                inset: 0;
                background: rgba(15, 23, 42, .5);
                -webkit-backdrop-filter: blur(4px);
                backdrop-filter: blur(4px);
            }

            .tm-transfer-dialog {
                position: relative;
                z-index: 1;
                width: min(520px, calc(100vw - 28px));
                overflow: hidden;
                border: 1px solid var(--tmx-line);
                border-radius: 18px;
                background: #fff;
                color: var(--tmx-ink);
                box-shadow: 0 30px 80px -20px rgba(15, 23, 42, .45);
                transform: translateY(10px) scale(.98);
                transition: transform .22s cubic-bezier(.2, .8, .2, 1);
            }

            #${TRANSFER_MODAL_ID}.tm-open .tm-transfer-dialog {
                transform: translateY(0) scale(1);
            }

            .tm-transfer-form {
                display: grid;
                gap: 14px;
                padding: 18px;
            }

            .tm-transfer-form .tm-field {
                margin: 0;
            }

            .tm-transfer-summary {
                padding: 12px 13px;
                border: 1px solid #bbf7d0;
                border-radius: 11px;
                background: var(--tmx-green-soft);
                color: var(--tmx-green-ink);
                font-size: 12.5px;
                line-height: 1.45;
            }

            .tm-transfer-actions {
                display: flex;
                justify-content: flex-end;
                gap: 9px;
                padding-top: 4px;
            }

            .tm-transfer-actions button {
                min-height: 38px;
                padding: 8px 16px;
                border-radius: 10px;
                cursor: pointer;
                font: 700 12.5px var(--tmx-font);
                transition: background-color .15s ease, border-color .15s ease;
            }

            .tm-transfer-cancel {
                border: 1px solid var(--tmx-line-2);
                background: #fff;
                color: var(--tmx-ink-2);
            }

            .tm-transfer-cancel:hover {
                background: var(--tmx-soft);
            }

            .tm-transfer-submit {
                border: 1px solid var(--tmx-accent);
                background: var(--tmx-accent);
                color: #fff;
                box-shadow: 0 6px 14px -6px rgba(37, 99, 235, .7);
            }

            .tm-transfer-submit:hover {
                background: var(--tmx-accent-ink);
            }

            /* ---------- Sync ---------- */

            tr.tm-sync-done > td {
                background-color: #dcfce7 !important;
                transition: background-color .2s ease;
            }

            tr.tm-sync-done > td:first-child {
                box-shadow: inset 3px 0 0 var(--tmx-green);
            }

            .tm-sync-checkbox {
                margin-right: 8px;
                vertical-align: middle;
                cursor: pointer;
                width: 15px;
                height: 15px;
                accent-color: var(--tmx-green);
            }

            @media (prefers-reduced-motion: reduce) {
                #${PANEL_ID},
                #${BUTTON_ID},
                #${TRANSFER_MODAL_ID},
                .tm-transfer-dialog,
                .${TOAST_CLASS},
                .tm-tools-tab-content.tm-active {
                    transition: none !important;
                    animation: none !important;
                }
            }

            @media (max-width: 640px) {
                #${BUTTON_ID} {
                    top: auto;
                    bottom: 84px;
                }

                #${PANEL_ID} {
                    top: 58px;
                    right: 8px;
                    width: calc(100vw - 16px);
                    max-height: calc(100vh - 72px);
                }

                .tm-source-columns-list,
                .tm-fields-row {
                    grid-template-columns: 1fr;
                }
            }
        `;

        document.head.appendChild(style);
    }

    function initialize() {
        if (pausedForCapture) return;
        injectStyles();

        if (String(PAGE_ID) === ACERTOS_PAGE_ID) {
            initializeAcertosTransfer();
            return;
        }

        const tables = getTargetTables();
        if (!tables.length) return;

        rebuildTables();
        refreshToolsPanel();
    }

    function scheduleInitialization() {
        if (rebuilding || pausedForCapture) return;
        window.clearTimeout(initializationTimer);
        initializationTimer = window.setTimeout(initialize, 140);
    }

    initialize();

    // Interface deste script e do script do Acompanhamento: mudanças nelas
    // não devem reconstruir a tabela.
    const IGNORED_UI_SELECTOR =
        `#${PANEL_ID}, #${BUTTON_ID}, ` +
        `#${TRANSFER_BUTTON_ID}, #${TRANSFER_MODAL_ID}, ` +
        `.${TOAST_CLASS}, ${FOREIGN_UI_SELECTOR}`;

    function isOwnInterfaceNode(node) {
        if (!(node instanceof Element)) return false;

        return Boolean(
            node.matches(`#${STYLE_ID}, ${IGNORED_UI_SELECTOR}`) ||
            node.closest(IGNORED_UI_SELECTOR)
        );
    }

    function stripTableEnhancements() {
        getTargetTables().forEach(table => {
            removeWeeklyTotalRows(table);
            removeCalculatedCells(table);
            removeFortyDaysCells(table);
            table.querySelectorAll('.tm-week-sort-icon, .tm-sync-checkbox')
                .forEach(element => element.remove());
        });
    }

    function setFloatingButtonPaused(paused) {
        const button = document.getElementById(BUTTON_ID);
        if (!button) return;

        button.classList.toggle('tm-paused', paused);
        button.setAttribute('aria-disabled', String(paused));

        const label = button.querySelector('.tm-tools-main-label');
        if (label) label.textContent = paused ? 'Pausado' : 'Tabela';
    }

    function pauseForCapture() {
        window.clearTimeout(captureFailsafeTimer);
        captureFailsafeTimer = window.setTimeout(
            resumeAfterCapture,
            CAPTURE_FAILSAFE_MS
        );

        if (pausedForCapture) return;

        window.clearTimeout(initializationTimer);
        observer?.disconnect();
        closePanel();
        closeTransferModal();

        stripTableEnhancements();
        pausedForCapture = true;
        setFloatingButtonPaused(true);
        document.documentElement.dataset.lmFerramentas = 'pausado';
    }

    function resumeAfterCapture() {
        window.clearTimeout(captureFailsafeTimer);
        if (!pausedForCapture) return;

        pausedForCapture = false;
        document.documentElement.dataset.lmFerramentas = 'ativo';
        setFloatingButtonPaused(false);

        // Reconstrói na mesma tarefa: a tabela não chega a piscar.
        initialize();
        observePage();
    }

    document.addEventListener(CAPTURE_START_EVENT, pauseForCapture);
    document.addEventListener(CAPTURE_END_EVENT, resumeAfterCapture);
    document.documentElement.dataset.lmFerramentas = 'ativo';

    observer = new MutationObserver(mutations => {
        if (pausedForCapture) return;

        const hasExternalMutation = mutations.some(mutation => {
            if (
                mutation.target instanceof Element &&
                mutation.target.closest(IGNORED_UI_SELECTOR)
            ) {
                return false;
            }

            const changedNodes = [
                ...mutation.addedNodes,
                ...mutation.removedNodes
            ].filter(node => node.nodeType === Node.ELEMENT_NODE);

            return changedNodes.length === 0 ||
                changedNodes.some(node => !isOwnInterfaceNode(node));
        });

        if (hasExternalMutation) scheduleInitialization();
    });
    observePage();

    // O APEX pode estar no contexto da página, não no sandbox do Mestre.
    try {
        const pageApex = window.apex ||
            (typeof unsafeWindow !== 'undefined' ? unsafeWindow.apex : null);
        if (pageApex?.jQuery) {
            pageApex.jQuery(document).on('apexafterrefresh', scheduleInitialization);
        }
    } catch (error) {
        // O MutationObserver continua acompanhando as atualizações do relatório.
        console.warn('[TM Tabela] Evento APEX indisponível:', error);
    }

    document.addEventListener('keydown', event => {
        if (event.key === 'Escape') {
            closeTransferModal();
        }
    });

    window.addEventListener('storage', event => {
        if (
            event.key === FORTY_DAYS_STORAGE_KEY &&
            String(PAGE_ID) === PENDENTES_PAGE_ID &&
            !pausedForCapture
        ) {
            rebuildTables();
            refreshToolsPanel();
            showTemporaryMessage(
                'A coluna Feitas a 40 dias foi atualizada.'
            );
        }
    });
})();
