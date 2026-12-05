# Arquitetura J.A.R.V.I.S.

## Runtime principal

- Node.js/Express serve o dashboard HUD e mantém os fluxos atuais de chat, voz e Fish Audio.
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

O SQLite padrão é `data/jarvis.sqlite3`. O diretório `data/` é ignorado pelo Git. Conversas, memórias, tarefas de automação e auditoria usam o mesmo banco nesta fase.

## Limites

- Não há execuções arbitrárias de shell.
- Não há terminações de processos, alterações de ficheiros, instalações ou comandos destrutivos.
- Conteúdo externo é tratado como não confiável.
- API keys e tokens não são enviados ao frontend nem escritos em memórias.
- Conexões live só são executadas por testes opt-in ou ações explícitas do utilizador.
