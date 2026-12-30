// Texto do Manual da plataforma (/plataforma/manual).
// - Cada texto é [português, inglês], lado a lado, para não ficarem diferentes. Não vai para o lang/en.json,
//   que é carregado em todas as páginas.
// - [[Nome do botão]] é um nome que aparece no ecrã: escreve-se em português e sai traduzido pelo lang/en.json.
//   Se o botão mudar de nome, o teste ManualTest avisa.
// - Compras: descritas já com o pagamento na plataforma (easypay), que ainda falta ligar (ENTREGA.md, "Compras na aplicação").
// - need: a permissão que abre o capítulo ("admin" = só o admin). Sem need, vê quem vê o grupo.

const link = (href, label) => ({ href, label });

const CONTA = {
    key: 'conta',
    title: ['A tua conta', 'Your account'],
    chapters: [
        {
            id: 'entrar',
            title: ['Entrar e recuperar a palavra-passe', 'Signing in and resetting your password'],
            points: [
                ['Quem cria conta recebe um email para confirmar o endereço. Só depois pode usar a plataforma.', 'When you create an account you get an email to confirm your address. You can use the platform once you have done that.'],
                ['Quem foi convidado pela empresa não cria conta: abre o email do convite e define a palavra-passe. O link dura 3 dias.', 'If your company invited you, you don’t create an account: open the invitation email and set your password. The link lasts 3 days.'],
                ['Se te esqueceste da palavra-passe, carrega em [[Esqueceste-te?]] na página de entrada. O link do email dura 60 minutos.', 'If you forgot your password, choose [[Esqueceste-te?]] on the sign-in page. The link in the email lasts 60 minutes.'],
                ['Quando mudas a palavra-passe, a sessão termina nos outros aparelhos.', 'When you change your password, you are signed out on your other devices.'],
            ],
        },
        {
            id: 'definicoes',
            title: ['Mudar os teus dados, a língua e o tema', 'Changing your details, language and theme'],
            intro: ['Abre o menu da conta, no canto superior direito, e escolhe [[Definições]].', 'Open the account menu in the top right corner and choose [[Definições]].'],
            points: [
                ['Podes mudar o nome, o email, o telefone, o NIF e a palavra-passe.', 'You can change your name, email, phone, tax number (NIF) and password.'],
                ['A língua muda os menus e os emails. Os cursos ficam na língua em que o formador os escreveu.', 'The language changes the menus and emails. Courses stay in the language the trainer wrote them in.'],
                ['O tema claro ou escuro também se muda no botão da lua ou do sol, na barra de cima.', 'You can also switch between the light and dark theme with the moon or sun button in the top bar.'],
            ],
            link: link('/definicoes', ['Abrir as Definições', 'Open Settings']),
        },
        {
            id: 'ajuda',
            title: ['Pedir ajuda', 'Getting help'],
            points: [
                ['Escreve-nos em [[Contactos]], no menu da conta. A resposta vai para o teu email.', 'Write to us from [[Contactos]] in the account menu. The reply goes to your email.'],
                ['Se aparecer uma página de erro com um código (por exemplo ERR-7F3A2C), envia-nos esse código. Com ele encontramos o que aconteceu.', 'If you see an error page with a code (for example ERR-7F3A2C), send us that code. It lets us find out what happened.'],
            ],
            link: link('/plataforma/contactos', ['Abrir os Contactos', 'Open Contact']),
        },
    ],
};

const ALUNO = {
    key: 'aluno',
    title: ['Fazer cursos', 'Taking courses'],
    workTitle: ['O que o aluno vê', 'What learners see'],
    chapters: [
        {
            id: 'comprar',
            title: ['Escolher e comprar um curso', 'Choosing and buying a course'],
            steps: [
                ['Abre o [[Catálogo]] e carrega num curso para veres o programa, o formador e o preço.', 'Open the [[Catálogo]] and choose a course to see its programme, trainer and price.'],
                ['Carrega em [[Comprar curso]]. Se ainda não tiveres o NIF na conta, pedimos-to para a fatura.', 'Choose [[Comprar curso]]. If your account has no tax number (NIF) yet, we ask for it for the invoice.'],
                ['Escolhe como queres pagar: MB Way, Multibanco ou cartão. Pagas aqui mesmo, sem sair da plataforma.', 'Choose how to pay: MB Way, Multibanco or card. You pay right here, without leaving the platform.'],
                ['Quando o pagamento for confirmado, o curso aparece logo em [[Os meus cursos]] e recebes um email com o resumo da compra.', 'Once the payment is confirmed, the course appears straight away in [[Os meus cursos]] and you get an email with your purchase summary.'],
            ],
            points: [
                ['Com MB Way, aceita o pedido na app do telemóvel. Com Multibanco, paga a referência no homebanking ou numa caixa: o acesso só abre depois disso.', 'With MB Way, accept the request in the app on your phone. With Multibanco, pay the reference through your bank’s website or at a cash machine: access only opens after that.'],
                ['Se o pagamento falhar ou ficar a meio, não ficas com o curso. Volta a abri-lo no [[Catálogo]] e tenta outra vez.', 'If the payment fails or you leave it halfway, you don’t get the course. Open it again in the [[Catálogo]] and retry.'],
                ['Pagaste e o curso não apareceu, ou precisas de um reembolso? Escreve-nos em [[Contactos]].', 'You paid but the course did not appear, or you need a refund? Write to us in [[Contactos]].'],
                ['Num curso grátis, carrega em [[Inscrever-me grátis]]. O curso abre logo.', 'For a free course, choose [[Inscrever-me grátis]]. The course opens straight away.'],
            ],
            note: ['Se a tua empresa te atribuiu um curso, não tens de comprar nada: já está em [[Os meus cursos]]. Nos cursos marcados [[Brevemente]], carrega em [[Avisa-me quando abrir]] para receberes um email.', 'If your company assigned you a course, there is nothing to buy: it is already in [[Os meus cursos]]. On courses marked [[Brevemente]], choose [[Avisa-me quando abrir]] to get an email.'],
        },
        {
            id: 'aulas',
            title: ['Ver as aulas', 'Watching the lessons'],
            intro: ['Em [[Os meus cursos]], abre o curso e carrega em [[Começar o curso]] ou [[Continuar]]. Podes fazer as aulas pela ordem que quiseres.', 'In [[Os meus cursos]], open the course and choose [[Começar o curso]] or [[Continuar]]. You can take the lessons in any order.'],
            points: [
                ['Uma aula com vídeo fica concluída quando vires 90% do vídeo. Saltar para o fim não conta.', 'A video lesson is completed once you have watched 90% of the video. Skipping to the end does not count.'],
                ['As aulas de texto ou com documentos ficam concluídas quando as abres.', 'Text and document lessons are completed when you open them.'],
                ['Na barra de baixo escolhes o que queres ver: vídeo, material, notas ou avatar.', 'Use the bar at the bottom to choose what you see: video, materials, notes or avatar.'],
                ['As notas que escreves ficam presas ao momento do vídeo. Só tu as vês.', 'Notes you write are linked to that moment in the video. Only you can see them.'],
                ['Se o vídeo tiver legendas, ligas e desligas no próprio vídeo.', 'If the video has subtitles, turn them on and off in the player.'],
            ],
            note: ['Alguns cursos têm uma data de fim do acesso e um prazo para concluir. Aparecem quando abres o curso em [[Os meus cursos]].', 'Some courses have an access end date and a deadline. You see both when you open the course in [[Os meus cursos]].'],
            link: link('/plataforma/meus-cursos', ['Abrir Os meus cursos', 'Open My courses']),
        },
        {
            id: 'testes',
            title: ['Fazer os testes', 'Taking the tests'],
            points: [
                ['Antes de começar, vês a nota mínima e quantas tentativas tens. Normalmente são 3.', 'Before you start, you see the pass mark and how many attempts you have. It is usually 3.'],
                ['Os testes com perguntas não têm limite de tempo. Podes voltar atrás até carregares em [[Entregar respostas]].', 'Question tests have no time limit. You can go back until you choose [[Entregar respostas]].'],
                ['Se não passares, dizemos-te que aulas deves rever. As respostas certas só aparecem quando passas ou gastas as tentativas.', 'If you don’t pass, we tell you which lessons to review. The correct answers only appear once you pass or run out of attempts.'],
                ['Conta sempre a tua melhor nota. Os exercícios não contam para a nota.', 'Your best score is the one that counts. Exercises do not count towards your grade.'],
                ['Em [[Avaliações]] vês todos os resultados e podes repetir um teste.', 'In [[Avaliações]] you see all your results and can retake a test.'],
            ],
            link: link('/plataforma/avaliacoes', ['Abrir as Avaliações', 'Open Assessments']),
        },
        {
            id: 'avatar',
            title: ['Falar com o avatar', 'Talking to the avatar'],
            intro: ['Alguns cursos têm um formador virtual que te tira dúvidas, treina situações reais contigo e faz testes orais.', 'Some courses have a virtual trainer that answers your questions, practises real situations with you and gives oral tests.'],
            steps: [
                ['Carrega em [[Vídeo]] ou [[Só voz]] na caixa do avatar, no Início ou na aula.', 'Choose [[Vídeo]] or [[Só voz]] in the avatar box, on Home or in the lesson.'],
                ['Autoriza o microfone quando o browser perguntar.', 'Allow the microphone when your browser asks.'],
                ['Fala normalmente. Para acabar, carrega em [[Terminar]].', 'Talk as you normally would. To finish, choose [[Terminar]].'],
            ],
            note: ['Cada curso inclui alguns minutos para dúvidas e treinos. Quando acabarem, podes [[Comprar minutos]]: pagas como num curso, ficam logo disponíveis e servem só nesse curso. Os testes com o avatar não gastam estes minutos.', 'Each course includes some minutes for questions and practice. When they run out you can [[Comprar minutos]]: you pay as you do for a course, they are ready straight away and only work in that course. Tests with the avatar do not use these minutes.'],
        },
        {
            id: 'mensagens',
            title: ['Falar com o formador e guardar documentos', 'Messaging the trainer and keeping documents'],
            points: [
                ['No Início, na caixa [[Mensagens]], escolhe o curso e escreve ao formador.', 'On Home, in the [[Mensagens]] box, choose the course and write to the trainer.'],
                ['Em [[Documentos]] estão os ficheiros de todos os teus cursos. Ficam teus mesmo depois de o acesso ao curso acabar.', '[[Documentos]] has the files from all your courses. They stay yours even after your access to the course ends.'],
            ],
            link: link('/plataforma/documentos', ['Abrir os Documentos', 'Open Documents']),
        },
        {
            id: 'certificado',
            title: ['Receber o certificado', 'Getting your certificate'],
            points: [
                ['O certificado sai sozinho quando cumpres o que o curso pede: aulas feitas, nota mínima e, em alguns cursos, presença na aula presencial.', 'The certificate is issued automatically once you meet the course requirements: lessons done, minimum grade and, in some courses, attending the in-person class.'],
                ['Em [[Certificados]] vês o que ainda te falta e descarregas o PDF.', 'In [[Certificados]] you see what is still missing and download the PDF.'],
                ['Com o código ou o QR do certificado, qualquer pessoa pode confirmar que é verdadeiro.', 'Anyone can check that the certificate is genuine with its code or QR code.'],
            ],
            link: link('/plataforma/certificados', ['Abrir os Certificados', 'Open Certificates']),
        },
        {
            id: 'opiniao',
            title: ['Dar a tua opinião', 'Leaving a review'],
            intro: ['Quando concluíres um curso, abre-o em [[Os meus cursos]] e escolhe as estrelas. O comentário é opcional.', 'When you finish a course, open it in [[Os meus cursos]] and choose the stars. The comment is optional.'],
            points: [
                ['A equipa t.academy revê a opinião antes de a publicar no catálogo, com o primeiro nome e a inicial do apelido.', 'The t.academy team checks your review before publishing it in the catalogue, with your first name and surname initial.'],
                ['Podes mudá-la quando quiseres. Volta a ser revista.', 'You can change it at any time. It is then checked again.'],
            ],
        },
        {
            id: 'inicio',
            title: ['Arrumar o Início', 'Arranging Home'],
            points: [
                ['Em [[Painéis visíveis]] escolhes as caixas que queres ver e uma disposição pronta.', 'In [[Painéis visíveis]] you choose which boxes to show and pick a ready-made layout.'],
                ['No computador, arrasta uma caixa para a mudares de lugar, ou o canto para mudares o tamanho.', 'On a computer, drag a box to move it, or its corner to resize it.'],
                ['[[Repor disposição inicial]] volta a pôr tudo como estava.', '[[Repor disposição inicial]] puts everything back as it was.'],
            ],
        },
        {
            id: 'apagar-conta',
            title: ['Apagar a conta', 'Deleting your account'],
            intro: ['Em [[Definições]], no fim da página, carrega em [[Apagar a conta]].', 'In [[Definições]], at the bottom of the page, choose [[Apagar a conta]].'],
            points: [
                ['Não se pode desfazer: perdes os cursos, o progresso, as notas e as mensagens.', 'This cannot be undone: you lose your courses, progress, notes and messages.'],
                ['Escolhes se guardamos os teus certificados. Se não os guardarmos, deixam de se poder confirmar.', 'You choose whether we keep your certificates. If we don’t, they can no longer be checked.'],
                ['Guardamos os registos das compras, porque a lei obriga.', 'We keep purchase records, because the law requires it.'],
            ],
        },
    ],
};

const EQUIPA = {
    key: 'equipa',
    title: ['A equipa da tua empresa', 'Your company’s team'],
    need: 'equipa',
    chapters: [
        {
            id: 'equipa-progresso',
            title: ['Acompanhar a equipa', 'Following your team'],
            intro: ['Em [[Equipas]] vês cada pessoa, os cursos, a nota, o prazo e a última atividade.', 'In [[Equipas]] you see each person with their courses, grade, deadline and last activity.'],
            points: [
                ['Precisa de atenção quem ainda não entrou, está fora do prazo, parou há mais de 10 dias, ou não começou 10 dias depois de receber o curso.', 'People need attention when they have not signed in yet, are past the deadline, have been inactive for over 10 days, or have not started 10 days after getting the course.'],
                ['Só vês os cursos da empresa. As compras pessoais não aparecem.', 'You only see company courses. Personal purchases are not shown.'],
                ['[[Exportar (Excel)]] descarrega a lista.', '[[Exportar (Excel)]] downloads the list.'],
            ],
            link: link('/equipa', ['Abrir a equipa', 'Open the team']),
        },
        {
            id: 'equipa-atribuir',
            title: ['Atribuir cursos e enviar lembretes', 'Assigning courses and sending reminders'],
            steps: [
                ['Carrega em [[Atribuir curso]] e escolhe um curso da equipa e as pessoas.', 'Choose [[Atribuir curso]], then pick a team course and the people.'],
                ['Se quiseres, define um prazo. Cada pessoa recebe um email.', 'Set a deadline if you want one. Each person gets an email.'],
                ['Para quem está atrasado, usa [[Enviar lembrete]].', 'For anyone falling behind, use [[Enviar lembrete]].'],
            ],
            note: ['Cada pessoa recebe no máximo um lembrete por curso a cada 20 horas. Quem desligou os lembretes nas Definições não os recebe.', 'Each person gets at most one reminder per course every 20 hours. Anyone who turned reminders off in Settings does not get them.'],
        },
        {
            id: 'equipa-alteracao',
            title: ['Pedir uma alteração', 'Requesting a change'],
            intro: ['Para juntar ou retirar pessoas, ter mais lugares ou um curso novo, carrega em [[Pedir alteração]]. A equipa t.academy trata do pedido.', 'To add or remove people, get more seats or add a course, choose [[Pedir alteração]]. The t.academy team handles the request.'],
            note: ['Quem sai da equipa mantém a conta, os cursos que comprou e os certificados.', 'Anyone who leaves the team keeps their account, the courses they bought and their certificates.'],
        },
    ],
};

const FORMADOR = {
    key: 'formador',
    title: ['Criar e gerir cursos', 'Creating and managing courses'],
    need: ['cursos.criar', 'cursos.todos'],
    chapters: [
        {
            id: 'criar-curso',
            title: ['Criar um curso', 'Creating a course'],
            steps: [
                ['Na lista de cursos, carrega em [[+ Criar curso]] e escolhe um modelo, ou começa em branco.', 'In the course list, choose [[+ Criar curso]] and pick a template, or start blank.'],
                ['Preenche a informação: título, área, nível, capa e descrição.', 'Fill in the information: title, area, level, cover and description.'],
                ['Monta o programa com módulos e atividades.', 'Build the programme with modules and activities.'],
                ['Escolhe a avaliação final, o preço, a validade do acesso e se dá certificado.', 'Choose the final assessment, price, access period and whether it gives a certificate.'],
                ['Em [[Rever e publicar]], vê o que falta e publica.', 'In [[Rever e publicar]], check what is missing and publish.'],
            ],
            note: ['Um rascunho sem alunos fica guardado sozinho enquanto escreves.', 'A draft with no learners is saved automatically as you type.'],
            link: link('/formador/cursos', ['Abrir a lista de cursos', 'Open the course list']),
        },
        {
            id: 'atividades',
            title: ['Vídeos, ficheiros e testes', 'Videos, files and tests'],
            points: [
                ['Os vídeos são ficheiros MP4 ou WebM, até 1 GB. Indica sempre os minutos: sem eles o curso não se publica.', 'Videos are MP4 or WebM files, up to 1 GB. Always enter the length in minutes: the course cannot be published without it.'],
                ['Podes juntar legendas em português e inglês, num ficheiro .srt ou .vtt.', 'You can add Portuguese and English subtitles as an .srt or .vtt file.'],
                ['Os anexos podem ser PDF, imagens, PowerPoint ou links do Google Slides e Forms.', 'Attachments can be PDFs, images, PowerPoint files, or Google Slides and Forms links.'],
                ['Em cada pergunta de um teste podes escrever uma explicação e indicar a aula a rever.', 'For each test question you can write an explanation and choose the lesson to review.'],
                ['Um exercício não dá nota. Um roleplay é um treino com o avatar.', 'An exercise is not graded. A roleplay is practice with the avatar.'],
            ],
            link: link('/formador/guia-pdf', ['Como fazer um PDF que todos conseguem ler', 'How to make a PDF everyone can read']),
        },
        {
            id: 'alterar-curso',
            title: ['Alterar um curso com alunos', 'Changing a course that has learners'],
            points: [
                ['As alterações não chegam logo aos alunos. Ficam à espera de [[Publicar alterações]], que mostra antes o que muda para eles.', 'Your changes don’t reach learners straight away. They wait for [[Publicar alterações]], which first shows what changes for them.'],
                ['Até publicares, as alterações ficam só no teu computador. Acaba e publica no mesmo aparelho.', 'Until you publish, the changes are only on your computer. Finish and publish on the same device.'],
                ['[[Passar a rascunho]] tira o curso do catálogo. Quem já está inscrito continua a ter acesso.', '[[Passar a rascunho]] takes the course out of the catalogue. Learners already enrolled keep their access.'],
                ['[[Duplicar]] cria um rascunho igual, sem alunos nem opiniões.', '[[Duplicar]] creates an identical draft, without learners or reviews.'],
                ['[[+ Brevemente]] anuncia um curso antes de estar pronto. Quem pedir aviso recebe um email quando o publicares.', '[[+ Brevemente]] announces a course before it is ready. Anyone who asked to be told gets an email when you publish it.'],
            ],
        },
        {
            id: 'alunos',
            title: ['Acompanhar os alunos', 'Following your learners'],
            points: [
                ['Na lista de cursos, abre [[Alunos]]. Aparece primeiro quem precisa de ajuda.', 'In the course list, open [[Alunos]]. Those who need help come first.'],
                ['Na ficha de cada aluno vês o progresso, os vídeos vistos e as notas, e podes escrever-lhe.', 'Each learner’s page shows progress, videos watched and grades, and lets you write to them.'],
                ['Se o curso pedir presença na aula presencial, confirma-a aí. Sem isso, o certificado não sai.', 'If the course requires attending an in-person class, confirm it there. Without it, no certificate is issued.'],
                ['Para responderes a uma opinião, abre o curso no [[Catálogo]]. A equipa t.academy revê a resposta antes de a publicar.', 'To reply to a review, open the course in the [[Catálogo]]. The t.academy team checks your reply before publishing it.'],
            ],
        },
    ],
};

const GESTAO = {
    key: 'gestao',
    title: ['Pedidos, equipas e opiniões', 'Requests, teams and reviews'],
    chapters: [
        {
            id: 'pedidos', need: 'pedidos',
            title: ['Tratar um pedido', 'Handling a request'],
            intro: ['Tudo entra em [[Pedidos]]: perguntas, compras e alterações de equipas. O sino da barra mostra os novos.', 'Everything arrives in [[Pedidos]]: questions, purchases and team changes. The bell in the top bar shows new ones.'],
            steps: [
                ['Na lista, carrega em [[Ficar com este]], para os colegas saberem que o pedido é teu.', 'In the list, choose [[Ficar com este]] so your colleagues know the request is yours.'],
                ['Abre o pedido e responde. A resposta vai por email e a conversa fica guardada no pedido.', 'Open the request and reply. Your reply is emailed and the conversation stays in the request.'],
                ['Muda o estado à medida que avança, até [[Concluído]] ou [[Cancelado]].', 'Update the status as it moves along, until [[Concluído]] or [[Cancelado]].'],
            ],
            note: ['Um pedido novo fica atrasado ao fim de 1 dia útil. Um pedido em esclarecimento ou pago, ao fim de 3 dias úteis sem novidades. Enquanto se espera pelo pagamento, não conta como atrasado.', 'A new request is late after 1 working day. One being discussed or already paid is late after 3 working days without news. While waiting for payment, it does not count as late.'],
            link: link('/gestao/pedidos', ['Abrir os Pedidos', 'Open Requests']),
        },
        {
            id: 'compra-pessoal', need: 'pedidos',
            title: ['Acompanhar as compras dos alunos', 'Following learners’ purchases'],
            intro: ['O aluno paga na plataforma, com MB Way, Multibanco ou cartão. Quando o pagamento é confirmado, o acesso ou os minutos de avatar abrem sozinhos e o pedido passa a [[Concluído]]. Não tens de fazer nada.', 'Learners pay on the platform with MB Way, Multibanco or card. Once the payment is confirmed, the course or avatar minutes open automatically and the request changes to [[Concluído]]. You don’t need to do anything.'],
            points: [
                ['[[A aguardar pagamento]] quer dizer que o aluno ainda não pagou, por exemplo uma referência Multibanco por pagar.', '[[A aguardar pagamento]] means the learner has not paid yet, for example an unpaid Multibanco reference.'],
                ['A referência do pagamento fica guardada no pedido.', 'The payment reference is kept in the request.'],
                ['Se um aluno disser que pagou e não tem acesso, procura primeiro o pagamento na easypay. Não peças que pague outra vez.', 'If a learner says they paid but has no access, look for the payment in easypay first. Don’t ask them to pay again.'],
                ['Só precisas de [[Autorizar acesso ▶]] nos pagamentos feitos por fora, como uma transferência. Escreve a referência do pagamento.', 'You only need [[Autorizar acesso ▶]] for payments made another way, such as a bank transfer. Enter the payment reference.'],
                ['Os cursos grátis abrem logo, sem autorização. O pedido fica já como [[Concluído]].', 'Free courses open straight away, with no authorisation. The request is already [[Concluído]].'],
            ],
            note: ['Antes de autorizares à mão, confirma que o dinheiro entrou: não há botão para anular.', 'Before authorising by hand, check that the money has arrived: there is no undo button.'],
        },
        {
            id: 'criar-equipa', need: 'pedidos',
            title: ['Criar a equipa de uma empresa', 'Creating a company’s team'],
            steps: [
                ['As empresas não pagam na plataforma. Combina o pagamento com a empresa e, quando estiver pago, passa o pedido a [[Pago]].', 'Companies don’t pay on the platform. Agree the payment with the company and, once paid, set the request to [[Pago]].'],
                ['Carrega em [[Criar equipa ▶]] e preenche a empresa, os packs de 10 lugares, os cursos e as pessoas.', 'Choose [[Criar equipa ▶]] and fill in the company, packs of 10 seats, courses and people.'],
                ['Escolhe uma das pessoas para responsável de equipa.', 'Choose one of the people as team leader.'],
                ['Confirma. As contas são criadas e cada pessoa recebe o convite por email.', 'Confirm. The accounts are created and each person gets an email invitation.'],
            ],
            note: ['Uma pessoa só pode estar numa empresa. Todos os membros têm acesso a todos os cursos da equipa.', 'A person can only belong to one company. All members have access to all the team’s courses.'],
        },
        {
            id: 'gerir-equipas', need: 'equipas',
            title: ['Mudar uma equipa', 'Changing a team'],
            intro: ['Em [[Equipas]], abre a empresa e usa [[Gerir membros]] para mudar pessoas, cursos e lugares.', 'In [[Equipas]], open the company and use [[Gerir membros]] to change people, courses and seats.'],
            points: [
                ['As pessoas novas recebem um convite por email.', 'New people get an email invitation.'],
                ['Quem sai perde os cursos da equipa que não acabou, mas o progresso fica guardado se voltar. Mantém a conta, o que comprou e os certificados.', 'Anyone who leaves loses the team courses they have not finished, but their progress is kept in case they return. They keep their account, purchases and certificates.'],
                ['Os pedidos de alteração do responsável aparecem na página da equipa.', 'Change requests from the team leader appear on the team’s page.'],
            ],
            link: link('/gestao/equipas', ['Abrir as Equipas', 'Open Teams']),
        },
        {
            id: 'opinioes', need: 'opinioes',
            title: ['Aprovar opiniões', 'Approving reviews'],
            intro: ['Em [[Opiniões]] estão as opiniões dos alunos e as respostas dos formadores por rever. Nada aparece no catálogo antes de carregares em [[Publicar]].', '[[Opiniões]] has the learner reviews and trainer replies waiting to be checked. Nothing appears in the catalogue until you choose [[Publicar]].'],
            points: [
                ['Se recusares, o aluno vê que não foi publicada e pode escrever outra.', 'If you reject one, the learner sees it was not published and can write another.'],
                ['Uma opinião já publicada pode ser retirada em [[Publicadas]].', 'You can take down a published review in [[Publicadas]].'],
                ['A média de um curso só aparece com 3 ou mais opiniões.', 'A course’s average only appears with 3 or more reviews.'],
            ],
            link: link('/gestao/opinioes', ['Abrir as Opiniões', 'Open Reviews']),
        },
    ],
};

const ADMIN = {
    key: 'administracao',
    title: ['Administração', 'Administration'],
    chapters: [
        {
            id: 'estatisticas', need: 'estatisticas',
            title: ['Ver os números', 'Checking the figures'],
            points: [
                ['A [[Visão geral]] resume os últimos 30 dias e mostra o que precisa de atenção.', 'The [[Visão geral]] sums up the last 30 days and shows what needs attention.'],
                ['[[Vendas]], [[Cliques no catálogo]] e [[Conclusão dos cursos]] têm o pormenor por curso.', '[[Vendas]], [[Cliques no catálogo]] and [[Conclusão dos cursos]] have the details for each course.'],
                ['As vendas contam só as compras pessoais. As das empresas são combinadas à parte.', 'Sales only count personal purchases. Company purchases are agreed separately.'],
            ],
            link: link('/administracao/geral', ['Abrir a Visão geral', 'Open the Overview']),
        },
        {
            id: 'areas', need: 'cursos.todos',
            title: ['Gerir as áreas do catálogo', 'Managing catalogue areas'],
            intro: ['Em [[Administração]] › [[Catálogo]] crias, mudas e apagas as áreas de formação. Só se apaga uma área sem cursos.', 'In [[Administração]] › [[Catálogo]] you create, rename and delete training areas. Only an area without courses can be deleted.'],
            link: link('/administracao/catalogo', ['Abrir o Catálogo da Administração', 'Open the Administration catalogue']),
        },
        {
            id: 'formador-ia', need: 'cursos.avatar.gerir',
            title: ['Controlar o avatar', 'Controlling the avatar'],
            intro: ['Em [[Administração]] › [[Formador IA]] vês os cursos com avatar e as conversas dos últimos 30 dias.', 'In [[Administração]] › [[Formador IA]] you see the courses with an avatar and the conversations from the last 30 days.'],
            points: [
                ['[[Desligar e bloquear]] desliga o avatar num curso e impede o formador de o voltar a ligar.', '[[Desligar e bloquear]] turns the avatar off in a course and stops the trainer from turning it back on.'],
                ['[[Desbloquear]] volta a dar essa escolha ao formador, mas não liga o avatar sozinho.', '[[Desbloquear]] gives the trainer that choice back, but does not turn the avatar on by itself.'],
                ['Quem também vê as estatísticas pode mudar os minutos incluídos, as tentativas e os pacotes à venda.', 'Those who can also see the statistics can change the included minutes, the attempts and the packs on sale.'],
            ],
            link: link('/administracao/formador-ia', ['Abrir o Formador IA', 'Open AI trainer']),
        },
        {
            id: 'pessoas', need: 'pessoas',
            title: ['Gerir pessoas', 'Managing people'],
            points: [
                ['[[Adicionar pessoa]] cria a conta e envia um email para definir a palavra-passe.', '[[Adicionar pessoa]] creates the account and sends an email to set the password.'],
                ['Podes mudar o perfil de várias pessoas de uma vez. O responsável de equipa define-se em [[Equipas]].', 'You can change the role of several people at once. Team leaders are set in [[Equipas]].'],
                ['[[Desativar]] impede a pessoa de entrar, mas não apaga nada. Usa [[Reativar]] para voltar atrás.', '[[Desativar]] stops the person from signing in but deletes nothing. Use [[Reativar]] to undo it.'],
                ['Só o próprio aluno pode apagar a sua conta, nas Definições.', 'Only learners themselves can delete their account, in Settings.'],
            ],
            link: link('/administracao/pessoas', ['Abrir as Pessoas', 'Open People']),
        },
        {
            id: 'admin-certificados', need: 'pessoas',
            title: ['Encontrar e corrigir certificados', 'Finding and correcting certificates'],
            intro: ['Em [[Administração]] › [[Certificados]], procura pelo email da pessoa ou pelo código.', 'In [[Administração]] › [[Certificados]], search by the person’s email or by the code.'],
            points: [
                ['Podes corrigir o nome e enviar o PDF por email. Vai sempre para o email da própria pessoa.', 'You can correct the name and send the PDF by email. It always goes to the person’s own email.'],
                ['Também encontras os de quem apagou a conta e pediu para os guardar.', 'You can also find those of people who deleted their account and asked us to keep them.'],
                ['[[Apagar a pedido]] não se pode desfazer. Usa só se a pessoa pedir.', '[[Apagar a pedido]] cannot be undone. Use it only when the person asks.'],
            ],
            link: link('/administracao/certificados', ['Abrir os Certificados', 'Open Certificates']),
        },
        {
            id: 'permissoes', need: 'admin',
            title: ['Mudar o que cada perfil pode fazer', 'Changing what each role can do'],
            intro: ['Em [[Administração]] › [[Permissões]], liga ou desliga o que cada perfil pode fazer e carrega em [[Guardar alterações]]. Antes de guardar, vês quantas pessoas são afetadas.', 'In [[Administração]] › [[Permissões]], turn on or off what each role can do and choose [[Guardar alterações]]. Before saving, you see how many people are affected.'],
            note: ['Uma mudança vale para todas as pessoas com esse perfil. O admin tem sempre acesso a tudo.', 'A change applies to everyone with that role. Admins always have access to everything.'],
            link: link('/administracao/permissoes', ['Abrir as Permissões', 'Open Permissions']),
        },
        {
            id: 'registo', need: 'admin',
            title: ['Ver quem fez o quê', 'Seeing who did what'],
            intro: ['O [[Registo de atividade]] guarda durante 12 meses as ações importantes: entradas, compras, mudanças de permissões, certificados.', 'The [[Registo de atividade]] keeps important actions for 12 months: sign-ins, purchases, permission changes, certificates.'],
            points: [
                ['Filtra por período, por tipo ou por pessoa, e exporta para Excel.', 'Filter by period, type or person, and export to Excel.'],
                ['[[A vigiar]] mostra o que pode ser um problema, como várias tentativas de entrada falhadas.', '[[A vigiar]] shows what could be a problem, such as repeated failed sign-ins.'],
                ['Só o admin vê este registo. Tem dados pessoais: não o partilhes.', 'Only admins can see this log. It contains personal data: do not share it.'],
            ],
            link: link('/administracao/registo', ['Abrir o Registo', 'Open the log']),
        },
    ],
};

/** Os grupos e capítulos desta pessoa. Quem trabalha na plataforma vê primeiro o seu trabalho e, no fim, a parte do aluno. */
export function manualFor(can = {}, role, worksOnly = false) {
    const ok = (need) => !need || (need === 'admin' ? role === 'admin' : [].concat(need).some((p) => can[p]));
    // Quem gere todas as equipas não tem uma equipa sua (a mesma regra da barra)
    const work = [...(can.equipas ? [] : [EQUIPA]), GESTAO, ADMIN, FORMADOR];
    const order = worksOnly ? [...work, { ...ALUNO, title: ALUNO.workTitle }, CONTA] : [ALUNO, ...work, CONTA];
    return order
        .filter((g) => ok(g.need))
        .map((g) => ({ ...g, chapters: g.chapters.filter((c) => ok(c.need)) }))
        .filter((g) => g.chapters.length);
}
