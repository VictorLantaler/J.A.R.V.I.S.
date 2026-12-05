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

## Aprovação

Alterações estruturais, migração definitiva do Express, operações nível 2/3 e dependências novas devem ser validadas antes da ativação.
