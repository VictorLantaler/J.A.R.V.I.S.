# J.A.R.V.I.S.
Um projeto meu apenas!!!

## Estado e fases

A aplicação web Node.js/Express e o dashboard Three.js estão na Fase 0.3. A interface foi refinada com uma paleta preto/âmbar mais discreta, painéis e tipografia mais legíveis, adaptação para telas pequenas e um núcleo 3D com malha esférica, anéis inclinados e partículas orbitais que respondem ao estado do assistente. Os fluxos existentes de chat, Fish Audio, microfone, clima opcional, calendário, privacidade e limpeza do contexto foram preservados.

O HUD desktop ocupa a viewport; os painéis laterais permanecem presentes e o núcleo 3D adapta a câmera à área disponível. Há regras específicas para ultrawide/monitores grandes, telas intermédias e dispositivos estreitos. Os estados de serviço indicam configuração e respostas reais; a visualização de atividade é explicitamente simulada, sem percentuais ou temperaturas fictícios. Os testes verificam os breakpoints e a ausência do antigo limite de largura; uma inspeção visual manual em browser ainda está pendente. O próximo incremento planejado é a Fase 0.4: respostas de data/hora e lembretes com confirmação e política de armazenamento definida.

O documento [ESCOPO.md](./ESCOPO.md) descreve objetivos, entregas, critérios de conclusão, estado e dependências de cada fase, além das decisões ainda pendentes.

## Configurar e executar no GitHub Codespaces

No terminal do Codespace, na pasta do projeto, execute:

```bash
bash configurar.sh
```

O configurador solicita o provedor da API de IA, a chave dessa API, a chave da Fish Audio e o ID da voz. As chaves são digitadas sem aparecer na tela e salvas em `.env`, que está excluído do Git. O arquivo fica em texto simples no ambiente do Codespace; não o compartilhe nem o envie para o repositório.

Se estiver usando Windows com PowerShell fora do Codespaces, também pode executar `.\configurar.ps1`.

Instale as dependências do servidor e da cena 3D e inicie a interface web:

```bash
npm install
npm start
```

Requer Node.js 18 ou superior.

Abra `http://localhost:3000` (ou a porta encaminhada no Codespaces). Escreva sua mensagem e pressione **Enviar**. Use **Falar respostas** para gerar áudio com a Fish Audio; se a reprodução automática for bloqueada pelo navegador, use os controles do player. O microfone usa Web Speech API do navegador em português. **Limpar** apaga o contexto mantido na memória do processo.

O servidor local usa a porta `3000`. Se ela já estiver ocupada, defina `JARVIS_PORT` com outra porta livre. No Codespaces, mantenha a porta encaminhada como **Private**; o servidor não implementa login próprio. O núcleo usa Three.js servido localmente. Para usar a interface de terminal anterior, execute `python jarvis.py --cli`.

**Privacidade:** a interface informa que mensagens digitadas são enviadas ao Google Gemini; respostas também são enviadas à Fish Audio somente quando a opção de voz está marcada. O contexto da conversa existe apenas na memória do processo, não é gravado em arquivo e é descartado quando o programa encerra. Não digite senhas ou informações sensíveis. As chaves continuam no `.env` local e não são enviadas ao navegador.

Erros HTTP 503 dos serviços recebem até duas novas tentativas automáticas, com espera crescente. Se o serviço continuar sobrecarregado, a interface mostra o erro final para você tentar novamente mais tarde.

Os modelos podem ser personalizados no `.env` com `GEMINI_MODEL` e `FISH_AUDIO_MODEL`; os padrões são `gemini-4-hydrogen` e `s3-pro-free`.

Para executar os testes do backend Node.js e da versão Python anterior:

```bash
npm test
python -m unittest discover -s tests
```
