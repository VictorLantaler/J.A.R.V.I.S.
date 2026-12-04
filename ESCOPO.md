# Escopo inicial — J.A.R.V.I.S.

## Visão

Criar um assistente pessoal acessível no computador, capaz de conversar em português, responder a perguntas e executar algumas tarefas simples com a confirmação do usuário quando necessário.

Este documento define uma proposta de MVP. Plataforma, tecnologias e provedores ainda precisam ser confirmados antes da implementação.

**Linguagem definida:** Python.

## Objetivo do MVP

Entregar uma primeira versão utilizável que permita ao usuário:

- conversar por texto com o assistente;
- ouvir respostas e enviar comandos por voz;
- consultar informações simples, como data e hora;
- criar e consultar lembretes;
- configurar a integração de IA sem expor chaves ou credenciais no código.

## Funcionalidades incluídas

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

## Critérios de aceite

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

## Decisões pendentes

- Sistema alvo: Windows, macOS ou Linux.
- Interface: aplicação web local, desktop ou terminal.
- Estrutura e bibliotecas Python a utilizar.
- Provedor de IA: serviço online ou modelo executado localmente.
- Serviços de reconhecimento e síntese de voz.
- Como os lembretes devem persistir e notificar o usuário.
- Se o histórico de conversas deve ser salvo e por quanto tempo.

