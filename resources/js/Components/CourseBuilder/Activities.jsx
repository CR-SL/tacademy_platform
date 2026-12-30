// Editores das atividades que não são aulas (fase 2, 2026-11-27): Teste, Exercício e Roleplay,
// e as perguntas com a pontuação automática (100% repartidos por igual) ou com a % de cada uma (opcional).
import { AddLink, Field, IconButton, inputCls, Seg } from './ui';
import Select from '@/Components/ui/Select';
import { newKey } from './model';
import { usePage } from '@inertiajs/react';

import { t } from '@/i18n';

export const blankQuestion = (options = ['', ''], points = 1) => ({ key: newKey(), id: null, question: '', points: Math.max(1, Math.min(100, points)), options: [...options], option_ids: options.map(() => null), correct: 0, explanation: '', review: '' });

export function Hint({ children }) {
    return (
        <p className="mb-2.5 mt-1 flex gap-2 text-[12.5px] text-muted">
            <span aria-hidden="true" className="mt-px grid h-[17px] w-[17px] flex-none place-items-center rounded-full bg-ink font-display text-[12px] font-bold text-on-ink">?</span>
            <span>{children}</span>
        </p>
    );
}

export function PalInput({ id, label, value, onChange, disabled }) {
    const bad = value && !/^[A-Za-z0-9_-]+$/.test(value);
    return (
        <Field label={label} id={id} hint={disabled ? t('Só quem gere o avatar pode mudar este código.') : undefined}>
            <input id={id} className={`${inputCls} font-mono`} value={value} maxLength={64} placeholder="p18d6e1b675e" autoComplete="off" spellCheck={false} disabled={disabled}
                onChange={(e) => onChange(e.target.value.trim())} />
            {bad && <span className="text-[13px] text-live-ink">{t('O código só tem letras, números, - e _.')}</span>}
        </Field>
    );
}

// Quanto vale cada pergunta quando os 100% se repartem por igual
const equalShare = (n) => `${(Math.round((100 / (n || 1)) * 10) / 10).toString().replace('.', ',')}%`;
// Percentagens escolhidas pelo formador (2026-12-07): cada pergunta vale a % que lá está e a soma tem de dar 100
export const pointsSum = (list) => (list ?? []).reduce((s, q) => s + (Number(q.points) || 0), 0);
// Reparte os 100% por igual em números inteiros (as primeiras ficam com o que sobra: 3 perguntas = 34, 33, 33)
const splitEvenly = (qs) => qs.forEach((q, i) => { q.points = Math.floor(100 / qs.length) + (i < 100 % qs.length ? 1 : 0); });

// Perguntas de um teste, exercício ou da avaliação final. set((x) => …) muda o dono (aula ou curso); c: o curso, para
// escolher a aula a rever.
export function QuestionsEditor({ owner, set, c, listKey = 'quiz', weightKey = 'weighted', graded = true, idPrefix }) {
    const list = owner[listKey] ?? [];
    const weighted = graded && !!owner[weightKey];
    const edit = (fn) => set((x) => { x[listKey] = x[listKey] ?? []; fn(x[listKey], x); });
    const sum = pointsSum(list);
    const lessons = c.modules.flatMap((m, mi) => m.lessons.map((l, li) => ({ key: l.key, own: l.key === owner.key, label: `${mi + 1}.${li + 1} · ${l.title.trim() || t('Sem título')}` }))).filter((l) => !l.own);

    return (
        <div className="flex flex-col gap-2">
            {list.map((q, qi) => (
                <div key={q.key ?? qi} className="bg-page p-3.5">
                    <div className="flex items-center gap-2">
                        <input className={inputCls} value={q.question} maxLength={500} placeholder={t('Pergunta :v1', { v1: qi + 1 })} aria-label={t('Pergunta :v1', { v1: qi + 1 })}
                            onChange={(e) => edit((qs) => { qs[qi].question = e.target.value; })} />
                        {weighted ? (
                            <label className="flex flex-none items-center gap-1 font-display text-sm font-extrabold">
                                <input type="number" min="1" max="100" step="1" className={`${inputCls} !w-20 text-right`} value={q.points ?? 1} aria-label={t('Percentagem da pergunta :v1', { v1: qi + 1 })}
                                    onChange={(e) => edit((qs) => { qs[qi].points = e.target.value === '' ? '' : Math.max(1, Math.min(100, parseInt(e.target.value, 10) || 1)); })} />
                                %
                            </label>
                        ) : graded && <span className="w-14 flex-none text-right font-display text-sm font-extrabold" title={t('Quanto vale esta pergunta')}>{equalShare(list.length)}</span>}
                        <IconButton label={t('Remover pergunta')} danger onClick={() => edit((qs) => { qs.splice(qi, 1); })}>✕</IconButton>
                    </div>
                    {q.options.map((o, oi) => (
                        <div key={oi} className="mt-1.5 flex items-center gap-2">
                            <input className={inputCls} value={o} maxLength={300} placeholder={t('Opção :v1', { v1: oi + 1 })} aria-label={t('Pergunta :v1, opção :v2', { v1: qi + 1, v2: oi + 1 })}
                                onChange={(e) => edit((qs) => { qs[qi].options[oi] = e.target.value; })} />
                            <label className="flex items-center gap-1 whitespace-nowrap text-xs text-muted">
                                <input type="radio" name={`${idPrefix}-c-${qi}`} checked={q.correct === oi} className="text-accent focus:ring-ink"
                                    onChange={() => edit((qs) => { qs[qi].correct = oi; })} />
                                {t('certa')}
                            </label>
                            {q.options.length > 2 && (
                                <IconButton label={t('Remover opção')} danger onClick={() => edit((qs) => {
                                    const qq = qs[qi];
                                    qq.options.splice(oi, 1);
                                    qq.option_ids?.splice(oi, 1);
                                    if (qq.correct >= qq.options.length || qq.correct === oi) qq.correct = 0;
                                    else if (qq.correct > oi) qq.correct -= 1;
                                })}>✕</IconButton>
                            )}
                        </div>
                    ))}
                    {q.options.length < 8 && <AddLink onClick={() => edit((qs) => { qs[qi].options.push(''); qs[qi].option_ids?.push(null); })}>{t('+ Opção')}</AddLink>}
                    {/* Lote 13 (2026-12-30): o aluno só vê a explicação no fim; a aula a rever aparece logo entre tentativas */}
                    <div className="mt-3 grid gap-3 border-t border-dashed border-line pt-3 md:grid-cols-[1.6fr_1fr]">
                        <label className="min-w-0 text-[13px] font-semibold">
                            {t('Explicação')} <span className="font-normal text-muted">{t('(opcional, o aluno vê no fim)')}</span>
                            <textarea rows={2} className={`${inputCls} mt-1 font-normal`} value={q.explanation ?? ''} maxLength={500}
                                onChange={(e) => edit((qs) => { qs[qi].explanation = e.target.value; })} />
                        </label>
                        <div className="min-w-0 text-[13px]">
                            <label htmlFor={`${idPrefix}-r-${qi}`} className="mb-1 block font-semibold">{t('Aula a rever')} <span className="font-normal text-muted">{t('(opcional)')}</span></label>
                            <Select id={`${idPrefix}-r-${qi}`} value={lessons.some((l) => l.key === q.review) ? q.review : ''} options={[['', t('Nenhuma')], ...lessons.map((l) => [l.key, l.label])]}
                                onChange={(v) => edit((qs) => { qs[qi].review = v; })} />
                        </div>
                    </div>
                </div>
            ))}
            <div className="flex flex-wrap gap-4">
                <AddLink onClick={() => edit((qs) => { qs.push(blankQuestion(undefined, weighted ? 100 - pointsSum(qs) : 1)); })}>{t('+ Escolha múltipla')}</AddLink>
                <AddLink onClick={() => edit((qs) => { qs.push(blankQuestion([t('Verdadeiro'), t('Falso')], weighted ? 100 - pointsSum(qs) : 1)); })}>{t('+ Verdadeiro ou falso')}</AddLink>
            </div>
            {graded && list.length > 0 && (
                <>
                    <div className="flex items-center justify-between gap-3 border-t border-dashed border-line pt-2.5 text-[13px]" aria-live="polite">
                        <span>{t('Total')}</span>
                        {!weighted ? (
                            <b>{list.length === 1 ? t('1 pergunta = 100%') : t(':n perguntas = 100%', { n: list.length })}</b>
                        ) : sum === 100 ? (
                            <b>{t('100% repartidos')}</b>
                        ) : (
                            <b className="text-live-ink">{sum < 100 ? t(':s% — faltam :d% para os 100%', { s: sum, d: 100 - sum }) : t(':s% — passa :d% dos 100%', { s: sum, d: sum - 100 })}</b>
                        )}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="flex items-center gap-2 text-[13px]">
                            <input type="checkbox" checked={weighted} className="text-accent focus:ring-ink"
                                onChange={(e) => set((x) => { x[weightKey] = e.target.checked; if (e.target.checked) splitEvenly(x[listKey] ?? []); })} />
                            {t('Escolher a percentagem de cada pergunta')}<span className="text-muted">{t('(opcional)')}</span>
                        </label>
                        {weighted && sum !== 100 && <AddLink onClick={() => edit((qs) => splitEvenly(qs))}>{t('Repartir por igual')}</AddLink>}
                    </div>
                </>
            )}
        </div>
    );
}

// A persona do Tavus que faz esta atividade (opção 1, 2026-11-27): o guião (casos, regras, como avalia) e os documentos
// estão na persona; a plataforma diz só quem é o aluno e "começa". O avatar do curso fica só para tirar dúvidas.
export function PersonaField({ value, onChange, canAvatar, id, what }) {
    return (
        <div className="mb-4">
            <PalInput id={`${id}-pal`} label={t('Código do avatar (PAL ID)')} value={value ?? ''} disabled={!canAvatar} onChange={onChange} />
            <p className="mt-1.5 text-[12.5px] text-muted">{t('Cada avatar tem um código na plataforma dos avatares: copia-o de lá e cola-o aqui. O guião :what (o que faz, os casos, como avalia) e os documentos ficam guardados nesse avatar.', { what })}</p>
        </div>
    );
}

export function ExtraInstruction({ value, onChange, id, placeholder }) {
    return (
        <Field label={t('Instrução extra para o avatar (opcional)')} id={`${id}-extra`} className="mb-3"
            hint={t('Só se precisares de mudar algo nesta atividade. O aluno não vê.')}>
            <textarea id={`${id}-extra`} rows={2} maxLength={2000} className={inputCls} value={value ?? ''} placeholder={placeholder}
                onChange={(e) => onChange(e.target.value)} />
        </Field>
    );
}
/** Tentativas do aluno num teste ou na avaliação final. Sem escolha ('') vale o valor da plataforma. */
export function AttemptsField({ id, avatar = false, value, onChange, className = '' }) {
    const { attempts } = usePage().props;
    const max = avatar ? attempts?.avatarMax ?? 3 : 10;
    const usual = attempts?.[avatar ? 'avatar' : 'quiz'] ?? 3;
    const count = (n) => (n === 1 ? t('1 tentativa') : t(':n tentativas', { n }));
    return (
        <Field label={t('Tentativas do aluno')} id={`${id}-tries`} className={`max-w-[280px] ${className}`}
            hint={avatar ? t('Com o avatar, no máximo :n.', { n: max }) : undefined}>
            <Select id={`${id}-tries`} value={value ? Math.min(value, max) : ''} onChange={onChange} aria-label={t('Tentativas do aluno')}
                options={[['', t(':v (o habitual)', { v: count(usual) })], ...Array.from({ length: max }, (_, i) => [i + 1, count(i + 1)])]} />
        </Field>
    );
}

/** Duração das conversas com avatar: 15 minutos se o formador não mudar; o Tavus fecha-as aos 60. */
export const AVATAR_MIN = 15;
export const AVATAR_MAX = 60;

export function TestEditor({ l, set, c, canAvatar, id }) {
    return (
        <div>
            <span className="mb-1.5 block font-display text-[13px] font-semibold uppercase tracking-[0.04em]">{t('Tipo de teste')}</span>
            <Seg label={t('Tipo de teste')} value={l.evaluation === 'avatar' ? 'avatar' : 'quiz'}
                onChange={(k) => set((x) => { x.evaluation = k; if (k === 'avatar') x.minutes = Math.min(Number(x.minutes) || AVATAR_MIN, AVATAR_MAX); if (k === 'quiz' && !(x.quiz ?? []).length) x.quiz = [blankQuestion()]; })}
                options={[['quiz', t('Escrito')], ['avatar', t('Com avatar')]]} />
            {l.evaluation === 'avatar' ? (
                <div className="mt-3">
                    <Hint>{t('O avatar apresenta casos práticos e o aluno responde a falar. A nota (0 a 100%) vem da plataforma dos avatares.')}</Hint>
                    <PersonaField id={id} canAvatar={canAvatar} what={t('do teste')} value={l.evaluation_pal_id}
                        onChange={(v) => set((x) => { x.evaluation_pal_id = v; })} />
                    <ExtraInstruction id={id} value={l.evaluation_prompt} placeholder={t('Ex.: nesta turma, foca-te mais no diagnóstico de fugas.')}
                        onChange={(v) => set((x) => { x.evaluation_prompt = v; })} />
                </div>
            ) : (
                <div className="mt-3">
                    <Hint>{t('Escolha múltipla ou verdadeiro/falso. A plataforma reparte os 100% por igual entre as perguntas: com 5 perguntas, cada uma vale 20%.')}</Hint>
                    <QuestionsEditor owner={l} set={set} c={c} idPrefix={id} />
                </div>
            )}
            <AttemptsField id={id} avatar={l.evaluation === 'avatar'} value={l.max_attempts} className="mt-4" onChange={(v) => set((x) => { x.max_attempts = v; })} />
        </div>
    );
}

export function ExerciseEditor({ l, set, c, id, attachments }) {
    return (
        <div>
            <span className="mb-1.5 block font-display text-[13px] font-semibold uppercase tracking-[0.04em]">{t('Tipo de exercício')}</span>
            <Seg label={t('Tipo de exercício')} value={l.evaluation === 'quiz' ? 'quiz' : 'none'}
                onChange={(k) => set((x) => { x.evaluation = k; if (k === 'quiz' && !(x.quiz ?? []).length) x.quiz = [blankQuestion()]; })}
                options={[['none', t('Exercício prático')], ['quiz', t('Perguntas sem nota')]]} />
            <Hint>{t('Para praticar, sem nota: não conta para a nota final. Fica feito quando o aluno o termina.')}</Hint>
            {l.evaluation === 'quiz' ? (
                <QuestionsEditor owner={l} set={set} c={c} graded={false} idPrefix={id} />
            ) : (
                <>
                    <Field label={t('O que o aluno tem de fazer')} id={`${id}-task`} required className="mb-3">
                        <textarea id={`${id}-task`} rows={5} className={inputCls} value={l.body ?? ''}
                            placeholder={t('Ex.: na tua oficina, identifica o compressor, o condensador e a válvula de expansão.')}
                            onChange={(e) => set((x) => { x.body = e.target.value; })} />
                    </Field>
                    {attachments}
                </>
            )}
        </div>
    );
}

export function RoleplayEditor({ l, set, canAvatar, id }) {
    return (
        <div>
            <Hint>{t('O aluno conversa com o avatar numa situação real. Gasta os minutos de avatar do curso.')}</Hint>
            <PersonaField id={id} canAvatar={canAvatar} what={t('do roleplay')} value={l.evaluation_pal_id}
                onChange={(v) => set((x) => { x.evaluation_pal_id = v; })} />
            <Field label={t('Papel do avatar (o aluno vê)')} id={`${id}-role`} required className="mb-3">
                <input id={`${id}-role`} className={inputCls} value={l.roleplay_role ?? ''} maxLength={255}
                    placeholder={t('Ex.: cliente que acha a fatura do ar condicionado cara')}
                    onChange={(e) => set((x) => { x.roleplay_role = e.target.value; })} />
            </Field>
            <Field label={t('Situação para o aluno (o aluno lê antes de começar)')} id={`${id}-brief`} required className="mb-3">
                <textarea id={`${id}-brief`} rows={4} className={inputCls} value={l.body ?? ''}
                    placeholder={t('Ex.: és o rececionista da oficina. O cliente chega irritado com o valor da recarga…')}
                    onChange={(e) => set((x) => { x.body = e.target.value; })} />
            </Field>
            <ExtraInstruction id={id} value={l.evaluation_prompt} placeholder={t('Ex.: nesta versão, o cliente é mais calmo.')}
                onChange={(v) => set((x) => { x.evaluation_prompt = v; })} />
            <label className="flex items-center gap-2 text-[13.5px]">
                <input type="checkbox" checked={!!l.graded} className="text-accent focus:ring-ink" onChange={(e) => set((x) => { x.graded = e.target.checked; })} />
                {t('Tem nota (a nota vem da plataforma dos avatares)')}
            </label>
        </div>
    );
}
