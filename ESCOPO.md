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
- configurar a integração de IA sem expor chaves ou credenciais no código.

## Funcionalidades previstas no MVP

Os itens abaixo descrevem o produto pretendido, não significam que todas as funções já estejam implementadas. O estado e os critérios de cada entrega estão no plano de fases.

1. **Conversa:** interface simples para enviar mensagens e visualizar respostas em português.
2. **Voz:** captura de fala e leitura das respostas em voz alta, com opção de continuar usando texto.
3. **Comandos básicos:** consulta de data e hora e gerenciamento de lembretes.
4. **Confirmação:** pedir confirmação antes de executar qualquer ação que altere dados ou afete outros serviços.
5. **Tratamento de falhas:** informar quando a conexão, o serviço de IA ou o reconhecimento de voz não estiver disponível.
6. **Privacidade básica:** não salvar conversas por padrão; explicar quais dados são enviados a serviços externos, se houver.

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
- Núcleo 3D animado em Three.js: esfera geométrica com malha vetorial, anéis inclinados em rotação, partículas orbitais e estados de standby, listening, processing, speaking e error.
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

**Estado:** não iniciada. Escolha do armazenamento e do comportamento de notificação ainda precisa ser feita.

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

