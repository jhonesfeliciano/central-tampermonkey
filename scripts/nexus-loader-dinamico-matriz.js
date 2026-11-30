// @central-id nexus-loader-dinamico-matriz
// @central-name NEXUS Loader Dinâmico - MATRIZ
// @central-version 1.1.0
// @central-match https://sistema.romancemoda.com.br/*
// @central-match http://sistema.romancemoda.com.br/*
// @central-enabled true

// Módulo compatível com a Central GitHub V1.8. Não instale isoladamente.
// O release e o manifest.json do NEXUS continuam sendo lidos do repositório original.
// API.storage isola os caches deste módulo dos caches de outros módulos da Central.
// Mantenha apenas a versão da Central OU o userscript original ativo, nunca ambos.
((GM_getValue, GM_setValue, GM_deleteValue) => {
(() => {
    'use strict';

    const CONFIG = {
        branch: 'main',
        repo: 'jhonesfeliciano/nexus-tampermonkey',
        firebaseBase: 'https://acompanhamentos-reta-final-default-rtdb.firebaseio.com',
        mainDataPath: 'Ciclo-semanas-setores',
        integrationPath: 'Ciclo-semanas-integracao',
        pageId: '297',
        timeoutMs: 30000,
        minCodeBytes: 2000,
        chooserId: 'nexus-matriz-loader-chooser',
        chooserStyleId: 'nexus-matriz-loader-chooser-style',
        lastChannelKey: 'nexusLoaderMatrizLastChannel',
        channels: {
            teresina: {
                label: 'TERESINA',
                pendingKey: 'ciclosNotasPerdidasPendingCapture_teresina_V1',
                cacheKey: 'nexusLoaderCache_matriz_teresina'
            },
            palmas: {
                label: 'PALMAS',
                pendingKey: 'ciclosNotasPerdidasPendingCapture_palmas_V1',
                cacheKey: 'nexusLoaderCache_matriz_palmas'
            }
        }
    };

    let channelLoaded = '';
    let bootstrapping = false;

    registerMenus();
    waitForTargetPage(120000)
        .then(found => {
            if (!found) {
                console.info('[NEXUS Loader/MATRIZ] Página 297 não detectada; loader permaneceu inativo nesta aba.');
                return;
            }
            return bootstrap();
        })
        .catch(error => {
            console.error('[NEXUS Loader/MATRIZ]', error);
            showChooser(`Falha ao iniciar: ${error.message || error}`, 'error');
        });

    async function bootstrap() {
        if (bootstrapping || channelLoaded) return;
        bootstrapping = true;
        try {
            // 1) Se houve reload durante uma captura, retoma obrigatoriamente o mesmo canal.
            const resumed = findPendingLocalCapture();
            if (resumed) {
                console.info(`[NEXUS Loader/MATRIZ] Retomando captura local de ${labelOf(resumed)}.`);
                await loadChannel(resumed, 'captura local pendente');
                return;
            }

            // 2) Procura uma solicitação pendente no Firebase e tenta descobrir o ecossistema.
            const detection = await detectPendingRequestChannel();
            if (detection.channel) {
                console.info(`[NEXUS Loader/MATRIZ] Solicitação detectada para ${labelOf(detection.channel)}.`, detection.request || '');
                await loadChannel(detection.channel, 'solicitação pendente no Firebase');
                return;
            }

            // 3) Se não houver solicitação, ou se houver ambiguidade, a Matriz escolhe manualmente.
            const message = detection.ambiguous
                ? `Existe uma solicitação para “${detection.request?.profile || 'distribuidor'}”, mas esse nome foi encontrado em mais de um perfil. Escolha TERESINA ou PALMAS.`
                : 'Nenhuma solicitação pendente foi identificada. Escolha qual perfil a Matriz deve operar nesta página.';
            showChooser(message, detection.ambiguous ? 'warning' : 'info');
        } finally {
            bootstrapping = false;
        }
    }

    function findPendingLocalCapture() {
        const candidates = Object.entries(CONFIG.channels)
            .map(([channel, cfg]) => ({ channel, capture: GM_getValue(cfg.pendingKey, null) }))
            .filter(item => item.capture && typeof item.capture === 'object')
            .sort((a, b) => Number(b.capture?.startedAt || 0) - Number(a.capture?.startedAt || 0));
        return candidates[0]?.channel || '';
    }

    async function detectPendingRequestChannel() {
        const [requestsRaw, teresinaRaw, palmasRaw] = await Promise.all([
            firebaseRequest('GET', `${CONFIG.integrationPath}/requests.json`),
            firebaseRequest('GET', `${CONFIG.mainDataPath}/teresina/profiles.json`),
            firebaseRequest('GET', `${CONFIG.mainDataPath}/palmas/profiles.json`)
        ]);

        const namesByChannel = {
            teresina: extractDistributorNames(teresinaRaw),
            palmas: extractDistributorNames(palmasRaw)
        };
        const requests = flattenIntegrationRequests(requestsRaw)
            .filter(r => r && r.status === 'pending' && r.profile)
            .sort((a, b) => Number(b.requestedAt || 0) - Number(a.requestedAt || 0));

        if (!requests.length) return { channel: '', request: null, ambiguous: false };

        for (const request of requests) {
            const explicit = normalizeChannel(request.ecosystemKey || request.workspaceKey || request.dataKey || '');
            if (explicit) return { channel: explicit, request, ambiguous: false };

            const profileNorm = normalizePersonName(request.profile);
            const matches = Object.entries(namesByChannel)
                .filter(([, names]) => names.some(name => normalizePersonName(name) === profileNorm))
                .map(([channel]) => channel);

            if (matches.length === 1) return { channel: matches[0], request, ambiguous: false };
            if (matches.length > 1) return { channel: '', request, ambiguous: true };
        }

        return { channel: '', request: requests[0], ambiguous: false };
    }

    async function loadChannel(channel, reason = 'seleção manual') {
        channel = normalizeChannel(channel);
        if (!channel || !CONFIG.channels[channel]) throw new Error('Canal inválido.');
        if (channelLoaded) return;

        removeChooser();
        channelLoaded = channel;
        GM_setValue(CONFIG.lastChannelKey, channel);

        const cfg = CONFIG.channels[channel];
        const previousCache = GM_getValue(cfg.cacheKey, null);
        try {
            const base = `https://raw.githubusercontent.com/${CONFIG.repo}/${CONFIG.branch}`;
            const manifest = await requestJson(`${base}/manifest.json?ts=${Date.now()}`);
            const release = manifest?.channels?.[channel];
            validateRelease(channel, release);

            const sourceUrl = `${base}/${String(release.path).replace(/^\/+/, '')}?ts=${Date.now()}`;
            const code = await requestText(sourceUrl);
            validateCode(channel, code);

            const expectedHash = String(release.sha256 || '').toLowerCase();
            if (expectedHash) {
                const actualHash = await sha256(code);
                if (actualHash && actualHash !== expectedHash) {
                    throw new Error(`Hash diferente do manifesto para ${cfg.label}.`);
                }
            }

            executeCode(code, `nexus-${channel}-${release.version}-matriz-github.js`);
            GM_setValue(cfg.cacheKey, {
                version: String(release.version || ''),
                path: String(release.path || ''),
                sha256: String(release.sha256 || ''),
                code,
                repo: CONFIG.repo,
                savedAt: Date.now()
            });
            console.info(`[NEXUS Loader/MATRIZ] ${cfg.label} ${release.version} carregado do GitHub (${reason}) e salvo no cache.`);
        } catch (remoteError) {
            console.warn(`[NEXUS Loader/MATRIZ] Falha remota em ${cfg.label}; tentando cache.`, remoteError);
            if (previousCache?.code) {
                try {
                    validateCode(channel, previousCache.code);
                    executeCode(previousCache.code, `nexus-${channel}-${previousCache.version || 'cache'}-matriz-offline.js`);
                    console.info(`[NEXUS Loader/MATRIZ] Cache ${cfg.label} ${previousCache.version || ''} executado.`);
                    return;
                } catch (cacheError) {
                    console.error(`[NEXUS Loader/MATRIZ] Cache ${cfg.label} também falhou.`, cacheError);
                }
            }
            channelLoaded = '';
            showChooser(`Não foi possível carregar ${cfg.label} pelo GitHub e não existe cache funcional neste navegador.\n${remoteError.message || remoteError}`, 'error');
        }
    }

    function showChooser(message, kind = 'info') {
        if (!isTargetPage()) return;
        removeChooser();
        ensureChooserStyle();

        const last = normalizeChannel(GM_getValue(CONFIG.lastChannelKey, ''));
        const box = document.createElement('section');
        box.id = CONFIG.chooserId;
        box.setAttribute('aria-labelledby', 'nml-title');
        box.innerHTML = `
            <div class="nml-head">
                <div class="nml-brand">
                    <div class="nml-mark" aria-hidden="true"><svg viewBox="0 0 32 32" fill="none"><path d="M7 24V8l18 16V8" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M7 8h5M20 24h5" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg></div>
                    <div class="nml-brand-copy">
                        <div class="nml-eyebrow">CENTRAL DE OPERAÇÕES</div>
                        <div class="nml-title" id="nml-title">NEXUS <span>MATRIZ</span></div>
                    </div>
                </div>
                <button type="button" class="nml-min" title="Minimizar" aria-label="Minimizar" aria-expanded="true" aria-controls="nml-body">−</button>
            </div>
            <div class="nml-body" id="nml-body">
                <div class="nml-intro">Seleção de perfil</div>
                <div class="nml-status" role="status" aria-live="polite" data-kind="${escapeHtml(kind)}">${escapeHtml(message)}</div>
                <label for="nml-channel">Perfil que será operado</label>
                <div class="nml-select-wrap">
                    <svg class="nml-select-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M3 21h18M5 21V9l7-5v17m7 0V13l-7-4M8 13h1m-1 4h1m6-2h1m-1 3h1" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
                    <select id="nml-channel">
                        <option value="">Selecione...</option>
                        <option value="teresina" ${last === 'teresina' ? 'selected' : ''}>TERESINA</option>
                        <option value="palmas" ${last === 'palmas' ? 'selected' : ''}>PALMAS</option>
                    </select>
                    <svg class="nml-select-chevron" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m6 9 6 6 6-6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
                </div>
                <button type="button" id="nml-load">Abrir perfil selecionado</button>
                <div class="nml-note">Apenas um canal é carregado por vez. Solicitações identificadas sem ambiguidade são abertas automaticamente.</div>
            </div>
            <div class="nml-footer"><span class="nml-footer-brand"><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M8 6 2 12l6 6m8-12 6 6-6 6m-2-15-4 18" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg> Loader universal · GitHub</span><span>V1.1.0</span></div>`;
        (document.body || document.documentElement).appendChild(box);

        box.querySelector('.nml-min')?.addEventListener('click', () => {
            box.classList.toggle('nml-collapsed');
            const button = box.querySelector('.nml-min');
            if (button) {
                const collapsed = box.classList.contains('nml-collapsed');
                button.textContent = collapsed ? '+' : '−';
                button.title = collapsed ? 'Expandir' : 'Minimizar';
                button.setAttribute('aria-label', button.title);
                button.setAttribute('aria-expanded', String(!collapsed));
            }
        });
        box.querySelector('#nml-load')?.addEventListener('click', async () => {
            const channel = box.querySelector('#nml-channel')?.value || '';
            if (!channel) {
                const status = box.querySelector('.nml-status');
                if (status) {
                    status.dataset.kind = 'warning';
                    status.textContent = 'Selecione TERESINA ou PALMAS antes de continuar.';
                }
                return;
            }
            const button = box.querySelector('#nml-load');
            if (button) {
                button.disabled = true;
                button.textContent = `Carregando ${labelOf(channel)}...`;
            }
            try { await loadChannel(channel, 'seleção manual da Matriz'); }
            catch (error) {
                if (button) {
                    button.disabled = false;
                    button.textContent = 'Abrir perfil selecionado';
                }
                const status = box.querySelector('.nml-status');
                if (status) {
                    status.dataset.kind = 'error';
                    status.textContent = error.message || String(error);
                }
            }
        });
    }

    function ensureChooserStyle() {
        if (document.getElementById(CONFIG.chooserStyleId)) return;
        const style = document.createElement('style');
        style.id = CONFIG.chooserStyleId;
        style.textContent = `
            #${CONFIG.chooserId}{
                --nml-ink:#17263d;--nml-muted:#536780;--nml-blue:#245bd7;--nml-line:#dce5f0;
                position:fixed;right:18px;bottom:18px;z-index:2147483647;
                width:min(400px,calc(100vw - 28px));max-height:calc(100vh - 36px);max-height:calc(100dvh - 36px);
                font-family:"Plus Jakarta Sans","Segoe UI Variable Text","Segoe UI",system-ui,sans-serif;
                font-size:14px;font-weight:400;line-height:1.5;text-align:left;letter-spacing:normal;
                color:var(--nml-ink);background:#fff;border:1px solid var(--nml-line);border-radius:18px;
                box-shadow:0 2px 8px rgba(24,43,74,.07),0 18px 54px rgba(24,43,74,.19);
                overflow:auto;isolation:isolate;color-scheme:light;
            }
            #${CONFIG.chooserId},#${CONFIG.chooserId} * ,#${CONFIG.chooserId} *::before,#${CONFIG.chooserId} *::after{box-sizing:border-box}
            #${CONFIG.chooserId} button,#${CONFIG.chooserId} select{font-family:inherit;line-height:normal;letter-spacing:normal;text-transform:none;margin:0;box-shadow:none;min-width:0}
            #${CONFIG.chooserId} .nml-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:17px 18px;background:linear-gradient(115deg,#f0f5ff,#fff 85%);border-bottom:1px solid #e1e9f5}
            #${CONFIG.chooserId} .nml-brand{display:flex;align-items:center;gap:12px;min-width:0}
            #${CONFIG.chooserId} .nml-mark{display:grid;place-items:center;flex:0 0 43px;height:43px;border-radius:12px;color:#fff;background:linear-gradient(145deg,#3273ef,#2047a7);box-shadow:0 5px 12px rgba(36,91,215,.22)}
            #${CONFIG.chooserId} .nml-mark svg{display:block;width:26px;height:26px}
            #${CONFIG.chooserId} .nml-brand-copy{min-width:0}
            #${CONFIG.chooserId} .nml-eyebrow{font-size:9px;font-weight:750;letter-spacing:1.2px;color:var(--nml-muted);line-height:1.3}
            #${CONFIG.chooserId} .nml-title{font-family:"Rajdhani","Bahnschrift","Segoe UI Variable Display","Segoe UI",system-ui,sans-serif;font-size:23px;font-weight:750;line-height:1.12;letter-spacing:.35px;margin-top:3px;color:var(--nml-ink)}
            #${CONFIG.chooserId} .nml-title span{color:var(--nml-blue)}
            #${CONFIG.chooserId} .nml-min{display:grid;place-items:center;flex:0 0 34px;width:34px;height:34px;padding:0;border:1px solid #dce5f1;border-radius:10px;color:#526783;background:#fff;font-size:22px;font-weight:500;cursor:pointer;transition:background .15s,border-color .15s}
            #${CONFIG.chooserId} .nml-min:hover{background:#eaf1ff;border-color:#b8cdf8;color:var(--nml-blue)}
            #${CONFIG.chooserId} .nml-body{padding:17px 18px 16px}
            #${CONFIG.chooserId}.nml-collapsed .nml-body,#${CONFIG.chooserId}.nml-collapsed .nml-footer{display:none}
            #${CONFIG.chooserId}.nml-collapsed .nml-head{border-bottom:0}
            #${CONFIG.chooserId} .nml-intro{font-size:16px;font-weight:750;line-height:1.35;margin-bottom:10px;color:var(--nml-ink)}
            #${CONFIG.chooserId} .nml-status{--nml-status-bg:#eff5ff;--nml-status-line:#dbe7fc;--nml-status-ink:#294d87;--nml-status-icon:#3768c4;position:relative;padding:11px 12px 11px 37px;border:1px solid var(--nml-status-line);border-radius:10px;background:var(--nml-status-bg);color:var(--nml-status-ink);font-size:12px;font-weight:500;line-height:1.55;white-space:pre-line;overflow-wrap:anywhere}
            #${CONFIG.chooserId} .nml-status::before{content:'i';position:absolute;left:12px;top:12px;display:grid;place-items:center;width:16px;height:16px;border:1.5px solid currentColor;border-radius:50%;font-family:inherit;font-weight:800;font-size:11px;line-height:1;color:var(--nml-status-icon)}
            #${CONFIG.chooserId} .nml-status[data-kind="warning"]{--nml-status-bg:#fff8eb;--nml-status-line:#f2dfb4;--nml-status-ink:#86520b;--nml-status-icon:#a1660c}
            #${CONFIG.chooserId} .nml-status[data-kind="error"]{--nml-status-bg:#fff1f3;--nml-status-line:#f3cbd2;--nml-status-ink:#a3213d;--nml-status-icon:#b62946}
            #${CONFIG.chooserId} .nml-status[data-kind="warning"]::before,#${CONFIG.chooserId} .nml-status[data-kind="error"]::before{content:'!'}
            #${CONFIG.chooserId} label{display:block;margin:16px 0 7px;color:var(--nml-muted);font-size:11px;font-weight:750;letter-spacing:.65px;text-transform:uppercase}
            #${CONFIG.chooserId} .nml-select-wrap{position:relative}
            #${CONFIG.chooserId} .nml-select-wrap svg{position:absolute;top:50%;transform:translateY(-50%);width:19px;height:19px;pointer-events:none;color:#607ba5;z-index:1}
            #${CONFIG.chooserId} .nml-select-icon{left:13px}
            #${CONFIG.chooserId} .nml-select-chevron{right:13px}
            #${CONFIG.chooserId} #nml-channel{display:block;appearance:none;-webkit-appearance:none;width:100%;height:48px;padding:0 40px;border:1px solid #d4dfed;border-radius:10px;background:#fafcff;color:var(--nml-ink);font-size:13px;font-weight:700;cursor:pointer;transition:border-color .15s,background .15s}
            #${CONFIG.chooserId} #nml-channel:hover{border-color:#9db7e5;background:#fff}
            #${CONFIG.chooserId} #nml-load{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;min-height:46px;padding:11px 12px;border:1px solid transparent;border-radius:10px;margin-top:12px;background:var(--nml-blue);color:#fff;font-size:13px;font-weight:700;cursor:pointer;box-shadow:0 5px 12px rgba(36,91,215,.19);transition:background .15s,box-shadow .15s}
            #${CONFIG.chooserId} #nml-load::after{content:'→';font-size:19px;font-weight:500;line-height:1}
            #${CONFIG.chooserId} #nml-load:hover:not(:disabled){background:#194bbd;box-shadow:0 7px 15px rgba(36,91,215,.25)}
            #${CONFIG.chooserId} #nml-load:disabled{opacity:.65;cursor:wait;box-shadow:none}
            #${CONFIG.chooserId} #nml-load:disabled::after{content:'';width:14px;height:14px;border:2px solid rgba(255,255,255,.45);border-top-color:#fff;border-radius:50%}
            #${CONFIG.chooserId} button:focus-visible,#${CONFIG.chooserId} select:focus-visible{outline:2px solid #3974e8;outline-offset:3px}
            #${CONFIG.chooserId} .nml-note{margin-top:12px;color:var(--nml-muted);font-size:11px;line-height:1.55;overflow-wrap:anywhere}
            #${CONFIG.chooserId} .nml-footer{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 18px;border-top:1px solid #e4ebf5;background:#f8faff;color:#5b6e89;font-size:10px;font-weight:650;letter-spacing:.15px}
            #${CONFIG.chooserId} .nml-footer-brand{display:flex;align-items:center;gap:7px;min-width:0}
            #${CONFIG.chooserId} .nml-footer svg{width:14px;height:14px;flex:0 0 14px;color:#5272a7}
            @media(max-width:440px){#${CONFIG.chooserId}{right:14px;bottom:14px;max-height:calc(100vh - 28px);max-height:calc(100dvh - 28px)}#${CONFIG.chooserId} .nml-head,#${CONFIG.chooserId} .nml-body{padding:14px}#${CONFIG.chooserId} .nml-footer{padding:10px 14px}}
            @media(prefers-reduced-motion:reduce){#${CONFIG.chooserId} *{transition:none!important}}
        `;
        document.head.appendChild(style);
    }

    function removeChooser() {
        document.getElementById(CONFIG.chooserId)?.remove();
    }

    function isTargetPage() {
        const markerIds = ['P297_STREPRESENTANTE', 'P297_IDREPRESENTANTE', 'P297_TIPONOTAS', 'P297_TIPORELATORIO', 'B339887272933488317'];
        const markerCount = markerIds.reduce((total, id) => total + (document.getElementById(id) ? 1 : 0), 0);
        if (markerCount >= 2) return true;
        const hiddenPageId = document.getElementById('pFlowStepId')?.value;
        if (String(hiddenPageId || '') === CONFIG.pageId) return true;
        if (document.body?.classList.contains(`page-${CONFIG.pageId}`)) return true;
        const context = String(document.getElementById('pContext')?.value || '');
        if (new RegExp(`(?:^|:)${CONFIG.pageId}(?::|$)`).test(context)) return true;
        let decodedUrl = location.href;
        try { decodedUrl = decodeURIComponent(location.href); } catch {}
        return new RegExp(`(?:f\\?p=[^#]*?:${CONFIG.pageId}(?::|$)|/page[-_]?${CONFIG.pageId}(?:[/?#]|$)|/${CONFIG.pageId}(?:[/?#]|$))`, 'i').test(decodedUrl);
    }

    function waitForTargetPage(timeoutMs) {
        if (isTargetPage()) return Promise.resolve(true);
        return new Promise(resolve => {
            const startedAt = Date.now();
            let settled = false;
            const finish = value => {
                if (settled) return;
                settled = true;
                observer.disconnect();
                window.clearInterval(timer);
                resolve(value);
            };
            const check = () => {
                if (isTargetPage()) finish(true);
                else if (Date.now() - startedAt >= timeoutMs) finish(false);
            };
            const observer = new MutationObserver(check);
            observer.observe(document.documentElement, { childList: true, subtree: true, attributes: true });
            const timer = window.setInterval(check, 500);
            check();
        });
    }

    function extractDistributorNames(raw) {
        const names = toArray(raw).map(item => {
            if (typeof item === 'string' || typeof item === 'number') return String(item).trim();
            if (item && typeof item === 'object') return String(item.name || item.nome || item.profile || item.value || '').trim();
            return '';
        }).filter(Boolean);
        return [...new Set(names)];
    }

    function flattenIntegrationRequests(raw, prefix = '') {
        if (!raw || typeof raw !== 'object') return [];
        const output = [];
        Object.entries(raw).forEach(([key, value]) => {
            if (!value || typeof value !== 'object') return;
            const path = prefix ? `${prefix}/${key}` : key;
            const looksLikeRequest = Object.prototype.hasOwnProperty.call(value, 'requestId')
                || Object.prototype.hasOwnProperty.call(value, 'profile')
                || Object.prototype.hasOwnProperty.call(value, 'status');
            if (looksLikeRequest) output.push({ key: path, ...(value || {}) });
            else output.push(...flattenIntegrationRequests(value, path));
        });
        return output;
    }

    function normalizeChannel(value) {
        const key = normalizeKey(value);
        if (key === 'teresina') return 'teresina';
        if (key === 'palmas') return 'palmas';
        return '';
    }

    function labelOf(channel) {
        return CONFIG.channels[normalizeChannel(channel)]?.label || String(channel || '').toUpperCase();
    }

    function normalizePersonName(value) {
        return normalizeText(value)
            .replace(/\b(inativa?|ativo|inativo)\b/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
    }

    function normalizeKey(value) {
        return normalizeText(value)
            .replace(/[^a-z0-9]+/g, '_')
            .replace(/^_+|_+$/g, '');
    }

    function normalizeText(value) {
        return String(value || '')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .replace(/[()\[\]{}.,;:/\\|_-]+/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
    }

    function toArray(value) {
        if (Array.isArray(value)) return value.filter(item => item != null);
        if (value && typeof value === 'object') return Object.values(value).filter(item => item != null);
        return [];
    }

    function validateRelease(channel, release) {
        if (!release || typeof release !== 'object') throw new Error(`Canal ${channel} não encontrado no manifest.json.`);
        if (!release.version || !release.path) throw new Error(`Manifesto do canal ${channel} está incompleto.`);
        const declaredChannel = normalizeChannel(release.ecosystemKey || release.ecosystemName || channel);
        if (declaredChannel && declaredChannel !== channel) throw new Error(`Manifesto aponta ${channel} para outro ecossistema.`);
    }

    function validateCode(channel, code) {
        if (typeof code !== 'string' || code.length < CONFIG.minCodeBytes) throw new Error(`Código remoto de ${labelOf(channel)} vazio ou muito pequeno.`);
        new Function('GM_getValue', 'GM_setValue', 'GM_deleteValue', 'GM_xmlhttpRequest', 'GM_registerMenuCommand', code);
        return true;
    }

    function executeCode(code, sourceName) {
        const runner = new Function(
            'GM_getValue',
            'GM_setValue',
            'GM_deleteValue',
            'GM_xmlhttpRequest',
            'GM_registerMenuCommand',
            `${code}\n//# sourceURL=${sourceName}`
        );
        runner(GM_getValue, GM_setValue, GM_deleteValue, GM_xmlhttpRequest, GM_registerMenuCommand);
    }

    async function sha256(text) {
        try {
            const bytes = new TextEncoder().encode(text);
            const digest = await crypto.subtle.digest('SHA-256', bytes);
            return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
        } catch (error) {
            console.warn('[NEXUS Loader/MATRIZ] Não foi possível validar SHA-256; será mantida a validação de sintaxe.', error);
            return '';
        }
    }

    function firebaseRequest(method, path, body) {
        const url = `${CONFIG.firebaseBase}/${String(path || '').replace(/^\/+/, '')}`;
        return new Promise((resolve, reject) => {
            GM_xmlhttpRequest({
                method,
                url,
                headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
                data: body === undefined ? undefined : JSON.stringify(body),
                timeout: CONFIG.timeoutMs,
                onload: response => {
                    if (response.status < 200 || response.status >= 300) {
                        reject(new Error(`Firebase respondeu HTTP ${response.status}.`));
                        return;
                    }
                    if (!response.responseText) return resolve(null);
                    try { resolve(JSON.parse(response.responseText)); }
                    catch { resolve(response.responseText); }
                },
                onerror: () => reject(new Error('Falha de rede ao consultar o Firebase.')),
                ontimeout: () => reject(new Error('Tempo esgotado ao consultar o Firebase.'))
            });
        });
    }

    function requestText(url) {
        return new Promise((resolve, reject) => {
            GM_xmlhttpRequest({
                method: 'GET',
                url,
                timeout: CONFIG.timeoutMs,
                headers: { 'Cache-Control': 'no-cache' },
                onload: response => {
                    if (response.status < 200 || response.status >= 300) return reject(new Error(`GitHub respondeu HTTP ${response.status}.`));
                    resolve(String(response.responseText || ''));
                },
                onerror: () => reject(new Error('Falha de rede ao acessar raw.githubusercontent.com.')),
                ontimeout: () => reject(new Error('Tempo esgotado ao acessar o GitHub.'))
            });
        });
    }

    async function requestJson(url) {
        const text = await requestText(url);
        try { return JSON.parse(text); }
        catch { throw new Error('manifest.json inválido ou não é JSON.'); }
    }

    function escapeHtml(value) {
        return String(value ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    function registerMenus() {
        if (typeof GM_registerMenuCommand !== 'function') return;
        GM_registerMenuCommand('MATRIZ → Abrir TERESINA', () => {
            if (channelLoaded) return window.alert(`Já existe um canal carregado nesta página: ${labelOf(channelLoaded)}. Recarregue a página para trocar.`);
            loadChannel('teresina', 'menu da Matriz').catch(error => window.alert(error.message || error));
        });
        GM_registerMenuCommand('MATRIZ → Abrir PALMAS', () => {
            if (channelLoaded) return window.alert(`Já existe um canal carregado nesta página: ${labelOf(channelLoaded)}. Recarregue a página para trocar.`);
            loadChannel('palmas', 'menu da Matriz').catch(error => window.alert(error.message || error));
        });
        GM_registerMenuCommand('MATRIZ → Ver configuração/cache', () => {
            const lines = [`Repositório: ${CONFIG.repo}`, `Branch: ${CONFIG.branch}`];
            Object.entries(CONFIG.channels).forEach(([channel, cfg]) => {
                const cache = GM_getValue(cfg.cacheKey, null);
                const date = cache?.savedAt ? new Date(cache.savedAt).toLocaleString('pt-BR') : '—';
                lines.push(`${cfg.label}: cache ${cache?.version || 'nenhum'} • ${date}`);
            });
            window.alert(`NEXUS Loader MATRIZ\n\n${lines.join('\n')}`);
        });
        GM_registerMenuCommand('MATRIZ → Limpar caches', () => {
            if (!window.confirm('Limpar os caches locais de TERESINA e PALMAS deste loader da Matriz?')) return;
            Object.values(CONFIG.channels).forEach(cfg => GM_deleteValue(cfg.cacheKey));
            window.alert('Caches da Matriz removidos.');
        });
    }
})();
})(
  (key, fallback = null) => API.storage.get(key, fallback),
  (key, value) => API.storage.set(key, value),
  key => API.storage.delete(key)
);
