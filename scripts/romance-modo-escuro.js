// @central-id romance-modo-escuro
// @central-name Romance | Modo escuro
// @central-version 1.2.1
// @central-match https://sistema.romancemoda.com.br/*
// @central-enabled true

// Módulo Central GitHub: enviar para scripts/ do repositório.
// Não instalar separadamente no Tampermonkey.
// O Mestre executa em document-idle; a folha é aplicada assim que o módulo carrega.

(() => {
    'use strict';

    const { hostname, pathname, search } = location;
    if (hostname !== 'sistema.romancemoda.com.br') return;

    const appId = /^(?:2001|f100020002000)$/i;
    const friendlyPath = /(?:^|\/)r\/romance\/(?:2001|f100020002000)(?:\/|$)/i.test(pathname);
    const classicPath = /\/f\/?$/i.test(pathname);
    const routeApp = new URLSearchParams(search).get('p')?.split(':', 1)[0] ?? '';
    if (classicPath && routeApp && !appId.test(routeApp)) return;

    // A URL identifica a página clássica antes de o APEX escrever suas classes no HTML.
    const knownRoute = friendlyPath || (classicPath && appId.test(routeApp));
    const appRoot = knownRoute ? ':root' :
        ':root:is(.app-F100020002000, :has(> head > meta[name="app-alias"][content="F100020002000" i]))';
    const themeKey = 'romance-modo-escuro.tema';
    const toggleId = 'romance-theme-toggle';
    const moduleMarker = 'data-central-romance-modo-escuro';
    const centralInterface = '#central-github-interface';
    let darkEnabled = true;
    try {
        darkEnabled = localStorage.getItem(themeKey) !== 'light';
    } catch {
        // O botão continua funcionando nesta página quando o navegador bloqueia o armazenamento.
    }

    // A escolha salva vale desde o primeiro carregamento do CSS, antes de existir um cabeçalho.
    const root = `${appRoot}:where([data-romance-theme="dark"]${darkEnabled ? ', :not([data-romance-theme])' : ''})`;
    const sidebar = `${root} .t-Body-nav`;
    const navTree = `${sidebar} .t-TreeNav`;
    const collapsedNav = `${root} .js-navCollapsed .t-Body-nav .t-TreeNav`;
    const screen = 'screen and (forced-colors: none)';
    const base = '#111316';
    const panel = '#191c21';
    const text = '#edf0f4';
    const inlineStatusRules = Object.entries({
        red: 'red', darkred: 'red', crimson: 'red',
        green: 'green', darkgreen: 'green', limegreen: 'green',
        blue: 'blue', darkblue: 'blue', navy: 'blue',
        orange: 'amber', darkorange: 'amber',
        purple: 'purple', rebeccapurple: 'purple',
        black: 'text', '#000;': 'text', '#000000': 'text',
    }).map(([original, color]) => {
        const selectors = ['', ' ', ';', '; '].flatMap(prefix => {
            const operator = prefix.startsWith(';') ? '*=' : '^=';
            return ['', ' '].map(space => `[style${operator}"${prefix}color:${space}${original}" i]`);
        });
        return `${root} :is(${selectors.join(',')}):not(${centralInterface}, ${centralInterface} *) { color: var(--romance-${color}) !important; }`;
    }).join('\n');

    const readyProperty = '--romance-userscript-ready';
    const style = `
${appRoot} { ${readyProperty}: 1 !important; }
${appRoot} #${toggleId} .romance-theme-icon {
    display: inline-grid;
    place-items: center;
    inline-size: 1em;
    block-size: 1em;
    font: 1.125rem/1 "Segoe UI Symbol", sans-serif;
}
@media ${screen} {
    ${root} {
        --romance-base: ${base};
        --romance-panel: ${panel};
        --romance-raised: #23272e;
        --romance-hover: #2a333e;
        --romance-selected: #233d58;
        --romance-line: #414852;
        --romance-text: ${text};
        --romance-muted: #b8c1cd;
        --romance-blue: #91c9ff;
        --romance-green: #7ee2a0;
        --romance-red: #ff929a;
        --romance-amber: #ffcf73;
        --romance-purple: #d8b0ff;
        --romance-nav: #151b24;
        --romance-nav-hover: #232f40;
        --romance-nav-active: #263e59;
        --romance-nav-text: #e4ecf6;
        --romance-nav-icon: #aebed2;
        --romance-nav-accent: #92c8ff;
        color-scheme: dark !important;
        background-color: var(--romance-base) !important;
        color: var(--romance-text) !important;
    }

    ${root}, ${root} body {
        --ut-body-background-color: var(--romance-base) !important;
        --ut-body-text-color: var(--romance-text) !important;
        --ut-component-background-color: var(--romance-panel) !important;
        --ut-component-text-default-color: var(--romance-text) !important;
        --ut-component-text-muted-color: var(--romance-muted) !important;
        --ut-component-border-color: var(--romance-line) !important;
        --ut-link-text-color: var(--romance-blue) !important;
        --ut-header-background-color: var(--romance-panel) !important;
        --ut-header-text-color: var(--romance-text) !important;
        --ut-region-background-color: var(--romance-panel) !important;
        --ut-region-text-color: var(--romance-text) !important;
        --ut-region-border-color: var(--romance-line) !important;
        --ut-field-input-background-color: var(--romance-base) !important;
        --ut-field-input-text-color: var(--romance-text) !important;
        --ut-field-input-border-color: var(--romance-line) !important;
        --ut-palette-danger: var(--romance-red) !important;
        --ut-palette-success: var(--romance-green) !important;
        --ut-palette-warning: var(--romance-amber) !important;
        --ut-palette-info: var(--romance-blue) !important;
        --ut-palette-danger-contrast: var(--romance-base) !important;
        --ut-palette-success-contrast: var(--romance-base) !important;
        --ut-palette-warning-contrast: var(--romance-base) !important;
        --ut-palette-info-contrast: var(--romance-base) !important;
        --oj-core-text-color-primary: var(--romance-text) !important;
        --oj-core-text-color-secondary: var(--romance-muted) !important;
        --oj-core-bg-color-content: var(--romance-panel) !important;
    }

    ${root} :is(body, .t-Body, .t-Body-main, .t-Body-content, .t-Body-title,
                .t-Body-fullContent, .t-Body-contentInner, .t-Body-mainContent, .t-Login-container,
                .t-Dialog, .t-Dialog-body) {
        background-color: var(--romance-base) !important;
        color: var(--romance-text) !important;
    }

    ${root} :is(.t-Header, .t-Header-branding, .t-Header-nav,
                .t-Body-actions, .t-Region, .t-Region-bodyWrap, .t-Region-body,
                .t-ContentBlock, .t-Login-region, .t-Login-body, .t-Footer,
                .t-Cards--basic .t-Card-wrap, .a-CardView, .t-MediaList, .t-Comments,
                .t-Wizard, .a-IRR, .a-IRR-content, .a-IRR-table, .a-IG, .a-GV,
                .a-IG-content, .a-GV-table, .a-IRR-container, .a-IRR-fullView,
                .a-IRR-singleRowView, .t-Report, .t-Report-wrap, .t-Report-report, .a-Menu-content,
                .a-PopupLOV, .a-PopupLOV-results, .a-Combobox-list, .a-Popup,
                .ui-dialog, .ui-dialog-content, .ui-tooltip, .ui-datepicker,
                .a-DatePicker-calendar, .oj-popup-content) {
        background-color: var(--romance-panel) !important;
        border-color: var(--romance-line) !important;
        color: var(--romance-text) !important;
    }

    ${root} :is(.t-Header-branding, .t-Header-nav, .a-IRR-toolbar, .a-IRR-paginationWrap,
                .a-IG-toolbar, .a-GV-header, .t-Report-colHead) {
        background-image: none !important;
    }

    ${root} :is(.t-Region-header, .t-Region-buttons, .t-Dialog-header, .t-Dialog-footer,
                .ui-dialog-titlebar, .ui-dialog-buttonpane, .ui-datepicker-header,
                .a-IRR-toolbar, .a-IRR-controls, .a-IRR-paginationWrap, .a-IG-header,
                .a-IG-toolbar, .a-GV-footer, .a-GV-header, .t-Report-colHead,
                .a-IRR-header, .a-IRR-header--group, .a-GV-cell.a-GV-controlBreak,
                .a-IRR-controlBreak, .a-IRR-aggregate, .a-IRR-sortWidget, .a-Chip,
                .a-IRR-table tfoot, .t-Report-pagination, .t-ButtonRegion,
                .t-BreadcrumbRegion, .t-TabsRegion .t-Tabs, .a-Tabs,
                .t-StickyWidget, .a-Toolbar, .a-IRR-notify, .t-Body-info) {
        background-color: var(--romance-raised) !important;
        border-color: var(--romance-line) !important;
        color: var(--romance-text) !important;
    }

    ${root} :is(.t-Region-title, .t-Login-title, .t-Form-label, .t-Form-itemText,
                .apex-item-display-only, .a-Menu-label,
                .a-IRR-headerLabel, .a-IRR-headerLink) {
        color: var(--romance-text) !important;
    }

    ${root} :is(.t-Form-helpText, .a-IRR-pagination-label, .t-Footer-apexVersion,
                .a-CardView-subTitle, .a-CardView-subContent, .t-Form-inlineHelp) {
        color: var(--romance-muted) !important;
    }

    ${root} :is(.a-IRR-table td, .a-GV-cell, .t-Report-cell) {
        border-color: var(--romance-line) !important;
    }

    ${root} :is(.a-IRR-table tbody td, .a-GV-cell, .t-Report-cell):not([style*="background" i],
                [bgcolor], .a-GV-controlBreak, .is-selected, .is-active, [class*="u-color"]) {
        background-color: var(--romance-panel) !important;
    }

    ${root} :is(.a-IRR-table tbody tr, .a-GV-row, .t-Report-report tbody tr) {
        color: var(--romance-text) !important;
    }

    ${root} :is(.a-IRR-table, .a-GV-table, .t-Report-report) tr:hover > td:not([style*="background" i],
                [bgcolor], .is-selected, .is-active, [class*="u-color"]),
    ${root} .a-Menu-item.is-focused {
        background-color: var(--romance-hover) !important;
    }

    ${root} :is(.a-GV-row.is-selected > .a-GV-cell, .a-GV-cell.is-selected,
                .t-Tabs-item.is-active .t-Tabs-link,
                .a-Tabs-item.a-Tabs-selected .a-Tabs-link, [role="option"][aria-selected="true"]) {
        background-color: var(--romance-selected) !important;
        color: var(--romance-text) !important;
    }

    ${root} :is(input:not([type]), input[type="text"], input[type="search"], input[type="number"],
                input[type="password"], input[type="email"], input[type="url"], input[type="tel"],
                input[type="date"], input[type="datetime-local"], input[type="time"],
                select, textarea, .a-Combobox, .apex-item-group--popup-lov):not(${centralInterface} *) {
        background-color: var(--romance-base) !important;
        border-color: var(--romance-line) !important;
        color: var(--romance-text) !important;
        caret-color: var(--romance-text) !important;
    }

    ${root} :is(input, textarea):not(${centralInterface} *)::placeholder { color: var(--romance-muted) !important; }
    ${root} :is(input[type="checkbox"], input[type="radio"]):not(${centralInterface} *) { accent-color: var(--romance-blue); }
    ${root} :is(a[href], .t-LinksList-link):not(${centralInterface} *) { color: var(--romance-blue) !important; }

    ${root} :is(.t-Button, .a-Button, .ui-button):not(.t-Button--noUI, .t-Button--link,
              .t-Button--simple, .t-Button--header, .t-Button--hot, .a-Button--hot,
              .t-Button--danger, .t-Button--success, .t-Button--warning, .t-Button--primary) {
        background-color: var(--romance-raised) !important;
        border-color: var(--romance-line) !important;
        color: var(--romance-text) !important;
    }

    ${root} :is(.t-Button--header, .t-Button--noUI) { color: var(--romance-text) !important; }
    ${root} :is(.t-Button--hot, .a-Button--hot, .t-Button--primary) {
        background-color: #1e558c !important;
        border-color: #5180b1 !important;
        color: #fff !important;
    }

    ${root} :is(.t-Button--danger, .t-Alert--danger, .t-Alert--error, .a-Alert--danger) {
        background-color: #44262d !important;
        border-color: #a75b65 !important;
        color: var(--romance-red) !important;
    }
    ${root} :is(.t-Button--success, .t-Alert--success, .a-Alert--success) {
        background-color: #1c3828 !important;
        border-color: #4d8762 !important;
        color: var(--romance-green) !important;
    }
    ${root} :is(.t-Button--warning, .t-Alert--warning, .a-Alert--warning) {
        background-color: #3d301b !important;
        border-color: #906a30 !important;
        color: var(--romance-amber) !important;
    }
    ${root} :is(.t-Alert--info, .a-Alert--info) {
        background-color: var(--romance-selected) !important;
        border-color: #5180b1 !important;
        color: var(--romance-blue) !important;
    }

    ${root} :is(.u-danger-text, .u-color-danger-text, .a-Form-error, .t-Form-error) {
        color: var(--romance-red) !important;
    }
    ${root} :is(.u-success-text, .u-color-success-text) { color: var(--romance-green) !important; }
    ${root} :is(.u-warning-text, .u-color-warning-text) { color: var(--romance-amber) !important; }
    ${root} :is(.u-info-text, .u-color-info-text) { color: var(--romance-blue) !important; }
    ${inlineStatusRules}

    ${sidebar}, ${navTree} {
        background-color: var(--romance-nav) !important;
        border-color: #344257 !important;
        color: var(--romance-nav-text) !important;
        scrollbar-color: #4b5d74 var(--romance-nav);
    }

    ${navTree} :is(.a-TreeView-node, .a-TreeView-content, .a-TreeView-label, a[href]) {
        color: var(--romance-nav-text) !important;
    }

    ${navTree} :is(.fa, .t-Icon, .a-Icon, .a-TreeView-toggle) {
        color: var(--romance-nav-icon) !important;
    }

    ${navTree} :is(ul, .a-TreeView-node, .a-TreeView-content, .a-TreeView-row, .a-TreeView-toggle) {
        background-color: transparent !important;
    }

    ${navTree} :is(.a-TreeView-row.is-hover, .a-TreeView-row.is-focused,
                   .a-TreeView-node:has(> .a-TreeView-content:is(.is-hover, .is-focused)) > .a-TreeView-row) {
        background-color: var(--romance-nav-hover) !important;
    }

    ${navTree} :is(.a-TreeView-row:is(.is-selected, .is-current),
                   .a-TreeView-node:is(.is-selected, .is-current, [aria-selected="true"]) > .a-TreeView-row,
                   .a-TreeView-node:has(> .a-TreeView-content:is(.is-selected, .is-current,
                       [aria-selected="true"]), > .a-TreeView-content [aria-current="page"]) > .a-TreeView-row) {
        background-color: var(--romance-nav-active) !important;
    }

    ${navTree} :is(.a-TreeView-row:is(.is-selected, .is-current) + .a-TreeView-content,
                   .a-TreeView-content:is(.is-selected, .is-current, [aria-selected="true"]))
                :is(.a-TreeView-label, .fa, .a-Icon, .t-Icon),
    ${navTree} .a-TreeView-label[aria-current="page"] {
        color: var(--romance-nav-accent) !important;
    }

    ${navTree} .a-TreeView-badge {
        background-color: #2a3b50 !important;
        color: #d9eaff !important;
    }

    /* O APEX conserva a posição, a área clicável e o controle de foco do menu. */
    ${collapsedNav} .a-TreeView-label {
        opacity: 0 !important;
    }

    /* O balão personalizado do Romance sai da faixa de ícones no hover. */
    ${collapsedNav} .a-TreeView-node--topLevel > .a-TreeView-content.is-hover .a-TreeView-label {
        pointer-events: none !important;
    }

    ${navTree} .a-TreeView-content:focus-visible,
    ${collapsedNav} .a-TreeView-content:has(.a-TreeView-label:focus-visible) {
        outline: 2px solid var(--romance-nav-accent) !important;
        outline-offset: -2px !important;
    }

    ${root} [style*="--romance-before-surface"]::before {
        background-color: var(--romance-before-surface) !important;
    }
    ${root} [style*="--romance-after-surface"]::after {
        background-color: var(--romance-after-surface) !important;
    }
    ${root} [style*="--romance-before-gradient"]::before {
        background-image: var(--romance-before-gradient) !important;
    }
    ${root} [style*="--romance-after-gradient"]::after {
        background-image: var(--romance-after-gradient) !important;
    }

    ${root} :focus-visible:not(${centralInterface} *) {
        outline: 2px solid var(--romance-blue) !important;
        outline-offset: 2px;
    }

    ${root} ${centralInterface} { color-scheme: light; }
    ${root} ::selection { background: #345d88; color: #fff; }
}
`;

    function addManagerStyle() {
        if (typeof GM_addStyle === 'function') {
            try {
                GM_addStyle(style);
                return true;
            } catch {
                // Versões sem a API ainda podem usar uma folha do próprio documento.
            }
        }
        return false;
    }

    function addStyleElement() {
        const target = document.head ?? document.documentElement;
        if (!target) return;
        const element = document.createElement('style');
        element.textContent = style;
        target.append(element);
    }

    function addConstructedStyle() {
        // A folha pode ser instalada mesmo antes de o elemento <html> existir.
        if ('adoptedStyleSheets' in document && typeof CSSStyleSheet === 'function') {
            try {
                const sheet = new CSSStyleSheet();
                sheet.replaceSync(style);
                document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
                return document.adoptedStyleSheets.includes(sheet);
            } catch {
                // Alguns navegadores não aceitam folhas construídas no contexto da extensão.
            }
        }
        return false;
    }

    function createContrastController() {
        const media = matchMedia(screen);
        // O menu lateral usa somente a folha acima para manter os estados nativos do APEX.
        const excluded = `script, style, link, template, noscript, img, picture, svg, canvas, video, audio, iframe, object, embed, oj-chart, oj-spark-chart, .t-Body-nav, ${centralInterface}`;
        const controls = 'button, input:not([type="hidden"]), select, textarea, [role="button"], [role="option"], .fa, .a-Icon, .t-Icon';
        const interaction = `a[href], ${controls}, .t-Card-wrap, .a-CardView-item`;
        const colorFunction = /\b(?:rgba?|hsla?|hwb|color|oklch|oklab|lch|lab)\([^()]*\)|\btransparent\b/gi;
        const pureGradient = /^(?:repeating-)?(?:linear|radial|conic)-gradient\(/i;
        const rasterLayer = /\b(?:url|src|image|(?:-webkit-)?image-set|cross-fade|element|paint)\(/i;
        const transparent = [0, 0, 0, 0];
        const white = [255, 255, 255, 1];
        const black = [0, 0, 0, 1];
        const pageColor = hexColor(base);
        const panelColor = hexColor(panel);
        const lightText = hexColor(text);
        const colors = new Map();
        const pending = new Set();
        const overrides = new Map();
        const lastStyle = new WeakMap();
        const fromSRGB = Array.from({ length: 256 }, (_, index) => {
            const value = index / 255;
            return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
        });
        let canvas;
        let frame = 0;
        let printing = false;

        function hexColor(value) {
            return [1, 3, 5].map(start => parseInt(value.slice(start, start + 2), 16)).concat(1);
        }

        function readColor(value) {
            if (colors.has(value)) return colors.get(value);
            const match = /^rgba?\(\s*([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\s*\)$/i.exec(value);
            let color;
            if (match) {
                color = [Math.round(+match[1]), Math.round(+match[2]), Math.round(+match[3]), +(match[4] ?? 1)];
            } else if (value === 'transparent') {
                color = transparent;
            } else if (value && CSS.supports('color', value)) {
                canvas ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true });
                if (canvas) {
                    canvas.clearRect(0, 0, 1, 1);
                    canvas.fillStyle = value;
                    canvas.fillRect(0, 0, 1, 1);
                    const [r, g, b, alpha] = canvas.getImageData(0, 0, 1, 1).data;
                    color = [r, g, b, alpha / 255];
                }
            }
            if (colors.size >= 2048) colors.clear();
            colors.set(value, color);
            return color;
        }

        function toCSS([r, g, b, alpha]) {
            return alpha === 1 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${alpha})`;
        }

        function luminance([r, g, b]) {
            return 0.2126 * fromSRGB[r] + 0.7152 * fromSRGB[g] + 0.0722 * fromSRGB[b];
        }

        function chroma([r, g, b]) {
            return Math.max(r, g, b) - Math.min(r, g, b);
        }

        function blend(from, to, proportion) {
            return [0, 1, 2].map(index => Math.round(from[index] + (to[index] - from[index]) * proportion)).concat(1);
        }

        function visibleColor(foreground, background) {
            if (foreground[3] === 0) return background;
            if (foreground[3] === 1) return foreground;
            return blend(background, foreground, foreground[3]);
        }

        function contrast(color, backgroundLuminance) {
            const lightness = luminance(color);
            return (Math.max(lightness, backgroundLuminance) + 0.05) /
                   (Math.min(lightness, backgroundLuminance) + 0.05);
        }

        function readableInk(color, background) {
            if (!color?.[3]) return null;
            const lightness = luminance(background);
            if (contrast(visibleColor(color, background), lightness) >= 4.8) return null;
            const toward = contrast(white, lightness) >= 5.5 ? white : black;
            if (toward === white && chroma(color) < 12) return lightText;

            let low = 0;
            let high = 1;
            for (let step = 0; step < 8; step++) {
                const middle = (low + high) / 2;
                if (contrast(blend(color, toward, middle), lightness) >= 5.5) high = middle;
                else low = middle;
            }
            return blend(color, toward, high);
        }

        function darkSurface(color, background) {
            if (!color?.[3]) return null;
            const saturation = chroma(color);
            if (luminance(visibleColor(color, background)) <= (saturation < 28 ? 0.105 : 0.14)) return null;
            const tint = saturation < 14 ? 0.025 : 0.10 + 0.23 * saturation / 255;
            const shaded = blend(panelColor, color, tint);
            shaded[3] = color[3];
            return shaded;
        }

        function inspectSurface(computed, inherited, adjust) {
            const changes = [];
            const image = computed.backgroundImage;
            const gradient = pureGradient.test(image) && !rasterLayer.test(image);
            if (computed.backgroundClip.includes('text')) {
                if (adjust && gradient && !inherited.image) {
                    const recolored = image.replace(colorFunction, token => {
                        const ink = readableInk(readColor(token), inherited.color);
                        return ink ? toCSS(ink) : token;
                    });
                    if (recolored !== image) changes.push(['background-image', recolored]);
                }
                return { ...inherited, changes };
            }

            const original = readColor(computed.backgroundColor) ?? transparent;
            const solid = adjust ? darkSurface(original, inherited.color) : null;
            if (solid) changes.push(['background-color', toCSS(solid)]);
            const background = visibleColor(solid ?? original, inherited.color);
            let brightest = background;
            let brightestValue = luminance(background);
            if (gradient) {
                const recolored = image.replace(colorFunction, token => {
                    const stop = readColor(token);
                    if (!stop) return token;
                    const replacement = adjust ? darkSurface(stop, background) : null;
                    const visible = visibleColor(replacement ?? stop, background);
                    const value = luminance(visible);
                    if (value > brightestValue) {
                        brightest = visible;
                        brightestValue = value;
                    }
                    return replacement ? toCSS(replacement) : token;
                });
                if (recolored !== image) changes.push(['background-image', recolored]);
            }
            return { color: brightest, image: (image !== 'none' && !gradient) || (original[3] < 1 && inherited.image), changes };
        }

        function inspectInk(element, computed, backdrop, changes) {
            if (backdrop.image) return;
            let hasText = element.matches(controls);
            for (let child = element.firstChild; child && !hasText; child = child.nextSibling) {
                hasText = child.nodeType === Node.TEXT_NODE && Boolean(child.nodeValue.trim());
            }
            if (!hasText) return;

            const color = readColor(computed.color);
            const fill = readColor(computed.webkitTextFillColor);
            if (fill && !fill[3]) return;
            const independentFill = fill && (fill !== color || element.style.getPropertyValue('-webkit-text-fill-color'));
            if (independentFill) {
                const adjustedFill = readableInk(fill, backdrop.color);
                if (adjustedFill) changes.push(['-webkit-text-fill-color', toCSS(adjustedFill)]);
            }
            const ink = readableInk(color, backdrop.color);
            if (ink) {
                changes.push(['color', toCSS(ink)]);
                if (fill && !independentFill) changes.push(['-webkit-text-fill-color', 'currentColor']);
            }
        }

        function inspectDecoration(element, computed, backdrop, changes) {
            for (const side of ['top', 'bottom']) {
                if (parseFloat(computed.getPropertyValue(`border-${side}-width`)) < 2) continue;
                const color = readColor(computed.getPropertyValue(`border-${side}-color`));
                if (color && chroma(color) < 28 && luminance(visibleColor(color, backdrop.color)) > 0.55) {
                    changes.push([`border-${side}-color`, '#424c59']);
                }
            }
            const shadow = computed.boxShadow;
            if (shadow.includes('inset')) {
                const shaded = shadow.replace(colorFunction, token => {
                    const color = readColor(token);
                    if (color && chroma(color) < 28 && luminance(visibleColor(color, backdrop.color)) > 0.55) {
                        return toCSS([43, 50, 60, color[3]]);
                    }
                    return token;
                });
                if (shaded !== shadow) changes.push(['box-shadow', shaded]);
            }
            if (!['relative', 'absolute', 'fixed', 'sticky'].includes(computed.position)) return;
            for (const name of ['before', 'after']) {
                const pseudo = getComputedStyle(element, `::${name}`);
                if (pseudo.content === 'none' || pseudo.content === 'normal' || pseudo.maskImage !== 'none') continue;
                if (pseudo.content !== '""' && pseudo.content !== "''") continue;
                const surface = inspectSurface(pseudo, backdrop, true);
                for (const [property, value] of surface.changes) {
                    const suffix = property === 'background-color' ? 'surface' : 'gradient';
                    changes.push([`--romance-${name}-${suffix}`, value]);
                }
            }
        }

        function rememberStyle(element) {
            const value = element.getAttribute('style');
            lastStyle.set(element, value);
        }

        function restore(element) {
            const snapshot = overrides.get(element);
            if (!snapshot) return;
            overrides.delete(element);
            const inline = element.style;
            for (const [name, value, priority, applied] of snapshot.properties) {
                if (inline.getPropertyValue(name) !== applied || inline.getPropertyPriority(name) !== 'important') continue;
                if (value) inline.setProperty(name, value, priority);
                else inline.removeProperty(name);
            }
            if (!snapshot.hadStyle && !inline.length) element.removeAttribute('style');
            rememberStyle(element);
        }

        function apply(element, changes) {
            const inline = element.style;
            const hadStyle = element.hasAttribute('style');
            const properties = [];
            for (const [name, value] of changes) {
                const original = inline.getPropertyValue(name);
                const priority = inline.getPropertyPriority(name);
                if (original === value && priority === 'important') continue;
                inline.setProperty(name, value, 'important');
                properties.push([name, original, priority, inline.getPropertyValue(name)]);
            }
            if (properties.length) overrides.set(element, { hadStyle, properties });
            rememberStyle(element);
        }

        function collect() {
            const elements = [];
            for (const element of pending) {
                if (!element.isConnected || element.closest(excluded)) continue;
                let covered = false;
                for (let parent = element.parentElement; parent && !covered; parent = parent.parentElement) {
                    covered = pending.has(parent);
                }
                if (covered) continue;
                elements.push(element);
                const walker = document.createTreeWalker(element, NodeFilter.SHOW_ELEMENT, node =>
                    node.matches(excluded) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT);
                for (let child = walker.nextNode(); child; child = walker.nextNode()) elements.push(child);
            }
            pending.clear();
            return elements;
        }

        function flush() {
            frame = 0;
            if (!darkEnabled || !media.matches || printing) return;
            const elements = collect();
            const seen = new Map();
            const plans = new Map();

            function inheritedSurface(element) {
                if (!element || element === document.documentElement) return { color: pageColor, image: false };
                if (!seen.has(element)) {
                    const inherited = inheritedSurface(element.parentElement);
                    seen.set(element, inspectSurface(getComputedStyle(element), inherited, false));
                }
                return seen.get(element);
            }

            // Agrupa as mudanças em três fases para evitar recalcular estilos a cada elemento.
            for (const element of elements) restore(element);
            for (const element of elements) {
                const computed = getComputedStyle(element);
                if (computed.display === 'none') continue;
                const surface = inspectSurface(computed, inheritedSurface(element.parentElement), true);
                const { changes } = surface;
                seen.set(element, surface);
                inspectInk(element, computed, surface, changes);
                inspectDecoration(element, computed, surface, changes);
                if (changes.length) plans.set(element, changes);
            }
            for (const [element, changes] of plans) apply(element, changes);
        }

        function queue(element) {
            if (!darkEnabled || !media.matches || printing || !element?.isConnected || element.closest(excluded)) return;
            pending.add(element);
            if (!frame) frame = requestAnimationFrame(flush);
        }

        function restorePage() {
            cancelAnimationFrame(frame);
            frame = 0;
            pending.clear();
            for (const element of overrides.keys()) restore(element);
        }

        const observer = new MutationObserver(records => {
            let removed = false;
            for (const { type, target, attributeName, addedNodes, removedNodes } of records) {
                if (type === 'attributes') {
                    if (attributeName !== 'style' || !lastStyle.has(target) || lastStyle.get(target) !== target.getAttribute('style')) {
                        queue(target === document.documentElement ? document.body : target);
                    }
                    continue;
                }
                const element = type === 'characterData' ? target.parentElement : target;
                if (element?.localName === 'style') {
                    queue(document.body);
                    continue;
                }
                if (type === 'characterData') {
                    queue(element);
                    continue;
                }
                for (const node of addedNodes) {
                    if (node.nodeType === Node.TEXT_NODE) queue(element);
                    if (node.nodeType === Node.ELEMENT_NODE) queue(node.localName === 'style' ? document.body : node);
                }
                for (const node of removedNodes) {
                    if (node.nodeType === Node.TEXT_NODE) queue(element);
                    if (node.matches?.('style, link[rel~="stylesheet"]')) queue(document.body);
                    if (node.nodeType === Node.ELEMENT_NODE) removed = true;
                }
            }
            if (removed) {
                for (const element of overrides.keys()) {
                    if (!element.isConnected) restore(element);
                }
            }
        });
        document.addEventListener('load', event => {
            if (event.target.matches?.('link[rel~="stylesheet"]')) queue(document.body);
        }, true);
        for (const type of ['focusin', 'focusout', 'pointerover', 'pointerout']) {
            document.addEventListener(type, event => {
                const element = event.target.closest?.(interaction);
                if (element && !(event.relatedTarget instanceof Node && element.contains(event.relatedTarget))) queue(element);
            }, true);
        }
        media.addEventListener('change', () => {
            if (media.matches) queue(document.body);
            else restorePage();
        });
        window.addEventListener('beforeprint', () => {
            printing = true;
            restorePage();
        });
        window.addEventListener('afterprint', () => {
            printing = false;
            queue(document.body);
        });

        return enabled => {
            if (enabled) {
                observer.observe(document.documentElement, {
                    subtree: true, childList: true, characterData: true, attributes: true,
                    attributeFilter: ['class', 'id', 'style', 'hidden', 'open', 'bgcolor', 'color', 'aria-selected', 'aria-current'],
                });
                queue(document.body);
            } else {
                observer.disconnect();
                restorePage();
            }
        };
    }

    function installThemeToggle(changeTheme) {
        const item = document.createElement('li');
        item.className = 't-NavigationBar-item';
        const button = document.createElement('button');
        button.id = toggleId;
        button.type = 'button';
        button.className = 't-Button t-Button--icon t-Button--noUI t-Button--header t-Button--navBar';
        button.setAttribute('aria-label', 'Modo escuro');
        const icon = document.createElement('span');
        icon.className = 'romance-theme-icon';
        icon.setAttribute('aria-hidden', 'true');
        button.append(icon);
        item.append(button);

        function positionButton() {
            const header = document.querySelector('.t-Header');
            const user = header?.querySelector('.t-Button--headerUser');
            const userItem = user?.closest('li.t-NavigationBar-item');
            if (!userItem || (item.isConnected && item.nextElementSibling === userItem)) return;
            const existing = document.getElementById(toggleId);
            if (existing && existing !== button) return;
            userItem.before(item);
        }

        button.addEventListener('click', () => {
            changeTheme(!darkEnabled);
            try {
                localStorage.setItem(themeKey, darkEnabled ? 'dark' : 'light');
            } catch {
                // A preferência da página já foi aplicada.
            }
        });

        positionButton();
        // Reutiliza o mesmo botão se o APEX reconstruir o cabeçalho.
        new MutationObserver(() => {
            if (!item.isConnected || !item.nextElementSibling?.querySelector('.t-Button--headerUser')) {
                positionButton();
            }
        }).observe(document.body, { childList: true, subtree: true });

        return () => {
            button.setAttribute('aria-pressed', String(darkEnabled));
            button.title = darkEnabled ? 'Desativar modo escuro' : 'Ativar modo escuro';
            icon.textContent = darkEnabled ? '☼' : '☾';
        };
    }

    function onReady() {
        const html = document.documentElement;
        if (!document.body || !html?.matches(appRoot)) return;
        // Evita duas instâncias, inclusive se o userscript original ainda estiver ativo.
        if (html.hasAttribute(moduleMarker) || html.hasAttribute('data-romance-theme') ||
            document.getElementById(toggleId)) return;
        html.setAttribute(moduleMarker, '1');
        const managerRequested = addManagerStyle();
        if (!managerRequested && !addConstructedStyle()) addStyleElement();
        const styleIsActive = () => getComputedStyle(html).getPropertyValue(readyProperty).trim() === '1';
        if (!styleIsActive()) {
            if (!managerRequested) addManagerStyle();
            if (!styleIsActive() && !addConstructedStyle()) addStyleElement();
        }
        const setContrast = createContrastController();
        const updateButton = installThemeToggle(setTheme);

        function setTheme(enabled) {
            darkEnabled = enabled;
            html.setAttribute('data-romance-theme', enabled ? 'dark' : 'light');
            setContrast(enabled);
            updateButton();
        }

        setTheme(darkEnabled);
        window.addEventListener('storage', event => {
            if (event.key === themeKey) setTheme(event.newValue !== 'light');
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', onReady, { once: true });
    } else {
        onReady();
    }
})();
