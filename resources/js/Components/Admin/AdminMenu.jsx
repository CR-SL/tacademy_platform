import { Link } from '@inertiajs/react';
import { useEffect, useRef } from 'react';
import { t } from '@/i18n';

// Menu lateral da Administração: na página de cada secção e na de um curso (inside: aberto a partir dessa secção).
// Só mostra o que a pessoa pode ver.
const I = (d) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
const MENU = [
    ['Resumo', [['geral', 'Visão geral', 'M4 13h6V4H4zM14 20h6v-9h-6zM4 20h6v-3H4zM14 7h6V4h-6z']]],
    ['Estatísticas', [
        ['vendas', 'Vendas', 'M4 20V10M10 20V4M16 20v-7M22 20H2'],
        ['cliques', 'Cliques no catálogo', 'M9 3v4M3 9h4M5 5l2.5 2.5M12 12l8 3-3 2-2 3z'],
        ['conclusao', 'Conclusão dos cursos', 'M20 6L9 17l-5-5'],
    ]],
    ['Gestão', [
        ['catalogo', 'Catálogo', 'M4 5h16v14H4zM4 9h16'],
        ['formador-ia', 'Formador IA', 'M12 3a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM4 21a8 8 0 0 1 16 0M19 3l.7 1.6L21.3 5.3l-1.6.7L19 7.6l-.7-1.6-1.6-.7 1.6-.7z'],
        ['pessoas', 'Pessoas', 'M9 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M21.5 20a6.5 6.5 0 0 0-4-6'],
        ['certificados', 'Certificados', 'M12 14a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM9 13.5L8 21l4-2 4 2-1-7.5'],
        ['permissoes', 'Permissões', 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4'],
    ]],
    ['Segurança', [['registo', 'Registo de atividade', 'M5 4h14v16H5zM9 9h6M9 13h6M9 17h3']]],
];

export default function AdminMenu({ section, sections, inside = false }) {
    // No telemóvel e no tablet o menu é uma fila que desliza: a secção aberta fica sempre à vista
    const nav = useRef(null);
    useEffect(() => {
        const el = nav.current, on = el?.querySelector('[aria-current]');
        if (on && el.scrollWidth > el.clientWidth) el.scrollLeft = on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2;
    }, [section]);

    return (
        <nav ref={nav} className="bo-side" aria-label={t('Administração')}>
            {MENU.map(([group, items]) => {
                const shown = items.filter(([key]) => sections.includes(key));
                if (!shown.length) return null;
                return (
                    <div key={group} style={{ display: 'contents' }}>
                        <span className="pn-lab">{t(group)}</span>
                        {shown.map(([key, label, icon]) => (
                            <Link key={key} href={`/administracao/${key}`} aria-current={section === key ? (inside ? 'true' : 'page') : undefined} preserveScroll={false}>
                                {I(icon)}{t(label)}
                            </Link>
                        ))}
                    </div>
                );
            })}
        </nav>
    );
}
