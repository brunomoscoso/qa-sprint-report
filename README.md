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

Em `src/config/sprints.ts`, preencha os projetos na lista `projectConfigs`.
Cada objeto dessa lista cria um bloco independente. Pode repetir o mesmo
`project` para apresentar a sprint atual e uma sprint fechada: em cada objeto,
preencha os seus próprios `sprintsID`, `currentSprintNumber`,
`previousSprintNumber`, `sprintStart` e `sprintEnd`. Mesmo num bloco de sprint
fechada, `currentSprintNumber` identifica a sprint apresentada e
`previousSprintNumber` a anterior a ela. Para sprints com números ou datas
diferentes, use objetos separados. A seleção do relatório permite escolher
cada bloco individualmente; métricas, DEV/QUA e Stories transitadas ficam
dentro do respetivo bloco.

Após esta alteração, execute `npm run report` para extrair os dados com os
novos identificadores por bloco. As exportações com identificadores antigos
não são reutilizadas pelo gerador.

Projetos vazios, incompletos ou com parâmetros inválidos ficam inativos; apenas
os projetos completos entram na execução e na lista de projetos configurados do
relatório. Se nenhum estiver completo, a execução termina antes de abrir o Jira
com uma mensagem a indicar os campos por configurar.

Os logs mostram o progresso das consultas, os totais DEV/QUA e o caminho do
relatório. Para incluir detalhes de pesquisas, colunas e links, execute
`npm run report -- --verbose`. A opção também funciona nos comandos de inspeção.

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
`sprintStart` e `sprintEnd` (YYYY-MM-DD, ambos inclusivos).
Preencher manualmente `currentSprintNumber` (atual) e `previousSprintNumber`
(passada), com inteiros positivos e diferentes. Ambos definem a consulta de
Stories transitadas; o resumo usa o valor atual configurado.
Por exemplo: atual `2701` e passada `2612`. Ajuste-os para o ciclo pretendido.
`sprintsID` continua a ser o ID interno do Jira, diferente destes valores.
Os tempos de espera, opções CSV e a issue opcional de confirmação do login ficam em
`src/config/project.ts`. Com `authIssue` vazio, abre-se a pesquisa diretamente,
com deteção automática dos botões Columns e Export após o login. A navegação
inicial também usa o limite `uiTimeout` (60 segundos por defeito); se exceder
esse limite noutra máquina, confirme primeiro o acesso ao Jira nessa máquina
(incluindo VPN/proxy corporativo) e se o Edge consegue abrir a mesma URL.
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
uma vez por bloco configurado. Stories carried over usa os números e prefixo das sprints
atual/anterior. Configurar projetos/sprints em `src/config/sprints.ts`.

Os downloads são separados assim:

```text
downloads/current/<tipo-query>/<id-curto>/
  query.json
  <id-curto>.xlsx (ou .xls)
```

O identificador tem 26 caracteres (`q-` e um hash do bloco e âmbito da consulta),
para evitar caminhos demasiado longos no Windows. Separa projetos repetidos,
sprints e períodos distintos, sem depender da ordem na lista. O projeto, as
datas e os números das sprints continuam disponíveis em `query.json` e no relatório.
Ao atualizar para os identificadores curtos, execute `npm run report` para
recolher os dados nas novas pastas; `report:local` não migra as fontes antigas.
O nome sugerido pelo Jira não é usado: cada ficheiro recebe o identificador da
query. Cada consulta atualizada substitui apenas os seus dados em `downloads/current`; o relatório é regenerado em `output/current`. `query.json`
regista a JQL, o tipo e o projeto usados nessa exportação.

### Atualização dos dados e preservação dos textos

`npm run report` usa apenas dados produzidos nessa execução. Exportações antigas
podem continuar no disco, mas não entram no relatório. A seleção de fontes fica
em `downloads/current/report-sources.json`; períodos e consultas que já não
correspondem à configuração atual também são ignorados. Se uma consulta falhar,
os seus dados anteriores não são apresentados como atuais.

Nas execuções com `--project`, `--query` ou `--id`, apenas as consultas selecionadas
são renovadas; as fontes não selecionadas continuam disponíveis se corresponderem
à configuração atual. `report:local` respeita essa seleção e não consulta o Jira.

Notas, destaques, pontos de atenção, riscos e mitigações são guardados automaticamente
no navegador e restaurados ao abrir o relatório regenerado. O título semanal
acompanha as datas novas até ser editado manualmente; depois, o título personalizado
também é preservado. Campos apagados e linhas removidas permanecem apagados.
Use o mesmo navegador/perfil e endereço do relatório. Trocar de máquina, limpar os
dados do navegador ou alternar entre `file://` e `http://localhost` não transfere os
rascunhos. `Guardar HTML` cria uma cópia com os textos atuais, independente desses
rascunhos. Textos em relatórios anteriores a esta funcionalidade precisam ser
copiados para os campos do novo relatório uma vez.

DEV e QUA usam as datas manuais de cada projeto em `src/config/sprints.ts`,
sem cálculo da semana corrente nem overrides separados. Por exemplo, com
`sprintStart: '2026-11-26'` e `sprintEnd: '2026-12-26'`, a JQL usa
`resolutiondate >= "2026-11-26 00:00" AND resolutiondate <= "2026-12-26 23:59"`.
As duas datas aparecem exatamente como configuradas, com horários explícitos.
Datas ausentes, inválidas ou invertidas interrompem a execução antes do login e da limpeza dos downloads.
Os nomes das pastas `weekly-test-executions-dev` e `weekly-test-executions-qua`
são mantidos para compatibilidade com as extrações existentes.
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

No fluxo `npm run report`, depois de terminar as consultas Jira selecionadas,
o programa gera e abre o relatório HTML e fecha a sessão de extração do navegador.

A tabela «Links de Acesso Dashboard» apresenta o dashboard de controlo dos GTRs
(ID por definir, apresentado como `-`), 22609 (Processos Críticos) e 22911 (APIs),
com descrições fixas e linhas de cores alternadas, e é incluída na
cópia para Outlook e no HTML guardado. Os IDs podem ser
alterados em `src/config/sprints.ts`, na lista `dashboards`; os links usam `JIRA_URL`.

O relatório começa com uma caixa editável “QA WEEKLY REPORT | INTEGRAÇÃO” e o
período de segunda a sexta da semana da geração, no fuso Europe/Lisbon. Pode editar
o texto diretamente no HTML; “Guardar HTML” preserva a edição e “Copiar resumo”
inclui a caixa. Para fixar as datas nas próximas gerações, configure em
`src/config/report.ts`: `weeklyPeriod: { start: '2026-11-23', end: '2026-11-27' }`.
O valor `null` repõe o cálculo automático. Estas datas não alteram as queries.

Após o download de DEV ou QUA, o fluxo lê as Keys da coluna `Links` do XLSX e
visita cada issue no mesmo contexto autenticado. Confirma o tipo em `#type-val`
e lê os pontos em `#customfield_10106-val`. As visitas ficam em
`dev-test-executions.json` ou `qua-test-executions.json`, junto do Excel.
Stories com campo vazio, `None` ou sem campo visível após a espera entram na
tabela com SP `-`. Zero continua a ser exibido como `0`. Todas as TEs
exportadas aparecem: quando não existe Story confirmada, a coluna `Sem User story`
apresenta as keys associadas, sem prefixo. Células sem dados ficam com `-`. Esses links
não são contados como Stories. Sem pontos conhecidos para todas as Stories, o total e
a percentagem permanecem indisponíveis. Erros de acesso ou valores inválidos
continuam a ser registados como falhas de recolha.

O relatório usa o estilo visual do T2D: cabeçalho azul, cartões de indicadores,
cartões e tabela de resumo da sprint, sem detalhes operacionais nem legendas explicativas. Os valores vêm dos ficheiros
exportados, não da imagem de referência. O T2D original não foi alterado.

Para gerar sem voltar ao Jira, a partir da execução mais recente em `downloads/`:

```powershell
npm run report:local
```

Também aceita uma pasta específica: `npm run report:local -- downloads/<execução>`.
Os resultados ficam em `output/current/report.html` e `report.json`, substituídos a cada geração.
`npm run report` atualiza as consultas configuradas e inclui apenas fontes desta execução.
Uma falha numa consulta não interrompe as restantes nem impede a geração do relatório.
Cada consulta tem até 3 tentativas, com pausas de 2 e 4 segundos e uma nova página
do navegador em cada tentativa. Apenas a consulta que falhou é repetida; as já
concluídas não voltam a executar. Cada tentativa usa ficheiros separados para não
misturar resultados. O `status.json` regista o número de tentativas e o último erro.
Se o novo Excel for inválido ou o download falhar, os dados anteriores dessa consulta
são preservados no disco, mas omitidos do relatório. Se o Excel já for válido mas a recolha DEV/QUA falhar, ficam disponíveis
o Excel novo e as Stories já recolhidas; percentagens incompletas não são calculadas.
O relatório mostra o estado e a data da última tentativa por consulta. Os erros
detalhados ficam no `status.json` da consulta. Ficheiros ilegíveis são omitidos e
identificados no relatório. A execução devolve código 1 se houver consultas com falhas,
mesmo quando o relatório foi gerado.

### Atualizar apenas uma parte

Listar as consultas, projetos e IDs disponíveis (sem abrir o Jira):

```powershell
npm run report -- --list
```

Executar apenas uma família de consultas, mantendo todos os outros resultados:

```powershell
npm run report -- --query stories-ready-for-production
npm run report -- --query weekly-test-executions-dev
npm run report -- --query weekly-test-executions-qua
```

Valores aceites por `--query`:

| Consulta | Parte atualizada |
| --- | --- |
| `stories-in-scope-qa` | Âmbito QA |
| `stories-percent-story-points` | Story Points de Stories e Features |
| `stories-with-tests` | Stories com testes |
| `stories-without-tests` | Stories sem testes |
| `stories-ready-for-production` | Stories prontas para produção |
| `stories-carried-over` | Stories transitadas |
| `weekly-test-executions-dev` | Excel e recolha de Stories DEV |
| `weekly-test-executions-qua` | Excel e recolha de Stories QUA |

Para limitar também a um projeto, use o nome exato apresentado em `--list`:

```powershell
npm run report -- --query stories-with-tests --project "NOME_EXATO_DO_PROJETO"
```

Pode repetir `--query` para atualizar várias partes. Para uma sprint específica,
combine `--query` com `--id` usando o ID apresentado em `--list`.
Os filtros são validados antes de abrir o Jira. O relatório completo é regenerado
com os novos dados e os resultados preservados; as percentagens são recalculadas
com as fontes disponíveis, que podem ter datas de atualização diferentes.
Para gerar novamente o relatório sem recolher dados: `npm run report:local`.

O leitor usa PowerShell/.NET já disponíveis no Windows, sem novas dependências.
Suporta `.xlsx` e a folha `Issue Navigator`. Ficheiros `.xls` são rejeitados com
uma mensagem explícita. Os Excel originais permanecem intactos.

Regras desta primeira versão:

- Âmbito QA: contagem de chaves únicas e soma dos Story Points de `stories-in-scope-qa`, com Story/Requirement no projeto e sprint configurados. Este mesmo Excel fornece a base das percentagens com/sem testes.
- Com/sem testes: as respetivas queries; percentagem = SP da query / SP do âmbito × 100.
- GTRs: chaves `GTR-*` únicas na coluna Links de `stories-with-tests`, reutilizando o Excel usado para contar as issues com testes.
- Linhas repetidas por Test Runs não duplicam issues nem Story Points.
- A soma usa os SP disponíveis. Issues sem SP ou com valores contraditórios não contribuem para a soma, mas continuam na contagem de issues. O JSON preserva os valores ausentes e a respetiva contagem. Sem exportação, o total continua indisponível.
- As exportações e os detalhes das issues ficam registados no JSON; o HTML agrupa os indicadores e tabelas num bloco por projeto, sem exibir as queries.
- As queries duplicadas `stories-by-sprint` e `gtr-with-tests` já não são executadas. Extrações antigas continuam legíveis: a primeira pode servir como origem do âmbito se a JQL for equivalente; a segunda é usada apenas quando não existir `stories-with-tests`. Não são contadas duas vezes quando ambas existem.
- A célula Percentagem de SP do âmbito QA mostra apenas a parcela Story: SP Story / (SP Story + SP Feature) × 100, usando `stories-percent-story-points`. Requirements são excluídos; dados ausentes ou denominador zero mostram «—».

Datas da sprint/entrega, duração, dias decorridos e Task Test
aguardam regras/dados adicionais e aparecem como pendentes. Campos
manuais estão em `src/config/report.ts`. O campo `currentSprintNumber` em `src/config/sprints.ts` define a sprint atual.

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
- `utils/runDirectory.ts`: prepara `downloads/current` preservando os dados nas atualizações.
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

### Seleção de projetos no relatório

A área lateral permite selecionar os projetos incluídos no relatório, com ações para selecionar todos ou limpar a seleção. O filtro aplica-se ao resumo, DEV/QUA, sprints anteriores, cópia para Outlook e impressão/PDF. Guardar HTML preserva a seleção e permite alterá-la ao reabrir.

Adicione projetos à lista de `src/config/sprints.ts`, repetindo a estrutura existente com os respetivos valores. Não é necessário alterar a interface. Projetos configurados sem dados na extração apresentam uma mensagem. Fontes de projetos removidos da configuração não entram no relatório.

Cada projeto tem um bloco com cabeçalho próprio e secções internas para âmbito, cobertura, Stories prontas para produção, atividades DEV/QUA e sprints anteriores. Quando existem várias sprints no mesmo projeto, o âmbito e as Stories prontas para produção ficam agrupados por sprint; as atividades do período da sprint e o histórico do projeto aparecem uma vez. As queries permanecem nos ficheiros de dados e não são exibidas no HTML.
