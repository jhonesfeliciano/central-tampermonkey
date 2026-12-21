// ==UserScript==
// @name         Romance | Botão Topo nas Seções da Nota
// @namespace    central-github-romance
// @version      1.0.1
// @description  Módulo da Central Master: adiciona o botão Topo aos cabeçalhos das seções da página Cadastro de Nota de Venda (37).
// @central-id   romance-botao-topo-secoes-nota
// @central-name Romance | Botão Topo nas Seções da Nota
// @central-version 1.0.1
// @central-match https://sistema.romancemoda.com.br/apex/*
// @central-enabled true
// ==/UserScript==

(function () {
  'use strict';

  const APP = '2001';
  const PAGINA_NOTA = '37';
  const TEXTO = 'Topo';

  if (location.hostname !== 'sistema.romancemoda.com.br') return;
  const valor = id => (document.getElementById(id) || {}).value || '';
  if (valor('pFlowId') !== APP || valor('pFlowStepId') !== PAGINA_NOTA) return;
  if (window.__centralBotaoTopoSecoesNota) return;
  window.__centralBotaoTopoSecoesNota = true;

  const css = document.createElement('style');
  css.id = 'central-romance-topo-css';
  css.dataset.centralModule = 'romance-botao-topo-secoes-nota';
  css.textContent = `
    .rm-topo-header { display: flex !important; align-items: center; }
    .rm-topo-header > .t-Region-headerItems--buttons { margin-inline-start: auto; flex: none; }
    .rm-topo {
      position: relative; z-index: 0; overflow: hidden;
      display: inline-flex; align-items: center; gap: 6px;
      height: 28px; margin: -4px 12px -4px 8px; padding: 0 12px 0 9px;
      border: 0; border-radius: 4px; background: none;
      color: var(--rm-topo-cor, inherit);
      font: inherit; font-size: 13px; font-weight: 600; line-height: 1; white-space: nowrap;
      cursor: pointer;
    }
    .rm-topo::before {
      content: ""; position: absolute; inset: 0; z-index: -1;
      border-radius: inherit; background: currentColor; opacity: .14;
      transition: opacity .15s;
    }
    .rm-topo:hover::before { opacity: .26; }
    .rm-topo:active::before { opacity: .36; }
    .rm-topo:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
    .rm-topo svg { width: 12px; height: 12px; flex: none; }
    @media print { .rm-topo { display: none !important; } }
  `;
  document.head.appendChild(css);

  function subir(botao) {
    const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    for (let el = botao.parentElement; el; el = el.parentElement) {
      if (el.scrollTop > 0) el.scrollTo({ top: 0, behavior });
    }
    window.scrollTo({ top: 0, behavior });
  }

  function criarBotao() {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'rm-topo';
    b.title = 'Subir para o topo da página';
    b.innerHTML = '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" ' +
      'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 8l4-4 4 4"/></svg>' +
      '<span>' + TEXTO + '</span>';
    b.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); subir(b); });
    return b;
  }

  const secoes = [...document.querySelectorAll(
    '.t-Region:not(.t-Region--removeHeader):not(.t-Region--hideHeader) > .t-Region-header'
  )];
  secoes.forEach(cab => {
    if (cab.querySelector('.rm-topo')) return;
    cab.classList.add('rm-topo-header');
    (cab.querySelector('.t-Region-headerItems--buttons') || cab).appendChild(criarBotao());
  });

  function pintar() {
    secoes.forEach(cab => {
      const titulo = cab.querySelector('.t-Region-title');
      if (titulo) cab.style.setProperty('--rm-topo-cor', getComputedStyle(titulo).color);
    });
  }
  pintar();
  window.addEventListener('load', pintar);
  const obs = new MutationObserver(pintar);
  [document.documentElement, document.body].forEach(el =>
    obs.observe(el, { attributes: true, attributeFilter: ['class', 'data-theme', 'style'] }));
})();
