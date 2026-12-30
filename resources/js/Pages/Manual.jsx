import { Head, Link, usePage } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import StudentLayout from '@/Layouts/StudentLayout';
import { manualFor } from '@/Components/Manual/content';
import { getLocale, t } from '@/i18n';

// Manual da plataforma (menu da conta, 2026-12-30). Cada pessoa vê só os capítulos do que pode fazer.
const say = (pair) => pair[getLocale() === 'en' ? 1 : 0];

// [[Nome]] = um nome que está no ecrã, na língua da pessoa (sem a seta dos botões, que aqui sairia como emoji)
const Text = ({ of }) => say(of).split(/\[\[(.+?)\]\]/).map((part, i) => (i % 2 ? <b key={i}>{t(part).replace(' ▶', '')}</b> : part));

export default function Manual() {
    const { can, auth } = usePage().props;
    const groups = manualFor(can, auth?.role, auth?.worksOnly);
    const [current, setCurrent] = useState(groups[0].chapters[0].id);
    const index = useRef(null);

    // O índice acompanha a leitura: o capítulo atual é o último que já passou por baixo da barra
    useEffect(() => {
        const all = [...document.querySelectorAll('.mn-ch')];
        const read = () => {
            const end = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
            const el = end ? all.at(-1) : all.filter((c) => c.getBoundingClientRect().top <= 140).at(-1) ?? all[0];
            if (el) setCurrent(el.id);
        };
        read();
        window.addEventListener('scroll', read, { passive: true });
        return () => window.removeEventListener('scroll', read);
    }, []);

    useEffect(() => {
        const box = index.current, on = box?.querySelector('[aria-current]');
        if (!on || box.scrollHeight <= box.clientHeight) return;
        const [b, a] = [box.getBoundingClientRect(), on.getBoundingClientRect()];
        if (a.top < b.top || a.bottom > b.bottom) box.scrollTop += a.top - b.top - box.clientHeight / 2;
    }, [current]);

    const links = groups.map((g) => (
        <div key={g.key}>
            <span className="pn-lab">{say(g.title)}</span>
            {g.chapters.map((c) => (
                <a key={c.id} href={`#${c.id}`} aria-current={current === c.id ? 'true' : undefined} onClick={(e) => { const d = e.currentTarget.closest('details'); if (d) d.open = false; }}>{say(c.title)}</a>
            ))}
        </div>
    ));

    return (
        <StudentLayout>
            <Head title={t('Manual da plataforma')} />
            <div className="mn-page">
                <nav ref={index} className="mn-index" aria-label={t('Índice do manual')}>{links}</nav>
                <div className="mn-body">
                    <h1 className="pn-title">{t('Manual da plataforma')}</h1>
                    <p className="mn-lead">{t('Como fazer cada coisa, passo a passo. Mostra só o que a tua conta pode usar.')}</p>
                    <details className="mn-index mn-index-sm"><summary>{t('Índice do manual')}</summary>{links}</details>
                    {groups.map((g) => (
                        <section key={g.key} aria-labelledby={`g-${g.key}`}>
                            <h2 id={`g-${g.key}`} className="pn-lab mn-group">{say(g.title)}</h2>
                            {g.chapters.map((c) => <Chapter key={c.id} c={c} />)}
                        </section>
                    ))}
                </div>
            </div>
        </StudentLayout>
    );
}

function Chapter({ c }) {
    return (
        <article id={c.id} className="mn-ch">
            <h3>{say(c.title)}</h3>
            {c.intro && <p><Text of={c.intro} /></p>}
            {c.steps && <ol>{c.steps.map((s, i) => <li key={i}><Text of={s} /></li>)}</ol>}
            {c.points && <ul>{c.points.map((s, i) => <li key={i}><Text of={s} /></li>)}</ul>}
            {c.note && <p className="mn-note"><Text of={c.note} /></p>}
            {c.link && <Link href={c.link.href} className="ui-btn ui-btn-sm ui-btn-soft">{say(c.link.label)}</Link>}
        </article>
    );
}
