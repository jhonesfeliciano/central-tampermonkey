// ==UserScript==
// @name         Romance | APEX 404 - Sincronizar Semana Atual com Região de Venda
// @namespace    central-github-romance
// @version      1.0.1
// @description  Módulo da Central Master: ao selecionar a Região de Venda, seleciona automaticamente a mesma semana em Semana Atual.
// @central-id   romance-apex-404-sincronizar-semana-regiao
// @central-name Romance | APEX 404 - Sincronizar Semana Atual com Região de Venda
// @central-version 1.0.1
// @central-match https://sistema.romancemoda.com.br/apex/*
// @central-enabled true
// ==/UserScript==

(function () {
    'use strict';

    // Só roda no App 2001, página 404.
    if (location.hostname !== 'sistema.romancemoda.com.br') return;
    const flow = document.getElementById('pFlowId');
    const step = document.getElementById('pFlowStepId');
    if (!flow || !step || flow.value !== '2001' || step.value !== '404') return;
    if (window.__centralSincronizarSemanaRegiao404) return;
    window.__centralSincronizarSemanaRegiao404 = true;

    const REGIAO = 'P404_IDREGIAOVENDA';
    const SEMANA = 'P404_SEMANAATUAL';

    function sincronizar() {
        const selRegiao = document.getElementById(REGIAO);
        const selSemana = document.getElementById(SEMANA);
        if (!selRegiao || !selSemana) return;

        const opt = selRegiao.options[selRegiao.selectedIndex];
        if (!opt) return;

        // Pega o NN/AAAA no final do texto: "Parnaiba 5-PI - 52/2026".
        const m = opt.text.match(/(\d{2}\/\d{4})\s*$/);
        if (!m) return;
        const semana = m[1];

        const existe = Array.from(selSemana.options).some(o => o.value === semana);
        if (!existe) {
            console.warn('[Central Master] Semana ' + semana + ' não encontrada em Semana Atual');
            return;
        }
        if (selSemana.value === semana) return;

        if (window.apex && window.apex.item) {
            window.apex.item(SEMANA).setValue(semana);
        } else {
            selSemana.value = semana;
            selSemana.dispatchEvent(new Event('change', { bubbles: true }));
        }
    }

    document.addEventListener('change', function (e) {
        if (e.target && e.target.id === REGIAO) sincronizar();
    });

    if (window.apex && window.apex.jQuery) {
        window.apex.jQuery('#' + REGIAO).on('apexafterrefresh', sincronizar);
    }

    sincronizar();
})();
