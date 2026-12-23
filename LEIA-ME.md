# Painel de obras — SEMOVI / Prefeitura de Altamira

## Funcionamento
- **Público:** frentes de serviço, filtros, abas, painéis e registros. Sem edição.
- **⚙ Administração:** pede a senha e libera frentes, abas, painéis, backup e exportações.

## 1. Apps Script (fotos + publicar configurações)
Faça com a **conta Google dona da pasta do AppSheet**.
1. script.google.com → **Novo projeto** → apague tudo e cole o conteúdo de `Code.gs`.
2. Troque `SENHA` se quiser.
3. Selecione a função `testar` → **Executar** → autorize.
4. **Implantar → Nova implantação → App da Web**. Executar como: **Eu**. Quem pode acessar: **Qualquer pessoa**.
5. Copie a URL que termina em `/exec`.
6. No Drive, compartilhe a pasta de imagens (e a `Files`, dos PDFs) **de cada frente** como **Qualquer pessoa com o link → Leitor**.

## Pasta de cada frente
No site: ⚙ → **Configurar frente** (ou **Nova frente**) → cole o link da pasta que contém a pasta de imagens → **Salvar**.
A conta do script precisa ter acesso a todas essas pastas.

Ao alterar o script depois: **Implantar → Gerenciar implantações → Editar → Nova versão** (mantém a mesma URL).

## 2. config.js
Cole a URL em `api: ''`.

## 3. GitHub + Vercel
Envie o conteúdo do zip (o `index.html` na raiz). Na Vercel: Framework Preset **Other**, sem Build Command.
**Não envie o `Code.gs`** ao GitHub: ele contém a senha.

## 4. Primeiro acesso
Abra o site → ⚙ → senha → ajuste o que quiser. Aparece "Alterações publicadas" e todos passam a ver.

## Observações
- Sem o Apps Script, a senha é conferida só no navegador e as alterações **não** aparecem para os visitantes.
- A senha inicial é previsível; troque no `Code.gs`.
