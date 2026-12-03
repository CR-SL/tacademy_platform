import { useEffect } from 'react';
import { t } from '@/i18n';
import { AlexBuy, AlexCallView, AlexStart } from './AlexCall';
import { dismissAlex, dock, endAlex, isActive, startAlex, useAlexCall } from './alexStore';

/** Começa a avaliação final com o Alex (termina antes a conversa que estiver aberta). */
export async function startEvaluationCall(lesson, place = 'avaliacao') {
    await endAlex();
    dismissAlex();
    startAlex({ place, lesson }); // 'avaliacao' (final do curso) ou 'teste' (teste com avatar de um módulo)
}

/** Termina a avaliação final e limpa a conversa. */
export async function endEvaluationCall() {
    await endAlex();
    dismissAlex();
}

// A avaliação final no painel do avatar: a conversa fica sempre aqui (nunca na janela flutuante)
export function AlexEvaluationPanel({ onClose }) {
    useEffect(() => {
        dock(true);
        return () => dock(false);
    }, []);
    return (
        <div className="ax-docked">
            <AlexCallView onClose={onClose} />
        </div>
    );
}

// O Alex dentro do painel do avatar da aula. Com o painel aberto, a conversa fica aqui;
// ao fechar o painel ou mudar de página, passa para a janela flutuante e não cai.
export default function AlexLessonPanel({ alex, open, onStart }) {
    const s = useAlexCall();
    const inCall = s.status !== 'idle';

    useEffect(() => {
        if (!open || !inCall) return undefined;
        dock(true);
        return () => dock(false);
    }, [open, inCall]);

    // O vídeo da aula fica em pausa enquanto o aluno fala com o Alex
    useEffect(() => { if (isActive(s)) onStart?.(); }, [s.status]); // eslint-disable-line react-hooks/exhaustive-deps

    if (inCall) {
        return (
            <div className="ax-docked">
                <AlexCallView onClose={dismissAlex} />
            </div>
        );
    }
    return (
        <div className="ax-intro">
            <img src="/images/alex.png" alt={t('Alex, o tutor do curso, numa oficina')} />
            <div>
                <AlexStart alex={alex} />
            </div>
        </div>
    );
}

/**
 * Teste com avatar ou roleplay de uma atividade (fase 2, 2026-11-27), na caixa do avatar da aula: primeiro a
 * apresentação (situação, papel do avatar, duração) e o botão para começar; depois a conversa fica aqui.
 * place: 'teste' | 'roleplay'. (Sem avatar por link desde 2026-11-27.)
 */
// Teste com avatar: a lista dos testes e da avaliação final (a mesma do botão Avaliação); escolhido, abre a página amarela (onPick)
export function AlexActivityPanel({ place, lesson, minutes, canStart, onStart, alex = null, tests = [], final = null, onPick = null }) {
    const s = useAlexCall();
    // O roleplay gasta os minutos incluídos no curso; acabados, 1 crédito (o teste com avatar não gasta)
    const left = s.left ?? alex?.left ?? 0;
    const credits = s.credits ?? alex?.credits ?? 0;
    const metered = place === 'roleplay' && !!alex;
    const mine = s.place === place && s.status !== 'idle';

    useEffect(() => {
        if (!mine) return undefined;
        dock(true);
        return () => dock(false);
    }, [mine]);
    useEffect(() => { if (mine && isActive(s)) onStart?.(); }, [s.status]); // eslint-disable-line react-hooks/exhaustive-deps

    if (mine) {
        return (
            <div className="ax-docked">
                <AlexCallView onClose={dismissAlex} />
            </div>
        );
    }
    const start = async () => {
        await endAlex();
        dismissAlex();
        startAlex({ place, lesson: lesson.ulid });
    };
    if (place === 'teste') {
        const list = tests.length ? tests : [{ ulid: lesson.ulid, title: lesson.title, module: null, minutes: lesson.minutes, done: lesson.done }];
        return <AvatarTestPicker tests={list} current={lesson.ulid} final={final} onPick={onPick} />;
    }
    return (
        <div className="ax-activity">
            <div className="ax-activity-in">
                <small>{t('Roleplay')}</small>
                <h2>{lesson.title}</h2>
                <div className="ax-facts">
                    {minutes > 0 && <span>{t(':n min', { n: minutes })}</span>}
                    <span>{lesson.graded ? t('Com nota') : t('Sem nota')}</span>
                    {lesson.done && <span className="ok">{t('✓ Feito')}</span>}
                </div>
                {lesson.role && <p className="ax-brief"><b>{t('O avatar faz de')}</b>{lesson.role}</p>}
                {lesson.body && <p className="ax-brief"><b>{t('A situação')}</b>{lesson.body}</p>}
                {canStart && metered && left <= 0 && credits <= 0 ? (
                    <AlexBuy alex={alex} lead={t('Já usaste os :n minutos de avatar incluídos no curso. Compra créditos para fazer o roleplay.', { n: alex.included ?? 30 })} />
                ) : canStart ? (
                    <>
                        <button type="button" className="ui-btn ui-btn-accent" onClick={start} disabled={isActive(s)}>
                            {t('Começar o roleplay')}
                        </button>
                        {metered && (
                            <p className="ax-hint">{left > 0
                                ? t('Gasta os minutos de avatar do curso: ainda tens :n de :total.', { n: left, total: alex.included ?? 30 })
                                : t('Já usaste os minutos incluídos no curso. Este roleplay gasta 1 crédito (tens :n).', { n: credits })}</p>
                        )}
                    </>
                ) : (
                    <p className="ax-hint">{t('O avatar desta atividade ainda não está disponível. Fala com o formador do curso.')}</p>
                )}
            </div>
        </div>
    );
}

/**
 * Lista das avaliações (opção C «Percurso», 2026-12-03): na caixa do avatar, pelo botão Avaliação ou na aula de um teste.
 * Os testes com avatar numa linha do tempo; o de agora vem aberto (como funciona e o botão); no fim, a avaliação final
 * num bilhete com as regras (perguntas, nota mínima, tentativas) ou a nota. Escolher abre a página amarela
 * (a avaliação final com perguntas abre no Material).
 * current: o teste desta aula ou o próximo por fazer. final: ver finalPick em Lesson.jsx, ou null.
 */
export function AvatarTestPicker({ tests, current = null, final = null, onPick }) {
    const doneCount = tests.filter((x) => x.done).length + (final?.done ? 1 : 0);
    const total = tests.length + (final ? 1 : 0);
    const pickTest = (x) => onPick({ place: 'teste', ulid: x.ulid, title: x.module ? `${x.module} · ${x.title}` : x.title, minutes: x.minutes });

    return (
        <div className="ax-tests">
            <div className="ax-path-in">
                <header>
                    <small className="ax-tag">{t('Avaliação')}</small>
                    <h2>{t('O teu percurso')}</h2>
                    <p>{tests.length > 1
                        ? t(':n de :total feitos · podes fazer os testes pela ordem que quiseres', { n: doneCount, total })
                        : t(':n de :total feitos', { n: doneCount, total })}</p>
                </header>
                <ol className="ax-path">
                    {tests.map((x, i) => {
                        const [eyebrow, name] = splitModule(x, i);
                        if (x.ulid === current) {
                            return (
                                <li key={x.ulid} className={`ax-step cur ${x.done ? 'done' : ''}`} aria-current="step">
                                    <span className="ax-node" aria-hidden="true">{i + 1}</span>
                                    <div className="ax-open">
                                        <div>
                                            <small>{t(':module · agora', { module: eyebrow })}</small>
                                            <h3>{name}</h3>
                                        </div>
                                        <ol className="ax-how" aria-label={t('Como funciona')}>
                                            <li>{t('O avatar apresenta casos práticos, um de cada vez.')}</li>
                                            <li>{t('Respondes a falar, como farias com um cliente (também podes escrever).')}</li>
                                            <li>{t('O teste fica feito quando terminas a conversa.')}</li>
                                        </ol>
                                        <div className="ax-act">
                                            <span>{x.done ? t('Já fizeste este teste · :n min', { n: x.minutes }) : t(':n min · não gasta os teus minutos', { n: x.minutes })}</span>
                                            <button type="button" className="ui-btn ui-btn-accent" onClick={() => pickTest(x)}>
                                                {x.done ? t('Fazer outra vez') : t('Começar o teste →')}
                                            </button>
                                        </div>
                                    </div>
                                </li>
                            );
                        }
                        return (
                            <li key={x.ulid} className={`ax-step ${x.done ? 'done' : ''}`}>
                                <span className="ax-node" aria-hidden="true">{x.done ? '✓' : i + 1}</span>
                                <button type="button" className="ax-row" onClick={() => pickTest(x)}>
                                    <span><small>{eyebrow}</small>{name}</span>
                                    <span className="st">{x.done ? <><b>{t('Feito')}</b> · {t('repetir')}</> : t(':n min', { n: x.minutes })}</span>
                                </button>
                            </li>
                        );
                    })}
                    {final && <FinalTicket final={final} onPick={onPick} />}
                </ol>
            </div>
        </div>
    );
}

// «Módulo 1 · Fundamentos…» → ['Módulo 1', 'Fundamentos…']; sem módulo, «Teste n» e o título do teste
function splitModule(x, i) {
    const m = x.module ?? '';
    const at = m.indexOf(' · ');
    if (at > 0) return [m.slice(0, at), m.slice(at + 3)];
    return m ? [t('Teste :n', { n: i + 1 }), m] : [t('Teste :n', { n: i + 1 }), x.title];
}

/** A avaliação final do curso, em bilhete: à esquerda o que é e o botão; à direita a nota mínima (ou a nota) e as tentativas. */
function FinalTicket({ final, onPick }) {
    const q = final.kind === 'questions';
    const out = q && !final.done && final.used >= final.max; // sem tentativas
    const label = final.done || out ? t('Ver resultado') : q ? t('Fazer a avaliação →') : t('Começar a avaliação →');
    return (
        <li className={`ax-step fin ${final.done ? 'done' : ''}`}>
            <span className="ax-node" aria-hidden="true">★</span>
            <div className="ax-ticket">
                <div>
                    <small>{t('No fim do curso')}</small>
                    <h3>{t('Avaliação final do curso')}</h3>
                    <p>{q
                        ? t(':n perguntas. Conta para a nota final do curso.', { n: final.questions })
                        : t(':n minutos com o avatar, com casos práticos. Conta para a nota final do curso.', { n: final.minutes })}</p>
                    <button type="button" className={`ui-btn ${final.done || out ? 'ax-ghost' : 'ui-btn-accent'}`} onClick={() => onPick({ place: q ? 'perguntas' : 'avaliacao' })}>{label}</button>
                </div>
                <div className="ax-score">
                    {q && final.done ? (
                        <><strong>{final.score}%</strong><small>{t('A tua nota · aprovado')}</small></>
                    ) : !q && final.done ? (
                        <><strong>✓</strong><small>{t('Avaliação feita')}</small></>
                    ) : (
                        <><strong>{final.pass}%</strong><small>{t('nota mínima')}</small></>
                    )}
                    {q && (
                        <>
                            <span className="ax-tries" aria-hidden="true">
                                {Array.from({ length: final.max }, (_, i) => <i key={i} className={i < final.used ? 'used' : ''} />)}
                            </span>
                            <small>{t('Restam :n de :max tentativas', { n: Math.max(0, final.max - final.used), max: final.max })}</small>
                        </>
                    )}
                </div>
            </div>
        </li>
    );
}
