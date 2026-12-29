import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

/**
 * Etiqueta com explicação (lote 9, 2026-12-29). No computador o balão aparece com o rato por cima (ou com o Tab);
 * no telemóvel e no tablet aparece ao tocar na etiqueta e fecha ao tocar fora. Com o rato, clicar faz o mesmo que
 * clicar na linha onde a etiqueta está.
 */
export default function HintChip({ tone = '', text, children }) {
    const [at, setAt] = useState(null);
    const ref = useRef(null);
    const touch = useRef(false);
    const id = useId();

    const show = () => {
        const r = ref.current.getBoundingClientRect();
        const below = r.top < 110; // sem espaço por cima, o balão abre por baixo
        setAt({ left: Math.min(window.innerWidth - 132, Math.max(132, r.left + r.width / 2)), top: below ? r.bottom + 8 : r.top - 8, below });
    };
    const hide = () => setAt(null);

    useEffect(() => {
        if (!at) return undefined;
        const outside = (e) => { if (!ref.current?.contains(e.target)) hide(); };
        const key = (e) => { if (e.key === 'Escape') hide(); };
        document.addEventListener('pointerdown', outside);
        document.addEventListener('keydown', key);
        window.addEventListener('scroll', hide, true);
        return () => {
            document.removeEventListener('pointerdown', outside);
            document.removeEventListener('keydown', key);
            window.removeEventListener('scroll', hide, true);
        };
    }, [at]);

    return (
        <>
            <button
                ref={ref} type="button" className={`ui-chip ui-chip-hint ${tone && `ui-chip-${tone}`}`} aria-describedby={at ? id : undefined}
                onPointerDown={(e) => { touch.current = e.pointerType !== 'mouse'; }}
                onPointerEnter={(e) => { if (e.pointerType === 'mouse') show(); }}
                onPointerLeave={(e) => { if (e.pointerType === 'mouse') hide(); }}
                onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) show(); }}
                onBlur={hide}
                onClick={(e) => {
                    if (!touch.current) return;
                    e.stopPropagation();
                    if (at) hide(); else show();
                }}
            >
                {children}
            </button>
            {at && createPortal(
                <span id={id} role="tooltip" className={`ui-hint-pop ${at.below ? 'is-below' : ''}`} style={{ left: at.left, top: at.top }}>{text}</span>,
                document.body,
            )}
        </>
    );
}
