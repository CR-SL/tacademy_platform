Erro na t.academy ({{ $error['env'] }})

Código:   {{ $error['ref'] }}
Quando:   {{ $error['when'] }}
Pedido:   {{ $error['request'] }}
Pessoa:   {{ $error['user'] }}

{{ $error['class'] }}
{{ $error['message'] }}
em {{ $error['where'] }}

@foreach ($error['trace'] as $line)
  {{ $line }}
@endforeach

Procura o código {{ $error['ref'] }} nos registos (Railway › tacademy_platform › Logs, ou storage/logs) para ver o erro completo.
Se o mesmo erro se repetir, só chega outro email daqui a {{ $error['every'] }} minutos.
