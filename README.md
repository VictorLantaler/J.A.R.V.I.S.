# J.A.R.V.I.S.
Um projeto meu apenas!!!

## Estado e fases

A aplicação web Node.js/Express abre numa interface de conversa responsiva, com tema escuro por defeito, tema claro opcional, pesquisa e seleção de conversas recentes. As conversas permanecem apenas na memória do processo Node.js e desaparecem quando o servidor reinicia; o tema e o nome do perfil são preferências locais do navegador. O chat Express não oferece anexos, pelo que a interface não apresenta um botão de upload indisponível. O botão **Painel de sistemas** abre um painel integrado, sem alternar para a antiga interface, e preserva clima opcional, calendário, notificações, lembretes, inteligência, automação, monitorização e o laboratório 3D. A interface principal reutiliza a imagem antiga `arc-reactor.png` do J.A.R.V.I.S. Os fluxos existentes de chat, voz do navegador/Fish Audio, microfone, privacidade e limpeza do contexto foram preservados.

A interface de conversa ocupa toda a largura disponível com fundo cinzento contínuo; a barra lateral pode ser recolhida e o conteúdo adapta-se a ecrãs estreitos. O painel de sistemas organiza os módulos existentes em cartões responsivos. A monitorização mostra utilização real de CPU e RAM do host Node.js, latência observada no navegador e estado da ligação local; métricas indisponíveis aparecem como “N/D”. O gráfico de CPU usa amostras reais e a waveform é identificada como visual decorativo. A visualização de atividade da interface continua explicitamente simulada. Comandos locais de data/hora e lembretes não chamam provedores de IA; lembretes confirmados persistem em `data/reminders.json` e podem gerar notificações do navegador após autorização. A Fase 0.4 continua em andamento para completar as demais capacidades e proteções.

## Laboratório 3D da F.R.I.D.A.Y.

O laboratório usa Three.js e GLTFLoader. Não inclui modelos demonstrativos feitos de primitivas nem assets de terceiros: categorias sem um ficheiro local verificado são marcadas como indisponíveis. Para explorar um modelo real, importe um `.glb` ou um `.gltf` juntamente com os ficheiros auxiliares referenciados; o conjunto tem limite de 100 MB e é processado no navegador, sem envio ao servidor. São suportados os decoders Draco, Meshopt e KTX2 já distribuídos com a dependência Three.js do projeto.

O reactor antigo é servido a partir de `public/images/arc-reactor.png`, reutilizado na sidebar, no estado inicial e no painel de identidade. Na aba de Inteligência, a F.R.I.D.A.Y. usa um modelo Arc Reactor 3D Three.js com peças metálicas, reflexos de ambiente, fundo transparente e núcleo luminoso azul-ciano, respeitando a preferência por movimento reduzido.

Os materiais glTF originais são preservados no modo **REALISTA**; **TÉCNICO**, **WIREFRAME** e **RAIO-X** são tratamentos temporários. A iluminação usa um ambiente de estúdio local gerado com `RoomEnvironment`, sombras, oclusão ambiente e bloom; não há um HDRI externo no repositório. OrbitControls oferece órbita, zoom, deslocamento e vistas frontal, superior e lateral. A vista **EXPLODIDO** só fica disponível quando o ficheiro declara pelo menos dois grupos separáveis. Seleção, materiais, função e relações mostram apenas nomes/metadados presentes no ficheiro; dados ausentes e licença não verificada são explicitados.

Não há integração de API com Sketchfab, Poly Haven, NASA ou Smithsonian: este projeto não tem credenciais nem uma seleção de assets com licença verificada para essas fontes. Obtenha os ficheiros segundo os termos do respetivo fornecedor e importe-os localmente.

O documento [ESCOPO.md](./ESCOPO.md) descreve objetivos, entregas, critérios de conclusão, estado e dependências de cada fase, além das decisões ainda pendentes.

## Configurar e executar no GitHub Codespaces

Por enquanto, o J.A.R.V.I.S. suporta somente Gemini, DeepSeek, Ollama local e OpenAI.

Instalação reproduzível do ambiente Python e Node:

```bash
bash scripts/bootstrap.sh
```

No Windows PowerShell:

```powershell
.\scripts\bootstrap.ps1
```

No terminal integrado do VS Code/Codespace, na pasta do projeto, execute:

```bash
npm install
bash configurar.sh
```

O configurador solicita, uma a uma e sem eco no terminal, as chaves Gemini, DeepSeek e OpenAI, além do nome de um modelo já instalado no Ollama local. Se já existir `.env`, cria uma cópia de segurança antes de atualizar as configurações; a variável antiga `META_LLAMA_API_KEY` é removida do `.env` ativo. O arquivo e a cópia ficam ignorados pelo Git; os scripts restringem as permissões locais do `.env` e do backup. As chaves são guardadas localmente no `.env` e nunca enviadas ao browser. Não partilhe esse arquivo.

No Windows PowerShell, execute `.\configurar.ps1`. Ambos os configuradores executam testes reais de autenticação/inferência depois de gravar; `CONNECTED` só aparece depois de uma resposta válida. `npm run diagnostics` volta a executar os diagnósticos sem mostrar as chaves.

Para configurar uma voz Fish Audio exclusiva da aba **INTELIGÊNCIA**, execute o comando correspondente ao terminal utilizado. No Bash do Codespaces/VS Code:

```bash
bash configurar-friday.sh
```

No Windows PowerShell:

```powershell
.\configurar-friday.ps1
```

Introduza a API key e o Voice ID quando pedidos; os valores não aparecem no terminal. O script atualiza apenas `FRIDAY_FISH_AUDIO_API_KEY` e `FRIDAY_FISH_AUDIO_VOICE_ID` no `.env`, preserva as configurações do J.A.R.V.I.S. e cria uma cópia de segurança local. Reinicie `npm start` para carregar as credenciais. Sem configuração própria, a F.R.I.D.A.Y. continua a usar a voz local do navegador. Nunca coloque a API key no browser, no chat ou no repositório.

Instale e inicie [Ollama](https://ollama.com/download) neste computador, depois baixe um modelo que caiba na memória disponível. Por exemplo:

```bash
ollama pull llama3.2:3b
ollama list
```

Digite no setup o nome exato apresentado por `ollama list`. Ollama é executado localmente em `http://127.0.0.1:11434`, não precisa de API key e não envia a pergunta a um host remoto. Se o servidor Ollama não estiver ativo ou o modelo não existir localmente, o diagnóstico informa `ERROR`; `CONNECTED` só é mostrado após inferência real.

O Ollama precisa estar instalado e ativo no mesmo ambiente onde o backend Node.js é executado. Ao usar Codespaces, isso significa instalar/executar o Ollama dentro do Codespace; o `localhost` do navegador não é o `localhost` do servidor.

Depois da configuração, inicie a interface web:

```bash
npm start
```

Requer Node.js 18 ou superior.

Abra `http://localhost:3000` (ou a porta encaminhada no Codespaces). Escolha **TURBO** para receber a primeira resposta válida entre os provedores utilizáveis, ou **FULL** para consultar Gemini, DeepSeek e/ou Ollama em paralelo e sintetizar as respostas disponíveis com OpenAI. Se um provedor falhar, os restantes continuam; cada chamada tem timeout próprio. O modo FULL requer chave OpenAI e pelo menos um destes provedores: Gemini, DeepSeek ou Ollama. TURBO consulta em paralelo todos os provedores configurados, incluindo o modelo local Ollama.

As respostas de IA, comandos locais e **Ouvir resumo** do J.A.R.V.I.S. usam a configuração Fish Audio principal; a voz nativa do navegador é usada apenas se não houver perfil Fish Audio configurado. Se uma síntese Fish Audio falhar, o app informa o erro e não a substitui silenciosamente por outra voz. A F.R.I.D.A.Y. pode usar credenciais Fish Audio próprias, isoladas na aba **INTELIGÊNCIA**; sem elas, usa a voz local do navegador. Use **Parar áudio** para interromper a fala ou a fila do J.A.R.V.I.S. O microfone usa Web Speech API do navegador em português. Pressione **P** para colocar toda a interface em ecrã inteiro; **Esc** sai desse modo. O calendário permite navegar entre meses e selecionar dias; ainda não há armazenamento de eventos de calendário.

Comandos locais suportados, sem consumo de IA: **“Que horas são?”**, **“Que dia é hoje?”**, **“Lembra-me de comprar leite amanhã às 09:30”**, **“Lista lembretes”** e **“Remover lembrete 1”**. A criação e remoção exigem confirmação. Os lembretes ficam no arquivo local ignorado pelo Git `data/reminders.json`; o painel do calendário mostra o próximo lembrete. A permissão para notificações do navegador é solicitada ao confirmar um lembrete; sem permissão, o aviso aparece dentro do J.A.R.V.I.S. Os avisos são processados enquanto a página está aberta e lembretes vencidos não notificados são apresentados quando ela volta a abrir. A conversa continua volátil: **Limpar** apaga apenas o contexto da conversa, não os lembretes.

O servidor local usa a porta `3000`. Se ela já estiver ocupada, defina `JARVIS_PORT` com outra porta livre. No Codespaces, mantenha a porta encaminhada como **Private**; o servidor não implementa login próprio. O núcleo usa Three.js servido localmente. Para usar a interface de terminal anterior, execute `python jarvis.py --cli`.

**Privacidade:** o modo TURBO envia mensagens comuns aos provedores configurados; o modo FULL envia as respostas disponíveis à OpenAI para síntese. Texto falado pelo J.A.R.V.I.S. pode ser enviado ao Fish Audio principal, incluindo respostas de comandos locais; texto da F.R.I.D.A.Y. só é enviado ao Fish Audio quando a voz própria estiver configurada. As API keys ficam no servidor, no `.env` local, e não são enviadas ao navegador. Comandos determinísticos de data/hora e lembretes são processados localmente; quando o Fish Audio está configurado, apenas a síntese da resposta de voz é feita pelo serviço externo. O resumo inicial usa dados já exibidos pelo app; a consulta meteorológica continua a pedir permissão de localização e envia as coordenadas ao Open-Meteo. O histórico das conversas existe apenas na memória do processo Express e é descartado quando o programa encerra; não é gravado em `localStorage` nem no SQLite. A pesquisa da barra lateral filtra as conversas deste processo. O tema e o nome do perfil são guardados no armazenamento local do navegador. Lembretes confirmados ficam em texto simples no arquivo local `data/reminders.json` (não criptografado nesta etapa); consulte-os com **Lista lembretes** e remova-os com **Remover lembrete 1**, após conferir a numeração. Também é possível apagar esse arquivo com o servidor parado. Não digite senhas ou informações sensíveis.

As chamadas a Gemini ainda podem repetir erros HTTP 503 até duas vezes, com espera crescente. DeepSeek, Ollama e OpenAI têm timeout individual; no modo TURBO, a falha de um modelo não bloqueia os demais.

Os modelos podem ser personalizados no `.env` com `GEMINI_MODEL`, `DEEPSEEK_MODEL`, `OLLAMA_MODEL` e `OPENAI_MODEL`; `OLLAMA_HOST` pode ser ajustado para outro endereço loopback. Os padrões dos provedores são `gemini-4-hydrogen`, `deepseek-flash` e `gpt-6-luna`.

## Testes Python do router de IA

O backend FastAPI oferece encaminhamento `auto` (round-robin com fallback) e seleção explícita por `provider`: `gemini`, `deepseek`, `openai` ou `ollama`. As respostas informam o provedor utilizado, o modelo devolvido pelo serviço quando disponível e a latência observada.

**Nota arquitetural:** `npm start` inicia o supervisor local, que inicia o FastAPI em `127.0.0.1:8010` e o Express; ambos continuam como serviços separados. Se `JARVIS_FASTAPI_URL` apontar para outro endereço, o supervisor usa esse FastAPI externo em vez de iniciar outro processo. `npm run start:fastapi` continua disponível para iniciar o Python manualmente. Os routers Express e FastAPI são implementações independentes e podem divergir. Os testes pytest exercitam o router Python/FastAPI; `npm test` cobre o Express.

Instale as dependências de teste no ambiente virtual:

```bash
.venv/bin/python -m pip install -e '.[test]'
```

Os testes simulados nunca chamam fornecedores externos:

```bash
.venv/bin/python -m pytest -m 'not integration'
```

Os testes live são separados e só executam quando `--run-live` é passado explicitamente. Configura as chaves no `.env`; Ollama precisa estar ativo no mesmo host do backend e o modelo configurado tem de estar descarregado:

```bash
.venv/bin/python -m pytest -m integration --run-live
```

Para executar ambos:

```bash
.venv/bin/python -m pytest --run-live
```

Cada execução escreve um relatório sanitizado em `reports/ai-router-test-report.json`, com contagem de testes, estado individual dos quatro provedores, modelos, latências, erros e correções. Sem chaves ou Ollama ativo, os testes live ficam explicitamente como não configurados/falhados; nunca são contados como sucesso simulado.

Para executar os testes do backend Node.js e da versão Python anterior:

```bash
npm test
python -m unittest discover -s tests
npm run test:pytest
npm run diagnostics:complete
npm run test:complete
```

## Backend FastAPI paralelo

O backend FastAPI permanece paralelo ao Express até a fase final de transição. Para iniciar e validar a API separadamente:

```bash
.venv/bin/python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8010
```

Endpoints disponíveis:

- `GET /api/health`
- `GET /api/status`
- `POST /api/chat`
- `POST /api/reset`
- `GET /api/conversations`
- `POST /api/conversations`
- `POST /api/conversations/{conversation_id}/reset`
- `GET /api/conversations/{conversation_id}/export`
- `GET /api/memory`
- `POST /api/memory`
- `DELETE /api/memory/{key}`
- `GET /api/audio/{audio_id}`
- `GET /api/voice/status`
- `POST /api/voice/synthesize`
- `POST /api/vision/analyze`
- `GET /api/system/status`
- `GET /api/system/processes?limit=25`
- `POST /api/research/fetch`
- `GET /api/automation/tasks`
- `POST /api/automation/tasks`
- `POST /api/automation/tasks/{task_id}/approve`
- `POST /api/automation/tasks/{task_id}/run`
- `POST /api/automation/tasks/{task_id}/cancel`
- `GET /api/security/status`
- `POST /api/security/stop`
- `POST /api/security/resume`
- `GET /api/security/audit`
- `GET /api/diagnostics`

Documentação da arquitetura:

- [Arquitetura](docs/architecture.md)
- [Segurança](docs/security.md)
- [Metodologia](docs/development.md)

O Express encaminha a gestão de tarefas para o FastAPI. Com `npm start`, o serviço FastAPI local é iniciado automaticamente quando `JARVIS_FASTAPI_URL` está vazio; define-se a variável para usar um serviço externo. Se o Python não iniciar, a UI apresenta o erro real e reduz as tentativas automáticas, sem criar dados fictícios.

As conversas são persistidas em `data/jarvis.sqlite3` e os áudios temporários em `data/audio/`. Esses diretórios são ignorados pelo Git.

Comandos agregados:

```bash
npm run start:fastapi
npm run test:python
npm run test:all
```
