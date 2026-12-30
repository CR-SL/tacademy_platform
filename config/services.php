<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Mailgun, Postmark, AWS and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'postmark' => [
        'key' => env('POSTMARK_API_KEY'),
    ],

    // O avatar do Tavus pela API. A chave fica só no servidor (.env e Railway).
    // O pal_id e o face_id não são secretos: só identificam o avatar e o rosto dele.
    // Os cursos com o avatar ligam-se no editor do curso (formador IA), por quem tem a permissão cursos.avatar.
    'tavus' => [
        'api_key' => env('TAVUS_API_KEY'),
        'base_url' => env('TAVUS_BASE_URL', 'https://tavusapi.com'),
        'pal_id' => env('TAVUS_PAL_ID', 'p18d6e1b675e'),
        'face_id' => env('TAVUS_FACE_ID', 'rdea4449f835'),
        'minutes' => (int) env('TAVUS_AVATAR_MINUTES', env('TAVUS_ALEX_MINUTES', 15)),
        // Minutos de avatar incluídos em cada curso, por aluno: dúvidas e roleplays (2026-11-27)
        'course_minutes' => (int) env('TAVUS_COURSE_MINUTES', 30),
        // Avaliação com o avatar (botão Avaliação da aula): 15 minutos, à parte das conversas do dia
        'evaluation_minutes' => (int) env('TAVUS_EVALUATION_MINUTES', 15),
        'evaluation_pass' => 70,
        // Os minutos do curso, o aviso, as tentativas e os pacotes mudam-se em Administração > Formador IA
        // (App\Support\AvatarRules); aqui ficam os valores de partida.
        'warn_minutes' => 5,    // avisar o aluno quando faltarem estes minutos
        'test_attempts' => 3,   // tentativas de cada teste e da avaliação final com avatar (de 1 a 3)
        // Pacotes de minutos de avatar à venda (servem só no curso onde se compram): minutos => preço em euros, IVA
        // incluído. Provisórios (2026-12-30, acima do custo do Tavus): a equipa ainda decide.
        'packs' => [15 => 8, 30 => 15, 60 => 28],
    ],

    // Vídeos das aulas no Bunny Stream (só com VIDEO_STORAGE=bunny). Ver App\Services\BunnyStream.
    'bunny' => [
        'library_id' => env('BUNNY_LIBRARY_ID'),
        'api_key' => env('BUNNY_API_KEY'),       // a da biblioteca (Stream), não a da conta
        'cdn_host' => env('BUNNY_CDN_HOST'),     // ex.: vz-xxxxxxxx-xxx.b-cdn.net
        'token_key' => env('BUNNY_TOKEN_KEY'),   // Token Authentication Key da pull zone
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

];
