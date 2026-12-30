# Plano de melhorias (auditorias de 21/12/2026)

Junta tudo o que as auditorias do Claude, do Codex e do Gemini sugeriram, mais o que se confirmou no código. Feito a 28/12/2026.

**Como usar:** trabalhar um lote de cada vez, testar, e só depois passar ao seguinte. Riscar `[x]` quando estiver feito. As decisões (D) registam-se aqui com a data.

- **(código)** = confirmado no código. **(ver)** = só vem do relatório: confirmar no ecrã antes de mexer.
- **F01 a F25** = número no relatório combinado.
- **D1 a D18** = precisa dessa decisão primeiro.

## Resumo

| Parte | O que é | Depende de |
|---|---|---|
| Lotes 1 a 5 | Correções pequenas | Nada: pode começar já |
| Lotes 6 a 10 | Mudanças de ecrã, com exemplo antes de alterar | Decisões D |
| Lotes 11 a 13 | Trabalho maior | Decisões D |
| Lote 14 | Compras na aplicação, no fim | Informações da easypay |
| Servidor final (S) | O que só se liga ou testa no servidor novo | Servidor, domínio, fornecedores |
| Testes (T) | Com pessoas e aparelhos reais | Lotes 1 a 10 |

**Fazer já, à parte:** mudar as palavras-passe das contas de teste do Railway, a começar pela de admin (o relatório diz que são todas iguais e curtas).

---

## A. Correções pequenas (sem decisões)

### Lote 1 · Equipas (F20, F21) · feito a 2026-12-28
- [x] Equipas: quem nunca começou um curso passa a contar em "Precisam de atenção" 10 dias depois de o receber (código)
- [x] Equipas no Início: em vez de "em dia", dizer quantas pessoas precisam de atenção (código)
- [x] Página da equipa vista pelo gestor: "Precisam de atenção" passa a contar também quem está fora do prazo, como na página do team leader (código, visto a 28/12)
- [x] Nome do curso nos botões "Desligar" e "Desbloquear" do avatar, para leitores de ecrã (código)

### Lote 2 · Aluno: progresso, testes e certificados (F10, F11, F03) · feito a 2026-12-28
- [x] "Visto 57% · precisas de 90%" no Início e em Os meus cursos, em vez de só "Paraste aos 6:22 de 6:22" (código)
- [x] "Correu bem" passa a texto neutro quando não há respostas certas (código)
- [x] Avaliações: número da tentativa em cada linha, última e melhor nota, tentativas que faltam (código)
- [x] Botão "Repetir o teste" quando ainda há tentativas (código)
- [x] "Nota média" nos dois sítios, e dizer como contam os testes por fazer (código)
- [x] Curso concluído sem certificado: explicar porquê na página Certificados (código)
- [x] "9 testes" e "10 pendentes": "9 testes e 1 avaliação final" (código)
- [x] Documentos no Início: "6 mais recentes" e o total ao lado (código)
- [x] Botão para copiar o código do certificado (a etiqueta "Válido" passou para o lote 10)

### Lote 3 · Catálogo e entrada (F05, F06, F07) · feito a 2026-12-28
- [x] "1 aula" no singular, em PT e EN (código)
- [x] "Grátis" em vez de "0,00 €" (código)
- [x] Duração desconhecida deixa de aparecer como "0 min" (ver)
- [x] Botão "Entrar" no catálogo sem sessão (código)
- [x] Etiqueta nos cursos que o aluno já tem, com o progresso (código)
- [x] O Voltar do browser fecha o curso e fica no catálogo (código)
- [x] Fechar um curso aberto pela pesquisa devolve o teclado à pesquisa (ver)
- [x] Sugestões sem cursos repetidos quando são poucas (código)
- [x] A língua escolhida antes de entrar mantém-se depois de entrar e de sair (código)
- [x] Traduzir «nome@oficina.pt» e a mensagem de fim de sessão (código / ver)
- [x] "Não recebi o email" do convite com página e texto próprios (código)
- [x] PT · EN em recuperar a palavra-passe; link âmbar mais escuro (visto: o contraste já chega, 4,7:1)
- [x] Ícone do Catálogo diferente do da pesquisa (ver)
- [x] Filtros do catálogo numa só linha no telemóvel (visto: já cabem com as áreas atuais)
- [ ] Língua do curso indicada no detalhe: fica para quando houver cursos em mais do que uma língua
- [x] Contactos: explicar as redes "Gestão de Talentos": não se faz; é um slogan das redes sociais e não entra na plataforma (2026-12-28)

### Lote 4 · Formador e editor (F17, F18, F19) · feito a 2026-12-28
- [x] Avaliações: dizer "melhor nota" e mostrar também a última (código)
- [x] "Tudo em dia" não aparece quando há alunos por passar (ver)
- [x] "Alunos inscritos" conta todos os cursos, ou diz "nos publicados" (código)
- [x] O guia do editor abre só uma vez (ver)
- [x] "PAL ID" com uma explicação simples; "Tavus" fora dos textos (código)
- [x] "Atividades" em vez de "aulas" quando se contam aulas e testes (código)
- [x] Preço "125,00" e um só nome: "Passar a rascunho" (código)
- [x] Nome próprio em cada uma das 20 capas e indicação da escolhida (código)
- [x] Nomes ligados aos campos e campos obrigatórios marcados também para leitores de ecrã (ver)
- [x] "Publicar alterações" sempre visível no telemóvel (ver)
- [x] "Apagar" e "Passar a rascunho" separados dos outros botões; o aviso diz quantos alunos estão inscritos (código)

### Lote 5 · Administração (F22, F23, F24) · feito a 2026-12-28
- [x] Período e base ao lado de cada percentagem (ver)
- [x] "66,7%" em vez de "66.7%" (ver)
- [x] Permissões: estado desligado visível e texto igual ao que cada perfil vê (código)
- [x] Pessoas: "Desativar" menos destacado e com o nome da pessoa (ver)
- [x] Menu lateral também na página do curso (ver)
- [x] Registo: linhas acessíveis por teclado, explicar "A vigiar", tirar pormenores repetidos (ver)
- [x] Opiniões e listas vazias: dizer como as coisas lá chegam (ver)
- [x] Texto de bloquear e desbloquear o avatar igual ao que os botões fazem (ver)
- [x] Documentos do aluno: imagens com o tipo "Imagem", pesquisa sem corte, nome do ficheiro em "Abrir" e "Descarregar", cursos sem documentos escondidos (código / ver)

---

## B. Mudanças de ecrã (exemplo antes de alterar)

### Lote 6 · Telemóvel e tablet (F14, F20, F23)
- [x] Menu de baixo com «Mais» no telemóvel (feito a 2026-12-28): todos os nomes inteiros (confirmado a 28/12: "Certificados" sai cortado a 375 px)
- [x] Aula no telemóvel, com o visual que já tinha (feito a 2026-12-28): vídeo em 16:9 em cima, abre no Material, botões de 44 px; ficam as barras de baixo, que a seta esconde
- [x] Aula no tablet ao alto (feito a 2026-12-28): vídeo em cima a toda a largura e comandos sempre inteiros
- [x] Administração em cartões abaixo de 900 px e cursos do formador em cartões (feito a 2026-12-28)
- [x] Pedidos em cartões (feito a 2026-12-28); os filtros ficam numa linha que se arrasta para o lado
- [x] Equipas e página de cada equipa em cartões (ideia nossa, feito a 2026-12-28)

### Lote 7 · Página da aula (F10, F14, F16)
- [x] Botão "Voltar ao curso", nomes nos ícones, ícone próprio para a Avaliação (feito a 2026-12-28)
- [x] Regra dos 90% ao lado do progresso (feito a 2026-12-28): barra de baixo no computador, linha junto do vídeo no tablet e telemóvel
- [x] Avatar: mostrar de que curso é e deixar trocar (feito a 2026-12-28): lista só com mais de um curso com avatar
- [x] Testes que se podem fazer antes de acabar a aula: dizê-lo · **D9** (feito a 2026-12-28)

### Lote 8 · Início do aluno (F12, F13) · **D3, D17**
- [x] Menos caixas ao abrir; as disposições já guardadas não mudam
- [x] Botões de mover e fechar só com o rato em cima da caixa; no telemóvel, ordem e caixas no menu dos painéis (sem modo de edição, decidido a 2026-12-29)
- [x] Preencher os buracos quando se esconde uma caixa
- [x] Disposições prontas e por aparelho
- [x] Pendentes com os 3 primeiros e "Ver todos"
- [x] Títulos sem cortes; pontos âmbar das margens
- [x] Os meus cursos: em curso primeiro; um só nome, formato de data e subtítulo

### Lote 9 · Pedidos, equipas e Início da equipa t.academy (F20, F21, F22)
- [x] Vistas "Meus", "Por atribuir" e "Atrasados"; idade do pedido; atribuir a partir da lista
- [x] Explicar os estados; vermelho só para atrasos
- [x] Página da equipa: "12 cursos" em vez de 12 etiquetas; números com o curso a que se referem
- [x] Juntar "Pendentes" e "Precisa de atenção"; resumo "Esta semana" para o admin
- [x] Permissões e autorizações com confirmação · **D5**
- [x] Pessoas: ordenar e mudar vários perfis de uma vez

### Lote 10 · Aspeto e acessibilidade (F25)
- [x] Um só cabeçalho e estilo de título em todas as páginas
- [x] Logótipo no modo escuro · **D14**
- [x] Textos pequenos e foco do teclado com contraste suficiente; texto sobre fotografias
- [x] Etiquetas pequenas (11 px, ex.: "Válido") mais legíveis em toda a plataforma
- [x] Atalho "Saltar para o conteúdo" (código: não existe)
- [x] Língua no menu da conta · **D6**

---

## C. Trabalho maior

### Lote 11 · Alunos do formador (F17) · **D11, D13**
- [x] Lista de alunos em todos os cursos (hoje só nos que exigem presença)
- [x] Ficha do aluno: progresso, última atividade, % vista e notas, aberta também a partir do resultado
- [x] "Precisa de ti" no Início do formador
- [x] Lista de cursos com pesquisa, filtros, ordenação e duplicar
- [x] Listas de escolha com o nosso menu, em vez do azul do browser (ideia nossa, fora dos relatórios)

### Lote 12 · Certificado em PDF (F03) · **D2**
Retomado a 2026-12-29 (exemplo visual primeiro). Já decidido: pronto antes de publicar os cursos; percentagens escolhidas pelo formador no editor (já existe); sem validade; espaço para a assinatura do formador e um carimbo. Por decidir: assinatura e carimbo, valor oficial do certificado (até lá, "Certificado de conclusão"). A ficha de quem apagou a conta guarda-se enquanto a plataforma existir, salvo se a pessoa pedir para a apagar (a confirmar na política de privacidade, legal).
- [x] PDF para descarregar, com o modelo aprovado (Escada), 2026-12-30. O espaço da assinatura e do carimbo está pronto; faltam as imagens
- [x] Página pública para verificar o código (e QR), só com os dados necessários, 2026-12-30
- [x] Ao apagar a conta, o aluno escolhe entre guardar os certificados (ficha mínima: nome, curso, data, código e impressão digital do email) ou apagar tudo; o suporte encontra a ficha e reenvia o PDF; a política de privacidade tem de o dizer (ideia nossa, decidida a 2026-12-29)

### Lote 13 · Qualidade dos cursos (F04, F11, F15, F18)
Decidido a 2026-12-30 (exemplo visual primeiro: `public/landing-concepts/lote-13.html`): entre tentativas o aluno vê só as aulas a rever, respostas e explicações no fim (D8); legendas por ficheiro `.srt`/`.vtt` que o formador junta ao vídeo, sem legendas automáticas; resumo do que muda para os inscritos antes de publicar alterações; num rascunho com inscritos nada lhes chega sozinho (ideia nossa); sem versões nem arquivo para já (D16). O texto do curso AVAC fica para quem o escreve.
- [x] Lista antes de publicar: objetivos, pré-requisitos, legendas e explicação das respostas (aviso, não bloqueio), 2026-12-30
- [x] Legendas em português e inglês, por ficheiro, no leitor de vídeo, 2026-12-30
- [x] Explicar cada erro do teste e ligar à aula a rever · **D8**, 2026-12-30
- [x] Regras de rascunho e resumo do que muda antes de publicar alterações · **D16** (sem versões nem arquivo para já), 2026-12-30
- [x] Rascunho com inscritos: nada lhes chega sem «Enviar aos inscritos» (ideia minha), 2026-12-30
- [x] Pré-requisitos nos detalhes do catálogo e tempo de estudo separado do tempo dos vídeos, 2026-12-30
- [ ] AVAC: maiúsculas e acentos no texto, requisitos e tempo de estudo preenchidos (quem escreve o curso)
- [x] Guia de uma página para fazer PDFs acessíveis, 2026-12-30
- [ ] PDFs dos cursos preparados para leitores de ecrã (quem faz os documentos)

### Lote 14 · Compras (F01, F20, F22) · fica para o fim
Adiado a 2026-12-28: espera pelas informações do colega sobre a easypay, o fornecedor de pagamentos previsto (por confirmar). Liga-se a D15, D18 e S1.
- [ ] Início do gestor: o número de compras é o total, não só as 6 mostradas, e inclui as de minutos (código)
- [ ] "pago há…" só nas compras pagas; nas outras, "à espera de pagamento há…" (código)
- [ ] "Autorizar" no Início abre o pedido, onde se escreve a referência; hoje, nas compras com valor, falha sem mostrar o erro (código)
- [ ] Nome da pessoa e do curso no botão "Autorizar", para leitores de ecrã (código)
- [ ] Mostrar o valor em € e o número do pedido em cada compra (código)
- [ ] Um só número de compras em todas as páginas; inscrições gratuitas à parte (ver)
- [ ] Separar recebido e por receber; tirar a nota "As faturas chegam mais tarde no desenvolvimento" (código)
- [ ] Alerta quando uma compra paga espera mais de 1 dia

---

## D. Para decidir

| Nº | Pergunta | A minha recomendação | Decisão |
|---|---|---|---|
| D1 | O telefone continua obrigatório no registo? | Opcional; pedir só o necessário | Sim, opcional e com a razão escrita (2026-12-30) |
| D2 | O certificado em PDF tem de estar pronto no lançamento? | Sim: num curso de recertificação é o que se mostra à empresa | Sim (2026-12-29): pronto antes de publicar os cursos |
| D3 | O Início do aluno abre com menos caixas? | Sim: Continuar, Pendentes, Os meus cursos e avatar | Sim (2026-12-29) |
| D4 | Trocar "Team leader" por português? | "Responsável de equipa" | Sim, em português; em inglês fica "Team leader" (2026-12-30) |
| D5 | Permissões: confirmar cada clique ou juntar e guardar? | Botão "Guardar alterações" com o número de pessoas afetadas | Sim (2026-12-29) |
| D6 | Pôr a língua também no menu da conta? | Sim, mantendo-a nas Definições | Sim, no menu da conta e nas Definições (2026-12-29) |
| D7 | Mostrar os testes com avatar nas Avaliações? | Sim, com "sem nota para já" | Sim (2026-12-30) |
| D8 | Explicar os erros entre tentativas? | Só o tema a rever; respostas e explicações no fim, como hoje | Sim (2026-12-30) |
| D9 | O teste pode fazer-se antes de acabar a aula? | Manter livre e dizê-lo no ecrã | Livres, dito no ecrã (2026-12-28) |
| D10 | Animação da entrada: uma vez por sessão ou só na primeira visita? | Só na primeira visita | Sim, só na primeira visita em cada browser (2026-12-30) |
| D11 | O que vê o formador de cada aluno? | Progresso, % vista, notas e última atividade; tempo por aula fica para depois | Sim: progresso, % do vídeo visto, notas e última atividade, só nos cursos dele; tempo por aula fica para depois (2026-12-29) |
| D12 | Mostrar o custo do avatar em € por curso? | Só quando houver um preço por minuto confirmado | Sim (2026-12-30): custo estimado com o plano Business do Tavus, que o administrador pode mudar |
| D13 | O Início do formador começa por "Precisa de ti"? | Sim | Sim; quem já arrumou as caixas mantém a sua disposição (2026-12-29) |
| D14 | Logótipo com fundo branco no modo escuro? | Seguir o livro da marca; confirmar com o colega | Âmbar no modo escuro (2026-12-29) |
| D15 | Texto do IVA, da devolução e do consentimento na compra | Esperar pelo jurista | "IVA incluído" junto ao preço já feito (2026-12-30); devolução e consentimento esperam pelo jurista |
| D16 | Criar versões e arquivo de cursos? | Não para já; explicar melhor as regras atuais | Não para já (2026-12-30) |
| D17 | O minijogo fica no Início? | Fica disponível, mas fechado ao abrir | Sim; a caixa chama-se "Jogos" (2026-12-29) |
| D18 | Uma compra autorizada pode anular-se? | Confirmar antes; a anulação fica para os reembolsos (S1) | Confirmação já existe em Pedidos; a anulação fica para os reembolsos (2026-12-30) |

---

## E. Para a equipa decidir

- [ ] **Preço de cada curso.** Contar com o custo do avatar: os 30 minutos incluídos custam cerca de 7 € por aluno que os gaste todos (plano Business do Tavus), mais os testes e a avaliação final com avatar, que têm tempo próprio e no máximo 3 tentativas cada (o formador pode dar menos no editor). Administração > Formador IA mostra o "Máximo por aluno" de cada curso. Contar também com o IVA e a comissão do pagamento (na easypay, 0,20 € + 1,2% para contas novas até 31/03/2027).
- [ ] **Pacotes de minutos do avatar.** Provisórios desde 2026-12-30: 15 min 8 €, 30 min 15 €, 60 min 28 €, com IVA. Os anteriores (30 min 10 €, 60 min 18 €, 120 min 32 €) ficavam no custo ou abaixo dele. Mudam-se em Administração > Formador IA, com os minutos incluídos, o aviso e as tentativas dos testes (ideia nossa, não dos relatórios).

---

## S. Servidor final

"Aqui" = pode preparar-se já neste projeto. "Lá" = só no servidor ou com contas de fora. Os passos técnicos estão no `ENTREGA.md`.

| Nº | O quê | Aqui | Lá |
|---|---|---|---|
| S1 | Pagamentos, faturas e reembolsos (F01) | Estados e textos dos pedidos | Escolher o fornecedor, ligar o aviso de pagamento, testar |
| S2 | Só cursos aprovados no catálogo (F02) | | Começar com a base limpa, sem dados de demonstração |
| S3 | Emails em PT e EN | Textos | Verificar o domínio e testar todos os emails |
| S4 | Entrar com Google e Microsoft | Botões e regras de contas repetidas | Criar as apps com o domínio final |
| S5 | Privacidade, termos e cookies (F05), com os IP guardados 12 meses | Páginas e links no registo, depois do jurista | |
| S6 | Nota da avaliação com avatar (F03, F11) | Receber a nota e fazer a conta 40/60 | API da plataforma dos avatares |
| S7 | Contas de teste de team leader em 2 empresas (F21) | Corrigir os dados de demonstração | Contas separadas e temporárias |
| S8 | Vídeos no Bunny, cópias de segurança, alertas | Feito no código (Bunny) | Contas e configuração |

---

## T. Testes antes de abrir ao público
- [ ] Compra com sucesso, com falha, repetida e com reembolso, pessoal e de empresa
- [ ] Aula vista até 90%, teste falhado e repetido, certificado emitido
- [ ] Curso criado do zero, publicado e alterado com alunos inscritos
- [ ] Team leader só vê a sua empresa, incluindo no Excel
- [ ] Um aluno não abre dados de outro; ficheiros não abrem sem sessão
- [ ] iPhone, iPad, telemóvel e tablet Android; Chrome, Edge e Firefox
- [ ] Teclado, leitor de ecrã e texto aumentado
- [ ] Tudo uma vez em inglês
- [ ] Conversa real com o avatar, com vídeo e só com voz
- [ ] 3 a 5 pessoas reais, uma num tablet de oficina, com questionário

---

## N. Não fazer (e porquê)
- **Tirar "+ Brevemente":** é uma função, não está por acabar.
- **Impedir rascunhos com alunos:** ao passar um curso a rascunho, quem está inscrito mantém o acesso.
- **Bloquear aulas ou testes por ordem:** decisão de 2026-11-04.
- **Tema automático:** já existe nas Definições.
- **Campo de palavra-passe no editor:** não existe nenhum no código.
- **Impedir apagar cursos com alunos:** o servidor já não deixa.
- **Capas pesadas (F08):** feito a 28/12; as capas antigas têm de ser enviadas outra vez.

## Ideias para depois do lançamento
Casos práticos de diagnóstico com revisão uma semana depois · registo de competências por oficina · avatar que cita a matéria do curso, com alternativa por escrito · validade e renovação dos certificados · indicadores de resultados (tempo até autorizar uma compra, certificados entregues).
