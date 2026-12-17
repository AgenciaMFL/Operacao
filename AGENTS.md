# Agrosementes

- `public/index.html`, `public/styles.css` e `public/script.js` são o site estático. Preserve os textos em português brasileiro e mantenha os caminhos de recursos relativos a `public/`.
- `public/dados/` contém os dados estáticos exibidos no site; `public/js/` contém bibliotecas incluídas no ZIP. Mantenha a ordem de carregamento dos scripts em `public/index.html`.
- `public/fontes/`, `public/img/` e `public/video/` contêm os recursos de mídia. Ao substituir um recurso publicado com cache imutável, use um novo nome para o arquivo e atualize suas referências.
- `netlify.toml` define `public/` como o diretório publicado. `public/_headers` contém os cabeçalhos de segurança e cache. Mantenha documentação e arquivos internos fora de `public/`.
