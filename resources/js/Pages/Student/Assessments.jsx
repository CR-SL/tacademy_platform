import { Head, Link } from '@inertiajs/react';
import { useState } from 'react';
import StudentLayout from '@/Layouts/StudentLayout';
import PanelBoard, { EmptyPanel, PanelsMenu } from '@/Components/Panels/PanelBoard';
import usePanelBoard from '@/Components/Panels/usePanelBoard';

import { t } from '@/i18n';

function Detail({ r }) {
    return (
        <div className="pn-detail">
            <span className="pn-lab">{r.final ? t('Avaliação final ·') : t('Teste ·')}{' '}{r.course} · {r.date}</span>
            <h3 className="pn-disp">{r.title}</h3>
            <div className="pn-score pn-disp">{r.score}%</div>
            <p>
                {r.passed ? t('Passaste') : t('Ainda não passaste')}{t(': a nota mínima é :min%. Tentativa :n de :max.', { min: r.minimum, n: r.attempt, max: r.attempts })}
                {r.tries > 1 && <>{' '}{t('A tua melhor nota: :n%.', { n: r.best })}</>}
                {!r.done && <>{' '}{r.left === 0 ? t('Já usaste todas as tentativas.') : r.left === 1 ? t('Tens mais 1 tentativa.') : t('Tens mais :n tentativas.', { n: r.left })}</>}
            </p>
            {r.hasAnswers ? (
                <>
                    <div className="pn-note-b">
                        <span className="pn-lab">{t('Respostas certas')}</span>
                        {t('Acertaste em :right de :total perguntas.', { right: r.right, total: r.total })}
                    </div>
                    <div className="pn-note-b">
                        <span className="pn-lab">{t('A rever')}</span>
                        {r.review.length === 0 ? t('Nada a rever neste teste.') : (
                            <ul className="pn-review">{r.review.map((q) => <li key={q}>{q}</li>)}</ul>
                        )}
                    </div>
                </>
            ) : (
                <div className="pn-note-b">{t('Esta tentativa não tem o detalhe das respostas.')}</div>
            )}
            <div className="pn-acts">
                {r.retryUrl && <Link href={r.retryUrl} className="ui-btn">{r.final ? t('Repetir a avaliação') : t('Repetir o teste')}</Link>}
                <Link href={r.url} className={r.retryUrl ? 'ui-btn ui-btn-soft' : 'ui-btn'}>{t('Rever a aula')}</Link>
                {r.courseId && <Link href={`/dashboard?conversa=${r.courseId}`} className="ui-btn ui-btn-soft">{t('Perguntar ao formador')}</Link>}
            </div>
        </div>
    );
}

/** Teste feito com o avatar: ainda sem nota (vem da plataforma dos avatares). */
function AvatarDetail({ r }) {
    return (
        <div className="pn-detail">
            <span className="pn-lab">{r.final ? t('Avaliação final com avatar ·') : t('Teste com avatar ·')}{' '}{r.course} · {r.date}</span>
            <h3 className="pn-disp">{r.title}</h3>
            <p><b>{t('Sem nota para já')}</b></p>
            <p>{t('A conversa ficou registada. A nota ainda não está disponível na plataforma.')}</p>
            <div className="pn-acts">
                {r.url && <Link href={r.url} className="ui-btn">{t('Rever a aula')}</Link>}
                {r.courseId && <Link href={`/dashboard?conversa=${r.courseId}`} className="ui-btn ui-btn-soft">{t('Perguntar ao formador')}</Link>}
            </div>
        </div>
    );
}

export default function Assessments({ results, savedLayout }) {
    const [selected, setSelected] = useState(() => {
        const wanted = Number(new URLSearchParams(window.location.search).get('teste'));
        return results.some((r) => r.id === wanted) ? wanted : results[0]?.id ?? null;
    });
    const current = results.find((r) => r.id === selected);

    const tries = results.filter((r) => !r.avatar).length;

    const panels = {
        lista: {
            title: t('Avaliações'), x: 0, y: 0, w: 6, h: 18, compact: true,
            summary: `${tries} ${tries === 1 ? t('tentativa') : t('tentativas')}`,
            body: results.length ? results.map((r) => (
                <button key={r.id} type="button" className={`pn-a-row ${r.id === selected ? 'pn-on' : ''}`} onClick={() => setSelected(r.id)}>
                    <span className="pn-lab">{r.avatar ? (r.final ? t('Avaliação final com avatar ·') : t('Teste com avatar ·')) : r.final ? t('Avaliação final ·') : t('Teste ·')}{' '}{r.date}</span>
                    <b>{r.title}</b>
                    <small>{r.course} · {r.avatar ? (r.talks === 1 ? t('1 conversa') : t(':n conversas', { n: r.talks })) : t('Tentativa :n de :max', { n: r.attempt, max: r.attempts })}</small>
                    {r.avatar ? <em className="text-[13px] font-semibold text-muted">{t('Sem nota para já')}</em> : <em className={r.passed ? '' : 'pn-fail'}>{r.score}%</em>}
                </button>
            )) : <p className="pn-empty">{t('Ainda não fizeste nenhum teste.')}</p>,
        },
        detalhe: {
            title: t('Resultado'), x: 6, y: 0, w: 13, h: 18, compact: true, float: 'light',
            body: current ? (current.avatar ? <AvatarDetail r={current} /> : <Detail r={current} />) : <EmptyPanel title={t('Sem resultados')} text={t('Os resultados dos testes aparecem aqui depois de os fazeres.')} href="/plataforma/meus-cursos" cta={t('Ver os meus cursos')} />,
        },
    };
    const board = usePanelBoard({ view: 'avaliacoes', panels, saved: savedLayout });

    return (
        <StudentLayout navTools={<PanelsMenu board={board} />} title={t('Avaliações')}>
            <Head title={t('Avaliações')} />
            <PanelBoard board={board} />
        </StudentLayout>
    );
}
