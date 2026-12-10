# Ronda Sanitária — Confinamento

App online para a equipe registrar as aplicações da ronda sanitária do confinamento pelo celular.

- Login só com **usuário e senha de 5 números**, sem e-mail. Cada pessoa tem a sua
- **Administrador** com acesso a tudo: cadastra pessoas, troca senhas, bloqueia acessos, exporta relatórios e cancela qualquer lançamento
- Tela inicial com a tabela das aplicações do dia e o botão **Nova aplicação**
- O curral é escolhido em duas listas: **Linha** (A a P) e **Curral** (1 a 10), formando o código do curral, por exemplo **A1**. Os que já receberam aplicação hoje aparecem com ✓
- **Brinco** e **Caravana** do animal (opcionais)
- **Fotos** (até 5): tirar na hora com a câmera ou escolher da galeria. São reduzidas no celular antes de enviar e ficam guardadas num espaço privado do Supabase (bucket `fotos`). Funcionam offline também
- **Cadastro de animais** (tabela `animais`): brinco completo, caravana eletrônica, lote, linha/curral, data de entrada, dono e fornecedor. Ao escolher o curral, o app mostra lote, quantidade de animais, dias de confinamento e dono. Na lista, cada curral aparece como "vazio" ou com o número de animais
- **Leitura do brinco por foto**: toque no 📷 ao lado do campo Brinco e fotografe a orelha com o **brinco amarelo** (principal) e, se tiver, a **caravana vermelha**. O app lê os dois números, procura no cadastro e preenche brinco, caravana, lote, dias e dono
  - **Com internet:** usa a IA online (Anthropic), que é bem mais precisa. Custa por foto, cobrado na conta da empresa
  - **Sem internet:** usa a IA do próprio celular (grátis, menos precisa). Na primeira vez ela baixa uns 7 MB
- **Importar animais** (aba Usuários, só administrador): planilha Excel/CSV com as colunas brinco, caravana, lote, linha, curral, data_entrada, dono, fornecedor
- Cada aplicação tem **motivo** (Pneumonia, Casco leve, Casco grave… ou outro), **várias medicações** (cada uma com a dose em ml) e observação opcional
- **Editar** depois de lançada (quem lançou ou o administrador). A versão anterior fica guardada no banco, na tabela `aplicacoes_edicoes`
- ✓ verde = lançada na nuvem; ⏱ = aguardando envio
- A data é sempre a do dia e o responsável é quem está logado (não dá para alterar)
- Histórico compartilhado por toda a equipe, com busca por curral, linha ou medicação
- Registros **nunca são apagados**: um lançamento errado é *cancelado* com motivo e continua visível
- Exportação em **PDF** e **Excel** por período e curral, com resumo do total de ml por medicação
- **Funciona offline**: sem internet, a aplicação fica salva no celular e sobe sozinha para a nuvem assim que conectar, com a hora real do lançamento e sem duplicar
- Aviso no topo: **Conectado**, **Offline · N para enviar** ou **Enviando…**
- Pode ser instalado na tela inicial do Android e do iPhone

Tecnologia: site estático no **GitHub Pages** (gratuito) + **Supabase** (login e banco de dados, gratuito para começar).

---

## Passo 1 — Criar o banco de dados (Supabase)

1. Crie uma conta em https://supabase.com e toque em **New project**. Escolha a região **São Paulo** e anote a senha do banco.
2. No menu, abra **SQL Editor → New query**, cole todo o conteúdo de `supabase-schema.sql` e toque em **Run**.
3. Crie o **primeiro administrador** (você). Numa nova query, rode a linha abaixo, colocando a sua senha de 5 números no lugar de SUA_SENHA_DE_5_NUMEROS:
   ```sql
   select public.criar_usuario('devincenzi', 'Rodrigo Devincenzi', 'SUA_SENHA_DE_5_NUMEROS', true);
   ```
4. Em **Authentication → Sign In / Providers**, desative **Allow new users to sign up**. Assim, só entra quem o administrador cadastrar.
5. Clique em **Connect** (no topo) ou em **Project Settings → API Keys** e copie a **Project URL** e a **Publishable key** (`sb_publishable_...`). Em projetos antigos, use a chave **anon public**.

## Passo 2 — Configurar o app

Abra `config.js` e preencha `SUPABASE_URL` e `SUPABASE_ANON_KEY`. No mesmo arquivo, edite as listas `MEDICAMENTOS` e `MOTIVOS`, e as linhas e currais (`LINHAS`, `CURRAIS_POR_LINHA`).

A chave *anon* foi feita para ficar no app. A segurança vem das regras do banco, que já estão no SQL. **Nunca** coloque a chave *service_role* no app.

## Passo 3 — Publicar no GitHub Pages

1. No github.com, crie um repositório **público** chamado `ronda-sanitaria`.
2. Toque em **Add file → Upload files**, envie **todos** os arquivos e a pasta `lib`, e toque em **Commit changes**.
3. Em **Settings → Pages**, escolha a branch `main` e a pasta `/ (root)` e toque em **Save**.
4. O endereço será `https://SEU-USUARIO.github.io/ronda-sanitaria/`.

## Passo 4 — Cadastrar a equipe

Entre no app com o seu usuário de administrador e abra a aba **Usuários**. Para cada pessoa, preencha o nome, o usuário e uma senha de 5 números. Depois passe o usuário e a senha para ela.
Na mesma aba você troca a senha de quem esqueceu e bloqueia quem não deve mais entrar. As aplicações de quem foi bloqueado continuam no histórico.

## Instalar no celular

- **Android (Chrome):** menu ⋮ → **Instalar app**
- **iPhone (Safari):** **Compartilhar** → **Adicionar à Tela de Início**

## Regras de acesso

| Ação | Funcionário | Administrador |
|---|---|---|
| Lançar aplicação e ver a tabela do dia e o histórico | Sim | Sim |
| Editar aplicação | Só as próprias | Qualquer uma |
| Cancelar aplicação (com motivo) | Só as próprias | Qualquer uma |
| Exportar PDF e Excel | Não | Sim |
| Cadastrar pessoas, trocar senhas, bloquear | Não | Sim |
| Apagar aplicação | Ninguém (garante a rastreabilidade) | Ninguém |

## IA online para ler brincos (Anthropic)

1. Crie a conta da empresa em **platform.claude.com** (o antigo console.anthropic.com), cadastre o cartão em **Billing** e defina um **limite de gasto mensal**.
2. Em **API Keys**, crie uma chave (`sk-ant-...`). Ela é secreta: não coloque no app nem mande por mensagem.
3. No Supabase, abra **Edge Functions → Secrets**, adicione `ANTHROPIC_API_KEY` com a chave e clique em **Save**.
4. Em **Edge Functions → Deploy a new function → Via Editor**, use o nome `ler-brinco`, cole o conteúdo de `supabase/functions/ler-brinco/index.ts` e clique em **Deploy**. Deixe a verificação de JWT ligada.
5. (Opcional) Para usar o modelo mais barato, adicione o segredo `MODELO_IA` = `claude-haiku-5-5`. O padrão é `claude-sonnet-5-5`, mais preciso.

Custo aproximado com o Sonnet: menos de 1 centavo de dólar por foto. Acompanhe o gasto no painel da Anthropic.

## Fotos

- O SQL já cria o espaço de fotos (bucket **fotos**, privado). Só a equipe logada e ativa vê as fotos.
- Cada foto fica com uns 200 a 400 KB. O plano gratuito do Supabase tem 1 GB de arquivos, o que dá umas 3 mil fotos. Depois disso, é preciso o plano pago ou apagar fotos antigas pelo painel.

## Uso sem internet

- Para abrir o app sem internet, a pessoa precisa ter entrado **pelo menos uma vez com internet** naquele celular. Instalar na tela inicial ajuda.
- Lançamentos offline aparecem na tabela com o selo **Aguardando envio**. Se um deles foi lançado errado, toque nele e escolha **Descartar** antes que seja enviado.
- Cancelar uma aplicação que já foi enviada, ver o histórico completo e exportar precisam de internet.
- Se a pessoa **sair** do app com lançamentos pendentes, eles continuam guardados no celular e são enviados quando ela entrar de novo com o mesmo usuário. **Não limpe os dados do navegador** com envios pendentes.

## Observações

- Senha de 5 números é prática, mas fraca. O Supabase limita tentativas de login seguidas. Bloqueie na hora quem sair da equipe.
- O plano gratuito do Supabase pausa o projeto depois de 7 dias **sem nenhum acesso**. Com uso diário, isso não acontece. Para uso oficial, avalie o plano pago e faça backup periódico (Database → Backups).
- O Excel sai com uma linha por medicação (para somar as doses) e uma aba "Resumo por medicação".
