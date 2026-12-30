import { Link, router } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';

import { t } from '@/i18n';
import '../../../css/quiz.css';

const LETTERS = 'ABCDEFGH';
const pct = (v) => (v == null ? '' : `${String(Math.round(v * 10) / 10).replace('.', ',')}%`);

/**
 * Perguntas de um teste, da avaliação final ou de um exercício (opção C «Exame», 2026-12-03).
 * Com nota: capa com as regras → uma pergunta de cada vez (teclas 1–4 e Enter) → rever → entregar → resultado.
 * Exercício (quiz.graded = false): sem capa; no fim vê logo as respostas certas e pode repetir.
 * Até quiz.max tentativas; as respostas certas só aparecem quando o teste fica fechado (passou ou esgotou as tentativas).
 * postUrl: a avaliação final entrega noutro endereço. final: textos da avaliação final. onExit: botão para sair.
 */
export default function QuizRunner({ lessonUlid, quiz, canSave, postUrl = null, title = null, final = false, onExit = null }) {
    const graded = quiz.graded !== false;
    const qs = quiz.questions;
    const last = quiz.attempts[quiz.attempts.length - 1];
    const used = quiz.attempts.length;
    const left = quiz.max - used;
    const best = used ? Math.max(...quiz.attempts.map((a) => a.score)) : null;

    // capa | pergunta | rever | resultado
    const [view, setView] = useState(last ? 'result' : graded ? 'cover' : 'question');
    const [at, setAt] = useState(0);
    const [answers, setAnswers] = useState({});
    const [busy, setBusy] = useState(false);
    const box = useRef(null);
    const missing = qs.filter((q) => answers[q.id] == null).length;

    const first = useRef(true);
    const top = () => {
        if (first.current) { first.current = false; return; } // ao abrir não mexe
        const el = box.current;
        if (!el) return;
        // Depois do material da aula, sobe até ao início do teste; sozinho na caixa, ao topo
        if (el.closest('.al-card')) el.scrollIntoView({ block: 'start' });
        else el.closest('.al-m-scroll')?.scrollTo({ top: 0 });
    };
    const go = (v, i = at) => { setView(v); setAt(i); };
    // Cada ecrã novo (pergunta, rever, resultado) começa no topo da caixa
    useEffect(() => { top(); }, [view, at, used]); // eslint-disable-line react-hooks/exhaustive-deps
    const choose = (q, o) => setAnswers((a) => ({ ...a, [q.id]: o.id }));
    const next = () => (at < qs.length - 1 ? go('question', at + 1) : go('review'));

    const submit = () => {
        setBusy(true);
        router.post(postUrl ?? `/plataforma/aulas/${lessonUlid}/quiz`, { answers }, {
            preserveScroll: true,
            onSuccess: () => { setAnswers({}); go('result', 0); },
            onFinish: () => setBusy(false),
        });
    };

    // Teclas 1–4 para responder e Enter para seguir (não quando o aluno escreve nas notas)
    useEffect(() => {
        if (view !== 'question') return undefined;
        const onKey = (e) => {
            if (e.target.closest?.('input:not([type="radio"]), textarea, select, [contenteditable="true"]') || e.metaKey || e.ctrlKey || e.altKey) return;
            const q = qs[at];
            const n = Number(e.key);
            if (n >= 1 && n <= q.options.length) { choose(q, q.options[n - 1]); e.preventDefault(); }
            if (e.key === 'Enter' && answers[q.id] != null && !e.target.closest?.('button, a')) { next(); e.preventDefault(); }
        };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }); // eslint-disable-line react-hooks/exhaustive-deps

    const kind = final ? t('Avaliação final do curso') : graded ? t('Teste') : t('Exercício');
    const equal = qs.length > 0 && qs.every((q) => q.value === qs[0].value);

    // ---------- Capa: as regras e a nota mínima ----------
    if (view === 'cover') {
        return (
            <div ref={box} className="qz">
                {onExit && <div className="qz-top"><button type="button" className="qz-back" onClick={onExit}>← {t('Voltar à aula')}</button></div>}
                <div className="qz-cover">
                    <div>
                        <small>{kind}</small>
                        <h2>{final ? t('Pronto para a avaliação final?') : t('Pronto para o teste?')}</h2>
                        {title && <p className="qz-sub">{title}</p>}
                        <ul>
                            <li>{t(':n perguntas, uma de cada vez.', { n: qs.length })}</li>
                            <li>{equal
                                ? t('Cada pergunta vale :v. Precisas de :p% para passar.', { v: pct(qs[0]?.value), p: quiz.passing })
                                : t('As perguntas valem pesos diferentes. Precisas de :p% para passar.', { p: quiz.passing })}</li>
                            <li>{t('Sem limite de tempo. Podes voltar atrás antes de entregar.')}</li>
                            <li>{t('Depois de entregar, as respostas ficam registadas.')}</li>
                        </ul>
                        <button type="button" className="ui-btn ui-btn-accent" onClick={() => go('question', 0)}>
                            {final ? t('Começar a avaliação →') : t('Começar o teste →')}
                        </button>
                        {!canSave && <p className="qz-note">{t('Pré-visualização: as respostas não são entregues.')}</p>}
                    </div>
                    <div className="qz-side">
                        <strong>{quiz.passing}%</strong>
                        <small>{t('nota mínima')}</small>
                        <Tries used={used} max={quiz.max} />
                        <small>{t('Restam :n de :max tentativas', { n: left, max: quiz.max })}</small>
                        {best != null && <small className="qz-best">{t('Melhor nota: :b%', { b: best })}</small>}
                    </div>
                </div>
            </div>
        );
    }

    // ---------- Rever antes de entregar ----------
    if (view === 'review') {
        return (
            <div ref={box} className="qz">
                <div className="qz-q">
                    <small className="qz-eyebrow">{kind}</small>
                    <h2 className="qz-text">{t('Rever antes de entregar')}</h2>
                    <p className="qz-note">{missing
                        ? (missing === 1 ? t('Falta 1 pergunta. Toca no número para responder.') : t('Faltam :n perguntas. Toca num número para responder.', { n: missing }))
                        : graded ? t('Respondeste a todas. Depois de entregar não podes mudar as respostas.') : t('Respondeste a todas. Ao entregar vês logo as respostas certas.')}</p>
                    <div className="qz-grid">
                        {qs.map((q, i) => (
                            <button key={q.id} type="button" className={answers[q.id] == null ? 'miss' : ''} onClick={() => go('question', i)}
                                aria-label={answers[q.id] == null ? t('Pergunta :n, por responder', { n: i + 1 }) : t('Pergunta :n, respondida', { n: i + 1 })}>{i + 1}</button>
                        ))}
                    </div>
                    <div className="qz-nav">
                        <button type="button" className="ui-btn ui-btn-line" onClick={() => go('question', qs.length - 1)}>← {t('Voltar')}</button>
                        {canSave
                            ? <button type="button" className="ui-btn ui-btn-accent" disabled={missing > 0 || busy} onClick={submit}>{busy ? t('A entregar…') : t('Entregar respostas')}</button>
                            : <span className="qz-note">{t('Pré-visualização: as respostas não são entregues.')}</span>}
                    </div>
                </div>
            </div>
        );
    }

    // ---------- Uma pergunta de cada vez ----------
    if (view === 'question') {
        const q = qs[at];
        return (
            <div ref={box} className="qz">
                <div className="qz-q">
                    <div className="qz-bar">
                        {onExit && <button type="button" className="qz-back" onClick={onExit}>{t('Sair')}</button>}
                        <span className="qz-dots" aria-hidden="true">
                            {qs.map((x, i) => <i key={x.id} className={i === at ? 'now' : answers[x.id] != null ? 'ans' : ''} />)}
                        </span>
                        <span className="qz-count">{at + 1}/{qs.length}</span>
                    </div>
                    <fieldset>
                        <legend>
                            <small className="qz-eyebrow">{graded && q.value != null ? t('Pergunta :n · vale :v', { n: at + 1, v: pct(q.value) }) : t('Pergunta :n', { n: at + 1 })}</small>
                            <span className="qz-text">{q.question}</span>
                        </legend>
                        <div className="qz-opts">
                            {q.options.map((o, i) => (
                                <label key={o.id} className={`qz-opt ${answers[q.id] === o.id ? 'sel' : ''}`}>
                                    <input type="radio" className="sr-only" name={`q${q.id}`} checked={answers[q.id] === o.id} onChange={() => choose(q, o)} />
                                    <span className="k" aria-hidden="true">{LETTERS[i]}</span>
                                    <span>{o.text}</span>
                                </label>
                            ))}
                        </div>
                    </fieldset>
                    <div className="qz-nav">
                        <span className="qz-keys">{t('Teclas')} <kbd>1</kbd>–<kbd>{Math.min(9, q.options.length)}</kbd> {t('para responder,')} <kbd>Enter</kbd> {t('para seguir')}</span>
                        <span className="qz-btns">
                            <button type="button" className="ui-btn ui-btn-line" disabled={at === 0} onClick={() => go('question', at - 1)} aria-label={t('Pergunta anterior')}>←</button>
                            {at < qs.length - 1
                                ? <button type="button" className="ui-btn" onClick={next}>{t('Seguinte →')}</button>
                                : <button type="button" className="ui-btn ui-btn-accent" onClick={() => go('review')}>{t('Rever e entregar')}</button>}
                        </span>
                    </div>
                </div>
            </div>
        );
    }

    // ---------- Resultado ----------
    const right = qs.filter((q) => last.results?.[q.id]).length;
    const passed = last.passed;
    const reveal = qs.some((q) => q.correct != null);
    const canRetry = canSave && (!graded || (!quiz.passed && left > 0));
    const review = quiz.review ?? []; // aulas das perguntas que errou, escolhidas pelo formador
    const retry = () => { setAnswers({}); go('question', 0); };
    return (
        <div ref={box} className="qz">
            <div className="qz-res">
                {graded ? (
                    <div className={`qz-win ${passed ? 'pass' : 'fail'}`}>
                        <div>
                            <small>{kind}</small>
                            <h2>{passed ? (final ? t('Passaste na avaliação final!') : t('Passaste no teste!')) : t('Ainda não chegaste à nota mínima')}</h2>
                            <p>
                                {t('Acertaste :n de :total perguntas. Tentativa :used de :max.', { n: right, total: qs.length, used, max: quiz.max })}{' '}
                                {passed ? (final ? '' : t('A aula ficou concluída.'))
                                    : left > 0 ? t('Precisas de :p% e tens mais :left tentativa:v2.', { p: quiz.passing, left, v2: left > 1 ? 's' : '' })
                                    : t('Já usaste todas as tentativas. Fala com o formador.')}
                            </p>
                            <div className="qz-row">
                                {canRetry && <button type="button" className="ui-btn ui-btn-accent" onClick={retry}>{t('Tentar outra vez')}</button>}
                                {onExit && <button type="button" className="ui-btn qz-ghost" onClick={onExit}>{t('Voltar à aula')}</button>}
                            </div>
                        </div>
                        <strong className="qz-big">{last.score}%</strong>
                    </div>
                ) : (
                    <div className="qz-win pass">
                        <div>
                            <small>{kind}</small>
                            <h2>{t('Exercício feito')}</h2>
                            <p>{t('Acertaste :n de :total perguntas. Vê abaixo as respostas certas.', { n: right, total: qs.length })}</p>
                            <div className="qz-row">
                                {canRetry && <button type="button" className="ui-btn ui-btn-accent" onClick={retry}>{t('Fazer outra vez')}</button>}
                            </div>
                        </div>
                        <strong className="qz-big">{right}/{qs.length}</strong>
                    </div>
                )}
                {/* Lote 13 (2026-12-30): entre tentativas só vê que aulas rever; as respostas e as explicações vêm no fim */}
                {review.length > 0 && (
                    <div className="qz-review">
                        <h3>{canRetry && graded ? t('Antes de tentares outra vez, revê') : t('Para rever')}</h3>
                        <ul>
                            {review.map((l) => <li key={l.url}><span>{l.n} · {l.title}</span><Link href={l.url} aria-label={t('Abrir a aula :title', { title: l.title })}>{t('Abrir a aula')}</Link></li>)}
                        </ul>
                    </div>
                )}
                <ol className="qz-marks">
                    {qs.map((q, i) => {
                        const ok = !!last.results?.[q.id];
                        const mine = q.options.findIndex((o) => o.id === Number(last.answers?.[q.id]));
                        const good = q.options.findIndex((o) => o.id === q.correct);
                        return (
                            <li key={q.id} className={ok ? '' : 'no'}>
                                <span className="ic" aria-hidden="true">{ok ? '✓' : '✗'}</span>
                                <span>
                                    {i + 1}. {q.question}
                                    <small>
                                        <span className="sr-only">{ok ? t('Certa') : t('Errada')}. </span>
                                        {ok ? t('Certa') : [
                                            reveal && mine >= 0 && t('A tua: :l', { l: LETTERS[mine] }),
                                            good >= 0 && t('Certa: :l — :text', { l: LETTERS[good], text: q.options[good].text }),
                                        ].filter(Boolean).join(' · ') || t('Errada')}
                                    </small>
                                    {q.explanation && <span className="qz-why">{q.explanation}</span>}
                                </span>
                                {graded && q.value != null && <span className="v">{ok ? pct(q.value) : '0%'}</span>}
                            </li>
                        );
                    })}
                </ol>
                {graded && (
                    <p className="qz-note">
                        {t('As respostas e a nota ficam registadas e não podem ser alteradas.')}
                        {!reveal && !quiz.passed && left > 0 && t(' As respostas certas e as explicações aparecem quando passares ou esgotares as tentativas.')}
                    </p>
                )}
            </div>
        </div>
    );
}

function Tries({ used, max }) {
    return (
        <span className="qz-tries" aria-hidden="true">
            {Array.from({ length: max }, (_, i) => <i key={i} className={i < used ? 'used' : ''} />)}
        </span>
    );
}
