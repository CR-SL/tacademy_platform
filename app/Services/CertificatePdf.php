<?php

namespace App\Services;

use App\Models\Certificate;
use BaconQrCode\Common\ErrorCorrectionLevel;
use BaconQrCode\Encoder\Encoder;
use Dompdf\Dompdf;
use Dompdf\Options;
use FontLib\Font;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

/**
 * O certificado em PDF (modelo «Escada», lote 12): A4 ao baixo, feito na hora com o que está guardado no certificado.
 * O desenho está em resources/views/pdf/certificate.blade.php; aqui ficam o tamanho das letras (um nome comprido encolhe
 * até caber), o QR e as imagens.
 *
 * Assinatura e carimbo (por decidir, 2026-12-29): aparecem quando existirem estes ficheiros no disco privado, em JPG de
 * fundo branco: certificados/assinatura-{id do formador}.jpg e certificados/carimbo.jpg. Sem eles, o nome do formador
 * fica na linha de baixo.
 */
class CertificatePdf
{
    private const FONTS = 'fonts/manrope';

    /** Largura do texto, em mm (até à escada). */
    private const WIDTH = 166;

    public function render(Certificate $c): string
    {
        // Pasta onde a dompdf prepara as letras (feita uma vez e reaproveitada)
        $cache = storage_path('framework/cache/pdf-fonts');
        File::ensureDirectoryExists($cache);

        $pdf = new Dompdf(new Options([
            'isRemoteEnabled' => false, 'isPhpEnabled' => false, 'isJavascriptEnabled' => false,
            'chroot' => [resource_path()], 'fontDir' => $cache, 'fontCache' => $cache, 'isFontSubsettingEnabled' => true, 'dpi' => 96,
            'fontHeightRatio' => 0.75, // a Manrope é alta: sem isto as linhas ficam muito afastadas
        ]));
        $pdf->setPaper('A4', 'landscape');
        $pdf->loadHtml($this->html($c), 'UTF-8');
        $pdf->render();
        $pdf->addInfo('Title', __('Certificado de conclusão').' · '.$c->course_title);
        $pdf->addInfo('Author', 't.academy');

        return (string) $pdf->output();
    }

    /** Ex.: certificado-redes-can-bus-TA-2026-K7M4QX.pdf */
    public function filename(Certificate $c): string
    {
        return trim(__('certificado').'-'.Str::limit(Str::slug((string) $c->course_title), 60, ''), '-').'-'.$c->certificate_number.'.pdf';
    }

    public function html(Certificate $c): string
    {
        $signature = $this->signature($c);

        return view('pdf.certificate', [
            'c' => $c,
            'fonts' => str_replace('\\', '/', resource_path(self::FONTS)),
            'name' => $this->fit((string) $c->person_name, 'manrope-800.ttf', [[16, 1], [14, 1], [12, 1], [10, 2], [8.5, 2], [6.5, 3]]),
            'course' => $this->fit((string) $c->course_title, 'manrope-700.ttf', [[8.4, 1], [7.4, 1], [6.6, 2], [5.6, 2], [4.8, 4]]),
            'logo' => self::svg(str_replace('currentColor', '#111111', File::get(public_path('images/brand/novo/stacked.svg')))),
            'qr' => self::svg($this->qr($c->publicUrl())),
            'signature' => $signature,
            'stamp' => $this->image('certificados/carimbo.jpg'),
        ])->render();
    }

    /** Só a do formador que está escrito no certificado (o curso pode ter mudado de formador). */
    private function signature(Certificate $c): ?string
    {
        $trainer = $c->course?->instructor;

        return $trainer && $c->trainer_name === $trainer->name ? $this->image("certificados/assinatura-{$trainer->id}.jpg") : null;
    }

    private function image(string $path): ?string
    {
        $disk = Storage::disk('local');

        return $disk->exists($path) ? 'data:image/jpeg;base64,'.base64_encode((string) $disk->get($path)) : null;
    }

    private static function svg(string $svg): string
    {
        return 'data:image/svg+xml;base64,'.base64_encode($svg);
    }

    /** O QR desenhado em linhas (não em imagem): fica nítido em qualquer tamanho. */
    private function qr(string $url): string
    {
        $m = Encoder::encode($url, ErrorCorrectionLevel::M(), 'UTF-8')->getMatrix();
        $n = $m->getWidth();
        $path = '';
        for ($y = 0; $y < $n; $y++) {
            for ($x = 0; $x < $n; $x++) {
                if ($m->get($x, $y) !== 1) continue;
                $from = $x;
                while ($x + 1 < $n && $m->get($x + 1, $y) === 1) $x++;
                $path .= "M{$from} {$y}H".($x + 1).'V'.($y + 1)."H{$from}Z";
            }
        }

        return "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 {$n} {$n}\" width=\"{$n}\" height=\"{$n}\"><path fill=\"#111111\" d=\"{$path}\"/></svg>";
    }

    /**
     * O maior tamanho em que o texto cabe, já partido em linhas.
     *
     * @param  array<int, array{0: float, 1: int}>  $steps  [tamanho em mm, linhas no máximo], do maior para o mais pequeno
     * @return array{size: float, lines: string[]}
     */
    private function fit(string $text, string $font, array $steps): array
    {
        $words = preg_split('/\s+/u', trim($text), -1, PREG_SPLIT_NO_EMPTY);
        $width = $this->measure($font);
        foreach ($steps as [$size, $max]) {
            $lines = [''];
            foreach ($words as $word) {
                $try = trim(end($lines).' '.$word);
                if (end($lines) !== '' && $width($try) * $size > self::WIDTH) $lines[] = $word;
                else $lines[array_key_last($lines)] = $try;
            }
            $fits = count($lines) <= $max && collect($lines)->every(fn ($l) => $width($l) * $size <= self::WIDTH);
            if ($fits) break;
        }

        // Nem no tamanho mais pequeno (ex.: 200 letras sem espaços): corta, para não sair da folha
        if (! $fits) {
            $lines = array_slice($lines, 0, $max);
            foreach ($lines as &$line) {
                while ($line !== '' && $width($line) * $size > self::WIDTH) $line = mb_substr($line, 0, -1);
            }
        }

        return ['size' => $size, 'lines' => $lines];
    }

    /** Mede um texto nesta letra: devolve a largura para um tamanho de 1. */
    private function measure(string $file): \Closure
    {
        $font = Font::load(resource_path(self::FONTS.'/'.$file));
        $font->parse();
        $map = $font->getUnicodeCharMap();
        $widths = $font->getData('hmtx');
        $em = $font->getData('head', 'unitsPerEm');
        $font->close();

        return fn (string $text) => array_sum(array_map(fn ($ch) => ($widths[$map[mb_ord($ch)] ?? 0] ?? $widths[0])[0], mb_str_split($text))) / $em;
    }
}
