# Escopo inicial — J.A.R.V.I.S.

## Visão

Criar um assistente pessoal acessível no computador, capaz de conversar em português, responder a perguntas e executar algumas tarefas simples com a confirmação do usuário quando necessário.

Este documento define uma proposta de MVP. A interface principal usa Node.js/Express no Codespaces, com Gemini para conversa e Fish Audio para síntese de voz; um protótipo anterior em Python permanece como modo de terminal. A plataforma final ainda precisa ser definida.

**Tecnologias do protótipo atual:** Node.js, Express, HTML/CSS/JavaScript e Three.js.

## Objetivo do MVP faseado

Construir, em entregas incrementais, uma primeira versão utilizável que permita ao usuário:

- conversar por texto com o assistente;
- ouvir respostas e enviar comandos por voz;
- consultar informações simples, como data e hora;
- criar e consultar lembretes;
- executar rotinas diárias simples previamente aprovadas pelo usuário;
- configurar a integração de IA sem expor chaves ou credenciais no código.

## Funcionalidades previstas no MVP

Os itens abaixo descrevem o produto pretendido, não significam que todas as funções já estejam implementadas. O estado e os critérios de cada entrega estão no plano de fases.

1. **Conversa:** interface simples para enviar mensagens e visualizar respostas em português.
2. **Voz:** captura de fala e leitura das respostas em voz alta, com opção de continuar usando texto.
3. **Comandos básicos:** consulta de data e hora e gerenciamento de lembretes.
4. **Confirmação:** pedir confirmação antes de executar qualquer ação que altere dados ou afete outros serviços.
5. **Automação diária:** permitir ativar rotinas locais simples, como abrir aplicativos, criar lembretes e executar consultas repetíveis já cadastradas.
6. **Tratamento de falhas:** informar quando a conexão, o serviço de IA ou o reconhecimento de voz não estiver disponível.
7. **Privacidade básica:** não salvar conversas por padrão; explicar quais dados são enviados a serviços externos, se houver.

## Fora do escopo do MVP

- controle de dispositivos domésticos;
- envio autônomo de mensagens, compras ou alterações em contas;
- execução arbitrária de comandos no computador;
- acesso contínuo ao microfone ou ativação por palavra-chave;
- memória permanente de conversas ou perfil detalhado do usuário;
- aplicativo móvel e suporte a múltiplos usuários.

Esses itens podem ser avaliados em fases futuras, com requisitos de segurança e privacidade próprios.

## Requisitos não funcionais

- interface e mensagens em português;
- credenciais armazenadas fora do código-fonte;
- erros apresentados de forma clara, sem simular sucesso;
- recursos de voz opcionais, permitindo uso por texto;
- documentação de configuração e execução local.

## Critérios de aceite do MVP completo

- O usuário consegue iniciar uma conversa por texto e receber uma resposta.
- Se a voz estiver disponível, o usuário consegue falar um comando e ouvir a resposta; se não estiver, o modo texto continua funcionando.
- O assistente informa data e hora corretamente.
- O usuário consegue criar e consultar um lembrete.
- Falhas de rede ou de serviços aparecem como erros claros.
- Nenhuma ação externa ou potencialmente destrutiva é executada sem confirmação.
- O projeto pode ser configurado e iniciado seguindo as instruções documentadas.

## Estimativa inicial

Estimativa para uma pessoa desenvolvendo com serviços e bibliotecas existentes:

- **Definição e validação do escopo:** 30–60 minutos.
- **MVP com conversa, voz e lembretes:** aproximadamente 3–7 dias úteis.

A estimativa depende da plataforma escolhida, da disponibilidade de serviços de IA e voz e de como os lembretes devem funcionar. Não inclui publicação, aplicativo móvel nem integrações domésticas.

## Plano de fases e estado

As fases são incrementais: cada uma deve preservar os critérios das fases anteriores. Estimativas são aproximadas e podem mudar após testes no Codespace e confirmação dos requisitos de lembretes e desktop.

### Fase 0.0 — Escopo e decisões iniciais

**Objetivo:** definir o MVP, as limitações de privacidade e as integrações externas antes de ampliar as capacidades do assistente.

**Entregas**

- Escopo em português com critérios de aceite.
- Limites explícitos: sem execução arbitrária de comandos, ações externas autônomas, microfone sempre ativo ou memória permanente de conversas.

**Conclusão:** concluída. A decisão de plataforma final e o desenho dos lembretes continuam pendentes.

### Fase 0.1 — Configuração e primeira conversa

**Objetivo:** armazenar credenciais fora do código e comprovar conversa com IA e síntese de voz.

**Entregas**

- Configurador local para Gemini e Fish Audio; `.env` ignorado pelo Git.
- Cliente de conversa Gemini com erros legíveis e tentativas limitadas para indisponibilidade HTTP 503.
- Síntese Fish Audio usando a chave e o ID de voz fornecidos.
- Modo inicial de terminal para validar a integração.

**Critérios de conclusão**

- As chaves não aparecem no frontend, no histórico Git ou nas mensagens normais do terminal.
- A conversa retorna resposta real ou informa claramente por que falhou.
- O áudio é gerado pela Fish Audio e pode ser reproduzido.

**Estado:** concluída. A primeira versão Python permanece como alternativa de terminal; a aplicação principal evoluiu para Node.js/Express.

### Fase 0.2 — Interface de conversa e privacidade

**Objetivo:** permitir conversa por navegador e tornar explícito o tratamento dos dados.

**Entregas**

- Envio e visualização de mensagens em português.
- Contexto temporário mantido na memória do processo, com ação para limpar.
- Opção de voz de saída; voz indisponível não impede conversa por texto.
- Aviso de quais serviços externos recebem mensagens e respostas.
- Estado “configurado” separado de uma conexão ainda não testada.

**Critérios de conclusão**

- Conversar e receber erros de API sem expor chaves.
- Limpar o contexto e não restaurar histórico após reiniciar o servidor.
- Informar que mensagens vão ao Gemini e que, com voz ativa, respostas também vão à Fish Audio.

**Estado:** concluída; incorporada à interface HUD atual.

### Fase 0.3 — Holographic Command Center

**Objetivo:** substituir a interface simples por um HUD responsivo, mantendo IA e voz funcionais.

**Entregas**

- Dashboard escuro laranja/âmbar em HTML e CSS, servido por Express.
- Identidade visual premium em preto, âmbar e dourado suave, com hierarquia tipográfica e dimensões legíveis em desktop e telas pequenas.
- Núcleo holográfico 3D animado em Three.js: malha poliédrica cristalina, circuitos luminosos, anéis orbitais inclinados e partículas, com estados de standby, listening, processing, speaking e error; sem globo ou carcaça mecânica.
- HUD desktop em tela inteira, sem largura máxima do dashboard; composição central cresce com o viewport e câmera Three.js enquadra os anéis em proporção à área 3D.
- Regras de layout verificáveis para monitores grandes/ultrawide, telas intermédias e dispositivos estreitos; painéis laterais continuam presentes e podem rolar em ecrãs de menor altura.
- Relógio, data e calendário locais.
- Clima atual e máxima/mínima opcionais: solicitar permissão de localização antes de enviar coordenadas ao Open-Meteo.
- Painéis de configuração e diagnóstico; estado visual não deve alegar conexão real antes de uma resposta.
- Entrada de voz iniciada explicitamente pelo usuário através da Web Speech API em português.
- Histórico apenas durante a sessão, opção de limpar, aviso de privacidade, animação inicial e suporte a movimento reduzido.
- Backend Express: chaves somente no servidor, limite de tamanho das mensagens, respostas de áudio temporárias em memória e tentativas limitadas a erros HTTP 503.

**Critérios de conclusão**

- Texto funciona sem permissão de microfone e sem credenciais de Fish Audio.
- Com voz configurada, o áudio pode ser reproduzido no navegador; bloqueio de autoplay mantém controles manuais.
- Recusa de localização não transmite coordenadas.
- Indicadores fictícios são identificados como visuais; erros de serviço aparecem como erros.
- Layout continua utilizável em telas menores e o núcleo tem fallback caso WebGL não esteja disponível.

**Estado:** implementação e refinamento visual concluídos; testes de backend, regras responsivas, sintaxe e smoke test HTTP passaram. Falta validação visual manual em navegador/dispositivos reais; clima e reconhecimento ainda dependem das permissões e disponibilidade do navegador/rede.

### Extensão — Motor Multi-IA local e remoto

**Estado:** implementação no backend Express; conexões reais dependem de chaves válidas e do serviço Ollama instalado no computador.

- Nesta fase, os únicos provedores de IA suportados são Gemini, DeepSeek, Ollama local e OpenAI; não adicionar outros sem nova decisão de escopo.
- TURBO consulta em paralelo Gemini, DeepSeek, Ollama local e OpenAI configurados, e utiliza a primeira resposta válida.
- FULL consulta em paralelo Gemini, DeepSeek e Ollama configurados e sintetiza as respostas disponíveis com OpenAI.
- Ollama usa o endpoint local `http://127.0.0.1:11434/api/chat`; não requer chave e não aceita hosts remotos nesta integração.
- O configurador solicita as três chaves externas e o nome de um modelo Ollama já instalado, preservando cópia do `.env` existente e retirando a configuração antiga Meta Llama ativa.
- O diagnóstico só marca Ollama conectado após uma inferência real; ausência de serviço ou modelo é reportada como erro.
- Testes automatizados verificam os modos, o contexto local, validação do host e respostas dos provedores usando stubs.

### Fase 4 da migração — Memória e contexto

**Estado:** concluída no backend FastAPI paralelo.

- Histórico e contexto curto continuam persistidos no SQLite existente.
- O limite padrão enviado ao router é de 20 mensagens.
- Foi criado `MemoryEngine` para centralizar conversa curta, memória local autorizada, exportação e eliminação.
- Memórias de longa duração são armazenadas no mesmo SQLite, sem vetores externos nesta etapa.
- API keys, tokens, palavras-passe e credenciais são rejeitados pela memória.
- Endpoints preparados: `/api/memory`, `/api/memory/{key}` e `/api/conversations/{id}/export`.
- Nenhum ficheiro visual ou fluxo Express foi alterado nesta etapa.

### Etapas 5 a 7 da arquitetura — Voz, visão e controlo seguro

**Estado:** implementação paralela concluída no backend FastAPI.

- A síntese de voz reutiliza Fish Audio e reporta configuração sem alegar conexão não testada.
- Speech-to-Text permanece no navegador através da Web Speech API; nenhuma gravação contínua foi adicionada.
- A visão aceita imagens JPEG, PNG ou WebP em Base64 e envia análise real ao Gemini quando configurado.
- A visão valida tamanho (10 MB), MIME e resposta vazia; outros provedores não recebem dados visuais nesta etapa.
- Computer Control é read-only nesta versão: estado da plataforma, disco, memória, uptime e CPUs locais.
- A lista de processos apenas expõe PID, nome e estado, sem argumentos, pipes ou execução de comandos.
- Nenhuma aplicação é aberta, ficheiro é alterado ou processo é terminado pelo backend.
- Não foram adicionadas operações arbitrárias ou destrutivas.

### Etapas 8 a 10 da arquitetura — Investigação, automação e segurança

**Estado:** implementação paralela concluída no backend FastAPI.

- A investigação aceita apenas URLs HTTP/HTTPS públicas, bloqueia redes privadas e extrai texto HTML com limite de 1 MB.
- Conteúdo externo é marcado como não confiável e nunca é executado como instrução.
- Tarefas automatizadas ficam persistidas em SQLite e requerem aprovação explícita antes da execução.
- A allowlist de automação permite apenas pesquisa pública, estado/processos locais, exportação de memória e consultas de sistema.
- Não existe execução de shell, abertura de aplicações ou alterações externas arbitrárias nesta etapa.
- Segurança utiliza níveis 1/2/3, STOP global, retoma explícita e auditoria persistida.
- Falhas e ações sensíveis são registadas sem incluir API keys ou payloads secretos.

### Etapas 10 a 14 da arquitetura — Segurança, testes e instalação

**Estado:** consolidação concluída no backend paralelo.

- Autorização de operações distingue consulta, confirmação humana e bloqueio.
- Auditoria local aplica sanitização a credenciais em resultados.
- STOP global bloqueia tarefas até retoma explícita.
- Bateria agregada executa Node, unittest e pytest simulados sem chamadas externas.
- Testes live continuam opt-in e separados.
- Diagnóstico completo reporta módulos, configuração booleana e estado local sem imprimir API keys.
- Bootstrap Linux e Windows cria ambiente virtual, instala dependências Node/Python e não altera credenciais.
- Dependências e limites são documentados no README e no ESCOPO.

### Etapas 15 a 19 — Monitorização, arquitetura e encerramento

**Estado:** consolidação concluída.

- `/api/diagnostics` agrega estado local do runtime, módulos, provedores configurados e STOP sem executar chamadas live.
- O diagnóstico separa configuração de conexão testada e não cria resultados fictícios.
- `docs/architecture.md` define runtime principal, FastAPI paralelo, módulos e persistência.
- `docs/security.md` define níveis, STOP, auditoria e tratamento de credenciais.
- `docs/development.md` define auditoria, implementação isolada, testes, documentação e aprovação.
- `scripts/generate-closeout-report.py` gera um relatório sanitizado em `reports/jarvis-closeout.json`.
- Migração definitiva do Express, testes live e validação visual continuam pendentes, sem serem apresentados como concluídos.

### Fase 0.4 — Data, hora e lembretes

**Objetivo:** transformar os painéis informativos em capacidades úteis do assistente.

**Entregas previstas**

- Respostas confiáveis à data e hora locais.
- Criar e consultar lembretes pela interface conversacional.
- Definir armazenamento local e mecanismo de notificação, documentando se os lembretes sobrevivem ao reinício.
- Pedir confirmação clara antes de criar, alterar ou remover lembretes.
- Exibir lembretes e próximos eventos na interface, sem alegar integração com um calendário externo inexistente.

**Critérios de conclusão**

- Testes cobrindo criação, consulta, persistência escolhida, horários inválidos, confirmação e erros de notificação.
- Nenhum lembrete é alterado sem confirmação.
- O usuário entende onde os dados ficam e como apagá-los.

**Estado:** primeiro incremento implementado na aplicação Express; a fase permanece em andamento.

- Consultas determinísticas de data e hora usam Europe/Lisbon e não chamam provedores de IA.
- Lembretes para hoje/amanhã com hora HH:MM são pré-visualizados e só criados após confirmação explícita; também podem ser listados e removidos com confirmação.
- Lembretes persistem em `data/reminders.json`, excluído pelo Git, e sobrevivem ao reinício do servidor. O comando de limpar conversa não os apaga.
- A notificação do navegador só é solicitada ao confirmar um lembrete; sem permissão, o aviso aparece dentro do app. Lembretes vencidos enquanto o app está fechado são apresentados quando a página é reaberta.
- A localização do arquivo é local, mas o conteúdo ainda não é criptografado. Gestão de chaves/criptografia e edição/recorrência de lembretes ficam para etapas posteriores.
- Não há integração com Google Calendar/Outlook nem notificações de sistema quando o navegador está fechado.

**Critérios ainda pendentes:** criptografia e gestão de lembretes recorrentes/edição. O conjunto atual tem testes para confirmação, cancelamento, persistência, horários inválidos e entrega única de notificação.

### Fase 0.5 — Automação diária

**Objetivo:** permitir que o J.A.R.V.I.S. execute rotinas locais simples e repetíveis, com horários definidos pelo usuário e aprovação explícita.

**Entregas previstas**

- Criar, listar, alterar, pausar e remover tarefas diárias pela interface.
- Abrir aplicativos previamente cadastrados pelo usuário em uma allowlist local.
- Criar lembretes e rotinas que executem ações já disponíveis, como consulta de estado, pesquisa pública e exportação de memória.
- Persistir tarefas e horários no SQLite local, incluindo estado de ativação e próxima execução.
- Exibir uma prévia da rotina antes da execução e pedir confirmação para criar, alterar ou ativar ações sensíveis.
- Registrar criação, aprovação, execução e falhas em auditoria, sem gravar credenciais ou conteúdo secreto.
- Permitir STOP global, cancelamento individual e retomada explícita de uma rotina.
- Enviar notificações locais quando houver implementação de notificação no sistema operacional ou navegador.

**Limites desta fase**

- Não executar comandos arbitrários de shell ou scripts enviados pelo usuário.
- Não abrir aplicativos fora da allowlist configurada ou alterar arquivos de forma não explicitamente aprovada.
- Não enviar mensagens, realizar compras, controlar casas inteligentes ou alterar contas externas.
- Não iniciar tarefas no primeiro acesso ao sistema sem ativação explícita do usuário.
- A primeira versão não depende de calendário externo, agentes em segundo plano externos ou suporte a múltiplos usuários.

**Critérios de conclusão**

- Testes cobrem criação de rotina, validação de horário, persistência após reinício, aprovação, cancelamento e retomada.
- Testes cobrem allowlist de aplicativos, payload inválido, falha de aplicativo não encontrado e STOP global.
- Nenhuma rotina é criada ou executada sem a confirmação exigida pela política de segurança.
- A interface informa claramente quando uma tarefa está pendente, ativa, concluída, cancelada ou falhou.
- A rotina não expõe dados de credenciais, argumentos privados ou informações sensíveis nos logs.

**Estado:** planejada. Implementação não iniciada.

### Migração arquitetural — Fases 1 a 4

**Estado:** iniciada, com Fases 1 e 2 concluídas como documentação e Fases 3 e 4 preparadas sem ativação no servidor Express.

#### Fase 1 — Auditoria e documentação

**Conclusão:** concluída.

- Backend principal identificado: Node.js/Express em `server.js`.
- Interface HUD identificada em `public/index.html`, `public/css/interface.css` e `public/js/`.
- Implementação Python alternativa identificada em `jarvis.py`.
- Endpoints, integrações Gemini/Fish Audio, histórico em memória e gestão de áudio foram inventariados.
- Os riscos de contexto global e áudio concorrente foram registrados.
- Nenhuma alteração visual foi realizada.

#### Fase 2 — Aprovação da arquitetura

**Conclusão:** concluída para o desenho inicial.

- Assistente definido como aplicação pessoal de utilização individual.
- FastAPI será o backend principal futuro.
- Express permanecerá ativo como servidor de transição.
- SQLite foi aprovado como opção preferencial para persistência futura.
- REST será usado inicialmente; WebSocket não será introduzido nesta etapa.
- Os contratos atuais serão preservados durante a migração.

#### Fase 3 — Preparação da estrutura FastAPI

**Estado:** concluída em ambiente paralelo.

- Estrutura paralela criada em `backend/app/`.
- Configuração separada em `backend/app/config.py`.
- Modelos HTTP separados em `backend/app/models/`.
- Rotas paralelas de status e chat preparadas em `backend/app/api/routes/`.
- Aplicação FastAPI definida em `backend/app/main.py`.
- Dependências FastAPI/Uvicorn documentadas em `pyproject.toml`.
- Ambiente virtual configurado em `.venv/` e dependências FastAPI, Uvicorn e HTTPX instaladas após autorização.
- A aplicação FastAPI não está integrada ao Express e não substitui o servidor atual.
- Express e interface HUD permanecem sem alterações.

#### Fase 4 — Migração do Gemini

**Estado:** concluída como migração paralela e coberta por testes HTTP e de unidade.

- Cliente Gemini centralizado em `backend/app/services/gemini.py`.
- Histórico é recebido como argumento opcional e ainda não possui persistência.
- Retries HTTP 503, timeout, parsing de resposta e erros permanecem compatíveis com o comportamento existente.
- Endpoint FastAPI paralelo `/api/chat` preparado.
- Endpoint `/api/status` preparado.
- Credenciais continuam lendo apenas `AI_API_KEY`, `AI_PROVIDER` e `GEMINI_MODEL` do ambiente ou `.env`.
- Fish Audio, SQLite e integração do Express não fazem parte desta etapa.
- Testes HTTP verificam `health`, `status` e o contrato do endpoint `chat` sem chamar APIs externas reais.

**Critérios de conclusão da etapa**

- Estrutura FastAPI existe sem substituir Express.
- Cliente Gemini não expõe a chave em respostas ou payloads públicos.
- Respostas vazias e erros remotos são recusados de forma explícita.
- Testes unitários cobrem configuração, sucesso, resposta vazia e indisponibilidade.
- Nenhum ficheiro visual foi alterado.

### Migração arquitetural — Fases 5 a 8

#### Fase 5 — Migração do Fish Audio e gestão de voz

**Estado:** concluída como integração paralela no backend FastAPI.

- Serviço Fish Audio preparado em `backend/app/services/fish_audio.py`.
- Síntese validada e erro de voz não invalida a resposta textual.
- O áudio temporário recebe UUID e é persistido em `data/audio/`.
- Endpoint FastAPI `/api/audio/{audio_id}` preparado.
- Credenciais continuam no servidor e não são expostas ao HUD.

#### Fase 6 — Migração do histórico e persistência

**Estado:** concluída com SQLite.

- Persistência criada em `backend/app/services/conversation_store.py`.
- Banco padrão: `data/jarvis.sqlite3`.
- O diretório `data/` está excluído do Git.
- Tabelas previstas para conversas e mensagens.
- Histórico limitado a 20 mensagens no contexto enviado ao Gemini.
- Conversa padrão pessoal criada automaticamente.
- Endpoints de conversas e reset preparados em `backend/app/api/routes/conversations.py`.
- Compatibilidade `/api/reset` preparada na API FastAPI.

#### Fase 7 — Integração com o HUD

**Estado:** concluída sem alterar elementos visuais.

- Express aceita `JARVIS_FASTAPI_URL` como feature flag de integração.
- Quando configurado, `/api/status`, `/api/chat`, `/api/reset` e `/api/audio/:id` podem ser encaminhados ao FastAPI.
- Sem `JARVIS_FASTAPI_URL`, o Express mantém integralmente o comportamento anterior.
- Nenhum ficheiro em `public/` foi alterado.

#### Fase 8 — Testes completos e validação

**Estado:** concluída.

- Testes cobrem persistência SQLite após recriação do repositório.
- Testes cobrem reset isolado por conversa.
- Testes cobrem síntese e recuperação de áudio.
- Testes HTTP cobrem saúde, estado e chat FastAPI.
- Testes Node.js cobrem proxy Express/FastAPI e preservação dos endpoints existentes.
- 20 testes Python passaram.
- 9 testes Node.js passaram.
- Smoke HTTP confirmou `/api/health` e `/api/conversations`.

#### Fase 9 — Transição gradual do Express

**Estado:** concluída como transição por feature flag.

- `JARVIS_FASTAPI_URL` ativa o encaminhamento opcional dos endpoints de estado, chat, reset e áudio.
- A ausência da variável mantém o comportamento atual do Express.
- Falhas de rede com FastAPI fazem o Express continuar com o cliente Node.js existente.
- O frontend e os URLs públicos não foram alterados.
- Express permanece disponível como fallback até decisão de desativação.

**Critérios de conclusão**

- Proxy pode ser ativado sem mudar o HUD.
- Falha da FastAPI não impede o fallback Node.js.
- Smoke HTTP e testes do proxy passaram.

#### Fase 10 — Estabilização da migração

**Estado:** concluída para a base paralela atual.

- Scripts npm de FastAPI e testes agregados adicionados.
- SQLite, áudio temporário e diretórios persistentes documentados.
- `.gitignore` exclui `data/`.
- README documenta execução separada e integração opcional.
- Credenciais continuam fora do frontend e do repositório.
- Nenhuma remoção definitiva do Express foi efetuada.

**Critérios de conclusão**

- Um novo ambiente consegue instalar e iniciar seguindo o README.
- Testes Python e Node.js passam.
- Interface visual não foi alterada.
- Migração pode continuar pelas fases seguintes sem reconstrução.

### Ajuste visual — barra de comandos e painel direito

**Estado:** concluído.

- Barra inferior convertida para uma composição em grid que preserva estado de voz, microfone, formulário e botão de áudio.
- Espaçamentos e larguras foram ajustados para desktop, tablets e dispositivos estreitos.
- Painel lateral direito configurado para impedir o corte dos cartões por flexbox.
- Painéis do lado direito mantêm `height: auto`, `flex: 0 0 auto` e conteúdo acessível.
- Em layouts até 1000 px, o painel direito deixa de usar altura máxima interna e passa a acompanhar o fluxo da página.
- Nenhum cartão, texto, componente ou funcionalidade foi removido.
- Nenhum HTML funcional ou identidade visual J.A.R.V.I.S. foi alterado.

### Substituição visual — Arc Reactor

**Estado:** concluído.

- O símbolo da referência foi convertido para `public/images/arc-reactor.png`.
- O fundo branco da referência foi removido com canal alfa transparente.
- O mesmo PNG é utilizado no logo superior e no cartão 04 — IDENTIFICAÇÃO.
- Os tamanhos são ajustados individualmente sem deformação.
- Nenhuma funcionalidade, estrutura textual ou componente externo foi alterado.

### Fase 0.5 — Estabilização, privacidade e compatibilidade

**Objetivo:** preparar o MVP para uso consistente, com falhas e limites documentados.

**Entregas previstas**

- Verificação manual em navegadores modernos, desktop e telas móveis, incluindo WebGL, microfone e reprodução de áudio.
- Testes de integração, mensagens de erro, configuração limpa e instalação reproduzível.
- Revisão de exposição de portas no Codespaces: encaminhamento privado; o protótipo não implementa autenticação.
- Instruções para atualizar e revogar chaves comprometidas; nunca registrar segredos ou conversas por acidente.
- Documentar dependências de Gemini, Fish Audio, reconhecimento de fala e Open-Meteo, incluindo indisponibilidade e custos.

**Critérios de conclusão**

- Um novo Codespace consegue instalar e iniciar seguindo o README.
- Testes automatizados passam e fluxos manuais principais são verificados.
- Limitações, dados enviados e opções de limpeza estão visíveis antes do uso.

**Estado:** não iniciada.

### Fase 0.6 — Avaliação de desktop com Tauri

**Objetivo:** avaliar empacotamento local após estabilizar a interface web.

**Entregas previstas**

- Decidir sistemas operacionais suportados e se o servidor Node deve ser embutido ou separado.
- Prova de conceito Tauri sem incluir segredos no bundle do frontend.
- Confirmar acesso local ao microfone, armazenamento e atualizações com permissões mínimas.

**Critérios de conclusão**

- Decisão documentada de prosseguir ou não com desktop.
- Se aprovada, prova de conceito executável e validada nos sistemas escolhidos.

**Estado:** futura; fora da primeira versão do MVP.

## Decisões pendentes e limites atuais

- Sistema alvo final: Codespace/navegador, Windows, macOS ou Linux.
- Persistência e notificações de lembretes; política de retenção de dados além da sessão atual.
- Navegadores e dispositivos que serão oficialmente suportados.
- Se e quando uma aplicação Tauri será necessária.
- As imagens de referência são links externos; o layout atual segue a descrição visual textual e precisa de validação visual com as imagens acessíveis.

## Regra geral para concluir uma fase

Uma fase só passa a “concluída” quando suas entregas estão no repositório, critérios são testados, documentação de uso está atualizada e limitações conhecidas estão registradas. Credenciais, áudios temporários e históricos de conversa nunca devem ser adicionados ao Git.

