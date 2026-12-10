import { EleventyHtmlBasePlugin } from "@11ty/eleventy";

/**
 * Build do site com Eleventy.
 *
 * Variáveis de ambiente (preenchidas automaticamente no GitHub Actions):
 *   PATH_PREFIX  subpasta onde o site é publicado, ex.: "/gerson-website/" (padrão "/")
 *   SITE_URL     endereço público completo, ex.: "https://carloshallan.github.io/gerson-website"
 *
 * Os links no HTML são escritos a partir da raiz ("/biografia/", "/assets/...") e o
 * EleventyHtmlBasePlugin acrescenta o PATH_PREFIX na saída. Assim o mesmo código funciona
 * em usuario.github.io/repo, em usuario.github.io e em domínio próprio.
 */
export default function (eleventyConfig) {
  eleventyConfig.addPlugin(EleventyHtmlBasePlugin);

  eleventyConfig.addPassthroughCopy({ "src/assets": "assets" });
  eleventyConfig.addPassthroughCopy({
    "node_modules/photoswipe/dist/photoswipe-lightbox.esm.min.js": "assets/vendor/photoswipe/photoswipe-lightbox.esm.min.js",
    "node_modules/photoswipe/dist/photoswipe.esm.min.js": "assets/vendor/photoswipe/photoswipe.esm.min.js",
  });

  eleventyConfig.setServerOptions({ showAllHosts: false });

  return {
    dir: {
      input: "src",
      includes: "_includes",
      data: "_data",
      output: "_site",
    },
    // As páginas em src/paginas/*.html são HTML puro vindo do Jimdo: não passam por template.
    htmlTemplateEngine: false,
    markdownTemplateEngine: "njk",
    pathPrefix: process.env.PATH_PREFIX || "/",
  };
}
