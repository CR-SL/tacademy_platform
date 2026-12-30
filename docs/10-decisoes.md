# 10. Decisões e porquês

Coisas que parecem estranhas ou incompletas, mas foram decididas de propósito. Antes de "corrigir" uma destas, falar com a equipa.

## Produto

| Decisão | Porquê |
|---|---|
| **Não há website**, só a plataforma. A entrada (`/`) é o ecrã de entrar e criar conta; o catálogo e os contactos estão abertos sem sessão | Numa fase inicial, quem chega só precisa de ver os cursos e comprar |
| **O formador publica sem aprovação** e define o preço | O preço já vem decidido antes de o curso entrar na plataforma |
| **Uma empresa = uma equipa** | Simples para começar; chega para os clientes atuais |
| **O team leader não muda membros**, pede ao gestor | Quem trata dos lugares e dos pagamentos é a t.academy |
| **O aluno só fala com o formador** (mensagens) | Para já; fóruns ou falar com a gestão ficam para depois |
| **Sem aulas bloqueadas** nem botão "Concluir" (desde 2026-11-04) | O aluno navega à vontade; o progresso mede-se pelo que fez de verdade |
| **Sem aulas grátis de amostra** (2026-11-26) | Só inscritos (e a equipa em pré-visualização) abrem aulas e ficheiros |
| **3 tentativas** nos testes; as respostas certas e as explicações só no fim; entre tentativas, só as aulas a rever (2026-12-30) | A segunda tentativa não fica trivial |
| **Legendas por ficheiro do formador**, não automáticas (2026-12-30) | Os termos técnicos saem certos |
| **Sem versões nem arquivo de cursos**, para já (2026-12-30) | O resumo antes de publicar chega; um rascunho com inscritos só muda para eles com «Enviar aos inscritos» |
| **«Certificado de conclusão»**, sem validade (2026-12-29) | Não diz ser uma certificação oficial; falta decidir se algum curso a dá, e a assinatura e o carimbo |
| **O aluno escolhe se guardamos os certificados** ao apagar a conta (2026-12-29) | Sem isso, perdia a prova do que fez; o suporte pode voltar a enviar o PDF |
| **Só dados reais** no Início e nas páginas | XP, missões, classificações e feeds "ao vivo" saíram (eram de demonstração). Voltam só se houver dados para eles |
| **Avaliação final com o avatar nunca fecha** | A nota vem da plataforma de avatares (de outra pessoa da equipa), ainda por ligar. Até lá, sem limite de tentativas |
| **Minutos de avatar por curso** (30 incluídos, pacotes comprados só nesse curso) | Substituiu os "créditos" globais a 2026-12-05 |
| **O código diz "avatar", não "Alex"** (2026-12-06) | Vai haver avatares com outros nomes; Alex é só o nome por omissão |
| **Opiniões aprovadas pela equipa t.academy** | Controlar o que aparece no catálogo |
| **Pesquisa do topo só em áreas e cursos** (2026-11-24) | Pedido da equipa: não pesquisar tudo |
| **Interface em PT e EN, cursos na língua do formador** | A plataforma é portuguesa, mas muita gente tem o browser em inglês. A língua muda-se nas Definições |
| **Pagamento fora da plataforma** | Tratado por outro departamento até haver fornecedor; o ponto de ligação (`Purchases::confirm`) já existe |
| **Quem sai de uma equipa nunca perde a conta** | Mantém o que comprou e o que concluiu (com o certificado); perde só os cursos da equipa por concluir, com o progresso guardado |
| **Formadores fora da Administração** | Ficam só no editor de cursos |

## Técnica

| Decisão | Porquê |
|---|---|
| **Laravel + Inertia + React, sem API à parte** | Uma só aplicação, menos peças. O back office antigo (Filament) saiu a 2026-11-08: a Administração está dentro da plataforma, com o mesmo design e as mesmas regras |
| **Sem fila de trabalhos** (queue worker) | O Railway não tinha processo para isso. O que pode demorar usa `dispatch(...)->afterResponse()`. No servidor OVH pode passar a fila, se for preciso |
| **Limpeza diária também no primeiro registo do dia** | O Railway não tem cron. No servidor OVH o cron trata disso, e a limpeza automática continua a não fazer mal |
| **`files:clean` só à mão** | A primeira versão corria sozinha e, num teste, apagou ficheiros locais (2026-11-16). Agora só lista sem `--force` e recusa correr nos testes sem discos falsos |
| **Vídeos no próprio servidor, sem YouTube nem Vimeo** (2026-11-30), **com o Bunny Stream preparado** (2026-12-23) | Os documentos legais só preveem cookies necessários. Para lançar, o nosso servidor chega. O Bunny ajusta a qualidade à internet do aluno e liga-se no `.env` quando houver mais alunos. O Vimeo não compensa: as empresas têm de usar um plano de cerca de 400 dólares por mês |
| **O servidor web envia os vídeos, o PHP só confirma o acesso** (`COURSE_FILES_SENT_BY`) | Com 100 alunos a ver ao mesmo tempo, os processos do PHP ficavam ocupados a enviar ficheiros. Desligado por defeito, porque precisa da configuração do servidor |
| **Leitor de vídeo próprio** (`CinemaPlayer`) | Medir os segundos realmente vistos |
| **Tavus pela API**, não pelo widget | Controlo por aluno (memória, tempo, contexto) e, mais tarde, notas seguras pelo aviso do servidor, nunca pela página |
| **Não mexer na conta do Tavus pela plataforma** | Os limites e as notas ficam na plataforma de avatares |
| **NIF cifrado; a plataforma nunca procura por NIF** | Dado pessoal e fiscal; quem tiver uma cópia da base de dados não o lê |
| **Ficheiros na pasta pública no Railway** | O volume do Railway só guarda uma pasta; a proteção lá é o nginx (`servidor/nginx-regras.conf`) |
| **nginx e PHP-FPM, no servidor e no Railway** (2026-12-28) | A montagem mais comum para Laravel. O Railway passa a usar as mesmas regras do servidor final e serve de ensaio |
| **Permissões por perfil, configuráveis** | A equipa ajusta o que cada perfil faz sem mudar código |
| **Um só Início para todos**, com caixas por permissão | Uma página, regras iguais; cada pessoa vê o seu trabalho |
| **Textos em português no código, traduzidos por chave** | Quem escreve a interface pensa em português; `lang/en.json` tem as frases inteiras |
| **Testes em SQLite** | Rápidos e sem tocar na base local. Contra: não impõem o tamanho das colunas |

## O que ficou para depois

Ver a lista "Por fazer" do [`ENTREGA.md`](../ENTREGA.md): pagamentos, entrar com Google e Microsoft, documentos legais, assinatura e carimbo do certificado, nota da avaliação com o avatar, e os pormenores de segurança que faltam.

Ideias postas de lado (não voltar a propor sem falar com a equipa): o botão "Pedir ao gestor" para o aluno (o aluno compra sozinho), a landing page com o efeito "nuvem".
