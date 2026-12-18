# Documentação técnica da t.academy

Para quem programa a plataforma. Explica o que a app faz, como está construída, os fluxos e as regras, e onde está cada coisa no código.
Foi escrita a partir do código a 2026-12-17. Quem mudar o código atualiza a parte da documentação que muda, no mesmo commit.

## Por onde começar

1. [Visão geral](01-visao-geral.md): o que é a t.academy, as tecnologias e as grandes peças.
2. [Perfis e permissões](02-perfis-e-permissoes.md): quem faz o quê.
3. [Fluxos](03-fluxos.md): registo, compras, equipas, criar um curso, fazer um curso, avatar, opiniões, apagar a conta.
4. [Regras do negócio](04-regras-do-negocio.md): todas as regras juntas, com o sítio do código.
5. [Base de dados](05-base-de-dados.md): as tabelas, as ligações e o que está cifrado.
6. [Código](06-codigo.md): pastas, serviços, convenções e testes.
7. [Integrações](07-integracoes.md): Tavus, emails, Google.
8. [Segurança e privacidade](08-seguranca-e-privacidade.md): o que protege a plataforma e o RGPD.
9. [Operar](09-operar.md): publicar versões, comandos, onde ver os erros.
10. [Decisões e porquês](10-decisoes.md): o que parece estranho mas foi decidido de propósito.

## Mais documentos

| Documento | Para quê |
|---|---|
| [`../ENTREGA.md`](../ENTREGA.md) | Passar para o servidor OVH, passo a passo, e o que ainda falta fazer na plataforma |
| [`../DESIGN.md`](../DESIGN.md) | Design system: cores, letra, componentes |
| [`../PRODUCT.md`](../PRODUCT.md) | Para quem é o produto e o tom |

## Palavras que aparecem no código

O código, os comentários e a base de dados misturam português e inglês. Os nomes que mais confundem:

| No ecrã | No código |
|---|---|
| Curso, módulo, aula | `Course`, `Module`, `Lesson` |
| Inscrição (ter acesso a um curso) | `Enrollment` |
| Pedido (contacto, compra, alteração de equipa) | `ContactRequest` |
| Equipa (de uma empresa) | `Company` |
| Teste, avaliação final | `Quiz` (com `lesson_id` = teste de uma aula; sem `lesson_id` = avaliação final do curso) |
| Perguntas rápidas (fim do vídeo) | `LessonCheck` |
| Opinião | `Review` |
| Brevemente | estado `soon` do curso |
| Avatar (formador IA, Alex) | `Avatar*`, Tavus |
| Gestor de cursos | perfil `gestor_cursos` |
| Área (de formação) | `Category` |
