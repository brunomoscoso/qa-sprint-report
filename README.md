# QA Sprint Report — estrutura inicial

Automação local em Node.js, TypeScript e Playwright, com Microsoft Edge visível.
Sem backend, servidor, base de dados ou chamadas diretas às APIs Jira/Xray.

## Estado atual

A estrutura inicial foi criada. O próximo passo acordado é estabelecer o percurso
até à pesquisa avançada e às queries, usando os seletores que serão fornecidos.
Os seletores de resultados/carregamento aguardam validação no Jira real. Os seletores de exportação Excel
foram configurados a partir das imagens fornecidas. O percurso
preliminar em `jiraSearch.ts` deve ser ajustado à navegação real antes da utilização.
Não houve validação no Jira corporativo nem execução do MFA nesta etapa.

## Preparação

Requisitos: Node.js 22 ou superior, npm e Microsoft Edge instalado.
No terminal do VS Code, dentro de `qa-sprint-report`:

```powershell
npm install
Copy-Item .env.example .env
```

Preencher apenas `JIRA_URL` e `JIRA_LOGIN_EMAIL` no `.env`. Não foram copiados
segredos nem configurações privadas do T2D. Verificar a URL e o e-mail antes da execução.
As JQL ficam em `src/queries/<tipo>/query.ts`, o registo em `src/queries/registry.ts`
e os seletores em `src/config/selectors.ts`.
Os parâmetros das sprints ficam em `src/config/sprints.ts`, na lista
`sprints: readonly SprintConfig[]`: `project`, `sprint`, `sprintsID`,
`currentSprintNumber` e `previousSprintNumber`. A configuração inicial contém
os valores fornecidos. As JQL usam os construtores importados de IntegracaoFollowUp.
Os tempos de espera, opções CSV e a issue opcional de confirmação do login ficam em
`src/config/project.ts`. Com `authIssue` vazio, abre-se a pesquisa diretamente,
com deteção automática dos botões Columns e Export após o login.
Para executar as oito queries com a configuração atual:

```powershell
npm run check
npm run report
```

Concluir o login/MFA no Edge. Não há perguntas no terminal. Para cada query,
o programa aguarda os resultados, configura as 15 colunas e exporta o Excel com
Test Runs. Fecha o Edge após concluir a recolha.

Para cada query, o programa abre a pesquisa, preenche `#advanced-search` e clica
em `button.search-button`. Verifica a JQL na URL e aguarda a atualização dos resultados ou o estado
sem resultados e interrompe a execução se detetar erro ou exceder o tempo de espera.
Os seletores desses estados em `src/config/selectors.ts` precisam de validação real.
Queries vazias ou inválidas são rejeitadas; já não existe fallback para pesquisa sem filtro.

## Queries e pastas dos downloads

Origem: `C:/Users/User/Desktop/IntegracaoFollowUp/src/queries`.
Foram importados os nove ficheiros `query.ts` e as dependências de construção/validação.
Os extratores de dados da tela e os cálculos de métricas do outro projeto não fazem
parte deste fluxo de exportação. O projeto original não foi alterado.

Cada tipo tem a sua pasta em `src/queries/`:

- `stories-in-scope-qa` (Story/Requirement no projeto configurado)
- `stories-percent-story-points`
- `stories-with-tests`
- `stories-without-tests`
- `stories-ready-for-production`
- `stories-carried-over`
- `weekly-test-executions-dev`
- `weekly-test-executions-qua`

As cinco queries de sprint executam uma vez por projeto/sprint. DEV e QUA executam
uma vez por projeto. Stories carried over usa os números e prefixo das sprints
atual/anterior. Configurar projetos/sprints em `src/config/sprints.ts`.

Os downloads são separados assim:

```text
downloads/current/<tipo-query>/<projeto-identificador-sprint-ou-período>/
  query.json
  <projeto-identificador-sprint-ou-período>.xlsx (ou .xls)
```

O identificador do projeto inclui um hash curto para distinguir nomes semelhantes.
O nome sugerido pelo Jira não é usado: cada ficheiro recebe o identificador da
query. Cada execução substitui os downloads em `downloads/current` e o relatório em `output/current`. `query.json`
regista a JQL, o tipo e o projeto usados nessa exportação.

Os períodos fixos do projeto original foram preservados em `src/config/weeklyPeriods.ts`:
DEV de 2026-10-26 até antes de 2026-10-30; QUA de 2026-10-26 até antes de 2026-10-29.
Definir o respetivo override como `null` ativa a semana da execução em Europe/Lisbon.
`npm test` valida a geração das queries e a separação dos destinos sem abrir o Jira.

## Testar apenas o login/MFA

Depois de `npm install --include=dev`, preencher `JIRA_URL` e
`JIRA_LOGIN_EMAIL` no `.env`. Por defeito, `authIssue` fica vazio e o login abre
diretamente `/issues/?jql=`. Executar:

```powershell
npm run test:mfa
```

Este comando usa o fluxo de autenticação existente, sem exigir queries nem
exportar CSV. Introduzir a senha e concluir o MFA manualmente no Edge.
O teste deteta os botões Columns e Export no Jira e fecha o navegador automaticamente.
O pedido de MFA depende da política corporativa; o teste não força um novo desafio.

## Colunas base da pesquisa

Para aplicar a lista de 15 colunas em **My Defaults** sem executar queries nem exportar:

```powershell
npm run inspect:columns
```

Concluir o login/MFA no Edge. O comando pesquisa cada coluna, marca apenas as
que faltam, aplica com **Done** e reabre o menu para confirmar a seleção.
Isto atualiza as preferências **My Defaults** da conta no Jira. As colunas
adicionais e a ordem existente são preservadas; a lista não impõe uma ordem.
O navegador fica aberto para revisão até ser fechado manualmente.

A lista reutilizável está em `src/config/columns.ts`. Os títulos abreviados
`Links`, `T`, `P` e `Components` correspondem às opções `Linked Issues`,
`Issue Type`, `Priority` (campo padrão) e `Component/s` do menu.
Os identificadores foram obtidos da inspeção local. Se faltar algum campo,
a execução falha antes de aplicar ou exportar.

O fluxo `report` verifica estas colunas após cada query, antes do download.
Esta ordem garante a seleção das colunas no contexto da pesquisa atual:
preencher JQL → Search → aguardar resultados → Columns/My Defaults → Done → Export.
O comando `report` aguarda automaticamente o estado da pesquisa, sem confirmação no terminal.
`npm run inspect:columns` aplica as colunas e guarda a inspeção em
`output/inspection/columns.json`. `npm run configure:columns` executa o mesmo fluxo.

## Exportação Excel com Test Runs

Para testar a configuração de colunas seguida do download na pesquisa aberta pelo teste:

```powershell
npm run inspect:columns -- --download
```

O teste abre `/issues/?jql=` (pesquisa sem restrição) e, após o login, configura
as colunas e seleciona **Export → XRay Issue Navigator with Test Runs**.
Guarda o resultado em `downloads/inspection/teste-pesquisa.xlsx` ou `.xls`,
conforme a extensão devolvida pelo Jira. O navegador permanece aberto.

O comando `report` reutiliza essa exportação para cada query, depois de verificar
as colunas, usando o identificador da query como nome do ficheiro. O download
é iniciado pelo clique na interface, sem construir URLs de exportação nem
fixar os parâmetros JQL/filterId da imagem. A correspondência entre as colunas
My Defaults e o conteúdo deste modelo Better Excel precisa de validação real.
Após a recolha, `report` lê os Excel e gera o relatório HTML descrito abaixo.

## Relatório HTML — Sprint Follow-up

Após o download de `weekly-test-executions-dev`, o fluxo lê as Keys únicas desse
XLSX e visita `/browse/<Key>` para cada uma, numa aba do mesmo contexto autenticado.
O carregamento é confirmado por `#summary-val`. Não há perguntas no terminal.
As visitas ficam em `dev-test-executions.json`, junto do Excel. A extração de campos
dessas páginas ainda aguarda os seletores; visitar uma página não significa que os
dados adicionais já tenham sido extraídos. A aba de visita fecha ao terminar.
Se uma página falhar, regista o erro e interrompe a execução.

O relatório usa o estilo visual do T2D: cabeçalho azul, cartões de indicadores,
cartões e tabela de resumo da sprint, sem detalhes operacionais nem legendas explicativas. Os valores vêm dos ficheiros
exportados, não da imagem de referência. O T2D original não foi alterado.

Para gerar sem voltar ao Jira, a partir da execução mais recente em `downloads/`:

```powershell
npm run report:local
```

Também aceita uma pasta específica: `npm run report:local -- downloads/<execução>`.
Os resultados ficam em `output/current/report.html` e `report.json`, substituídos a cada geração.
Ao iniciar `npm run report`, os ficheiros da execução anterior em `downloads/current`
e `output/current` são removidos. Se a execução falhar, ficam apenas os dados parciais da nova execução.
`npm run report` gera estes ficheiros automaticamente depois dos downloads.

O leitor usa PowerShell/.NET já disponíveis no Windows, sem novas dependências.
Suporta `.xlsx` e a folha `Issue Navigator`. Ficheiros `.xls` são rejeitados com
uma mensagem explícita. Os Excel originais permanecem intactos.

Regras desta primeira versão:

- Âmbito QA: contagem de chaves únicas e soma dos Story Points de `stories-in-scope-qa`, com Story/Requirement no projeto e sprint configurados. Este mesmo Excel fornece a base das percentagens com/sem testes.
- Com/sem testes: as respetivas queries; percentagem = SP da query / SP do âmbito × 100.
- GTRs: chaves `GTR-*` únicas na coluna Links de `stories-with-tests`, reutilizando o Excel usado para contar as issues com testes.
- Linhas repetidas por Test Runs não duplicam issues nem Story Points.
- A soma usa os SP disponíveis. Issues sem SP ou com valores contraditórios não contribuem para a soma, mas continuam na contagem de issues. O JSON preserva os valores ausentes e a respetiva contagem. Sem exportação, o total continua indisponível.
- As exportações e os detalhes das issues ficam registados no JSON; o HTML apresenta apenas o resumo e as queries no rodapé.
- As queries duplicadas `stories-by-sprint` e `gtr-with-tests` já não são executadas. Extrações antigas continuam legíveis: a primeira pode servir como origem do âmbito se a JQL for equivalente; a segunda é usada apenas quando não existir `stories-with-tests`. Não são contadas duas vezes quando ambas existem.
- A célula Percentagem de SP do âmbito QA mostra apenas a parcela Story: SP Story / (SP Story + SP Feature) × 100, usando `stories-percent-story-points`. Requirements são excluídos; dados ausentes ou denominador zero mostram «—».

Datas da sprint/entrega, duração, dias decorridos e Task Test
aguardam regras/dados adicionais e aparecem como pendentes. Campos
manuais estão em `src/config/report.ts`; não se infere o nome da sprint a partir
de issues que podem pertencer a várias sprints.

O HTML funciona localmente, permite copiar o resumo em texto,
guardar uma cópia HTML e imprimir para PDF. Os detalhes e referências aos
Excel originais ficam no report.json. Não envia dados por email.

## Autenticação de referência

`src/auth/microsoftAuth.ts` deriva de
`C:/Users/User/Desktop/t2d/src/services/browser.service.ts`.
Mantém o Edge visível, os seletores Microsoft de e-mail
e de avanço, a espera inicial de 2 segundos, a procura do e-mail por 30 segundos,
a espera de até 10 minutos pelo regresso ao Jira. Quando configurada uma issue,
aguarda ainda até 90 segundos por `#summary-val`; na pesquisa, aguarda Columns e Export.
Senha e MFA são introduzidos manualmente. A página de extração abre no mesmo
contexto autenticado. Não se persistem cookies, senhas, tokens ou códigos MFA.

Adaptações: configuração por parâmetro, caminhos de imports, downloads aceites
explicitamente e fecho do navegador em caso de erro de inicialização.
O projeto T2D original não foi alterado.

## Módulos preparados

- `config/queries.ts`: queries identificadas, ativáveis e validadas antes do login.
- `services/jiraSearch.ts`: esqueleto da pesquisa pela interface, pendente dos seletores.
- `services/fileDownload.ts`: captura de download por clique na interface e gravação local; pendente de validação.
- `processors/csvProcessor.ts`: leitor CSV preservado, sem utilização no fluxo Excel atual.
- `utils/runDirectory.ts`: reutiliza `downloads/current` e limpa os resultados anteriores antes de cada execução.
- `reports/reportGenerator.ts`: geração do HTML e JSON a partir dos Excel descarregados.

Os ficheiros da automação ficam em `downloads/current/` e os relatórios em
`output/current/`. O parser CSV mantém cabeçalhos e linhas como arrays posicionais,
sem converter valores nem interpretar os campos Xray. Aceita CSV apenas com
cabeçalho, rejeita ficheiros vazios, páginas HTML e linhas com colunas inconsistentes.
Separador e codificação ficam em `src/config/project.ts`; a leitura atual é em memória.
Dados Xray ausentes da exportação não são recolhidos por outra via.

Limites de exportação do Jira, confirmações adicionais e diferenças de versão
devem ser verificados na validação real. Não há garantia de recolha integral até
essa validação. As métricas implementadas são as descritas na secção do relatório HTML.

Referências técnicas: [downloads Playwright](https://playwright.dev/docs/downloads)
e [opções CSV Parse](https://csv.js.org/parse/options/).
