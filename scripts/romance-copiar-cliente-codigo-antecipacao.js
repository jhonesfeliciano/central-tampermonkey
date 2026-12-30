// @central-id romance-ir-notas-cpf-automatico
// @central-name Romance | Ir para Notas + CPF Automático
// @central-version 5.2.0
// @central-match https://sistema.romancemoda.com.br/apex/*
// @central-enabled true

// Módulo preparado para Central GitHub (Script Mestre V1.8).
// V5.1: reúne Consulta CPF + Notas + Antecipação e faz tudo em segundo plano.
// Na Consulta Doc. aparecem só a pergunta Sim/Não e o aviso de concluído.
// V5.2: aceita pedidos do script "Romance | Antecipação pelo WhatsApp". Só nesses pedidos
// a confirmação é automática; ao colar o CPF na Consulta Doc. a pergunta Sim/Não continua.
// Substitui a V2.3 deste mesmo módulo (mesmo central-id): não use as duas juntas.
// ON: ao colar o CPF, valida, pesquisa, lê a nota, pergunta, antecipa e copia.
// OFF: deixa apenas o interruptor e a página normal do Oracle APEX.
// Não instale este módulo isoladamente no Tampermonkey.

(function () {
'use strict';

// ======== SEGUNDO PLANO ========
// Faz pesquisa, leitura da nota, antecipação e leitura do código FORA da tela.
// Na Consulta Doc. aparecem só a pergunta Sim/Não e o aviso final.
//  1º) tenta um quadro (iframe) invisível dentro da própria Consulta Doc.;
//  2º) se o sistema proibir quadros, usa uma guia em segundo plano, sem tirar
//      você da Consulta Doc., e a fecha ao terminar.
const RomanceSegundoPlano = (function () {
    'use strict';

    const ATRIBUTO_QUADRO = 'data-tm-romance-bg';
    const FRAGMENTO = 'tm_romance_bg';
    const CHAVE_JOB = 'tm_romance_bg_job_v5';        // sessionStorage da guia de trabalho
    const CHAVE_SEM_QUADRO = 'tm_romance_bg_sem_quadro_v5';
    const CHAVE_PREF = 'tm_romance_segundo_plano_v5';
    const NOME_CANAL = 'tm_romance_bg_v5';
    const VALIDADE_JOB = 30 * 60 * 1000;
    const PRAZO_ETAPA = 60 * 1000;                   // sem progresso por esse tempo = falha

    const pecas = {};   // funções que as seções abaixo emprestam (mesmas regras de sempre)
    const fila = [];
    let atual = null;

    // V5.2 — Com a guia escondida há mais de 5 minutos, o navegador segura os setTimeout
    // seguidos por até 1 minuto cada. Um Worker não sofre isso; vale quem terminar primeiro.
    let relogio;
    const esperas = new Map();
    let numeroEspera = 0;
    function relogioDeFundo() {
        if (relogio !== undefined) return relogio;
        relogio = null;
        try {
            const url = URL.createObjectURL(new Blob(
                ['onmessage=e=>setTimeout(()=>postMessage(e.data[0]),e.data[1])'], { type: 'text/javascript' }));
            relogio = new Worker(url);
            relogio.onmessage = e => esperas.get(e.data)?.();
            relogio.onerror = () => { relogio = null; }; // proibido pelo site: fica só o setTimeout
        } catch (_erro) { relogio = null; }
        return relogio;
    }
    const esperar = ms => new Promise(resolver => {
        const n = ++numeroEspera;
        const fim = () => { esperas.delete(n); resolver(); };
        esperas.set(n, fim);
        setTimeout(fim, ms);
        relogioDeFundo()?.postMessage([n, ms]);
    });
    const digitos = v => String(v || '').replace(/\D/g, '');
    const textoLimpo = v => String(v || '').replace(/\s+/g, ' ').trim();

    class Falha extends Error {
        constructor(mensagem, tipo = 'erro') { super(mensagem); this.tipo = tipo; }
    }

    // ---- Onde este script está rodando? ----
    function idNoFragmento() {
        try {
            return new URLSearchParams(location.hash.replace(/^#/, '')).get(FRAGMENTO) || '';
        } catch (_erro) { return ''; }
    }

    function lerJobDaGuia() {
        try {
            const job = JSON.parse(sessionStorage.getItem(CHAVE_JOB) || 'null');
            return job && job.id && Date.now() - job.em < VALIDADE_JOB ? job : null;
        } catch (_erro) { return null; }
    }

    const ehQuadroInvisivel = win => {
        try { return !!win.frameElement?.hasAttribute(ATRIBUTO_QUADRO); } catch (_erro) { return false; }
    };
    const ehQuadro = ehQuadroInvisivel(window);
    const ehGuia = !ehQuadro && window.top === window.self && !!(idNoFragmento() || lerJobDaGuia());

    // ======== ETAPAS (iguais no quadro invisível e na guia de trabalho) ========
    // A cada página carregada roda uma etapa: pesquisar → ler → nota → copiar.
    async function executarEtapa(win, job, canal) {
        const doc = win.document;
        const $ = id => doc.getElementById(id);
        const vivo = () => {
            try { return canal.ativo() && win.document === doc; } catch (_erro) { return false; }
        };

        // Um alert() da página não pode saltar na sua tela; o texto vai para o aviso.
        try {
            win.alert = mensagem => { canal.evento('aviso', textoLimpo(mensagem)); };
            // Página sem renderização não executa animações; mantém esses retornos vivos.
            if (ehQuadroInvisivel(win) || ehGuia) {
                win.requestAnimationFrame = retorno => win.setTimeout(() => retorno(win.performance.now()), 16);
                win.cancelAnimationFrame = id => win.clearTimeout(id);
            }
        } catch (_erro) { /* segue */ }

        const pagina = textoLimpo($('pFlowStepId')?.value);
        const esperada = job.fase === 'pesquisar' || job.fase === 'ler' ? '280' : '37';
        if (pagina !== esperada) {
            throw new Falha(doc.querySelector('input[type="password"]')
                ? 'Sua sessão no sistema expirou. Entre novamente e cole o CPF.'
                : 'O sistema abriu uma página inesperada durante o processo.');
        }
        canal.evento('etapa', job.fase);

        if (job.fase === 'pesquisar') return etapaPesquisar(win, job, canal, $, vivo);
        if (job.fase === 'ler') return etapaLer(win, job, canal, $, vivo);
        if (job.fase === 'nota') return etapaNota(win, job, canal, $, vivo);
        return etapaCopiar(win, job, canal, $, vivo);
    }

    async function etapaPesquisar(win, job, canal, $, vivo) {
        const CFG = pecas.CFG;
        const campo = $(CFG.campoCPF);
        const valido = $(CFG.cpfValido);
        if (!campo || !valido) throw new Falha('Campos da Consulta CPF não localizados.');

        const tipo = $(CFG.tipoCPF);
        if (tipo && !tipo.checked) {
            tipo.click();
            await esperar(400);
            if (!vivo()) return; // a página recarregou: a etapa recomeça sozinha
        }

        campo.value = job.valor;
        campo.dispatchEvent(new win.Event('input', { bubbles: true }));
        campo.dispatchEvent(new win.Event('change', { bubbles: true }));
        valido.value = ''; // Impede aproveitar o "S" de um CPF anterior.
        // Dispara a validação OFICIAL do sistema (onBlur="validadocumento()").
        campo.dispatchEvent(new win.FocusEvent('blur'));
        campo.dispatchEvent(new win.FocusEvent('focusout', { bubbles: true }));

        const prazo = Date.now() + 12000;
        while (Date.now() < prazo && valido.value !== 'S') {
            if (valido.value === 'N') throw new Falha('O sistema informou que o CPF é inválido.');
            await esperar(150);
            if (!vivo()) return;
        }
        if (valido.value !== 'S') throw new Falha('O sistema não confirmou a validade do CPF.');

        await esperar(350); // margem para os handlers da aplicação concluírem
        if (!vivo()) return;
        if (digitos(campo.value) !== job.cpf) {
            throw new Falha('O CPF mudou durante a validação do sistema.');
        }
        const pesquisar = pecas.encontrarPesquisar(win.document);
        if (!pesquisar || pesquisar.disabled) throw new Falha('O botão Pesquisar não está disponível.');

        job.fase = 'ler';
        canal.salvar(job);
        canal.evento('pesquisando');
        pesquisar.click();
    }

    async function etapaLer(win, job, canal, $, vivo) {
        const CFG = pecas.CFG;
        if (digitos($(CFG.campoCPF)?.value) !== job.cpf) {
            throw new Falha('O CPF retornado é diferente do pesquisado. O processo foi cancelado.');
        }

        let primeira = null;
        const prazo = Date.now() + CFG.tempoEsperaNotas;
        while (Date.now() < prazo) {
            primeira = pecas.primeiraLupa(win.document);
            if (primeira) break;
            const tabela = $(CFG.tabelaNotas) || pecas.encontrarNotasRomance(win.document);
            if (tabela && /nenhum dado|nenhuma nota|no data found|nenhum registro/i.test(tabela.textContent)) break;
            await esperar(350);
            if (!vivo()) return;
        }
        if (!pecas.encontrarNotasRomance(win.document)) {
            throw new Falha('A seção Notas Romance não apareceu após a pesquisa.');
        }
        if (!primeira) throw new Falha('Nenhuma nota encontrada para este CPF.');
        const url = pecas.extrairUrlDaLupa(primeira.link);
        const idNota = url && pecas.extrairIdNotaDaUrl(url);
        if (!idNota) throw new Falha('A primeira nota não possui uma lupa disponível.');

        job.fase = 'nota';
        job.idNota = idNota;
        canal.salvar(job);
        canal.evento('nota', { idNota, url });
        win.location.assign(url);
    }

    async function etapaNota(win, job, canal, $, vivo) {
        const doc = win.document;
        const acaoDisponivel = () => pecas.localizarBotaoAdiantarCobranca(doc) ||
            (typeof win.confirmaantecipacao === 'function' ? win.confirmaantecipacao : null);

        await esperar(650);
        const prazo = Date.now() + 12000;
        while (vivo() && Date.now() < prazo) {
            if ($('P37_IDSITUACAONOTAVENDA') && $('P37_IDREPRESENTANTEATENDE') &&
                pecas.obterIdNota(doc) && acaoDisponivel()) break;
            await esperar(250);
        }
        if (!vivo()) return;
        if (pecas.obterIdNota(doc) !== job.idNota) {
            throw new Falha('A nota aberta não é a mesma encontrada na pesquisa.');
        }

        const opcao = id => textoLimpo($(id)?.selectedOptions?.[0]?.textContent) || 'não localizado';
        if (!pecas.situacaoERepresentantePermitemAutomatizar(doc)) {
            canal.fim('inapta', {
                situacao: opcao('P37_IDSITUACAONOTAVENDA'),
                representante: opcao('P37_IDREPRESENTANTEATENDE')
            });
            return;
        }
        if (!acaoDisponivel()) throw new Falha('A ação "Adiantar Cobrança da Nota" não está disponível nesta nota.');

        // Nada é antecipado sem a sua resposta "Sim" na Consulta Doc.
        const resposta = await canal.perguntar({
            idNota: job.idNota, nome: pecas.obterNomeCliente(doc), codigo: pecas.obterCodigo(doc)
        });
        if (!vivo()) return;
        if (!resposta || !resposta.aceitou) { canal.fim('recusada'); return; }

        // Revalida antes de disparar.
        const acao = acaoDisponivel();
        if (!acao || pecas.obterIdNota(doc) !== job.idNota ||
            !pecas.situacaoERepresentantePermitemAutomatizar(doc)) {
            throw new Falha('A nota mudou antes da confirmação. Nada foi antecipado.', 'naoExecutada');
        }

        job.fase = 'copiar';
        job.waJob = resposta.waJob || '';
        canal.salvar(job); // trava ANTES do clique: esta etapa nunca se repete
        canal.evento('antecipando');
        pecas.executarAcaoComConfirmacaoAutomatica(() => {
            if (typeof acao === 'function') acao.call(win); else acao.click();
        }, win);
    }

    function erroVisivelDoApex(doc) {
        for (const no of doc.querySelectorAll('#APEX_ERROR_MESSAGE, #t_Alert_Notification')) {
            if (no.classList.contains('u-hidden') || no.style.display === 'none') continue;
            const texto = textoLimpo(no.textContent);
            if (texto) return texto.slice(0, 220);
        }
        return '';
    }

    async function etapaCopiar(win, job, canal, $, vivo) {
        const doc = win.document;
        if (pecas.obterIdNota(doc) !== job.idNota) {
            throw new Falha('Após antecipar, o sistema abriu outra nota. Nada foi copiado.');
        }
        await esperar(2000); // mesma margem da versão anterior
        for (let i = 0; i <= 24 && vivo(); i++) {
            const erro = erroVisivelDoApex(doc);
            if (erro) throw new Falha('O sistema respondeu: ' + erro);
            const nome = pecas.obterNomeCliente(doc);
            const codigo = pecas.obterCodigo(doc);
            if (nome && codigo) {
                await canal.concluir({ nome, codigo });
                avisarWhatsApp(win, job, nome, codigo);
                return;
            }
            await esperar(500);
        }
        if (vivo()) throw new Falha('O código de liberação não ficou pronto a tempo.');
    }

    // Mesmo contrato da versão anterior com a Ponte WhatsApp, só quando o CPF veio dela.
    function avisarWhatsApp(win, job, nome, codigo) {
        if (!job.waJob) return;
        try {
            const vinculo = { id: job.waJob, idNota: job.idNota, token: job.id, at: job.em };
            win.sessionStorage.setItem('tm_wa_nota_v4', JSON.stringify(vinculo));
            win.sessionStorage.setItem('tm_wa_copia_v4',
                JSON.stringify({ ...vinculo, nome, codigo, copiedAt: Date.now() }));
            win.document.dispatchEvent(new win.Event('tm-romance-whatsapp-copia-v4'));
            if (ehGuia) return;
            // Se a Ponte não roda dentro de quadros, avisa pela própria Consulta Doc.
            setTimeout(() => {
                if (sessionStorage.getItem('tm_wa_copia_v4')) {
                    document.dispatchEvent(new Event('tm-romance-whatsapp-copia-v4'));
                }
            }, 1000);
        } catch (_erro) { /* A cópia já foi concluída. */ }
    }

    // ======== CONSULTA DOC.: fila, pergunta e avisos ========
    function ligado() {
        try { return localStorage.getItem(CHAVE_PREF) !== 'off'; } catch (_erro) { return true; }
    }

    function semQuadro(marcar) {
        try {
            if (marcar) sessionStorage.setItem(CHAVE_SEM_QUADRO, '1');
            return sessionStorage.getItem(CHAVE_SEM_QUADRO) === '1';
        } catch (_erro) { return !!marcar; }
    }

    function urlDaConsulta() {
        const sessao = document.getElementById('pInstance')?.value || '';
        const app = document.getElementById('pFlowId')?.value || '2001';
        const partes = (new URL(location.href).searchParams.get('p') || '').split(':');
        if (partes[1] === '280' && partes[2] && (!sessao || partes[2] === sessao)) {
            const url = new URL(location.href);
            url.hash = '';
            return url.href;
        }
        return new URL(`f?p=${app}:280:${sessao}`, location.href).href;
    }

    // V5.2 — Notas mandadas antecipar neste navegador nas últimas 24 h. Um pedido do WhatsApp
    // não tem ninguém olhando: se a nota está aqui, ele nunca antecipa de novo, só devolve
    // o código que já está na nota. Ao colar o CPF à mão nada muda: a pergunta decide.
    const CHAVE_ANTECIPADAS = 'tm_romance_antecipadas_v1';
    function lerAntecipadas() {
        try {
            const lista = JSON.parse(localStorage.getItem(CHAVE_ANTECIPADAS) || '{}');
            return Object.fromEntries(Object.entries(lista).filter(([, n]) => Date.now() - n.em < 24 * 3600 * 1000));
        } catch (_erro) { return {}; }
    }
    function anotarAntecipada(idNota, registro) {
        try {
            const lista = lerAntecipadas();
            if (registro) lista[idNota] = registro; else delete lista[idNota];
            localStorage.setItem(CHAVE_ANTECIPADAS, JSON.stringify(lista));
        } catch (_erro) { /* ok */ }
    }

    // As guias da Consulta Doc. também dividem a sessão: um pedido do WhatsApp em uma não pode
    // trocar o CPF que outra está pesquisando. À mão, espera no máximo 1 minuto e segue.
    async function comSessaoLivre(trab, acao) {
        if (!navigator.locks?.request) return acao();
        const desistir = new AbortController();
        let pegou = false;
        trab.cancelar = () => { trab.cancelado = true; desistir.abort(); };
        trab.zap?.etapa('fila');
        const demora = setTimeout(() => trab.informar('Esperando outra guia da Consulta Doc. terminar...'), 500);
        if (!trab.zap) void esperar(60000).then(() => desistir.abort());
        try {
            return await navigator.locks.request('tm-romance-sessao-apex', { signal: desistir.signal }, () => {
                pegou = true;
                clearTimeout(demora);
                if (trab.cancelado) throw new Falha('Cancelado.', 'cancelado');
                return acao();
            });
        } catch (erro) {
            if (pegou) throw erro;
            if (trab.cancelado) throw new Falha('Cancelado.', 'cancelado');
            return acao();
        } finally { clearTimeout(demora); }
    }

    // Uma consulta por vez: as páginas dividem a mesma sessão do APEX.
    // zap (V5.2): pedido vindo do WhatsApp, com etapa(), autorizar() e fim().
    function enfileirar({ cpf, valor, informar, zap = null }) {
        if (zap ? [atual, ...fila].some(t => t?.zap?.id === zap.id)
            : [atual, ...fila].some(t => t && !t.zap && t.cpf === cpf)) {
            informar('Este CPF já está em processamento.');
            return;
        }
        fila.push({ cpf, valor, informar, confirmado: false, zap });
        if (atual) zap?.etapa('fila');
        if (atual) informar(`Em segundo plano: ${fila.length} CPF(s) aguardando na fila.`);
        else void girarFila();
    }

    async function girarFila() {
        if (atual || !fila.length) return;
        const trab = atual = fila.shift();
        trab.informar(trab.zap ? 'Processando pedido do WhatsApp em segundo plano...' : 'Processando em segundo plano...');
        try {
            await comSessaoLivre(trab, async () => {
                try {
                    await executar(trab, semQuadro() ? abrirGuia : abrirQuadro);
                } catch (erro) {
                    if (!(erro instanceof Falha) || erro.tipo !== 'bloqueado') throw erro;
                    semQuadro(true);
                    console.info('[Romance Segundo Plano] Quadro não permitido; usando guia em segundo plano.');
                    await executar(trab, abrirGuia);
                }
            });
        } catch (erro) {
            if (erro.tipo !== 'cancelado') avisarFalha(trab, erro);
            else trab.zap?.fim({ ok: false, motivo: 'A chave da Consulta Doc. foi desligada.' });
        } finally {
            pecas.limparPendencia();
            trab.informar('');
            atual = null;
            void girarFila();
        }
    }

    function executar(trab, abrir) {
        return new Promise((resolver, rejeitar) => {
            const job = {
                id: `bg_${Date.now()}_${Math.random().toString(36).slice(2)}`,
                em: Date.now(), cpf: trab.cpf, valor: trab.valor, fase: 'pesquisar'
            };
            let ativo = true;
            let vigia = null;
            let local = null;
            let pergunta = null;
            let consultaEm = 0;
            let waJob = '';

            function encerrar(fim, valor) {
                if (!ativo) return;
                ativo = false;
                clearTimeout(vigia);
                trab.cancelar = null;
                window.removeEventListener('beforeunload', segurarSaida);
                window.removeEventListener('pagehide', aoSair);
                local?.fechar();
                fim(valor);
            }
            function renovar(limite = PRAZO_ETAPA) {
                clearTimeout(vigia);
                vigia = setTimeout(() => canal.falhar(new Falha(
                    'O sistema não respondeu a tempo.')), limite);
            }
            // Só depois do "Sim": evita perder a cópia fechando a página no meio.
            function segurarSaida(evento) { evento.preventDefault(); evento.returnValue = ''; }
            function aoSair() { if (!trab.confirmado) local?.fechar(true); }

            const canal = {
                ativo: () => ativo,
                salvar() { /* no quadro, o job vive na memória desta página */ },
                falhar(erro) {
                    // A nota mudou antes do clique: nada foi antecipado, então a anotação sai.
                    if (ativo && erro.tipo === 'naoExecutada') anotarAntecipada(trab.idNota, trab.antes);
                    encerrar(rejeitar, erro);
                },
                evento(tipo, dados) {
                    if (!ativo) return;
                    if (tipo === 'aviso') {
                        trab.aviso = dados;
                        if (trab.confirmado) renovar(15000); // avisou algo: não espera à toa
                        return;
                    }
                    if (!pergunta || trab.confirmado) renovar();
                    if (tipo === 'etapa') trab.zap?.etapa(dados);
                    if (tipo === 'pesquisando') {
                        consultaEm = Date.now();
                        // A Ponte WhatsApp se vincula a esta marca.
                        pecas.guardarPendencia({ cpf: trab.cpf, fase: 'pesquisando', criadoEm: consultaEm });
                    } else if (tipo === 'nota') {
                        trab.idNota = dados.idNota;
                        trab.urlNota = dados.url;
                        waJob = lerVinculoWhatsApp(trab.cpf, consultaEm);
                        pecas.limparPendencia();
                    }
                },
                perguntar(dados) {
                    clearTimeout(vigia); // sem limite de tempo para você responder
                    // Pedido do WhatsApp: a chave ligada lá é a confirmação. Mesmo assim, o
                    // script do WhatsApp precisa responder que o pedido ainda vale.
                    pergunta = pergunta || (trab.zap ? trab.zap.autorizar(dados)
                        : pecas.solicitarConfirmacaoAntecipacao(dados.idNota, {
                            segundoPlano: true, nome: dados.nome
                        })).then(aceitou => {
                        if (!ativo) return { aceitou: false };
                        if (aceitou) {
                            trab.confirmado = true;
                            const antes = lerAntecipadas()[dados.idNota];
                            if (trab.zap && antes) {
                                // Código igual ao de antes de um pedido que não terminou: pode ser velho.
                                if (dados.nome && dados.codigo && (antes.ok || dados.codigo !== antes.codigo)) {
                                    trab.repetida = true;
                                    anotarAntecipada(dados.idNota, { ...antes, codigo: dados.codigo, ok: true });
                                    void canal.concluir(dados);
                                } else {
                                    canal.falhar(new Falha('Esta nota já foi mandada antecipar neste navegador e o código novo não apareceu.'));
                                }
                                return { aceitou: false };
                            }
                            trab.antes = antes || null;
                            anotarAntecipada(dados.idNota, { em: Date.now(), codigo: dados.codigo || '', ok: false });
                            window.addEventListener('beforeunload', segurarSaida);
                        }
                        renovar();
                        return { aceitou, waJob };
                    });
                    return pergunta;
                },
                async concluir(dados) {
                    if (!ativo) return;
                    clearTimeout(vigia);
                    if (!trab.repetida) anotarAntecipada(trab.idNota, { em: Date.now(), codigo: dados.codigo, ok: true });
                    await avisarConclusao(trab, dados);
                    encerrar(resolver);
                },
                fim(tipo, dados) {
                    if (!ativo) return;
                    if (tipo === 'inapta') avisarInapta(trab, dados); else avisarRecusa(trab);
                    encerrar(resolver);
                }
            };

            trab.cancelar = () => {
                if (!trab.confirmado) canal.falhar(new Falha('Cancelado.', 'cancelado'));
            };
            window.addEventListener('pagehide', aoSair);
            renovar();
            try { local = abrir(job, canal); } catch (erro) { canal.falhar(erro); }
        });
    }

    function lerVinculoWhatsApp(cpf, consultaEm) {
        try {
            const ponte = JSON.parse(sessionStorage.getItem('tm_wa_consulta_v4') || 'null');
            sessionStorage.removeItem('tm_wa_consulta_v4');
            const idade = Date.now() - Number(ponte?.at);
            return ponte?.id && ponte.cpf === cpf && ponte.consultaAt === consultaEm &&
                idade >= 0 && idade < 600000 ? ponte.id : '';
        } catch (_erro) { return ''; }
    }

    // ---- 1º modo: quadro invisível ----
    function abrirQuadro(job, canal) {
        const quadro = document.createElement('iframe');
        quadro.setAttribute(ATRIBUTO_QUADRO, job.id);
        quadro.setAttribute('aria-hidden', 'true');
        // display:none é o que impede a página de dentro de roubar o foco: sem isso,
        // o próximo CPF colado iria parar em um campo da nota escondida.
        quadro.style.setProperty('display', 'none', 'important');
        quadro.addEventListener('load', () => {
            if (!canal.ativo()) return;
            let win = null;
            try {
                win = quadro.contentWindow;
                if (win.location.href === 'about:blank') return;
                if (!win.document.body) win = null;
            } catch (_erro) { win = null; }
            if (!win) {
                // Navegador recusou exibir a página em quadro (X-Frame-Options/CSP).
                canal.falhar(job.fase === 'copiar'
                    ? new Falha('A página da nota não pôde ser lida após a antecipação.')
                    : new Falha('Quadro não permitido.', 'bloqueado'));
                return;
            }
            const doc = win.document;
            executarEtapa(win, job, canal).catch(erro => {
                let mesmaPagina = false;
                try { mesmaPagina = quadro.contentWindow.document === doc; } catch (_e) { /* trocou */ }
                if (mesmaPagina) canal.falhar(erro);
            });
        });
        quadro.src = urlDaConsulta();
        document.body.appendChild(quadro);
        // Pequena espera para a Ponte WhatsApp ler o resultado antes de o quadro sumir.
        return { fechar: () => setTimeout(() => quadro.remove(), job.waJob ? 1500 : 0) };
    }

    // ---- 2º modo: guia em segundo plano (o foco continua na Consulta Doc.) ----
    function abrirGuia(job, canal) {
        if (typeof GM_openInTab !== 'function' || typeof BroadcastChannel !== 'function') {
            throw new Falha('O sistema não permite o quadro invisível e não há permissão para abrir uma guia em segundo plano.');
        }
        const bc = new BroadcastChannel(NOME_CANAL);
        const enviar = (tipo, dados) => bc.postMessage({ id: job.id, de: 'consulta', tipo, dados });
        bc.onmessage = async ({ data: m }) => {
            if (!m || m.id !== job.id || m.de !== 'guia' || !canal.ativo()) return;
            if (m.tipo === 'pronto') enviar('job', job);
            else if (m.tipo === 'evento') canal.evento(m.dados.tipo, m.dados.dados);
            else if (m.tipo === 'perguntar') {
                const resposta = await canal.perguntar(m.dados);
                job.waJob = resposta.waJob;
                if (canal.ativo()) enviar('decisao', resposta);
            } else if (m.tipo === 'concluir') {
                await canal.concluir(m.dados);
                enviar('copiado', true);
            } else if (m.tipo === 'fim') canal.fim(m.dados.tipo, m.dados.dados);
            else if (m.tipo === 'falha') canal.falhar(new Falha(m.dados.mensagem, m.dados.tipo));
        };
        const url = new URL(urlDaConsulta());
        url.hash = `${FRAGMENTO}=${job.id}`;
        const guia = GM_openInTab(url.href, { active: false, insert: true, setParent: true });
        if (guia) guia.onclose = () => canal.falhar(new Falha('A guia de segundo plano foi fechada antes do fim.'));
        return {
            fechar(imediato) {
                const fecharJa = () => {
                    enviar('cancelar');
                    try { guia?.close(); } catch (_erro) { /* a própria guia também se fecha */ }
                };
                // Espera a guia de trabalho avisar a Ponte WhatsApp, quando for o caso.
                if (imediato) fecharJa(); else setTimeout(fecharJa, job.waJob ? 1500 : 150);
            }
        };
    }

    async function trabalharNaGuia() {
        const guardar = job => sessionStorage.setItem(CHAVE_JOB, JSON.stringify(job));
        const limpar = () => { try { sessionStorage.removeItem(CHAVE_JOB); } catch (_erro) { /* ok */ } };
        let job = lerJobDaGuia();
        const novoId = idNoFragmento();
        if (novoId) {
            job = null;
            try { history.replaceState(history.state, '', location.href.split('#')[0]); } catch (_erro) { /* ok */ }
        }
        const id = novoId || job.id;
        const bc = new BroadcastChannel(NOME_CANAL);
        const enviar = (tipo, dados) => bc.postMessage({ id, de: 'guia', tipo, dados });
        const aguardando = {};
        const pedir = (tipo, dados, resposta, limite) => new Promise(resolver => {
            aguardando[resposta] = resolver;
            if (limite) setTimeout(() => resolver(null), limite);
            enviar(tipo, dados);
        });
        let ativo = true;
        bc.onmessage = ({ data: m }) => {
            if (!m || m.id !== id || m.de !== 'consulta') return;
            if (m.tipo === 'cancelar') {
                ativo = false;
                limpar();
                window.close();
            } else aguardando[m.tipo]?.(m.dados);
        };

        if (!job) {
            job = await pedir('pronto', null, 'job', 8000);
            if (!job) return; // a Consulta Doc. de origem não existe mais
            guardar(job);
        }
        if (document.readyState !== 'complete') {
            await new Promise(r => window.addEventListener('load', r, { once: true }));
        }
        const canal = {
            ativo: () => ativo,
            salvar: guardar,
            evento: (tipo, dados) => enviar('evento', { tipo, dados }),
            perguntar: dados => pedir('perguntar', dados, 'decisao'),
            concluir: async dados => { await pedir('concluir', dados, 'copiado', 5000); limpar(); },
            fim: (tipo, dados) => { limpar(); enviar('fim', { tipo, dados }); }
        };
        try {
            await executarEtapa(pecas.obterJanelaPagina(), job, canal);
        } catch (erro) {
            limpar();
            enviar('falha', { mensagem: erro.message, tipo: erro.tipo });
        }
    }

    // ======== AVISOS NA CONSULTA DOC. ========
    // zap (V5.2): os avisos do WhatsApp usam outra caixa, embaixo, e não apagam um aviso seu.
    function notificar({ cor, icone, titulo, linhas = [], botoes = [], segundos, zap = false }) {
        const idCaixa = zap ? 'tm-romance-bg-aviso-zap' : 'tm-romance-bg-aviso';
        document.getElementById(idCaixa)?.remove();
        const caixa = document.createElement('div');
        caixa.id = idCaixa;
        caixa.setAttribute('role', 'status');
        Object.assign(caixa.style, {
            position: 'fixed', top: '22px', left: '50%', transform: 'translateX(-50%)',
            zIndex: '2147483645', width: 'min(420px, calc(100vw - 32px))', boxSizing: 'border-box',
            padding: '16px 18px', background: '#fff', color: '#111827', textAlign: 'left',
            border: `2px solid ${cor}`, borderRadius: '14px',
            boxShadow: '0 10px 32px rgba(0,0,0,.28)', font: '14px/1.45 Segoe UI, Arial, sans-serif'
        });
        if (zap) Object.assign(caixa.style, { top: 'auto', bottom: '22px' });
        const topo = document.createElement('div');
        Object.assign(topo.style, { display: 'flex', alignItems: 'center', gap: '10px' });
        const bola = document.createElement('span');
        bola.textContent = icone;
        Object.assign(bola.style, {
            flex: '0 0 30px', height: '30px', lineHeight: '30px', borderRadius: '50%',
            background: cor, color: '#fff', textAlign: 'center', fontSize: '18px', fontWeight: '800'
        });
        const nomeTitulo = document.createElement('strong');
        nomeTitulo.textContent = titulo;
        nomeTitulo.style.flex = '1';
        const fechar = document.createElement('button');
        fechar.type = 'button';
        fechar.textContent = '×';
        fechar.setAttribute('aria-label', 'Fechar aviso');
        Object.assign(fechar.style, {
            border: '0', background: 'transparent', color: '#475569', fontSize: '22px',
            lineHeight: '1', cursor: 'pointer', padding: '4px 6px'
        });
        fechar.addEventListener('click', () => caixa.remove());
        topo.append(bola, nomeTitulo, fechar);
        caixa.appendChild(topo);
        for (const texto of linhas.filter(Boolean)) {
            const linha = document.createElement('div');
            linha.textContent = texto;
            Object.assign(linha.style, { marginTop: '8px', overflowWrap: 'anywhere' });
            caixa.appendChild(linha);
        }
        if (botoes.length) {
            const area = document.createElement('div');
            Object.assign(area.style, { marginTop: '12px', display: 'flex', gap: '8px' });
            for (const [rotulo, acao] of botoes) {
                const b = document.createElement('button');
                b.type = 'button';
                b.textContent = rotulo;
                Object.assign(b.style, {
                    padding: '7px 12px', border: '1px solid #cbd5e1', borderRadius: '7px',
                    background: '#f8fafc', color: '#334155', cursor: 'pointer',
                    font: '600 13px Segoe UI, Arial, sans-serif'
                });
                b.addEventListener('click', () => acao(b));
                area.appendChild(b);
            }
            caixa.appendChild(area);
        }
        document.body.appendChild(caixa);
        // Só conta o tempo com esta guia visível e sem o mouse em cima.
        let resta = segundos;
        const relogio = setInterval(() => {
            if (!caixa.isConnected) { clearInterval(relogio); return; }
            if (document.visibilityState !== 'visible' || caixa.matches(':hover')) return;
            if (--resta <= 0) { clearInterval(relogio); caixa.remove(); }
        }, 1000);
    }

    function botaoAbrirNota(trab) {
        if (!trab.urlNota) return [];
        return [['Abrir nota', () => {
            if (typeof GM_openInTab === 'function') {
                GM_openInTab(trab.urlNota, { active: true, insert: true, setParent: true });
            } else window.open(trab.urlNota, '_blank', 'noopener');
        }]];
    }

    async function avisarConclusao(trab, { nome, codigo }) {
        const texto = nome + '\n' + 'Cod Para Liberação Tablet ' + codigo;
        if (trab.zap) {
            // Não usa a sua área de transferência: você pode estar com outra coisa copiada.
            trab.zap.fim({ ok: true, nome, codigo, texto, idNota: trab.idNota });
            notificar({
                zap: true, cor: '#16a34a', icone: '✓', titulo: 'Pedido do WhatsApp: código gerado.',
                linhas: [`Cliente: ${nome}`, `Código: ${codigo}`, 'A resposta segue para a conversa que pediu.'],
                botoes: [['Copiar', async b => {
                    try { await pecas.copiarTexto(texto); b.textContent = '✔ Copiado!'; }
                    catch (_erro) { b.textContent = 'Não foi possível copiar'; }
                }]],
                segundos: 12
            });
            return;
        }
        let copiou = true;
        try { await pecas.copiarTexto(texto); } catch (_erro) { copiou = false; }
        notificar({
            cor: copiou ? '#16a34a' : '#d97706', icone: copiou ? '✓' : '!',
            titulo: copiou ? 'Concluído! Nome do cliente e código copiados.'
                : 'Concluído, mas o navegador não deixou copiar.',
            linhas: [`Cliente: ${nome}`, `Código: ${codigo}`],
            botoes: [[copiou ? 'Copiar de novo' : 'Copiar agora', async b => {
                try { await pecas.copiarTexto(texto); b.textContent = '✔ Copiado!'; }
                catch (_erro) { b.textContent = 'Não foi possível copiar'; }
            }]],
            segundos: copiou ? 12 : 60
        });
    }

    function avisarInapta(trab, dados) {
        trab.zap?.fim({
            ok: false, idNota: trab.idNota,
            motivo: `A nota ${trab.idNota} não pode ser antecipada. Situação: ${dados.situacao}. Distribuidor Atende.: ${dados.representante}.`
        });
        notificar({
            zap: !!trab.zap, cor: '#d97706', icone: '!', titulo: `Nota ${trab.idNota} não pode ser automatizada.`,
            linhas: [`Situação: ${dados.situacao}`, `Distribuidor Atende.: ${dados.representante}`],
            botoes: botaoAbrirNota(trab), segundos: 20
        });
    }

    function avisarRecusa(trab) {
        trab.zap?.fim({
            ok: false, idNota: trab.idNota,
            motivo: 'O pedido foi cancelado antes de antecipar. Nada foi alterado na nota.'
        });
        notificar({
            zap: !!trab.zap, cor: '#64748b', icone: '–', titulo: `Nota ${trab.idNota} mantida. Nada foi antecipado.`,
            botoes: botaoAbrirNota(trab), segundos: 6
        });
    }

    function avisarFalha(trab, erro) {
        console.warn('[Romance Segundo Plano]', erro);
        const conhecida = erro instanceof Falha;
        trab.zap?.fim({
            ok: false, idNota: trab.idNota,
            motivo: (conhecida ? erro.message : 'Ocorreu um erro inesperado.') +
                (trab.aviso ? ` Mensagem do sistema: ${trab.aviso}` : ''),
            conferir: trab.confirmado && erro.tipo !== 'naoExecutada'
        });
        notificar({
            zap: !!trab.zap, cor: '#dc2626', icone: '!', titulo: 'O processo não foi concluído.',
            linhas: [
                conhecida ? erro.message : 'Ocorreu um erro inesperado.',
                trab.aviso && `Mensagem do sistema: ${trab.aviso}`,
                trab.zap && 'Este pedido veio do WhatsApp.',
                trab.confirmado && erro.tipo !== 'naoExecutada' &&
                    (trab.zap ? 'A antecipação já tinha sido pedida: ' : 'Você já tinha confirmado: ') + 'confira a nota antes de tentar de novo, a antecipação pode ter sido feita.'
            ],
            botoes: botaoAbrirNota(trab), segundos: trab.confirmado ? 120 : 20
        });
    }

    return {
        ehTrabalhador: ehQuadro || ehGuia,
        ligado,
        esperar,
        alternar() {
            try { localStorage.setItem(CHAVE_PREF, ligado() ? 'off' : 'on'); } catch (_erro) { /* ok */ }
            return ligado();
        },
        registrar: funcoes => Object.assign(pecas, funcoes),
        enfileirar,
        cancelarPendentes() {
            for (const t of fila) t.zap?.fim({ ok: false, motivo: 'A chave da Consulta Doc. foi desligada.' });
            fila.length = 0;
            atual?.cancelar?.();
        },
        iniciarGuiaDeTrabalho() { if (ehGuia) void trabalharNaGuia(); }
    };
})();

// ======== CONSULTA CPF / PRIMEIRA NOTA — V2.3 (interruptor na faixa roxa) ========
(function () {
    'use strict';

    // IDs da página 280 (Consulta CPF) identificados no HTML fornecido.
    const CFG = Object.freeze({
        campoCPF: 'P280_CPF',
        botaoColarCPF: 'tm-btn-colar-cpf',
        cpfValido: 'P280_VALIDO',
        tipoCPF: 'P280_TIPO_0',
        pesquisar: 'B28041405005699683',
        regiaoNotas: 'R28041928131699688',
        tabelaNotas: 'report_table_R28041928131699688',
        botaoRolar: 'tm-ir-notas-romance',
        botaoAuto: 'tm-notas-auto-toggle', // legado: será removido, não recriado
        botaoCabecalho: 'tm-notas-auto-cabecalho',
        estiloCabecalho: 'tm-notas-auto-cabecalho-css',
        estiloLinha: 'tm-notas-auto-linha-css',
        cabecalhoRegiao: 'R28041201908699681',
        status: 'tm-notas-auto-status',
        pendencia: 'tm-romance-notas-pesquisa-pendente-v2',
        preferencia: 'tm-romance-notas-automacao-v2',
        tempoPendencia: 120000,
        tempoEsperaNotas: 18000,
        tempoEsperaColagemBotao: 10000
    });

    // Comunicação entre os dois scripts, sem trocar ou sobrescrever suas funções.
    // Cada Consulta Doc. recebe seu próprio ID de guia, mantido entre recarregamentos.
    const RETORNO = Object.freeze({
        guia: 'tm_romance_consulta_tab_id_v2',
        rotas: 'tm_romance_consulta_destinos_v2',
        aviso: 'tm_romance_scroll_top_consulta_doc_v1', // compatível com a versão anterior
        validadeRota: 180000,
        validadeAviso: 45000
    });

    function idDaGuiaConsulta() {
        try {
            let id = sessionStorage.getItem(RETORNO.guia);
            if (!id) {
                id = `consulta_${Date.now()}_${Math.random().toString(36).slice(2)}`;
                sessionStorage.setItem(RETORNO.guia, id);
            }
            return id;
        } catch (_erro) { return ''; }
    }

    // APEX usa p=APP:PAGINA:SESSAO:REQUEST:DEBUG:CACHE:ITENS:VALORES
    function extrairIdNotaDaUrl(destino) {
        try {
            const p = new URL(destino, location.href).searchParams.get('p') || '';
            const partes = p.split(':');
            if (partes[0] !== '2001' || partes[1] !== '37') return '';
            const itens = (partes[6] || '').split(',');
            const pos = itens.findIndex(i => i.toUpperCase() === 'P37_IDNOTAVENDA');
            return pos === -1 ? '' : (partes[7] || '').split(',')[pos] || '';
        } catch (_erro) { return ''; }
    }

    function registrarGuiaQueAbriuNota(destino) {
        const guia = idDaGuiaConsulta();
        const idNota = extrairIdNotaDaUrl(destino);
        if (!guia || !idNota) return '';
        try {
            const agora = Date.now();
            // Marca única que prova que ESTA abertura veio do fluxo de Consulta Doc.
            // Não é um documento, senha ou dado sensível: só um identificador transitório.
            const token = `origem_${agora}_${Math.random().toString(36).slice(2)}`;
            const anteriores = JSON.parse(localStorage.getItem(RETORNO.rotas) || '[]');
            const rotas = (Array.isArray(anteriores) ? anteriores : []).filter(r =>
                r && r.guia && r.idNota && agora - r.criadoEm < RETORNO.validadeRota &&
                !(r.guia === guia && r.idNota === idNota));
            // A Ponte só registra este vínculo quando a pesquisa do CPF foi acionada.
            let waJob = '';
            try {
                const ponte = JSON.parse(sessionStorage.getItem('tm_wa_consulta_v4') || 'null');
                const consulta = lerPendencia();
                if (ponte?.id && consulta?.fase === 'pesquisando' && ponte.consultaAt === consulta.criadoEm &&
                    ponte.cpf === consulta.cpf && ponte.cpf === somenteDigitos($id(CFG.campoCPF)?.value) &&
                    agora - ponte.at >= 0 && agora - ponte.at < 600000) {
                    waJob = ponte.id;
                }
                sessionStorage.removeItem('tm_wa_consulta_v4');
            } catch (_) { /* A consulta original continua normalmente. */ }
            rotas.push({ guia, idNota, token, criadoEm: agora, waJob });
            localStorage.setItem(RETORNO.rotas, JSON.stringify(rotas.slice(-25)));
            return token;
        } catch (erro) {
            console.warn('[Romance Notas Auto] Retorno à guia de origem indisponível:', erro);
            // Sem marca confiável, abre a nota normalmente, sem disparo automático.
            return '';
        }
    }

    function existeRetornoAoTopoPendente() {
        try {
            const sinal = JSON.parse(localStorage.getItem(RETORNO.aviso) || 'null');
            if (!sinal || !sinal.criadoEm ||
                Date.now() - Number(sinal.criadoEm) > RETORNO.validadeAviso) return false;
            return !sinal.destinoGuia || sinal.destinoGuia === idDaGuiaConsulta();
        } catch (_erro) { return false; }
    }

    const $id = (id) => document.getElementById(id);
    const somenteDigitos = (valor) => String(valor || '').replace(/\D/g, '');
    const esperar = (ms) => new Promise((res) => setTimeout(res, ms));
    let tokenColagem = 0;
    let processandoRetorno = false;
    let ultimoAutoCpf = '';
    let bloqueioNovaColagem = false;
    let integracaoBotaoInstalada = false;
    let integracaoPonteWhatsAppInstalada = false;

    // Executa somente na página Consulta CPF do Oracle APEX.
    function paginaCerta() {
        return $id(CFG.campoCPF) &&
            ($id('pFlowStepId')?.value === '280' ||
             document.body.classList.contains('page-280'));
    }

    function estaHabilitado() {
        try {
            return localStorage.getItem(CFG.preferencia) !== 'off';
        } catch (_erro) {
            return true;
        }
    }

    function guardarPreferencia(ligado) {
        try {
            localStorage.setItem(CFG.preferencia, ligado ? 'on' : 'off');
        } catch (_erro) { /* Navegação manual continua disponível. */ }
    }

    function guardarPendencia(dados) {
        try {
            sessionStorage.setItem(CFG.pendencia, JSON.stringify(dados));
            return true;
        } catch (_erro) {
            return false;
        }
    }

    function lerPendencia() {
        try {
            const p = JSON.parse(sessionStorage.getItem(CFG.pendencia) || 'null');
            return p && typeof p.cpf === 'string' && typeof p.criadoEm === 'number'
                ? p : null;
        } catch (_erro) {
            return null;
        }
    }

    function limparPendencia() {
        try { sessionStorage.removeItem(CFG.pendencia); } catch (_erro) { /* ok */ }
    }

    function informar(mensagem, cor = '#475569') {
        const el = $id(CFG.status);
        if (!el) return;
        el.textContent = mensagem;
        el.title = mensagem; // Texto completo ao passar o mouse quando houver pouco espaço.
        el.style.color = cor;
    }

    function informarErro(mensagem) {
        informar(mensagem, '#b42318');
        console.warn('[Romance Notas Auto]', mensagem);
    }

    // Validação local para evitar consultar documentos incompletos ou dígitos inválidos.
    // A validação do próprio sistema (P280_VALIDO === 'S') também é OBRIGATÓRIA.
    function cpfPassaDigitosVerificadores(valor) {
        const cpf = somenteDigitos(valor);
        if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;

        for (let indice = 9; indice <= 10; indice++) {
            let soma = 0;
            for (let i = 0; i < indice; i++) {
                soma += Number(cpf[i]) * (indice + 1 - i);
            }
            const digito = (soma * 10) % 11;
            if (Number(cpf[indice]) !== (digito === 10 ? 0 : digito)) {
                return false;
            }
        }
        return true;
    }

    function encontrarPesquisar(doc = document) {
        return doc.getElementById(CFG.pesquisar) ||
            [...doc.querySelectorAll('button')].find((b) =>
                b.textContent.trim().toLowerCase() === 'pesquisar');
    }

    function encontrarNotasRomance(doc = document) {
        const regiao = doc.getElementById(CFG.regiaoNotas);
        if (regiao) return regiao;

        const titulo = [...doc.querySelectorAll('h1, h2, h3, h4')]
            .find((elemento) => elemento.textContent.trim().toLowerCase() === 'notas romance');
        return titulo ? (titulo.closest('.t-Region') || titulo) : null;
    }

    function rolarParaNotas() {
        const regiao = encontrarNotasRomance();
        if (!regiao) return false;

        regiao.style.scrollMarginTop = '80px';
        regiao.scrollIntoView({ behavior: 'smooth', block: 'start' });

        const sombraAntiga = regiao.style.boxShadow;
        const transicaoAntiga = regiao.style.transition;
        setTimeout(() => {
            if (!regiao.isConnected) return;
            regiao.style.transition = 'box-shadow 0.3s ease';
            regiao.style.boxShadow = '0 0 0 4px rgba(37, 99, 235, 0.45)';
            setTimeout(() => {
                if (!regiao.isConnected) return;
                regiao.style.boxShadow = sombraAntiga;
                regiao.style.transition = transicaoAntiga;
            }, 1300);
        }, 400);
        return true;
    }

    // Interruptor ON/OFF dentro da faixa roxa de "Consulta Documento", após o título.
    // OFF deixa a consulta normal do APEX e os outros scripts sem alteração.
    function instalarEstiloInterruptor() {
        if ($id(CFG.estiloCabecalho)) return;
        const style = document.createElement('style');
        style.id = CFG.estiloCabecalho;
        style.textContent = `
            #${CFG.botaoCabecalho} { display:inline-flex!important; align-items:center!important;
              flex:0 0 auto!important; margin-left:14px!important; vertical-align:middle!important; }
            #${CFG.botaoCabecalho} .rnc-switch {
              box-sizing:border-box!important; position:relative!important; display:inline-block!important;
              width:78px!important; height:32px!important; padding:0!important; border:0!important;
              border-radius:999px!important; background:linear-gradient(100deg,#747e89,#a4aab4)!important;
              cursor:pointer!important; box-shadow:inset 0 2px 5px #0003!important;
              transition:background .22s ease!important; appearance:none!important; outline:0!important;
              touch-action:manipulation!important;
            }
            #${CFG.botaoCabecalho} .rnc-switch[aria-checked="true"] {
              background:linear-gradient(100deg,#13c86c,#42ec88)!important;
            }
            #${CFG.botaoCabecalho} .rnc-knob {
              box-sizing:border-box!important; position:absolute!important; top:-2px!important;
              left:0!important; display:grid!important; place-items:center!important;
              width:36px!important; height:36px!important; border:3px solid #0b0e11!important;
              border-radius:50%!important; background:#090b0c!important; box-shadow:0 2px 6px #0008!important;
              color:#98a2ad!important; font:900 11px/1 'Segoe UI',Arial,sans-serif!important;
              letter-spacing:.5px!important; transition:transform .22s ease,color .22s ease!important;
              pointer-events:none!important;
            }
            #${CFG.botaoCabecalho} .rnc-knob::before {
              content:''; position:absolute; inset:3px; border:2px solid #77818c;
              border-radius:50%; transition:border-color .22s ease;
            }
            #${CFG.botaoCabecalho} .rnc-switch[aria-checked="true"] .rnc-knob {
              transform:translateX(42px); color:#48f99b!important;
            }
            #${CFG.botaoCabecalho} .rnc-switch[aria-checked="true"] .rnc-knob::before {
              border-color:#23ed83!important;
            }
            #${CFG.botaoCabecalho} .rnc-switch:focus-visible {
              outline:2px solid white!important; outline-offset:3px!important;
            }
            #${CFG.cabecalhoRegiao} .t-Region-headerItems--title {
              display:flex!important; align-items:center!important; flex-wrap:wrap!important;
              gap:2px 0!important;
            }
            #${CFG.cabecalhoRegiao} .t-Region-headerItems--title .t-Region-title {
              flex:0 1 auto!important; margin:0!important;
            }
            @media(prefers-reduced-motion:reduce) {
              #${CFG.botaoCabecalho} .rnc-knob,
              #${CFG.botaoCabecalho} .rnc-switch { transition:none!important; }
            }
        `;
        (document.head || document.documentElement).appendChild(style);
    }

    function atualizarInterruptor() {
        const botao = $id(CFG.botaoCabecalho)?.querySelector('button');
        if (!botao) return;
        const ligado = estaHabilitado();
        botao.setAttribute('aria-checked', String(ligado));
        botao.setAttribute('aria-label', 'Automação de Consulta Documento: ' + (ligado ? 'ligada' : 'desligada'));
        botao.title = ligado
            ? 'ON — Consulta automática ativa. Clique para desligar.'
            : 'OFF — Consulta normal do sistema. Clique para ativar a automação.';
        const texto = botao.querySelector('.rnc-knob');
        if (texto) texto.textContent = ligado ? 'ON' : 'OFF';
    }

    function desligarAutomacao() {
        // Invalida operações assíncronas do próprio script, sem impedir ações manuais do APEX.
        ++tokenColagem;
        limparPendencia();
        RomanceSegundoPlano.cancelarPendentes(); // não interrompe o que você já confirmou
        bloqueioNovaColagem = false;
        ultimoAutoCpf = '';
        $id(CFG.botaoRolar)?.remove();
        $id(CFG.botaoAuto)?.remove();
        $id(CFG.status)?.remove();
    }

    function alternarAutomacao() {
        const ligado = !estaHabilitado();
        guardarPreferencia(ligado);
        if (ligado) {
            ativarAutomacao();
        } else {
            desligarAutomacao();
        }
        atualizarInterruptor();
        informarEstadoPonte();
    }

    function criarInterruptorCabecalho() {
        if (!paginaCerta()) return;
        const regiao = $id(CFG.cabecalhoRegiao);
        const titulo = regiao?.querySelector('.t-Region-title');
        if (!titulo) return;
        instalarEstiloInterruptor();
        if (!$id(CFG.botaoCabecalho)) {
            const wrap = document.createElement('span');
            wrap.id = CFG.botaoCabecalho;
            const botao = document.createElement('button');
            botao.className = 'rnc-switch';
            botao.type = 'button';
            botao.setAttribute('role', 'switch');
            botao.innerHTML = '<span class="rnc-knob" aria-hidden="true"></span>';
            botao.addEventListener('click', (event) => {
                event.preventDefault();
                event.stopPropagation();
                alternarAutomacao();
            });
            wrap.appendChild(botao);
            titulo.insertAdjacentElement('afterend', wrap);
        }
        atualizarInterruptor();
    }

    // Alinha o botão nativo Pesquisar, o atalho de rolagem e o texto de status.
    // Não recria nem substitui o botão original do APEX: mantém seus eventos nativos.
    function alinharAcoesConsulta(pesquisar) {
        const coluna = pesquisar?.parentElement;
        if (!coluna) return;
        if (!$id(CFG.estiloLinha)) {
            const estilo = document.createElement('style');
            estilo.id = CFG.estiloLinha;
            estilo.textContent = `
                #${CFG.cabecalhoRegiao} .tm-notas-acoes-linha {
                    display: flex !important;
                    flex-flow: row nowrap !important;
                    align-items: center !important;
                    justify-content: flex-start !important;
                    column-gap: 10px !important;
                    width: 100% !important;
                    min-width: 0 !important;
                }
                #${CFG.cabecalhoRegiao} .tm-notas-acoes-linha > #${CFG.pesquisar},
                #${CFG.cabecalhoRegiao} .tm-notas-acoes-linha > #${CFG.botaoRolar} {
                    flex: 0 0 auto !important;
                    margin: 0 !important;
                    white-space: nowrap !important;
                    align-self: center !important;
                }
                #${CFG.cabecalhoRegiao} .tm-notas-acoes-linha > #${CFG.status} {
                    flex: 1 1 auto !important;
                    min-width: 0 !important;
                    margin: 0 !important;
                    overflow: hidden !important;
                    text-overflow: ellipsis !important;
                    white-space: nowrap !important;
                    align-self: center !important;
                }
                @media(max-width:600px) {
                    #${CFG.cabecalhoRegiao} .tm-notas-acoes-linha { column-gap: 6px !important; }
                    #${CFG.cabecalhoRegiao} .tm-notas-acoes-linha > #${CFG.botaoRolar} {
                        padding: 8px 9px !important;
                        font-size: 11px !important;
                    }
                    #${CFG.cabecalhoRegiao} .tm-notas-acoes-linha > #${CFG.status} {
                        font-size: 10px !important;
                    }
                }
            `;
            (document.head || document.documentElement).appendChild(estilo);
        }
        coluna.classList.add('tm-notas-acoes-linha');
        // Reposiciona apenas os elementos criados por este módulo.
        const rolar = $id(CFG.botaoRolar);
        if (rolar && rolar.previousElementSibling !== pesquisar) {
            pesquisar.insertAdjacentElement('afterend', rolar);
        }
        const status = $id(CFG.status);
        if (status && rolar && status.previousElementSibling !== rolar) {
            rolar.insertAdjacentElement('afterend', status);
        }
        if (status) status.title = status.textContent || '';
    }

    function criarBotoes() {
        if (!paginaCerta() || !estaHabilitado()) return;
        const pesquisar = encontrarPesquisar();
        if (!pesquisar) return;

        if (!$id(CFG.botaoRolar)) {
            const botao = document.createElement('button');
            botao.id = CFG.botaoRolar;
            botao.type = 'button';
            botao.textContent = '↓ Ir para Notas Romance';
            botao.className = 't-Button';
            Object.assign(botao.style, {
                display: 'inline-flex',
                alignItems: 'center',
                marginTop: '0',
                padding: '9px 14px',
                background: '#2563eb',
                color: '#fff',
                border: 'none',
                borderRadius: '4px',
                fontWeight: '700',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                boxShadow: '0 2px 5px rgba(0,0,0,.15)'
            });
            botao.addEventListener('mouseenter', () => { botao.style.background = '#1d4ed8'; });
            botao.addEventListener('mouseleave', () => { botao.style.background = '#2563eb'; });
            botao.addEventListener('click', () => {
                if (!rolarParaNotas()) {
                    alert('A seção "Notas Romance" não foi encontrada nesta página.');
                }
            });
            pesquisar.insertAdjacentElement('afterend', botao);
        }

        // O interruptor de automação foi transferido para a faixa de título.
        // O botão auxiliar de rolagem e o status só existem quando está ON; ficam na mesma linha do Pesquisar.
        $id(CFG.botaoAuto)?.remove(); // remove controle antigo, caso exista
        if (!$id(CFG.status) && $id(CFG.botaoRolar)) {
            const linha = document.createElement('span');
            linha.id = CFG.status;
            Object.assign(linha.style, {
                display: 'inline-block', fontSize: '12px',
                lineHeight: '1.4', color: '#475569'
            });
            $id(CFG.botaoRolar).insertAdjacentElement('afterend', linha);
        }
        alinharAcoesConsulta(pesquisar);

    }

    // A lupa verdadeira está na célula URL (Ir P/ Nota), não na coluna de número.
    // Escolhe somente a PRIMEIRA linha que o relatório apresenta, respeitando sua ordem.
    function primeiraLupa(doc = document) {
        const tabela = doc.getElementById(CFG.tabelaNotas) ||
            encontrarNotasRomance(doc)?.querySelector('table.t-Report-report');
        if (!tabela) return null;

        const linhas = [...tabela.querySelectorAll('tbody > tr')];
        for (const linha of linhas) {
            const celula = [...linha.querySelectorAll('td')].find((td) =>
                td.getAttribute('headers') === 'URL');
            if (!celula) continue;
            const link = [...celula.querySelectorAll('a[href]')].find((a) =>
                a.querySelector('img[src*="magnifying_glass"]'));
            // Não pula a primeira linha com uma nota caso a lupa tenha desaparecido.
            return { link: link || null, linha };
        }
        return null;
    }

    // O HTML da página usa href="javascript:window.open('f?p=2001:37:...','_blank')".
    // Abre a mesma URL pela API do Tampermonkey para evitar o bloqueio de pop-up
    // típico de cliques automáticos que acontecem após o carregamento da página.
    function extrairUrlDaLupa(link) {
        if (!link) return null;
        const href = link.getAttribute('href') || '';
        const chamadaWindowOpen = href.match(/window\s*\.\s*open\s*\(\s*(['"])(.*?)\1/i);
        const destino = chamadaWindowOpen ? chamadaWindowOpen[2] : href;
        try {
            const url = new URL(destino, window.location.href);
            if (url.origin !== window.location.origin) return null;
            // Somente notas da própria tela do sistema. Mantém o checksum original.
            if (!/^2001:37:/.test(url.searchParams.get('p') || '')) return null;
            if (!/P37_IDNOTAVENDA/i.test(url.searchParams.get('p') || '')) return null;
            return url.href;
        } catch (_erro) {
            return null;
        }
    }

    function abrirLupa(link) {
        const destino = extrairUrlDaLupa(link);
        if (!destino) return false;
        try {
            // Registra antes de criar a guia, para que o segundo script conheça
            // a Consulta Doc. exata que deve receber a rolagem de retorno.
            const token = registrarGuiaQueAbriuNota(destino);
            let urlAbertura = destino;
            if (token) {
                // O fragmento (#...) não é enviado ao servidor APEX nem altera o
                // checksum original da nota. Serve apenas para identificar a origem.
                const url = new URL(destino, location.href);
                const fragmento = url.hash.replace(/^#/, '');
                url.hash = (fragmento ? fragmento + '&' : '') +
                    'tm_romance_origem_v41=' + encodeURIComponent(token);
                urlAbertura = url.href;
            }
            if (typeof GM_openInTab === 'function') {
                GM_openInTab(urlAbertura, { active: true, insert: true, setParent: true });
            } else {
                // Contingência sem GM_openInTab. O navegador pode bloquear a janela,
                // mas nunca automatiza uma nota aberta sem uma origem confirmada.
                window.open(urlAbertura, '_blank', 'noopener');
            }
            return true;
        } catch (erro) {
            console.warn('[Romance Notas Auto] Falha ao abrir nova guia:', erro);
            return false;
        }
    }

    // APEX submete o filtro e recarrega a página. A pendência continua somente
    // nesta guia (sessionStorage), sem gravar CPFs persistentemente em localStorage.
    async function concluirAposPesquisa() {
        if (processandoRetorno || !estaHabilitado() || existeRetornoAoTopoPendente()) return;
        const pendente = lerPendencia();
        if (!pendente || pendente.fase !== 'pesquisando') return;
        processandoRetorno = true;

        try {
            const atual = somenteDigitos($id(CFG.campoCPF)?.value);
            if (Date.now() - pendente.criadoEm > CFG.tempoPendencia) {
                limparPendencia();
                informarErro('A consulta expirou. Cole o CPF novamente.');
                return;
            }
            if (!atual || atual !== pendente.cpf) {
                limparPendencia();
                informarErro('O CPF retornado é diferente do pesquisado. A abertura foi cancelada.');
                return;
            }

            informar('Consulta carregada. Localizando Notas Romance...');
            let primeira = null;
            const inicio = Date.now();
            while (Date.now() - inicio < CFG.tempoEsperaNotas) {
                if (!estaHabilitado() || existeRetornoAoTopoPendente() ||
                    somenteDigitos($id(CFG.campoCPF)?.value) !== pendente.cpf) {
                    limparPendencia();
                    return;
                }
                if (encontrarNotasRomance()) {
                    primeira = primeiraLupa();
                    if (primeira) break;
                    const tabela = $id(CFG.tabelaNotas);
                    if (tabela && /nenhum dado|nenhuma nota|no data found|nenhum registro/i.test(tabela.textContent)) {
                        break;
                    }
                }
                await esperar(350);
            }

            if (!encontrarNotasRomance()) {
                informarErro('A seção Notas Romance não apareceu após a pesquisa.');
                return;
            }
            // Se o segundo script pediu retorno ao topo, a consulta não deve
            // disparar outra rolagem automática para baixo.
            if (existeRetornoAoTopoPendente()) return;

            // Mantém a sequência visual do botão pedido pelo usuário.
            if ($id(CFG.botaoRolar)) {
                $id(CFG.botaoRolar).click();
            } else {
                rolarParaNotas();
            }

            if (!primeira) {
                informarErro('Nenhuma nota encontrada para este CPF.');
                return;
            }
            if (!primeira.link) {
                informarErro('A primeira nota não possui uma lupa disponível.');
                return;
            }

            informar('Notas Romance localizada. Abrindo a lupa da primeira nota...');
            await esperar(700);

            if (!estaHabilitado() || existeRetornoAoTopoPendente() ||
                somenteDigitos($id(CFG.campoCPF)?.value) !== pendente.cpf) {
                return;
            }
            if (abrirLupa(primeira.link)) {
                informar('✓ Primeira nota aberta em nova guia.', '#166534');
            } else {
                informarErro('Não foi possível abrir a nota automaticamente. Use a lupa manualmente.');
            }
        } finally {
            limparPendencia();
            processandoRetorno = false;
        }
    }

    function associarCampoCPF() {
        const campo = $id(CFG.campoCPF);
        if (!campo || campo.dataset.tmNotasV2Vinculado === '1') return;
        campo.dataset.tmNotasV2Vinculado = '1';

        campo.addEventListener('paste', () => {
            if (!estaHabilitado()) return;
            ++tokenColagem;
            const tokenAtual = tokenColagem;
            // Quando o evento paste dispara, o browser ainda não inseriu o texto.
            setTimeout(() => iniciarPorColagem(campo, tokenAtual), 170);
        });

        campo.addEventListener('input', () => {
            // Interrompe a abertura do resultado anterior ao editar o documento.
            const p = lerPendencia();
            if (p && p.cpf !== somenteDigitos(campo.value)) limparPendencia();
        });
    }

    // INTEGRAÇÃO DIRETA WHATSAPP -> CONSULTA DOC (V3).
    // Evita depender de um evento "paste" sintético: a Ponte preenche o campo,
    // emite este evento DOM e a V4.2 chama a MESMA rotina iniciarPorColagem().
    // A automação só começa quando estiver LIGADA e o CPF for válido.
    function ativarEntradaDiretaWhatsApp() {
        if (integracaoPonteWhatsAppInstalada) return;
        integracaoPonteWhatsAppInstalada = true;
        document.addEventListener('tm-romance-ponte-executar-v3', (evento) => {
            if (!paginaCerta()) return;
            const campo = $id(CFG.campoCPF);
            if (!campo || evento.target !== campo) return;
            const solicitacao = campo.dataset.tmRomancePonteRequest || '';
            if (!solicitacao) return;

            let estado = 'accepted';
            const cpf = somenteDigitos(campo.value);
            if (!estaHabilitado()) {
                estado = 'disabled';
                informarErro('Automação desligada. Ative o botão LIGADA para consultar este CPF.');
            } else if (!cpfPassaDigitosVerificadores(cpf)) {
                estado = 'invalid';
                informarErro('CPF inválido recebido do WhatsApp.');
            } else if (!$id(CFG.tipoCPF)?.checked) {
                estado = 'type';
                informarErro('Selecione o tipo CPF antes de iniciar a consulta.');
            }

            // A confirmação mostra que o script Romance recebeu a chamada.
            // Não confirma sucesso da validação ou emissão de código.
            campo.dataset.tmRomancePonteAck = solicitacao;
            campo.dataset.tmRomancePonteStatus = estado;
            campo.dispatchEvent(new Event('tm-romance-ponte-resposta-v3', { bubbles: true }));
            if (estado !== 'accepted') return;

            const token = ++tokenColagem;
            informar('CPF recebido do WhatsApp. Iniciando validação do sistema...');
            void iniciarPorColagem(campo, token);
        });
    }

    // V5.2 — PEDIDOS DO WHATSAPP: conversa com o script "Romance | Antecipação pelo
    // WhatsApp", que também roda nesta página. Usa mensagens da própria janela, aceitas
    // só deste mesmo endereço. Não toca no campo CPF que você estiver usando.
    const PONTE = 'tm-romance-zap-v6';
    const autorizacoes = new Map();
    const falarComPonte = dados => window.postMessage({ canal: PONTE, de: 'romance', ...dados }, location.origin);
    const informarEstadoPonte = () => falarComPonte({ tipo: 'estado', ligado: estaHabilitado(), versao: '5.2.0' });

    function ativarPedidosWhatsApp() {
        window.addEventListener('message', evento => {
            const m = evento.data;
            if (evento.origin !== location.origin || !m || m.canal !== PONTE || m.de !== 'ponte') return;
            if (m.tipo === 'ola') { informarEstadoPonte(); return; }
            if (m.tipo === 'resposta') { autorizacoes.get(m.id)?.(m.pode === true); return; }
            if (m.tipo !== 'pedido' || typeof m.id !== 'string' || !m.id) return;

            const { id } = m;
            const cpf = somenteDigitos(m.cpf);
            let encerrado = false;
            const zap = {
                id,
                etapa: etapa => { if (!encerrado) falarComPonte({ tipo: 'etapa', id, etapa }); },
                // Sem resposta em 10 s (script do WhatsApp parado ou pedido cancelado): não antecipa.
                async autorizar({ idNota, nome }) {
                    const resposta = new Promise(resolver => autorizacoes.set(id, resolver));
                    falarComPonte({ tipo: 'autorizar', id, idNota, nome });
                    const pode = await Promise.race([
                        resposta, RomanceSegundoPlano.esperar(10000).then(() => false)
                    ]);
                    autorizacoes.delete(id);
                    return pode && estaHabilitado(); // a chave pode ter sido desligada em outra guia
                },
                fim(dados) {
                    if (encerrado) return;
                    encerrado = true;
                    falarComPonte({ tipo: 'fim', id, ...dados });
                }
            };
            if (!estaHabilitado()) zap.fim({ ok: false, motivo: 'A chave da Consulta Doc. está desligada.' });
            else if (!cpfPassaDigitosVerificadores(cpf)) zap.fim({ ok: false, motivo: 'CPF inválido.' });
            else {
                RomanceSegundoPlano.enfileirar({
                    cpf, valor: cpf, zap, informar: texto => informar(texto || textoInicial())
                });
            }
        });
        informarEstadoPonte();
    }

    // INTEGRAÇÃO COM OUTRO USERSCRIPT: "Romance - Botão Colar CPF".
    // O botão #tm-btn-colar-cpf pode usar navigator.clipboard.readText() e apenas
    // atribuir campo.value, SEM disparar eventos nativos "paste" ou "input".
    // Por isso monitoramos o valor real do campo APÓS o clique no botão.
    // Não lemos a área de transferência e não alteramos o código do outro script.
    function ativarDeteccaoBotaoColar() {
        if (integracaoBotaoInstalada) return;
        integracaoBotaoInstalada = true;

        // Delegação: funciona mesmo se o botão for criado depois pelo Tampermonkey.
        document.addEventListener('click', (evento) => {
            const alvo = evento.target;
            if (!(alvo instanceof Element)) return;
            const botao = alvo.closest('#' + CFG.botaoColarCPF);
            if (!botao || !paginaCerta() || !estaHabilitado()) return;

            const campo = $id(CFG.campoCPF);
            if (!campo) return;
            const cpfAnterior = somenteDigitos(campo.value);
            const token = ++tokenColagem;
            informar('Botão Colar CPF acionado. Aguardando o preenchimento...');
            void acompanharColagemPeloBotao(campo, cpfAnterior, token);
        }, true);
    }

    async function acompanharColagemPeloBotao(campo, cpfAnterior, token) {
        let houveEventoNoCampo = false;
        const marcarEvento = () => { houveEventoNoCampo = true; };
        campo.addEventListener('input', marcarEvento);
        campo.addEventListener('change', marcarEvento);
        let ultimoValor = null;
        let desde = 0;
        const prazo = Date.now() + CFG.tempoEsperaColagemBotao;

        try {
            while (Date.now() < prazo) {
                if (token !== tokenColagem || !estaHabilitado() || !campo.isConnected) return;
                const cpfAtual = somenteDigitos(campo.value);
                const foiPreenchido = cpfAtual !== cpfAnterior || houveEventoNoCampo;

                // Só inicia depois que o CPF estiver completo e estável, inclusive
                // quando o botão insere os caracteres em mais de uma etapa.
                if (foiPreenchido && cpfAtual.length === 11) {
                    if (cpfAtual !== ultimoValor) {
                        ultimoValor = cpfAtual;
                        desde = Date.now();
                    } else if (Date.now() - desde >= 240) {
                        // Alguns botões só atribuem .value; reproduz os eventos
                        // normais do campo para a página APEX perceber a mudança.
                        if (!houveEventoNoCampo) {
                            campo.dispatchEvent(new Event('input', { bubbles: true }));
                            campo.dispatchEvent(new Event('change', { bubbles: true }));
                        }
                        await iniciarPorColagem(campo, token);
                        return;
                    }
                } else {
                    ultimoValor = null;
                }
                await esperar(110);
            }
            if (token === tokenColagem) {
                informarErro('O botão Colar não preencheu um novo CPF completo. ' +
                    'Confira se o navegador permitiu o acesso à área de transferência.');
            }
        } finally {
            campo.removeEventListener('input', marcarEvento);
            campo.removeEventListener('change', marcarEvento);
        }
    }

    async function iniciarPorColagem(campo, token) {
        if (!paginaCerta() || !estaHabilitado() || token !== tokenColagem) return;
        const cpf = somenteDigitos(campo.value);

        if (!$id(CFG.tipoCPF)?.checked) {
            informarErro('Selecione o tipo de documento CPF para usar a automação.');
            return;
        }
        if (!cpfPassaDigitosVerificadores(cpf)) {
            informarErro('CPF incompleto ou inválido. Nenhuma pesquisa foi iniciada.');
            return;
        }
        // V5.0 — daqui em diante tudo acontece fora da tela, sem recarregar a página.
        if (RomanceSegundoPlano.ligado()) {
            RomanceSegundoPlano.enfileirar({
                cpf, valor: campo.value, informar: texto => informar(texto || textoInicial())
            });
            return;
        }
        if (bloqueioNovaColagem && ultimoAutoCpf === cpf) return;
        limparPendencia();
        informar('CPF preenchido. Aguardando validação do sistema...');

        const campoValido = $id(CFG.cpfValido);
        if (!campoValido) {
            informarErro('Campo de validação do sistema não localizado.');
            return;
        }
        campoValido.value = ''; // Impede aproveitar o "S" de um CPF anterior.

        // O input tem onBlur="validadocumento()" no HTML original.
        // Dispara a validação OFICIAL do sistema, sem sobrescrever sua função.
        try {
            if (document.activeElement === campo) {
                campo.blur(); // Aciona onBlur e também change do Oracle APEX.
            } else {
                campo.dispatchEvent(new Event('blur'));
            }
        } catch (erro) {
            console.warn('[Romance Notas Auto] Erro na validação do CPF:', erro);
            informarErro('Não foi possível validar o CPF pelo sistema.');
            return;
        }

        const inicio = Date.now();
        while (Date.now() - inicio < 8500) {
            if (token !== tokenColagem || !estaHabilitado()) return;
            if (somenteDigitos(campo.value) !== cpf) {
                informar('CPF alterado durante a validação; automação cancelada.');
                return;
            }
            if (campoValido.value === 'N') {
                informarErro('O sistema informou que o CPF é inválido.');
                return;
            }
            if (campoValido.value === 'S') break;
            await esperar(150);
        }

        if (campoValido.value !== 'S') {
            informarErro('O sistema não confirmou a validade do CPF. Pesquisa não iniciada.');
            return;
        }
        if (token !== tokenColagem || !estaHabilitado()) return;

        // Pequena margem para os handlers change/blur da aplicação concluírem.
        await esperar(350);
        if (token !== tokenColagem || !estaHabilitado() || somenteDigitos(campo.value) !== cpf) return;

        const pesquisar = encontrarPesquisar();
        if (!pesquisar || pesquisar.disabled) {
            informarErro('O botão Pesquisar não está disponível.');
            return;
        }
        if (!guardarPendencia({ cpf, fase: 'pesquisando', criadoEm: Date.now() })) {
            informarErro('O navegador bloqueou a continuidade da automação após recarregar.');
            return;
        }

        bloqueioNovaColagem = true;
        ultimoAutoCpf = cpf;
        informar('✓ CPF válido. Clicando em Pesquisar...', '#166534');
        try {
            pesquisar.click(); // Usa as ações dinâmicas originais do Oracle APEX.
        } catch (erro) {
            limparPendencia();
            bloqueioNovaColagem = false;
            informarErro('Falha ao clicar em Pesquisar.');
            console.error('[Romance Notas Auto]', erro);
            return;
        }

        // Evita deixar uma pendência falsa quando uma submissão não redirecionar.
        setTimeout(() => {
            const p = lerPendencia();
            if (p && p.cpf === cpf && p.fase === 'pesquisando') {
                limparPendencia();
                bloqueioNovaColagem = false;
                informarErro('A pesquisa não concluiu a navegação. Tente novamente.');
            }
        }, 45000);
    }

    // Empresta ao segundo plano as mesmas regras usadas na tela.
    RomanceSegundoPlano.registrar({
        CFG, encontrarPesquisar, encontrarNotasRomance, primeiraLupa,
        extrairUrlDaLupa, extrairIdNotaDaUrl, guardarPendencia, limparPendencia
    });

    function textoInicial() {
        return RomanceSegundoPlano.ligado()
            ? 'Cole o CPF: o processo roda em segundo plano.'
            : 'Use Ctrl+V ou o botão Colar CPF: pesquisar → Notas Romance → primeira lupa.';
    }

    let observerInstalado = false;
    let retornoAgendado = false;

    function ativarAutomacao() {
        if (!paginaCerta() || !estaHabilitado()) return;
        criarBotoes();
        associarCampoCPF();
        ativarDeteccaoBotaoColar();
        ativarEntradaDiretaWhatsApp();
        if (RomanceSegundoPlano.ligado()) limparPendencia();
        if (lerPendencia()) {
            if (!retornoAgendado) {
                retornoAgendado = true;
                setTimeout(() => {
                    retornoAgendado = false;
                    if (estaHabilitado()) void concluirAposPesquisa();
                }, 550);
            }
        } else {
            informar(textoInicial());
        }
    }

    function iniciar() {
        if (RomanceSegundoPlano.ehTrabalhador || !paginaCerta()) return;
        idDaGuiaConsulta();
        // O menu só existe se o Script Mestre conceder esta permissão.
        if (typeof GM_registerMenuCommand === 'function') {
            GM_registerMenuCommand('👻 Ligar/desligar segundo plano', () => {
                const ligou = RomanceSegundoPlano.alternar();
                informar(textoInicial());
                alert(ligou
                    ? 'Segundo plano LIGADO: só aparecem a confirmação e o aviso final.'
                    : 'Segundo plano DESLIGADO: volta a pesquisar e abrir a nota na tela.');
            });
        }
        // Apenas a guia de origem interrompe uma eventual rolagem automática.
        window.addEventListener('storage', evento => {
            if (evento.key === CFG.preferencia) informarEstadoPonte(); // chave mudada em outra guia
            if (evento.key === RETORNO.aviso && existeRetornoAoTopoPendente()) {
                ++tokenColagem;
                limparPendencia();
            }
        });
        criarInterruptorCabecalho();
        // OFF significa que só o interruptor permanece: a página funciona normalmente.
        if (estaHabilitado()) ativarAutomacao();
        else desligarAutomacao();
        ativarPedidosWhatsApp();

        if (!observerInstalado) {
            observerInstalado = true;
            let agendado = false;
            const observer = new MutationObserver(() => {
                if (agendado) return;
                const faltaInterruptor = !$id(CFG.botaoCabecalho);
                const ligado = estaHabilitado();
                const faltaControles = ligado && (!$id(CFG.botaoRolar) || !$id(CFG.status) ||
                    $id(CFG.campoCPF)?.dataset.tmNotasV2Vinculado !== '1');
                if (!faltaInterruptor && !faltaControles) return;
                agendado = true;
                setTimeout(() => {
                    agendado = false;
                    if (!paginaCerta()) return;
                    criarInterruptorCabecalho();
                    if (estaHabilitado()) {
                        criarBotoes();
                        associarCampoCPF();
                    }
                }, 130);
            });
            observer.observe(document.body, { childList: true, subtree: true });
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', iniciar, { once: true });
    } else {
        iniciar();
    }

})();

// ======== ANTECIPAÇÃO / CÓPIA / FECHAMENTO — V3.6 + V4.0 ========
(function () {
    'use strict';

    const IDS = {
        codigoDisplay: 'P37_COD_LIBERACAO_DISPLAY',
        codigoHidden: 'P37_COD_LIBERACAO',
        clienteDisplay: 'P37_IDVENDEDORA_DISPLAY',
        idNota: 'P37_IDNOTAVENDA'
    };

    const AUTOMACAO_KEY = 'tm_romance_adiantar_e_copiar_v1';
    const AUTOMACAO_VALIDADE_MS = 2 * 60 * 1000; // 2 minutos
    const SCROLL_CONSULTA_KEY = 'tm_romance_scroll_top_consulta_doc_v1';
    const SCROLL_CONSULTA_VALIDADE_MS = 45 * 1000; // tempo para o retorno da guia
    const ID_GUIA_CONSULTA_KEY = 'tm_romance_consulta_tab_id_v2';
    const DESTINOS_CONSULTA_KEY = 'tm_romance_consulta_destinos_v2';
    const DESTINOS_VALIDADE_MS = 3 * 60 * 1000;

    // Muda a cada carregamento REAL da página. Isso impede que a etapa final
    // seja disparada ainda na página antiga antes do reload acontecer.
    const PAGE_TOKEN = `${Date.now()}_${Math.random().toString(36).slice(2)}`;

    let processamentoPosReloadAgendado = false;

// V4.1 — Confirmação central e autorização pela origem.
// Só oferece antecipação para notas abertas pela própria Consulta Doc. do script;
// mantém os campos e o botão "Automatizar" manual sem modificações.
const AUTO_COND_KEY = 'tm_romance_antecipacao_condicional_v4'; // mantém trava da V4.0
const AUTO_COND_EXPIRA_MS = 10 * 60 * 1000;
const ORIGEM_ABERTURA_FRAGMENTO = 'tm_romance_origem_v41';
const CONFIRMACAO_ID = 'tm-romance-confirmacao-antecipar-v41';
let verificacaoCondicionalIniciada = false;

function notaVeioDaConsultaDoc() {
    const idNota = obterIdNota();
    if (!idNota) return false;

    let token = '';
    try {
        const fragmento = location.hash.replace(/^#/, '');
        token = new URLSearchParams(fragmento).get(ORIGEM_ABERTURA_FRAGMENTO) || '';
    } catch (_erro) { return false; }
    if (!token) return false;

    try {
        const agora = Date.now();
        const salvo = JSON.parse(localStorage.getItem(DESTINOS_CONSULTA_KEY) || '[]');
        const rotas = Array.isArray(salvo) ? salvo : [];
        const origemValida = rotas.some(r => r &&
            r.idNota === idNota && r.token === token && r.guia &&
            Number(r.criadoEm) <= agora &&
            (agora - Number(r.criadoEm)) <= DESTINOS_VALIDADE_MS);
        if (!origemValida) return false;

        // Consome a marca do URL logo após reconhecer a origem. Dessa forma,
        // atualizar a guia ou reabri-la não mostra o aviso repetidamente.
        try {
            const url = new URL(location.href);
            const fragmentoAtual = url.hash.replace(/^#/, '');
            const partes = fragmentoAtual.split('&').filter(Boolean);
            url.hash = partes.filter(parte =>
                parte.split('=')[0] !== ORIGEM_ABERTURA_FRAGMENTO).join('&');
            history.replaceState(history.state, '', url.href);
        } catch (erro) {
            console.warn('[Romance Unificado] Não foi possível limpar a marca da URL:', erro);
        }
        return true;
    } catch (erro) {
        console.warn('[Romance Unificado] Não foi possível conferir a origem:', erro);
        return false;
    }
}

// V4.4 — Confirmação por voz (Web Speech API: Chrome / Edge).
// V4.5 — As palavras de voz são configuráveis (padrão: "gerar" = Enter,
// "cancelar" = Esc). Troque pelo botão "✏️ Trocar palavras de voz" no
// próprio modal ou pelo menu do Tampermonkey, sem editar o código.
const VOZ_PREF_KEY = 'tm_romance_confirmacao_voz_v1';
const VOZ_PALAVRAS_KEY = 'tm_romance_voz_palavras_v1';
const VOZ_PADRAO = Object.freeze({
    confirmar: 'gerar, gera, gere',
    cancelar: 'cancelar, cancela, cancele'
});

function obterConstrutorVoz() {
    const janelas = [window];
    if (typeof unsafeWindow !== 'undefined' && unsafeWindow) janelas.push(unsafeWindow);
    for (const w of janelas) {
        const C = w.SpeechRecognition || w.webkitSpeechRecognition;
        if (typeof C === 'function') return C;
    }
    return null;
}

function vozHabilitada() {
    try { return localStorage.getItem(VOZ_PREF_KEY) === '1'; } catch (_erro) { return false; }
}

function guardarPreferenciaVoz(ligado) {
    try { localStorage.setItem(VOZ_PREF_KEY, ligado ? '1' : '0'); } catch (_erro) { /* ok */ }
}

function normalizarFala(texto) {
    return String(texto || '')
        .normalize('NFD').replace(/[̀-ͯ]/g, '')
        .toLowerCase().replace(/[^a-z\s]/g, ' ')
        .replace(/\s+/g, ' ').trim();
}

function listaPalavrasVoz(texto) {
    return String(texto || '').split(',').map(normalizarFala).filter(Boolean);
}

function lerPalavrasVoz() {
    let salvo = {};
    try { salvo = JSON.parse(localStorage.getItem(VOZ_PALAVRAS_KEY) || '{}') || {}; } catch (_erro) { salvo = {}; }
    const valido = v => typeof v === 'string' && listaPalavrasVoz(v).length > 0;
    return {
        confirmar: valido(salvo.confirmar) ? salvo.confirmar : VOZ_PADRAO.confirmar,
        cancelar: valido(salvo.cancelar) ? salvo.cancelar : VOZ_PADRAO.cancelar
    };
}

function primeiraPalavraVoz(texto) {
    return listaPalavrasVoz(texto)[0] || '';
}

function editarPalavrasVoz() {
    const atual = lerPalavrasVoz();
    const novaConf = prompt(
        'Palavra(s) de voz para CONFIRMAR (Sim, automatizar).\n' +
        'Separe variações por vírgula. Deixe vazio para voltar ao padrão.\n' +
        'Padrão: ' + VOZ_PADRAO.confirmar, atual.confirmar);
    if (novaConf === null) return false;
    const novaCanc = prompt(
        'Palavra(s) de voz para CANCELAR (Não, manter a nota).\n' +
        'Separe variações por vírgula. Deixe vazio para voltar ao padrão.\n' +
        'Padrão: ' + VOZ_PADRAO.cancelar, atual.cancelar);
    if (novaCanc === null) return false;

    const conf = novaConf.trim() || VOZ_PADRAO.confirmar;
    const canc = novaCanc.trim() || VOZ_PADRAO.cancelar;
    const lc = listaPalavrasVoz(conf);
    const lx = listaPalavrasVoz(canc);

    if (!lc.length || !lx.length) {
        alert('Use letras nas palavras de voz. Nada foi alterado.');
        return false;
    }
    if (lc.some(c => lx.includes(c))) {
        alert('A mesma palavra não pode confirmar e cancelar. Nada foi alterado.');
        return false;
    }
    if (lc.some(c => /(^| )(nao|num)( |$)/.test(c))) {
        alert('A palavra de confirmar não pode conter "não". Nada foi alterado.');
        return false;
    }
    try {
        localStorage.setItem(VOZ_PALAVRAS_KEY, JSON.stringify({ confirmar: conf, cancelar: canc }));
    } catch (_erro) {
        alert('O navegador não permitiu salvar a configuração.');
        return false;
    }
    alert(`Pronto! Diga "${lc[0]}" para confirmar e "${lx[0]}" para cancelar.`);
    return true;
}

if (typeof GM_registerMenuCommand === 'function') {
    GM_registerMenuCommand('🎤 Trocar palavras do comando de voz', () => { editarPalavrasVoz(); });
}

// Retorna 'confirmar', 'cancelar' ou null. Frases ambíguas ou com negação
// ("não gerar", "gerar... cancelar") nunca confirmam.
function interpretarComandoVoz(texto) {
    const t = ` ${normalizarFala(texto)} `;
    const palavras = lerPalavrasVoz();
    const contem = lista => lista.some(p => t.includes(` ${p} `));
    const confirmar = contem(listaPalavrasVoz(palavras.confirmar));
    const cancelar = contem(listaPalavrasVoz(palavras.cancelar));
    const negacao = /\s(nao|num)\s/.test(t);
    if (cancelar && !confirmar) return 'cancelar';
    if (confirmar && !cancelar && !negacao) return 'confirmar';
    return null;
}

// Liga o microfone e chama aoComando('confirmar' | 'cancelar').
// Devolve uma função que desliga o microfone.
function iniciarEscutaVoz({ aoComando, aoStatus }) {
    const Construtor = obterConstrutorVoz();
    if (!Construtor) {
        aoStatus('Este navegador não suporta reconhecimento de voz (use Chrome ou Edge).', 'erro');
        return () => {};
    }

    let ativo = true;
    let rec = null;
    let timerReinicio = null;
    let iniciadoEm = 0;
    let finsRapidosSeguidos = 0;

    function encerrar(mensagem) {
        ativo = false;
        clearTimeout(timerReinicio);
        if (mensagem) aoStatus(mensagem, 'erro');
    }

    function iniciar() {
        if (!ativo) return;
        rec = new Construtor();
        rec.lang = 'pt-BR';
        rec.continuous = true;
        rec.interimResults = true;
        rec.maxAlternatives = 1;

        rec.onstart = () => {
            iniciadoEm = Date.now();
            const pv = lerPalavrasVoz();
            aoStatus(`🎤 Ouvindo… diga "${primeiraPalavraVoz(pv.confirmar)}" ou "${primeiraPalavraVoz(pv.cancelar)}".`, 'ouvindo');
        };

        rec.onresult = evento => {
            if (!ativo) return;
            finsRapidosSeguidos = 0;
            for (let i = evento.resultIndex; i < evento.results.length; i++) {
                const resultado = evento.results[i];
                const texto = (resultado[0] && resultado[0].transcript || '').trim();
                if (!texto) continue;
                aoStatus(`🎤 Ouvi: "${texto}"`, 'ouvindo');
                const comando = interpretarComandoVoz(texto);
                // Cancelar é seguro: aceita já no resultado parcial (mais rápido).
                // Confirmar dispara uma ação: só aceita o resultado FINAL da frase.
                if (comando === 'cancelar' ||
                    (comando === 'confirmar' && resultado.isFinal)) {
                    encerrar();
                    try { rec.abort(); } catch (_erro) { /* ok */ }
                    aoComando(comando);
                    return;
                }
            }
        };

        rec.onerror = evento => {
            const erro = evento && evento.error;
            if (erro === 'not-allowed' || erro === 'service-not-allowed') {
                encerrar('Microfone bloqueado. Libere o microfone para este site (ícone ao lado do endereço) e abra o modal de novo.');
            } else if (erro === 'audio-capture') {
                encerrar('Nenhum microfone encontrado.');
            } else if (erro === 'network') {
                aoStatus('Falha de rede no reconhecimento de voz. Tentando novamente…', 'erro');
            }
            // 'no-speech' e 'aborted' são normais: o onend reinicia a escuta.
        };

        rec.onend = () => {
            if (!ativo) return;
            // Evita loop se o serviço de voz encerrar logo após iniciar.
            finsRapidosSeguidos = (Date.now() - iniciadoEm) < 1500 ? finsRapidosSeguidos + 1 : 0;
            if (finsRapidosSeguidos >= 5) {
                encerrar('O reconhecimento de voz parou de responder. Use Enter / Esc ou os botões.');
                return;
            }
            timerReinicio = setTimeout(iniciar, 250);
        };

        try {
            rec.start();
        } catch (erro) {
            console.warn('[Romance Unificado] Falha ao iniciar reconhecimento de voz:', erro);
            encerrar('Não foi possível ligar o microfone.');
        }
    }

    iniciar();
    return () => {
        encerrar();
        if (rec) {
            rec.onend = null;
            try { rec.abort(); } catch (_erro) { /* ok */ }
        }
    };
}

// Sem window.confirm(): um modal dentro do próprio site, com botões explícitos.
// Teclado: Enter = SIM (automatizar) e Esc = NÃO (manter a nota).
// Voz (opcional): palavra de confirmar = SIM e palavra de cancelar = NÃO.
// Nunca executa automaticamente por timeout.
// V5.0 — opcoes.segundoPlano: a pergunta surge na Consulta Doc. enquanto você
// pode estar digitando; por isso ignora o teclado no primeiro instante.
function solicitarConfirmacaoAntecipacao(idNota, opcoes = {}) {
    return new Promise(resolve => {
        if (document.getElementById(CONFIRMACAO_ID) || !document.body) {
            resolve(false);
            return;
        }

        const abertoEm = Date.now();
        const tecladoCedoDemais = () => opcoes.segundoPlano && Date.now() - abertoEm < 800;
        const anterior = document.activeElement;
        const fundo = document.createElement('div');
        fundo.id = CONFIRMACAO_ID;
        fundo.setAttribute('role', 'presentation');
        Object.assign(fundo.style, {
            position: 'fixed', inset: '0', zIndex: '2147483646',
            background: 'rgba(15, 23, 42, .65)', display: 'flex',
            alignItems: 'center', justifyContent: 'center', padding: '20px',
            boxSizing: 'border-box', fontFamily: 'Segoe UI, Arial, sans-serif'
        });

        const painel = document.createElement('section');
        painel.setAttribute('role', 'dialog');
        painel.setAttribute('aria-modal', 'true');
        painel.setAttribute('aria-labelledby', 'tm-romance-confirmacao-titulo');
        Object.assign(painel.style, {
            width: '100%', maxWidth: '455px', boxSizing: 'border-box',
            padding: '28px', borderRadius: '17px', background: '#fff',
            color: '#172033', textAlign: 'center',
            boxShadow: '0 22px 65px rgba(0,0,0,.35)'
        });

        const icone = document.createElement('div');
        icone.textContent = '?';
        Object.assign(icone.style, {
            background: '#eff6ff', color: '#1d4ed8', margin: '0 auto 13px',
            borderRadius: '50%', width: '54px', height: '54px',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: '32px', fontWeight: '700'
        });

        const titulo = document.createElement('h2');
        titulo.id = 'tm-romance-confirmacao-titulo';
        titulo.textContent = 'Confirmar automatização da nota?';
        Object.assign(titulo.style, {
            margin: '0 0 12px', fontSize: '20px', lineHeight: '1.3',
            fontWeight: '750', color: '#111827'
        });

        const descricao = document.createElement('p');
        descricao.textContent = 'Situação: Aguardando Acerto. Distribuidor Atende.: sem representante selecionado.';
        Object.assign(descricao.style, {
            fontSize: '14px', lineHeight: '1.5', margin: '0 0 10px', color: '#475569'
        });

        const detalhe = document.createElement('p');
        detalhe.textContent = opcoes.segundoPlano
            ? `Nota ${idNota}${opcoes.nome ? ' — ' + opcoes.nome : ''}. Ao confirmar, a cobrança será antecipada em segundo plano e o nome e o código do cliente serão copiados.`
            : `Nota ${idNota} — ao confirmar, o script irá antecipar a cobrança, copiar o nome e código após o recarregamento e fechar esta guia.`;
        Object.assign(detalhe.style, {
            fontSize: '13px', lineHeight: '1.5', margin: '0 0 22px', color: '#64748b'
        });

        const acoes = document.createElement('div');
        Object.assign(acoes.style, {
            display: 'flex', gap: '10px', justifyContent: 'center', flexWrap: 'wrap'
        });

        const nao = document.createElement('button');
        nao.type = 'button';
        nao.textContent = 'Não, manter a nota (Esc)';
        Object.assign(nao.style, {
            flex: '1 1 160px', padding: '12px 14px', border: '1px solid #cbd5e1',
            borderRadius: '9px', background: '#f8fafc', color: '#334155',
            font: '600 14px Segoe UI, Arial, sans-serif', cursor: 'pointer'
        });

        const sim = document.createElement('button');
        sim.type = 'button';
        sim.textContent = 'Sim, automatizar (Enter)';
        Object.assign(sim.style, {
            flex: '1 1 160px', padding: '12px 14px', border: '1px solid #1d4ed8',
            borderRadius: '9px', background: '#2563eb', color: '#fff',
            font: '700 14px Segoe UI, Arial, sans-serif', cursor: 'pointer'
        });

        // ---- Confirmação por voz ----
        const vozArea = document.createElement('div');
        Object.assign(vozArea.style, {
            marginTop: '16px', display: 'flex', flexDirection: 'column',
            alignItems: 'center', gap: '6px'
        });

        const vozBotao = document.createElement('button');
        vozBotao.type = 'button';
        vozBotao.tabIndex = -1; // fora do ciclo de Tab entre Sim/Não
        Object.assign(vozBotao.style, {
            padding: '7px 12px', borderRadius: '999px', cursor: 'pointer',
            font: '600 12px Segoe UI, Arial, sans-serif'
        });

        const vozStatus = document.createElement('div');
        vozStatus.setAttribute('aria-live', 'polite');
        Object.assign(vozStatus.style, {
            fontSize: '12px', lineHeight: '1.4', minHeight: '17px', color: '#64748b'
        });

        let pararVoz = null;
        let encerrado = false;
        const vozSuportada = !!obterConstrutorVoz();

        function atualizarBotaoVoz() {
            const ligado = vozSuportada && vozHabilitada();
            vozBotao.disabled = !vozSuportada;
            vozBotao.textContent = !vozSuportada
                ? '🎙️ Voz indisponível neste navegador'
                : (ligado ? '🎤 Confirmação por voz: LIGADA' : '🎙️ Confirmação por voz: desligada');
            Object.assign(vozBotao.style, ligado
                ? { border: '1px solid #16a34a', background: '#dcfce7', color: '#166534' }
                : { border: '1px solid #cbd5e1', background: '#f8fafc', color: '#475569' });
            if (!vozSuportada) vozBotao.style.cursor = 'not-allowed';
        }

        function ligarVoz() {
            if (pararVoz || encerrado) return;
            pararVoz = iniciarEscutaVoz({
                aoComando: comando => decidir(comando === 'confirmar'),
                aoStatus: (mensagem, tipo) => {
                    if (encerrado) return;
                    vozStatus.textContent = mensagem;
                    vozStatus.style.color = tipo === 'erro' ? '#b91c1c' : '#166534';
                }
            });
        }

        function desligarVoz() {
            if (pararVoz) {
                try { pararVoz(); } catch (_erro) { /* ok */ }
                pararVoz = null;
            }
            vozStatus.textContent = '';
        }

        vozBotao.addEventListener('click', () => {
            if (!vozSuportada) return;
            const novo = !vozHabilitada();
            guardarPreferenciaVoz(novo);
            atualizarBotaoVoz();
            if (novo) ligarVoz(); else desligarVoz();
            sim.focus({ preventScroll: true });
        });

        // Botão para trocar as palavras de voz sem editar o código.
        const vozEditar = document.createElement('button');
        vozEditar.type = 'button';
        vozEditar.tabIndex = -1; // fora do ciclo de Tab entre Sim/Não
        vozEditar.textContent = '✏️ Trocar palavras de voz';
        Object.assign(vozEditar.style, {
            padding: '4px 10px', borderRadius: '999px', cursor: 'pointer',
            border: '1px dashed #cbd5e1', background: 'transparent', color: '#64748b',
            font: '600 11px Segoe UI, Arial, sans-serif'
        });
        vozEditar.addEventListener('click', () => {
            const estavaOuvindo = !!pararVoz;
            desligarVoz();                 // pausa o microfone enquanto edita
            editarPalavrasVoz();
            if (estavaOuvindo && !encerrado) ligarVoz();
            sim.focus({ preventScroll: true });
        });

        atualizarBotaoVoz();
        vozArea.append(vozBotao, vozEditar, vozStatus);

        function decidir(aceitou) {
            if (encerrado) return;
            encerrado = true;
            desligarVoz();
            document.removeEventListener('keydown', lidarTeclado, true);
            fundo.remove();
            if (anterior && anterior.isConnected && typeof anterior.focus === 'function') {
                try { anterior.focus({ preventScroll: true }); } catch (_erro) { /* ok */ }
            }
            resolve(aceitou);
        }
        function lidarTeclado(evento) {
            if (evento.key === 'Escape') {
                evento.preventDefault();
                evento.stopPropagation();
                decidir(false);
            } else if (evento.key === 'Enter') {
                // Enter (inclusive o do teclado numérico) confirma "Sim".
                // Ignora tecla segurada e composição de texto para evitar
                // confirmação acidental.
                evento.preventDefault();
                evento.stopPropagation();
                if (evento.repeat || evento.isComposing || tecladoCedoDemais()) return;
                decidir(true);
            } else if (evento.key === 'Tab') {
                // Mantém o foco circulando apenas entre os dois botões.
                if (evento.shiftKey && document.activeElement === nao) {
                    evento.preventDefault(); sim.focus();
                } else if (!evento.shiftKey && document.activeElement === sim) {
                    evento.preventDefault(); nao.focus();
                }
            }
        }
        nao.addEventListener('click', () => decidir(false));
        sim.addEventListener('click', evento => {
            // detail 0 = acionado pelo teclado (barra de espaço).
            if (evento.detail === 0 && tecladoCedoDemais()) return;
            decidir(true);
        });
        acoes.append(nao, sim);
        painel.append(icone, titulo, descricao, detalhe, acoes, vozArea);
        fundo.appendChild(painel);
        document.body.appendChild(fundo);
        document.addEventListener('keydown', lidarTeclado, true);
        sim.focus({ preventScroll: true });
        if (vozSuportada && vozHabilitada()) ligarVoz();
    });
}

function paginaCadastroNota() {
    return document.getElementById('pFlowStepId')?.value === '37' &&
           !!document.getElementById(IDS.idNota);
}

function situacaoERepresentantePermitemAutomatizar(doc = document) {
    const situacao = doc.getElementById('P37_IDSITUACAONOTAVENDA');
    const representante = doc.getElementById('P37_IDREPRESENTANTEATENDE');
    if (situacao?.tagName !== 'SELECT' || representante?.tagName !== 'SELECT') return false;

    // Usa o texto da opção realmente selecionada. Não infere só pelo
    // número interno de situação, que pode mudar no servidor.
    const situacaoAtual = normalizarTexto(
        situacao.selectedOptions?.[0]?.textContent || ''
    );
    const representanteAtual = normalizarTexto(
        representante.selectedOptions?.[0]?.textContent || ''
    );
    return situacaoAtual === 'aguardando acerto' &&
           representante.value === '' &&
           representanteAtual.includes('selecione o representante');
}

function jaTentouAntecipacaoCondicional(idNota) {
    try {
        const salvo = JSON.parse(sessionStorage.getItem(AUTO_COND_KEY) || 'null');
        return !!(salvo && salvo.idNota === idNota &&
            Number.isFinite(salvo.em) &&
            (Date.now() - salvo.em) >= 0 &&
            (Date.now() - salvo.em) < AUTO_COND_EXPIRA_MS);
    } catch (_erro) { return false; }
}

function registrarTentativaCondicional(idNota, decisao = 'aceita') {
    try {
        sessionStorage.setItem(AUTO_COND_KEY, JSON.stringify({
            idNota, em: Date.now(), decisao
        }));
    } catch (_erro) { /* A checagem continua travada em memória nesta página. */ }
}

// É uma checagem de ENTRADA na nota. Não acompanha edições manuais posteriores
// dos dois selects para não adiantar uma nota inesperadamente durante edição.
function iniciarVerificacaoCondicional() {
    if (verificacaoCondicionalIniciada || !paginaCadastroNota()) return;
    verificacaoCondicionalIniciada = true;

    // PONTO CENTRAL DA V4.1: nota aberta manualmente, por outra página ou após
    // F5 não recebe proposta de antecipação, mesmo com as duas condições válidas.
    if (!notaVeioDaConsultaDoc()) return;

    const executarUmaVez = async () => {
        // Aguarda o carregamento completo do APEX antes de ler os dois campos.
        if (document.readyState !== 'complete') {
            await new Promise(resolve =>
                window.addEventListener('load', resolve, { once: true })
            );
        }
        await new Promise(resolve => setTimeout(resolve, 650));

        // Aguarda brevemente por componentes que o APEX possa montar tarde.
        const prazo = Date.now() + 12000;
        while (Date.now() < prazo && paginaCadastroNota()) {
            const situacao = document.getElementById('P37_IDSITUACAONOTAVENDA');
            const representante = document.getElementById('P37_IDREPRESENTANTEATENDE');
            const botao = document.getElementById('btnAutomatizarAdiantar');
            if (situacao && representante && botao) break;
            await new Promise(resolve => setTimeout(resolve, 250));
        }

        if (!paginaCadastroNota() || !situacaoERepresentantePermitemAutomatizar()) {
            // Sem ambas as condições: mantém o botão para utilização manual.
            return;
        }

        const idNota = obterIdNota();
        if (!idNota || jaTentouAntecipacaoCondicional(idNota)) return;

        // Se já começou a antecipação (manualmente ou nesta automação),
        // não dispara de novo, sobretudo no reload após a operação.
        if (lerEstadoAutomacao() || processamentoPosReloadAgendado) return;

        const botao = document.getElementById('btnAutomatizarAdiantar');
        if (!botao || botao.disabled) return;

        // Confirma que a própria página disponibiliza a ação de antecipação;
        // sem ela, não registra tentativa nem envia formulário indevido.
        const pagina = obterJanelaPagina();
        const temAcao = !!localizarBotaoAdiantarCobranca() ||
            typeof pagina.confirmaantecipacao === 'function';
        if (!temAcao) {
            console.warn('[Romance Unificado] A ação de antecipação não está disponível.');
            return;
        }

        // A ação exige confirmação EXPLÍCITA; "Não" não antecipa nem copia,
        // não fecha a página e não apresenta o modal novamente neste ciclo.
        const aceitou = await solicitarConfirmacaoAntecipacao(idNota);
        if (!aceitou) {
            registrarTentativaCondicional(idNota, 'recusada');
            console.info('[Romance Unificado] Antecipação recusada pelo usuário:', idNota);
            return;
        }

        // Revalida antes de disparar, evitando agir se a nota/estado mudou.
        if (!paginaCadastroNota() || obterIdNota() !== idNota ||
            !situacaoERepresentantePermitemAutomatizar() ||
            lerEstadoAutomacao() || processamentoPosReloadAgendado ||
            !botao.isConnected || botao.disabled) return;

        // Trava ANTES do clique para impedir dupla solicitação ao servidor.
        registrarTentativaCondicional(idNota, 'aceita');
        console.info('[Romance Unificado] Confirmação positiva; automatizando nota:', idNota);
        botao.click();
    };

    void executarUmaVez().catch(erro =>
        console.warn('[Romance Unificado] Falha na checagem condicional:', erro)
    );
}


    function copiarTexto(texto) {
        if (typeof GM_setClipboard !== 'undefined') {
            GM_setClipboard(texto);
            return Promise.resolve();
        }

        if (navigator.clipboard && navigator.clipboard.writeText) {
            return navigator.clipboard.writeText(texto);
        }

        const textarea = document.createElement('textarea');
        textarea.value = texto;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        textarea.style.pointerEvents = 'none';
        document.body.appendChild(textarea);
        textarea.focus();
        textarea.select();
        document.execCommand('copy');
        textarea.remove();

        return Promise.resolve();
    }

    function obterCodigo(doc = document) {
        const hidden = doc.getElementById(IDS.codigoHidden);
        if (hidden && String(hidden.value || '').trim()) {
            return String(hidden.value).trim();
        }

        const display = doc.getElementById(IDS.codigoDisplay);
        if (!display) return '';

        const copia = display.cloneNode(true);
        copia.querySelectorAll('button').forEach(btn => btn.remove());
        return copia.textContent.trim();
    }

    function obterNomeCliente(doc = document) {
        const display = doc.getElementById(IDS.clienteDisplay);
        if (!display) return '';

        const copia = display.cloneNode(true);
        copia.querySelectorAll('button').forEach(btn => btn.remove());

        const textoCompleto = copia.textContent.replace(/\s+/g, ' ').trim();

        return textoCompleto
            .replace(/\s*\(\s*ID\s*:\s*[^)]+\)\s*$/i, '')
            .trim();
    }

    function obterIdNota(doc = document) {
        const campo = doc.getElementById(IDS.idNota);
        return campo ? String(campo.value || '').trim() : '';
    }

    // Captura a origem ANTES que o código original consuma o fragmento da URL.
    // Mantém o vínculo somente nesta aba de nota, inclusive durante o reload.
    function vincularNotaWhatsApp() {
        try {
            const token = new URLSearchParams(location.hash.slice(1)).get(ORIGEM_ABERTURA_FRAGMENTO);
            if (!token) return;
            const idNota = obterIdNota();
            if (!idNota) return;
            sessionStorage.removeItem('tm_wa_nota_v4');
            sessionStorage.removeItem('tm_wa_copia_v4');
            const rotas = JSON.parse(localStorage.getItem(DESTINOS_CONSULTA_KEY) || '[]');
            const origem = rotas.find(r => r?.token === token && r.idNota === idNota && r.waJob &&
                Date.now() - r.criadoEm >= 0 && Date.now() - r.criadoEm < DESTINOS_VALIDADE_MS);
            if (origem) sessionStorage.setItem('tm_wa_nota_v4', JSON.stringify({
                id: origem.waJob, idNota, token, at: origem.criadoEm
            }));
        } catch (_) { /* Sem vínculo comprovado, não retorna ao WhatsApp. */ }
    }

    function notificarCopiaWhatsApp(nome, codigo) {
        try {
            const vinculo = JSON.parse(sessionStorage.getItem('tm_wa_nota_v4') || 'null');
            if (!vinculo?.id || vinculo.idNota !== obterIdNota() ||
                Date.now() - vinculo.at < 0 || Date.now() - vinculo.at >= 600000) return;
            sessionStorage.setItem('tm_wa_copia_v4', JSON.stringify({ ...vinculo, nome, codigo, copiedAt: Date.now() }));
            document.dispatchEvent(new Event('tm-romance-whatsapp-copia-v4'));
        } catch (_) { /* A cópia tradicional já foi concluída. */ }
    }

    function normalizarTexto(texto) {
        return String(texto || '')
            .normalize('NFD')
            .replace(/[̀-ͯ]/g, '')
            .replace(/\s+/g, ' ')
            .trim()
            .toLowerCase();
    }

    function aplicarEstiloBotaoPequeno(btn) {
        btn.style.marginLeft = '6px';
        btn.style.padding = '1px 6px';
        btn.style.cursor = 'pointer';
        btn.style.border = '1px solid #999';
        btn.style.borderRadius = '4px';
        btn.style.background = '#f5f5f5';
        btn.style.fontSize = '12px';
        btn.style.verticalAlign = 'middle';
        btn.style.lineHeight = '1.4';
    }

    function mostrarConfirmacao(btn, textoOriginal) {
        if (!btn) return;

        btn.disabled = true;
        btn.textContent = '✔ Copiado!';

        setTimeout(() => {
            btn.textContent = textoOriginal;
            btn.disabled = false;
        }, 1800);
    }

    function mostrarCheckVisual(mensagem = 'Cliente + Código copiados!') {
        const anterior = document.getElementById('tmCheckCopiaAutomatica');
        if (anterior) anterior.remove();

        const aviso = document.createElement('div');
        aviso.id = 'tmCheckCopiaAutomatica';
        aviso.setAttribute('role', 'status');
        aviso.setAttribute('aria-live', 'polite');

        aviso.innerHTML = `
            <div style="
                width:56px;height:56px;border-radius:50%;
                display:flex;align-items:center;justify-content:center;
                background:#22c55e;color:#fff;font-size:34px;font-weight:900;
                box-shadow:0 4px 18px rgba(0,0,0,.25);
                margin:0 auto 8px auto;
            ">✓</div>
            <div style="font-size:14px;font-weight:700;color:#111;">${mensagem}</div>
        `;

        aviso.style.position = 'fixed';
        aviso.style.top = '22px';
        aviso.style.left = '50%';
        aviso.style.transform = 'translateX(-50%)';
        aviso.style.zIndex = '2147483647';
        aviso.style.background = '#ffffff';
        aviso.style.border = '2px solid #22c55e';
        aviso.style.borderRadius = '14px';
        aviso.style.padding = '12px 18px';
        aviso.style.textAlign = 'center';
        aviso.style.boxShadow = '0 8px 28px rgba(0,0,0,.28)';
        aviso.style.minWidth = '220px';
        aviso.style.pointerEvents = 'none';

        document.body.appendChild(aviso);

        setTimeout(() => {
            aviso.style.transition = 'opacity .25s ease, transform .25s ease';
            aviso.style.opacity = '0';
            aviso.style.transform = 'translateX(-50%) translateY(-8px)';

            setTimeout(() => aviso.remove(), 300);
        }, 1800);
    }

    function ehPaginaConsultaDoc() {
        // A página "Consulta Doc." encontrada no sistema é a página 280.
        const passo = document.getElementById('pFlowStepId');
        if (passo && String(passo.value || '').trim() === '280') {
            return true;
        }

        const url = String(window.location.href || '');
        if (/f\?p=2001:280(?::|&|$)/i.test(url)) {
            return true;
        }

        // Fallback para eventuais variações da URL do Oracle APEX.
        const titulo = normalizarTexto(document.title);
        return titulo.includes('consulta doc');
    }

    function idDaGuiaConsultaDoc() {
        if (!ehPaginaConsultaDoc()) return '';
        try {
            let id = sessionStorage.getItem(ID_GUIA_CONSULTA_KEY);
            if (!id) {
                id = `consulta_${Date.now()}_${Math.random().toString(36).slice(2)}`;
                sessionStorage.setItem(ID_GUIA_CONSULTA_KEY, id);
            }
            return id;
        } catch (_erro) { return ''; }
    }

    function descobrirGuiaDeOrigem() {
        const idNota = obterIdNota();
        if (!idNota) return '';
        try {
            const agora = Date.now();
            const armazenadas = JSON.parse(localStorage.getItem(DESTINOS_CONSULTA_KEY) || '[]');
            const rotas = (Array.isArray(armazenadas) ? armazenadas : [])
                .filter(r => r && r.idNota === idNota && r.guia &&
                    agora - Number(r.criadoEm) < DESTINOS_VALIDADE_MS)
                .sort((a, b) => b.criadoEm - a.criadoEm);
            return rotas.length ? rotas[0].guia : '';
        } catch (_erro) { return ''; }
    }

    function sinalizarRolagemConsultaDoc() {
        try {
            const sinal = {
                criadoEm: Date.now(),
                origem: PAGE_TOKEN,
                // A guia exata da Consulta Doc. que abriu esta nota.
                // Se a nota foi aberta manualmente, mantém o retorno genérico.
                destinoGuia: descobrirGuiaDeOrigem()
            };
            localStorage.setItem(SCROLL_CONSULTA_KEY, JSON.stringify(sinal));
        } catch (e) {
            console.warn('[Romance Copiar/Antecipar] Não foi possível avisar a Consulta Doc.:', e);
        }
    }

    function executarRolagemParaTopoConsultaDoc() {
        if (!ehPaginaConsultaDoc()) return false;

        // O APEX pode rolar um contêiner interno (e não a janela principal).
        // O primeiro script usa scrollIntoView na região das notas; por isso,
        // redefinimos TODOS os ancestrais de rolagem das notas e o documento.
        const antigos = new Map();
        const rolar = () => {
            const alvos = new Set([
                document.scrollingElement,
                document.documentElement,
                document.body
            ]);

            [
                '#R28041928131699688', // região Notas Romance
                '#P280_CPF',
                '.t-Body-content',
                '.t-Body-main',
                '.t-Body-body',
                '#t_Body_content'
            ].forEach(seletor => {
                const no = document.querySelector(seletor);
                for (let atual = no; atual; atual = atual.parentElement) {
                    alvos.add(atual);
                }
            });

            for (const el of alvos) {
                if (!(el instanceof HTMLElement)) continue;
                if (!antigos.has(el)) {
                    antigos.set(el, el.style.scrollBehavior);
                }
                el.style.scrollBehavior = 'auto';
                // Um painel com rolagem própria também precisa voltar ao início.
                if (el.scrollTop) el.scrollTop = 0;
            }

            try {
                window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
            } catch (_erro) {
                window.scrollTo(0, 0);
            }
            document.documentElement.scrollTop = 0;
            if (document.body) document.body.scrollTop = 0;
        };

        rolar();
        requestAnimationFrame(rolar);
        [120, 400, 900, 1600, 2500].forEach(ms => setTimeout(rolar, ms));

        // Não altera definitivamente o comportamento original de rolagem do site.
        setTimeout(() => {
            antigos.forEach((anterior, el) => {
                if (el.isConnected && el.style.scrollBehavior === 'auto') {
                    el.style.scrollBehavior = anterior;
                }
            });
        }, 3100);
        return true;
    }

    function verificarRolagemPendenteConsultaDoc() {
        if (!ehPaginaConsultaDoc()) return;

        // Só consome o sinal quando a guia de Consulta Doc. estiver realmente
        // voltando para frente após o fechamento da guia automatizada.
        // Nunca deixa uma guia em segundo plano consumir o sinal destinado à
        // guia original: ambas as condições precisam ser verdadeiras.
        if (document.visibilityState !== 'visible' || !document.hasFocus()) {
            return;
        }

        let bruto = null;
        try {
            bruto = localStorage.getItem(SCROLL_CONSULTA_KEY);
        } catch (e) {
            return;
        }

        if (!bruto) return;

        try {
            const sinal = JSON.parse(bruto);
            const criadoEm = Number(sinal && sinal.criadoEm);

            if (!criadoEm || (Date.now() - criadoEm) > SCROLL_CONSULTA_VALIDADE_MS) {
                localStorage.removeItem(SCROLL_CONSULTA_KEY);
                return;
            }

            // Avisa somente a Consulta Doc. que efetivamente abriu a nota.
            // Ao abrir uma nota manualmente, preserva o comportamento antigo.
            if (sinal.destinoGuia && sinal.destinoGuia !== idDaGuiaConsultaDoc()) {
                return;
            }

            if (executarRolagemParaTopoConsultaDoc()) {
                localStorage.removeItem(SCROLL_CONSULTA_KEY);
            }
        } catch (e) {
            try {
                localStorage.removeItem(SCROLL_CONSULTA_KEY);
            } catch (_) {
                // Nada a fazer.
            }
        }
    }

    function prepararRetornoParaConsultaDoc() {
        // Marca para TODAS as guias da mesma origem que, ao a guia de Consulta Doc.
        // voltar a ficar ativa, ela deve ir para o topo.
        sinalizarRolagemConsultaDoc();
    }

    // A API oficial do Tampermonkey para encerrar a aba atual é window.close,
    // desde que declarada explicitamente no cabeçalho: @grant window.close.
    // GM_closeTab não faz parte da API documentada do Tampermonkey. Quando não
    // existia, o antigo fallback window.close (sem permissão) era bloqueado.
    function mostrarFechamentoManual() {
        if (document.getElementById('tm-romance-fechar-manual') || ehPaginaConsultaDoc()) return;
        const painel = document.createElement('div');
        painel.id = 'tm-romance-fechar-manual';
        painel.setAttribute('role', 'alert');
        Object.assign(painel.style, {
            position: 'fixed', top: '18px', right: '18px', zIndex: '2147483647',
            maxWidth: '360px', padding: '14px 16px', background: '#fff',
            color: '#1f2937', border: '2px solid #f59e0b', borderRadius: '12px',
            boxShadow: '0 10px 32px rgba(0,0,0,.24)', font: '13px Segoe UI, sans-serif'
        });
        const descricao = document.createElement('div');
        descricao.textContent = '✓ Cliente e código copiados. O navegador não fechou esta guia automaticamente.';
        descricao.style.marginBottom = '10px';
        descricao.style.fontWeight = '600';
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = 'Fechar esta guia';
        Object.assign(btn.style, {
            padding: '8px 12px', background: '#2563eb', color: '#fff',
            border: '0', borderRadius: '6px', cursor: 'pointer', fontWeight: '700'
        });
        btn.addEventListener('click', () => {
            try { window.close(); } catch (erro) {
                console.warn('[Romance Copiar/Antecipar] Fechamento negado:', erro);
            }
            // Se ainda estiver aberta, o usuário pode usar Ctrl+W.
            setTimeout(() => {
                if (document.contains(painel)) {
                    descricao.textContent = 'O navegador impediu o fechamento. Feche esta guia com Ctrl+W.';
                }
            }, 1200);
        });
        painel.append(descricao, btn);
        document.body.appendChild(painel);
    }

    function fecharGuiaAtual() {
        // Proteção: nunca fecha a guia de Consulta Doc. por engano.
        if (ehPaginaConsultaDoc() || !obterNomeCliente() || !obterCodigo()) {
            console.warn('[Romance Copiar/Antecipar] Fechamento cancelado: não é página de nota.');
            return false;
        }

        try {
            // A permissão @grant window.close permite fechar a própria guia
            // mesmo depois da navegação/reload da página de nota.
            window.close();
        } catch (erro) {
            console.warn('[Romance Copiar/Antecipar] Falha ao fechar a guia:', erro);
        }

        // Se a guia não fechou, comunica isso visualmente em vez de falhar sem aviso.
        setTimeout(() => {
            if (document.body && !ehPaginaConsultaDoc()) {
                mostrarFechamentoManual();
            }
        }, 1600);
        return true;
    }

    async function copiarClienteECodigo(mostrarFeedbackGrande = false) {
        const nome = obterNomeCliente();
        const codigoAtual = obterCodigo();

        if (!nome || !codigoAtual) {
            return false;
        }

        const texto = nome + '\n' + 'Cod Para Liberação Tablet ' + codigoAtual;
        await copiarTexto(texto);
        notificarCopiaWhatsApp(nome, codigoAtual);

        const btn = document.getElementById('btnCopiarClienteECodigo');
        mostrarConfirmacao(btn, '📋 Copiar Cliente + Código');

        if (mostrarFeedbackGrande) {
            mostrarCheckVisual('Cliente + Código copiados!');
        }

        return true;
    }

    function adicionarBotaoCodigo() {
        const span = document.getElementById(IDS.codigoDisplay);
        const hidden = document.getElementById(IDS.codigoHidden);

        if (!span || !hidden || document.getElementById('btnCopiarLiberacao')) {
            return;
        }

        const codigo = obterCodigo();
        if (!codigo) return;

        span.textContent = codigo + ' ';

        const btn = document.createElement('button');
        btn.id = 'btnCopiarLiberacao';
        btn.type = 'button';
        btn.textContent = '📋';
        btn.title = 'Copiar código de liberação';
        btn.setAttribute('aria-label', 'Copiar código de liberação');
        aplicarEstiloBotaoPequeno(btn);

        btn.addEventListener('click', async function (event) {
            event.preventDefault();
            event.stopPropagation();

            const codigoAtual = obterCodigo();
            if (!codigoAtual) return;

            await copiarTexto('Cod Para Liberação Tablet ' + codigoAtual);
            mostrarConfirmacao(btn, '📋');
        });

        span.appendChild(btn);
    }

    function adicionarBotaoCliente() {
        const span = document.getElementById(IDS.clienteDisplay);

        if (!span || document.getElementById('btnCopiarCliente')) {
            return;
        }

        const btn = document.createElement('button');
        btn.id = 'btnCopiarCliente';
        btn.type = 'button';
        btn.textContent = '📋';
        btn.title = 'Copiar somente o nome do cliente';
        btn.setAttribute('aria-label', 'Copiar somente o nome do cliente');
        aplicarEstiloBotaoPequeno(btn);

        btn.addEventListener('click', async function (event) {
            event.preventDefault();
            event.stopPropagation();

            const nome = obterNomeCliente();
            if (!nome) return;

            await copiarTexto(nome);
            mostrarConfirmacao(btn, '📋');
        });

        span.appendChild(btn);
    }

    function adicionarBotaoClienteECodigo() {
        if (document.getElementById('btnCopiarClienteECodigo')) {
            return;
        }

        const cliente = document.getElementById(IDS.clienteDisplay);
        const codigo = document.getElementById(IDS.codigoHidden);

        if (!cliente || !codigo) return;

        const btn = document.createElement('button');
        btn.id = 'btnCopiarClienteECodigo';
        btn.type = 'button';
        btn.textContent = '📋 Copiar Cliente + Código';
        btn.title = 'Copiar cliente e código juntos';
        btn.setAttribute('aria-label', 'Copiar cliente e código juntos');

        btn.style.padding = '7px 14px';
        btn.style.cursor = 'pointer';
        btn.style.border = '1px solid #7aa874';
        btn.style.borderRadius = '7px';
        btn.style.background = '#d8f7d3';
        btn.style.color = '#111';
        btn.style.fontSize = '13px';
        btn.style.fontWeight = '600';
        btn.style.boxShadow = '0 2px 7px rgba(0,0,0,.18)';
        btn.style.whiteSpace = 'nowrap';
        btn.style.verticalAlign = 'middle';

        btn.addEventListener('click', async function (event) {
            event.preventDefault();
            event.stopPropagation();
            await copiarClienteECodigo(false);
        });

        const btnVoltar = document.getElementById('B13078284737442334') ||
            document.querySelector('button[data-otel-label="CANCEL"]');

        const btnConcluir = document.getElementById('B266007475039503680') ||
            document.querySelector('button[data-otel-label="Concluir"]');

        const tdVoltar = btnVoltar ? btnVoltar.closest('td') : null;
        const tdConcluir = btnConcluir ? btnConcluir.closest('td') : null;
        const linhaAcoes = tdVoltar && tdConcluir && tdVoltar.parentElement === tdConcluir.parentElement
            ? tdVoltar.parentElement
            : null;

        if (!linhaAcoes) return;

        tdVoltar.style.width = '33.333%';
        tdVoltar.style.textAlign = 'left';

        tdConcluir.style.width = '33.333%';
        tdConcluir.style.textAlign = 'right';

        let tdCentro = document.getElementById('tdCopiarClienteECodigo');

        if (!tdCentro) {
            tdCentro = document.createElement('td');
            tdCentro.id = 'tdCopiarClienteECodigo';
            tdCentro.style.width = '33.333%';
            tdCentro.style.textAlign = 'center';
            tdCentro.style.verticalAlign = 'middle';
            tdCentro.style.whiteSpace = 'nowrap';
            linhaAcoes.insertBefore(tdCentro, tdConcluir);
        }

        let grupo = document.getElementById('grupoCopiarAutomatizar');
        if (!grupo) {
            grupo = document.createElement('div');
            grupo.id = 'grupoCopiarAutomatizar';
            grupo.style.display = 'inline-flex';
            grupo.style.alignItems = 'center';
            grupo.style.justifyContent = 'center';
            grupo.style.gap = '8px';
            grupo.style.flexWrap = 'wrap';
            tdCentro.appendChild(grupo);
        }

        grupo.appendChild(btn);
    }

    function localizarBotaoAdiantarCobranca(doc = document) {
        const candidatos = doc.querySelectorAll(
            'button, a, input[type="button"], input[type="submit"]'
        );

        for (const elemento of candidatos) {
            let texto = '';

            if (elemento.tagName === 'INPUT') {
                texto += ' ' + (elemento.value || '');
            } else {
                texto += ' ' + (elemento.textContent || '');
            }

            texto += ' ' + (elemento.getAttribute('aria-label') || '');
            texto += ' ' + (elemento.getAttribute('title') || '');
            texto += ' ' + (elemento.getAttribute('data-otel-label') || '');

            const normalizado = normalizarTexto(texto);

            if (
                normalizado.includes('adiantar cobranca da nota') ||
                (
                    normalizado.includes('adiantar') &&
                    normalizado.includes('cobranca') &&
                    normalizado.includes('nota')
                )
            ) {
                return elemento;
            }
        }

        return null;
    }

    function obterJanelaPagina() {
        try {
            if (typeof unsafeWindow !== 'undefined') return unsafeWindow;
        } catch (e) {
            // Segue para window.
        }
        return window;
    }

    function salvarEstadoAutomacao() {
        const estado = {
            criadoEm: Date.now(),
            idNota: obterIdNota(),
            etapa: 'aguardando_recarregamento',
            paginaOrigem: PAGE_TOKEN
        };

        sessionStorage.setItem(AUTOMACAO_KEY, JSON.stringify(estado));
    }

    function lerEstadoAutomacao() {
        const bruto = sessionStorage.getItem(AUTOMACAO_KEY);
        if (!bruto) return null;

        try {
            const estado = JSON.parse(bruto);

            if (!estado.criadoEm || (Date.now() - estado.criadoEm) > AUTOMACAO_VALIDADE_MS) {
                sessionStorage.removeItem(AUTOMACAO_KEY);
                return null;
            }

            return estado;
        } catch (e) {
            sessionStorage.removeItem(AUTOMACAO_KEY);
            return null;
        }
    }

    function limparEstadoAutomacao() {
        sessionStorage.removeItem(AUTOMACAO_KEY);
    }

    function executarAcaoComConfirmacaoAutomatica(acao, pagina = obterJanelaPagina()) {
        const confirmOriginal = pagina.confirm;

        function confirmAutomatico(mensagem) {
            const msg = normalizarTexto(mensagem);

            // Auto-confirma SOMENTE esta pergunta específica.
            if (msg.includes('confirma antecipacao do acerto para semana atual')) {
                return true;
            }

            return confirmOriginal.call(pagina, mensagem);
        }

        pagina.confirm = confirmAutomatico;

        try {
            acao();
        } finally {
            // Se a página não recarregar imediatamente, restaura o confirm normal.
            setTimeout(() => {
                try {
                    if (pagina.confirm === confirmAutomatico) {
                        pagina.confirm = confirmOriginal;
                    }
                } catch (e) {
                    // A página pode já ter iniciado o recarregamento.
                }
            }, 2000);
        }
    }

    function executarAutomacao(btnAutomatizar) {
        const botaoAdiantar = localizarBotaoAdiantarCobranca();
        const pagina = obterJanelaPagina();
        const funcaoAntecipar = typeof pagina.confirmaantecipacao === 'function'
            ? pagina.confirmaantecipacao
            : null;

        if (!botaoAdiantar && !funcaoAntecipar) {
            const original = btnAutomatizar.textContent;
            btnAutomatizar.textContent = '⚠ Adiantar não encontrado';
            btnAutomatizar.disabled = true;

            setTimeout(() => {
                btnAutomatizar.textContent = original;
                btnAutomatizar.disabled = false;
            }, 2200);
            return;
        }

        const textoOriginal = btnAutomatizar.textContent;
        btnAutomatizar.textContent = '⏳ Automatizando...';
        btnAutomatizar.disabled = true;

        // A marca fica na sessão para sobreviver ao recarregamento da página.
        salvarEstadoAutomacao();

        try {
            executarAcaoComConfirmacaoAutomatica(() => {
                // Preferência: clica exatamente no botão "Adiantar Cobrança da Nota".
                if (botaoAdiantar) {
                    botaoAdiantar.click();
                    return;
                }

                // Fallback: executa a mesma função da própria página.
                funcaoAntecipar.call(pagina);
            });
        } catch (erro) {
            limparEstadoAutomacao();
            btnAutomatizar.textContent = '⚠ Erro ao automatizar';

            setTimeout(() => {
                btnAutomatizar.textContent = textoOriginal;
                btnAutomatizar.disabled = false;
            }, 2200);
            return;
        }

        // Se o envio não provocar navegação/reload, evita deixar a automação presa.
        setTimeout(() => {
            const estado = lerEstadoAutomacao();
            if (!estado) return;

            limparEstadoAutomacao();
            btnAutomatizar.textContent = '⚠ Não recarregou';

            setTimeout(() => {
                btnAutomatizar.textContent = textoOriginal;
                btnAutomatizar.disabled = false;
            }, 2200);
        }, 15000);
    }

    function adicionarBotaoAutomatizar() {
        if (document.getElementById('btnAutomatizarAdiantar')) {
            return;
        }

        const btnCopiar = document.getElementById('btnCopiarClienteECodigo');
        const grupo = document.getElementById('grupoCopiarAutomatizar');

        if (!btnCopiar || !grupo) return;

        const btn = document.createElement('button');
        btn.id = 'btnAutomatizarAdiantar';
        btn.type = 'button';
        btn.textContent = '⚡ Automatizar';
        btn.title = 'Adiantar cobrança, confirmar automaticamente e copiar cliente + código após carregar completamente';
        btn.setAttribute('aria-label', 'Automatizar adiantamento e cópia');

        btn.style.padding = '7px 14px';
        btn.style.cursor = 'pointer';
        btn.style.border = '1px solid #3f46b7';
        btn.style.borderRadius = '7px';
        btn.style.background = '#4f46e5';
        btn.style.color = '#fff';
        btn.style.fontSize = '13px';
        btn.style.fontWeight = '700';
        btn.style.boxShadow = '0 2px 7px rgba(0,0,0,.18)';
        btn.style.whiteSpace = 'nowrap';
        btn.style.verticalAlign = 'middle';

        btn.addEventListener('click', function (event) {
            event.preventDefault();
            event.stopPropagation();
            executarAutomacao(btn);
        });

        // Fica ao lado do botão "Copiar Cliente + Código".
        grupo.appendChild(btn);
    }

    async function tentarCopiaFinalAutomatica(tentativa = 0) {
        const MAX_TENTATIVAS = 24; // 12 segundos extras, em passos de 500ms

        const estado = lerEstadoAutomacao();
        if (!estado) return;

        const btnCopiar = document.getElementById('btnCopiarClienteECodigo');
        const nome = obterNomeCliente();
        const codigo = obterCodigo();

        if (btnCopiar && nome && codigo) {
            try {
                // Faz a cópia diretamente, em vez de depender apenas de um clique sintético.
                // O botão também muda visualmente para "✔ Copiado!".
                const copiou = await copiarClienteECodigo(true);

                if (copiou) {
                    limparEstadoAutomacao();

                    const botao = document.getElementById('btnCopiarClienteECodigo');
                    if (botao) {
                        botao.textContent = '✔ Copiado! Fechando...';
                        botao.disabled = true;
                    }

                    // Antes de fechar, sinaliza a guia de Consulta Doc. para que,
                    // quando ela voltar a ficar ativa, role automaticamente para o topo.
                    prepararRetornoParaConsultaDoc();

                    // Mantém o check visível por um instante e então fecha a guia atual.
                    setTimeout(() => {
                        fecharGuiaAtual();
                    }, 800);

                    return;
                }
            } catch (erro) {
                // Continua tentando abaixo enquanto ainda houver tempo.
            }
        }

        if (tentativa < MAX_TENTATIVAS) {
            const botao = document.getElementById('btnCopiarClienteECodigo');
            if (botao && !botao.disabled) {
                botao.textContent = '⏳ Aguardando código...';
            }

            setTimeout(() => tentarCopiaFinalAutomatica(tentativa + 1), 500);
            return;
        }

        limparEstadoAutomacao();

        const botao = document.getElementById('btnCopiarClienteECodigo');
        if (botao) {
            botao.textContent = '⚠ Código não ficou pronto';
            setTimeout(() => {
                botao.textContent = '📋 Copiar Cliente + Código';
            }, 2500);
        }
    }

    function processarCopiaAutomaticaAposReload() {
        if (processamentoPosReloadAgendado) return;

        const estado = lerEstadoAutomacao();
        if (!estado) return;

        // ESSENCIAL: na página onde o usuário acabou de clicar em "Automatizar",
        // o token ainda é o mesmo. Só executa a etapa final quando houver um
        // carregamento real e o script ganhar um novo PAGE_TOKEN.
        if (estado.paginaOrigem && estado.paginaOrigem === PAGE_TOKEN) {
            return;
        }

        const btnCopiar = document.getElementById('btnCopiarClienteECodigo');
        if (!btnCopiar) return;

        // Se a página disponibilizar o ID da nota, evita copiar outra nota por engano.
        const idNotaAtual = obterIdNota();
        if (estado.idNota && idNotaAtual && estado.idNota !== idNotaAtual) {
            limparEstadoAutomacao();
            return;
        }

        processamentoPosReloadAgendado = true;

        const iniciarContagem = () => {
            const botaoAtual = document.getElementById('btnCopiarClienteECodigo');
            if (botaoAtual) {
                botaoAtual.textContent = '⏳ Copiando em 2s...';
            }

            // Só começa a contar depois que o navegador informa que a página
            // terminou completamente o carregamento.
            setTimeout(() => {
                tentarCopiaFinalAutomatica(0);
            }, 2000);
        };

        if (document.readyState === 'complete') {
            iniciarContagem();
        } else {
            window.addEventListener('load', iniciarContagem, { once: true });
        }
    }

    function atualizarBotoes() {
        if (ehPaginaConsultaDoc()) {
            // Reconfere o retorno mesmo se o navegador não emitir focus/visibilitychange.
            verificarRolagemPendenteConsultaDoc();
            return;
        }
        // Na página da nota, todos os controles originais continuam ativos.
        vincularNotaWhatsApp();
        adicionarBotaoCodigo();
        adicionarBotaoCliente();
        adicionarBotaoClienteECodigo();
        adicionarBotaoAutomatizar();
        processarCopiaAutomaticaAposReload();
        iniciarVerificacaoCondicional();
    }

    // Empresta ao segundo plano as mesmas regras usadas na página da nota.
    RomanceSegundoPlano.registrar({
        solicitarConfirmacaoAntecipacao, situacaoERepresentantePermitemAutomatizar,
        localizarBotaoAdiantarCobranca, executarAcaoComConfirmacaoAutomatica,
        obterIdNota, obterNomeCliente, obterCodigo, obterJanelaPagina, copiarTexto
    });
    // Dentro do quadro/guia de trabalho, os botões e verificações da tela não rodam.
    if (RomanceSegundoPlano.ehTrabalhador) return;

    // A guia de Consulta Doc. pode já estar aberta em segundo plano.
    // Ao fechar a guia automatizada, visibilitychange/focus detectam o retorno
    // e levam a página automaticamente para o início.
    window.addEventListener('storage', function (event) {
        if (event.key === SCROLL_CONSULTA_KEY) {
            verificarRolagemPendenteConsultaDoc();
        }
    });

    document.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'visible') {
            setTimeout(verificarRolagemPendenteConsultaDoc, 30);
        }
    });

    window.addEventListener('focus', function () {
        setTimeout(verificarRolagemPendenteConsultaDoc, 30);
    });

    window.addEventListener('pageshow', function () {
        setTimeout(verificarRolagemPendenteConsultaDoc, 80);
    });

    atualizarBotoes();
    verificarRolagemPendenteConsultaDoc();
    setInterval(atualizarBotoes, 700);

})();

// ======== SEGUNDO PLANO — início da guia de trabalho (2º modo) ========
RomanceSegundoPlano.iniciarGuiaDeTrabalho();

})();
