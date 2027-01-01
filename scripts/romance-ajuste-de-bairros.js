// @central-id romance-ajuste-de-bairros
// @central-name Romance - Ajuste de Bairros
// @central-version 1.0.0
// @central-match https://sistema.romancemoda.com.br/apex/*
// @central-enabled true

// Descrição: Conta os bairros da Lista de Pessoas, aponta nomes errados, abreviados ou com dois bairros e corrige os cadastros em segundo plano.
// Origem: romance-ajuste-de-bairros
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

const centralIniciar = () => (function () {
// ======== CÓDIGO ORIGINAL ========
(function () {
    'use strict';

    const valor = id => document.getElementById(id)?.value?.trim() || '';
    if (valor('pFlowId') !== '2001' || valor('pFlowStepId') !== '7') return;
    if (document.getElementById('lm-bairros-barra')) return;

    const ID_RELATORIO = 'R1416884444316336908_ir';
    const BOTAO_SALVAR = 'B11027863253672982';
    const CHAVE_APRENDIDO = 'romance-ajuste-de-bairros.aprendido';
    const CHAVE_CONFERIR = 'romance-ajuste-de-bairros.conferir';
    const esperar = ms => new Promise(r => setTimeout(r, ms));

    // ======================= TEXTO =======================
    const limpar = t => String(t ?? '').replace(/\s+/g, ' ').trim().toUpperCase();
    const semAcento = t => limpar(String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\./g, ' '));
    const html = t => String(t ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
    const plural = (n, um, varios) => `${n.toLocaleString('pt-BR')} ${n === 1 ? um : varios}`;

    // Bairros de Teresina (CEPs e lista pública). Serve só para sugerir: quem decide é você.
    const TERESINA = new Set(('ACARAPE;AEROPORTO;AGUA MINERAL;ALTO ALEGRE;ANGELICA;ANGELIM;ANGELIM SUL;AREIAS;AROEIRAS;ARVORES VERDES;BEIRA RIO;BELA VISTA;BOM JESUS;' +
        'BOM PRINCIPIO;BRASILAR;BUENOS AIRES;CABRAL;CAMPESTRE;CATARINA;CENTRO;CHAPADINHA;CIDADE INDUSTRIAL;CIDADE JARDIM;CIDADE NOVA;COLORADO;COMPRIDA;CRISTO REI;CUIDOS;' +
        'DIRCEU ARCOVERDE;DISTRITO INDUSTRIAL;EMBRAPA;ESPLANADA;EXTREMA;FATIMA;FLOR DO CAMPO;FREI SERAFIM;GURUPI;HORTO;ILHOTAS;ININGA;ITAPERU;ITARARE;JACINTA ANDRADE;' +
        'JOQUEI;LIVRAMENTO;LOURIVAL PARENTE;MACAUBA;MAFRENSE;MAFUA;MARQUES;MATADOURO;MATINHA;MEMORARE;MOCAMBINHO;MONTE CASTELO;MONTE VERDE;MORADA DO SOL;MORADA NOVA;' +
        'MORRO DA ESPERANCA;MORROS;NOIVOS;NOSSA SENHORA DAS GRACAS;NOVA BRASILIA;NOVO HORIZONTE;NOVO URUGUAI;OLARIAS;PARQUE ALVORADA;PARQUE BRASIL;PARQUE IDEAL;' +
        'PARQUE JACINTA;PARQUE JULIANA;PARQUE PIAUI;PARQUE POTI;PARQUE SAO JOAO;PARQUE SUL;PARQUE UNIVERSITARIO;PEDRA MIUDA;PEDRA MOLE;PICARRA;PICARREIRA;PIO XII;PIRAJA;' +
        'PLANALTO;PLANALTO URUGUAI;PORENQUANTO;PORTAL DA ALEGRIA;PORTO DO CENTRO;POTI VELHO;PRIMAVERA;PROMORAR;REAL COPAGRE;RECANTO DAS PALMEIRAS;REDENCAO;REDONDA;' +
        'RENASCENCA;SACI;SAMAPI;SANTA CRUZ;SANTA ISABEL;SANTA LIA;SANTA LUZIA;SANTA MARIA;SANTA MARIA DA CODIPI;SANTA ROSA;SANTA SOFIA;SANTANA;SANTO ANTONIO;' +
        'SAO CRISTOVAO;SAO JOAO;SAO JOAQUIM;SAO LOURENCO;SAO PEDRO;SAO RAIMUNDO;SAO SEBASTIAO;SATELITE;SOCOPO;TABAJARAS;TABULETA;TANCREDO NEVES;TODOS OS SANTOS;' +
        'TRES ANDARES;TRIUNFO;URUGUAI;VALE DO GAVIAO;VALE QUEM TEM;VERDE CAP;VERDE LAR;VERMELHA;VILA OPERARIA;VILA SANTA BARBARA;VILA SAO FRANCISCO;VILA URUGUAI;ZOOBOTANICO').split(';'));

    const ABREVIADAS = {
        VL: 'VILA', VLA: 'VILA', PQ: 'PARQUE', PQE: 'PARQUE', PRQ: 'PARQUE', PARQ: 'PARQUE', JD: 'JARDIM', JDM: 'JARDIM', JARD: 'JARDIM',
        CJ: 'CONJUNTO', CONJ: 'CONJUNTO', RES: 'RESIDENCIAL', RESID: 'RESIDENCIAL', LOT: 'LOTEAMENTO', LOTEAM: 'LOTEAMENTO', STA: 'SANTA', STO: 'SANTO',
        NSA: 'NOSSA', SRA: 'SENHORA', PLAN: 'PLANALTO', PLANAL: 'PLANALTO', POV: 'POVOADO', DIST: 'DISTRITO', IND: 'INDUSTRIAL', UNIV: 'UNIVERSITARIO'
    };
    const INICIAIS = { V: 'VILA', P: 'PARQUE', S: 'SAO', J: 'JARDIM' };
    // Sozinhas não são um bairro: "VILA X" ou "PLANALTO X" é um nome só, não dois.
    const COMUNS = new Set('VILA PARQUE JARDIM CONJUNTO RESIDENCIAL LOTEAMENTO PLANALTO POVOADO DISTRITO CIDADE ALTO MORADA RECANTO PORTAL NOVO NOVA SAO SANTA SANTO BAIRRO ZONA AREA RURAL SUL NORTE LESTE GRANDE MONTE MORRO VALE BOM BELA REAL'.split(' '));
    const LIGACAO = new Set('DE DO DA DOS DAS E'.split(' '));

    function expandir(nome) {
        const p = nome.replace(/^N\s*S(RA|A)?\s+(?=\S)/, 'NOSSA SENHORA ').split(' ');
        return p.map((x, i) => ABREVIADAS[x] || (i === 0 && p.length > 1 && INICIAIS[x]) || x).join(' ');
    }

    // Quantas letras é preciso trocar, pôr, tirar ou inverter para ir de um texto ao outro.
    function diferenca(a, b) {
        const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
        for (let j = 1; j <= b.length; j++) d[0][j] = j;
        for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
            d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
            if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
        }
        return d[a.length][b.length];
    }

    // 0 = iguais (só muda o espaço), 1 ou 2 = letras erradas, Infinity = são bairros diferentes.
    function errosEntre(a, b) {
        const ja = a.replace(/ /g, ''), jb = b.replace(/ /g, '');
        if (ja === jb) return 0;
        if (Math.abs(ja.length - jb.length) > 2) return Infinity;
        const numeros = t => t.split(' ').filter(x => /^(\d+|[IVX]+)$/.test(x)).join();
        if (numeros(a) !== numeros(b)) return Infinity;
        const pa = a.split(' '), pb = b.split(' ');
        let total = 0;
        if (pa.length === pb.length) {
            for (let i = 0; i < pa.length; i++) {
                if (pa[i] === pb[i]) continue;
                const menor = Math.min(pa[i].length, pb[i].length), n = diferenca(pa[i], pb[i]);
                if (menor < 4 || n > (menor >= 7 ? 2 : 1)) return Infinity;
                total += n;
            }
        } else total = ja.length >= 7 ? diferenca(ja, jb) : Infinity;
        return total <= (ja.length >= 9 ? 2 : 1) ? total : Infinity;
    }

    // "LOURIVAL P" ou "MORADA N": as mesmas palavras, alguma cortada no fim.
    function ehCortado(curto, inteiro) {
        const a = curto.split(' '), b = inteiro.split(' ');
        return a.length > 1 && a.length === b.length && curto.length < inteiro.length &&
            a.every((x, i) => b[i].startsWith(x)) && a.some((x, i) => x === b[i] && x.length >= 4);
    }

    // Devolve { para, motivo, certeza } ou null. certeza=false aparece como "talvez" e fica fora do "aceitar todas".
    function sugerir(nome, certos, naTela) {
        const sem = semAcento(nome), conhecido = t => certos.has(t);
        if (conhecido(nome)) return null;
        const volta = (para, motivo, certeza = true) => para && para !== nome ? { para, motivo, certeza } : null;
        if (conhecido(sem)) return volta(sem, 'acento ou ponto');

        // Dois bairros separados por barra, traço, vírgula ou parêntese.
        const partes = sem.split(/\s*[/\\,;|(+]\s*|\s+-\s*|\s*-\s+|-(?=\S{4})/).map(x => x.replace(/[)\-]/g, '').trim()).filter(x => x.length > 2);
        if (partes.length > 1) {
            const primeiro = expandir(partes[0]), achado = sugerir(primeiro, certos, new Map());
            return volta(achado?.certeza ? achado.para : primeiro, 'dois nomes, fica o primeiro', partes.some(x => conhecido(expandir(x))));
        }

        const inteiro = expandir(sem), abreviado = inteiro !== sem;
        if (conhecido(inteiro)) return volta(inteiro, 'abreviação');
        const p = inteiro.split(' ');
        if (p[0] === 'BAIRRO' && p.length > 1) {
            const resto = p.slice(1).join(' ').replace(/^D[EOA]S? /, '');
            return volta(resto, 'palavra a mais', conhecido(resto));
        }

        // Dois bairros escritos um atrás do outro, sem nada no meio.
        for (const exigir of ['os dois', 'segundo']) for (let i = p.length - 1; i > 0; i--) {
            const a = p.slice(0, i).join(' '), b = p.slice(i).join(' ');
            if (LIGACAO.has(p[i - 1]) || LIGACAO.has(p[i]) || !conhecido(b)) continue;
            if (i === 1 ? COMUNS.has(a) : p.slice(0, i).every(x => COMUNS.has(x)) && !conhecido(a)) continue;
            if (exigir === 'os dois' ? conhecido(a) : a.length > 4) return volta(a, 'dois nomes, fica o primeiro', exigir === 'os dois' || p.length - i > 1);
        }

        // Erro de digitação em relação a um bairro conhecido.
        let melhor = null, empate = false; // dois candidatos possíveis: vira "talvez"
        for (const c of certos) {
            const n = ehCortado(inteiro, c) ? 0.5 : errosEntre(inteiro, semAcento(c));
            if (n === Infinity) { if (diferenca(inteiro, c) <= 2) empate = true; continue; }
            if (melhor) empate = true;
            if (!melhor || n < melhor.n) melhor = { c, n };
        }
        if (melhor) return volta(melhor.c, melhor.n === 0.5 ? 'abreviação' : melhor.n ? 'erro de digitação' : 'espaço no lugar errado', !empate || melhor.n < 1);

        // Parecido com outro nome da própria lista: vale o que aparece mais vezes.
        for (const [outro, qtd] of naTela) {
            if (outro === nome || certos.has(outro)) continue;
            const meu = naTela.get(nome) || 0;
            if (qtd >= meu && errosEntre(inteiro, expandir(semAcento(outro))) < Infinity && (qtd > meu || outro !== inteiro || !abreviado)) {
                if (abreviado && qtd === meu) break;
                return volta(outro, 'parecido com outro da lista', qtd > meu);
            }
        }
        if (abreviado) return volta(inteiro, 'abreviação');

        for (let i = p.length - 1; i > 0; i--) {
            const a = p.slice(0, i).join(' ');
            if (conhecido(a) && !LIGACAO.has(p[i]) && !COMUNS.has(a) && p.slice(i).some(x => x.length > 3)) return volta(a, 'dois nomes?', false);
        }
        return null;
    }

    // ======================= O QUE JÁ FOI APRENDIDO =======================
    // { "TERESINA-PI": { certos: { NOME: 1 }, trocas: { ERRADO: CERTO } } }
    const guardado = {
        ler() {
            let t;
            try { t = typeof GM_getValue === 'function' ? GM_getValue(CHAVE_APRENDIDO, null) : localStorage.getItem(CHAVE_APRENDIDO); } catch { /* vazio */ }
            try { return (typeof t === 'string' ? JSON.parse(t) : t) || {}; } catch { return {}; }
        },
        gravar(tudo) {
            const t = JSON.stringify(tudo);
            if (typeof GM_setValue === 'function') GM_setValue(CHAVE_APRENDIDO, t); else localStorage.setItem(CHAVE_APRENDIDO, t);
        }
    };
    function memoriaDe(cidade) {
        const ler = () => { const m = guardado.ler()[cidade] || {}; return { certos: m.certos || {}, trocas: m.trocas || {} }; };
        // Lê de novo antes de gravar: outra guia pode ter ensinado algo no meio tempo.
        const mudar = faz => { const tudo = guardado.ler(), m = ler(); faz(m); tudo[cidade] = m; guardado.gravar(tudo); };
        return {
            ler,
            certo: nomes => mudar(m => nomes.forEach(n => { m.certos[n] = 1; delete m.trocas[n]; })),
            troca: pares => mudar(m => pares.forEach(([de, para]) => {
                for (let x = para, v = new Set(); m.trocas[x] && !v.has(x);) { v.add(x); const y = m.trocas[x]; if (y === de) delete m.trocas[x]; x = y; }
                delete m.certos[de]; m.trocas[de] = para;
            })),
            esquecer: n => mudar(m => { delete m.certos[n]; delete m.trocas[n]; })
        };
    }

    // ======================= LEITURA DA LISTA =======================
    const relatorio = () => document.getElementById(ID_RELATORIO) ||
        [...document.querySelectorAll('.a-IRR-container')].find(r => r.querySelector('td[headers~="BAIRRO"]'));

    function lerLista() {
        const rel = relatorio();
        if (!rel) return { erro: 'Não encontrei a lista de pessoas nesta página. Aplique o filtro e tente de novo.' };
        const coluna = (fixo, titulo) => rel.querySelector(`td[headers~="${fixo}"]`) ? fixo
            : [...rel.querySelectorAll('th')].find(t => semAcento(t.textContent) === titulo)?.id || '';
        const col = { bairro: coluna('BAIRRO', 'BAIRRO'), cidade: coluna('NOMECIDADE', 'CIDADE'), nome: coluna('NOMEPESSOA', 'NOME'), rua: coluna('ENDERECOPRINCIPAL', 'ENDERECO'), num: coluna('NUMERO', 'NUMERO') };
        const linhas = [];
        for (const tr of rel.querySelectorAll('tr')) {
            const link = tr.querySelector('a[href*="P8_IDPESSOA"]');
            const id = /P8_IDPESSOA:(\d+)/.exec(decodeURIComponent(link?.getAttribute('href') || ''))?.[1];
            if (!id) continue;
            const c = k => { const t = (col[k] && tr.querySelector(`td[headers~="${CSS.escape(col[k])}"]`)?.textContent || '').replace(/\u00a0/g, ' '); return t.trim() === '-' ? '' : t; };
            linhas.push({ id, href: link.href, cru: c('bairro'), bairro: limpar(c('bairro')), cidade: semAcento(c('cidade')) || semAcento(valor('P7_IDCIDADE')) || 'SEM CIDADE', nome: limpar(c('nome')), endereco: [limpar(c('rua')), limpar(c('num'))].filter(Boolean).join(', ') });
        }
        if (!linhas.length) return { erro: 'A lista está vazia. Aplique o filtro da cidade e tente de novo.' };
        if (!col.bairro) return { erro: 'A coluna Bairro não está aparecendo na lista. Mostre a coluna em Ações > Colunas e tente de novo.' };
        const n = (rel.querySelector('.a-IRR-pagination-label')?.textContent || '').replace(/\./g, '').match(/\d+/g)?.map(Number) || [];
        const temMais = !!rel.querySelector('.a-IRR-pagination-item:last-child button:not(:disabled)');
        return { linhas, total: n.length >= 3 ? n[2] : 0, parcial: n.length >= 3 ? linhas.length < n[2] : temMais };
    }

    async function mostrarTudo() {
        const sel = relatorio()?.querySelector('select[id$="_row_select"]');
        if (!sel) return false;
        const maior = [...sel.options].sort((a, b) => b.value - a.value)[0];
        sel.value = maior.value;
        sel.dispatchEvent(new Event('change', { bubbles: true }));
        for (let i = 0; i < 100; i++) { await esperar(200); const l = lerLista(); if (!l.erro && !l.parcial) return true; }
        return false;
    }

    function analisar(linhas, cidade) {
        const memoria = memoriaDe(cidade), m = memoria.ler(), daqui = linhas.filter(l => l.cidade === cidade);
        const grupos = new Map();
        for (const l of daqui) if (l.bairro) grupos.set(l.bairro, [...(grupos.get(l.bairro) || []), l]);
        const oficiais = /^TERESINA\b/.test(cidade) ? TERESINA : new Set();
        const certos = new Set([...oficiais, ...Object.keys(m.certos), ...Object.values(m.trocas)]);
        for (const errado of Object.keys(m.trocas)) certos.delete(errado);
        const qtd = new Map([...grupos].map(([n, l]) => [n, l.length]));
        const nomes = [...grupos].map(([nome, lista]) => ({ nome, lista, oficial: oficiais.has(nome), sugestao: sugerir(nome, certos, qtd) }))
            .sort((a, b) => b.lista.length - a.lista.length || a.nome.localeCompare(b.nome));
        return { cidade, memoria, nomes, certos, cadastros: daqui.length, vazios: daqui.filter(l => !l.bairro) };
    }

    // A resposta dada para um nome: { tipo: 'certo' | 'troca' | '', para, fixo }
    function respostaDe(nome, m) {
        let para = nome;
        for (const v = new Set(); m.trocas[para] && !v.has(para);) { v.add(para); para = m.trocas[para]; }
        if (para !== nome) return { tipo: 'troca', para };
        if (m.certos[nome]) return { tipo: 'certo', para: nome };
        return Object.values(m.trocas).includes(nome) ? { tipo: 'certo', para: nome, fixo: true } : { tipo: '', para: nome };
    }
    function planejar(analise) {
        const m = analise.memoria.ler(), plano = [];
        for (const g of analise.nomes) {
            const r = respostaDe(g.nome, m);
            if (r.tipo) for (const l of g.lista) if (l.cru !== r.para) plano.push({ id: l.id, href: l.href, nome: l.nome, de: l.bairro, para: r.para });
        }
        return plano;
    }

    // ======================= CORREÇÃO EM SEGUNDO PLANO =======================
    class Falha extends Error { constructor(texto, tipo) { super(texto); this.tipo = tipo || 'item'; } }

    // Uma "sala" é onde o cadastro abre: um quadro escondido ou, se o sistema recusar, uma janela pequena.
    function criarSala(emJanela) {
        let quadro = null, janela = null;
        if (emJanela) {
            janela = window.open('about:blank', 'lm-bairros-janela', 'popup,width=520,height=420');
            if (!janela) throw new Falha('O navegador bloqueou a janela. Libere os pop-ups deste site e tente de novo.', 'parar');
        }
        return {
            ir(url) {
                if (janela) { // a janela é reaproveitada: devolve a página que já estava nela
                    const antes = janela.document;
                    try { janela.apex.page.cancelWarnOnUnsavedChanges(); } catch { /* sem aviso pendente */ }
                    janela.location.href = url;
                    return antes;
                }
                quadro?.remove();
                quadro = document.createElement('iframe');
                quadro.setAttribute('aria-hidden', 'true');
                quadro.setAttribute('data-lm-bairros-quadro', '');
                quadro.style.setProperty('display', 'none', 'important'); // escondido assim, não rouba o cursor
                quadro.src = url;
                document.body.appendChild(quadro);
                return null;
            },
            win() { if (janela?.closed) throw new Falha('A janela de trabalho foi fechada.', 'parar'); return janela || quadro?.contentWindow; },
            fechar() { quadro?.remove(); janela?.close(); }
        };
    }

    // Mensagens da página não podem saltar na tela: viram texto do resultado. Pergunta sem dono recebe "não".
    function silenciar(win, falas) {
        if (win.__lmBairros) return;
        win.__lmBairros = true;
        win.alert = t => { falas.push(limparFrase(t)); };
        win.confirm = t => { falas.push(limparFrase(t)); return false; };
        win.prompt = t => { falas.push(limparFrase(t)); return null; };
        if (win.frameElement) win.requestAnimationFrame = f => win.setTimeout(() => f(win.performance.now()), 16);
    }
    const limparFrase = t => String(t ?? '').replace(/\s+/g, ' ').trim().slice(0, 220);

    function erroNaTela(doc) {
        for (const el of doc.querySelectorAll('#APEX_ERROR_MESSAGE, #t_Alert_Notification, .a-Form-error, .t-Form-error, .t-Alert--danger')) {
            if (el.classList.contains('u-hidden') || el.closest('.u-hidden') || el.style.display === 'none') continue;
            const t = limparFrase([...el.querySelectorAll('.a-Notification-item, .htmldbStdErr')].map(x => x.textContent).join(' · ') || el.textContent);
            if (t) return t;
        }
        return '';
    }

    // Espera um documento novo na sala; devolve null se `desistir` achar motivo antes.
    async function esperarPagina(sala, anterior, falas, limite, desistir) {
        const pronta = doc => doc.readyState === 'complete' || (desistir && doc.readyState === 'interactive');
        const prazo = Date.now() + limite;
        while (Date.now() < prazo) {
            let win, doc;
            try { win = sala.win(); doc = win?.document; if (win) silenciar(win, falas); } catch (e) { if (e instanceof Falha) throw e; doc = null; }
            if (!doc) throw new Falha('O sistema não deixou abrir o cadastro escondido.', 'bloqueado');
            if (doc !== anterior && doc.URL !== 'about:blank' && pronta(doc)) return { win, doc };
            if (desistir && doc === anterior) desistir(doc);
            await esperar(40);
        }
        throw new Falha(desistir ? 'O sistema demorou demais para responder ao Salvar. Confira este cadastro.' : 'O cadastro demorou demais para abrir.');
    }

    async function esperarSossego(win, limite = 15000) {
        const prazo = Date.now() + limite;
        let quieto = 0;
        while (Date.now() < prazo) {
            quieto = win.jQuery ? (win.jQuery.active ? 0 : quieto + 1) : quieto + 0.34;
            if (quieto >= 5) return true;
            await esperar(100);
        }
        return false;
    }

    async function corrigir(sala, item) {
        const falas = [];
        const conferirEntrada = doc => { if (doc.querySelector('input[type="password"]') && !doc.getElementById('P8_BAIRRO')) throw new Falha('Sua sessão no sistema expirou. Entre de novo e repita o ajuste.', 'parar'); };
        const { win, doc } = await esperarPagina(sala, sala.ir(item.href), falas, 45000);
        const $ = id => doc.getElementById(id);
        conferirEntrada(doc);
        if ($('pFlowStepId')?.value !== '8' || !$('P8_BAIRRO')) throw new Falha(erroNaTela(doc) || 'O sistema abriu uma página diferente do cadastro.');
        if ($('P8_IDPESSOA')?.value !== item.id) throw new Falha('O cadastro aberto não é o desta pessoa. Nada foi alterado.');

        // O cadastro faz consultas sozinho ao abrir; salvar no meio delas poderia gravar campo pela metade.
        if (!await esperarSossego(win)) throw new Falha('O cadastro não terminou de carregar. Nada foi alterado.');
        const campo = $('P8_BAIRRO');
        if (campo.value === item.para) return 'ja';
        if (limpar(campo.value) !== item.de) throw new Falha(`O bairro no cadastro é "${limpar(campo.value) || 'vazio'}", diferente da lista. Nada foi alterado.`);
        if (campo.disabled || campo.readOnly) throw new Falha('O campo Bairro está bloqueado neste cadastro.');

        campo.value = item.para;
        campo.dispatchEvent(new win.Event('input', { bubbles: true }));
        campo.dispatchEvent(new win.Event('change', { bubbles: true }));
        await esperarSossego(win);
        if (campo.value !== item.para) throw new Falha('O sistema não aceitou o nome novo no campo Bairro.');
        for (const c of doc.querySelectorAll('input[id^="P8_"]:not([type=radio]):not([type=checkbox]), textarea[id^="P8_"]')) {
            if (c.defaultValue.trim() && !c.value.trim()) throw new Falha(`O campo ${c.id.slice(3)} ficou vazio ao abrir o cadastro. Não salvei, para não apagar nada.`);
        }

        const salvar = $(BOTAO_SALVAR) || doc.querySelector('button[data-otel-label="SAVE"]');
        if (!salvar || semAcento(salvar.textContent) !== 'SALVAR' || salvar.disabled) throw new Falha('Não encontrei o botão Salvar deste cadastro.');
        const falasAntes = falas.length;
        salvar.click();
        const depois = await esperarPagina(sala, doc, falas, 60000, atual => {
            const erro = erroNaTela(atual) || falas.slice(falasAntes).join(' · ');
            if (erro) throw new Falha('O sistema não salvou: ' + erro);
        });
        conferirEntrada(depois.doc);
        const erro = erroNaTela(depois.doc);
        if (erro) throw new Falha('O sistema não salvou: ' + erro);
        return 'salvo';
    }

    // Recarrega sem repetir "limpar filtro" que porventura esteja no endereço.
    function recarregar() {
        const p = new URLSearchParams(location.search).get('p');
        if (p) location.replace(`${location.pathname}?p=${p.split(':').slice(0, 3).join(':')}:::::`); else location.reload();
    }

    // ======================= TELA =======================
    const casa = document.createElement('div');
    casa.id = 'lm-bairros-casa';
    casa.setAttribute('data-lm-ui', 'bairros');
    const raiz = casa.attachShadow({ mode: 'open' });
    raiz.innerHTML = `<style>
        dialog{--fundo:#fff;--faixa:#f1f4f7;--texto:#17222d;--fraco:#5a6977;--linha:#d8dfe6;--azul:#0b4f9c;--azul-forte:#083d7a;--vermelho:#b3261e;--verde:#1b6e3c;--aviso:#fff3d6;--aviso-t:#6b4700;
            box-sizing:border-box;width:min(1080px,calc(100vw - 32px));height:min(780px,calc(100vh - 32px));padding:0;border:0;border-radius:10px;background:var(--fundo);color:var(--texto);
            font:14px/1.4 "Segoe UI",system-ui,sans-serif;box-shadow:0 20px 60px #0007;overflow:hidden}
        dialog.escuro{--fundo:#171b21;--faixa:#1f252d;--texto:#e9eef4;--fraco:#a5b1be;--linha:#36404b;--azul:#1f66b8;--azul-forte:#3a82d6;--vermelho:#ff9c94;--verde:#82d9a3;--aviso:#3a2f14;--aviso-t:#ffdc94;color-scheme:dark}
        dialog[open]{display:flex;flex-direction:column}
        dialog::backdrop{background:#0b1420a6}
        *{box-sizing:border-box}
        header,footer{flex:none;display:flex;align-items:center;gap:12px;padding:14px 20px;background:var(--faixa)}
        header{border-bottom:1px solid var(--linha)} footer{border-top:1px solid var(--linha)}
        h2{margin:0;font-size:19px;font-weight:600;white-space:nowrap} h3{margin:0;font-size:14px;font-weight:600;white-space:nowrap}
        .resumo{color:var(--fraco);white-space:nowrap;overflow:hidden;text-overflow:ellipsis} .resumo b{color:var(--texto)}
        .vao{flex:1;min-width:0}
        main{flex:1;min-height:0;overflow:auto;padding:0 20px 20px;scrollbar-gutter:stable}
        button,input,select{font:inherit;color:inherit}
        button{cursor:pointer;white-space:nowrap;border:1px solid var(--linha);background:var(--fundo);border-radius:6px;padding:6px 12px}
        button:hover:not(:disabled){border-color:var(--azul-forte)} button:disabled{opacity:.5;cursor:default}
        :focus-visible{outline:2px solid var(--azul-forte);outline-offset:2px}
        .forte{background:var(--azul);border-color:var(--azul);color:#fff;font-weight:600;padding:8px 16px} .forte:hover:not(:disabled){background:var(--azul-forte)}
        .x{border:0;background:none;font-size:22px;line-height:1;padding:4px 8px}
        input[type=text],input[type=search],select{border:1px solid var(--linha);background:var(--fundo);border-radius:6px;padding:6px 10px;min-width:0}
        .cab{position:sticky;top:0;z-index:1;display:flex;align-items:center;gap:12px;padding:16px 0 8px;background:var(--fundo);border-bottom:1px solid var(--linha)}
        .cab .vao{color:var(--fraco);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        .linha{display:grid;grid-template-columns:52px minmax(0,1fr) 20px minmax(0,1.25fr) 244px;align-items:center;gap:10px;padding:7px 0;border-bottom:1px solid var(--linha)}
        .qtd{padding:3px 0;width:52px;text-align:center;font-variant-numeric:tabular-nums;font-weight:600}
        .placa{display:inline-block;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;vertical-align:middle;padding:4px 12px;border-radius:4px;border:1px solid var(--fraco);font:600 15px/1.3 Bahnschrift,"DIN Alternate","Segoe UI",sans-serif;letter-spacing:.02em}
        .placa.certa{background:var(--azul);border-color:#fff;color:#fff;box-shadow:0 0 0 1.5px var(--azul)}
        .placa.errada{border-color:var(--vermelho);color:var(--vermelho);text-decoration:line-through}
        .placa.sugerida{border-style:dashed;border-color:var(--azul-forte)}
        .destino{display:flex;align-items:center;gap:10px;min-width:0;white-space:nowrap} .destino .placa{flex:0 1 auto;min-width:60px}
        .motivo{color:var(--fraco);font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;flex:0 1 auto}
        .seta{color:var(--fraco);text-align:center}
        .acoes{display:flex;gap:6px;justify-content:flex-end} .acoes button{font-size:13px;padding:5px 10px}
        .acoes button[aria-pressed=true]{background:var(--azul);border-color:var(--azul);color:#fff}
        .outro{display:flex;gap:6px;flex:1;min-width:0} .outro input{flex:1;text-transform:uppercase}
        .gente{margin:0;padding:6px 0 10px 62px;list-style:none;border-bottom:1px solid var(--linha);color:var(--fraco);font-size:13px}
        .gente li{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:2px 0} a{color:inherit;text-decoration:underline} .gente a{color:var(--texto)}
        .nota{margin:16px 0 0;padding:12px 14px;border-radius:6px;background:var(--aviso);color:var(--aviso-t);display:flex;align-items:center;gap:12px} .nota.bom{background:var(--faixa);color:var(--verde);font-weight:600} .nota .vao{min-width:0}
        .nota button{color:var(--texto)}
        .mudancas{display:grid;grid-template-columns:minmax(0,1fr) 20px minmax(0,1fr) auto;gap:8px 12px;align-items:center;margin-top:12px} .mudancas .n{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
        progress{width:100%;height:12px;accent-color:var(--azul-forte);margin:10px 0}
        .grande{font-size:22px;font-weight:600;margin:24px 0 0;white-space:nowrap}
        .problemas{margin:8px 0 0;padding:0;list-style:none} .problemas li{padding:8px 0;border-bottom:1px solid var(--linha)} .problemas b{white-space:nowrap}
        @media(max-width:820px){.linha{grid-template-columns:52px minmax(0,1fr)}.seta{display:none}.destino,.acoes{grid-column:2;justify-content:flex-start}header .resumo{display:none}}
    </style><dialog aria-labelledby="t"></dialog>`;
    const janela = raiz.querySelector('dialog');
    let estado = null; // { lista, analise, tela, busca, abertos, outro, relato }
    let trabalhando = false;

    const daAnalise = () => estado.analise;
    const totalNome = g => plural(g.lista.length, 'cadastro', 'cadastros');

    function abrir(relato) {
        const lista = lerLista();
        if (!casa.isConnected) document.body.appendChild(casa);
        const raizPagina = document.documentElement; // o modo escuro da Central pode valer antes de marcar o atributo
        janela.classList.toggle('escuro', raizPagina.getAttribute('data-romance-theme') === 'dark' || /^(only )?dark$/.test(getComputedStyle(raizPagina).colorScheme));
        estado = { lista, tela: lista.erro ? 'vazia' : 'analise', busca: '', abertos: new Set(), outro: '', relato };
        if (!lista.erro) escolherCidade();
        desenhar();
        if (!janela.open) janela.showModal();
        janela.querySelector('main').scrollTop = 0;
    }
    function escolherCidade(cidade) {
        const conta = new Map();
        for (const l of estado.lista.linhas) conta.set(l.cidade, (conta.get(l.cidade) || 0) + 1);
        estado.cidades = [...conta].sort((a, b) => b[1] - a[1]);
        estado.analise = analisar(estado.lista.linhas, cidade || estado.cidades[0][0]);
        // A divisão em grupos fica parada enquanto você responde, para a linha não fugir do mouse.
        const m = estado.analise.memoria.ler();
        for (const g of estado.analise.nomes) g.grupo = respostaDe(g.nome, m).tipo === 'certo' ? 'certos' : respostaDe(g.nome, m).tipo === 'troca' || g.sugestao ? 'rever' : 'novos';
    }

    function desenhar() {
        const antes = janela.querySelector('main')?.scrollTop || 0, foco = raiz.activeElement?.getAttribute('data-f');
        janela.innerHTML = { vazia: telaVazia, analise: telaAnalise, confirmar: telaConfirmar, trabalho: telaTrabalho }[estado.tela]();
        janela.querySelector('main').scrollTop = antes;
        if (foco) janela.querySelector(`[data-f="${CSS.escape(foco)}"]`)?.focus({ preventScroll: true });
    }
    const topo = (titulo, resumo = '', extra = '') => `<header><h2 id="t">${titulo}</h2><span class="resumo vao">${resumo}</span>${extra}${estado.tela === 'trabalho' ? '' : '<button type="button" class="x" data-a="fechar" aria-label="Fechar">×</button>'}</header>`;

    function telaVazia() {
        return topo('Bairros da lista') + `<main><p class="nota">${html(estado.lista.erro)}</p></main><footer><span class="vao"></span><button type="button" data-a="fechar">Fechar</button></footer>`;
    }

    function linhaDe(g, m) {
        const r = respostaDe(g.nome, m), k = html(g.nome), s = g.sugestao, sujas = g.lista.filter(l => l.cru !== g.nome).length;
        let destino = '', seta = '';
        if (estado.outro === g.nome) {
            destino = `<form class="outro" data-nome="${k}"><input type="text" list="lista-certos" data-f="campo" autocomplete="off" aria-label="Nome certo para ${k}" placeholder="Nome certo" value="${r.tipo === 'troca' ? html(r.para) : ''}"><button type="submit">Usar</button><button type="button" data-a="desistir">Voltar</button></form>`;
            seta = '→';
        } else if (r.tipo === 'troca') {
            destino = `<span class="placa certa" title="${html(r.para)}">${html(r.para)}</span><span class="motivo">${s?.para === r.para ? html(s.motivo) : 'troca guardada'}</span>`;
            seta = '→';
        } else if (r.tipo === 'certo') {
            destino = `<span class="motivo">${sujas ? 'certo, com espaço sobrando em ' + totalNome({ lista: { length: sujas } }) : r.fixo ? 'certo, usado em uma troca' : 'certo'}</span>`;
        } else if (s) {
            destino = `<span class="placa sugerida" title="${html(s.para)}">${html(s.para)}</span><span class="motivo" title="${html(s.motivo)}">${s.certeza ? '' : 'talvez: '}${html(s.motivo)}</span>`;
            seta = '→';
        } else destino = `<span class="motivo">${g.oficial ? 'está na lista de Teresina' : 'não conheço este nome'}</span>`;
        const pode = s || r.tipo === 'troca';
        return `<div class="linha" data-linha="${k}"><button type="button" class="qtd" data-a="gente" data-nome="${k}" data-f="q:${k}" aria-expanded="${estado.abertos.has(g.nome)}" title="Ver ${totalNome(g)}">${g.lista.length}×</button>
            <span style="min-width:0"><span class="placa ${r.tipo === 'certo' ? 'certa' : r.tipo === 'troca' ? 'errada' : ''}" title="${k}">${k}</span></span><span class="seta" aria-hidden="true">${seta}</span><span class="destino">${destino}</span>
            <span class="acoes"><button type="button" data-a="certo" data-nome="${k}" data-f="c:${k}" aria-pressed="${r.tipo === 'certo'}" ${r.fixo ? 'disabled title="É o nome certo de uma troca"' : ''}>Está certo</button>${pode ? `<button type="button" data-a="troca" data-nome="${k}" data-f="t:${k}" aria-pressed="${r.tipo === 'troca'}">Trocar</button>` : ''}<button type="button" data-a="outro" data-nome="${k}" data-f="o:${k}">Outro nome</button></span></div>` +
            (estado.abertos.has(g.nome) ? `<ul class="gente">${g.lista.map(l => `<li><a href="${html(l.href)}" target="_blank" rel="noopener">${html(l.nome || 'Cadastro ' + l.id)}</a> ${html(l.endereco)}</li>`).join('')}</ul>` : '');
    }

    function telaAnalise() {
        const a = daAnalise(), m = a.memoria.ler(), plano = planejar(a), busca = semAcento(estado.busca);
        const visiveis = a.nomes.filter(g => !busca || semAcento(g.nome).includes(busca));
        const aberto = g => !respostaDe(g.nome, m).tipo;
        const sugestoes = a.nomes.filter(g => aberto(g) && g.sugestao?.certeza).length, oficiais = a.nomes.filter(g => aberto(g) && g.oficial).length;
        const faltam = a.nomes.filter(aberto).length;
        const bloco = (grupo, titulo, explica, botao = '') => {
            const l = visiveis.filter(g => g.grupo === grupo);
            return l.length ? `<section><div class="cab"><h3>${titulo} (${l.length})</h3><span class="vao">${explica}</span>${botao}</div>${l.map(g => linhaDe(g, m)).join('')}</section>` : '';
        };
        const cidade = estado.cidades.length > 1 ? `<select data-a="cidade" aria-label="Cidade">${estado.cidades.map(([c, n]) => `<option value="${html(c)}" ${c === a.cidade ? 'selected' : ''}>${html(c)} (${n})</option>`).join('')}</select>` : '';
        return topo('Bairros de ' + html(a.cidade), `<b>${a.cadastros.toLocaleString('pt-BR')}</b> cadastros, <b>${a.nomes.length}</b> nomes de bairro${a.vazios.length ? `, <b>${a.vazios.length}</b> sem bairro` : ''}`,
            cidade + `<input type="search" data-f="busca" placeholder="Procurar bairro" aria-label="Procurar bairro" value="${html(estado.busca)}">`) +
            `<main>${relatoDaConferencia()}${estado.lista.parcial ? `<p class="nota"><span class="vao">A lista mostra só ${estado.lista.linhas.length}${estado.lista.total ? ' de ' + estado.lista.total.toLocaleString('pt-BR') : ''} cadastros. A conta vale apenas para os que estão na tela.</span><button type="button" data-a="tudo">Mostrar todos</button></p>` : ''}
            ${bloco('rever', 'Para rever', 'O nome sugerido está à direita.', sugestoes > 1 ? `<button type="button" data-a="aceitar">Aceitar as ${sugestoes} sugestões</button>` : '')}
            ${bloco('novos', 'Estão certos?', 'Marque os certos. Eu guardo para as próximas vezes.', oficiais > 1 ? `<button type="button" data-a="oficiais">Marcar os ${oficiais} da lista de Teresina</button>` : '')}
            ${bloco('certos', 'Já confirmados', '')}${visiveis.length ? '' : '<p class="motivo">Nenhum bairro com esse texto.</p>'}</main>
            <datalist id="lista-certos">${[...a.certos].sort().map(c => `<option value="${html(c)}"></option>`).join('')}</datalist>
            <footer><span class="resumo vao">${faltam ? `${plural(faltam, 'nome sem resposta fica', 'nomes sem resposta ficam')} como ${faltam === 1 ? 'está' : 'estão'}.` : 'Todos os nomes respondidos.'}</span><button type="button" data-a="fechar">Fechar</button><button type="button" class="forte" data-a="revisar" data-f="revisar" ${plano.length ? '' : 'disabled'}>${plano.length ? 'Ajustar ' + plural(plano.length, 'cadastro', 'cadastros') : 'Nada para ajustar'}</button></footer>`;
    }

    function relatoDaConferencia() {
        const r = estado.relato;
        if (!r) return '';
        const ruins = r.itens.filter(i => !i.ok), bons = r.itens.length - ruins.length;
        return (bons ? `<p class="nota bom">${bons === r.itens.length && !r.faltou ? 'Tudo conferido na lista: ' : 'Conferido na lista: '}${plural(bons, 'cadastro corrigido', 'cadastros corrigidos')}.</p>` : '') +
            (r.faltou ? `<p class="nota">O ajuste parou antes do fim: ${plural(r.faltou, 'cadastro não foi aberto', 'cadastros não foram abertos')}.${r.parou ? ' ' + html(r.parou) : ''}</p>` : '') +
            (ruins.length ? `<div class="nota"><div class="vao"><b>${plural(ruins.length, 'cadastro não ficou', 'cadastros não ficaram')} com o bairro certo</b><ul class="problemas">${ruins.map(i => `<li><b><a href="${html(i.href)}" target="_blank" rel="noopener">${html(i.nome || i.id)}</a></b>: ${html(i.de)} → ${html(i.para)}. ${html(i.motivo)}</li>`).join('')}</ul></div></div>` : '');
    }

    function telaConfirmar() {
        const plano = planejar(daAnalise()), pares = new Map();
        for (const i of plano) { const k = i.de + '\n' + i.para; pares.set(k, (pares.get(k) || 0) + 1); }
        return topo('Conferir antes de gravar') + `<main><p class="grande">${plural(plano.length, 'cadastro será alterado', 'cadastros serão alterados')}</p>
            <p>Vou abrir cada cadastro escondido, trocar só o campo Bairro e apertar Salvar. Deixe esta guia aberta até o fim.</p>
            <div class="mudancas">${[...pares].map(([k, n]) => { const [de, para] = k.split('\n'); return `<span style="min-width:0"><span class="placa errada" title="${html(de)}">${html(de)}</span></span><span class="seta">→</span><span style="min-width:0"><span class="placa certa" title="${html(para)}">${html(para)}</span>${de === para ? ' <span class="motivo">tira o espaço sobrando</span>' : ''}</span><span class="n">${plural(n, 'cadastro', 'cadastros')}</span>`; }).join('')}</div></main>
            <footer><button type="button" data-a="voltar">Voltar</button><span class="vao"></span>${plano.length > 1 ? '<button type="button" data-a="um">Gravar só 1 para testar</button>' : ''}<button type="button" class="forte" data-a="gravar" data-f="gravar">Gravar em ${plural(plano.length, 'cadastro', 'cadastros')}</button></footer>`;
    }

    function telaTrabalho() {
        const t = estado.trabalho, i = t.plano[Math.min(t.feitos, t.plano.length - 1)], ruins = t.itens.filter(x => x.motivo);
        const media = t.feitos ? (Date.now() - t.inicio) / t.feitos : 0, resta = Math.ceil(media * (t.plano.length - t.feitos) / 60000);
        const situacao = t.bloqueado ? 'O ajuste ainda não começou' : t.acabou ? 'Ajuste encerrado' : t.parar ? 'Terminando o cadastro atual' : `Corrigindo ${Math.min(t.feitos + 1, t.plano.length)} de ${t.plano.length}`;
        return topo('Ajustando os bairros', t.acabou || !media ? '' : `falta cerca de ${plural(resta, 'minuto', 'minutos')}`) + `<main><p class="grande" role="status">${situacao}</p><progress max="${t.plano.length}" value="${t.feitos}"></progress>
            ${t.acabou || t.bloqueado ? '' : `<p class="destino"><span class="placa errada">${html(i.de)}</span><span class="seta">→</span><span class="placa certa">${html(i.para)}</span><span class="motivo">${html(i.nome)}</span></p>`}
            ${t.bloqueado ? '<p class="nota">O sistema não deixou abrir o cadastro escondido. Posso fazer o mesmo usando uma janela pequena, que fica aberta até o fim. Nada foi alterado até aqui.</p>' : ''}
            ${t.acabou && t.parou ? `<p class="nota">${html(t.parou)}</p>` : ''}
            ${ruins.length ? `<h3 style="margin-top:20px">${plural(ruins.length, 'cadastro com problema', 'cadastros com problema')}</h3><ul class="problemas">${ruins.map(x => `<li><b><a href="${html(x.href)}" target="_blank" rel="noopener">${html(x.nome || x.id)}</a></b>: ${html(x.motivo)}</li>`).join('')}</ul>` : ''}</main>
            <footer><span class="resumo vao">${t.acabou || t.bloqueado ? '' : 'Quando terminar, a página recarrega e a análise abre de novo.'}</span>${t.bloqueado ? '<button type="button" data-a="voltar">Cancelar</button><button type="button" class="forte" data-a="janela">Usar janela pequena</button>' : t.acabou ? '<button type="button" class="forte" data-a="voltar">Voltar à análise</button>' : `<button type="button" data-a="parar" ${t.parar ? 'disabled' : ''}>Parar</button>`}</footer>`;
    }

    const segurarSaida = e => { e.preventDefault(); e.returnValue = ''; };

    async function executar(plano, emJanela) {
        if (trabalhando) return;
        trabalhando = true;
        const t = estado.trabalho = { plano, itens: [], feitos: 0, inicio: Date.now(), parar: false };
        estado.tela = 'trabalho';
        addEventListener('beforeunload', segurarSaida);
        let sala = null, seguidas = 0;
        try {
            sala = criarSala(emJanela);
            for (const item of plano) {
                if (t.parar) break;
                desenhar();
                try {
                    const r = await corrigir(sala, item);
                    t.itens.push({ ...item, gravou: r === 'salvo' });
                    seguidas = 0;
                } catch (e) {
                    if (e.tipo === 'bloqueado' && !t.itens.length && !emJanela) { t.bloqueado = true; break; }
                    t.itens.push({ ...item, motivo: e.message || 'Erro inesperado.' });
                    if (e.tipo === 'parar') t.parou = e.message;
                    else if (++seguidas >= 3) t.parou = 'Parei porque três cadastros seguidos deram problema.';
                }
                t.feitos++;
                if (t.parou) break;
            }
        } catch (e) { t.parou = e.message; }
        sala?.fechar();
        removeEventListener('beforeunload', segurarSaida);
        trabalhando = false;
        if (t.bloqueado) { desenhar(); return; }
        // Nada mudou no sistema: não há o que conferir, fica mostrando o motivo.
        if (!t.itens.some(i => !i.motivo || /demorou/.test(i.motivo))) { t.acabou = true; desenhar(); return; }
        sessionStorage.setItem(CHAVE_CONFERIR, JSON.stringify({ quando: Date.now(), filtro: valor('P7_IDCIDADE_HIDDENVALUE'), faltou: plano.length - t.itens.length, parou: t.parou || '', itens: t.itens }));
        recarregar();
    }

    // Depois da recarga: compara a lista nova com o que foi pedido e abre a análise de novo.
    async function conferirDepois() {
        let pedido = null;
        try { pedido = JSON.parse(sessionStorage.getItem(CHAVE_CONFERIR) || 'null'); } catch { /* vazio */ }
        sessionStorage.removeItem(CHAVE_CONFERIR);
        if (!pedido?.itens || Date.now() - pedido.quando > 600000) return;
        for (let i = 0; i < 50 && lerLista().erro; i++) await esperar(200);
        let lista = lerLista();
        const achar = () => new Map((lista.linhas || []).map(l => [l.id, l]));
        if (lista.parcial && pedido.itens.some(i => !achar().has(i.id)) && await mostrarTudo()) lista = lerLista();
        const porId = achar(), mudouFiltro = pedido.filtro !== valor('P7_IDCIDADE_HIDDENVALUE');
        for (const i of pedido.itens) {
            const l = porId.get(i.id);
            i.ok = !!l && l.cru === i.para;
            if (l) i.href = l.href;
            if (i.ok) i.motivo = '';
            else if (!i.motivo) i.motivo = !l ? (mudouFiltro ? 'O filtro da cidade mudou e este cadastro saiu da lista.' : 'Este cadastro não aparece mais na lista.') : `Foi salvo, mas a lista ainda mostra ${l.bairro || 'vazio'}.`;
        }
        abrir(pedido);
    }

    // ======================= CLIQUES =======================
    const fechar = () => { if (!trabalhando) janela.close(); };
    janela.addEventListener('cancel', e => { if (trabalhando) e.preventDefault(); });
    // Atalhos de teclado do sistema e de outros scripts não devem reagir ao que é digitado aqui.
    for (const tipo of ['keydown', 'keyup', 'keypress']) janela.addEventListener(tipo, e => e.stopPropagation());
    janela.addEventListener('input', e => { if (e.target.getAttribute('data-f') === 'busca') { estado.busca = e.target.value; const p = e.target.selectionStart; desenhar(); janela.querySelector('[data-f=busca]').setSelectionRange(p, p); } });
    janela.addEventListener('change', e => { if (e.target.getAttribute('data-a') === 'cidade') { escolherCidade(e.target.value); desenhar(); } });
    janela.addEventListener('submit', e => {
        e.preventDefault();
        const de = e.target.getAttribute('data-nome'), para = limpar(e.target.querySelector('input').value), mem = daAnalise().memoria;
        if (!para) return;
        if (para === de) mem.certo([de]); else mem.troca([[de, para]]);
        estado.outro = '';
        desenhar();
        janela.querySelector(`[data-f="${CSS.escape('o:' + de)}"]`)?.focus();
    });
    janela.addEventListener('click', async e => {
        const b = e.target.closest('button[data-a]');
        if (!b || b.disabled) return;
        const a = b.getAttribute('data-a'), nome = b.getAttribute('data-nome'), an = daAnalise(), mem = an?.memoria;
        const g = nome && an.nomes.find(x => x.nome === nome), r = nome && respostaDe(nome, mem.ler());
        if (a === 'fechar') return fechar();
        if (a === 'gente') estado.abertos.has(nome) ? estado.abertos.delete(nome) : estado.abertos.add(nome);
        if (a === 'certo') { estado.outro = ''; r.tipo === 'certo' ? mem.esquecer(nome) : mem.certo([nome]); }
        if (a === 'troca') { estado.outro = ''; r.tipo === 'troca' ? mem.esquecer(nome) : mem.troca([[nome, g.sugestao.para]]); }
        if (a === 'outro') { estado.outro = nome; desenhar(); janela.querySelector('[data-f=campo]').focus(); return; }
        if (a === 'desistir') estado.outro = '';
        if (a === 'aceitar') { const m = mem.ler(); mem.troca(an.nomes.filter(x => !respostaDe(x.nome, m).tipo && x.sugestao?.certeza).map(x => [x.nome, x.sugestao.para])); }
        if (a === 'oficiais') { const m = mem.ler(); mem.certo(an.nomes.filter(x => !respostaDe(x.nome, m).tipo && x.oficial).map(x => x.nome)); }
        if (a === 'tudo') { b.disabled = true; b.textContent = 'Carregando…'; await mostrarTudo(); if (janela.open) abrir(estado.relato); return; }
        if (a === 'revisar' || a === 'voltar') {
            if (estado.trabalho) { estado.trabalho = null; return abrir(); }
            estado.tela = a === 'revisar' ? 'confirmar' : 'analise';
            desenhar();
            janela.querySelector('main').scrollTop = 0;
            janela.querySelector('[data-f=gravar],[data-f=revisar]')?.focus();
            return;
        }
        if (a === 'gravar') return executar(planejar(an), false);
        if (a === 'um') return executar(planejar(an).slice(0, 1), false);
        if (a === 'janela') return executar(estado.trabalho.plano, true);
        if (a === 'parar') estado.trabalho.parar = true;
        desenhar();
    });

    // ======================= BOTÃO NA PÁGINA =======================
    // Fica logo acima do relatório, fora da parte que o sistema redesenha ao filtrar.
    function porBotao() {
        const rel = relatorio();
        if (!rel || document.getElementById('lm-bairros-barra')) return;
        const barra = document.createElement('div');
        barra.id = 'lm-bairros-barra';
        barra.setAttribute('data-lm-ui', 'bairros');
        barra.style.cssText = 'padding:8px 12px 0';
        barra.innerHTML = '<button type="button" class="t-Button t-Button--hot" id="lm-bairros-abrir" style="white-space:nowrap"><span class="t-Button-label">Conferir bairros</span></button>';
        barra.firstChild.addEventListener('click', () => abrir());
        rel.parentNode.insertBefore(barra, rel);
    }
    porBotao();
    setInterval(porBotao, 1500);
    conferirDepois();
})();
// ======== FIM DO CÓDIGO ORIGINAL ========
}).call(window);

centralIniciar();
})();
