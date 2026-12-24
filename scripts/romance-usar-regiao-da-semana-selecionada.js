// @central-id romance-usar-regiao-da-semana-selecionada
// @central-name Romance | Usar Região da Semana Selecionada
// @central-version 1.0.0
// @central-match https://sistema.romancemoda.com.br/apex/*
// @central-enabled true

// Descrição: Em Atualizar Notas de Venda, põe ao lado de "Região Nova" um botão que copia a "Região da Semana Selecionada".
// Origem: central-github-romance
// Módulo da Central: não instale este arquivo direto no Tampermonkey.

(function () {
    'use strict';

    const ORIGEM = 'P404_IDREGIAOATUAL';        // Região da Semana Selecionada
    const SEMANA = 'P404_SEMANACOBRANCA';       // Semana de Cobrança
    const DESTINO = 'P404_IDREGIAOVENDA_NOVA';  // Região Nova
    const ID_BOTAO = 'rm-usar-regiao-semana';
    const TEXTO = 'Usar Região da Semana Selecionada';

    const pagina = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
    const $id = id => document.getElementById(id);

    // Só na tela "Atualizar Notas de Venda" (aplicativo 2001, página 404).
    if ($id('pFlowId')?.value !== '2001' || $id('pFlowStepId')?.value !== '404') return;
    if (!$id(ORIGEM) || !$id(DESTINO) || $id(ID_BOTAO)) return;

    const css = document.createElement('style');
    css.textContent = `
        .rm-regiao-linha { flex-wrap: wrap; align-items: center; row-gap: 6px; }
        #${ID_BOTAO} { order: 90; flex: none; margin-inline-start: 8px; white-space: nowrap; }
        #${ID_BOTAO}-aviso { order: 91; margin-inline-start: 10px; font-size: 13px; font-weight: 600; }
        #${ID_BOTAO}-aviso:empty { display: none; }
        #${ID_BOTAO}-aviso.rm-erro { color: #c0341d; }
        html[data-romance-theme="dark"] #${ID_BOTAO}-aviso.rm-erro { color: #ff9c8a; }
    `;
    document.head.appendChild(css);

    const botao = document.createElement('button');
    botao.type = 'button'; // não envia o formulário
    botao.id = ID_BOTAO;
    botao.className = 't-Button';
    botao.title = 'Coloca em Região Nova a mesma região que está em Região da Semana Selecionada';
    const rotulo = document.createElement('span');
    rotulo.className = 't-Button-label';
    rotulo.textContent = TEXTO;
    botao.appendChild(rotulo);

    const aviso = document.createElement('span');
    aviso.id = ID_BOTAO + '-aviso';
    aviso.setAttribute('role', 'status');

    // Dentro da linha do campo: some junto quando o sistema esconde "Região Nova".
    const linha = $id(DESTINO).parentElement;
    linha.classList.add('rm-regiao-linha');
    $id(DESTINO).after(botao, aviso);

    let relogioAviso;
    function avisar(texto, erro) {
        clearTimeout(relogioAviso);
        aviso.textContent = texto;
        aviso.classList.toggle('rm-erro', !!erro);
        if (texto) relogioAviso = setTimeout(() => { aviso.textContent = ''; }, erro ? 9000 : 4000);
    }

    function aplicar() {
        const origem = $id(ORIGEM);
        const destino = $id(DESTINO);
        const valor = origem?.value;
        const nome = origem?.selectedOptions[0]?.text.trim();

        if (!valor) {
            avisar('A semana escolhida não tem região. Confira o Distribuidor e a Semana de Cobrança.', true);
            return;
        }
        if (![...destino.options].some(o => o.value === valor)) {
            avisar(`${nome} não está na lista de Região Nova. Clique em Buscar Notas para atualizar a tela.`, true);
            return;
        }
        if (destino.value !== valor) {
            if (pagina.apex?.item) {
                pagina.apex.item(DESTINO).setValue(valor);
            } else {
                destino.value = valor;    
                destino.dispatchEvent(new Event('change', { bubbles: true }));
            }
        }
        if (destino.value === valor) avisar(`Região Nova: ${nome}`);
        else avisar('O sistema não aceitou a troca. Escolha a Região Nova manualmente.', true);
    }

    botao.addEventListener('click', aplicar);

    // Ao trocar o distribuidor ou a semana, o sistema demora um instante para trazer a região certa.
    // Nesse intervalo o botão fica travado, para não copiar a região anterior.
    const carregando = new Set();
    let relogioTrava;
    function atualizarTrava() {
        clearTimeout(relogioTrava);
        botao.disabled = carregando.size > 0;
        if (!botao.disabled) return;
        avisar('');
        relogioTrava = setTimeout(() => { carregando.clear(); atualizarTrava(); }, 15000);
    }
    for (const id of [SEMANA, ORIGEM]) {
        pagina.apex?.jQuery?.('#' + id)
            .on('apexbeforerefresh', () => { carregando.add(id); atualizarTrava(); })
            .on('apexafterrefresh', () => { carregando.delete(id); atualizarTrava(); });
    }
})();
