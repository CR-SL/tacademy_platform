import { useMemo, useState } from 'react';

import { t } from '@/i18n';

/**
 * Escolher várias linhas de uma tabela (lote 9, 2026-12-29), só no computador e no tablet deitado. Sem nada escolhido não
 * se vê: o número ou as iniciais da linha dão lugar à caixa ao passar o rato. Com linhas escolhidas, a linha dos títulos
 * mostra as ações (PickHead). Os estilos (.pk-…) estão em admin.css.
 */
export function usePick(ids) {
    const [picked, setPicked] = useState([]);
    // Uma linha que deixou de estar na lista (outro filtro, outra página) deixa de estar escolhida
    const list = useMemo(() => picked.filter((id) => ids.includes(id)), [picked, ids]);

    return {
        list,
        has: (id) => list.includes(id),
        toggle: (id) => setPicked(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]),
        clear: () => setPicked([]),
    };
}

/** O número ou as iniciais (children), com a caixa de escolha no mesmo lugar. */
export function PickBox({ pick, id, label, children }) {
    return (
        <label className="pk" onClick={(e) => e.stopPropagation()}>
            <span className="pk-was">{children}</span>
            <input type="checkbox" checked={pick.has(id)} aria-label={label} onChange={() => pick.toggle(id)} />
            <span className="pk-box" aria-hidden="true">
                <svg viewBox="0 0 12 12" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M2.5 6.3l2.4 2.4 4.6-5" /></svg>
            </span>
        </label>
    );
}

/** Vai dentro do primeiro título da tabela (a linha leva a classe pk-head): tapa os títulos sem mexer nas larguras. */
export function PickHead({ count, onClear, children }) {
    return (
        <span className="pk-bar font-sans">
            <b aria-live="polite">{count}</b>
            {children}
            <button type="button" className="pk-clear" onClick={onClear}>{t('Limpar')}</button>
        </span>
    );
}

export const IconPlus = () => (
    <svg viewBox="0 0 12 12" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M6 2v8M2 6h8" /></svg>
);
