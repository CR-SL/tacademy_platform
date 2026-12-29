import Dropdown from '@/Components/Dropdown';
import { Pills } from '@/Components/ui';
import { IconCheck } from '@/Components/Panels/icons';

import { t } from '@/i18n';

/** Procurar sem acentos nem maiúsculas: "eletrica" encontra "Elétrica". */
export const fold = (s) => (s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/**
 * Linha por cima de uma lista (lote 11): filtros à esquerda; à direita, a procura (a linha só aparece ao carregar) e a
 * ordem, sem caixas. sort = { value, onChange, items: [[valor, texto], …] } é opcional.
 */
export default function ListTools({ filter, onFilter, filters, query, onQuery, placeholder, sort }) {
    return (
        <div className="ui-tools">
            <Pills label={t('Mostrar')} value={filter} onChange={onFilter} items={filters} />
            <div className="ui-tools-r">
                <label className="ui-find">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>
                    <input type="search" value={query} onChange={(e) => onQuery(e.target.value)} placeholder={placeholder} aria-label={placeholder} />
                </label>
                {sort && <SortMenu {...sort} />}
            </div>
        </div>
    );
}

function SortMenu({ value, onChange, items }) {
    const label = items.find(([v]) => v === value)[1];
    return (
        <Dropdown>
            <Dropdown.Trigger>
                <button type="button" className="ui-sort" aria-label={t('Ordenar: :label', { label })}>
                    {label}
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
                </button>
            </Dropdown.Trigger>
            <Dropdown.Content>
                {items.map(([v, text]) => (
                    <Dropdown.Item key={v} role="menuitemradio" aria-checked={v === value} onClick={() => onChange(v)} className={v === value ? 'font-semibold' : ''}>
                        {text}{v === value && <IconCheck />}
                    </Dropdown.Item>
                ))}
            </Dropdown.Content>
        </Dropdown>
    );
}
