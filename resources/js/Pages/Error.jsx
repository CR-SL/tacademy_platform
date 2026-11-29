import { Head } from '@inertiajs/react';
import Logo from '@/Components/Logo';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/Components/ui';
import '../../css/error.css';
import stacked from '../../../public/images/brand/novo/stacked.svg?raw';

import { t } from '@/i18n';

// Página de erro 404 (marca t.academy, 2026-11-29). A ideia: falta um degrau. O logótipo vertical
// (uma letra por célula: T · / A C A / D E M Y) monta-se degrau a degrau, como na animação "Subida"
// do livro de marca, mas a célula do ponto fica caída no chão; um clique (ou Enter) põe-na no lugar.
// Abre sem sessão (endereços que não existem não passam pelas rotas), por isso só usa ligações simples.

// As 9 células da escada [coluna, linha], de baixo para cima; a última é a que falta
const CELLS = [[0, 2], [1, 2], [2, 2], [3, 2], [1, 1], [2, 1], [3, 1], [2, 0]];
const LOOSE = [3, 0];
const EASE_OUT = 'cubic-bezier(.16, 1, .3, 1)';
const SVG = stacked.replace('role="img"', 'aria-hidden="true"');

// Uma célula: o logótipo inteiro, recortado à medida dessa célula (as letras são as do logótipo, não uma fonte)
function Cell({ col, row, ...rest }) {
    return (
        <span className="er-cell" style={{ '--c': col, '--r': row }} {...rest}>
            <span className="er-cell-art" dangerouslySetInnerHTML={{ __html: SVG }} />
        </span>
    );
}

export default function ErrorPage({ status = 404 }) {
    const stairRef = useRef(null);
    const looseRef = useRef(null);
    const [placed, setPlaced] = useState(false);

    // Os degraus sobem do chão, da esquerda para a direita; a peça que falta cai ao lado e fica a baloiçar
    useEffect(() => {
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
        const anims = [...stairRef.current.querySelectorAll('[data-cell]')].map((el, i) => el.animate([
            { transform: 'translateY(60%)', opacity: 0 },
            { transform: 'none', opacity: 1 },
        ], { duration: 700, delay: 100 + i * 70, easing: EASE_OUT, fill: 'both' }));
        anims.push(looseRef.current.animate([
            { translate: '0 -260%', opacity: 0 }, { translate: '0 0', opacity: 1 },
        ], { duration: 900, delay: 750, easing: 'cubic-bezier(.34, 1.4, .64, 1)', fill: 'both' }));
        return () => anims.forEach((a) => a.cancel());
    }, []);

    return (
        <div className="er-page">
            <Head title={t('Página não encontrada')} />
            <header className="er-top">
                <a href="/" aria-label={t('t.academy, ir para o início')}><Logo variant="stacked" className="er-logo" label={false} /></a>
            </header>

            <main className="er-main">
                <div className={`er-art ${placed ? 'is-placed' : ''}`} aria-hidden={placed ? 'true' : undefined}>
                    <div className="er-stair" ref={stairRef}>
                        {CELLS.map(([c, r]) => <Cell key={`${c}${r}`} col={c} row={r} data-cell />)}
                        {/* Com a peça no lugar, as juntas desaparecem: fica o logótipo inteiro */}
                        <span className="er-whole" dangerouslySetInnerHTML={{ __html: SVG }} />
                        <button type="button" ref={looseRef} className="er-loose" style={{ '--c': LOOSE[0], '--r': LOOSE[1] }}
                            disabled={placed} aria-label={t('Pôr o degrau que falta no lugar')}
                            title={placed ? undefined : t('Pôr o degrau no lugar')} onClick={() => setPlaced(true)}>
                            <span className="er-cell-art" dangerouslySetInnerHTML={{ __html: SVG }} />
                        </button>
                    </div>
                </div>

                <div className="er-txt">
                    <h1>{placed ? t('Assim está melhor.') : t('Esta página não existe.')}</h1>
                    <p>
                        {placed
                            ? t('A escada já está completa. A página que procuravas é que continua sem aparecer: volta ao início ou procura no catálogo.')
                            : t('Pode haver um erro no endereço, ou a página mudou de sítio. Volta ao início ou procura o curso no catálogo.')}
                    </p>
                    <div className="er-acts">
                        <Button href="/" external variant="accent">{t('Ir para o início')}</Button>
                        <Button href="/plataforma/cursos" external variant="soft">{t('Ver o catálogo')}</Button>
                    </div>
                    <p className="er-small">
                        {t('Erro :status.', { status })}{' '}
                        <a href="/plataforma/contactos">{t('Falar connosco')}</a>
                    </p>
                </div>
            </main>
        </div>
    );
}
