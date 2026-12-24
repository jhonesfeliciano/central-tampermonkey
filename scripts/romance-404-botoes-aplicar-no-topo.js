// @central-id romance-404-botoes-aplicar-no-topo
// @central-name Romance | Botões Aplicar no topo (Atualizar Notas de Venda)
// @central-version 1.0.0
// @central-match https://sistema.romancemoda.com.br/apex/*
// @central-enabled true

// Descrição: repete "Aplicar Todas Notas" e "Aplicar Selecionáveis" ao lado do título "Notas de Venda para serem Atualizadas".
// Módulo da Central: não instale este arquivo direto no Tampermonkey.

(function () {
    'use strict';

    const REGIAO = 'R1664914783933186333';       // Notas de Venda para serem Atualizadas
    const BOTOES = ['APLICAR_TODAS', 'SUBMIT'];  // Aplicar Todas Notas, Aplicar Selecionáveis
    const ID_GRUPO = 'rm-aplicar-topo';

    const valor = id => document.getElementById(id)?.value;

    // Só na tela "Atualizar Notas de Venda" (aplicativo 2001, página 404).
    if (valor('pFlowId') !== '2001' || valor('pFlowStepId') !== '404') return;
    if (document.getElementById(ID_GRUPO)) return;

    const regiao = document.getElementById(REGIAO);
    const titulo = document.getElementById(REGIAO + '_heading');
    if (!regiao || !titulo) return;

    // Procura sempre o botão original, nunca a cópia.
    const original = nome => regiao.querySelector(`.t-Region-buttons button[data-otel-label="${nome}"]`);

    const grupo = document.createElement('span');
    grupo.id = ID_GRUPO;

    for (const nome of BOTOES) {
        const fonte = original(nome);
        if (!fonte) continue;
        const copia = fonte.cloneNode(true);
        copia.removeAttribute('id');
        copia.removeAttribute('data-otel-label');
        copia.type = 'button';
        // Aciona o botão de verdade: mesma pergunta de confirmação e mesmas notas marcadas.
        copia.addEventListener('click', () => original(nome)?.click());
        grupo.appendChild(copia);
    }
    if (!grupo.children.length) return;

    const css = document.createElement('style');
    css.textContent = `
        .rm-aplicar-topo-linha { flex-wrap: wrap; align-items: center; row-gap: 6px; }
        #${REGIAO}_heading { flex: 0 1 auto; } /* o título não empurra os botões para a direita */
        #${ID_GRUPO} { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 4px; flex: 0 1 auto; margin-inline-start: 16px; }
        #${ID_GRUPO} > .t-Button { margin: 0; }
        @media print { #${ID_GRUPO} { display: none !important; } }
    `;
    document.head.appendChild(css);
    titulo.parentElement.classList.add('rm-aplicar-topo-linha');
    titulo.after(grupo);
})();
