# Site oficial de Gerson Avillez (William Fontana)

Migração do site [gersonavillez.jimdofree.com](https://gersonavillez.jimdofree.com) para o GitHub Pages,
mantendo o visual idêntico ao original. O site é gerado com [Eleventy](https://www.11ty.dev/) e publicado
automaticamente pelo GitHub Actions a cada `push` na branch `main`.

## Estrutura

```
.github/workflows/deploy.yml   build + publicação no GitHub Pages
eleventy.config.js             configuração da build
scripts/importar-jimdo.mjs     importador usado uma vez para trazer o conteúdo do Jimdo
src/
├─ paginas/                    uma página por arquivo (HTML do conteúdo + título/descrição no topo)
├─ _data/
│  ├─ navegacao.json           itens e ordem do menu
│  └─ site.json                nome do site, e-mail do autor, classes do tema
├─ _includes/
│  ├─ layouts/base.njk         estrutura da página (igual ao tema do Jimdo)
│  └─ partials/                menu, cabeçalho (logo), barra lateral, rodapé
├─ assets/
│  ├─ img/<id>/                imagens (originais e tamanhos usados pelo tema)
│  ├─ tema/                    CSS, fontes e ícones do tema original
│  ├─ css/site.css             ajustes próprios
│  └─ js/site.js               galerias, foto ampliada, "voltar ao topo", formulário
├─ sitemap.njk, sitemap-xml.njk, robots-txt.njk, 404.njk
```

## Rodar localmente

Requer Node.js 20 ou mais novo.

```bash
npm install
npm start          # http://localhost:8080 com recarga automática
npm run build      # gera o site em _site/
```

## Editar o conteúdo

- **Texto de uma página:** edite o arquivo em `src/paginas/`. O conteúdo é HTML, com a mesma
  marcação do Jimdo (`j-module`, `j-text`, etc.), que é o que mantém o visual igual.
- **Título e descrição (Google):** no bloco entre `---` no topo do arquivo da página.
- **Menu:** `src/_data/navegacao.json` (ordem e nomes). Uma página nova precisa de um arquivo em
  `src/paginas/` com `permalink` igual à `url` do menu.
- **Imagens:** coloque o arquivo em `src/assets/img/` e use o caminho a partir da raiz,
  por exemplo `/assets/img/minha-foto.jpg`. A build acrescenta a subpasta do GitHub Pages.

## Publicação

O workflow `.github/workflows/deploy.yml` roda a cada `push` na `main`. Em
**Settings → Pages**, a origem precisa estar como **GitHub Actions**.

O site fica em **https://gersonavillez.github.io/**, endereço que sai do repositório
`gersonavillez/gersonavillez.github.io`. A build lê do GitHub Pages a subpasta e o endereço
público, então continua funcionando se o repositório mudar de dono ou de nome (num repositório
comum, como `dono/site`, o endereço vira `https://dono.github.io/site/`).

## Diferenças em relação ao Jimdo

- Saíram o anúncio do Jimdo, os links de login, "About" e a política de privacidade do Jimdo no rodapé.
- O formulário de contato abre o programa de e-mail do visitante com a mensagem pronta
  (o envio do Jimdo não existe fora da plataforma).
- Os endereços das páginas não têm acento: `/citacoes-proverbiais/` em vez de `/citações-proverbiais/`.
- Os vídeos continuam vindo do YouTube.

## Sobre o importador

`npm run importar` baixa de novo o site do Jimdo e **sobrescreve** `src/paginas/`, `src/_data/`,
as parciais `cabecalho.njk`/`barra-lateral.njk` e o tema. Depois que o conteúdo passar a ser
editado aqui, não rode de novo: ele só serve enquanto o Jimdo estiver no ar e for a fonte.
