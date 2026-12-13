# Metodologia de Desenvolvimento

## Fluxo

1. Auditar arquitetura existente.
2. Implementar uma etapa isolada.
3. Reutilizar componentes antes de criar novos.
4. Criar testes que falhem sem a correção.
5. Executar testes unitários, integração opt-in e suites agregadas.
6. Atualizar documentação e escopo.
7. Registar pendências sem inventar sucesso live.

## Comandos

- Completo simulando: `npm run test:complete`
- Testes pytest simulados: `npm run test:pytest`
- Testes live: `npm run test:integration`
- Diagnóstico: `npm run diagnostics:complete`
- FastAPI: `npm run start:fastapi`

## Gestor de Tarefas

O painel utiliza a API de automação do FastAPI e persiste tarefas e execuções em `data/jarvis.sqlite3`. Para desenvolver com a integração ativa, execute em terminais separados:

1. `npm run start:fastapi`
2. `JARVIS_FASTAPI_URL=http://127.0.0.1:8010 npm start`

As tarefas criadas ficam pendentes de aprovação. Depois de aprovadas, podem ser executadas ou canceladas enquanto ainda não começaram. Sem `JARVIS_FASTAPI_URL`, a interface informa que o serviço Python está indisponível e não apresenta dados simulados.

## Aprovação

Alterações estruturais, migração definitiva do Express, operações nível 2/3 e dependências novas devem ser validadas antes da ativação.
