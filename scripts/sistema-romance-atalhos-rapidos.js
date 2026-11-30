// @central-id sistema-romance-atalhos-rapidos
// @central-name Sistema Romance - Atalhos Rápidos
// @central-version 2.3.0
// @central-match https://*/*
// @central-match http://*/*
// @central-enabled true

// Módulo gerado pela Central. Envie este arquivo para scripts/ no GitHub.
// Não instale individualmente no Tampermonkey.
(() => {
    'use strict';

    // A lista contém apenas número da página, nome e área. Nenhum ID de sessão é gravado.
    const CONFIG = Object.freeze({
        appId: '2001',
        homePageId: '1',
        hostId: 'lm-apex-atalhos-host',
        storageAberto: 'lm-apex-atalhos-aberto-v1', // compatível com a versão anterior
        storageAtivos: 'lm-apex-atalhos-ativos-v2',
        storagePersonalizados: 'lm-apex-atalhos-personalizados-v2',
        storageDescobertos: 'lm-apex-atalhos-descobertos-v2',
        storageConjuntos: 'lm-apex-atalhos-conjuntos-v1',
        storageConjuntoPrincipal: 'lm-apex-atalhos-conjunto-principal-v1'
    });

    // Primeira instalação: mantém os 11 atalhos da versão 1.2 como ativos.
    const PAGINAS_PRINCIPAIS = Object.freeze([
        '36', '22', '183', '74', '91', '158', '297', '232', '81', '675', '7'
    ]);

    // Mapa do Sistema fornecido (página 60). Atualizado também por leitura do menu atual.
    const CATALOGO_BASE = [
        {
                "pagina": "32",
                "nome": "Cadastros",
                "grupo": "Cadastros"
        },
        {
                "pagina": "281",
                "nome": "Horários de Acesso",
                "grupo": "Cadastros"
        },
        {
                "pagina": "7",
                "nome": "Pessoas",
                "grupo": "Cadastros"
        },
        {
                "pagina": "18",
                "nome": "Regiões de Venda",
                "grupo": "Cadastros"
        },
        {
                "pagina": "184",
                "nome": "Produtos",
                "grupo": "Cadastros"
        },
        {
                "pagina": "292",
                "nome": "Atualização de Cadastro",
                "grupo": "Cadastros"
        },
        {
                "pagina": "557",
                "nome": "Gestão da Convenção",
                "grupo": "Cadastros"
        },
        {
                "pagina": "39",
                "nome": "Movimentação",
                "grupo": "Movimentação"
        },
        {
                "pagina": "36",
                "nome": "Notas de Venda",
                "grupo": "Movimentação"
        },
        {
                "pagina": "12",
                "nome": "Trans. Entre Distribuidores",
                "grupo": "Movimentação"
        },
        {
                "pagina": "61",
                "nome": "Vendas para Clientes",
                "grupo": "Movimentação"
        },
        {
                "pagina": "234",
                "nome": "Liberar Distribuidores",
                "grupo": "Movimentação"
        },
        {
                "pagina": "171",
                "nome": "Indicações",
                "grupo": "Movimentação"
        },
        {
                "pagina": "738",
                "nome": "Desafio Romance",
                "grupo": "Movimentação"
        },
        {
                "pagina": "736",
                "nome": "Rel. Desafio Rom",
                "grupo": "Movimentação / Desafio Romance"
        },
        {
                "pagina": "737",
                "nome": "Rel. Desafio Dist.",
                "grupo": "Movimentação / Desafio Romance"
        },
        {
                "pagina": "675",
                "nome": "Requisições Pagamentos",
                "grupo": "Movimentação"
        },
        {
                "pagina": "47",
                "nome": "Estoque",
                "grupo": "Estoque"
        },
        {
                "pagina": "2",
                "nome": "Distribuição",
                "grupo": "Estoque"
        },
        {
                "pagina": "41",
                "nome": "Atual",
                "grupo": "Estoque / Distribuição"
        },
        {
                "pagina": "42",
                "nome": "Histórico",
                "grupo": "Estoque / Distribuição"
        },
        {
                "pagina": "192",
                "nome": "Planilha de Distribuição",
                "grupo": "Estoque / Distribuição"
        },
        {
                "pagina": "258",
                "nome": "Efetuar Distribuição",
                "grupo": "Estoque / Distribuição"
        },
        {
                "pagina": "244",
                "nome": "Reembalagem",
                "grupo": "Estoque"
        },
        {
                "pagina": "112",
                "nome": "Atual",
                "grupo": "Estoque / Reembalagem"
        },
        {
                "pagina": "116",
                "nome": "Histórico",
                "grupo": "Estoque / Reembalagem"
        },
        {
                "pagina": "102",
                "nome": "Transf. p/ Distrib.",
                "grupo": "Estoque / Reembalagem"
        },
        {
                "pagina": "402",
                "nome": "Produtividade Reembalagem",
                "grupo": "Estoque / Reembalagem"
        },
        {
                "pagina": "3",
                "nome": "Distribuição PA",
                "grupo": "Estoque"
        },
        {
                "pagina": "122",
                "nome": "Atual",
                "grupo": "Estoque / Distribuição PA"
        },
        {
                "pagina": "247",
                "nome": "Histórico",
                "grupo": "Estoque / Distribuição PA"
        },
        {
                "pagina": "255",
                "nome": "Planilha de Distribuição",
                "grupo": "Estoque / Distribuição PA"
        },
        {
                "pagina": "22",
                "nome": "Receb. Compras",
                "grupo": "Estoque"
        },
        {
                "pagina": "16",
                "nome": "Cargas",
                "grupo": "Estoque"
        },
        {
                "pagina": "113",
                "nome": "Devoluções",
                "grupo": "Estoque"
        },
        {
                "pagina": "213",
                "nome": "Transf. De Mercadorias",
                "grupo": "Estoque"
        },
        {
                "pagina": "185",
                "nome": "Atualizar Produto",
                "grupo": "Estoque"
        },
        {
                "pagina": "554",
                "nome": "Balanço",
                "grupo": "Estoque"
        },
        {
                "pagina": "520",
                "nome": "Balanço de Catálogos",
                "grupo": "Estoque"
        },
        {
                "pagina": "64",
                "nome": "Fechamentos",
                "grupo": "Fechamentos"
        },
        {
                "pagina": "70",
                "nome": "Entradas",
                "grupo": "Fechamentos"
        },
        {
                "pagina": "81",
                "nome": "Despesas",
                "grupo": "Fechamentos"
        },
        {
                "pagina": "84",
                "nome": "Saídas",
                "grupo": "Fechamentos"
        },
        {
                "pagina": "183",
                "nome": "Acertos Pend.",
                "grupo": "Fechamentos"
        },
        {
                "pagina": "74",
                "nome": "Acertos",
                "grupo": "Fechamentos"
        },
        {
                "pagina": "89",
                "nome": "Vendas Diretas",
                "grupo": "Fechamentos"
        },
        {
                "pagina": "91",
                "nome": "Fechamentos",
                "grupo": "Fechamentos"
        },
        {
                "pagina": "173",
                "nome": "Empréstimos",
                "grupo": "Fechamentos"
        },
        {
                "pagina": "195",
                "nome": "Cheques S/ Fundo",
                "grupo": "Fechamentos"
        },
        {
                "pagina": "232",
                "nome": "Ligações p/ Depósitos",
                "grupo": "Fechamentos"
        },
        {
                "pagina": "241",
                "nome": "Lucratividade Distribuidores",
                "grupo": "Fechamentos"
        },
        {
                "pagina": "465",
                "nome": "Ranking de Cobranças",
                "grupo": "Fechamentos"
        },
        {
                "pagina": "482",
                "nome": "Fotos de Comprovantes",
                "grupo": "Fechamentos"
        },
        {
                "pagina": "483",
                "nome": "Pontuação",
                "grupo": "Fechamentos"
        },
        {
                "pagina": "45",
                "nome": "Relatórios",
                "grupo": "Relatórios"
        },
        {
                "pagina": "35",
                "nome": "Estoque",
                "grupo": "Relatórios"
        },
        {
                "pagina": "21",
                "nome": "Carga",
                "grupo": "Relatórios / Estoque"
        },
        {
                "pagina": "153",
                "nome": "Alvo",
                "grupo": "Relatórios / Estoque"
        },
        {
                "pagina": "246",
                "nome": "Alvo (teste)",
                "grupo": "Relatórios / Estoque"
        },
        {
                "pagina": "202",
                "nome": "Devoluções Detalhadas",
                "grupo": "Relatórios / Estoque"
        },
        {
                "pagina": "327",
                "nome": "Controle de Defeitos",
                "grupo": "Relatórios / Estoque"
        },
        {
                "pagina": "432",
                "nome": "Produtos para Postagem",
                "grupo": "Relatórios / Estoque"
        },
        {
                "pagina": "435",
                "nome": "Acompanhamento de Peças",
                "grupo": "Relatórios / Estoque"
        },
        {
                "pagina": "527",
                "nome": "Acompanhamento de Balanços",
                "grupo": "Relatórios / Estoque"
        },
        {
                "pagina": "10",
                "nome": "Vendas",
                "grupo": "Relatórios"
        },
        {
                "pagina": "95",
                "nome": "Débitos",
                "grupo": "Relatórios / Vendas"
        },
        {
                "pagina": "97",
                "nome": "Romance x Favorita",
                "grupo": "Relatórios / Vendas"
        },
        {
                "pagina": "177",
                "nome": "% Venda",
                "grupo": "Relatórios / Vendas"
        },
        {
                "pagina": "226",
                "nome": "Ranking de Clientes",
                "grupo": "Relatórios / Vendas"
        },
        {
                "pagina": "239",
                "nome": "Lista de Débitos",
                "grupo": "Relatórios / Vendas"
        },
        {
                "pagina": "231",
                "nome": "Itens Vendidos",
                "grupo": "Relatórios / Vendas"
        },
        {
                "pagina": "238",
                "nome": "Itens Distribuidos",
                "grupo": "Relatórios / Vendas"
        },
        {
                "pagina": "705",
                "nome": "Notas com 40% Comissão",
                "grupo": "Relatórios / Vendas"
        },
        {
                "pagina": "19",
                "nome": "Diversos",
                "grupo": "Relatórios"
        },
        {
                "pagina": "158",
                "nome": "Lista de Clientes",
                "grupo": "Relatórios / Diversos"
        },
        {
                "pagina": "201",
                "nome": "Pendências de Anotações",
                "grupo": "Relatórios / Diversos"
        },
        {
                "pagina": "205",
                "nome": "Anotações Concluídas",
                "grupo": "Relatórios / Diversos"
        },
        {
                "pagina": "224",
                "nome": "Manutenções de Equipamentos",
                "grupo": "Relatórios / Diversos"
        },
        {
                "pagina": "229",
                "nome": "Lista ID Clientes",
                "grupo": "Relatórios / Diversos"
        },
        {
                "pagina": "230",
                "nome": "Relação de Distribuidores",
                "grupo": "Relatórios / Diversos"
        },
        {
                "pagina": "235",
                "nome": "Regiões Atendidas",
                "grupo": "Relatórios / Diversos"
        },
        {
                "pagina": "221",
                "nome": "Defeitos Fornecedores",
                "grupo": "Relatórios / Diversos"
        },
        {
                "pagina": "50",
                "nome": "Notas com Pedidos Cancelados",
                "grupo": "Relatórios / Diversos"
        },
        {
                "pagina": "296",
                "nome": "Notas p/ Setor de Cobrança",
                "grupo": "Relatórios / Diversos"
        },
        {
                "pagina": "297",
                "nome": "Notas Perdidas",
                "grupo": "Relatórios / Diversos"
        },
        {
                "pagina": "329",
                "nome": "Atendimento Supervisores",
                "grupo": "Relatórios / Diversos"
        },
        {
                "pagina": "347",
                "nome": "Notas Enviadas para Cobrança",
                "grupo": "Relatórios / Diversos"
        },
        {
                "pagina": "441",
                "nome": "Notificações Distribuidores",
                "grupo": "Relatórios / Diversos"
        },
        {
                "pagina": "447",
                "nome": "Acompanhamento dos Atendimentos",
                "grupo": "Relatórios / Diversos"
        },
        {
                "pagina": "668",
                "nome": "Dash Notas em Aberto",
                "grupo": "Relatórios / Diversos"
        },
        {
                "pagina": "27",
                "nome": "Financeiro",
                "grupo": "Relatórios"
        },
        {
                "pagina": "150",
                "nome": "Pagamento de Débitos",
                "grupo": "Relatórios / Financeiro"
        },
        {
                "pagina": "188",
                "nome": "Cobranças",
                "grupo": "Relatórios / Financeiro"
        },
        {
                "pagina": "267",
                "nome": "Balanco de Distribuidores",
                "grupo": "Relatórios / Financeiro"
        },
        {
                "pagina": "629",
                "nome": "Negociações de Balanços",
                "grupo": "Relatórios / Financeiro"
        },
        {
                "pagina": "443",
                "nome": "Controladoria",
                "grupo": "Relatórios"
        },
        {
                "pagina": "524",
                "nome": "Controle de Distribuidores",
                "grupo": "Relatórios / Controladoria"
        },
        {
                "pagina": "222",
                "nome": "Favorita",
                "grupo": "Favorita"
        },
        {
                "pagina": "199",
                "nome": "Pedidos a Vencer",
                "grupo": "Favorita"
        },
        {
                "pagina": "191",
                "nome": "Pedidos Vencidos",
                "grupo": "Favorita"
        },
        {
                "pagina": "253",
                "nome": "Pedidos Quitados",
                "grupo": "Favorita"
        },
        {
                "pagina": "252",
                "nome": "Pedidos Cancelados",
                "grupo": "Favorita"
        },
        {
                "pagina": "345",
                "nome": "Pedidos Não Aprovados",
                "grupo": "Favorita"
        },
        {
                "pagina": "197",
                "nome": "Envio de Boletos para Cobrança",
                "grupo": "Favorita"
        },
        {
                "pagina": "218",
                "nome": "Protocolo de Canc/Prorrog/Pagamento",
                "grupo": "Favorita"
        },
        {
                "pagina": "217",
                "nome": "Relatório de Venda Direta",
                "grupo": "Favorita"
        },
        {
                "pagina": "212",
                "nome": "Histórico de Comissões",
                "grupo": "Favorita"
        },
        {
                "pagina": "323",
                "nome": "Pagamentos de Pedidos Favorita",
                "grupo": "Favorita"
        },
        {
                "pagina": "336",
                "nome": "Pagamento de Venda Direta",
                "grupo": "Favorita"
        },
        {
                "pagina": "519",
                "nome": "Controle de Pedidos",
                "grupo": "Favorita"
        },
        {
                "pagina": "587",
                "nome": "Ranking Semanal",
                "grupo": "Favorita"
        },
        {
                "pagina": "595",
                "nome": "Vendas de Produtos",
                "grupo": "Favorita"
        },
        {
                "pagina": "754",
                "nome": "Desafio Favorita",
                "grupo": "Favorita"
        },
        {
                "pagina": "88",
                "nome": "Ticket [3]",
                "grupo": "Ticket [3]"
        },
        {
                "pagina": "388",
                "nome": "Questionamentos[0]",
                "grupo": "Questionamentos[0]"
        },
        {
                "pagina": "380",
                "nome": "Links Auxiliares",
                "grupo": "Links Auxiliares"
        },
        {
                "pagina": "407",
                "nome": "APP Romance",
                "grupo": "APP Romance"
        },
        {
                "pagina": "382",
                "nome": "B.I APP Romance",
                "grupo": "APP Romance"
        },
        {
                "pagina": "386",
                "nome": "Logins por Equipamento",
                "grupo": "APP Romance"
        },
        {
                "pagina": "572",
                "nome": "Cobraki",
                "grupo": "Cobraki"
        },
        {
                "pagina": "567",
                "nome": "Negociações Cobraki",
                "grupo": "Cobraki"
        },
        {
                "pagina": "569",
                "nome": "Cobraki",
                "grupo": "Cobraki"
        },
        {
                "pagina": "574",
                "nome": "Assinatura Eletrônica",
                "grupo": "Assinatura Eletrônica"
        },
        {
                "pagina": "575",
                "nome": "Dashboard",
                "grupo": "Assinatura Eletrônica"
        },
        {
                "pagina": "602",
                "nome": "Assinaturas Eletronicas",
                "grupo": "Assinatura Eletrônica"
        },
        {
                "pagina": "581",
                "nome": "Comunicação MEI",
                "grupo": "Comunicação MEI"
        },
        {
                "pagina": "641",
                "nome": "Show de Prêmios",
                "grupo": "Comunicação MEI"
        },
        {
                "pagina": "673",
                "nome": "Ranking Favorita Pagos",
                "grupo": "Comunicação MEI"
        },
        {
                "pagina": "678",
                "nome": "Análise Estratégica",
                "grupo": "Análise Estratégica"
        },
        {
                "pagina": "560",
                "nome": "Dias em estoque",
                "grupo": "Análise Estratégica"
        },
        {
                "pagina": "539",
                "nome": "Análise de Inadimplência",
                "grupo": "Análise Estratégica"
        },
        {
                "pagina": "545",
                "nome": "Atendimento de Cidades",
                "grupo": "Análise Estratégica"
        },
        {
                "pagina": "548",
                "nome": "Acompanhamento de Crescimento",
                "grupo": "Análise Estratégica"
        },
        {
                "pagina": "706",
                "nome": "Estrelas Romance",
                "grupo": "Estrelas Romance"
        },
        {
                "pagina": "716",
                "nome": "Rel.Pontuação",
                "grupo": "Estrelas Romance"
        },
        {
                "pagina": "280",
                "nome": "Consulta Doc.",
                "grupo": "Acesso rápido do cabeçalho"
        },
        {
                "pagina": "60",
                "nome": "Mapa do Sistema",
                "grupo": "Acesso rápido do cabeçalho"
        }
];

    // Impede que a interface apareça dentro dos iframes do Oracle APEX.
    if (window.top !== window.self) return;

    const compararNomes = (a, b) =>
        a.nome.localeCompare(b.nome, 'pt-BR', {sensitivity: 'base', numeric: true})
        || a.grupo.localeCompare(b.grupo, 'pt-BR', {sensitivity: 'base', numeric: true})
        || Number(a.pagina) - Number(b.pagina);

    function normalizarTexto(valor) {
        return String(valor || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    }

    function somentePagina(valor) {
        const p = String(valor || '').trim();
        return /^\d{1,6}$/.test(p) && Number(p) > 0 ? String(Number(p)) : '';
    }

    function lerJSON(chave, padrao) {
        try {
            const bruto = window.localStorage.getItem(chave);
            return bruto === null ? padrao : JSON.parse(bruto);
        } catch {
            return padrao;
        }
    }

    function escreverJSON(chave, valor) {
        try {
            window.localStorage.setItem(chave, JSON.stringify(valor));
            return true;
        } catch {
            return false;
        }
    }

    function valorDoElemento(id) {
        const elemento = document.getElementById(id);
        return elemento ? String(elemento.value || '').trim() : '';
    }

    function lerParametroApex() {
        try {
            const parametro = new URL(window.location.href).searchParams.get('p');
            return parametro ? parametro.split(':') : [];
        } catch {
            return [];
        }
    }

    function obterAppId() {
        return valorDoElemento('pFlowId') || lerParametroApex()[0] || '';
    }

    function obterPaginaAtual() {
        const peloInput = valorDoElemento('pFlowStepId');
        if (peloInput) return peloInput;
        const partes = lerParametroApex();
        if (partes[1]) return partes[1];
        const classe = document.documentElement.className || '';
        const encontrado = classe.match(/(?:^|\s)page-(\d+)(?:\s|$)/i);
        return encontrado ? encontrado[1] : '';
    }

    function obterSessaoAtual() {
        const peloInput = valorDoElemento('pInstance');
        if (peloInput) return peloInput;
        const contexto = valorDoElemento('pContext');
        if (contexto) {
            const partes = contexto.split(':');
            if (partes[2]) return partes[2];
        }
        const url = lerParametroApex();
        if (url[2]) return url[2];
        for (const link of document.querySelectorAll('a[href*="f?p=2001:"]')) {
            const href = link.getAttribute('href') || '';
            const encontrado = href.match(/f\?p=2001:\d+:([^:&#]+)/i);
            if (encontrado?.[1]) return encontrado[1];
        }
        return '';
    }

    function estaNoSistema() { return obterAppId() === CONFIG.appId; }
    function estaNaPaginaInicial() {
        return estaNoSistema() && obterPaginaAtual() === CONFIG.homePageId;
    }

    function criarUrlDestino(pagina) {
        const numero = somentePagina(pagina);
        if (!numero) throw new Error('Número da página inválido.');
        const sessao = obterSessaoAtual();
        if (!sessao) throw new Error('Não foi possível identificar a sessão atual do sistema.');
        return `f?p=${CONFIG.appId}:${numero}:${sessao}::NO:::`;
    }

    function hrefSeguro(pagina) {
        try { return criarUrlDestino(pagina); } catch { return '#'; }
    }

    function lerEstadoSalvo() {
        try { return window.localStorage.getItem(CONFIG.storageAberto) === '1'; }
        catch { return false; }
    }

    function salvarEstado(aberto) {
        try { window.localStorage.setItem(CONFIG.storageAberto, aberto ? '1' : '0'); }
        catch { /* continua utilizável sem armazenamento */ }
    }

    function validarEntradas(lista) {
        if (!Array.isArray(lista)) return [];
        const usados = new Set();
        return lista.reduce((resultado, item) => {
            if (!item || typeof item !== 'object') return resultado;
            const pagina = somentePagina(item.pagina);
            const nome = String(item.nome || '').trim().slice(0, 90);
            const grupo = String(item.grupo || 'Personalizados').trim().slice(0, 150);
            if (!pagina || !nome || usados.has(pagina)) return resultado;
            usados.add(pagina);
            resultado.push({pagina, nome, grupo});
            return resultado;
        }, []);
    }

    // Conjuntos independentes dos atalhos individuais. Nunca salvam o token da sessão.
    function validarConjuntos(dados) {
        if (!Array.isArray(dados)) return [];
        const ids = new Set();
        return dados.slice(0, 200).reduce((validos, grupo) => {
            if (!grupo || typeof grupo !== 'object') return validos;
            const id = String(grupo.id || '').trim().slice(0, 90);
            const nome = String(grupo.nome || '').trim().slice(0, 90);
            if (!id || !nome || ids.has(id) || !Array.isArray(grupo.paginas)) return validos;
            const paginas = grupo.paginas.slice(0, 150).reduce((lista, entrada) => {
                if (!entrada || typeof entrada !== 'object') return lista;
                const pagina = somentePagina(entrada.pagina);
                const titulo = String(entrada.nome || '').trim().slice(0, 90);
                if (pagina && titulo) lista.push({
                    pagina, nome: titulo, vezes: Number(entrada.vezes) === 2 ? 2 : 1
                });
                return lista;
            }, []);
            if (!paginas.length) return validos;
            ids.add(id);
            validos.push({id, nome, paginas});
            return validos;
        }, []);
    }

    function novaIdConjunto() {
        return `conjunto-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    }

    function totalGuiasConjunto(conjunto) {
        return conjunto.paginas.reduce((total, item) => total + item.vezes, 0);
    }

    function textoGuias(n) { return `${n} guia${n === 1 ? '' : 's'}`; }

    function registrarMenuAtual() {
        const nav = document.querySelector('#t_TreeNav');
        if (!nav) return [];
        const itens = [];
        const paginas = new Set();
        nav.querySelectorAll('a[href]').forEach(a => {
            const href = a.getAttribute('href') || '';
            const achou = href.match(/(?:f\?p=|[?&]p=)2001:(\d+):/i);
            if (!achou) return;
            const pagina = somentePagina(achou[1]);
            const nome = String(a.textContent || '').replace(/\s+/g, ' ').trim();
            if (!pagina || !nome || paginas.has(pagina)) return;
            const partes = [];
            let li = a.closest('li');
            while (li && li !== nav) {
                li = li.parentElement?.closest('li') || null;
                if (li) {
                    const pai = Array.from(li.children).find(el => el.tagName === 'A');
                    if (pai?.textContent?.trim()) partes.unshift(pai.textContent.trim());
                }
            }
            itens.push({pagina, nome, grupo: partes.join(' / ') || nome});
            paginas.add(pagina);
        });
        return itens;
    }

    function montarCatalogo(personalizados, descobertos) {
        const mapa = new Map();
        for (const item of CATALOGO_BASE) mapa.set(item.pagina, item);
        for (const item of validarEntradas(descobertos)) {
            if (!mapa.has(item.pagina)) mapa.set(item.pagina, item);
        }
        for (const item of validarEntradas(personalizados)) mapa.set(item.pagina, item);
        return Array.from(mapa.values()).sort(compararNomes);
    }

    function interpretarNumeroDaPagina(valor) {
        const simples = somentePagina(valor);
        if (simples) return simples;
        try {
            const url = new URL(String(valor || '').trim(), window.location.href);
            if (url.origin !== window.location.origin) return '';
            const p = url.searchParams.get('p');
            const partes = p ? p.split(':') : [];
            return partes[0] === CONFIG.appId ? somentePagina(partes[1]) : '';
        } catch { return ''; }
    }

    // Lê a fonte que o próprio Sistema Romance usa nos blocos da página inicial
    // (ex.: "Estoque Romance"), para o painel usar a mesma letra e os mesmos números.
    function detectarFonteRomance() {
        const ler = elemento => {
            try { return elemento ? String(getComputedStyle(elemento).fontFamily || '').trim() : ''; }
            catch { return ''; }
        };
        const raiz = document.querySelector('.t-Body-content') || document.body;
        if (raiz && document.createTreeWalker) {
            const walker = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
            let no;
            while ((no = walker.nextNode())) {
                if (/estoque\s+romance/i.test(no.nodeValue || '')) {
                    const fonte = ler(no.parentElement);
                    if (fonte) return fonte;
                    break;
                }
            }
        }
        for (const seletor of ['.t-Card-title', '.t-Region-title', '.t-Body-content', '.t-Body', 'body']) {
            const fonte = ler(document.querySelector(seletor));
            if (fonte) return fonte;
        }
        return '';
    }

    function criarPainel() {
        if (!estaNaPaginaInicial() || document.getElementById(CONFIG.hostId)) return;

        const host = document.createElement('div');
        host.id = CONFIG.hostId;
        host.dataset.lmAtalhos = 'true';
        const fonteRomance = detectarFonteRomance();
        if (fonteRomance) host.style.setProperty('--lm-fonte-romance', fonteRomance);
        document.body.appendChild(host);
        const shadow = host.attachShadow({mode: 'open'});

        const style = document.createElement('style');
        style.textContent = `
            :host { all: initial; }
            *, *::before, *::after { box-sizing: border-box; }
            button, input, select { font: inherit; color: inherit; }
            .camada {
                --acento: #2f5bea; --acento-forte: #2148c9; --botao: #2f5bea; --botao-forte: #2148c9;
                --acento-suave: rgba(47, 91, 234, .09); --acento-borda: rgba(47, 91, 234, .30);
                --superficie: rgba(255, 255, 255, .90); --superficie-solida: #ffffff;
                --superficie-2: rgba(15, 23, 41, .035); --superficie-3: rgba(15, 23, 41, .065);
                --tinta: #111827; --tinta-2: #4b5567; --tinta-3: #8a93a5;
                --linha: rgba(15, 23, 41, .08); --linha-forte: rgba(15, 23, 41, .15);
                --perigo: #d42a48; --perigo-suave: rgba(212, 42, 72, .08);
                --ouro: #a16207; --ouro-suave: rgba(234, 179, 8, .13);
                --sucesso: #15803d;
                --sombra: 0 1px 2px rgba(15, 23, 41, .06), 0 14px 34px -10px rgba(15, 23, 41, .24), 0 40px 70px -30px rgba(15, 23, 41, .30);
                --anel: 0 0 0 3px rgba(47, 91, 234, .22);
                position: fixed; inset: 0; z-index: 2147483647;
                pointer-events: none;
                font-family: var(--lm-fonte-romance, -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, Roboto, "Helvetica Neue", Arial, sans-serif);
                color: var(--tinta); font-size: 13px; line-height: 1.4;
                -webkit-font-smoothing: antialiased;
            }
            .camada[data-tema="escuro"] {
                --acento: #6f8dff; --acento-forte: #8ea5ff; --botao: #4364e8; --botao-forte: #3654d4;
                --acento-suave: rgba(111, 141, 255, .13); --acento-borda: rgba(111, 141, 255, .38);
                --superficie: rgba(20, 24, 33, .90); --superficie-solida: #1a1f2b;
                --superficie-2: rgba(255, 255, 255, .04); --superficie-3: rgba(255, 255, 255, .08);
                --tinta: #eef1f7; --tinta-2: #aab3c4; --tinta-3: #6f7a8f;
                --linha: rgba(255, 255, 255, .08); --linha-forte: rgba(255, 255, 255, .16);
                --perigo: #ff6f86; --perigo-suave: rgba(255, 111, 134, .12);
                --ouro: #f3c552; --ouro-suave: rgba(243, 197, 82, .12);
                --sucesso: #4ade80;
                --sombra: 0 1px 2px rgba(0, 0, 0, .3), 0 16px 40px -10px rgba(0, 0, 0, .55), 0 40px 80px -30px rgba(0, 0, 0, .6);
                --anel: 0 0 0 3px rgba(111, 141, 255, .3);
            }
            .ico { display: inline-flex; flex-shrink: 0; }
            .ico svg { width: 16px; height: 16px; fill: none; stroke: currentColor;
                stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }

            /* ---------- Estrutura flutuante ---------- */
            .dock {
                position: fixed; right: 12px; bottom: 72px;
                display: flex; align-items: flex-end; gap: 8px;
                width: min(400px, calc(100vw - 12px));
                max-height: calc(100vh - 88px);
                pointer-events: none;
                transform: translateX(calc(100% - 36px));
                transition: transform 320ms cubic-bezier(.22, 1, .36, 1);
            }
            .dock.aberto { transform: translateX(0); }
            /* Tela principal: a largura acompanha o maior nome de atalho, sem sobra. */
            .dock.compacto { width: max-content; max-width: min(400px, calc(100vw - 12px)); }
            .dock.compacto .subtitulo, .dock.compacto .config-menu,
            .dock.compacto .vazio { contain: inline-size; }
            /* Reserva o espaço da barra de rolagem: a largura não pula ao abrir a engrenagem. */
            .dock.compacto .conteudo { scrollbar-gutter: stable; padding-right: 2px; }

            .guia {
                display: grid; place-items: center; flex: 0 0 36px;
                width: 36px; height: 52px; margin-bottom: 14px; padding: 0;
                border: 0; border-radius: 14px;
                background: linear-gradient(160deg, var(--botao), var(--botao-forte));
                box-shadow: 0 10px 24px -8px rgba(47, 91, 234, .65), inset 0 1px 0 rgba(255, 255, 255, .25);
                color: #fff; cursor: pointer; pointer-events: auto;
                transition: transform 160ms ease, box-shadow 160ms ease;
            }
            .guia:hover { transform: translateX(-2px); box-shadow: 0 14px 28px -8px rgba(47, 91, 234, .75), inset 0 1px 0 rgba(255, 255, 255, .25); }
            .guia .ico svg { width: 18px; height: 18px; stroke-width: 2.4; }
            .guia-icone { transition: transform 260ms cubic-bezier(.22, 1, .36, 1); }
            .dock.aberto .guia-icone { transform: rotate(180deg); }

            .painel {
                display: flex; flex-direction: column; flex: 1 1 auto;
                min-width: 0; max-height: calc(100vh - 88px);
                border: 1px solid var(--linha); border-radius: 20px;
                background: var(--superficie);
                -webkit-backdrop-filter: blur(20px) saturate(1.5);
                backdrop-filter: blur(20px) saturate(1.5);
                box-shadow: var(--sombra);
                overflow: hidden; pointer-events: none;
                opacity: 0; visibility: hidden; transform: scale(.97); transform-origin: right bottom;
                transition: opacity 220ms ease, transform 320ms cubic-bezier(.22, 1, .36, 1), visibility 0s linear 320ms;
            }
            .dock.aberto .painel {
                pointer-events: auto; opacity: 1; visibility: visible; transform: none;
                transition: opacity 220ms ease, transform 320ms cubic-bezier(.22, 1, .36, 1), visibility 0s;
            }

            /* ---------- Cabeçalho ---------- */
            .topo { padding: 14px 12px 10px 16px; flex-shrink: 0; }
            .cabecalho { display: flex; align-items: center; gap: 8px; }
            .titulo-area { flex: 1 1 auto; min-width: 0; }
            .titulo { margin: 0; font-size: 15px; line-height: 1.2; font-weight: 700; letter-spacing: -.01em; color: var(--tinta); }
            .subtitulo { margin: 2px 0 0; color: var(--tinta-3); font-size: 11px; line-height: 1.3; }
            .acoes { display: flex; gap: 2px; flex-shrink: 0; }

            /* ---------- Botões ---------- */
            .btn {
                display: inline-flex; justify-content: center; align-items: center; gap: 7px;
                min-height: 34px; padding: 0 13px; border: 1px solid transparent;
                border-radius: 10px; background: var(--superficie-3); color: var(--tinta);
                text-decoration: none; cursor: pointer; font-size: 12.5px; font-weight: 600;
                white-space: nowrap;
                transition: background 140ms, color 140ms, border-color 140ms, box-shadow 140ms, transform 140ms;
            }
            .btn:hover { background: var(--linha-forte); }
            .btn:active { transform: translateY(1px); }
            .btn:disabled { opacity: .55; cursor: default; transform: none; }
            .btn-icone {
                width: 30px; min-height: 30px; padding: 0; border-radius: 9px;
                background: transparent; color: var(--tinta-2);
            }
            .btn-icone:hover { background: var(--superficie-3); color: var(--tinta); }
            .btn-azul {
                background: var(--botao); color: #fff;
                box-shadow: 0 6px 16px -8px var(--botao), inset 0 1px 0 rgba(255, 255, 255, .18);
            }
            .btn-azul:hover { background: var(--botao-forte); }
            .btn-vermelho { background: var(--perigo-suave); color: var(--perigo); }
            .btn-vermelho:hover { background: var(--perigo); color: #fff; }
            .btn-preferido { background: var(--ouro-suave); color: var(--ouro); }
            .btn-preferido:hover { background: var(--ouro-suave); border-color: var(--ouro); }
            .btn-config .icone-config { transition: transform 300ms cubic-bezier(.22, 1, .36, 1); }
            .btn-config[aria-expanded="true"] { background: var(--acento-suave); color: var(--acento); }
            .btn-config[aria-expanded="true"] .icone-config { transform: rotate(90deg); }
            .guia:focus-visible, .btn:focus-visible, .atalho:focus-visible, .filtro:focus-visible,
            .remover-custom:focus-visible, .tema-seg button:focus-visible {
                outline: none; box-shadow: var(--anel);
            }

            /* ---------- Lista principal ---------- */
            .conteudo {
                overflow-y: auto; overscroll-behavior: contain; min-height: 0;
                padding: 4px 8px 10px; scrollbar-width: thin; scrollbar-color: var(--linha-forte) transparent;
            }
            .lista { display: grid; gap: 2px; }
            .atalho {
                display: grid; grid-template-columns: 26px minmax(0, 1fr) 14px;
                gap: 12px; align-items: center; min-height: 40px;
                padding: 7px 10px 7px 7px; width: 100%;
                border-radius: 12px; color: var(--tinta); text-decoration: none;
                transition: background 140ms;
            }
            .atalho:hover { background: var(--acento-suave); }
            .numero {
                display: grid; place-items: center; width: 26px; height: 26px;
                border-radius: 8px; background: var(--acento-suave); color: var(--acento);
                font-size: 11.5px; font-weight: 700; font-variant-numeric: tabular-nums;
                transition: background 140ms, color 140ms;
            }
            .atalho:hover .numero { background: var(--acento); color: #fff; }
            .info { display: block; min-width: 0; }
            .nome { display: block; font-size: 13px; font-weight: 600; line-height: 1.25; overflow-wrap: anywhere; }
            .grupo-atalho { display: block; margin-top: 2px; color: var(--tinta-3); font-size: 10.5px; }
            .seta-link { color: var(--tinta-3); opacity: .45; transform: translateX(-3px);
                transition: opacity 140ms, transform 140ms, color 140ms; }
            .seta-link svg { width: 14px; height: 14px; }
            .atalho:hover .seta-link { opacity: 1; transform: none; color: var(--acento); }

            .rodape { padding: 9px 14px; border-top: 1px solid var(--linha); text-align: center;
                color: var(--tinta-3); font-size: 10.5px; flex-shrink: 0; }
            .oculto { display: none !important; }
            .vazio { padding: 22px 14px; text-align: center; border: 1.5px dashed var(--linha-forte);
                border-radius: 14px; color: var(--tinta-2); font-size: 12px; line-height: 1.55; margin: 4px; }

            /* ---------- Menu da engrenagem ---------- */
            .config-menu {
                display: grid; gap: 12px; margin-top: 12px; padding: 12px;
                border: 1px solid var(--linha); border-radius: 16px; background: var(--superficie-2);
                animation: surgir 220ms cubic-bezier(.22, 1, .36, 1);
            }
            @keyframes surgir { from { opacity: 0; transform: translateY(-4px); } to { opacity: 1; transform: none; } }
            .config-secao { display: grid; gap: 8px; min-width: 0; }
            .config-linha { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
            .config-rotulo { font-size: 10.5px; font-weight: 700; letter-spacing: .06em;
                text-transform: uppercase; color: var(--tinta-3); }
            .config-menu .btn-largo { width: 100%; }
            .config-botoes { display: flex; gap: 6px; }
            .config-botoes .btn { flex: 1 1 0; min-width: 0; padding: 0 10px; }
            .config-divisor { height: 1px; background: var(--linha); }
            .config-nota { margin: 0; font-size: 10.5px; line-height: 1.45; color: var(--tinta-3); }
            .config-menu .aviso-lote { margin: 0; }
            .sub-lote { display: block; font-size: 11.5px; color: var(--tinta-2); overflow-wrap: anywhere; }
            .tema-seg { display: grid; grid-template-columns: repeat(3, 1fr); gap: 2px; padding: 3px;
                border-radius: 11px; background: var(--superficie-3); }
            .tema-seg button { display: inline-flex; align-items: center; justify-content: center; gap: 5px;
                min-height: 28px; padding: 0 6px; border: 0; border-radius: 8px; background: transparent;
                color: var(--tinta-2); font-size: 11.5px; font-weight: 600; cursor: pointer; }
            .tema-seg button .ico svg { width: 13px; height: 13px; }
            .tema-seg button[aria-pressed="true"] { background: var(--superficie-solida); color: var(--tinta);
                box-shadow: 0 1px 3px rgba(15, 23, 41, .14); }

            /* ---------- Organizar atalhos ---------- */
            .barra-acoes { display: flex; align-items: center; justify-content: space-between; gap: 9px; padding-top: 12px; }
            .contagem { font-weight: 600; font-size: 11.5px; color: var(--tinta-3); }
            .filtros { display: grid; gap: 8px; margin-top: 12px; }
            .busca { position: relative; }
            .busca .ico { position: absolute; left: 11px; top: 50%; transform: translateY(-50%); color: var(--tinta-3); pointer-events: none; }
            .busca .campo { padding-left: 34px; }
            .campo, .seletor {
                width: 100%; min-height: 36px; padding: 8px 11px;
                border: 1px solid var(--linha-forte); border-radius: 10px;
                background: var(--superficie-solida); color: var(--tinta); font-size: 12.5px;
                transition: border-color 140ms, box-shadow 140ms;
            }
            .campo:focus, .seletor:focus { outline: none; border-color: var(--acento); box-shadow: var(--anel); }
            .campo::placeholder { color: var(--tinta-3); }
            .seletor {
                appearance: none; -webkit-appearance: none; padding-right: 32px; cursor: pointer;
                background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%238a93a5' stroke-width='2.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E");
                background-repeat: no-repeat; background-position: right 11px center;
            }
            .seletor option { background: var(--superficie-solida); color: var(--tinta); }
            .filtro-linha { display: flex; gap: 7px; }
            .abas-filtro { display: grid; grid-template-columns: repeat(3, 1fr); gap: 2px; padding: 3px;
                border-radius: 11px; background: var(--superficie-3); }
            .filtro {
                min-height: 28px; border: 0; border-radius: 8px; background: transparent;
                color: var(--tinta-2); font-size: 12px; font-weight: 600; cursor: pointer;
            }
            .filtro.ativo { background: var(--superficie-solida); color: var(--tinta); box-shadow: 0 1px 3px rgba(15, 23, 41, .14); }
            .aviso { margin: 10px 4px 6px; font-size: 11.5px; color: var(--tinta-3); }
            .aviso.erro { color: var(--perigo); }
            .catalogo { display: grid; gap: 2px; }
            .opcao {
                display: flex; align-items: center; gap: 11px;
                padding: 9px 10px; border-radius: 12px; cursor: pointer;
                transition: background 140ms;
            }
            .opcao:hover { background: var(--superficie-2); }
            .opcao:has(input:checked) { background: var(--acento-suave); }
            .opcao input[type="checkbox"] {
                appearance: none; -webkit-appearance: none; flex-shrink: 0;
                width: 18px; height: 18px; margin: 0; border-radius: 6px;
                border: 1.5px solid var(--linha-forte); background: var(--superficie-solida);
                cursor: pointer; transition: background 140ms, border-color 140ms;
                background-position: center; background-repeat: no-repeat;
            }
            .opcao input[type="checkbox"]:checked {
                border-color: var(--acento); background-color: var(--acento);
                background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='white' stroke-width='3.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M20 6 9 17l-5-5'/%3E%3C/svg%3E");
            }
            .opcao input[type="checkbox"]:focus-visible { outline: none; box-shadow: var(--anel); }
            .opcao-info { min-width: 0; flex: 1; }
            .opcao-nome { display: block; color: var(--tinta); font-weight: 600; font-size: 12.5px; overflow-wrap: anywhere; }
            .opcao-grupo { display: block; color: var(--tinta-3); font-size: 10.5px; margin-top: 2px; overflow-wrap: anywhere; }
            .pagina-chip { background: var(--superficie-3); border-radius: 6px; padding: 3px 7px;
                font-size: 10.5px; font-weight: 600; color: var(--tinta-2); white-space: nowrap;
                font-variant-numeric: tabular-nums; }
            .remover-custom {
                display: grid; place-items: center; width: 26px; height: 26px; padding: 0;
                border: 0; border-radius: 8px; background: transparent; color: var(--tinta-3); cursor: pointer;
            }
            .remover-custom .ico svg { width: 14px; height: 14px; }
            .remover-custom:hover { background: var(--perigo-suave); color: var(--perigo); }
            .secao-custom { margin-top: 14px; padding: 14px; border: 1px solid var(--linha);
                border-radius: 16px; background: var(--superficie-2); }
            .secao-custom h3 { margin: 0 0 10px; font-size: 12.5px; font-weight: 700; color: var(--tinta); }
            .secao-custom .aviso { margin: 9px 0 0; }
            .form-custom { display: grid; gap: 8px; }
            .form-custom .btn { justify-self: start; }
            .gerenciar-rodape { margin: 12px 4px 4px; color: var(--tinta-3); font-size: 10.5px; line-height: 1.5; }

            /* ---------- Conjuntos ---------- */
            .aviso-lote { margin: 8px 2px 0; font-size: 11.5px; line-height: 1.45; color: var(--sucesso); }
            .aviso-lote.erro { color: var(--perigo); }
            .grupo-lote { display: grid; gap: 10px; padding: 14px; border: 1px solid var(--linha);
                background: var(--superficie-2); border-radius: 16px; }
            .grupo-titulo { font-size: 13.5px; color: var(--tinta); font-weight: 700; margin: 0; overflow-wrap: anywhere; }
            .grupo-sub { font-size: 11.5px; color: var(--tinta-2); line-height: 1.55; overflow-wrap: anywhere; }
            .grupo-topo { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; }
            .grupo-botoes { display: flex; gap: 6px; flex-wrap: wrap; }
            .grupo-botoes .btn:not(.botao-grande) { min-height: 30px; padding: 0 10px; font-size: 12px; }
            .botao-grande { flex: 1 1 100%; }
            .grupo-botoes .btn.btn-excluir { width: 30px; padding: 0; margin-left: auto; }
            .chip-principal { background: var(--ouro-suave); color: var(--ouro); }
            .conteudo > .lista + .vazio, .conteudo > .vazio + .lista { margin-top: 8px; }
            .conteudo .lista:has(.grupo-lote) { gap: 10px; padding: 4px; }

            /* ---------- Editor de conjunto ---------- */
            .form-lote { display: grid; gap: 12px; padding: 4px; }
            .campo-label { display: grid; gap: 6px; font-size: 11.5px; font-weight: 600; color: var(--tinta-2); min-width: 0; }
            .secao-lote { display: grid; gap: 10px; padding: 14px; border: 1px solid var(--linha);
                border-radius: 16px; background: var(--superficie-2); }
            .secao-titulo { margin: 0; font-size: 12.5px; font-weight: 700; color: var(--tinta); }
            .editor-duas { display: grid; grid-template-columns: 1fr 104px; gap: 8px; }
            .item-lote { display: grid; gap: 9px; padding: 12px; border: 1px solid var(--linha);
                border-radius: 14px; background: var(--superficie-solida); }
            .item-lote-topo { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
            .item-lote-topo .btn { min-height: 28px; padding: 0 9px; font-size: 11.5px; }
            .numero-lote { font-size: 10.5px; color: var(--tinta-3); font-weight: 700; letter-spacing: .05em; text-transform: uppercase; }
            .item-lote .campo, .item-lote .seletor { min-height: 32px; padding-top: 6px; padding-bottom: 6px; }
            .lote-rodape { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 4px; }
            .lote-rodape .btn-azul { flex: 1; }
            .selecionar-lote { width: 100%; }

            @media (max-width: 520px) {
                .dock { right: 6px; bottom: 62px; max-height: calc(100vh - 72px); }
                .painel { max-height: calc(100vh - 72px); }
                .guia { height: 48px; }
            }
            @media (prefers-reduced-motion: reduce) {
                .dock, .painel, .guia, .guia-icone, .atalho, .seta-link, .config-menu, .icone-config {
                    transition: none !important; animation: none !important;
                }
            }
        `;

        function el(tag, classe, texto) {
            const elemento = document.createElement(tag);
            if (classe) elemento.className = classe;
            if (texto !== undefined) elemento.textContent = texto;
            return elemento;
        }
        // Ícones de traço (desenhos fixos, sem dados externos).
        const ICONES = {
            'chevron-left': '<path d="m15 18-6-6 6-6"/>',
            'chevron-right': '<path d="m9 18 6-6-6-6"/>',
            'seta-voltar': '<path d="M19 12H5"/><path d="m12 19-7-7 7-7"/>',
            'externo': '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
            'fechar': '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
            'engrenagem': '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
            'mais': '<path d="M12 5v14"/><path d="M5 12h14"/>',
            'abrir': '<path d="M6 4.5v15a1 1 0 0 0 1.5.86l12.4-7.5a1 1 0 0 0 0-1.72L7.5 3.64A1 1 0 0 0 6 4.5z"/>',
            'camadas': '<path d="m12 2 9 5-9 5-9-5 9-5z"/><path d="m3 12 9 5 9-5"/><path d="m3 17 9 5 9-5"/>',
            'busca': '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
            'lixeira': '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>',
            'editar': '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z"/>',
            'estrela': '<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1L12 2z"/>',
            'confirmar': '<path d="M20 6 9 17l-5-5"/>',
            'sol': '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
            'lua': '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
            'monitor': '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/>'
        };
        function icone(nome, classe = '') {
            const span = el('span', `ico${classe ? ` ${classe}` : ''}`);
            span.setAttribute('aria-hidden', 'true');
            span.innerHTML = `<svg viewBox="0 0 24 24">${ICONES[nome] || ''}</svg>`;
            return span;
        }
        function botao(texto, classe, titulo, nomeIcone) {
            const b = el('button', classe);
            b.type = 'button';
            if (nomeIcone) b.appendChild(icone(nomeIcone));
            if (texto) b.appendChild(el('span', '', texto));
            if (titulo) { b.title = titulo; b.setAttribute('aria-label', titulo); }
            return b;
        }

        const camada = el('div', 'camada');
        const dock = el('div', 'dock');
        const guia = botao('', 'guia', 'Mostrar atalhos rápidos');
        guia.appendChild(icone('chevron-left', 'guia-icone'));
        guia.setAttribute('aria-expanded', 'false');

        const painel = el('aside', 'painel');
        painel.id = 'lm-atalhos-painel';
        painel.setAttribute('aria-label', 'Atalhos rápidos do sistema');
        guia.setAttribute('aria-controls', painel.id);
        const topo = el('div', 'topo');
        const conteudo = el('div', 'conteudo');
        const rodape = el('div', 'rodape', 'As páginas usam automaticamente a sessão atual do Oracle APEX.');
        painel.append(topo, conteudo, rodape);
        dock.append(guia, painel);
        camada.appendChild(dock);
        shadow.append(style, camada);

        let ativos = new Set((() => {
            const dados = lerJSON(CONFIG.storageAtivos, null);
            return Array.isArray(dados) ? dados.map(somentePagina).filter(Boolean) : PAGINAS_PRINCIPAIS;
        })());
        let personalizados = validarEntradas(lerJSON(CONFIG.storagePersonalizados, []));
        let descobertos = validarEntradas(lerJSON(CONFIG.storageDescobertos, []));
        let catalogo = montarCatalogo(personalizados, descobertos);
        let aberto = lerEstadoSalvo();
        let tela = 'ativos';
        let menuConfigAberto = false;
        // Tema visual do painel: claro (padrão), escuro ou automático (segue o Windows).
        const CHAVE_TEMA = 'lm-apex-atalhos-tema-v1';
        let tema = (() => {
            try {
                const salvo = window.localStorage.getItem(CHAVE_TEMA);
                return ['claro', 'escuro', 'sistema'].includes(salvo) ? salvo : 'claro';
            } catch { return 'claro'; }
        })();
        const consultaEscuro = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
        function aplicarTema() {
            const escuro = tema === 'escuro' || (tema === 'sistema' && Boolean(consultaEscuro?.matches));
            camada.dataset.tema = escuro ? 'escuro' : 'claro';
        }
        function mudarTema(novo) {
            tema = novo;
            try { window.localStorage.setItem(CHAVE_TEMA, novo); } catch { /* segue sem salvar */ }
            aplicarTema();
        }
        consultaEscuro?.addEventListener?.('change', aplicarTema);
        aplicarTema();
        let busca = '';
        let filtro = 'todos';
        let area = 'todas';
        let conjuntos = validarConjuntos(lerJSON(CONFIG.storageConjuntos, []));
        let conjuntoPrincipal = (() => {
            try { return window.localStorage.getItem(CONFIG.storageConjuntoPrincipal) || ''; }
            catch { return ''; }
        })();
        let rascunhoConjunto = null;
        if (!conjuntos.some(grupo => grupo.id === conjuntoPrincipal)) {
            conjuntoPrincipal = conjuntos[0]?.id || '';
        }


        function atualizarCatalogo() { catalogo = montarCatalogo(personalizados, descobertos); }
        function salvarAtivos() { escreverJSON(CONFIG.storageAtivos, Array.from(ativos)); }
        function salvarPersonalizados() { escreverJSON(CONFIG.storagePersonalizados, personalizados); }
        function salvarConjuntos() {
            return escreverJSON(CONFIG.storageConjuntos, conjuntos);
        }

        function salvarPrincipal(id) {
            conjuntoPrincipal = id;
            try { window.localStorage.setItem(CONFIG.storageConjuntoPrincipal, id); return true; }
            catch { return false; }
        }

        // As chamadas são todas síncronas e acontecem dentro do clique do usuário:
        // temporizadores e awaits fariam o navegador bloquear mais abas.
        function abrirConjunto(conjunto, mensagem) {
            let enderecos;
            try {
                enderecos = conjunto.paginas.flatMap(item =>
                    Array.from({length: item.vezes}, () =>
                        new URL(criarUrlDestino(item.pagina), window.location.href).href));
            } catch (erro) {
                mensagem(erro.message, true);
                return;
            }
            let abertas = 0;
            let bloqueadas = 0;
            for (const endereco of enderecos) {
                let abriu = false;
                // Usa a API do Tampermonkey quando o Script Mestre a disponibiliza.
                if (typeof GM_openInTab === 'function') {
                    try {
                        const aba = GM_openInTab(endereco, {active: false, insert: true});
                        abriu = Boolean(aba);
                    } catch { /* Recorre à abertura normal do navegador. */ }
                }
                if (!abriu) {
                    try {
                        const aba = window.open(endereco, '_blank');
                        if (aba) {
                            try { aba.opener = null; } catch { /* Mesmo domínio, mas continue. */ }
                            abriu = true;
                        }
                    } catch { /* Abertura bloqueada. */ }
                }
                if (abriu) abertas++;
                else { bloqueadas = enderecos.length - abertas; break; }
            }
            if (bloqueadas) {
                mensagem(`Foram abertas ${abertas} de ${enderecos.length} guias. Libere pop-ups e redirecionamentos deste site no navegador e tente novamente. Ao repetir, as guias já abertas serão abertas de novo.`, true);
            } else {
                mensagem(`${enderecos.length} guia${enderecos.length !== 1 ? 's' : ''} solicitada${enderecos.length !== 1 ? 's' : ''} do conjunto “${conjunto.nome}”.`, false);
            }
        }

        function criarAvisoLote() {
            const aviso = el('p', 'aviso-lote oculto');
            return {
                elemento: aviso,
                mostrar(texto, erro = false) {
                    aviso.textContent = texto;
                    aviso.classList.remove('oculto');
                    aviso.classList.toggle('erro', erro);
                }
            };
        }

        function atualizaMenu() {
            const lidos = registrarMenuAtual();
            if (!lidos.length) return;
            const atual = new Map(descobertos.map(x => [x.pagina, x]));
            let mudou = false;
            for (const item of lidos) {
                if (CATALOGO_BASE.some(x => x.pagina === item.pagina)) continue;
                const anterior = atual.get(item.pagina);
                if (!anterior || anterior.nome !== item.nome || anterior.grupo !== item.grupo) {
                    atual.set(item.pagina, item); mudou = true;
                }
            }
            if (mudou) {
                descobertos = Array.from(atual.values());
                escreverJSON(CONFIG.storageDescobertos, descobertos);
                atualizarCatalogo();
                renderizar();
            }
        }

        function atualizarPainel(novoEstado, salvar = true) {
            aberto = Boolean(novoEstado);
            dock.classList.toggle('aberto', aberto);
            guia.setAttribute('aria-expanded', String(aberto));
            guia.title = aberto ? 'Ocultar atalhos rápidos' : 'Mostrar atalhos rápidos';
            guia.setAttribute('aria-label', guia.title);
            painel.setAttribute('aria-hidden', String(!aberto));
            painel.inert = !aberto;
            if (salvar) salvarEstado(aberto);
        }

        function mudarTela(proxima) {
            if (proxima !== tela) menuConfigAberto = false;
            tela = proxima;
            renderizar();
            conteudo.scrollTop = 0;
        }

        function criarLink(item, indice, repetidos) {
            const link = el('a', 'atalho');
            link.href = hrefSeguro(item.pagina);
            link.dataset.pagina = item.pagina;
            link.title = `Abrir ${item.nome} — ${item.grupo}`;
            const numero = el('span', 'numero', String(indice + 1));
            const info = el('span', 'info');
            info.appendChild(el('span', 'nome', item.nome));
            if (repetidos.get(normalizarTexto(item.nome)) > 1) {
                info.appendChild(el('span', 'grupo-atalho', `${item.grupo} • Página ${item.pagina}`));
            }
            link.append(numero, info, icone('chevron-right', 'seta-link'));
            return link;
        }

        function renderAtivos() {
            topo.replaceChildren(); conteudo.replaceChildren();
            const cabecalho = el('div', 'cabecalho');
            const tituloArea = el('div', 'titulo-area');
            tituloArea.append(el('h2', 'titulo', 'Atalhos rápidos'),
                el('p', 'subtitulo', 'Ordem alfabética'));
            const acoes = el('div', 'acoes');
            const inicio = el('a', 'btn btn-icone');
            inicio.appendChild(icone('externo'));
            inicio.href = hrefSeguro(CONFIG.homePageId);
            inicio.target = '_blank';
            inicio.rel = 'noopener noreferrer';
            inicio.title = 'Abrir Início em nova aba';
            inicio.setAttribute('aria-label', inicio.title);
            const fechar = botao('', 'btn btn-icone', 'Ocultar painel', 'fechar');
            fechar.addEventListener('click', () => atualizarPainel(false));

            // Engrenagem: reúne contagem, "Adicionar / organizar", abertura em lote e tema.
            const engrenagem = botao('', 'btn btn-icone btn-config', 'Configurações dos atalhos');
            engrenagem.appendChild(icone('engrenagem', 'icone-config'));
            engrenagem.setAttribute('aria-expanded', String(menuConfigAberto));
            engrenagem.setAttribute('aria-controls', 'lm-atalhos-config');
            acoes.append(inicio, engrenagem, fechar); cabecalho.append(tituloArea, acoes);
            topo.append(cabecalho);

            const selecionados = catalogo.filter(x => ativos.has(x.pagina)).sort(compararNomes);
            const principal = conjuntos.find(g => g.id === conjuntoPrincipal) || null;

            const menu = el('div', `config-menu${menuConfigAberto ? '' : ' oculto'}`);
            menu.id = 'lm-atalhos-config';

            const secaoAtalhos = el('div', 'config-secao');
            const linhaAtalhos = el('div', 'config-linha');
            linhaAtalhos.append(el('span', 'config-rotulo', 'Atalhos'),
                el('span', 'pagina-chip', `${selecionados.length} ativo${selecionados.length === 1 ? '' : 's'}`));
            const configurar = botao('Adicionar / organizar', 'btn btn-azul btn-largo', 'Escolher atalhos visíveis', 'mais');
            configurar.addEventListener('click', () => mudarTela('gerenciar'));
            secaoAtalhos.append(linhaAtalhos, configurar);

            const secaoLote = el('div', 'config-secao');
            const linhaLote = el('div', 'config-linha');
            linhaLote.append(el('span', 'config-rotulo', 'Abertura em lote'));
            if (principal) linhaLote.append(el('span', 'pagina-chip', textoGuias(totalGuiasConjunto(principal))));
            const subLote = el('span', 'sub-lote', principal
                ? `Principal: ${principal.nome}`
                : 'Configure páginas para abrir com um clique');
            const botoesLote = el('div', 'config-botoes');
            const abrirLote = botao(principal ? 'Abrir' : 'Criar', 'btn btn-azul',
                principal ? `Abrir todas as páginas de ${principal.nome}` : 'Criar primeiro conjunto',
                principal ? 'abrir' : 'mais');
            const gerenciarLotes = botao('Conjuntos', 'btn', 'Criar, editar e organizar conjuntos', 'camadas');
            const avisoLote = criarAvisoLote();
            abrirLote.addEventListener('click', () => {
                if (principal) abrirConjunto(principal, avisoLote.mostrar);
                else mudarTela('conjuntos');
            });
            gerenciarLotes.addEventListener('click', () => mudarTela('conjuntos'));
            botoesLote.append(abrirLote, gerenciarLotes);
            secaoLote.append(linhaLote, subLote, botoesLote, avisoLote.elemento);

            const secaoTema = el('div', 'config-secao');
            const seletorTema = el('div', 'tema-seg');
            seletorTema.setAttribute('role', 'group');
            seletorTema.setAttribute('aria-label', 'Tema do painel');
            [['claro', 'Claro', 'sol'], ['escuro', 'Escuro', 'lua'], ['sistema', 'Auto', 'monitor']].forEach(([valor, nome, ic]) => {
                const b = botao(nome, '', valor === 'sistema' ? 'Seguir o tema do Windows' : `Tema ${nome.toLowerCase()}`, ic);
                b.dataset.tema = valor;
                b.setAttribute('aria-pressed', String(tema === valor));
                b.addEventListener('click', () => {
                    mudarTema(valor);
                    seletorTema.querySelectorAll('button').forEach(x =>
                        x.setAttribute('aria-pressed', String(x.dataset.tema === tema)));
                });
                seletorTema.appendChild(b);
            });
            secaoTema.append(el('span', 'config-rotulo', 'Tema'), seletorTema);

            menu.append(secaoAtalhos, el('div', 'config-divisor'), secaoLote,
                el('div', 'config-divisor'), secaoTema,
                el('div', 'config-divisor'),
                el('p', 'config-nota', 'As páginas usam automaticamente a sessão atual do Oracle APEX.'));
            topo.append(menu);

            engrenagem.addEventListener('click', () => {
                menuConfigAberto = !menuConfigAberto;
                menu.classList.toggle('oculto', !menuConfigAberto);
                engrenagem.setAttribute('aria-expanded', String(menuConfigAberto));
            });

            if (!selecionados.length) {
                conteudo.appendChild(el('div', 'vazio', 'Nenhum atalho ativo. Abra a engrenagem e clique em “Adicionar / organizar”.'));
            } else {
                const nomes = new Map();
                selecionados.forEach(item => {
                    const chave = normalizarTexto(item.nome);
                    nomes.set(chave, (nomes.get(chave) || 0) + 1);
                });
                const lista = el('nav', 'lista');
                lista.setAttribute('aria-label', 'Atalhos ativos em ordem alfabética');
                selecionados.forEach((item, i) => lista.appendChild(criarLink(item, i, nomes)));
                conteudo.appendChild(lista);
            }
            // O aviso da sessão agora fica dentro da engrenagem.
            rodape.textContent = '';
        }

        function gerarAreas() {
            const nomes = Array.from(new Set(catalogo.map(x => x.grupo.split(' / ')[0])));
            return nomes.sort((a, b) => a.localeCompare(b, 'pt-BR', {sensitivity: 'base'}));
        }

        function renderGerenciar() {
            const posicaoScroll = conteudo.scrollTop;
            topo.replaceChildren(); conteudo.replaceChildren();
            const cabecalho = el('div', 'cabecalho');
            const tituloArea = el('div', 'titulo-area');
            tituloArea.append(el('h2', 'titulo', 'Escolher atalhos'),
                el('p', 'subtitulo', 'Marque para exibir • Desmarque para ocultar'));
            const voltar = botao('', 'btn btn-icone', 'Voltar aos atalhos ativos', 'seta-voltar');
            voltar.addEventListener('click', () => mudarTela('ativos'));
            const fechar = botao('', 'btn btn-icone', 'Ocultar painel', 'fechar');
            fechar.addEventListener('click', () => atualizarPainel(false));
            cabecalho.append(voltar, tituloArea, fechar);

            const filtros = el('div', 'filtros');
            const caixaBusca = el('div', 'busca');
            const pesquisa = el('input', 'campo');
            pesquisa.type = 'search'; pesquisa.placeholder = 'Buscar página, nome ou setor...';
            pesquisa.value = busca;
            pesquisa.setAttribute('aria-label', 'Pesquisar atalhos disponíveis');
            pesquisa.addEventListener('input', () => { busca = pesquisa.value; renderListaGerenciar(); });
            const linha = el('div', 'filtro-linha');
            const selecaoArea = el('select', 'seletor');
            selecaoArea.setAttribute('aria-label', 'Filtrar por área');
            const opcaoTodas = el('option', '', 'Todas as áreas');
            opcaoTodas.value = 'todas'; selecaoArea.appendChild(opcaoTodas);
            gerarAreas().forEach(nome => {
                const opt = el('option', '', nome);
                opt.value = nome; selecaoArea.appendChild(opt);
            });
            if (area !== 'todas' && !gerarAreas().includes(area)) area = 'todas';
            selecaoArea.value = area;
            selecaoArea.addEventListener('change', () => { area = selecaoArea.value; renderListaGerenciar(); });
            linha.appendChild(selecaoArea);
            const abas = el('div', 'abas-filtro');
            [['todos', 'Todos'], ['ativos', 'Ativos'], ['ocultos', 'Ocultos']].forEach(([valor, nome]) => {
                const b = botao(nome, `filtro${filtro === valor ? ' ativo' : ''}`);
                b.dataset.filtro = valor;
                b.setAttribute('aria-pressed', String(filtro === valor));
                b.addEventListener('click', () => {
                    filtro = valor;
                    abas.querySelectorAll('.filtro').forEach(x => {
                        const ativo = x.dataset.filtro === filtro;
                        x.classList.toggle('ativo', ativo);
                        x.setAttribute('aria-pressed', String(ativo));
                    });
                    renderListaGerenciar();
                });
                abas.appendChild(b);
            });
            caixaBusca.append(icone('busca'), pesquisa);
            filtros.append(caixaBusca, linha, abas);
            topo.append(cabecalho, filtros);

            const quantidade = el('p', 'aviso');
            const lista = el('div', 'catalogo');
            lista.setAttribute('aria-label', 'Catálogo de atalhos');
            const secao = el('section', 'secao-custom');
            secao.appendChild(el('h3', '', 'Cadastrar uma página manualmente'));
            const formulario = el('form', 'form-custom');
            const nome = el('input', 'campo');
            nome.type = 'text'; nome.maxLength = 90; nome.placeholder = 'Nome do novo atalho'; nome.required = true;
            nome.setAttribute('aria-label', 'Nome do novo atalho');
            const pagina = el('input', 'campo');
            pagina.type = 'text'; pagina.placeholder = 'Nº da página ou link f?p=2001:...'; pagina.required = true;
            pagina.setAttribute('aria-label', 'Número ou link da página');
            const adicionar = botao('Salvar e ativar', 'btn btn-azul', '', 'mais');
            adicionar.type = 'submit';
            const aviso = el('p', 'aviso', 'Use o número de página do Oracle APEX (ex.: 280) ou seu link interno.');
            formulario.append(nome, pagina, adicionar);
            secao.append(formulario, aviso);
            formulario.addEventListener('submit', event => {
                event.preventDefault();
                const numero = interpretarNumeroDaPagina(pagina.value);
                const texto = nome.value.trim();
                if (!texto || !numero) {
                    aviso.textContent = 'Informe um nome e uma página válida do mesmo sistema (aplicativo 2001).';
                    aviso.classList.add('erro'); return;
                }
                const existente = catalogo.find(x => x.pagina === numero);
                if (existente) {
                    ativos.add(numero); salvarAtivos();
                    aviso.textContent = `“${existente.nome}” já existe no catálogo e foi ativado.`;
                } else {
                    personalizados.push({pagina: numero, nome: texto.slice(0, 90), grupo: 'Personalizados'});
                    salvarPersonalizados(); ativos.add(numero); salvarAtivos(); atualizarCatalogo();
                    aviso.textContent = `“${texto}” foi salvo e ativado.`;
                }
                aviso.classList.remove('erro');
                formulario.reset();
                // Conserva o formulário e a busca para continuar adicionando outras páginas.
                atualizarSeletorArea(selecaoArea);
                renderListaGerenciar();
            });
            conteudo.append(quantidade, lista, secao,
                el('p', 'gerenciar-rodape', 'As escolhas ficam salvas neste navegador. Páginas que surgirem no menu do sistema também serão adicionadas ao catálogo como ocultas.'));

            function atualizarSeletorArea(seletor) {
                const escolhido = seletor.value;
                seletor.replaceChildren();
                const t = el('option', '', 'Todas as áreas'); t.value = 'todas'; seletor.append(t);
                gerarAreas().forEach(v => { const op = el('option', '', v); op.value = v; seletor.append(op); });
                seletor.value = Array.from(seletor.options).some(op => op.value === escolhido) ? escolhido : 'todas';
                area = seletor.value;
            }

            function renderListaGerenciar() {
                const anterior = lista.scrollTop;
                lista.replaceChildren();
                const termo = normalizarTexto(busca.trim());
                const filtrados = catalogo.filter(item => {
                    if (area !== 'todas' && item.grupo.split(' / ')[0] !== area) return false;
                    if (filtro === 'ativos' && !ativos.has(item.pagina)) return false;
                    if (filtro === 'ocultos' && ativos.has(item.pagina)) return false;
                    return !termo || normalizarTexto(`${item.nome} ${item.grupo} ${item.pagina}`).includes(termo);
                });
                const ativosConhecidos = catalogo.filter(x => ativos.has(x.pagina)).length;
                quantidade.textContent = `${ativosConhecidos} ativo${ativosConhecidos === 1 ? '' : 's'} • ${catalogo.length - ativosConhecidos} oculto${catalogo.length - ativosConhecidos === 1 ? '' : 's'} • ${filtrados.length} resultado${filtrados.length === 1 ? '' : 's'}`;
                if (!filtrados.length) lista.append(el('div', 'vazio', 'Nenhum caminho encontrado para este filtro.'));
                for (const item of filtrados) {
                    const linha = el('label', 'opcao');
                    const check = el('input');
                    check.type = 'checkbox'; check.checked = ativos.has(item.pagina);
                    check.setAttribute('aria-label', `Exibir ${item.nome} (página ${item.pagina})`);
                    check.addEventListener('change', () => {
                        if (check.checked) ativos.add(item.pagina);
                        else ativos.delete(item.pagina);
                        salvarAtivos();
                        const y = conteudo.scrollTop;
                        renderListaGerenciar();
                        conteudo.scrollTop = y;
                    });
                    const info = el('span', 'opcao-info');
                    info.append(el('span', 'opcao-nome', item.nome), el('span', 'opcao-grupo', item.grupo));
                    linha.append(check, info, el('span', 'pagina-chip', `P. ${item.pagina}`));
                    if (personalizados.some(x => x.pagina === item.pagina)) {
                        const remover = botao('', 'remover-custom', `Excluir atalho personalizado ${item.nome}`, 'lixeira');
                        remover.addEventListener('click', e => {
                            e.preventDefault(); e.stopPropagation();
                            if (!window.confirm(`Excluir o atalho personalizado “${item.nome}”?`)) return;
                            personalizados = personalizados.filter(x => x.pagina !== item.pagina);
                            ativos.delete(item.pagina); salvarAtivos(); salvarPersonalizados();
                            atualizarCatalogo();
                            atualizarSeletorArea(selecaoArea);
                            renderListaGerenciar();
                        });
                        linha.append(remover);
                    }
                    lista.append(linha);
                }
                lista.scrollTop = anterior;
            }

            renderListaGerenciar();
            conteudo.scrollTop = posicaoScroll;
            rodape.textContent = 'Selecione somente os caminhos que deseja no painel principal.';
        }

        function criarCabecalhoLote(titulo, subtitulo, voltarPara) {
            const cabecalho = el('div', 'cabecalho');
            const tituloArea = el('div', 'titulo-area');
            tituloArea.append(el('h2', 'titulo', titulo), el('p', 'subtitulo', subtitulo));
            const voltar = botao('', 'btn btn-icone', 'Voltar', 'seta-voltar');
            voltar.addEventListener('click', () => mudarTela(voltarPara));
            const fechar = botao('', 'btn btn-icone', 'Ocultar painel', 'fechar');
            fechar.addEventListener('click', () => atualizarPainel(false));
            cabecalho.append(voltar, tituloArea, fechar);
            topo.appendChild(cabecalho);
        }

        function editarConjunto(id = '') {
            const existente = conjuntos.find(g => g.id === id);
            rascunhoConjunto = existente
                ? {id: existente.id, nome: existente.nome, paginas: existente.paginas.map(x => ({...x}))}
                : {id: novaIdConjunto(), nome: '', paginas: []};
            mudarTela('editor-lote');
        }

        function renderConjuntos() {
            topo.replaceChildren(); conteudo.replaceChildren();
            criarCabecalhoLote('Abrir várias páginas', 'Conjuntos salvos • Cada página em sua própria guia', 'ativos');
            const barra = el('div', 'barra-acoes');
            barra.append(el('span', 'contagem', `${conjuntos.length} conjunto${conjuntos.length !== 1 ? 's' : ''} salvo${conjuntos.length !== 1 ? 's' : ''}`));
            const adicionar = botao('Novo conjunto', 'btn btn-azul', '', 'mais');
            adicionar.addEventListener('click', () => editarConjunto());
            barra.append(adicionar);
            topo.appendChild(barra);
            const aviso = criarAvisoLote();
            topo.appendChild(aviso.elemento);
            if (!conjuntos.length) {
                conteudo.appendChild(el('div', 'vazio', 'Nenhum conjunto criado. Escolha um nome e as páginas para abrir todas em um clique.'));
            }
            const lista = el('div', 'lista');
            const ordenados = [...conjuntos].sort((a, b) =>
                a.nome.localeCompare(b.nome, 'pt-BR', {sensitivity: 'base', numeric: true}));
            for (const grupo of ordenados) {
                const item = el('section', 'grupo-lote');
                const superior = el('div', 'grupo-topo');
                const titulo = el('h3', 'grupo-titulo', grupo.nome);
                const ehPrincipal = grupo.id === conjuntoPrincipal;
                const marcador = el('span', `pagina-chip${ehPrincipal ? ' chip-principal' : ''}`,
                    ehPrincipal ? '★ Principal' : textoGuias(totalGuiasConjunto(grupo)));
                superior.append(titulo, marcador);
                const resumo = el('div', 'grupo-sub',
                    grupo.paginas.map(p => `${p.nome} (P. ${p.pagina}${p.vezes === 2 ? ', 2x' : ''})`).join(' • '));
                const botoes = el('div', 'grupo-botoes');
                const abrir = botao(`Abrir ${textoGuias(totalGuiasConjunto(grupo))}`, 'btn btn-azul botao-grande',
                    `Abrir todas as páginas do conjunto ${grupo.nome}`, 'abrir');
                abrir.addEventListener('click', () => abrirConjunto(grupo, aviso.mostrar));
                const editar = botao('Editar', 'btn', '', 'editar');
                editar.addEventListener('click', () => editarConjunto(grupo.id));
                const preferir = botao(ehPrincipal ? 'Principal' : 'Tornar principal',
                    'btn btn-preferido', 'Usar este conjunto no botão principal dos atalhos rápidos', 'estrela');
                preferir.disabled = grupo.id === conjuntoPrincipal;
                preferir.addEventListener('click', () => {
                    if (!salvarPrincipal(grupo.id)) {
                        aviso.mostrar('Não foi possível guardar o conjunto principal neste navegador.', true);
                        return;
                    }
                    renderConjuntos();
                });
                const excluir = botao('', 'btn btn-vermelho btn-excluir', `Excluir o conjunto ${grupo.nome}`, 'lixeira');
                excluir.addEventListener('click', () => {
                    if (!window.confirm(`Excluir o conjunto “${grupo.nome}”? Os atalhos individuais continuarão como estão.`)) return;
                    const anterior = conjuntos;
                    conjuntos = conjuntos.filter(x => x.id !== grupo.id);
                    if (!salvarConjuntos()) {
                        conjuntos = anterior;
                        aviso.mostrar('Não foi possível excluir: armazenamento indisponível.', true);
                        return;
                    }
                    if (conjuntoPrincipal === grupo.id) salvarPrincipal(conjuntos[0]?.id || '');
                    renderConjuntos();
                });
                botoes.append(abrir, editar, preferir, excluir);
                item.append(superior, resumo, botoes);
                lista.appendChild(item);
            }
            conteudo.appendChild(lista);
            rodape.textContent = 'Os conjuntos ficam salvos neste navegador. Links usam a sessão atual do Oracle APEX.';
        }

        function renderEditorLote() {
            if (!rascunhoConjunto) { mudarTela('conjuntos'); return; }
            topo.replaceChildren(); conteudo.replaceChildren();
            const existente = conjuntos.some(g => g.id === rascunhoConjunto.id);
            criarCabecalhoLote(existente ? 'Editar conjunto' : 'Novo conjunto',
                'Personalize as páginas, seus nomes e a quantidade de guias', 'conjuntos');
            const aviso = criarAvisoLote();
            const formulario = el('div', 'form-lote');
            const campoGrupo = el('label', 'campo-label', 'Nome deste conjunto');
            const nomeGrupo = el('input', 'campo');
            nomeGrupo.type = 'text'; nomeGrupo.maxLength = 90;
            nomeGrupo.placeholder = 'Ex.: Início do expediente';
            nomeGrupo.value = rascunhoConjunto.nome;
            nomeGrupo.addEventListener('input', () => { rascunhoConjunto.nome = nomeGrupo.value; });
            campoGrupo.appendChild(nomeGrupo);
            formulario.append(campoGrupo);

            const secaoAdicionar = el('section', 'secao-lote');
            secaoAdicionar.appendChild(el('h3', 'secao-titulo', 'Adicionar uma página'));
            const listaCatalogo = el('label', 'campo-label', 'Escolher do catálogo (opcional)');
            const escolha = el('select', 'seletor selecionar-lote');
            const escolher = el('option', '', 'Selecione uma página ou preencha abaixo');
            escolher.value = ''; escolha.appendChild(escolher);
            for (const paginaCatalogo of catalogo) {
                const op = el('option', '', `${paginaCatalogo.nome} — P. ${paginaCatalogo.pagina}`);
                op.value = paginaCatalogo.pagina;
                escolha.appendChild(op);
            }
            listaCatalogo.appendChild(escolha);
            const nomePaginaLabel = el('label', 'campo-label', 'Nome da página');
            const nomePagina = el('input', 'campo');
            nomePagina.type = 'text'; nomePagina.maxLength = 90;
            nomePagina.placeholder = 'Ex.: Acertos Pendentes';
            nomePaginaLabel.appendChild(nomePagina);
            const linhaEntrada = el('div', 'editor-duas');
            const paginaLabel = el('label', 'campo-label', 'Nº da página ou link APEX');
            const numeroPagina = el('input', 'campo');
            numeroPagina.type = 'text'; numeroPagina.placeholder = 'Ex.: 183';
            paginaLabel.appendChild(numeroPagina);
            const vezesLabel = el('label', 'campo-label', 'Abrir vezes');
            const vezes = el('select', 'seletor');
            for (const qtd of [1, 2]) {
                const op = el('option', '', `${qtd} ${qtd === 1 ? 'guia' : 'guias'}`);
                op.value = String(qtd); vezes.appendChild(op);
            }
            vezesLabel.appendChild(vezes);
            linhaEntrada.append(paginaLabel, vezesLabel);
            escolha.addEventListener('change', () => {
                const achado = catalogo.find(item => item.pagina === escolha.value);
                if (achado) {
                    nomePagina.value = achado.nome;
                    numeroPagina.value = achado.pagina;
                }
            });
            const adicionar = botao('Incluir página', 'btn btn-azul', '', 'mais');
            const avisoEntrada = criarAvisoLote();
            adicionar.addEventListener('click', () => {
                const num = interpretarNumeroDaPagina(numeroPagina.value);
                const nome = nomePagina.value.trim();
                if (!num || !nome) {
                    avisoEntrada.mostrar('Informe o nome e um número/link válido do aplicativo 2001.', true);
                    return;
                }
                if (rascunhoConjunto.paginas.length >= 150) {
                    avisoEntrada.mostrar('Limite de 150 linhas por conjunto.', true); return;
                }
                rascunhoConjunto.paginas.push({pagina: num, nome: nome.slice(0, 90), vezes: Number(vezes.value) === 2 ? 2 : 1});
                escolha.value = ''; nomePagina.value = ''; numeroPagina.value = ''; vezes.value = '1';
                avisoEntrada.elemento.classList.add('oculto');
                desenharPaginas();
            });
            secaoAdicionar.append(listaCatalogo, nomePaginaLabel, linhaEntrada, adicionar, avisoEntrada.elemento);
            formulario.append(secaoAdicionar);

            const tituloItens = el('h3', 'secao-titulo', 'Páginas incluídas');
            const contagem = el('span', 'contagem');
            const listaItens = el('div', 'lista');
            formulario.append(tituloItens, contagem, listaItens);

            function desenharPaginas() {
                listaItens.replaceChildren();
                const qtd = rascunhoConjunto.paginas.reduce((n, p) => n + p.vezes, 0);
                contagem.textContent = `${rascunhoConjunto.paginas.length} página(s) • ${qtd} guia(s) no total`;
                if (!rascunhoConjunto.paginas.length) {
                    listaItens.appendChild(el('div', 'vazio', 'Adicione pelo menos uma página.'));
                    return;
                }
                rascunhoConjunto.paginas.forEach((p, indice) => {
                    const item = el('div', 'item-lote');
                    const topoItem = el('div', 'item-lote-topo');
                    topoItem.append(el('span', 'numero-lote', `Página ${indice + 1}`));
                    const remover = botao('Remover', 'btn btn-vermelho', '', 'lixeira');
                    remover.addEventListener('click', () => {
                        rascunhoConjunto.paginas.splice(indice, 1); desenharPaginas();
                    });
                    topoItem.appendChild(remover);
                    const nomeLabel = el('label', 'campo-label', 'Nome exibido');
                    const nome = el('input', 'campo'); nome.type = 'text'; nome.maxLength = 90; nome.value = p.nome;
                    nome.addEventListener('input', () => { p.nome = nome.value; });
                    nomeLabel.appendChild(nome);
                    const dupla = el('div', 'editor-duas');
                    const numeroLabel = el('label', 'campo-label', 'Página APEX');
                    const numero = el('input', 'campo'); numero.type = 'text'; numero.value = p.pagina;
                    numero.addEventListener('change', () => {
                        const corrigida = interpretarNumeroDaPagina(numero.value);
                        if (corrigida) { p.pagina = corrigida; numero.value = corrigida; }
                        else { numero.value = p.pagina; aviso.mostrar('Número/link inválido. A página anterior foi mantida.', true); }
                    });
                    numeroLabel.appendChild(numero);
                    const vezesLabel = el('label', 'campo-label', 'Abrir vezes');
                    const vezesItem = el('select', 'seletor');
                    for (const n of [1,2]) {
                        const opt = el('option', '', `${n} ${n === 1 ? 'guia' : 'guias'}`);
                        opt.value = String(n); vezesItem.appendChild(opt);
                    }
                    vezesItem.value = String(p.vezes);
                    vezesItem.addEventListener('change', () => { p.vezes = Number(vezesItem.value) === 2 ? 2 : 1; desenharPaginas(); });
                    vezesLabel.appendChild(vezesItem);
                    dupla.append(numeroLabel, vezesLabel);
                    item.append(topoItem, nomeLabel, dupla);
                    listaItens.appendChild(item);
                });
            }
            desenharPaginas();
            const rodapeEditor = el('div', 'lote-rodape');
            const salvar = botao('Salvar conjunto', 'btn btn-azul', '', 'confirmar');
            salvar.addEventListener('click', () => {
                const nome = rascunhoConjunto.nome.trim().slice(0, 90);
                if (!nome) { aviso.mostrar('Dê um nome ao conjunto antes de salvar.', true); return; }
                if (!rascunhoConjunto.paginas.length) { aviso.mostrar('Adicione pelo menos uma página.', true); return; }
                if (rascunhoConjunto.paginas.some(p => !somentePagina(p.pagina) || !p.nome.trim())) {
                    aviso.mostrar('Todas as páginas precisam ter nome e número válido.', true); return;
                }
                const novo = {id: rascunhoConjunto.id, nome,
                    paginas: rascunhoConjunto.paginas.map(p => ({...p, nome: p.nome.trim().slice(0, 90)}))};
                const anterior = conjuntos;
                conjuntos = conjuntos.filter(g => g.id !== novo.id).concat(novo);
                if (!salvarConjuntos()) {
                    conjuntos = anterior;
                    aviso.mostrar('Falha ao salvar no navegador. Verifique se o armazenamento local está permitido.', true);
                    return;
                }
                if (!conjuntoPrincipal) salvarPrincipal(novo.id);
                rascunhoConjunto = null;
                mudarTela('conjuntos');
            });
            const cancelar = botao('Cancelar', 'btn');
            cancelar.addEventListener('click', () => { rascunhoConjunto = null; mudarTela('conjuntos'); });
            rodapeEditor.append(salvar, cancelar);
            formulario.append(rodapeEditor, aviso.elemento);
            conteudo.appendChild(formulario);
            rodape.textContent = 'Use 1 ou 2 guias para cada página. A sessão APEX será obtida ao clicar em Abrir.';
        }

        function renderizar() {
            dock.classList.toggle('compacto', tela === 'ativos');
            rodape.classList.toggle('oculto', tela === 'ativos');
            if (tela === 'gerenciar') renderGerenciar();
            else if (tela === 'conjuntos') renderConjuntos();
            else if (tela === 'editor-lote') renderEditorLote();
            else renderAtivos();
        }

        guia.addEventListener('click', () => atualizarPainel(!aberto));
        document.addEventListener('keydown', evento => {
            if (evento.key === 'Escape' && aberto) atualizarPainel(false);
        });
        // Recria o href no momento do clique: nunca reutiliza uma sessão antiga.
        shadow.addEventListener('pointerdown', evento => {
            const link = evento.target?.closest?.('a.atalho, a[title="Abrir Início em nova aba"]');
            if (!link) return;
            const pagina = link.dataset.pagina || CONFIG.homePageId;
            try { link.href = criarUrlDestino(pagina); }
            catch (erro) { evento.preventDefault(); window.alert(erro.message); }
        });
        shadow.addEventListener('click', evento => {
            const link = evento.target?.closest?.('a.atalho, a[title="Abrir Início em nova aba"]');
            if (!link) return;
            const pagina = link.dataset.pagina || CONFIG.homePageId;
            try { link.href = criarUrlDestino(pagina); }
            catch (erro) { evento.preventDefault(); window.alert(erro.message); }
        });

        renderizar();
        atualizarPainel(aberto, false);
        atualizaMenu();
        const menu = document.querySelector('#t_TreeNav');
        if (menu && window.MutationObserver) {
            let timeout = null;
            const observador = new MutationObserver(() => {
                window.clearTimeout(timeout);
                timeout = window.setTimeout(atualizaMenu, 350);
            });
            observador.observe(menu, {childList: true, subtree: true});
        }
    }

    // Mantém a personalização do logotipo vermelho da versão original.
    function adicionarNomeVermelho() {
        if (!estaNoSistema() || document.getElementById('lm-optimus-red')) return;
        const containerLogo = document.querySelector('.t-Header-logo');
        const linkOriginal = document.querySelector('.t-Header-logo-link');
        const imgOriginal = document.querySelector('.t-Header-logo-link img');
        if (!containerLogo || !imgOriginal) return;
        const linkNovo = document.createElement('a');
        linkNovo.id = 'lm-optimus-red';
        linkNovo.target = '_blank';
        linkNovo.rel = 'noopener noreferrer';
        linkNovo.title = 'Abrir Início em nova aba';
        linkNovo.style.cssText = 'margin-left:10px!important;cursor:pointer!important;display:flex!important;align-items:center!important;';
        const imgNova = imgOriginal.cloneNode(true);
        imgNova.id = 'lm-optimus-img-red';
        const alturaOriginal = imgOriginal.clientHeight || 32;
        imgNova.style.cssText = `
            filter:invert(24%) sepia(90%) saturate(3195%) hue-rotate(349deg) brightness(93%) contrast(94%)!important;
            display:block!important;height:${alturaOriginal}px!important;width:auto!important;max-height:100%!important;`;
        linkNovo.appendChild(imgNova);
        linkNovo.href = hrefSeguro(CONFIG.homePageId);
        linkNovo.addEventListener('pointerenter', () => {
            linkNovo.href = hrefSeguro(CONFIG.homePageId);
        });
        linkNovo.addEventListener('click', evento => {
            try { linkNovo.href = criarUrlDestino(CONFIG.homePageId); }
            catch (erro) { evento.preventDefault(); window.alert(erro.message); }
        });
        containerLogo.style.setProperty('display', 'flex', 'important');
        containerLogo.style.setProperty('align-items', 'center', 'important');
        containerLogo.style.setProperty('height', '100%', 'important');
        if (linkOriginal) linkOriginal.insertAdjacentElement('afterend', linkNovo);
        else containerLogo.appendChild(linkNovo);
    }

    function iniciar() {
        if (!estaNoSistema()) return;
        adicionarNomeVermelho();
        if (estaNaPaginaInicial()) {
            try { criarPainel(); }
            catch (erro) { console.error('[Atalhos rápidos] Erro ao criar painel:', erro); }
            return;
        }
        // Compatibilidade com inicialização tardia do Oracle APEX.
        let tentativas = 0;
        const timer = window.setInterval(() => {
            tentativas += 1;
            adicionarNomeVermelho();
            if (estaNaPaginaInicial()) {
                window.clearInterval(timer);
                criarPainel();
            } else if (tentativas >= 30) {
                window.clearInterval(timer);
            }
        }, 500);
    }
    // Se o APEX demorar para montar os inputs, aguarda um curto período.
    if (estaNoSistema()) iniciar();
    else {
        let tentativas = 0;
        const timer = window.setInterval(() => {
            tentativas++;
            if (estaNoSistema()) { window.clearInterval(timer); iniciar(); }
            else if (tentativas >= 16) window.clearInterval(timer);
        }, 400);
    }
})();
