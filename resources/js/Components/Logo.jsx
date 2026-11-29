// Logótipo t.academy (livro de marca, 2026-11-29). SVG em linha, na cor do texto (tinta no claro,
// claro no escuro), por isso não há uma imagem por tema.
// variant="pixel": horizontal píxel, mínimo 24 px de altura no ecrã.
// variant="stacked": vertical (escada com o nome lá dentro), mínimo 48 px. As letras levam a cor
//   contrária à da escada (branco no claro, tinta no escuro), por isso não dependem do fundo.
// variant="mark": só o símbolo da escada (telemóvel e espaços pequenos), mínimo 16 px.
import pixel from '../../../public/images/brand/novo/pixel.svg?raw';
import stacked from '../../../public/images/brand/novo/stacked.svg?raw';

const MARK = '<svg viewBox="0 0 4 3" fill="currentColor" role="img" aria-label="t.academy"><path d="M2 0H4V3H0V2H1V1H2Z"/></svg>';

// Silhueta da escada na grelha do logótipo vertical (4 × 3 células de 28,708), por baixo das letras recortadas
const X = 196.19, Y = 28.939, U = 28.708;
const UNDER = `<path fill="var(--color-on-ink)" d="M${X + 2 * U} ${Y}H${X + 4 * U}V${Y + 3 * U}H${X}V${Y + 2 * U}H${X + U}V${Y + U}H${X + 2 * U}Z"/>`;
// Também usado pela intro da entrada (Auth/Entrada.jsx), que o recorta célula a célula
export const STACKED = stacked.replace(/(<svg[^>]*>)/, `$1${UNDER}`);

const SOURCES = { pixel, stacked: STACKED, mark: MARK };

export default function Logo({ variant = 'pixel', className = 'h-[26px]', label = true }) {
    const svg = (SOURCES[variant] ?? pixel).replace('role="img"', label ? 'role="img"' : 'aria-hidden="true"');
    return <span className={`ta-logo ${className}`} dangerouslySetInnerHTML={{ __html: svg }} />;
}
