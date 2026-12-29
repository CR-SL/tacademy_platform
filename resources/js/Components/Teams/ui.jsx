// Peças comuns às páginas de equipas e pedidos (mesmo visual do resto da plataforma).
import { Link } from '@inertiajs/react';

// Botões e campos vêm da base única (Components/ui); os nomes antigos ficam para não mexer nas páginas.
import { Box, Chip, Drawer, FlashToast, Kpi, Pills, Progress, btn, inputCls } from '@/Components/ui';

export { Box, Chip, Drawer, FlashToast, Kpi, Progress, btn, inputCls };

/** Separadores de filtro (o mesmo componente que a área do aluno usa). */
export const Tabs = (props) => <Pills className="mb-4" {...props} />;

/** Cabeçalho das páginas que não estão no menu (ex.: uma equipa). back = { href, label } para voltar à lista (sem etiqueta por cima do título). */
export function PageHead({ back, title, sub, children }) {
    return (
        <div className="mb-6 flex flex-wrap items-end justify-between gap-5">
            <div>
                {back && <Link href={back.href} className="ui-link mb-3 inline-block text-[13px]">{back.label}</Link>}
                <h1 className="pn-title">{title}</h1>
                {sub && <p className="mt-2 text-muted">{sub}</p>}
            </div>
            {children && <div className="flex flex-wrap gap-2.5">{children}</div>}
        </div>
    );
}

export const Th = ({ children, className = '' }) => (
    <th className={`whitespace-nowrap border-b border-line px-3 py-2.5 text-left font-mono text-[12px] font-medium uppercase tracking-[0.08em] text-muted ${className}`}>{children}</th>
);
// l: o nome da coluna, que aparece por cima do valor quando a tabela passa a cartões (.bo-cards, abaixo de 900px)
export const Td = ({ children, className = '', l }) => <td data-l={l} className={`border-b border-line px-3 py-3 align-middle ${className}`}>{children}</td>;
