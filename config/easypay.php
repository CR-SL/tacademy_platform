<?php

/*
 | Pagamentos com a easypay (Checkout). Ver App\Services\EasypayPayments e docs/07-integracoes.md.
 | As chaves vão só no .env (ou nas variáveis do Railway), nunca no git.
 */
return [
    // off: como antes, o gestor combina o pagamento · test: ambiente de testes, só para as contas em testers · live: a sério, para todos
    'mode' => env('EASYPAY_MODE', 'off'),
    'account_id' => env('EASYPAY_ACCOUNT_ID'),
    'api_key' => env('EASYPAY_API_KEY'),
    // O código que se escreve ao lado do endereço das notificações, na área de gestão da easypay
    'webhook_code' => env('EASYPAY_WEBHOOK_CODE'),
    // Emails das contas que veem o pagamento em modo de teste, separados por vírgulas
    'testers' => array_values(array_filter(array_map(fn ($e) => mb_strtolower(trim($e)), explode(',', (string) env('EASYPAY_TESTERS', ''))))),
    // Por esta ordem: MB WAY, cartão, Multibanco
    'methods' => ['mbw', 'cc', 'mb'],
    // Dias para pagar uma referência Multibanco
    'reference_days' => (int) env('EASYPAY_REFERENCE_DAYS', 3),
    'api' => ['test' => 'https://api.test.easypay.pt/2.0', 'live' => 'https://api.prod.easypay.pt/2.0'],
    // De onde vem o formulário (iframe); entra na CSP
    'frame' => ['test' => 'https://pay.sandbox.easypay.pt', 'live' => 'https://pay.easypay.pt'],
];
