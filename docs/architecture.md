# Arquitetura J.A.R.V.I.S.

## Runtime principal

- Node.js/Express serve uma única interface de conversa; o painel de sistemas integrado expõe módulos locais sem alternar para a vista holográfica antiga.
- A interface reutiliza o reactor antigo `public/images/arc-reactor.png` e adapta a conversa e os cartões de sistemas a ecrãs estreitos.
- O Express expõe uma API aditiva de conversas separadas, com mensagens e contexto mantidos apenas na memória do processo. O endpoint legado de chat continua a usar a conversa predefinida.
- Pesquisa, seleção e criação de conversas refletem apenas esse histórico volátil; não existe persistência nem autenticação multiutilizador no Express.
- Tema e nome do perfil são preferências locais no navegador. O chat Express não oferece upload de ficheiros.
- FastAPI é um backend paralelo que expõe contratos REST equivalentes e permite migração gradual.
- O Express pode encaminhar alguns endpoints ao FastAPI através de `JARVIS_FASTAPI_URL`.
- Quando o encaminhamento falha, o Express mantém o comportamento local como fallback.

## Módulos Python

- `core`: Orchestrator central para tarefas de chat.
- `services`: cliente HTTP, router multi-IA, Gemini, Fish Audio e persistência.
- `memory`: contexto curto e memórias autorizadas em SQLite.
- `voice`: síntese com Fish Audio; captura STT permanece no navegador.
- `vision`: análise de imagens via Gemini com limites de tamanho e MIME.
- `computer`: consultas locais read-only de sistema e processos.
- `research`: fetch HTML público com bloqueio de redes privadas.
- `automation`: allowlist de tarefas locais, aprovação humana e histórico.
- `security`: níveis de operação, STOP global e auditoria.

## Persistência

O SQLite padrão do backend FastAPI é `data/jarvis.sqlite3`. O diretório `data/` é ignorado pelo Git. Conversas, memórias, tarefas de automação e auditoria desse backend usam o mesmo banco nesta fase. O histórico de conversa mantido pelo Express é independente e volátil; não é sincronizado com o SQLite.

## Limites

- Não há execuções arbitrárias de shell.
- Não há terminações de processos, alterações de ficheiros, instalações ou comandos destrutivos.
- Conteúdo externo é tratado como não confiável.
- API keys e tokens não são enviados ao frontend nem escritos em memórias.
- Conexões live só são executadas por testes opt-in ou ações explícitas do utilizador.
