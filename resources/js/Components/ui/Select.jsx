import { Listbox, ListboxButton, ListboxOption, ListboxOptions } from '@headlessui/react';
import { IconCheck } from '@/Components/Panels/icons';

/**
 * Lista de escolha da plataforma, em vez do <select> do browser (o azul da lista aberta era do browser e não se muda).
 * options = [[valor, texto], …]; onChange recebe o valor escolhido, com o tipo que tem na lista.
 * Teclado: setas, Enter, Esc e escrever as primeiras letras. A lista abre para cima quando não cabe em baixo.
 * role="combobox": com a etiqueta, o leitor de ecrã diz também o valor escolhido.
 * className: 'ui-input' (campo, por omissão) ou 'rq-state' (cápsula, nos filtros).
 */
export default function Select({ id, value, onChange, options, className = 'ui-input', disabled, ...aria }) {
    const same = (v) => String(v) === String(value ?? '');
    const current = options.find(([v]) => same(v));
    return (
        <Listbox value={String(value ?? '')} onChange={(v) => onChange(options.find(([o]) => String(o) === v)[0])} disabled={disabled}>
            <ListboxButton id={id} role="combobox" className={`ui-select ${className}`} {...aria}>
                <span className="truncate">{current?.[1] ?? ''}</span>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
            </ListboxButton>
            <ListboxOptions anchor={{ to: 'bottom start', gap: 4, padding: 12 }} modal={false} className="ui-options" onKeyDown={(e) => e.key === 'Escape' && e.nativeEvent.stopImmediatePropagation()}>
                {options.map(([v, label]) => (
                    <ListboxOption key={v} value={String(v)} className="ui-option">
                        <span>{label}</span>{same(v) && <IconCheck />}
                    </ListboxOption>
                ))}
            </ListboxOptions>
        </Listbox>
    );
}
