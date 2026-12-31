// @central-id romance-atalhos-por-tecla
// @central-name Romance | Atalhos por Tecla
// @central-version 1.1.0
// @central-match https://sistema.romancemoda.com.br/*
// @central-match http://sistema.romancemoda.com.br/*
// @central-enabled true

// Descrição: Mapeia os botões de qualquer página do Sistema Romance e deixa vincular uma tecla a cada um. As teclas só funcionam quando o cursor não está em um campo de digitação.
// Origem: romance-atalhos-por-tecla
// Módulo da Central: não instale este arquivo direto no Tampermonkey.

(function () {
const centralDados = (() => {
    const VAZIO = '\u0000central-vazio';
    const INDICE = '__central_chaves__';
    const { get, set, delete: apagar } = API.storage; // gaveta só deste módulo
    const chaves = () => { const c = get(INDICE, null); return Array.isArray(c) ? c : []; };
    const ouvintes = new Map();
    const avisar = (chave, antigo, novo, deFora) => ouvintes.forEach(o => {
        if (o.chave !== chave) return;
        o.ultimo = JSON.stringify(novo);
        o.funcao(chave, antigo, novo, deFora);
    });
    const dados = {
        ler(chave, padrao) { const v = get(chave, VAZIO); return v === VAZIO ? padrao : v; },
        gravar(chave, valor) {
            const antigo = ouvintes.size ? dados.ler(chave) : undefined;
            set(chave, valor);
            const c = chaves();
            if (!c.includes(chave)) set(INDICE, [...c, chave]);
            avisar(chave, antigo, valor, false);
        },
        apagar(chave) {
            const antigo = ouvintes.size ? dados.ler(chave) : undefined;
            apagar(chave);
            const c = chaves();
            if (c.includes(chave)) set(INDICE, c.filter(k => k !== chave));
            avisar(chave, antigo, undefined, false);
        },
        listar: chaves,
        ouvir(chave, funcao) {
            const o = { chave, funcao, ultimo: JSON.stringify(dados.ler(chave)) };
            o.relogio = setInterval(() => { // percebe mudanças feitas em outras guias
                const novo = dados.ler(chave);
                if (JSON.stringify(novo) === o.ultimo) return;
                const antigo = o.ultimo === undefined ? undefined : JSON.parse(o.ultimo);
                o.ultimo = JSON.stringify(novo);
                funcao(chave, antigo, novo, true);
            }, 1000);
            const id = Math.random().toString(36).slice(2);
            ouvintes.set(id, o);
            return id;
        },
        desligar(id) { const o = ouvintes.get(id); if (o) { clearInterval(o.relogio); ouvintes.delete(id); } }
    };
    return dados;
})();

const GM_getValue = centralDados.ler;

const GM_setValue = centralDados.gravar;

function centralEvento(alvo, tipo, funcao, opcoes) {
    // O mestre roda depois do carregamento: se o evento já passou, chama a função agora.
    const passou = tipo === 'load' ? document.readyState === 'complete' : document.readyState !== 'loading';
    if (!passou) { alvo.addEventListener(tipo, funcao, opcoes); return; }
    if (!funcao) return;
    setTimeout(() => {
        const evento = new Event(tipo);
        if (typeof funcao === 'function') funcao.call(alvo, evento); else funcao.handleEvent(evento);
    }, 0);
}

const centralIniciar = () => (function () {
// ======== CÓDIGO ORIGINAL ========
(function () {
    'use strict';

    const ID_CASA = 'lm-teclas-casa';
    if (document.getElementById(ID_CASA)) return; // avulso e módulo da Central juntos: só um funciona

    const pagina = typeof unsafeWindow !== 'undefined' && unsafeWindow ? unsafeWindow : window;
    const K_ATALHOS = 'romance-teclas:atalhos-v1';
    const K_PREFS = 'romance-teclas:preferencias-v1';
    const K_MAPA = 'romance-teclas:mapa-v1';

    /* ================== GUARDAR ================== */

    function ler(chave, padrao) {
        try {
            const v = typeof GM_getValue === 'function' ? GM_getValue(chave, null) : JSON.parse(localStorage.getItem(chave));
            return v === null || v === undefined ? padrao : v;
        } catch (_e) { return padrao; }
    }
    function gravar(chave, valor) {
        if (typeof GM_setValue === 'function') GM_setValue(chave, valor);
        else localStorage.setItem(chave, JSON.stringify(valor));
    }
    const lerAtalhos = () => {
        const l = ler(K_ATALHOS, []);
        const texto = v => typeof v === 'string' && v;
        return Array.isArray(l) ? l.filter(a => a && texto(a.tecla) && texto(a.ident) && texto(a.pag) && texto(a.nome) && (a.tipo === 'botao' || (a.tipo === 'pagina' && a.app && a.num))) : [];
    };
    const prefs = { pausado: false, mostrar: true, topo: 50 };
    function lerPrefs() {
        const p = ler(K_PREFS, null) || {};
        prefs.pausado = p.pausado === true;
        prefs.mostrar = p.mostrar !== false;
        prefs.topo = Number.isFinite(p.topo) ? Math.min(Math.max(p.topo, 2), 98) : 50;
    }
    lerPrefs();
    const salvarPrefs = () => gravar(K_PREFS, { ...prefs });

    /* ================== TEXTO ================== */

    const limpar = t => String(t || '').replace(/[\u200b-\u200d\ufeff]/g, '').replace(/\s+/g, ' ').trim();
    // Contadores mudam a toda hora: "Ticket [2]" e "Ticket [5]" são o mesmo botão.
    const semContagem = t => limpar(limpar(t).replace(/[[(]\s*(\d+|&\w+\.?)\s*[\])]/g, ' '));
    const chaveTexto = t => semContagem(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().slice(0, 90);
    const temLetra = t => /[\p{L}\p{N}]/u.test(t);
    const q = (raiz, sel) => { try { return raiz.querySelector(sel); } catch (_e) { return null; } };

    /* ================== TECLAS ================== */

    const NOMES = { ' ': 'Espaço', Escape: 'Esc', ArrowUp: 'Seta para cima', ArrowDown: 'Seta para baixo', ArrowLeft: 'Seta para a esquerda', ArrowRight: 'Seta para a direita', Backspace: 'Backspace' };
    const SOLTAS = new Set(['Dead', 'Process', 'Unidentified', 'Control', 'Shift', 'Alt', 'AltGraph', 'Meta', 'OS', 'CapsLock', 'NumLock', 'ScrollLock', 'Fn', 'FnLock', 'Compose']);

    function lerTecla(e) {
        const k = e.key;
        if (!k || SOLTAS.has(k) || e.isComposing) return '';
        const digito = /^Digit(\d)$/.exec(e.code || '') || (/^\d$/.test(k) && /^Numpad(\d)$/.exec(e.code || ''));
        const letra = /^Key([A-Z])$/.exec(e.code || '');
        let base, shift = e.shiftKey;
        if (digito) base = digito[1];
        else if (/^\p{L}$/u.test(k) && !e.altKey && !e.ctrlKey) base = k.toUpperCase();
        else if (letra && (e.altKey || e.ctrlKey)) base = letra[1];
        else if (k.length === 1 && k !== ' ') { base = k; shift = false; } // "?" já traz o Shift junto
        else base = NOMES[k] || k;
        return (e.metaKey ? 'Win+' : '') + (e.ctrlKey ? 'Ctrl+' : '') + (e.altKey ? 'Alt+' : '') + (shift ? 'Shift+' : '') + base;
    }

    // Motivo para não aceitar a tecla, ou '' quando ela serve.
    function recusar(tecla) {
        const base = tecla.split('+').pop() || '+';
        if (/^Win\+/.test(tecla)) return 'A tecla Windows é do computador.';
        if (/^Ctrl\+/.test(tecla)) return 'Com Ctrl quem responde é o navegador. Use letra, número, F2 ou Alt + letra.';
        if (['Enter', 'Espaço', 'Tab', 'Esc', 'Backspace', 'Home', 'End', 'PageUp', 'PageDown', 'ContextMenu'].includes(base) || /^Seta /.test(base)) return `${base} já serve para andar pela página.`;
        if (['F5', 'F11', 'F12'].includes(base)) return `${base} é do navegador.`;
        if (tecla === 'Alt+F4') return 'Alt+F4 fecha a janela.';
        if (tecla === 'Alt+M') return 'Alt+M já é do script das setas.';
        if (/^Alt\+\d$/.test(tecla)) return 'Alt + número já é do script de regiões.';
        if (base.length > 1 && !/^(F\d{1,2}|Insert|Delete)$/.test(base)) return 'Essa tecla não pode ser usada.';
        return '';
    }

    /* ================== CAMPO DE DIGITAÇÃO ================== */

    const TIPOS_SEM_TEXTO = new Set(['button', 'submit', 'reset', 'image', 'checkbox', 'radio', 'range', 'file', 'hidden']);

    function editavel(el) {
        if (!el || el.nodeType !== 1) return false;
        const papel = (el.getAttribute('role') || '').toLowerCase();
        const lista = papel === 'combobox';
        if (el.tagName === 'INPUT') {
            if (TIPOS_SEM_TEXTO.has((el.type || 'text').toLowerCase())) return false;
            return lista || !(el.readOnly || el.disabled);
        }
        if (el.tagName === 'TEXTAREA') return !(el.readOnly || el.disabled);
        if (el.tagName === 'SELECT' || el.isContentEditable) return true;
        if (lista || papel === 'textbox' || papel === 'searchbox' || papel === 'spinbutton') return true;
        // Menu ou lista aberta: as letras servem para procurar a opção.
        if (el.closest('[role=menu],[role=menubar],[role=listbox]')) return true;
        return el.tagName.includes('-') && /input|picker|combo|select|editor|text|search|number|autocomplete|lov|chip|date/i.test(el.tagName);
    }

    function focoProfundo(doc) {
        let el = doc.activeElement;
        while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
        return el;
    }

    // Onde o cursor está de verdade, entrando nas janelas internas do sistema.
    function focoGeral() {
        let doc = document, el = focoProfundo(doc);
        while (el && /^I?FRAME$/.test(el.tagName)) {
            const d = docDo(el);
            if (!d) break;
            doc = d;
            el = focoProfundo(doc);
        }
        return { doc, el };
    }

    const docEditavel = doc => (doc.designMode || '').toLowerCase() === 'on';

    function digitando(e) {
        const alvo = e.composedPath ? e.composedPath()[0] : e.target;
        const doc = alvo?.ownerDocument || document;
        return editavel(alvo) || editavel(focoProfundo(doc)) || docEditavel(doc);
    }

    /* ================== PÁGINAS E JANELAS ================== */

    function docDo(quadro) {
        try {
            const d = quadro.contentDocument;
            return d && d.body ? d : null;
        } catch (_e) { return null; }
    }
    const estilo = el => (el.ownerDocument.defaultView || window).getComputedStyle(el);

    function visivel(el) {
        if (!el.isConnected || !el.getClientRects().length) return false;
        const r = el.getBoundingClientRect();
        if (r.width < 2 || r.height < 2) return false;
        const s = estilo(el);
        return s.visibility !== 'hidden' && s.visibility !== 'collapse';
    }

    const valorDe = (doc, id) => limpar(doc.getElementById(id)?.value);
    const quadros = doc => [...doc.querySelectorAll('iframe,frame')].filter(f => visivel(f) && docDo(f));

    function chavePagina(doc) {
        const app = valorDe(doc, 'pFlowId'), pag = valorDe(doc, 'pFlowStepId');
        if (app && pag) return `${app}:${pag}`;
        try { return 'url:' + doc.location.pathname; } catch (_e) { return 'url:?'; }
    }

    function doPonto(doc, x, y) {
        let el = doc.elementFromPoint(x, y);
        while (el?.shadowRoot && el.id !== ID_CASA) {
            const dentro = el.shadowRoot.elementFromPoint(x, y);
            if (!dentro || dentro === el) break;
            el = dentro;
        }
        return el;
    }
    const paiDe = el => el.parentElement || (el.getRootNode() instanceof Object && el.getRootNode().host) || null;

    // Se há uma janela por cima bloqueando a página, devolve a raiz dela. Senão, null.
    function janelaPorCima(doc) {
        const vista = doc.defaultView;
        if (!vista) return null;
        const maior = l => l.map((el, i) => [+estilo(el).zIndex || 0, i, el]).sort((a, b) => b[0] - a[0] || b[1] - a[1])[0]?.[2] || null;
        if ([...doc.querySelectorAll('.ui-widget-overlay')].some(visivel)) {
            const topo = maior([...doc.querySelectorAll('.ui-dialog')].filter(visivel));
            if (topo) return topo;
        }
        const nativa = [...doc.querySelectorAll('dialog[open]')].filter(d => { try { return d.matches(':modal'); } catch (_e) { return false; } }).pop();
        if (nativa) return nativa;
        // Telas cheias feitas por outros scripts (confirmações, painéis).
        const L = vista.innerWidth, A = vista.innerHeight, votos = new Map();
        for (const [px, py] of [[.03, .12], [.97, .12], [.03, .5], [.97, .5], [.3, .97], [.7, .97]]) {
            for (let el = doPonto(doc, L * px, A * py); el && el !== doc.body && el !== doc.documentElement; el = paiDe(el)) {
                if (el.id === ID_CASA) break;
                if (el.tagName === 'DIALOG' && el.matches(':modal')) return el;
                const r = el.getBoundingClientRect();
                if (r.width >= L * .9 && r.height >= A * .9 && estilo(el).position === 'fixed') { votos.set(el, (votos.get(el) || 0) + 1); break; }
            }
        }
        for (const [el, n] of votos) if (n >= 4) return el;
        return null;
    }

    // Lugares onde procurar um botão, do mais à frente para o mais atrás.
    function contextos(docEvento) {
        const achados = [], vistos = new Set();
        let bloqueado = false;
        const visitar = (doc, dx, dy) => {
            if (vistos.has(doc)) return;
            vistos.add(doc);
            const janela = janelaPorCima(doc);
            if (janela) bloqueado = true;
            const internos = quadros(doc).filter(f => !janela || janela.contains(f));
            for (const f of internos.reverse()) {
                const r = f.getBoundingClientRect();
                visitar(docDo(f), dx + r.left + f.clientLeft, dy + r.top + f.clientTop);
            }
            achados.push({ doc, raiz: janela || doc, dx, dy, pag: chavePagina(doc), janela: !!janela });
        };
        visitar(document, 0, 0);
        // Quem está mexendo numa janela do sistema não aciona a página de trás, mesmo que a janela não a bloqueie.
        try { if (docEvento && docEvento !== document && docEvento.defaultView.frameElement.closest('.ui-dialog')) bloqueado = true; } catch (_e) { /* ok */ }
        if (docEvento) achados.sort((a, b) => (b.doc === docEvento) - (a.doc === docEvento));
        return { lista: achados, bloqueado };
    }

    /* ================== MAPEAR BOTÕES ================== */

    const SEL = 'button,a[href],a[onclick],input[type=button],input[type=submit],input[type=reset],input[type=image],[role=button],summary,img[onclick],span[onclick],div[onclick],i[onclick]';
    const FORA = `#${ID_CASA},#central-github-interface,#t_TreeNav,#t_Body_skipToContent,.t-Footer-apex`;
    const REGIAO = '.t-Region[id],.t-IRR-region[id],.t-ButtonRegion[id],.t-Cards[id],.t-Alert[id],.ui-dialog';
    const LINK_QUEBRADO = /^\s*voi[d]?\s*\(/i;
    const ICONES = [[/magnif|search|lupa|zoom/, 'Lupa'], [/pencil|edit|e2\.gif|lapis|fa-pen/, 'Lápis'], [/delete|trash|remove|exclu|fa-times/, 'Excluir'], [/print|impr/, 'Imprimir'], [/add|plus|novo/, 'Adicionar'], [/download|baixar/, 'Baixar'], [/calend/, 'Calendário'], [/refresh|atualiz/, 'Atualizar'], [/whats/, 'WhatsApp'], [/eye|view|ver/, 'Ver'], [/check|ok/, 'Confirmar'], [/arrow|seta|next|prev|chevron/, 'Seta']];

    function* procurar(raiz) {
        if (raiz.nodeType === 1 && raiz.shadowRoot) yield* procurar(raiz.shadowRoot);
        yield* raiz.querySelectorAll(SEL);
        for (const el of raiz.querySelectorAll('*')) if (el.shadowRoot && el.id !== ID_CASA) yield* procurar(el.shadowRoot);
    }

    function idFirme(id) {
        if (!id || /^(ui-id-|apex_|:|menu_)/i.test(id) || /^f\d\d_/.test(id)) return '';
        if (/(^|\D)1[6-9]\d{11}(\D|$)/.test(id)) return ''; // tem hora do relógio no meio: muda sempre
        return id;
    }

    function icone(el) {
        const img = el.matches('img') ? el : q(el, 'img');
        const pista = `${img?.getAttribute('src') || el.getAttribute('src') || ''} ${el.className?.baseVal ?? el.className} ${q(el, '[class*=fa-],[class*=icon-]')?.getAttribute('class') || ''}`.toLowerCase();
        return ICONES.find(([r]) => r.test(pista))?.[1] || '';
    }

    function textoDe(el) {
        if (el.tagName === 'INPUT') return limpar(el.value || el.alt || el.title);
        if (el.childElementCount < 2) return limpar(el.textContent);
        const partes = [], anda = el.ownerDocument.createTreeWalker(el, 4); // "1" + "Acertos" não pode virar "1Acertos"
        while (anda.nextNode()) if (!/^(STYLE|SCRIPT)$/.test(anda.currentNode.parentNode.tagName)) partes.push(anda.currentNode.data);
        return limpar(partes.join(' '));
    }
    function rotulo(el) {
        const img = el.matches('img') ? el : q(el, 'img');
        const opcoes = [textoDe(el), el.getAttribute('aria-label'), el.title, img?.alt, img?.title, el.getAttribute('data-otel-label')?.replace(/_/g, ' ')];
        return semContagem(opcoes.map(limpar).find(temLetra) || '');
    }

    function regiaoDe(el) {
        const raiz = el.getRootNode();
        if (raiz.host) return { id: raiz.host.id || raiz.host.tagName, nome: 'Painel de script' };
        if (el.closest('#t_Header')) return { id: 'cabecalho', nome: 'Topo do sistema' };
        const r = el.closest(REGIAO);
        if (!r) return { id: '', nome: '' };
        const nome = limpar(q(r, '.t-Region-title,.t-IRR-title,.ui-dialog-title,.t-Alert-title')?.textContent) || limpar(r.getAttribute('aria-label'));
        return { id: r.classList.contains('ui-dialog') ? 'janela' : idFirme(r.id), nome };
    }

    // Palavra inteira: um nome de pessoa que só começa igual a "marcar" ou "ver" não é ação.
    const VERBO = /^(editar|alterar|excluir|apagar|deletar|remover|ver|visualizar|abrir|imprimir|baixar|cancelar|concluir|confirmar|conferir|aprovar|reprovar|enviar|adicionar|incluir|copiar|detalhar|detalhes|pesquisar|estornar|liberar|salvar|gerar|marcar|desmarcar|acertar|receber|devolver|transferir|bloquear|desbloquear|edit|delete|view|remove)(?![\w-])/;
    // Desenho, ação e página de destino. Nunca o texto livre, que pode ser nome de cliente.
    function caraDoLink(el) {
        const img = el.matches('img') ? el : q(el, 'img');
        const src = (img?.getAttribute('src') || el.getAttribute('src') || '').split(/[?#]/)[0].split('/').pop();
        const fa = `${el.getAttribute('class') || ''} ${q(el, '[class*=fa-],[class*=icon-]')?.getAttribute('class') || ''}`.split(/\s+/).filter(c => /^(fa|icon)-/.test(c)).join('.');
        const verbo = [textoDe(el), el.title, el.getAttribute('aria-label'), img?.title, img?.alt].map(x => VERBO.exec(chaveTexto(x))?.[0]).find(Boolean) || '';
        const acao = `${el.getAttribute('href') || ''} ${el.getAttribute('onclick') || ''}`;
        const destino = /f\?p=\d+:(\w+)/.exec(acao)?.[1] || /pageId=(\d+)/.exec(acao)?.[1] || /([\w$.]+)\s*\(/.exec(acao)?.[1] || '';
        return [src, fa, verbo, destino].join(',').toLowerCase();
    }
    function ordemDaTabela(tab) {
        const casa_ = tab.closest(REGIAO) || tab.ownerDocument.body;
        return [...casa_.querySelectorAll('table')].filter(x => q(x, 'th')).indexOf(tab);
    }

    // Botão que se repete em cada linha de uma tabela (lápis, lupa...).
    function tabelaDe(el) {
        const tab = el.closest('td')?.closest('table');
        if (!tab || tab.getAttribute('role') === 'presentation') return null;
        return /a-IRR-table|t-Report|uReport|a-GV|a-IG|apexir/i.test(tab.className) || q(tab, 'th') ? tab : null;
    }
    function linhaDe(el) {
        const tab = tabelaDe(el), cel = el.closest('td'), tr = cel?.closest('tr');
        if (!tab) return null;
        const doc = el.ownerDocument;
        const th = (cel.getAttribute('headers') && doc.getElementById(limpar(cel.getAttribute('headers')))) || q(tab, 'thead tr:last-child')?.children[cel.cellIndex] || null;
        const titulo = limpar(th?.textContent);
        // Sem o id da coluna, quem diz qual é a tabela são os títulos dela.
        const col = limpar(cel.getAttribute('headers')) || `c${cel.cellIndex}:${chaveTexto([...tab.querySelectorAll('th')].slice(0, 12).map(x => x.textContent).join('/')).replace(/\d+/g, '')}:${ordemDaTabela(tab)}`;
        const cara = caraDoLink(el), iguais = [...cel.querySelectorAll(SEL)].filter(x => caraDoLink(x) === cara);
        return { tr, tab, th, col, cara: `${cara}#${iguais.indexOf(el) + 1}/${iguais.length}`, titulo };
    }

    // Link que só abre outra página, sem levar nota, cliente ou filtro junto.
    function paginaDoLink(el) {
        const href = el.tagName === 'A' ? limpar(el.getAttribute('href')) : '';
        const m = /(?:^|\/)f\?p=(\d+):(\d+):\d*((?::[^:&#]*)*)$/.exec(href);
        if (!m || m[2] === '0') return null;
        const resto = m[3].split(':').slice(1);
        if (resto.some((v, i) => v && !(i === 1 && v === 'NO') && !(i === 2 && v === 'RP'))) return null;
        return { app: m[1], num: m[2] };
    }

    function coletar(ctx, elementos = procurar(ctx.raiz), semLinhas = false) {
        const itens = [], linhas = new Map(), paginas = new Map(), iguais = new Map(), iguaisNoTexto = new Map();
        for (const el of elementos) {
            if (el.closest(FORA) || (semLinhas && tabelaDe(el)) || !visivel(el)) continue;
            const pai = el.parentElement?.closest('button,a[href],[role=button]');
            if (pai) continue;
            if (LINK_QUEBRADO.test(el.getAttribute('href') || '') && !el.onclick) continue;

            const reg = regiaoDe(el), rot = rotulo(el), linha = linhaDe(el), pag = paginaDoLink(el);
            const base = { el, ctx, onde: reg.nome, pag: ctx.pag, tipo: 'botao', travado: el.matches(':disabled') || el.getAttribute('aria-disabled') === 'true' || el.classList.contains('apex_disabled') };

            if (pag) {
                const ident = `P|${pag.app}:${pag.num}`;
                if (paginas.has(ident)) continue;
                const texto = linha && ctx.pag.endsWith(':60') ? nomeDaLinha(linha.tr) || rot : linha ? '' : rot; // só o Mapa do Sistema traz nome de página na linha
                const item = { ...base, tipo: 'pagina', amplo: true, ident, app: pag.app, num: pag.num, nome: texto || `Página ${pag.num}`, onde: `Abre a página ${pag.num}` };
                paginas.set(ident, item);
                itens.push(item);
                continue;
            }
            if (linha) {
                const botao = el.tagName !== 'A' && rot;
                const ident = `L|${reg.id}|${linha.col}|${botao ? chaveTexto(rot) + '|' : ''}${linha.cara}`;
                const g = linhas.get(ident);
                if (g) { g.els.push(el); continue; }
                const ic = icone(el) || primeiraMaiuscula(linha.cara.split(',')[2]);
                const nome = botao ? rot : [linha.titulo || rotuloDeIcone(el), ic && ic !== linha.titulo ? ic : ''].filter(Boolean).join(' · ') || 'Link da linha';
                const item = { ...base, ident, nome, els: [el], th: linha.th, porLinha: true, onde: ['Linha da tabela', reg.nome].filter(Boolean).join(' · ') };
                linhas.set(ident, item);
                itens.push(item);
                continue;
            }
            const cab = reg.id === 'cabecalho';
            const id = idFirme(el.id);
            const nome = rot || icone(el) || (id ? limpar(id.replace(/[_-]+/g, ' ')) : '') || 'Botão sem nome';
            const alt = `T|${reg.id}|${chaveTexto(rot || icone(el) || '')}`;
            itens.push({ ...base, amplo: cab, ident: id ? `I|${id}` : alt, alt, nome });
        }
        for (const i of itens) { const l = iguais.get(i.ident) || []; l.push(i); iguais.set(i.ident, l); }
        for (const i of itens) if (i.alt) iguaisNoTexto.set(i.alt, (iguaisNoTexto.get(i.alt) || 0) + 1);
        for (const i of itens) if (i.alt) i.unico = iguaisNoTexto.get(i.alt) === 1;
        for (const l of iguais.values()) if (l.length > 1) l.forEach((i, n) => { i.n = n; i.total = l.length; i.nome += ` (${n + 1}º)`; });
        return itens;
    }
    // Só rótulos fixos (alt/título do ícone); o texto do link pode ser nome de cliente e não é guardado.
    const rotuloDeIcone = el => { const img = q(el, 'img'); return limpar(img?.title || img?.alt || el.title || el.getAttribute('aria-label')); };
    const primeiraMaiuscula = s => s ? s[0].toUpperCase() + s.slice(1) : '';
    const nomeDaLinha = tr => semContagem(limpar(tr.cells?.[0]?.textContent).replace(/^[\s*>-]+/, ''));

    // Encontra o botão de um atalho salvo. Na dúvida, não escolhe nenhum: clicar no errado é pior que não clicar.
    function achar(atalho, itens) {
        const mesmos = itens.filter(i => i.ident === atalho.ident);
        if (mesmos.length) {
            if (mesmos.length !== (atalho.total || 1)) return { motivo: 'há botões iguais e mudou a quantidade deles; vincule de novo' };
            const item = mesmos[atalho.total ? atalho.n : 0];
            // O id é o mesmo, mas o texto é outro: só aceita se não for sinal de que os ids trocaram de dono.
            if (item && item.ident.startsWith('I|') && atalho.alt && item.alt !== atalho.alt) {
                const emSequencia = /\D\d{1,6}$/.test(item.ident) && !/^I\|[BR]\d{7,}/.test(item.ident);
                if (emSequencia || itens.some(i => i.alt === atalho.alt)) return { motivo: 'o botão mudou de nome; vincule de novo' };
            }
            return item ? { item } : { motivo: 'o botão não está aparecendo agora' };
        }
        // O botão perdeu o id: só serve um sem id, com texto e região iguais, que já era o único assim.
        if (atalho.ident.startsWith('I|') && atalho.unico && atalho.alt && !atalho.alt.endsWith('|')) {
            const parecidos = itens.filter(i => i.alt === atalho.alt);
            if (parecidos.length === 1 && !parecidos[0].ident.startsWith('I|')) return { item: parecidos[0] };
        }
        return { motivo: atalho.ident.startsWith('L|') ? 'essa linha não tem esse botão' : 'o botão não está aparecendo agora' };
    }

    let mira = 'mouse'; // quem apontou a linha por último: o mouse ou a tecla Tab
    // Da linha mais de dentro para a de fora (há tabela dentro de célula). O cabeçalho não conta.
    function linhasEmMira(raiz) {
        const deDados = l => l.filter(x => x.tagName === 'TR' && q(x, 'td')).reverse();
        const doMouse = () => {
            let r = raiz;
            const todas = [];
            while (r) {
                const pilha = [...r.querySelectorAll(':hover')];
                todas.push(...pilha);
                r = pilha.pop()?.shadowRoot;
            }
            return deDados(todas);
        };
        const doTab = () => {
            const l = [];
            for (let el = q(raiz, ':focus-visible'); el; el = el.parentElement) l.unshift(el);
            return deDados(l);
        };
        const [a, b] = mira === 'tab' ? [doTab(), doMouse] : [doMouse(), doTab];
        return a.length ? a : b();
    }

    // Vai direto ao botão quando dá, para não varrer uma tabela de milhares de linhas a cada tecla.
    function resolver(atalho, ctx, memoria, paraSelo = false) {
        if (atalho.ident.startsWith('I|')) {
            const els = ctx.raiz.querySelectorAll('#' + CSS.escape(atalho.ident.slice(2)));
            const item = els.length === 1 ? coletar(ctx, els)[0] : null;
            if (item && item.ident === atalho.ident && item.alt === atalho.alt) return { item };
        }
        if (atalho.ident.startsWith('L|')) {
            const miradas = paraSelo ? [] : linhasEmMira(ctx.raiz);
            for (const tr of miradas) {
                const r = achar(atalho, coletar(ctx, tr.querySelectorAll(SEL)));
                if (r.item) return r;
            }
            if (!memoria.linhas) {
                const els = [], tabelas = [...ctx.raiz.querySelectorAll('table')];
                for (const el of ctx.raiz.querySelectorAll('[id]')) if (el.shadowRoot && el.id !== ID_CASA) tabelas.push(...el.shadowRoot.querySelectorAll('table'));
                // Amostra para saber se o botão existe na tela; quem aciona é sempre a linha apontada.
                for (const tab of tabelas) for (const l of [...tab.rows].slice(0, 60)) els.push(...l.querySelectorAll(SEL));
                memoria.linhas = coletar(ctx, new Set(els));
            }
            const r = achar(atalho, memoria.linhas);
            const tab = r.item && tabelaDe(r.item.el);
            if (tab && !paraSelo) {
                if (miradas.some(tr => tab.contains(tr))) return { motivo: 'essa linha não tem esse botão' };
                r.item.apontar = tab.rows.length > 60; // só uma amostra foi lida: não dá para dizer que é o único
            }
            return r.item || miradas.length ? r : { motivo: 'passe o mouse na linha desejada' };
        }
        memoria.outros = memoria.outros || coletar(ctx, undefined, !ctx.pag.endsWith(':60')); // no Mapa do Sistema as linhas são páginas
        return achar(atalho, memoria.outros);
    }

    /* ================== MENU DO SISTEMA ================== */

    let menuPronto = null;

    function menuDoSistema() {
        if (menuPronto) return menuPronto;
        const paginas = new Map();
        const juntar = (app, num, nome, caminho) => {
            nome = semContagem(nome);
            if (!num || num === '0' || !nome || paginas.has(`${app}:${num}`)) return;
            paginas.set(`${app}:${num}`, { app, num, nome, caminho });
        };
        const doLink = href => /f\?p=(\d+):(\d+):/.exec(href || '');
        try {
            const $ = pagina.apex?.jQuery;
            const ad = $ && $('#t_TreeNav').treeView('getNodeAdapter');
            const andar = (no, trilha) => {
                for (let i = 0, n = ad.childCount(no) || 0; i < n; i++) {
                    const f = ad.child(no, i), nome = limpar(ad.getLabel(f)), m = doLink(ad.getLink ? ad.getLink(f) : f.link);
                    if (m) juntar(m[1], m[2], nome, trilha.join(' › '));
                    if (ad.hasChildren(f)) andar(f, [...trilha, semContagem(nome)]);
                }
            };
            if (ad) andar(ad.root(), []);
        } catch (_e) { /* menu em outro formato: usa a lista do HTML e o mapa guardado */ }
        for (const a of document.querySelectorAll('#t_TreeNav a[href]')) { const m = doLink(a.getAttribute('href')); if (m) juntar(m[1], m[2], a.textContent, ''); }
        lerMapaDoSistema(juntar);
        const guardado = ler(K_MAPA, []);
        if (Array.isArray(guardado)) guardado.filter(p => p && p.app && p.num).forEach(p => juntar(p.app, p.num, p.nome, p.caminho || ''));
        const lista = [...paginas.values()], vezes = {};
        for (const p of lista) vezes[p.nome] = (vezes[p.nome] || 0) + 1;
        for (const p of lista) if (vezes[p.nome] > 1 && p.caminho) p.nome = `${p.caminho.split(' › ').pop()} › ${p.nome}`; // "Atual" existe em três menus
        if (lista.length && JSON.stringify(lista) !== JSON.stringify(guardado)) gravar(K_MAPA, lista);
        if (lista.length) menuPronto = lista;
        return lista;
    }

    // A tela "Mapa do Sistema" (página 60) lista também páginas que o menu não mostra.
    function lerMapaDoSistema(juntar) {
        if (valorDe(document, 'pFlowStepId') !== '60') return;
        let setor = '', grupo = '';
        for (const tr of document.querySelectorAll('.a-IRR-table tr')) {
            const cel = tr.cells?.[0], a = q(tr, 'td a[href*="f?p="]');
            if (!cel || !a) continue;
            const bruto = limpar(cel.textContent), nome = nomeDaLinha(tr);
            const nivel = /^->/.test(bruto) ? 3 : /^\*/.test(bruto) ? 2 : 1;
            const p = paginaDoLink(a);
            if (p) juntar(p.app, p.num, nome, nivel === 1 ? '' : nivel === 2 ? setor : [setor, grupo].filter(Boolean).join(' › '));
            if (nivel === 1) { setor = nome; grupo = ''; } else if (nivel === 2) grupo = nome;
        }
    }

    function abrirPagina(app, num) {
        const sessao = valorDe(document, 'pInstance') || pagina.apex?.env?.APP_SESSION || new URLSearchParams(location.search).get('session') || /[?&]p=\d+:\w+:(\d+)/.exec(location.search)?.[1];
        if (!sessao) { avisar('Não encontrei a sessão do sistema nesta página.', 'erro'); return; }
        const raiz = location.pathname.includes('/r/') ? location.pathname.split('/r/')[0] + '/' : location.pathname.replace(/[^/]*$/, '');
        location.assign(`${location.origin}${raiz}f?p=${app}:${num}:${sessao}:::::`);
    }

    /* ================== ACIONAR ================== */

    let ultimo = { ident: '', hora: 0 };

    function elementoDaVez(item) {
        if (!item.porLinha) return item.el;
        if (item.els.length === 1 && !item.apontar) return item.els[0];
        for (const tr of linhasEmMira(item.ctx.raiz)) { const el = item.els.find(e => tr.contains(e)); if (el) return el; }
        return null;
    }

    function acionar(atalho, item) {
        const agora = Date.now();
        if (ultimo.ident === atalho.ident && agora - ultimo.hora < 500) return;
        const el = elementoDaVez(item);
        if (!el) { avisar(`Passe o mouse na linha desejada e aperte ${atalho.tecla} de novo.`); return; }
        if (item.travado) { avisar(`“${item.nome}” está bloqueado pelo sistema agora.`, 'erro'); return; }
        ultimo = { ident: atalho.ident, hora: agora };
        piscar(el, item.ctx);
        avisar(item.nome, 'tecla', atalho.tecla);
        const vista = el.ownerDocument.defaultView;
        // O painel Atalhos Rápidos monta o endereço no apertar do mouse, antes do clique.
        if (el.getRootNode().host) el.dispatchEvent(new vista.MouseEvent('pointerdown', { bubbles: true, composed: true, cancelable: true }));
        if (typeof el.click === 'function') el.click();
        else el.dispatchEvent(new vista.MouseEvent('click', { bubbles: true, composed: true, cancelable: true }));
    }

    // Cada página tem as suas teclas. As que valem em todas só entram onde a página não usa a mesma tecla.
    function valendo(atalhos, { lista, bloqueado }) {
        // Com uma janela aberta, o que está atrás dela não responde.
        const ativos = lista.filter(ctx => !(bloqueado && ctx.doc === document && !ctx.janela));
        const donas = new Set(atalhos.filter(a => ativos.some(ctx => ctx.pag === a.pag)).map(a => a.tecla));
        return ativos.map(ctx => ({ ctx, daqui: atalhos.filter(a => a.pag === ctx.pag || (a.pag === '*' && !donas.has(a.tecla) && (a.tipo === 'botao' || (ctx.doc === document && !bloqueado)))) })).filter(x => x.daqui.length);
    }

    let presa = ''; // tecla que acabou de acionar e ainda está apertada
    function aoTeclar(e) {
        if (e.key === 'Tab') mira = 'tab';
        if (e.repeat && presa && e.code === presa) { parar(e); return; } // não deixa a repetição cair num campo que o botão abriu
        presa = '';
        if (captura) { teclaDaCaptura(e); return; }
        if (escolhendo && e.key === 'Escape') { parar(e); sairDaEscolha(); abrirPainel(true); return; }
        if (escolhendo || prefs.pausado || !e.isTrusted || e.defaultPrevented) return;
        const tecla = lerTecla(e);
        if (!tecla) return;
        const candidatos = lerAtalhos().filter(a => a.tecla === tecla);
        if (!candidatos.length || digitando(e)) return;

        const visao = contextos(e.composedPath()[0]?.ownerDocument), { bloqueado } = visao;
        let falha = null;
        if (!e.repeat) presa = e.code;
        for (const { ctx, daqui } of valendo(candidatos, visao)) {
            const memoria = {};
            for (const a of daqui) {
                const r = resolver(a, ctx, memoria);
                if (r.item) {
                    parar(e);
                    if (!e.repeat) acionar(a, r.item);
                    return;
                }
                if (a.tipo === 'pagina' && ctx.doc === document && !bloqueado) {
                    parar(e);
                    if (!e.repeat) { avisar(a.nome, 'tecla', a.tecla); abrirPagina(a.app, a.num); }
                    return;
                }
                if (a.pag !== '*' || ctx.doc === document) falha = falha || { a, motivo: r.motivo };
            }
        }
        if (!falha || bloqueado) presa = '';
        else {
            parar(e);
            if (!e.repeat) avisar(`${falha.a.tecla} · “${falha.a.nome}”: ${falha.motivo}.`, 'erro');
        }
    }

    const aoSoltarTecla = e => { if (e.code === presa) presa = ''; };

    // Esc tira o cursor do campo e deixa as teclas prontas (o sistema abre muita tela já com o cursor num campo).
    function aoSoltarCampo(e) {
        if (e.key !== 'Escape' || captura || escolhendo) return;
        const doc = e.target?.ownerDocument || document;
        if (doc !== document || e.composedPath().includes(casa) || janelaPorCima(document)) return;
        const el = focoProfundo(document);
        if (!editavel(el) || el.getAttribute('aria-expanded') === 'true' || el.closest('[role=menu],[role=menubar],[role=listbox]')) return;
        // Espera o sistema reagir ao Esc (a pesquisa do relatório usa a tecla) e só então solta o campo.
        setTimeout(() => { if (el.isConnected && focoProfundo(document) === el) el.blur(); }, 0);
    }

    const parar = e => { e.preventDefault(); e.stopImmediatePropagation(); };

    /* ================== VINCULAR ================== */

    let captura = null;    // { item, tecla, conflito }
    let escolhendo = false;

    const podeEmTodas = i => i.amplo === true || i.tipo === 'pagina' || i.pag === '*';
    const mesmoBotao = (a, i) => a.ident === i.ident && (a.n ?? -1) === (i.n ?? -1);
    // A tecla dada nesta página vem antes da que vale em todas.
    const atalhoDe = (i, lista = lerAtalhos()) => lista.find(a => mesmoBotao(a, i) && a.pag === i.pag) || (podeEmTodas(i) && lista.find(a => mesmoBotao(a, i) && a.pag === '*')) || undefined;
    const paginaDe = i => i.pag === '*' ? chavePagina(document) : i.pag;
    const numeroDa = pag => /^\d+:(\d+)$/.exec(pag)?.[1] || '';

    // vale: a página em que a tecla vai funcionar, ou '*' para todas. Sem escolha, é só a página.
    function pedirTecla(item) {
        captura = { item, erro: '', conflito: null, vale: atalhoDe(item)?.pag || paginaDe(item) };
        desenharCaptura();
    }
    function mudarAlcance(vale) {
        const atual = atalhoDe(captura.item);
        captura.vale = vale;
        captura.erro = '';
        captura.conflito = null;
        if (atual && atual.pag !== vale) tentar(atual.tecla); else desenharCaptura();
    }
    function tentar(tecla) {
        const { item, vale } = captura;
        const brigam = lerAtalhos().filter(a => a.tecla === tecla && a.pag === vale && !mesmoBotao(a, item));
        if (brigam.length) { captura.erro = ''; captura.conflito = { tecla, brigam }; desenharCaptura(); return; }
        vincular(item, tecla, vale);
    }

    function teclaDaCaptura(e) {
        const dentro = e.composedPath().includes(casa);
        const base = e.key;
        if (base === 'Escape') { parar(e); fecharCaptura(); return; }
        if (dentro && ['Enter', ' ', 'Tab'].includes(base)) return; // usar os botões da janelinha pelo teclado
        if (e.repeat) { parar(e); return; }
        const tecla = lerTecla(e);
        parar(e);
        if (!tecla) {
            if (base === 'Dead') { captura.erro = 'Tecla de acento não serve. Escolha outra.'; captura.conflito = null; desenharCaptura(); }
            return;
        }
        const motivo = recusar(tecla);
        if (motivo) { captura.erro = motivo; captura.conflito = null; desenharCaptura(); return; }
        tentar(tecla);
    }

    function vincular(item, tecla, vale) {
        const todos = lerAtalhos(), atual = atalhoDe(item, todos);
        const lista = todos.filter(a => a !== atual && !(a.pag === vale && (a.tecla === tecla || mesmoBotao(a, item))));
        const salvo = item.reg !== undefined; // veio de "Meus atalhos": já sabe de que tela é
        const titulo = salvo && item.pag === vale ? item.onde : limpar((item.ctx?.doc || document).title);
        lista.push({
            tecla, tipo: item.tipo, ident: item.ident, alt: item.alt || '', unico: item.unico === true, n: item.n, total: item.total, pag: vale, amplo: podeEmTodas(item),
            nome: item.nome, onde: vale === '*' ? '' : titulo, reg: (salvo ? item.reg : item.onde) || '', app: item.app, num: item.num
        });
        gravar(K_ATALHOS, lista);
        fecharCaptura();
        const outras = new Set(lista.filter(a => a.tecla === tecla && a.pag !== '*' && a.pag !== vale).map(a => a.pag)).size;
        avisar(vale !== '*' ? `${item.nome}: só ${vale === chavePagina(document) || item.ctx ? 'nesta página' : 'na página ' + numeroDa(vale)}` : outras ? `${item.nome}: em todas, menos onde a página já usa ${tecla}` : `${item.nome}: em todas as páginas`, vale === '*' && outras ? '' : 'tecla', tecla);
        atualizar();
    }

    function remover(item) {
        const antes = lerAtalhos(), atual = atalhoDe(item, antes);
        gravar(K_ATALHOS, antes.filter(a => a !== atual));
        fecharCaptura();
        avisar(`“${item.nome}” ficou sem tecla.`, '', '', () => { gravar(K_ATALHOS, antes); atualizar(); });
        atualizar();
    }

    function fecharCaptura() {
        captura = null;
        cartao.hidden = true;
        cartao.replaceChildren();
        atualizar();
    }

    /* ================== TELA ================== */

    const casa = document.createElement('div');
    casa.id = ID_CASA;
    casa.setAttribute('data-html2canvas-ignore', '');
    const sombra = casa.attachShadow({ mode: 'open' });

    function criar(tag, props = {}, ...filhos) {
        const el = document.createElement(tag);
        for (const [k, v] of Object.entries(props)) {
            if (k === 'class') el.className = v;
            else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
            else if (k in el && typeof v !== 'string') el[k] = v;
            else el.setAttribute(k, v);
        }
        el.append(...filhos.filter(f => f !== null && f !== undefined && f !== false));
        return el;
    }
    const teclaVisual = t => criar('kbd', {}, t);

    const ESTILO = `
:host{all:initial!important;position:fixed!important;inset:0!important;z-index:2147483647!important;pointer-events:none!important;display:block!important}
*{box-sizing:border-box}
[hidden]{display:none!important}
.tudo{--papel:#fff;--fundo:#f4f5f6;--tinta:#1d2429;--tinta2:#5c676f;--linha:#dde1e4;--acento:#0b6e63;--acento-t:#fff;--erro:#b3261e;--tecla:#fbfcfc;--tecla-b:#b9c1c6;
font:14px/1.35 "Oracle Sans","Segoe UI",system-ui,sans-serif;color:var(--tinta)}
.tudo.escuro{color-scheme:dark;--papel:#20262a;--fundo:#2a3136;--tinta:#eef1f2;--tinta2:#a9b4ba;--linha:#3b444a;--acento:#4cc2b2;--acento-t:#08231f;--erro:#ff9b92;--tecla:#333c42;--tecla-b:#5d6a72}
button,input{font:inherit;color:inherit;margin:0}
button{cursor:pointer}
button:focus-visible,input:focus-visible{outline:2px solid var(--acento);outline-offset:2px}
kbd.fraca{opacity:.4}
kbd{display:inline-block;font:600 12px/1 "Segoe UI",system-ui,sans-serif;padding:5px 8px;min-width:26px;text-align:center;white-space:nowrap;color:var(--tinta);background:var(--tecla);border:1px solid var(--tecla-b);border-bottom-width:3px;border-radius:6px}
.orelha{position:fixed;right:0;pointer-events:auto;display:grid;place-items:center;width:34px;height:44px;padding:0;color:var(--tinta);background:var(--papel);border:1px solid var(--linha);border-right:0;border-radius:10px 0 0 10px;box-shadow:0 2px 8px #0002;touch-action:none}
.orelha:hover{background:var(--fundo)}
.orelha svg{width:20px;height:20px;display:block}
.orelha i{position:absolute;left:5px;top:5px;width:7px;height:7px;border-radius:50%;background:var(--tecla-b)}
.orelha.ativa i{background:#1f9d6b}
.painel{position:fixed;right:12px;top:12px;bottom:12px;max-height:720px;margin:auto 0;width:420px;max-width:calc(100vw - 24px);pointer-events:auto;display:flex;flex-direction:column;background:var(--papel);border:1px solid var(--linha);border-radius:14px;box-shadow:0 12px 40px #0003;overflow:hidden}
.topo{display:flex;align-items:center;gap:8px;padding:14px 10px 4px 16px}
.topo h2{font-size:17px;font-weight:650;margin:0;flex:1;white-space:nowrap}
.x{width:32px;height:32px;padding:0;border:0;border-radius:8px;background:none;font-size:20px;line-height:1;color:var(--tinta2)}
.x:hover{background:var(--fundo);color:var(--tinta)}
.estado{padding:0 16px 12px;color:var(--tinta2);font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.estado b{font-weight:600;color:var(--tinta)}
.principal{margin:0 16px 12px;padding:10px 14px;border:0;border-radius:9px;background:var(--acento);color:var(--acento-t);font-weight:600;white-space:nowrap}
.principal:hover{filter:brightness(1.08)}
.guias{display:flex;gap:18px;padding:0 16px;border-bottom:1px solid var(--linha)}
.guias button{padding:8px 0;border:0;border-bottom:2px solid transparent;background:none;color:var(--tinta2);white-space:nowrap}
.guias button[aria-selected=true]{color:var(--tinta);border-color:var(--acento);font-weight:600}
.busca{margin:10px 16px 6px;padding:8px 11px;border:1px solid var(--linha);border-radius:9px;background:var(--fundo);width:calc(100% - 32px)}
.busca::placeholder{color:var(--tinta2)}
.lista{flex:1;min-height:80px;overflow-y:auto;padding:0 8px 8px;overscroll-behavior:contain}
.grupo{padding:12px 8px 4px;font-size:12px;font-weight:600;color:var(--tinta2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.linha{display:flex;align-items:center;gap:10px;width:100%;padding:7px 8px;border:0;border-radius:8px;background:none;text-align:left}
.linha:hover,.linha:focus-visible{background:var(--fundo)}
.linha span{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.linha small{margin-left:8px;font-size:12px;color:var(--tinta2)}
.linha em{font-style:normal;font-size:13px;color:var(--acento);white-space:nowrap}
.vazio{padding:22px 12px;color:var(--tinta2);text-align:center}
.pe{display:flex;gap:18px;padding:10px 16px;border-top:1px solid var(--linha);font-size:13px}
.pe label{display:flex;align-items:center;gap:7px;cursor:pointer;white-space:nowrap}
.pe input{accent-color:var(--acento);width:16px;height:16px}
.fundo{position:fixed;inset:0;pointer-events:auto;display:grid;place-items:center;background:#0006}
.cartao{width:380px;max-width:calc(100vw - 32px);padding:22px;background:var(--papel);border-radius:14px;box-shadow:0 16px 50px #0005;text-align:center}
.cartao h3{margin:0 0 2px;font-size:17px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cartao p{margin:0;color:var(--tinta2);font-size:13px}
.alcance{display:flex;gap:4px;margin:12px 0 0;padding:4px;border-radius:10px;background:var(--fundo)}
.alcance button{flex:1;padding:8px 6px;border:0;border-radius:7px;background:none;color:var(--tinta2);font-size:13px;white-space:nowrap}
.alcance button[aria-pressed=true]{background:var(--papel);color:var(--tinta);font-weight:600;box-shadow:0 1px 3px #0003}
.espera{margin:16px 0;padding:18px 12px;border:1px dashed var(--tecla-b);border-radius:10px;background:var(--fundo);font-weight:600}
.espera kbd{font-size:18px;padding:9px 14px}
.cartao .erro{color:var(--erro);margin-bottom:12px}
.acoes{display:flex;gap:8px;justify-content:center;margin-top:14px;flex-wrap:wrap}
.acoes button{padding:9px 14px;border-radius:9px;border:1px solid var(--linha);background:var(--papel);white-space:nowrap}
.acoes button:hover{background:var(--fundo)}
.acoes button.forte{background:var(--acento);border-color:var(--acento);color:var(--acento-t);font-weight:600}
.avisos{position:fixed;left:50%;bottom:72px;transform:translateX(-50%);display:flex;align-items:center;gap:10px;max-width:calc(100vw - 32px);padding:9px 14px;color:var(--tinta);background:var(--papel);border:1px solid var(--linha);border-radius:10px;box-shadow:0 6px 24px #0003}
.avisos.erro{border-color:var(--erro)}
.avisos button{pointer-events:auto;border:0;background:none;color:var(--acento);font-weight:600;padding:2px 4px}
.faixa{position:fixed;bottom:16px;left:50%;transform:translateX(-50%);pointer-events:auto;display:flex;align-items:center;gap:14px;padding:9px 10px 9px 16px;background:var(--papel);border:1px solid var(--linha);border-radius:12px;box-shadow:0 6px 24px #0003;white-space:nowrap}
.faixa button{padding:7px 12px;border-radius:8px;border:1px solid var(--linha);background:none}
.marca{position:fixed;border:2px solid var(--acento);border-radius:6px;background:#0b6e6314}
.marca.viva{background:#0b6e6340;box-shadow:0 0 0 3px #0b6e6340}
.pisca{position:fixed;border:3px solid var(--acento);border-radius:7px;animation:some .5s ease-out forwards}
@keyframes some{to{opacity:0}}
.selo{position:fixed;transform:translate(-60%,-45%);font-size:10px;padding:2px 5px 1px;min-width:18px;border-bottom-width:2px;border-radius:4px;box-shadow:0 1px 3px #0003}
@media (prefers-reduced-motion:reduce){.pisca{animation-duration:.01s}}
@media print{.tudo{display:none!important}}`;

    const folha = document.createElement('style');
    folha.textContent = ESTILO;
    const tudo = criar('div', { class: 'tudo' });
    const selos = criar('div');
    const marcas = criar('div');
    const orelha = criar('button', { class: 'orelha', type: 'button', 'aria-label': 'Atalhos por tecla' });
    orelha.innerHTML = '<i></i><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><rect x="2.5" y="6" width="19" height="12" rx="2.5"/><path d="M6.5 10h.01M10 10h.01M14 10h.01M17.5 10h.01M8 14h8"/></svg>';
    const painel = criar('section', { class: 'painel', hidden: true, role: 'region', 'aria-label': 'Atalhos por tecla' });
    const faixa = criar('div', { class: 'faixa', hidden: true });
    const cartao = criar('div', { class: 'fundo', hidden: true });
    const avisos = criar('div', { class: 'avisos', hidden: true, role: 'status' });
    tudo.append(selos, marcas, orelha, painel, faixa, cartao, avisos);
    sombra.append(folha, tudo);

    /* ---- avisos ---- */
    let relogioAviso = 0;
    function avisar(texto, tipo = '', tecla = '', desfazer = null) {
        clearTimeout(relogioAviso);
        avisos.className = 'avisos' + (tipo === 'erro' ? ' erro' : '');
        avisos.replaceChildren(...[tecla && teclaVisual(tecla), criar('span', {}, texto), desfazer && criar('button', { type: 'button', onclick: () => { avisos.hidden = true; desfazer(); } }, 'Desfazer')].filter(Boolean));
        avisos.hidden = false;
        relogioAviso = setTimeout(() => { avisos.hidden = true; }, desfazer ? 6000 : tipo === 'tecla' ? 1600 : 4000);
    }

    function caixa(el, ctx) {
        const r = el.getBoundingClientRect();
        return { x: r.left + ctx.dx, y: r.top + ctx.dy, l: r.width, a: r.height };
    }
    function por(div, c, folga = 2) {
        Object.assign(div.style, { left: c.x - folga + 'px', top: c.y - folga + 'px', width: c.l + folga * 2 + 'px', height: c.a + folga * 2 + 'px' });
        return div;
    }
    function piscar(el, ctx) {
        const d = por(criar('div', { class: 'pisca' }), caixa(el, ctx), 4);
        tudo.append(d);
        setTimeout(() => d.remove(), 600);
    }

    /* ---- janela "aperte a tecla" ---- */
    function desenharCaptura() {
        const { item, erro, conflito, vale } = captura;
        const casaDele = paginaDe(item), num = numeroDa(casaDele);
        const soAqui = casaDele === chavePagina(document) || item.ctx || !num ? 'Só nesta página' : `Só na página ${num}`;
        const opcao = (v, nome) => criar('button', { type: 'button', 'aria-pressed': String(vale === v), onclick: () => mudarAlcance(v) }, nome);
        const atual = atalhoDe(item);
        const botoes = [];
        if (conflito) {
            botoes.push(criar('button', { type: 'button', class: 'forte', onclick: () => vincular(item, conflito.tecla, vale) }, 'Passar para este'));
            botoes.push(criar('button', { type: 'button', onclick: () => { captura.conflito = null; desenharCaptura(); } }, 'Escolher outra'));
        } else if (atual) botoes.push(criar('button', { type: 'button', onclick: () => remover(item) }, 'Tirar a tecla'));
        botoes.push(criar('button', { type: 'button', onclick: fecharCaptura }, 'Cancelar'));
        const dono = conflito?.brigam[0];
        const cx = criar('div', { class: 'cartao', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Escolher tecla', tabindex: '-1' },
            criar('h3', { title: item.nome }, item.nome),
            podeEmTodas(item) ? criar('div', { class: 'alcance', role: 'group', 'aria-label': 'Onde a tecla vale' }, opcao(casaDele, soAqui), opcao('*', 'Em todas as páginas'))
                : criar('p', {}, item.porLinha ? `${soAqui}, na linha onde o mouse estiver` : soAqui),
            criar('div', { class: 'espera' }, ...(conflito ? [teclaVisual(conflito.tecla)] : atual ? [teclaVisual(atual.tecla)] : ['Aperte a tecla que você quer'])),
            erro && criar('p', { class: 'erro' }, erro),
            conflito && criar('p', { class: 'erro' }, `Já aciona “${dono.nome}”${conflito.brigam.length > 1 ? ` e mais ${conflito.brigam.length - 1}` : ''} ${vale === '*' ? 'em todas as páginas' : 'nessa página'}.`),
            !conflito && atual && criar('p', {}, 'Aperte outra tecla para trocar'),
            criar('div', { class: 'acoes' }, ...botoes));
        cartao.replaceChildren(cx);
        cartao.hidden = false;
        cx.focus({ preventScroll: true });
    }
    cartao.addEventListener('click', e => { if (e.target === cartao) fecharCaptura(); });

    /* ---- escolher na tela ---- */
    let alvos = [], engolir = false;
    function entrarNaEscolha() {
        abrirPainel(false);
        escolhendo = true;
        faixa.replaceChildren(criar('span', {}, 'Clique no botão que vai receber a tecla'), criar('button', { type: 'button', onclick: () => { sairDaEscolha(); abrirPainel(true); } }, 'Sair (Esc)'));
        faixa.hidden = false;
        desenharMarcas();
    }
    function sairDaEscolha() {
        escolhendo = false;
        faixa.hidden = true;
        marcas.replaceChildren();
        alvos = [];
        atualizar();
    }
    function itensDaqui() {
        const { lista, bloqueado } = contextos();
        const itens = [];
        for (const ctx of lista) if (!(bloqueado && ctx.doc === document && !ctx.janela)) itens.push(...coletar(ctx));
        return itens;
    }
    function desenharMarcas() {
        alvos = [];
        for (const item of itensDaqui()) for (const el of item.els || [item.el]) {
            const c = caixa(el, item.ctx);
            if (c.x + c.l < 0 || c.y + c.a < 0 || c.x > innerWidth || c.y > innerHeight || coberto(el)) continue;
            alvos.push({ item, el, c, div: por(criar('div', { class: 'marca' }), c) });
        }
        const topo = { doc: document, dx: 0, dy: 0, pag: chavePagina(document) };
        if (!janelaPorCima(document)) for (const el of document.querySelectorAll('#t_TreeNav .a-TreeView-content')) {
            const p = paginaDoLink(q(el, 'a[href]') || el), m = p && menuDoSistema().find(x => x.app === p.app && x.num === p.num);
            if (!m || !visivel(el) || coberto(el)) continue;
            const c = caixa(el, topo);
            alvos.push({ item: { tipo: 'pagina', pag: topo.pag, amplo: true, ident: `P|${m.app}:${m.num}`, app: m.app, num: m.num, nome: m.nome, el, ctx: topo }, el, c, div: por(criar('div', { class: 'marca' }), c) });
        }
        marcas.replaceChildren(...alvos.map(a => a.div));
    }
    function alvoEm(x, y) {
        return alvos.filter(a => x >= a.c.x - 2 && y >= a.c.y - 2 && x <= a.c.x + a.c.l + 2 && y <= a.c.y + a.c.a + 2).sort((a, b) => a.c.l * a.c.a - b.c.l * b.c.a)[0];
    }
    function pontoDe(e) {
        let x = e.clientX, y = e.clientY, vista = e.view;
        try { while (vista && vista !== vista.parent && vista.frameElement) { const r = vista.frameElement.getBoundingClientRect(); x += r.left + vista.frameElement.clientLeft; y += r.top + vista.frameElement.clientTop; vista = vista.parent; } } catch (_e) { /* ok */ }
        return [x, y];
    }
    // Enquanto escolhe, nenhum clique chega ao sistema: apertar um botão só o seleciona.
    function aoApontar(e) {
        if (e.type === 'pointerdown') engolir = false;
        if (!escolhendo && !engolir) return;
        if (escolhendo && e.composedPath().includes(casa)) return;
        parar(e);
        if (e.type === 'click') engolir = false;
        if (e.type === 'pointerup') setTimeout(() => { engolir = false; }, 400); // botão bloqueado não gera clique
        if (!escolhendo || e.type !== 'pointerdown') return;
        const a = alvoEm(...pontoDe(e));
        engolir = true;
        if (a) { sairDaEscolha(); pedirTecla(a.item); }
    }
    function aoMover(e) {
        if (e.movementX || e.movementY) mira = 'mouse';
        if (!escolhendo) return;
        const a = alvoEm(...pontoDe(e));
        for (const o of alvos) o.div.classList.toggle('viva', o === a);
    }

    function coberto(el) {
        const doc = el.ownerDocument, r = el.getBoundingClientRect(), vista = doc.defaultView;
        const x = Math.min(Math.max(r.left + r.width / 2, 1), vista.innerWidth - 1), y = Math.min(Math.max(r.top + r.height / 2, 1), vista.innerHeight - 1);
        if (x < r.left || x > r.right || y < r.top || y > r.bottom) return true;
        const topo = doPonto(doc, x, y);
        if (!topo || topo.id === ID_CASA || casa.contains(topo) || topo.getRootNode() === sombra) return false;
        return !(el.contains(topo) || topo.contains(el));
    }

    /* ---- teclas desenhadas nos botões ---- */
    let fixos = [];
    function desenharSelos() {
        fixos = [];
        const meus = lerAtalhos();
        if (prefs.mostrar && !prefs.pausado && !escolhendo && meus.length && !document.hidden) {
            for (const { ctx, daqui } of valendo(meus, contextos())) {
                const memoria = {};
                for (const a of daqui) {
                    const item = resolver(a, ctx, memoria, true).item;
                    if (!item) continue;
                    const k = teclaVisual(a.tecla);
                    k.className = 'selo';
                    const el = item.porLinha && item.th && visivel(item.th) ? item.th : item.el;
                    fixos.push({ k, el, ctx });
                }
            }
        }
        selos.replaceChildren(...fixos.map(f => f.k));
        moverSelos();
    }
    function moverSelos() {
        for (const f of fixos) {
            const some = !visivel(f.el) || coberto(f.el);
            f.k.hidden = some;
            if (some) continue;
            const c = caixa(f.el, f.ctx);
            f.k.style.left = Math.min(Math.max(c.x + c.l, 22), innerWidth - 12) + 'px';
            f.k.style.top = Math.max(c.y, 8) + 'px';
        }
    }

    /* ---- painel ---- */
    let guia = 'pagina', filtro = '', marcaViva = null;
    const lista = criar('div', { class: 'lista' });
    const estado = criar('div', { class: 'estado' });
    const guias = criar('div', { class: 'guias', role: 'tablist' });
    const busca = criar('input', { class: 'busca', type: 'search', placeholder: 'Procurar botão ou página', 'aria-label': 'Procurar botão ou página', autocomplete: 'off', oninput: () => { filtro = chaveTexto(busca.value); desenharLista(); } });
    const cxMostrar = criar('input', { type: 'checkbox', onchange: () => { prefs.mostrar = cxMostrar.checked; salvarPrefs(); atualizar(); } });
    const cxPausar = criar('input', { type: 'checkbox', onchange: () => { prefs.pausado = cxPausar.checked; salvarPrefs(); atualizar(); } });
    painel.append(
        criar('div', { class: 'topo' }, criar('h2', {}, 'Atalhos por tecla'), criar('button', { class: 'x', type: 'button', 'aria-label': 'Fechar', onclick: () => abrirPainel(false) }, '×')),
        estado,
        criar('button', { class: 'principal', type: 'button', onclick: entrarNaEscolha }, 'Escolher um botão na tela'),
        guias, busca, lista,
        criar('div', { class: 'pe' }, criar('label', {}, cxMostrar, 'Mostrar teclas nos botões'), criar('label', {}, cxPausar, 'Pausar atalhos')));

    function abrirPainel(abrir) {
        painel.hidden = !abrir;
        orelha.hidden = abrir;
        marcar(null);
        if (abrir) { cxMostrar.checked = prefs.mostrar; cxPausar.checked = prefs.pausado; desenharPainel(); }
        else if (sombra.activeElement) sombra.activeElement.blur();
        atualizarEstado();
    }

    function marcar(item) {
        marcaViva?.remove();
        marcaViva = null;
        const el = item?.el;
        if (!el || !visivel(el)) return;
        marcaViva = por(criar('div', { class: 'marca viva' }), caixa(el, item.ctx), 3);
        marcas.append(marcaViva);
    }

    let itensPainel = [];
    function desenharPainel() {
        itensPainel = itensDaqui();
        desenharLista();
    }

    function desenharLista() {
        const meus = lerAtalhos(), menu = menuDoSistema(), aqui = chavePagina(document);
        const donas = new Set(meus.filter(a => a.pag === aqui).map(a => a.tecla));
        const abas = [['pagina', `Nesta página (${itensPainel.length})`], ['menu', `Menu (${menu.length})`], ['meus', `Meus atalhos (${meus.length})`]];
        guias.replaceChildren(...abas.map(([id, nome]) => criar('button', { type: 'button', role: 'tab', 'aria-selected': String(guia === id), onclick: () => { guia = id; lista.scrollTop = 0; desenharLista(); } }, nome)));

        let grupos = new Map();
        const por_ = (g, i) => { if (!grupos.has(g)) grupos.set(g, []); grupos.get(g).push(i); };
        const vez = i => i.tipo === 'pagina' ? 1 : i.amplo ? 2 : 0; // primeiro o que é só desta página
        if (guia === 'pagina') [...itensPainel].sort((a, b) => vez(a) - vez(b)).forEach(i => por_(i.tipo === 'pagina' ? 'Abrem outra página' : i.amplo ? 'Topo do sistema' : i.onde || 'Página', i));
        if (guia === 'menu') menu.forEach(p => por_(p.caminho || p.nome, { tipo: 'pagina', pag: aqui, amplo: true, ident: `P|${p.app}:${p.num}`, app: p.app, num: p.num, nome: p.nome }));
        if (guia === 'meus') {
            const ordem = a => a.pag === aqui ? 0 : a.pag === '*' ? 1 : 2; // primeiro as desta página
            const nomeDa = a => a.onde && numeroDa(a.pag) ? `${a.onde} (página ${numeroDa(a.pag)})` : a.onde || a.pag;
            [...meus].sort((a, b) => ordem(a) - ordem(b)).forEach(a => por_(a.pag === aqui ? 'Nesta página' : a.pag === '*' ? 'Em todas as páginas' : nomeDa(a), a));
        }
        const combina = (i, g) => !filtro || chaveTexto(i.nome).includes(filtro) || chaveTexto(g).includes(filtro) || chaveTexto(atalhoDe(i, meus)?.tecla).trim() === filtro;

        const nos = [];
        for (const [g, itens] of grupos) {
            const bons = itens.filter(i => combina(i, g));
            if (!bons.length) continue;
            nos.push(criar('div', { class: 'grupo', title: g }, g));
            for (const i of bons) {
                const a = atalhoDe(i, meus), k = a && teclaVisual(a.tecla);
                if (k && a.pag === '*' && donas.has(a.tecla)) { k.className = 'fraca'; k.title = 'Nesta página a tecla é de outro botão'; }
                nos.push(criar('button', { class: 'linha', type: 'button', title: i.nome, onclick: () => pedirTecla(i), onmouseenter: () => marcar(i), onmouseleave: () => marcar(null) },
                    criar('span', {}, i.nome, guia === 'meus' && i.tipo === 'botao' && i.reg && criar('small', {}, i.reg)), k || criar('em', {}, 'Vincular')));
            }
        }
        if (!nos.length) nos.push(criar('div', { class: 'vazio' }, filtro ? 'Nada encontrado com esse nome.' : guia === 'meus' ? 'Você ainda não vinculou nenhuma tecla.' : guia === 'menu' ? 'Abra o Mapa do Sistema uma vez para carregar as páginas.' : 'Nenhum botão nesta página.'));
        const y = lista.scrollTop;
        lista.replaceChildren(...nos);
        lista.scrollTop = y;
    }

    let estadoAnterior = '';
    function atualizarEstado() {
        const { doc, el } = focoGeral();
        const noPainel = doc === document && document.activeElement === casa;
        const campo = !noPainel && (editavel(el) || docEditavel(doc));
        const novo = prefs.pausado ? 'pausado' : campo ? (doc === document && !janelaPorCima(document) ? 'campo' : 'janela') : 'ativo'; // na janela, Esc fecharia tudo
        tudo.classList.toggle('escuro', document.documentElement.getAttribute('data-romance-theme') === 'dark');
        if (novo === estadoAnterior) return;
        estadoAnterior = novo;
        orelha.classList.toggle('ativa', novo === 'ativo');
        orelha.title = { pausado: 'Atalhos por tecla: pausados', campo: 'Atalhos por tecla: esperando você sair do campo (Esc)', janela: 'Atalhos por tecla: esperando você clicar fora do campo', ativo: 'Atalhos por tecla: prontos' }[novo];
        estado.replaceChildren(...{ pausado: [criar('b', {}, 'Pausados'), ' até você desmarcar abaixo'], campo: [criar('b', {}, 'Esperando:'), ' cursor em um campo. Esc sai dele'], janela: [criar('b', {}, 'Esperando:'), ' clique fora do campo'], ativo: [criar('b', {}, 'Prontos'), ' para usar'] }[novo]);
    }

    function atualizar() {
        desenharSelos();
        atualizarEstado();
        if (!painel.hidden) desenharPainel();
    }

    /* ---- orelha arrastável na vertical ---- */
    let arrasto = null;
    const posicionar = () => { orelha.style.top = `clamp(4px, calc(${prefs.topo}% - 22px), calc(100% - 48px))`; };
    orelha.addEventListener('pointerdown', e => { arrasto = { y: e.clientY, moveu: false }; orelha.setPointerCapture(e.pointerId); });
    orelha.addEventListener('pointermove', e => {
        if (!arrasto || (!arrasto.moveu && Math.abs(e.clientY - arrasto.y) < 5)) return;
        arrasto.moveu = true;
        prefs.topo = Math.round(Math.min(Math.max(e.clientY / innerHeight * 100, 2), 98) * 10) / 10;
        posicionar();
    });
    orelha.addEventListener('click', () => {
        const moveu = arrasto?.moveu;
        arrasto = null;
        if (moveu) salvarPrefs(); else abrirPainel(true);
    });

    /* ================== LIGAR ================== */

    // O que acontece dentro do painel não interessa ao sistema (uma janela aberta tomaria o foco de volta).
    for (const t of ['keydown', 'keyup', 'keypress', 'click', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'focusin', 'focusout', 'input', 'change']) casa.addEventListener(t, e => e.stopPropagation());

    const ligados = new WeakSet();
    let agenda = 0, custo = 0;
    const agendar = () => { if (!agenda) agenda = setTimeout(() => { const t = performance.now(); agenda = 0; ligarTudo(); if (escolhendo) desenharMarcas(); else desenharSelos(); custo = performance.now() - t; }, Math.max(350, custo * 25)); }; // página pesada: espera mais
    let quadro = 0;
    const aoRolar = () => {
        if (quadro) return;
        quadro = requestAnimationFrame(() => { quadro = 0; if (escolhendo) desenharMarcas(); else moverSelos(); });
    };

    const aoMudarFoco = () => setTimeout(atualizarEstado, 0);

    function ligar(doc) {
        const vista = doc.defaultView;
        if (!vista || !doc.documentElement || ligados.has(doc.documentElement)) return;
        ligados.add(doc.documentElement); // o conteúdo da janela pode ser reescrito no mesmo documento
        vista.addEventListener('keydown', aoTeclar, true);
        vista.addEventListener('keydown', aoSoltarCampo, true);
        vista.addEventListener('keyup', aoSoltarTecla, true);
        for (const t of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click', 'dblclick', 'auxclick', 'contextmenu']) vista.addEventListener(t, aoApontar, true);
        vista.addEventListener('pointermove', aoMover, true);
        vista.addEventListener('scroll', aoRolar, true);
        vista.addEventListener('resize', aoRolar);
        for (const t of ['focusin', 'focusout']) vista.addEventListener(t, aoMudarFoco, true);
        new vista.MutationObserver(agendar).observe(doc.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'disabled', 'hidden'] });
    }
    function ligarTudo(doc = document) {
        ligar(doc);
        for (const f of doc.querySelectorAll('iframe,frame')) { const d = docDo(f); if (d) ligarTudo(d); }
    }

    function iniciar() {
        document.documentElement.append(casa);
        posicionar();
        ligarTudo();
        menuDoSistema();
        atualizar();
        // Janelas internas carregam depois; outra aba pode ter mudado as teclas.
        setInterval(() => { if (!document.hidden) { ligarTudo(); atualizarEstado(); } }, 700);
        const voltar = () => { if (!document.hidden) { lerPrefs(); posicionar(); atualizar(); } };
        document.addEventListener('visibilitychange', voltar);
        window.addEventListener('focus', voltar);
    }
    if (document.body) iniciar();
    else centralEvento(document, 'DOMContentLoaded', iniciar, { once: true });
})();
// ======== FIM DO CÓDIGO ORIGINAL ========
}).call(window);

centralIniciar();
})();
