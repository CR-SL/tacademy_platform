# 9. Operar

O dia a dia de quem mantém a plataforma no ar. Para instalar e mudar de servidor, ver o [`ENTREGA.md`](../ENTREGA.md).

## Publicar uma versão nova

Copiar a versão nova do código por cima da antiga, sem tocar no `.env` nem na pasta `storage/`. No Ubuntu com nginx, seguir antes o fim do "Passo a passo" do [`ENTREGA.md`](../ENTREGA.md), que trata também das permissões. Depois:

```
composer install --no-dev --optimize-autoloader
npm ci && npm run build
php artisan migrate --force
php artisan db:seed --force     # só cria o que falta nos perfis e nas áreas
php artisan optimize
```

- **Migrações:** testar antes numa cópia da base de dados (subir, descer e subir outra vez). Algumas param de propósito quando encontram dados que violam uma regra nova (por exemplo, certificados repetidos) e dizem quais: resolver à mão e correr outra vez. Nunca apagam dados sem avisar.
- **Mudar o `.env`** pede `php artisan optimize` (as configurações ficam em cache).
- **No Railway** (enquanto existir): cada push para `main` publica sozinho. O `railway.json` corre `migrate --force` e `db:seed --force` antes de arrancar, e verifica `/up`.

## Comandos

| Comando | O quê | Quando |
|---|---|---|
| `php artisan activity:prune` | Apaga o registo de atividade com mais de 12 meses (compras e certificados ficam, sem IP) e as transcrições do avatar com mais de 90 dias | Todos os dias, pelo cron. Também corre sozinho no primeiro registo de cada dia (o Railway não tem cron) |
| `php artisan files:clean` | Lista os ficheiros carregados no editor e nunca usados, e os pedaços de envios interrompidos (com mais de 24 h). Com `--force`, apaga-os | À mão, de vez em quando. Nunca automático, porque apaga ficheiros |
| `php artisan files:make-private` | Lista os vídeos e anexos que ainda estão na pasta pública. Com `--force`, passa-os para a privada (copia, confirma o tamanho, e só então tira o original) | Uma vez, ao montar o servidor com nginx |
| `php artisan test` | Os testes | Antes de cada publicação |

Cron (uma linha, no utilizador do PHP):
```
* * * * * cd /caminho/para/tacademy_platform && php artisan schedule:run >> /dev/null 2>&1
```

## Quando alguém reporta um erro

1. A página de erro mostra um código, por exemplo `ERR-7F3A2C`. Pedir esse código.
2. Procurá-lo nos registos: `grep ERR-7F3A2C storage/logs/*.log`. O registo tem o erro completo.
3. Se `ERROR_MAIL_TO` estiver definido, o dev já recebeu um email com esse código (no máximo um por hora para o mesmo erro).

Outros sítios para olhar:

| O quê | Onde |
|---|---|
| Erros e avisos do servidor | `storage/logs/` (um ficheiro por dia com `LOG_STACK=daily`) |
| Emails que não saíram | Registo: `Email não enviado` |
| Avisos da CSP | Registo: `CSP` (rota `/csp-report`) |
| Quem fez o quê | Administração › Registo de atividade (só o admin), com filtros e exportação |
| Conversas com o avatar | Registo de atividade; tabela `avatar_conversations` (`status`, `end_reason`) |
| A plataforma está viva | `https://<domínio>/up` |

## Tarefas da gestão que não são código

Estas fazem-se na plataforma, por quem tem a permissão:

| Tarefa | Onde |
|---|---|
| Confirmar um pagamento | Pedidos › o pedido › Autorizar, com a referência |
| Criar ou mudar uma equipa | Pedidos › Criar equipa; depois Equipas |
| Aprovar opiniões | Opiniões |
| Criar contas, mudar perfis, desativar | Administração › Pessoas |
| Mudar o que cada perfil pode fazer | Administração › Permissões |
| Áreas de formação | Administração › Catálogo |
| Desligar ou bloquear o avatar de um curso | Administração › o curso |

## Railway (ambiente de testes)

- Projeto `alert-commitment`, serviços `tacademy_platform` e `MySQL`, endereço `tacademyplatform.up.railway.app`.
- **Montagem:** `servidor/Dockerfile` (Ubuntu 24.04, nginx e PHP-FPM, como no servidor final), desde 2026-12-28. O arranque está em `servidor/railway-arranque.sh` e as regras do nginx em `servidor/nginx-regras.conf`.
- **Voltar ao servidor anterior** (FrankenPHP): no painel, em Deployments, o botão Rollback no deploy que funcionava. Para ficar assim, pôr no `railway.json` `"builder": "RAILPACK"` e tirar o `dockerfilePath`. O `Caddyfile` ficou no projeto só para isso.
- Os ficheiros carregados ficam no volume `tacademy-uploads` (`/app/storage/app/public`).
- **Sem cópias de segurança** (só existem no plano Pro). Se lá houver dados reais, fazer uma cópia à mão.
- Bloqueia o SMTP, por isso os emails saem pela API do Resend.
- Desligar depois da mudança para o servidor OVH (ver `ENTREGA.md`).

## Cuidados

- **A `APP_KEY` nunca muda** sem passar a antiga para `APP_PREVIOUS_KEYS`: o NIF está cifrado com ela, e os certificados de quem apagou a conta encontram-se pelo email com ela.
- **`MAIL_ALWAYS_TO` vazio em produção**, senão os emails não chegam às pessoas.
- **`SEED_DEMO` desligado em produção.**
- **Cópias de segurança diárias**, fora do servidor, com a reposição testada (ver `ENTREGA.md`).
