#!/usr/bin/env node
/**
 * Importador único do site Jimdo (gersonavillez.jimdofree.com) para este repositório.
 *
 * O que ele faz:
 *   1. Lê o menu do site no ar e baixa cada página.
 *   2. Extrai a área de conteúdo, o cabeçalho e a barra lateral, removendo os scripts do Jimdo.
 *   3. Baixa todas as imagens usadas (nos tamanhos usados pelo Jimdo) para src/assets/img/.
 *   4. Baixa o CSS do tema, as fontes e os ícones para src/assets/tema/.
 *   5. Gera os arquivos-fonte do Eleventy (páginas, menu, parciais).
 *
 * Depois da migração este script não é mais necessário: o conteúdo passa a ser editado
 * direto em src/. Rodar de novo SOBRESCREVE src/paginas, src/_data e as parciais geradas.
 *
 * Uso: npm run importar
 */
import * as cheerio from 'cheerio';
import { mkdir, writeFile, access } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ORIGEM = 'https://gersonavillez.jimdofree.com';
const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(RAIZ, 'src');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const SUFIXO_TITULO = ' - Página particular de Gerson Avillez';

const avisos = [];
const aviso = (msg) => { avisos.push(msg); console.warn('  ! ' + msg); };

// ---------------------------------------------------------------- utilidades

async function baixarTexto(url) {
  const r = await fetch(url, { headers: { 'user-agent': UA } });
  if (!r.ok) throw new Error(`${r.status} ao baixar ${url}`);
  return r.text();
}

async function existe(p) {
  try { await access(p); return true; } catch { return false; }
}

async function gravar(arquivo, conteudo) {
  await mkdir(path.dirname(arquivo), { recursive: true });
  await writeFile(arquivo, conteudo);
}

/** "Citações proverbiais" -> "citacoes-proverbiais" */
function slugAscii(s) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/** Decodifica e-mails protegidos pelo Cloudflare (data-cfemail / #hex). */
function decodificarCfEmail(hex) {
  const chave = parseInt(hex.slice(0, 2), 16);
  const bytes = [];
  for (let i = 2; i < hex.length; i += 2) bytes.push(parseInt(hex.slice(i, i + 2), 16) ^ chave);
  return Buffer.from(bytes).toString('utf8');
}

/** Extrai o objeto JSON de window.regModule("nome", {...}); */
function lerRegModule(script) {
  const m = script.match(/regModule\("([^"]+)",\s*([\s\S]*)\);\s*(?:\/\/\s*\]\]>)?\s*$/);
  if (!m) return null;
  try { return { nome: m[1], dados: JSON.parse(m[2]) }; } catch { return { nome: m[1], dados: null }; }
}

// ---------------------------------------------------------------- imagens

const filaDownloads = new Map(); // caminho local absoluto -> url remota

/**
 * https://image.jimcdn.com/app/cms/image/transf/dimension=320x10000:format=jpg/path/<site>/image/<id>/version/<v>/image.jpg
 *   -> /assets/img/<id>/320x10000.jpg
 */
function imagemLocal(url) {
  let u;
  try { u = new URL(url, ORIGEM); } catch { return null; }
  if (u.hostname !== 'image.jimcdn.com') return null;
  const m = u.pathname.match(/\/transf\/([^/]+)\/path\/[^/]+\/(?:image|background)\/(i[0-9a-f]+)\/version\/\d+\/([^/]+)$/);
  if (!m) { aviso(`URL de imagem não reconhecida: ${url}`); return null; }
  const [, transf, id, arquivo] = m;
  let ext = path.extname(arquivo).slice(1) || 'jpg';
  const partes = [];
  for (const p of transf.split(':')) {
    if (p === 'none') continue;
    const [k, v] = p.split('=');
    if (k === 'format') ext = v;
    else if (k === 'dimension') partes.push(v);
    else if (k === 'mode') partes.push(v);
    else if (k === 'rotate') partes.push('r' + v);
    else partes.push(p.replace(/=/g, '-'));
  }
  const nome = (partes.join('_') || 'original') + '.' + ext;
  const rel = `/assets/img/${id}/${nome}`;
  filaDownloads.set(path.join(SRC, rel), u.href);
  return rel;
}

function reescreverSrcset(srcset) {
  return srcset.split(',').map((item) => {
    const [url, ...desc] = item.trim().split(/\s+/);
    return [imagemLocal(url) || url, ...desc].join(' ');
  }).join(', ');
}

async function baixarFila(concorrencia = 8) {
  const itens = [...filaDownloads.entries()];
  let i = 0, baixados = 0, pulados = 0, falhas = 0;
  async function trabalhador() {
    while (i < itens.length) {
      const [destino, url] = itens[i++];
      if (await existe(destino)) { pulados++; continue; }
      try {
        const r = await fetch(url, { headers: { 'user-agent': UA } });
        if (!r.ok) throw new Error(String(r.status));
        await gravar(destino, Buffer.from(await r.arrayBuffer()));
        baixados++;
      } catch (e) {
        falhas++;
        aviso(`falha ao baixar ${url}: ${e.message}`);
      }
    }
  }
  await Promise.all(Array.from({ length: concorrencia }, trabalhador));
  console.log(`  arquivos: ${baixados} baixados, ${pulados} já existiam, ${falhas} falhas`);
}

// ---------------------------------------------------------------- links

let mapaPaginas = new Map(); // caminho antigo decodificado ("/vídeos/") -> novo ("/videos/")

function reescreverHref(href) {
  if (!href || /^(\/assets\/|mailto:|tel:|#|javascript:)/.test(href)) return href;
  if (href.startsWith('/cdn-cgi/l/email-protection#')) {
    return 'mailto:' + decodificarCfEmail(href.split('#')[1]);
  }
  const img = imagemLocal(href);
  if (img) return img;
  let u;
  try { u = new URL(href, ORIGEM + '/'); } catch { return href; }
  if (u.hostname !== new URL(ORIGEM).hostname) return href;
  const caminho = decodeURIComponent(u.pathname).replace(/\/?$/, '/');
  if (mapaPaginas.has(caminho)) return mapaPaginas.get(caminho) + u.hash;
  aviso(`link interno para página que não existe mais: ${caminho} (mantido apontando para o Jimdo)`);
  return ORIGEM + u.pathname + u.search + u.hash;
}

// ---------------------------------------------------------------- limpeza de HTML

/** Limpa um trecho do DOM do Jimdo (conteúdo, cabeçalho ou barra lateral). */
function limpar($, raiz) {
  // Configuração das galerias vem dos scripts regModule: vira data-atributos.
  raiz.find('script').each((_, el) => {
    const info = lerRegModule($(el).text().trim());
    if (info?.nome === 'module_gallery' && info.dados) {
      const g = $(info.dados.selector);
      g.attr('data-variante', info.dados.variant);
      if (info.dados.variant === 'cool') {
        g.attr('data-cool-size', String(info.dados.coolSize));
        g.attr('data-cool-padding', String(info.dados.coolPadding));
      }
      if (info.dados.variant === 'stack') {
        g.attr('data-stack-count', String(info.dados.stackCount));
        g.attr('data-stack-padding', String(info.dados.stackPadding));
      }
      g.attr('data-ampliavel', String(info.dados.enlargeable ?? '1'));
    }
  });
  raiz.find('script, noscript').remove();

  // Elementos que só aparecem no editor do Jimdo.
  raiz.find('[data-display="cms-only"]').remove();

  // Formulário de contato: o envio do Jimdo não existe no GitHub Pages.
  // assets/js/site.js transforma o envio em um e-mail (mailto:) para o autor.
  raiz.find('form.cc-m-form').each((_, el) => {
    const f = $(el);
    f.attr('action', '#').attr('data-formulario-email', '');
    f.find('label[for$="_dataprivacy"]').parent('div').remove();
  });

  // E-mails protegidos pelo Cloudflare: o script deles troca o <a> pelo texto.
  raiz.find('a.__cf_email__[data-cfemail]').each((_, el) => {
    $(el).replaceWith(decodificarCfEmail($(el).attr('data-cfemail')));
  });

  // Imagens.
  raiz.find('img').each((_, el) => {
    const img = $(el);
    for (const a of ['src', 'data-src']) {
      const v = img.attr(a);
      if (v) img.attr(a, imagemLocal(v) || v);
    }
    if (img.attr('srcset')) img.attr('srcset', reescreverSrcset(img.attr('srcset')));
  });

  // Links de lightbox: href="javascript:" + data-href -> href real (funciona sem JS).
  raiz.find('a[data-href]').each((_, el) => {
    const a = $(el);
    const destino = a.attr('data-href');
    a.attr('href', imagemLocal(destino) || destino);
    a.removeAttr('data-href');
  });

  // Demais links.
  raiz.find('a[href]').each((_, el) => {
    const a = $(el);
    a.attr('href', reescreverHref(a.attr('href')));
  });

  // Estilos inline com url(...).
  raiz.find('[style*="url("]').each((_, el) => {
    const s = $(el);
    s.attr('style', s.attr('style').replace(/url\((['"]?)([^'")]+)\1\)/g, (m, q, u) => {
      const l = imagemLocal(u);
      return l ? `url(${q}${l}${q})` : m;
    }));
  });
}

// ---------------------------------------------------------------- CSS do tema e fontes

const TEMA = path.join(SRC, 'assets', 'tema');

/** Baixa um CSS e todos os url(...) dele para dirLocal, reescrevendo para caminhos relativos. */
async function importarCss(urlCss, arquivoLocal, { tratarImport } = {}) {
  let css = await baixarTexto(urlCss);
  const dirCss = path.dirname(arquivoLocal);

  if (tratarImport) {
    const imports = [...css.matchAll(/@import\s+url\((['"]?)([^'")]+)\1\);?/g)];
    for (const m of imports) {
      const local = await tratarImport(m[2]);
      css = css.replace(m[0], local ? `@import url("${local}");` : '');
    }
  }

  const urls = new Set([...css.matchAll(/url\((['"]?)([^'")]+)\1\)/g)].map((m) => m[2]));
  for (const u of urls) {
    if (u.startsWith('data:') || u.startsWith('#')) continue;
    if (/^fontes\//.test(u)) continue; // já local
    let remoto;
    try { remoto = new URL(u, urlCss); } catch { continue; }
    let destinoAbs;
    const img = imagemLocal(remoto.href);
    if (img) destinoAbs = path.join(SRC, img);
    else {
      destinoAbs = path.join(TEMA, 'arquivos', remoto.hostname, decodeURIComponent(remoto.pathname));
      filaDownloads.set(destinoAbs, remoto.href.split('#')[0]);
    }
    let rel = path.relative(dirCss, destinoAbs).split(path.sep).join('/');
    const sufixo = remoto.hash || (remoto.search.includes('#') ? '' : '');
    css = css.split(`url(${u})`).join(`url(${rel}${sufixo})`)
             .split(`url("${u}")`).join(`url("${rel}${sufixo}")`)
             .split(`url('${u}')`).join(`url('${rel}${sufixo}')`);
  }
  await gravar(arquivoLocal, css);
}

let contadorFontes = 0;
async function importarFontes(urlCssFontes) {
  const nome = `fontes/fontes-${++contadorFontes}.css`;
  await importarCss(urlCssFontes, path.join(TEMA, nome));
  return nome;
}

// ---------------------------------------------------------------- páginas

function frontMatter(obj) {
  const linhas = Object.entries(obj).map(([k, v]) => `${k}: ${JSON.stringify(v)}`);
  return `---\n${linhas.join('\n')}\n---\n`;
}

async function main() {
  console.log('1/5 Lendo o menu do site no ar…');
  const home = await baixarTexto(ORIGEM + '/');
  const $home = cheerio.load(home);
  const menu = $home('nav a[data-link-title]').map((_, a) => ({
    titulo: $home(a).attr('data-link-title'),
    caminhoAntigo: decodeURIComponent(new URL($home(a).attr('href'), ORIGEM).pathname),
  })).get();
  for (const item of menu) {
    item.url = item.caminhoAntigo === '/' ? '/' : slugAscii(item.caminhoAntigo);
    item.arquivo = item.url === '/' ? 'index' : item.url.replace(/^\/|\/$/g, '');
  }
  mapaPaginas = new Map(menu.map((i) => [i.caminhoAntigo, i.url]));
  console.log(`  ${menu.length} páginas no menu`);

  console.log('2/5 Baixando e convertendo as páginas…');
  const classesPorPagina = [];
  let emailAutor = null;
  for (const item of menu) {
    const html = item.caminhoAntigo === '/' ? home : await baixarTexto(ORIGEM + encodeURI(item.caminhoAntigo));
    const $ = cheerio.load(html);
    const titulo = $('title').text().replace(SUFIXO_TITULO, '').trim();
    const descricao = $('meta[name="description"]').attr('content') || '';
    const corpo = $('body');
    classesPorPagina.push({ item, classes: (corpo.attr('class') || '').split(/\s+/).filter(Boolean) });

    const conteudo = $('#content_area');
    if (!conteudo.length) { aviso(`sem #content_area em ${item.caminhoAntigo}`); continue; }
    limpar($, conteudo);

    item.fm = {
      title: titulo,
      tituloMenu: item.titulo,
      description: descricao,
      permalink: item.url,
      bodyId: corpo.attr('id') || '',
      // bodyClass é preenchido depois (só as classes que diferem entre páginas)
    };
    item.html = conteudo.html().trim();

    if (item.caminhoAntigo === '/') {
      // Cabeçalho (logo + título) e barra lateral: iguais em todas as páginas.
      const cab = $('header.jtpl-header');
      limpar($, cab);
      cab.find('a[href]').each((_, a) => {
        const h = $(a).attr('href');
        if (h === ORIGEM + '/' || h === '/') $(a).attr('href', '/');
      });
      await gravar(path.join(SRC, '_includes', 'partials', 'cabecalho.njk'),
        '{#- Gerado por scripts/importar-jimdo.mjs: cabeçalho (logo e título do site) -#}\n' +
        $.html(cab).replace(/\{\{|\{%|\{#/g, (m) => `{{ '${m}' }}`) + '\n');

      const lateral = $('[data-container="sidebar"]');
      // Botões de compartilhar: os links dependem da página -> viram variáveis Nunjucks.
      lateral.find('.cc-sharebuttons-element a').each((_, a) => {
        const el = $(a);
        const cls = el.attr('class') || '';
        if (cls.includes('facebook')) el.attr('href', 'http://www.facebook.com/sharer.php?u=@@URL@@&t=@@TITULO@@');
        else if (cls.includes('-x')) el.attr('href', 'https://x.com/share?text=@@TITULO@@&url=@@URL@@');
        else if (cls.includes('mail')) el.attr('href', 'mailto:?subject=@@TITULO@@&body=@@URL@@');
        else if (cls.includes('linkedin')) el.attr('href', 'http://www.linkedin.com/shareArticle?mini=true&url=@@URL@@&title=@@TITULO@@');
      });
      // Pega o e-mail do autor do rodapé (antes de limpar, ainda protegido pelo Cloudflare).
      const cf = lateral.find('a.__cf_email__[data-cfemail]').first();
      if (cf.length) emailAutor = decodificarCfEmail(cf.attr('data-cfemail'));
      limpar($, lateral);
      let htmlLateral = $.html(lateral)
        .replace(/\{\{|\{%|\{#/g, (m) => `{{ '${m}' }}`)
        .replace(/@@URL@@/g, '{{ urlAbsoluta | urlencode }}')
        .replace(/@@TITULO@@/g, '{{ (tituloMenu or title) | urlencode }}');
      await gravar(path.join(SRC, '_includes', 'partials', 'barra-lateral.njk'),
        '{#- Gerado por scripts/importar-jimdo.mjs: barra lateral comum (compartilhar + rodapé) -#}\n' + htmlLateral + '\n');
    }
    console.log(`  ✓ ${item.caminhoAntigo} -> ${item.url}`);
  }

  // Classes do <body>: as comuns vão para site.json, as específicas para cada página.
  const comuns = classesPorPagina[0].classes.filter((c) => classesPorPagina.every((p) => p.classes.includes(c)));
  for (const { item, classes } of classesPorPagina) {
    if (!item.fm) continue;
    item.fm.bodyClass = classes.filter((c) => !comuns.includes(c)).join(' ');
  }

  for (const item of menu) {
    if (!item.fm) continue;
    await gravar(path.join(SRC, 'paginas', item.arquivo + '.html'), frontMatter(item.fm) + item.html + '\n');
  }

  await gravar(path.join(SRC, '_data', 'navegacao.json'),
    JSON.stringify(menu.map(({ titulo, url }) => ({ titulo, url })), null, 2) + '\n');

  await gravar(path.join(SRC, '_data', 'site.json'), JSON.stringify({
    nome: 'Página particular de Gerson Avillez',
    sufixoTitulo: SUFIXO_TITULO,
    lang: 'pt-BR',
    emailAutor,
    classesBody: comuns.join(' '),
    origemJimdo: ORIGEM,
  }, null, 2) + '\n');

  console.log('3/5 Baixando CSS do tema e fontes…');
  // Busca no HTML bruto: parte dos <link> fica dentro de <noscript>.
  const achar = (re) => (home.match(re) || [])[1]?.replace(/&amp;/g, '&');
  const cssLayout = achar(/href="([^"]+\/layout\.css[^"]*)"/);
  const cssWeb = achar(/href="(https:\/\/assets\.jimstatic\.com\/web\.css[^"]+)"/);
  const cssBgr = achar(/href="(https:\/\/assets\.jimstatic\.com\/ownbgr\.css[^"]+)"/);
  if (!cssLayout || !cssWeb) throw new Error('CSS do tema não encontrado na página inicial');
  await importarCss(cssLayout, path.join(TEMA, 'layout.css'), {
    tratarImport: (u) => (u.includes('fonts.jimstatic.com') ? importarFontes(u.replace(/^\/\//, 'https://')) : null),
  });
  await importarCss(cssWeb, path.join(TEMA, 'web.css'));
  if (cssBgr) await importarCss(cssBgr, path.join(TEMA, 'ownbgr.css'));

  console.log(`4/5 Baixando ${filaDownloads.size} arquivos (imagens, fontes, ícones)…`);
  await baixarFila();

  console.log('5/5 Pronto.');
  if (avisos.length) {
    console.log(`\n${avisos.length} aviso(s):`);
    for (const a of [...new Set(avisos)]) console.log('  - ' + a);
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
