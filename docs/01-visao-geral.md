# 1. Visão geral

## O que é

A t.academy é uma plataforma de cursos online para o setor automóvel (diagnóstico, eletrónica e gestão de oficina), em português de Portugal, com a interface também em inglês.

- **Quem aprende:** técnicos de oficina, por conta própria ou pela empresa onde trabalham.
- **Quem ensina:** formadores, que criam os seus cursos num editor e os publicam no catálogo.
- **Quem gere:** a equipa t.academy, que trata os pedidos, cria as equipas das empresas, confirma pagamentos e aprova opiniões.

O que a distingue:
- **O progresso é real:** um vídeo só conta como visto quando o aluno viu 90% dos segundos, e o servidor confirma-o.
- **Os testes contam para o certificado.**
- **As empresas acompanham a equipa:** um team leader vê o progresso, dá prazos e envia lembretes.
- **Avatar de IA (Tavus):** um formador virtual em vídeo que tira dúvidas, faz roleplays e testes orais.

## Tecnologias

| Camada | O quê |
|---|---|
| Servidor | Laravel 12, PHP 8.2+ |
| Interface | React 18 com Inertia 2 (sem API à parte: cada página é um componente React que recebe os dados do controlador) |
| Estilos | Tailwind 3 e CSS próprio (`resources/css`), letra Manrope. Ver [`../DESIGN.md`](../DESIGN.md) |
| Compilação | Vite 7 |
| Base de dados | MySQL 8+/9 (Railway) ou MariaDB (local, XAMPP) |
| Rotas no React | Ziggy (`route('nome')`) e endereços escritos à mão |
| Vídeo | Ficheiros carregados pelo formador, tocados com o leitor próprio (`CinemaPlayer.jsx`, com hls.js) |
| Avatar | Tavus (API) e Daily (`@daily-co/daily-js`, a sala de vídeo) |
| Email | Resend (ou SMTP) |

Não há fila de trabalhos (queue worker) nem agendador no Railway. O que tem de correr depois do pedido usa `dispatch(...)->afterResponse()`. A limpeza diária do registo corre sozinha no primeiro registo de cada dia. Mais sobre isto em [Decisões](10-decisoes.md).

## As grandes peças

```mermaid
flowchart LR
    subgraph Publico["Sem sessão"]
        E["Entrada / registo"]
        CAT["Catálogo"]
        CON["Contactos"]
    end
    subgraph Aluno["Aluno e team leader"]
        IN["Início (painéis)"]
        MC["Os meus cursos"]
        AU["Aula"]
        AV["Avaliações, certificados, documentos"]
        EQ["Equipa (team leader)"]
    end
    subgraph Trabalho["Formador, gestor, admin"]
        ED["Editor de cursos"]
        PED["Pedidos"]
        EQS["Equipas"]
        OP["Opiniões"]
        ADM["Administração"]
    end
    CON -->|"pedido"| PED
    CAT -->|"compra"| PED
    PED -->|"confirma pagamento"| MC
    PED -->|"cria equipa"| EQS
    EQS -->|"convites"| IN
    ED -->|"publica"| CAT
    AU -->|"avatar"| TAVUS[("Tavus")]
```

## Endereços principais

| Endereço | O quê | Quem |
|---|---|---|
| `/` e `/login`, `/register` | Entrada (entrar e criar conta) | sem sessão |
| `/plataforma/cursos` | Catálogo | todos, mesmo sem sessão |
| `/plataforma/contactos` | Contactos e pedido de contacto | todos |
| `/dashboard` | Início: um só para todos, com as caixas de cada perfil | com sessão |
| `/plataforma/meus-cursos` | Os meus cursos (o curso abre numa caixa lateral) | aluno |
| `/plataforma/cursos/{slug}/aulas/{aula}` | Página da aula | inscrito, ou formador e gestão em pré-visualização |
| `/plataforma/avaliacoes`, `/certificados`, `/documentos` | Área do aluno | aluno |
| `/equipa` | A equipa da empresa | team leader |
| `/formador`, `/formador/cursos`, `/formador/avaliacoes` | Área do formador e editor | formador |
| `/gestao/pedidos`, `/gestao/equipas`, `/gestao/opinioes` | Trabalho do gestor de cursos | gestor de cursos |
| `/administracao/{secção}` | Administração (geral, cursos, pessoas, permissões, áreas, registo) | admin |
| `/definicoes` | Perfil, palavra-passe, tema, lembretes, apagar a conta | com sessão |

A lista completa: `php artisan route:list --except-vendor`. As rotas estão em `routes/web.php` e `routes/auth.php`.

## Como o código está arrumado

| Pasta | O quê |
|---|---|
| `app/Http/Controllers` | Controladores leves: validam, chamam um serviço e devolvem a página Inertia. Subpastas por área: `Learn` (aluno), `Instructor` (formador), `Staff` (gestor), `Team` (team leader), `Admin`, `Auth` |
| `app/Services` | As regras do negócio. Os principais: `LearningService` (aulas, progresso, testes, certificado), `CourseBuilder` (editor), `TeamService` (equipas), `Purchases` (confirmar compras), `AvatarService` (Tavus), `StudentArea` e `WorkArea` (dados do Início) |
| `app/Support` | Peças à parte: registo de atividade, apagar conta, ficheiros privados, emails de erro, permissões |
| `app/Models` | Modelos Eloquent, com as relações e regras pequenas (validade, prazo, NIF cifrado) |
| `resources/js/Pages` | Uma página React por ecrã, com as mesmas subpastas dos controladores |
| `resources/js/Components` | Componentes partilhados (botões, campos, painéis, leitor de vídeo, avatar) |
| `lang/en.json` | Traduções para inglês. O texto original está em português no código (`__('…')` no PHP, `t('…')` no React) |
| `tests/Feature` | Testes (SQLite em memória): `php artisan test` |

Mais pormenor em [Código](06-codigo.md).
