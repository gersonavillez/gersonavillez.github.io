/**
 * Comportamentos que no Jimdo eram feitos pelo JavaScript da plataforma:
 *   1. Galeria "cool" (linhas justificadas)
 *   2. Lightbox (PhotoSwipe 5, a mesma biblioteca usada pelo Jimdo)
 *   3. Botão "voltar ao topo"
 *   4. Formulário de contato (abre o programa de e-mail do visitante)
 */
import PhotoSwipeLightbox from '../vendor/photoswipe/photoswipe-lightbox.esm.min.js';

// ------------------------------------------------------------------ 1. galeria "cool"
// Reproduz o algoritmo do Jimdo: N imagens por linha (conforme a largura), altura da linha
// calculada para preencher a largura toda, respeitando altura mínima/máxima por tamanho.

const COOL = {
  1: { min: 80, max: 200, item: 125 },
  2: { min: 120, max: 300, item: 250 },
  3: { min: 200, max: 400, item: 400 },
};

const proporcao = (img) => (Number(img.dataset.origWidth) || 1) / (Number(img.dataset.origHeight) || 1);

function montarGaleriaCool(galeria) {
  const cfg = COOL[parseInt(galeria.dataset.coolSize, 10)] || COOL[3];
  const pad = parseInt(galeria.dataset.coolPadding, 10) || 0;
  const imgs = [...galeria.querySelectorAll('img')];
  const largura = galeria.getBoundingClientRect().width;
  const porLinha = Math.max(1, Math.floor(largura / cfg.item));

  let i = 0;
  let n = porLinha;
  let alturaAnterior;
  let forcouMais = false;

  while (i < imgs.length) {
    const linha = imgs.slice(i, i + n);
    n = linha.length;
    const soma = linha.reduce((s, img) => s + proporcao(img), 0);
    let altura = Math.floor((largura - (n - 1) * pad) / soma);
    let ultimaLinhaCurta = false;

    if (altura > cfg.max) {
      if (imgs[i + n]) { forcouMais = true; n++; continue; }
      altura = alturaAnterior || cfg.max;
      ultimaLinhaCurta = true;
    }
    if (altura < cfg.min && !forcouMais && n > 1) { n--; continue; }

    let usado = 0;
    linha.forEach((img, k) => {
      const ultima = k === linha.length - 1;
      let w = Math.floor(proporcao(img) * altura);
      img.style.height = altura + 'px';
      img.style.marginBottom = pad + 'px';
      img.style.marginRight = ultima ? '' : pad + 'px';
      usado += w + (ultima ? 0 : pad);
      if (ultima && !ultimaLinhaCurta) w += largura - usado;
      img.style.width = w + 'px';
    });

    i += n;
    n = porLinha;
    alturaAnterior = altura;
    forcouMais = false;
  }
  galeria.dataset.larguraMontada = String(largura);
}

const galeriasCool = [...document.querySelectorAll('.cc-m-gallery-cool')];
galeriasCool.forEach(montarGaleriaCool);
// Remonta se a largura mudar (rotação do celular, redimensionar janela, barra de rolagem).
if (galeriasCool.length && 'ResizeObserver' in window) {
  const ro = new ResizeObserver((entradas) => {
    for (const e of entradas) {
      if (String(e.target.getBoundingClientRect().width) !== e.target.dataset.larguraMontada) {
        montarGaleriaCool(e.target);
      }
    }
  });
  galeriasCool.forEach((g) => ro.observe(g));
}

// ------------------------------------------------------------------ 2. lightbox

function dadosDoItem(link) {
  const img = link.querySelector('img');
  // data-orig-* já vem com as dimensões finais (inclusive das imagens giradas pelo Jimdo).
  const w = Number(img?.dataset.origWidth || img?.dataset.srcWidth) || 1600;
  const h = Number(img?.dataset.origHeight || img?.dataset.srcHeight) || 1200;
  return {
    src: link.href,
    width: w,
    height: h,
    msrc: img?.currentSrc || img?.src,
    alt: img?.alt || '',
    legenda: link.dataset.title || img?.dataset.subtitle || '',
    element: link,
  };
}

function registrarInterface(lightbox, intervaloSlides) {
  lightbox.on('uiRegister', () => {
    const pswp = lightbox.pswp;

    // Tela cheia (ícone da fonte do Jimdo, estilizado em web.css)
    pswp.ui.registerElement({
      name: 'tela-cheia',
      order: 8,
      isButton: true,
      title: 'Tela cheia',
      className: 'pswp__button--custom pswp__button--fs',
      html: '',
      onClick: () => {
        if (document.fullscreenElement) document.exitFullscreen();
        else pswp.element.requestFullscreen?.();
      },
    });

    // Apresentação automática
    pswp.ui.registerElement({
      name: 'slides',
      order: 9,
      isButton: true,
      title: 'Apresentação',
      className: 'pswp__button--custom pswp__button--play',
      html: '',
      onInit: (el) => {
        let timer = null;
        const parar = () => {
          clearInterval(timer); timer = null;
          el.classList.replace('pswp__button--pause', 'pswp__button--play');
        };
        el.addEventListener('click', () => {
          if (timer) return parar();
          el.classList.replace('pswp__button--play', 'pswp__button--pause');
          timer = setInterval(() => pswp.next(), intervaloSlides);
        });
        pswp.on('destroy', parar);
      },
    });

    // Legenda
    pswp.ui.registerElement({
      name: 'legenda',
      order: 9,
      isButton: false,
      appendTo: 'root',
      className: 'pswp__caption pswp__hide-on-close',
      html: '<div class="pswp__caption__center"></div>',
      onInit: (el) => {
        const centro = el.firstElementChild;
        const atualizar = () => {
          const t = pswp.currSlide?.data?.legenda || '';
          centro.textContent = t;
          el.hidden = !t;
        };
        pswp.on('change', atualizar);
        atualizar();
      },
    });
  });
}

const grupos = new Map();
document.querySelectorAll('a[rel^="lightbox"]').forEach((link) => {
  const galeria = link.closest('.cc-m-gallery-container');
  if (galeria && galeria.dataset.ampliavel === '0') return;
  const chave = link.getAttribute('rel');
  if (!grupos.has(chave)) grupos.set(chave, []);
  grupos.get(chave).push(link);
});

for (const links of grupos.values()) {
  const lightbox = new PhotoSwipeLightbox({
    dataSource: links.map(dadosDoItem),
    pswpModule: () => import('../vendor/photoswipe/photoswipe.esm.min.js'),
    bgOpacity: 1,
    padding: { top: 44, bottom: 80, left: 0, right: 0 }, // mesmas margens do Jimdo (espaço da legenda)
    showHideAnimationType: 'fade',
    errorMsg: 'A imagem não pôde ser carregada.',
    closeTitle: 'Fechar (Esc)',
    zoomTitle: 'Zoom',
    arrowPrevTitle: 'Anterior',
    arrowNextTitle: 'Próxima',
    indexIndicatorSep: ' / ',
  });
  registrarInterface(lightbox, 4000);
  lightbox.init();
  links.forEach((link, i) => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      lightbox.loadAndOpen(i);
    });
  });
}

// ------------------------------------------------------------------ 3. voltar ao topo

const barraFlutuante = document.querySelector('.cc-FloatingButtonBarContainer');
if (barraFlutuante) {
  const atualizarBotao = () => barraFlutuante.classList.toggle('hidden', window.scrollY < 300);
  window.addEventListener('scroll', atualizarBotao, { passive: true });
  atualizarBotao();
  barraFlutuante.querySelector('a')?.addEventListener('click', (e) => {
    e.preventDefault();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
}

// ------------------------------------------------------------------ 4. formulário de contato

const emailAutor = document.body.dataset.emailAutor;
document.querySelectorAll('form[data-formulario-email]').forEach((form) => {
  form.querySelectorAll('.cc-m-required input, .cc-m-required textarea').forEach((campo) => {
    campo.required = true;
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!form.reportValidity()) return;
    const linhas = [];
    let mensagem = '';
    form.querySelectorAll('.cc-m-form-view-element').forEach((bloco) => {
      const rotulo = bloco.querySelector('label')?.textContent.trim();
      const campo = bloco.querySelector('input:not([type=submit]), textarea');
      if (!rotulo || !campo) return;
      if (campo.tagName === 'TEXTAREA') mensagem = campo.value;
      else linhas.push(`${rotulo}: ${campo.value}`);
    });
    const corpo = `${linhas.join('\n')}\n\n${mensagem}`;
    window.location.href =
      `mailto:${emailAutor}?subject=${encodeURIComponent('Contato pelo site')}&body=${encodeURIComponent(corpo)}`;
  });
});
