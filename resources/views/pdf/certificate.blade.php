{{-- Certificado em PDF, modelo «Escada» (lote 12). Medidas em mm, numa folha A4 ao baixo (297 × 210). A dompdf só
     conhece CSS simples: caixas com posição absoluta, sem flex nem grid. O mesmo desenho em Services/CertificatePdf. --}}
@php($pt = fn ($mm) => round($mm * 2.8346, 2).'pt')
<!doctype html>
<html lang="{{ app()->getLocale() === 'en' ? 'en' : 'pt-PT' }}">
<head>
<meta charset="utf-8">
<title>{{ __('Certificado de conclusão') }}</title>
<style>
    @foreach ([400, 600, 700, 800] as $w)
    @font-face { font-family: 'Manrope{{ $w }}'; font-weight: normal; font-style: normal; src: url('{{ $fonts }}/manrope-{{ $w }}.ttf') format('truetype'); }
    @endforeach
    @page { margin: 0; }
    html, body { margin: 0; padding: 0; color: #111111; font-family: 'Manrope400'; font-weight: normal; }
    div, p, h1, img { position: absolute; margin: 0; padding: 0; font-weight: normal; }
    .flow { left: 18mm; top: 56mm; width: 185mm; }
    .flow p, .flow h1 { position: static; line-height: 1.12; }
    .ttl { font-family: 'Manrope600'; font-size: {{ $pt(7.4) }}; }
    .flow .sm { font-size: {{ $pt(4.3) }}; line-height: 1.35; color: #3C3B38; }
    .name { font-family: 'Manrope800'; font-size: {{ $pt($name['size']) }}; }
    .course { font-family: 'Manrope700'; font-size: {{ $pt($course['size']) }}; }
    .amber { background: #FFB81C; }
    small { font-size: {{ $pt(3.3) }}; color: #625F58; }
    b { font-family: 'Manrope700'; font-weight: normal; font-size: {{ $pt(4.3) }}; }
    .facts { left: 18mm; top: 182mm; }
    .facts td { padding: 0 12mm 0 0; vertical-align: top; line-height: 1.3; white-space: nowrap; }
</style>
</head>
<body>
    {{-- A escada, de cima a baixo --}}
    <div class="amber" style="left: 262mm; top: 0; width: 35mm; height: 210mm"></div>
    <div class="amber" style="left: 227mm; top: 70mm; width: 36mm; height: 140mm"></div>
    <div class="amber" style="left: 192mm; top: 140mm; width: 36mm; height: 70mm"></div>

    <img src="{{ $logo }}" alt="t.academy" style="left: 18mm; top: 16mm; width: 34mm; height: 25.5mm">

    <div class="flow">
        <p class="ttl">{{ __('Certificado de conclusão') }}</p>
        <p class="sm" style="margin-top: 5mm">{{ __('A t.academy certifica que') }}</p>
        <h1 class="name" style="margin-top: 2mm">@foreach ($name['lines'] as $line){{ $line }}@if (! $loop->last)<br>@endif @endforeach</h1>
        <p class="sm" style="margin-top: 3.5mm">{{ __('concluiu o curso') }}</p>
        <p class="course" style="margin-top: 1.5mm">@foreach ($course['lines'] as $line){{ $line }}@if (! $loop->last)<br>@endif @endforeach</p>
        <p class="sm" style="margin-top: 2.5mm">{{ __('Completou as aulas e os testes exigidos para este curso.') }}</p>
    </div>

    @if ($signature)
        <img src="{{ $signature }}" alt="" style="left: 18mm; top: 147mm; height: 16mm">
        <div style="left: 18mm; top: 164mm; width: 66mm; border-top: .3mm solid #111111; padding-top: 1mm; line-height: 1.25"><b>{{ $c->trainer_name }}</b><br><small>{{ __('Formador') }}</small></div>
    @endif
    @if ($stamp)
        <img src="{{ $stamp }}" alt="" style="left: {{ $signature ? 94 : 18 }}mm; top: 147mm; height: 29mm">
    @endif

    <table class="facts" style="position: absolute" cellspacing="0"><tr>
        <td><small>{{ __('Emitido a') }}</small><br><b>{{ $c->issuedDate() }}</b></td>
        @if ($c->trainer_name && ! $signature)<td><small>{{ __('Formador') }}</small><br><b>{{ Illuminate\Support\Str::limit($c->trainer_name, 32) }}</b></td>@endif
        <td><small>{{ __('Código') }}</small><br><b>{{ $c->certificate_number }}</b></td>
    </tr></table>

    <img src="{{ $qr }}" alt="" style="left: 243mm; top: 139mm; width: 38mm; height: 38mm">
    <div style="left: 243mm; top: 139mm; width: 38mm; height: 38mm"><a href="{{ $c->publicUrl() }}" style="display: block; width: 38mm; height: 38mm"></a></div>
    <div style="left: 243mm; top: 179.5mm; width: 40mm; line-height: 1.25"><small style="color: #111111; font-family: 'Manrope600'">{{ __('Confirma este certificado com a câmara do telemóvel') }}</small></div>
</body>
</html>
