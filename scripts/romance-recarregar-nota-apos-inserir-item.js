// ==UserScript==
// @name         Romance | Recarregar Nota ao Inserir Item
// @namespace    central-github-romance
// @version      1.0.1
// @description  Módulo da Central Master: após inserir um item no modal da página 182, recarrega a página 37 da nota quando a gravação é concluída sem erro.
// @central-id   romance-recarregar-nota-apos-inserir-item
// @central-name Romance | Recarregar Nota ao Inserir Item
// @central-version 1.0.1
// @central-match https://sistema.romancemoda.com.br/apex/*
// @central-enabled true
// ==/UserScript==

(function () {
  'use strict';

  const APP = '2001';
  const PAGINA_MODAL = '182';
  const PAGINA_NOTA = '37';
  const BOTAO_INSERIR = '#B111185375943123444, button[data-otel-label="CREATE"]';
  const CHAVE = 'rm_inserir_item_pendente';
  const VALIDADE_MS = 60000;
  const ESPERA_ERRO_MS = 400;

  if (location.hostname !== 'sistema.romancemoda.com.br') return;
  const valor = id => (document.getElementById(id) || {}).value || '';
  if (valor('pFlowId') !== APP) return;
  const pagina = valor('pFlowStepId');
  const ehModal = pagina === PAGINA_MODAL;
  const ehNota = pagina === PAGINA_NOTA && !document.body.classList.contains('t-Dialog-page');
  if (!ehModal && !ehNota) return;
  if (window.__centralRecarregarNotaInserirItem) return;
  window.__centralRecarregarNotaInserirItem = true;

  const marcar = () => sessionStorage.setItem(CHAVE, String(Date.now()));
  const limpar = () => sessionStorage.removeItem(CHAVE);
  const pendente = () => {
    const t = Number(sessionStorage.getItem(CHAVE));
    return t > 0 && Date.now() - t < VALIDADE_MS;
  };

  function recarregar(janela) {
    limpar();
    try { janela.apex.page.cancelWarnOnUnsavedChanges(); } catch (e) { /* sem aviso ativo */ }

    if (/wwv_flow\.accept/i.test(janela.location.href)) {
      const v = id => janela.document.getElementById(id).value;
      janela.location.href = 'f?p=' + v('pFlowId') + ':' + v('pFlowStepId') + ':' + v('pInstance');
    } else {
      janela.location.reload();
    }
  }

  function janelaDaNota() {
    let j = window;
    try {
      while (j !== j.parent && j.document.body.classList.contains('t-Dialog-page')) j = j.parent;
    } catch (e) { return window; }
    return j;
  }

  function temErro() {
    const seletor = [
      '.apex-page-error:not(.u-hidden)',
      '.t-Alert--danger',
      '.t-Alert--warning',
      '.a-Notification--error',
      '.apex-page-item-error'
    ].join(',');
    if (document.querySelector(seletor)) return true;
    return [...document.querySelectorAll('.a-Form-error')].some(e => e.textContent.trim());
  }

  function iniciarModal() {
    if (pendente()) {
      setTimeout(() => {
        if (temErro()) { limpar(); return; }
        const nota = janelaDaNota();
        if (nota !== window) recarregar(nota);
        else limpar();
      }, ESPERA_ERRO_MS);
    }

    document.addEventListener('click', e => {
      if (e.target.closest && e.target.closest(BOTAO_INSERIR)) marcar();
    }, true);

    document.addEventListener('keyup', e => {
      if (e.key === 'Enter' && e.target.id === 'P182_QUANTIDADE') marcar();
    }, true);
  }

  function iniciarNota() {
    limpar();
    let saindo = false;
    window.addEventListener('beforeunload', () => { saindo = true; });

    const aoFechar = () => {
      if (!pendente()) return;
      setTimeout(() => {
        if (!saindo && pendente()) recarregar(window);
      }, 300);
    };

    const $ = (window.apex && window.apex.jQuery) || window.jQuery;
    if ($) $(document).on('apexafterclosedialog dialogclose', aoFechar);
  }

  if (ehModal) iniciarModal();
  else if (ehNota) iniciarNota();
})();
