# 5. Base de dados

MySQL 8+/9 no Railway, MariaDB no computador local. 38 tabelas, todas criadas pelas migrações em `database/migrations` (nunca à mão). Os testes correm em SQLite em memória, que não impõe o tamanho das colunas: ao mudar um `max:` numa validação, confirmar que a coluna o guarda.

## Mapa

```mermaid
erDiagram
    roles ||--o{ users : "perfil"
    companies ||--o{ users : "membros"
    companies ||--o{ company_course : ""
    courses ||--o{ company_course : ""
    categories ||--o{ courses : "área"
    users ||--o{ courses : "formador"
    courses ||--o{ modules : ""
    modules ||--o{ lessons : ""
    lessons ||--o{ lesson_attachments : ""
    lessons ||--o{ lesson_checks : "perguntas rápidas"
    lessons ||--o| quizzes : "teste"
    courses ||--o| quizzes : "avaliação final"
    quizzes ||--o{ quiz_questions : ""
    quiz_questions ||--o{ quiz_options : ""
    users ||--o{ enrollments : ""
    courses ||--o{ enrollments : ""
    users ||--o{ lesson_progress : ""
    users ||--o{ quiz_attempts : ""
    users ||--o{ certificates : ""
    courses ||--o{ certificates : ""
    users ||--o{ contact_requests : "pedidos"
    contact_requests ||--o{ request_messages : "conversa"
    users ||--o{ avatar_conversations : ""
    users ||--o{ avatar_minutes : "comprados"
    users ||--o{ reviews : "opiniões"
    users ||--o{ course_waitlist : "Avisa-me"
```

## As tabelas

### Pessoas e acessos

| Tabela | O quê | Notas |
|---|---|---|
| `users` | Contas | `role_id` (perfil), `company_id` (equipa), `nif` **cifrado**, `locale` (pt/en), `theme`, `email_reminders`, `last_active_at` (no máximo uma escrita a cada 5 min, `TouchLastActive`), `panel_layouts` (JSON: caixas do Início), `deleted_at` (desativada), `erased_at` (apagada pela pessoa) |
| `roles` | Perfis | `permissions` (JSON com as chaves de `App\Support\Permissions`) |
| `companies` | Empresas (uma = uma equipa) | `packs` (10 lugares cada), `nif` **cifrado**, soft delete |
| `company_course` | Cursos de cada equipa | único `(company_id, course_id)` |
| `invite_tokens` | Convites para definir a palavra-passe (3 dias) | broker `invites` em `config/auth.php` |
| `password_reset_tokens`, `sessions` | Do Laravel | Sessões na base de dados, cifradas (`SESSION_ENCRYPT`) |

### Cursos

| Tabela | O quê | Notas |
|---|---|---|
| `categories` | Áreas de formação | `parent_id` (subárea), cor e ícone, soft delete. Não se apaga uma área com cursos (`RESTRICT`) |
| `courses` | Cursos | `status`: `draft`, `soon`, `published`, `archived`. `slug` único. Preço, `access_months`, `deadline_days`, critérios do certificado, `requires_attendance`, `study_hours` (tempo de estudo, opcional), avatar (`avatar_*`), avaliação final (`final_*`). Soft delete |
| `modules` | Módulos | `order_index`, soft delete |
| `lessons` | Atividades | `kind` (`aula`, `exercicio`, `teste`, `roleplay`), `parts` (JSON: `video`, `material`, `notas`, `avatar`), `content_url` (vídeo), `body` (texto), `duration_seconds` (minutos do formador), `evaluation` (`none`, `quiz`, `avatar`), `max_attempts` (vazio = o da plataforma). `content_type` é antigo, ainda lido em aulas antigas |
| `lesson_attachments` | Anexos e links do Google | `path` (ficheiro ou link canónico do Google) |
| `lesson_captions` | Legendas do vídeo | Uma por aula e `lang` (`pt`, `en`). `path`: ficheiro `.vtt` na pasta privada dos anexos |
| `lesson_checks` | Perguntas rápidas do fim do vídeo | `options` (JSON), `correct` |
| `quizzes` | Testes | Com `lesson_id`: o teste de uma aula (único). Com `course_id` e sem aula: a avaliação final (única por curso). `max_attempts`, `passing_score`, `weighted`, `graded` |
| `quiz_questions`, `quiz_options` | Perguntas e opções | `points` (peso), `explanation` e `review_lesson_id` (aula a rever; fica vazio se a aula for apagada). O editor atualiza pelo id: as tentativas apontam para estes ids |
| `course_waitlist` | «Avisa-me» dos cursos Brevemente | `notified_at` (avisado uma só vez) |
| `course_views` | Aberturas de um curso no catálogo | Para as estatísticas |

### Aprender

| Tabela | O quê | Notas |
|---|---|---|
| `enrollments` | Quem tem acesso a que curso | Único `(user_id, course_id)`. `company_id` (dado pela equipa) e `personal` (comprado). `status`: `active`, `completed`, `abandoned`. `enrolled_at` (conta a validade), `due_at` (prazo da empresa), `reminded_at`, `attended_at` (presença) |
| `lesson_progress` | Progresso por pessoa e aula | Único. `watched_map` (mapa dos segundos vistos, em base64), `watched_seconds`, `video_pinged_at` (limite da velocidade), `check_answers` (perguntas rápidas) |
| `lesson_notes` | Notas do aluno | `position_seconds` (segundo do vídeo) |
| `quiz_attempts` | Tentativas | `answers` (JSON: pergunta → opção), `score` (0 a 100), `passed` |
| `certificates` | Certificados | Único `(user_id, course_id)` e `certificate_number`. `person_name`, `course_title` e `trainer_name`: os nomes do dia em que saiu. `email_hash` e `account_erased_at`: só de quem apagou a conta e quis guardá-los. `pdf_url` e `expires_at` não se usam |
| `course_messages` | Mensagens aluno–formador | `read_at` |
| `reviews` | Opiniões | Única por pessoa e curso. `status` e `reply_status` (por aprovar, aprovada, recusada) |

### Pedidos e avatar

| Tabela | O quê | Notas |
|---|---|---|
| `contact_requests` | Pedidos (contactos, compras, alterações de equipa) | `kind`, `type`, `status` (ver [Fluxos](03-fluxos.md#tipos-e-estados-dos-pedidos)). `amount` e `course_title` guardados na compra. `payment_ref`. `people` (JSON: participantes). `nif` **cifrado**. `consent_at` |
| `request_messages` | Conversa de cada pedido | `from_staff` |
| `avatar_conversations` | Conversas com o avatar | `place`, `tavus_id` (único), `status`, `transcript` (apagada aos 90 dias) |
| `settings` | Valores que o administrador muda | `key`, `value` (JSON). Hoje `avatar_cost` e `avatar_rules`. Nunca guardar chaves aqui |
| `avatar_minutes` | Minutos comprados | Um por pedido (`contact_request_id` único) |
| `activity_log` | Registo de atividade | `properties` (JSON), `ip`, `user_agent`. 12 meses |

`cache`, `jobs`, `failed_jobs` e `migrations` são do Laravel.

## Ao apagar

As chaves estrangeiras seguem duas ideias:
- **`CASCADE`** no que só existe por causa do pai: módulos e aulas de um curso, progresso e tentativas de uma pessoa, opções de uma pergunta.
- **`SET NULL`** no que tem de ficar como registo: pedidos e compras quando o curso ou a pessoa desaparecem, o registo de atividade, quem atribuiu um curso.
- **`RESTRICT`** em `courses.category_id` e `users.role_id`: não se apaga uma área com cursos nem um perfil com pessoas.

Na prática quase nada se apaga de vez: cursos, módulos, aulas, áreas, empresas e contas usam soft delete (`deleted_at`). O apagar de vez de uma conta é o `AccountEraser` (ver [Fluxos](03-fluxos.md#9-apagar-a-conta-rgpd)).

## Únicos que protegem regras

| Único | Protege |
|---|---|
| `enrollments(user_id, course_id)` | Uma inscrição por pessoa e curso |
| `lesson_progress(user_id, lesson_id)` | Um progresso por aula |
| `certificates(user_id, course_id)` | Um certificado por pessoa e curso |
| `quizzes.lesson_id`, `quizzes.course_id` | Um teste por aula, uma avaliação final por curso |
| `reviews(user_id, course_id)` | Uma opinião por pessoa e curso |
| `avatar_minutes.contact_request_id` | Uma compra de minutos dá os minutos uma só vez |
| `course_waitlist(course_id, user_id)` | Um aviso por pessoa e curso |

## Identificadores

Os endereços nunca mostram o `id` da base de dados: usam o `ulid` (utilizadores, cursos, aulas, inscrições, certificados, empresas, conversas; trait `App\Models\Concerns\HasUlid`) ou o `slug` (cursos no catálogo).

## Dados cifrados

| O quê | Como |
|---|---|
| NIF (`users`, `contact_requests`, `companies`) | Cast `encrypted` do Laravel, com a `APP_KEY`. Na base de dados é ilegível. A plataforma nunca procura por NIF |
| Sessões | `SESSION_ENCRYPT=true` |
| Palavras-passe | Hash (bcrypt), nunca cifradas |

**Sem a mesma `APP_KEY`, os NIF perdem-se.** Para trocar a chave, a antiga vai para `APP_PREVIOUS_KEYS`.

## Seeders

`php artisan db:seed` cria sempre os perfis e as áreas. Os dados de demonstração (contas, cursos, equipas) só se criam em `local` ou com `SEED_DEMO=true`, e fora de `local` exigem `SEED_DEMO_PASSWORD`.
