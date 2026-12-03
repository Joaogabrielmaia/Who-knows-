# WhoKnows

**Radar de dívida de conhecimento em sistemas legados, com IA.**
Descubra quem conhece o seu código antes que seja tarde.

![Visão geral de uma análise](docs/img/04-visao-geral.jpg)

O WhoKnows lê o histórico do git de um repositório, mostra **onde o conhecimento está concentrado em poucas pessoas** (e quais delas já saíram do projeto) e usa IA para escrever, para os arquivos mais arriscados, um **guia de transferência de conhecimento** pronto para ser revisado e exportado em PDF.

Projeto desenvolvido como prova de concepção para a disciplina *Tópicos em Engenharia de Software*, no tema **LegacyTech: IA para evolução de sistemas legados**. Está publicado aqui como projeto de portfólio.

## Sumário

1. [O problema](#1-o-problema)
2. [A proposta](#2-a-proposta)
3. [A prova de conceito: como funciona e como rodar](#3-a-prova-de-conceito)
4. [Fundamentação e avaliação](#4-fundamentação-e-avaliação)
5. [O que não está implementado](#5-o-que-não-está-implementado)
6. [Serviços e modelos de IA, segurança e privacidade](#6-serviços-e-modelos-de-ia-segurança-e-privacidade)
7. [Estrutura do repositório](#7-estrutura-do-repositório)
8. [Referências](#8-referências)

---

## 1. O problema

Sistemas legados continuam entregando valor, mas costumam chegar a um ponto em que **ninguém mais entende bem partes importantes do código**. Quem escreveu mudou de time ou saiu da empresa, a documentação nunca existiu ou ficou velha, e o que sobra é um arquivo grande, funcionando, que todo mundo tem medo de mexer.

Esse é o problema que o WhoKnows ataca: a **dívida de conhecimento**.

**Tipos de dívida envolvidos**

| Tipo | Como aparece |
|---|---|
| Conhecimento (pessoas) | O entendimento sobre um módulo está com uma ou duas pessoas, ou com quem já foi embora. |
| Documentação | Não há texto que explique o propósito, o fluxo e as decisões do código. |
| Testes | Sem testes, ninguém sabe o que o código faz hoje e qualquer mudança é um risco. |

**Possíveis causas:** rotatividade de equipe, pressa nas entregas, ausência de revisão de código e de pareamento, documentação que não acompanha as mudanças, dependência de fornecedores externos.

**Consequências (os "juros" da dívida):** cada mudança no arquivo fica mais lenta e mais cara, o risco de introduzir defeitos aumenta, a entrada de novas pessoas demora, e o projeto fica refém de poucos indivíduos. Se essas pessoas saem, o custo aparece de uma vez.

**Por que merece atenção:** é uma dívida **invisível**. Dívida de código aparece em ferramentas de análise estática; a de conhecimento não aparece em nenhum relatório de qualidade, só quando alguém sai. Medi-la antes disso é o que permite agir (documentar, criar testes, redistribuir o conhecimento) enquanto ainda há alguém para perguntar.

## 2. A proposta

**Objetivo.** Identificar e priorizar a dívida de conhecimento de um repositório com dados objetivos do git e apoiar o seu **tratamento**, gerando documentação inicial e um plano de testes para os pontos mais críticos.

**Usuários.** Líder técnico que precisa saber onde estão os riscos do time; quem herda ou assume um sistema legado; quem faz o onboarding de novas pessoas; gestores que avaliam risco de dependência de pessoas-chave.

**Funcionalidades**

1. **Mineração do git (sem IA):** autoria por arquivo, dono principal, se o dono ainda está ativo, tamanho e complexidade aproximada.
2. **Score de risco de conhecimento (0 a 100)** por arquivo e **truck factor** do projeto.
3. **Guia de transferência de conhecimento (com IA)** para os arquivos de maior risco: propósito, como funciona, pontos de atenção, perguntas para o especialista e testes sugeridos.
4. **Revisão humana:** cada guia é um rascunho até que uma pessoa confira os itens da aba Revisão.
5. **Exportação em PDF** do guia.
6. **Interface web local** com abas de navegador: uma aba por análise, visão geral, ranking e guias navegáveis por seção.

**Dados utilizados.** Apenas o histórico do próprio repositório: autor, data e linhas alteradas de cada commit por arquivo, mensagens dos últimos commits e o código atual dos arquivos escolhidos para receber guia.

**Papel da IA.** A IA **não** calcula o risco. O score é determinístico e auditável. A IA entra onde ela realmente ajuda: **ler código antigo e escrever a documentação que ninguém escreveu**, o trabalho caro que normalmente fica por fazer. O modelo recebe o código, as métricas e os últimos commits do arquivo e devolve o guia em um formato fixo.

**Como apoia a Engenharia de Software.** Cobre o ciclo de gestão da dívida técnica: *identificação* (mineração), *priorização* (score e ranking), *tratamento* (guia e testes de caracterização sugeridos) e *prevenção* (rodar a análise com frequência, ver a seção de limitações).

```mermaid
flowchart LR
    A[Repositório git] --> B[Mineração<br/>autoria, donos, complexidade]
    B --> C[Score de risco<br/>0 a 100 + truck factor]
    C --> D[Ranking de arquivos]
    D --> E[IA escreve o guia<br/>dos arquivos de maior risco]
    E --> F[Revisão humana]
    F --> G[Guia em PDF]
```

**Diferencial em relação às ferramentas existentes.** Segundo as descrições das ferramentas de referência da disciplina:

| Ferramenta | Foco principal | O que o WhoKnows faz diferente |
|---|---|---|
| Arcan, ATDx | Dívida arquitetural e problemas estruturais no código | Foco em **pessoas e conhecimento**, não em estrutura do código. |
| DebtViz, SATDBailiff, TagDebt | Dívida autoadmitida em comentários e issues | Não depende de alguém ter escrito "TODO" ou aberto uma issue: usa a **autoria** observada no git. |
| VisminerTD | Métricas e evolução de itens de dívida | Em vez de só medir, **gera a ação** (guia e testes) para o item de maior risco. |
| AnaConDebt | Juros da dívida e priorização | O score aqui estima o risco de conhecimento, e a IA ajuda a **pagar** a dívida, não só a priorizá-la. |

## 3. A prova de conceito

Funcionalidade central executável: **dado um repositório git, produzir o ranking de risco de conhecimento e os guias de transferência de conhecimento dos arquivos mais críticos.**

**Contexto da demonstração.** Projeto real e de código aberto: [jazzband/tablib](https://github.com/jazzband/tablib), biblioteca Python para dados tabulares criada em 2011 e hoje mantida pela comunidade. Os dados exibidos nos prints vêm do histórico público do projeto.

### Entrada, processamento e resultado

**Entrada.** A URL de um repositório (ou o caminho de uma pasta local) e quantos arquivos devem receber guia de IA. Cada análise abre em uma aba, como num navegador, e as anteriores ficam como atalhos.

![Tela inicial](docs/img/01-tela-inicial.jpg)

O seletor de guias de IA explica o que a IA faz e o que muda com mais arquivos:

![Seletor de guias de IA](docs/img/02-guias-de-ia.jpg)

**Processamento.** O progresso mostra cada etapa real: clone do repositório, leitura do histórico e cálculo do risco, e escrita dos guias pela IA. No plano gratuito da API há limite de tokens por minuto, e a ferramenta espera e tenta de novo (visível no log).

![Progresso da análise](docs/img/03-progresso.jpg)

**Resultado: visão geral.** Truck factor, arquivos por nível de risco, percentual de arquivos cujo dono principal está inativo, quem concentra o conhecimento e o que isso significa em linguagem simples.

![Visão geral](docs/img/04-visao-geral.jpg)

**Resultado: arquivos e guias.** Ranking à esquerda; à direita, as métricas do arquivo e o guia da IA dividido em abas (Propósito, Como funciona, Pontos de atenção, Perguntas, Testes e Revisão), sem rolagem infinita. A resposta da IA é convertida de Markdown para tabelas, listas e código formatados.

![Arquivos e guias](docs/img/05-arquivos-e-guias.jpg)

![Pontos de atenção](docs/img/06-pontos-de-atencao.jpg)

**Revisão humana.** A IA pode errar ou inventar detalhes. Por isso o guia nasce como rascunho e só deixa de ser rascunho quando uma pessoa confere os quatro itens (código, pontos de atenção, perguntas ao especialista e testes no backlog).

![Revisão humana](docs/img/07-revisao-humana.jpg)

**Exportação em PDF.** O guia pode ser baixado em PDF com capa, métricas, as cinco seções formatadas (tabelas, listas, código) e o status da revisão. Exemplo completo: [docs/exemplo-guia-core.pdf](docs/exemplo-guia-core.pdf).

![PDF gerado](docs/img/08-pdf-gerado.png)

### Resultados observados na demonstração

Execução de referência no tablib (30 arquivos de código analisados):

| Indicador | Valor |
|---|---|
| Truck factor | 4 pessoas |
| Arquivos com risco alto / médio / baixo | 7 / 14 / 9 |
| Arquivos com dono principal inativo | 50% |
| Autores ainda ativos | 11 de 136 |
| Arquivo de maior risco | `src/tablib/core.py` (score 78.9) |

O `core.py` lidera porque cerca de 70% do que foi escrito nele é do criador do projeto, que não faz commit desde 2018, e porque é o arquivo de maior complexidade do projeto. Os guias gerados apontam funções reais do arquivo e sugerem testes de caracterização que protegem o comportamento atual antes de qualquer mudança.

### Como verificar o funcionamento

Requisitos: **Python 3.9 ou superior** e **git**. Não é preciso instalar bibliotecas Python.

```bash
# 1. clone este repositório
git clone https://github.com/Joaogabrielmaia/Who-knows-.git
cd Who-knows-

# 2. crie sua chave gratuita em https://console.groq.com/keys
#    copie .env.example para .env e preencha:  GROQ_API_KEY=sua_chave

# 3. inicie a interface (abre em http://127.0.0.1:8000)
python whoknows.py
```

Na tela, clique em **Experimentar com um projeto real** (preenche o tablib), depois na seta, e acompanhe o progresso. A análise leva de 1 a 2 minutos. Para gerar o PDF é preciso acesso à internet, pois a biblioteca de PDF é carregada sob demanda.

**Modo terminal** (sem interface): `python whoknows.py caminho/do/repo --top 3`. Opções: `--porta N`, `--top N`, `--ignorar REGEX`, `--min-linhas N`. O modelo pode ser trocado com `GROQ_MODEL` no `.env`.

### Como o score é calculado

Todas as métricas vêm do git, sem IA. Os pesos são explícitos e aparecem na própria interface.

| Fator | Peso | Por quê |
|---|---|---|
| Concentração de autoria | 40% | O conhecimento está em uma só pessoa. |
| Autoria com pessoas inativas (mais de 1 ano sem commit) | 30% | O conhecimento já saiu do time. |
| Complexidade aproximada (pontos de decisão) | 20% | Mais difícil de entender sozinho. |
| Tamanho (linhas) | 10% | Mais coisa para entender. |

Risco **alto** a partir de 60, **médio** a partir de 40. Detalhes da mineração: os commits são lidos com `git log --numstat`, renomeações de arquivos são seguidas, a mesma pessoa com nomes diferentes é unificada pelo e-mail, bots são ignorados, e "inativo" significa sem commits há mais de 365 dias em relação ao último commit do projeto. O **truck factor** usa um algoritmo guloso inspirado em Avelino et al. (2016): remove os autores principais, um a um, até que mais da metade dos arquivos fique sem nenhum autor restante com pelo menos 20% de autoria.

## 4. Fundamentação e avaliação

**Relação com os conceitos da disciplina**

| Conceito | Onde aparece na ferramenta |
|---|---|
| Dívida técnica e a metáfora dos juros | O score mede quanto custa, em risco, mexer em cada arquivo. Conhecimento perdido é dívida que cobra juros a cada mudança. |
| Tipos de dívida (pessoas, documentação, testes) | O ranking identifica dívida de conhecimento; o guia ataca a de documentação e o plano de testes ataca a de testes. |
| Causas e consequências | Rotatividade e falta de revisão viram métricas (autoria concentrada, dono inativo); a consequência (mudança arriscada) vira o guia e a revisão. |
| Sistemas legados, manutenção e evolução | O foco são os arquivos grandes e antigos cujos autores originais já saíram, que são os mais difíceis de manter com segurança. |
| Gestão da dívida (identificar, priorizar, tratar, prevenir) | Mineração, score e ranking, guia e testes, e repetição periódica da análise. |
| Testes de caracterização (Feathers, 2004) | O guia sugere testes que fixam o comportamento atual antes de qualquer alteração. |
| Truck factor (Avelino et al., 2016) | Indicador do projeto na visão geral. |

**Decisões técnicas e justificativas**

- **Score determinístico, sem IA.** Reprodutível e auditável: dois usuários obtêm o mesmo ranking e é possível explicar cada ponto. Se a IA decidisse o risco, o resultado não seria verificável.
- **IA só onde agrega.** Ler código e escrever documentação é trabalho caro e repetitivo, e um rascunho ruim ainda economiza tempo. Mas a IA recebe métricas e histórico, não só o código, e o prompt impõe cinco seções fixas, proíbe inventar funções e exige marcar suposições como "(hipótese)".
- **Revisão humana como parte do fluxo,** e não como aviso solto: o guia só é tratado como revisado depois da conferência.
- **Autoria como aproximação do conhecimento.** Quem escreveu a maior parte de um arquivo é, na prática, quem melhor o conhece. É uma aproximação (ver limitações), mas mensurável de forma objetiva em qualquer repositório git.
- **Biblioteca padrão do Python e servidor local.** Nenhuma dependência para instalar, e o código do projeto analisado só sai da máquina para a API de IA, nos arquivos que receberão guia.
- **Modelo aberto via Groq.** API gratuita e rápida, suficiente para uma prova de conceito. O modelo é configurável.

**Benefícios esperados:** enxergar a dívida de conhecimento antes que alguém saia; começar pelos arquivos de maior risco em vez de tentar documentar tudo; reduzir o tempo de onboarding com um ponto de partida em texto; registrar perguntas e testes antes que o especialista deixe o projeto.

**Limitações**

- Linhas alteradas no git **não são conhecimento real**: revisões de código, pareamento, conversas e documentação externa não aparecem no histórico.
- A complexidade é uma aproximação por palavras-chave (contagem de desvios), não uma análise sintática.
- Os pesos do score são uma escolha inicial, **sem calibração empírica**.
- Análise por arquivo: não considera módulos, dependências nem arquitetura.
- Funciona com as linguagens listadas no código (Python, JavaScript, TypeScript, Java, C#, PHP, Ruby, Go, C, C++, Kotlin, Swift, VB, COBOL e SQL).
- O guia de um arquivo muito grande é gerado a partir de um trecho inicial (o texto é truncado para caber no contexto do modelo), e o próprio guia fica limitado a esse trecho.
- No plano gratuito da API há limite de tokens por minuto, o que torna análises com muitos guias mais lentas.

**Riscos do uso de IA e mitigações**

| Risco | Mitigação na ferramenta |
|---|---|
| A IA pode errar ou inventar funções e comportamentos | Prompt que proíbe inventar, suposições marcadas como "(hipótese)", aviso em cada guia e **aba de Revisão** com conferência obrigatória. |
| Excesso de confiança no texto fluente | O guia é rotulado como rascunho enquanto não for revisado; a revisão é registrada por item. |
| Envio de código para um serviço externo | O código só vai para a API nos arquivos escolhidos; **não use com código confidencial sem autorização**. |
| Resposta cortada ou fora do formato | A ferramenta detecta resposta truncada ou vazia e não a apresenta como guia; o arquivo fica disponível para gerar de novo. |

A recomendação é sempre **verificar o guia contra o código** e, quando possível, com quem mantém o sistema, antes de usá-lo como referência.

## 5. O que não está implementado

Itens planejados que **não** fazem parte desta prova de concepção:

- Execução automática e periódica (por exemplo, mensal em integração contínua) para prevenção contínua.
- Histórico da evolução do score ao longo do tempo.
- Integração com issues e gerenciadores de tarefas (por exemplo, abrir tarefas para os itens da revisão).
- Calibração dos pesos do score com dados empíricos.
- Análise sintática real da complexidade e análise por módulo ou componente.
- Modo sem IA: a interface sempre gera guias.

## 6. Serviços e modelos de IA, segurança e privacidade

- **Serviço de IA:** [Groq](https://groq.com) (API compatível com a da OpenAI).
- **Modelo:** `openai/gpt-oss-120b` (OpenAI GPT-OSS 120B), em modo de raciocínio baixo e temperatura 0,2.
- **PDF:** biblioteca [pdfmake](http://pdfmake.org) 0.2.7, carregada do cdnjs no navegador apenas quando o botão de PDF é usado.
- **Chave de API:** fica no arquivo `.env`, que está no `.gitignore`. Nenhuma credencial é versionada. O repositório traz apenas o modelo `.env.example`.
- **Servidor local:** escuta somente em `127.0.0.1`; a chave nunca é enviada ao navegador.
- **Dados:** as análises ficam salvas na pasta local `analises/`, também fora do git.

## 7. Estrutura do repositório

```
whoknows.py         mineração do git, score, truck factor, chamada à IA e servidor local
web/
  index.html        página única da interface
  css/style.css     estilos
  js/utils.js       ícones, helpers e chamadas à API local
  js/markdown.js    conversor de Markdown para HTML
  js/pdf.js         exportação do guia em PDF
  js/app.js         abas, telas e navegação
docs/               prints e PDF de exemplo usados neste README
.env.example        modelo do arquivo de configuração (sem chave)
```

## 8. Referências

- Cunningham, W. (1992). *The WyCash Portfolio Management System* (origem da metáfora da dívida técnica).
- Avelino, G. et al. (2016). *A novel approach for estimating truck factors*. ICPC.
- Bird, C. et al. (2011). *Don't touch my code! Examining the effects of ownership on software quality*. ESEC/FSE.
- Rios, N.; Mendonça Neto, M. G.; Spínola, R. O. (2018). *A tertiary study on technical debt: types, management strategies, research trends, and base information for practitioners*. Information and Software Technology.
- Feathers, M. (2004). *Working Effectively with Legacy Code*. Prentice Hall.
