import { Link, router } from '@inertiajs/react';
import { useCallback, useEffect, useState } from 'react';
import { Chip, Drawer, Toast, btnClass } from '@/Components/ui';
import { IconCheck } from '@/Components/Panels/icons';

import { t } from '@/i18n';

const STATES = {
    fail: ['bad', 'Não passou'],
    stop: ['warn', 'Parado'],
    zero: ['warn', 'Ainda não começou'],
    wait: ['warn', 'Falta a presença'],
    done: ['ok', 'Concluído'],
    expired: ['mut', 'Sem acesso'],
    going: ['mut', 'Em curso'],
};
export function LearnerState({ state }) {
    const [tone, label] = STATES[state] ?? STATES.going;
    return <Chip tone={tone}>{t(label)}</Chip>;
}

/** Confirma ou retira a presença na aula presencial; devolve a linha do aluno atualizada. */
export const saveAttendance = (course, student, attended) =>
    window.axios.post(`/formador/cursos/${course}/alunos/${student}/presenca`, { attended }).then((r) => r.data.student);

export function AttendanceBox({ student, disabled, onChange, long = false }) {
    const label = student.attended ? (long ? t('Esteve na aula presencial') : t('Esteve presente')) : (long ? t('Confirmar presença na aula presencial') : t('Por confirmar'));
    return (
        <label className={`ln-att ${disabled ? 'opacity-50' : ''}`} title={student.attended ? t('Confirmado a :date', { date: student.attended }) : undefined}>
            <input type="checkbox" className="ui-check" checked={!!student.attended} disabled={disabled} onChange={(e) => onChange(e.target.checked)} aria-label={long ? undefined : t('Presença de :name na aula presencial', { name: student.name })} />
            {label}
        </label>
    );
}

// Porque é que o aluno precisa de ajuda
function reason(s) {
    if (s.state === 'fail') {
        const left = s.failed.left;
        return [t('Não passou: :title', { title: s.failed.title }), left === 0 ? t('Já usou todas as tentativas.') : left === 1 ? t('Ainda pode tentar 1 vez.') : t('Ainda pode tentar :n vezes.', { n: left })];
    }
    if (s.state === 'stop') return [t('Parado'), t('Sem atividade há :n dias.', { n: s.days })];
    if (s.state === 'zero') return [t('Ainda não começou'), t('Tem o curso há :n dias.', { n: s.days })];
    if (s.state === 'expired') return [t('Sem acesso'), t('O acesso ao curso terminou.')];
    return null;
}

/**
 * Ficha do aluno num curso (lote 11): progresso, notas com as tentativas, vídeo visto e o que falta para o certificado.
 * Abre na lista de alunos e nas Avaliações (mark = o teste a destacar). onChange recebe a linha quando a presença muda.
 */
export default function LearnerSheet({ course, student, name, mark, onClose, onChange }) {
    const [data, setData] = useState(null);
    const [error, setError] = useState(null);
    const [busy, setBusy] = useState(false);
    const [writing, setWriting] = useState(false);
    const [body, setBody] = useState('');
    const [toast, setToast] = useState(null);
    const close = useCallback(onClose, [onClose]);
    const url = `/formador/cursos/${course}/alunos/${student}`;

    const load = useCallback(() => window.axios.get(url).then((r) => setData(r.data)), [url]);
    useEffect(() => {
        load().catch(() => setError(t('Não foi possível abrir a ficha do aluno. Tenta outra vez.')));
    }, [load]);
    useEffect(() => {
        if (!toast) return undefined;
        const tx = setTimeout(() => setToast(null), 3000);
        return () => clearTimeout(tx);
    }, [toast]);

    const attend = async (attended) => {
        setBusy(true);
        setError(null);
        try {
            onChange?.(await saveAttendance(course, student, attended));
            await load();
            setToast(attended ? t('Presença confirmada.') : t('Presença retirada.'));
        } catch {
            setError(t('Não foi possível guardar a presença de :name.', { name }));
        } finally {
            setBusy(false);
        }
    };
    const send = (e) => {
        e.preventDefault();
        if (!body.trim() || busy) return;
        setBusy(true);
        setError(null);
        router.post('/plataforma/mensagens', { course_id: data.course.id, student_id: data.student.id, body }, {
            preserveScroll: true,
            preserveState: true,
            onSuccess: () => {
                setBody('');
                setWriting(false);
                setToast(t('Mensagem enviada.'));
                load().catch(() => {});
            },
            onError: (errors) => setError(errors.body ?? t('Não foi possível enviar a mensagem. Tenta outra vez.')),
            onFinish: () => setBusy(false),
        });
    };

    const s = data?.student;
    const why = s && reason(s);
    const first = name.split(' ')[0];

    return (
        <>
            <Drawer
                title={name}
                sub={data && [data.course.title, s.company ?? t('Particular')].join(' · ')}
                onClose={close}
                width="w-[min(620px,100%)]"
                footer={data?.canWrite && (writing ? (
                    <form onSubmit={send} className="flex w-full flex-wrap items-center gap-2.5">
                        <textarea className="ui-input" rows={3} maxLength={3000} autoFocus value={body} onChange={(e) => setBody(e.target.value)} aria-label={t('Mensagem para :name', { name })} placeholder={t('Mensagem para :name', { name: first })} />
                        <button type="submit" className="ui-btn" disabled={busy || !body.trim()}>{busy ? t('A enviar…') : t('Enviar')}</button>
                        <button type="button" className={btnClass('soft')} onClick={() => setWriting(false)}>{t('Cancelar')}</button>
                    </form>
                ) : (
                    <>
                        <button type="button" className="ui-btn" onClick={() => setWriting(true)}>{t('Escrever ao aluno')}</button>
                        {data.thread && <Link href={`/dashboard?conversa=${data.thread}`} className={btnClass('soft')}>{t('Ver a conversa')}</Link>}
                    </>
                ))}
            >
                {error && <p role="alert" className="text-[14px] text-live-ink">{error}</p>}
                {!data && !error && <p className="text-muted">{t('A carregar…')}</p>}
                {data && (
                    <>
                        {why && <p className="text-[15px]"><b className={`block ${s.help ? 'text-live-ink' : ''}`}>{why[0]}</b>{why[1]}</p>}
                        <dl className="ln-stats">
                            {[
                                [t('Progresso'), `${s.progress}%`],
                                [t('Nota dos testes'), s.score === null ? '—' : `${s.score}%`],
                                [t('Vídeo visto'), data.video === null ? '—' : `${data.video}%`],
                                [t('Última atividade'), s.last ?? '—'],
                            ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
                        </dl>
                        <section className="ui-box">
                            <div className="ui-box-h"><h3 className="pn-lab">{t('Atividades')}</h3></div>
                            {data.modules.map((m, i) => (
                                <div key={i}>
                                    <h4 className="ln-mod">{t('Módulo :n', { n: i + 1 })}{m.title && ` · ${m.title}`}</h4>
                                    <ul>{m.items.map((a) => <Activity key={a.id} a={a} mark={mark} />)}</ul>
                                </div>
                            ))}
                            {data.final && (
                                <ul><Activity a={{ title: t('Avaliação final'), done: data.final.passed, test: data.final, video: null }} mark={mark} /></ul>
                            )}
                        </section>
                        {data.course.attendance && <AttendanceBox long student={s} disabled={busy} onChange={attend} />}
                        <p className="text-[13px] text-muted">
                            {data.certificate && (data.certificate.issued
                                ? t('O certificado já foi emitido.')
                                : data.certificate.missing.length
                                    ? t('Para o certificado falta: :items.', { items: data.certificate.missing.join('; ') })
                                    : t('Já cumpre o que é preciso para o certificado.'))}
                            {data.avatarScore && <> {t('A nota da avaliação com o avatar não aparece aqui: fica na plataforma dos avatares.')}</>}
                        </p>
                    </>
                )}
            </Drawer>
            <Toast message={toast} />
        </>
    );
}

function Activity({ a, mark }) {
    const tried = a.test?.scores.length ?? 0;
    const failed = tried > 0 && !a.test.passed;
    return (
        <li className={`ln-act ${a.test && String(a.test.id) === String(mark) ? 'ln-mark' : ''}`}>
            <i className={a.done ? 'is-on' : failed ? 'is-bad' : ''}>{a.done && <IconCheck />}<span className="sr-only">{a.done ? t('Feito') : failed ? t('Não passou') : t('Por fazer')}</span></i>
            <span>{a.title}</span>
            <span className="ln-val">
                {a.video !== null && (a.opened ? <>{a.video}% <small>{t('do vídeo')}</small></> : <small>{t('Por ver')}</small>)}
                {a.test && (tried
                    ? <>{a.test.best}% <small>{tried === 1 ? t('1 tentativa') : t('tentativas: :list', { list: a.test.scores.map((x) => `${x}%`).join(', ') })}</small></>
                    : <small>{t('Por fazer')}</small>)}
                {a.video === null && !a.test && <small>{a.done ? t('Feito') : t('Por fazer')}</small>}
            </span>
        </li>
    );
}
