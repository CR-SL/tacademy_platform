import { Head } from '@inertiajs/react';
import Logo, { STACKED } from '@/Components/Logo';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/Components/ui';
import '../../css/error.css';

import { t } from '@/i18n';

// Página de erro (marca t.academy, 2026-11-29; 403, 500 e 503 desde 2026-12-17). A ideia: falta um degrau. O logótipo vertical
// (uma letra por célula: T · / A C A / D E M Y) monta-se degrau a degrau, como na animação "Subida"
// do livro de marca, mas a célula do ponto fica caída no chão; um clique (ou Enter) põe-na no lugar.
// Abre sem sessão (endereços que não existem não passam pelas rotas), por isso só usa ligações simples.

// As 9 células da escada [coluna, linha], de baixo para cima; a última é a que falta
const CELLS = [[0, 2], [1, 2], [2, 2], [3, 2], [1, 1], [2, 1], [3, 1], [2, 0]];
const LOOSE = [3, 0];
const EASE_OUT = 'cubic-bezier(.16, 1, .3, 1)';
const SVG = STACKED.replace('role="img"', 'aria-hidden="true"');

// Uma célula: o logótipo inteiro, recortado à medida dessa célula (as letras são as do logótipo, não uma fonte)
function Cell({ col, row, ...rest }) {
    return (
        <span className="er-cell" style={{ '--c': col, '--r': row }} {...rest}>
            <span className="er-cell-art" dangerouslySetInnerHTML={{ __html: SVG }} />
        </span>
    );
}

// O texto de cada erro. O 500 mostra o código (ERR-…) que fica no registo, para o cliente o enviar ao suporte.
const COPY = {
    403: () => ({ title: t('Sem acesso a esta página'), h1: t('Esta página não é para a tua conta.'), p: t('Não tens permissão para abrir esta página. Se achas que devias ter, fala connosco.') }),
    404: () => ({ title: t('Página não encontrada'), h1: t('Esta página não existe.'), p: t('Pode haver um erro no endereço, ou a página mudou de sítio. Volta ao início ou procura o curso no catálogo.') }),
    500: () => ({ title: t('Algo correu mal'), h1: t('Algo correu mal do nosso lado.'), p: t('O erro ficou registado e a equipa vai ver o que aconteceu. Tenta outra vez daqui a pouco.') }),
    503: () => ({ title: t('Plataforma em manutenção'), h1: t('Estamos a fazer melhorias.'), p: t('A plataforma volta dentro de minutos. Obrigado pela paciência.') }),
};

export default function ErrorPage({ status = 404, code = null }) {
    const copy = (COPY[status] ?? COPY[500])();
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
            <Head title={copy.title} />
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
                    <h1>{placed ? t('Assim está melhor.') : copy.h1}</h1>
                    <p>
                        {placed && status === 404
                            ? t('A escada já está completa. A página que procuravas é que continua sem aparecer: volta ao início ou procura no catálogo.')
                            : copy.p}
                    </p>
                    <div className="er-acts">
                        {status === 503 || status === 500 ? (
                            <Button variant="accent" onClick={() => window.location.reload()}>{t('Tentar outra vez')}</Button>
                        ) : (
                            <Button href="/" external variant="accent">{t('Ir para o início')}</Button>
                        )}
                        {status === 404 && <Button href="/plataforma/cursos" external variant="soft">{t('Ver o catálogo')}</Button>}
                        {status === 403 && <Button variant="soft" onClick={() => window.history.back()}>{t('Voltar atrás')}</Button>}
                        {status === 500 && <Button href="/" external variant="soft">{t('Ir para o início')}</Button>}
                    </div>
                    <p className="er-small">
                        {code
                            ? <>{t('Erro :status · código', { status })} <code className="er-ref">{code}</code>. {t('Se o problema continuar, envia-nos este código.')}{' '}</>
                            : <>{t('Erro :status.', { status })}{' '}</>}
                        {status !== 503 && <a href="/plataforma/contactos">{t('Falar connosco')}</a>}
                    </p>
                </div>
            </main>
        </div>
    );
}
