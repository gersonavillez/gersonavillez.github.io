// Endereço público do site (sem barra no final). No GitHub Actions vem de actions/configure-pages.
const siteUrl = (process.env.SITE_URL || "http://localhost:8080").replace(/\/$/, "");

export default {
  siteUrl: () => siteUrl,
  // URL absoluta da página atual: usada no <link rel="canonical"> e nos botões de compartilhar.
  urlAbsoluta: (data) => siteUrl + (data.page?.url || "/"),
};
