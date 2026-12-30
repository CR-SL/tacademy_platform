import { usePage } from '@inertiajs/react';
import { useContext, useEffect, useRef, useState } from 'react';
import { useConfirm } from '@/Components/ui';
import { AddLink, Field, IconButton, inputCls, Panel } from './ui';
import { VideoStates } from './videoStates';
import { bunnyGuid, formatBytes, formatMinutes, isUploadedVideo } from './format';
import { tusUpload } from './tusUpload';
import { blankActivity, blankLessonData, lessonMissing, newKey, totalMinutes } from './model';
import CaptionsEditor from './CaptionsEditor';
import { AVATAR_MAX, AVATAR_MIN, ExerciseEditor, RoleplayEditor, TestEditor } from './Activities';

import { t } from '@/i18n';

// O que uma aula pode ter: o formador liga cada parte (2026-11-25). [chave, nome, dica curta, ícone da linha]
export const PARTS = [
    ['video', 'Vídeo', 'Carregar o vídeo (MP4 ou WebM)', { short: '▶', cls: 'bg-ink text-on-ink' }],
    ['material', 'Material didático', 'PDF, fichas, esquemas', { short: 'PDF', cls: 'bg-surface2' }],
    ['notas', 'Notas', 'Texto que o aluno lê', { short: 'Aa', cls: 'bg-surface2' }],
];
// Tipos de atividade de cada módulo (fase 2, 2026-11-27)
export const KINDS = {
    aula: { label: 'Aula', short: '▶', cls: 'bg-ink text-on-ink' },
    teste: { label: 'Teste', short: '?', cls: 'bg-[#FFE9A8] text-[#5A4000]' },
    exercicio: { label: 'Exercício', short: 'Ex', cls: 'bg-surface2' },
    roleplay: { label: 'Roleplay', short: 'RP', cls: 'bg-[#2B2B2B] text-accent' },
};

export const blankLesson = blankLessonData;
// key/id/option_ids: o servidor atualiza pelo id, para não estragar as tentativas dos alunos

// Passo 2 · Programa: módulos e aulas, por ordem.
export default function StepProgram({ c, update, upload, openKey, setOpenKey, canAvatar = true }) {
    const lessons = c.modules.reduce((a, m) => a + m.lessons.length, 0);
    const move = (arr, i, d) => { const j = i + d; if (j >= 0 && j < arr.length) [arr[i], arr[j]] = [arr[j], arr[i]]; };
    const [confirm, confirmDialog] = useConfirm();

    // O que falta em cada aula (o guia mostra-o por cima do programa)
    const all = c.modules.flatMap((m, mi) => m.lessons.map((l, li) => ({ n: `${mi + 1}.${li + 1}`, l, miss: lessonMissing(l) })));
    const ready = all.filter((x) => !x.miss.length).length;
    const todo = all.filter((x) => x.miss.length);

    return (
        <Panel title={t('Programa')} sub={t('Cada módulo é uma lista de atividades (aulas, testes, exercícios e roleplays), pela ordem que o aluno as faz.')}>
            <div className="mb-4 flex flex-wrap items-center gap-5 font-mono text-xs uppercase tracking-[0.06em] text-muted">
                <span><b className="mr-1 font-display text-base text-ink">{c.modules.length}</b>{t('Módulos')}</span>
                <span><b className="mr-1 font-display text-base text-ink">{lessons}</b>{t('Atividades')}</span>
                <span><b className="mr-1 font-display text-base text-ink">{formatMinutes(totalMinutes(c))}</b>{t('Duração total')}</span>
            </div>

            {all.length > 0 && (
                <div data-guide="ready" className="mb-4 bg-page px-4 py-3">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                        <b className="font-display text-sm">{t(':ready de :total atividades prontas', { ready, total: all.length })}</b>
                        <div className="h-1.5 min-w-[120px] flex-1 bg-track" aria-hidden="true"><div className="h-full bg-accent transition-[width]" style={{ width: `${(ready / all.length) * 100}%` }} /></div>
                    </div>
                    {todo.length > 0 && (
                        <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[12.5px]">
                            {todo.slice(0, 4).map((x) => (
                                <li key={x.l.key}>
                                    <button type="button" className="text-muted hover:text-ink hover:underline" onClick={() => setOpenKey(x.l.key)}>
                                        {t('Atividade :n: falta :what', { n: x.n, what: x.miss[0] })}
                                    </button>
                                </li>
                            ))}
                            {todo.length > 4 && <li className="text-muted">{t('e mais :n', { n: todo.length - 4 })}</li>}
                        </ul>
                    )}
                </div>
            )}

            {c.modules.map((m, mi) => (
                <div key={m.key} className="mb-3.5 border border-line bg-surface">
                    <div className="flex flex-wrap items-center gap-3 bg-page px-4 py-3">
                        <span className="font-mono text-[13px] font-bold text-accent-ink">{String(mi + 1).padStart(2, '0')}</span>
                        <input
                            className="min-w-0 flex-1 border-b border-transparent bg-transparent py-1 font-display text-[17px] font-semibold focus:border-ink focus:outline-none"
                            value={m.title}
                            maxLength={200}
                            placeholder={t('Título do módulo')}
                            aria-label={t('Título do módulo :v1', { v1: mi + 1 })}
                            onChange={(e) => update((d) => { d.modules[mi].title = e.target.value; })}
                        />
                        <div className="flex gap-1.5">
                            <IconButton label={t('Subir módulo')} disabled={mi === 0} onClick={() => update((d) => move(d.modules, mi, -1))}>↑</IconButton>
                            <IconButton label={t('Descer módulo')} disabled={mi === c.modules.length - 1} onClick={() => update((d) => move(d.modules, mi, 1))}>↓</IconButton>
                            <IconButton
                                label={t('Apagar módulo')}
                                danger
                                onClick={async () => {
                                    if (m.lessons.length && !(await confirm({
                                        title: t('Apagar o módulo “:v1”?', { v1: m.title || t('sem título') }),
                                        body: m.lessons.length === 1 ? t('A atividade deste módulo também é apagada.') : t('As :length atividades deste módulo também são apagadas.', { length: m.lessons.length }),
                                        action: t('Apagar o módulo'),
                                        danger: true,
                                    }))) return;
                                    update((d) => {
                                        d.modules.splice(mi, 1);
                                        if (!d.modules.length) d.modules.push({ key: newKey(), id: null, title: '', description: '', lessons: [] });
                                    });
                                }}
                            >✕</IconButton>
                        </div>
                    </div>
                    <div className="px-4 pt-2.5">
                        <input
                            className="w-full border-b border-dashed border-line bg-transparent py-1 text-sm text-muted focus:border-ink focus:text-ink focus:outline-none"
                            value={m.description}
                            maxLength={1000}
                            placeholder={t('Descrição do módulo (opcional)')}
                            aria-label={t('Descrição do módulo :v1', { v1: mi + 1 })}
                            onChange={(e) => update((d) => { d.modules[mi].description = e.target.value; })}
                        />
                    </div>
                    <div className="flex flex-col gap-2 p-4 pt-2.5">
                        {m.lessons.map((l, li) => (
                            <LessonRow
                                key={l.key}
                                l={l}
                                index={li}
                                count={m.lessons.length}
                                open={openKey === l.key}
                                onToggle={() => setOpenKey(openKey === l.key ? null : l.key)}
                                // Pela chave da aula, não pela posição: um vídeo que acaba de carregar minutos depois
                                // vai para a aula certa mesmo que entretanto se tenham apagado ou movido aulas
                                set={(fn) => update((d) => {
                                    const target = d.modules.flatMap((x) => x.lessons).find((x) => x.key === l.key);
                                    if (target) fn(target);
                                })}
                                onMove={(dir) => update((d) => move(d.modules[mi].lessons, li, dir))}
                                onDelete={async () => {
                                    if (!(await confirm({ title: t('Apagar a atividade “:v1”?', { v1: l.title || t('sem título') }), action: t('Apagar a atividade'), danger: true }))) return;
                                    update((d) => {
                                        d.modules[mi].lessons.splice(li, 1);
                                    });
                                }}
                                upload={upload}
                                confirm={confirm}
                                c={c}
                                canAvatar={canAvatar}
                                guide={mi === 0 && li === 0}
                            />
                        ))}
                        <div className="flex flex-wrap gap-1.5" data-guide={mi === 0 ? 'add-activity' : undefined}>
                            {Object.entries(KINDS).map(([k, kx]) => (
                                <button
                                    key={k}
                                    type="button"
                                    className="inline-flex items-center gap-1.5 px-3 py-2 font-display text-xs font-bold uppercase tracking-[0.04em] shadow-[inset_0_0_0_1px_var(--color-line)] hover:bg-page"
                                    onClick={() => {
                                        const l = blankActivity(k);
                                        update((d) => { d.modules[mi].lessons.push(l); });
                                        setOpenKey(l.key);
                                    }}
                                >
                                    <i aria-hidden="true" className={`grid h-[18px] w-[18px] place-items-center rounded-full text-[12px] not-italic ${kx.cls}`}>{kx.short}</i>
                                    {t('+ :kind', { kind: t(kx.label) })}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>
            ))}

            {c.modules.length < 50 && (
                <button
                    type="button"
                    className="ui-btn ui-btn-line"
                    onClick={() => update((d) => { d.modules.push({ key: newKey(), id: null, title: '', description: '', lessons: [] }); })}
                >
                    {t('+ Adicionar módulo')}
                </button>
            )}
            {confirmDialog}
        </Panel>
    );
}

function LessonRow({ l, index, count, open, onToggle, set, onMove, onDelete, upload, confirm, c, canAvatar, guide }) {
    const parts = l.parts ?? [];
    const kind = KINDS[l.kind] ? l.kind : 'aula';
    const icon = KINDS[kind];
    const miss = lessonMissing(l);
    const n = (l.quiz ?? []).length;
    const summary = {
        aula: PARTS.filter(([k]) => parts.includes(k)).map(([, label]) => t(label)).join(' · ') || t('Nada escolhido'),
        teste: l.evaluation === 'avatar' ? t('Teste com avatar') : t('Teste escrito · :n perguntas', { n }),
        exercicio: l.evaluation === 'quiz' ? t('Exercício · :n perguntas · sem nota', { n }) : t('Exercício prático · sem nota'),
        roleplay: [t('Roleplay'), l.roleplay_role, l.graded ? t('com nota') : t('sem nota')].filter(Boolean).join(' · '),
    }[kind];

    return (
        <div className="border border-line bg-surface">
            <div data-guide={guide ? 'lesson-row' : undefined} className="grid grid-cols-[34px_1fr_auto] items-center gap-2.5 px-3 py-2.5 sm:grid-cols-[34px_1fr_auto_auto]">
                <button type="button" onClick={onToggle} aria-expanded={open} aria-label={open ? t('Fechar a atividade :n', { n: index + 1 }) : t('Abrir a atividade :n', { n: index + 1 })}
                    className={`rounded-full flex h-[34px] w-[34px] items-center justify-center font-mono text-[12px] font-bold ${icon.cls}`}>
                    {icon.short}
                </button>
                <button type="button" onClick={onToggle} className="min-w-0 text-left">
                    <span className={`block truncate ${l.title ? 'font-medium' : 'italic text-muted'}`}>{l.title || t(':kind sem título', { kind: t(icon.label) })}</span>
                    <small className="block text-xs text-muted">{summary}{l.minutes ? t(' · :minutes min', { minutes: l.minutes }) : ''}
                        {activeUploads.lessons[l.key] > 0 && <b className="font-semibold text-accent-ink">{t(' · a carregar ficheiro…')}</b>}</small>
                </button>
                <span className={`hidden font-mono text-[12px] font-semibold uppercase tracking-[0.04em] sm:inline ${miss.length ? 'text-live-ink' : 'text-success-ink'}`}>
                    {miss.length ? t('Falta: :what', { what: miss[0] }) : <><span aria-hidden="true">✓ </span>{t('Completa')}</>}
                </span>
                <span className="flex gap-1">
                    <IconButton label={t('Subir atividade')} className="hidden sm:inline-flex" disabled={index === 0} onClick={() => onMove(-1)}>↑</IconButton>
                    <IconButton label={t('Descer atividade')} className="hidden sm:inline-flex" disabled={index === count - 1} onClick={() => onMove(1)}>↓</IconButton>
                    <IconButton label={t('Apagar atividade')} danger onClick={onDelete}>✕</IconButton>
                </span>
            </div>
            {open && <LessonEditor l={l} set={set} upload={upload} confirm={confirm} c={c} canAvatar={canAvatar} />}
        </div>
    );
}

// Dica curta em cada bloco do editor (o "?" do guia)
function Hint({ children }) {
    return (
        <p className="mb-2.5 mt-1 flex gap-2 text-[12.5px] text-muted">
            <span aria-hidden="true" className="mt-px grid h-[17px] w-[17px] flex-none place-items-center rounded-full bg-ink font-display text-[12px] font-bold text-on-ink">?</span>
            <span>{children}</span>
        </p>
    );
}

function Block({ title, hint, onRemove, children }) {
    return (
        <div className="mb-3 border-l-[3px] border-accent bg-page px-3.5 pb-3.5 pt-3">
            <div className="flex items-center gap-2">
                <b className="font-display text-sm font-bold">{title}</b>
                {onRemove && (
                    <button type="button" onClick={onRemove} className="ml-auto font-display text-[12.5px] font-semibold text-muted hover:text-live-ink">{t('Tirar')}</button>
                )}
            </div>
            {hint && <Hint>{hint}</Hint>}
            {children}
        </div>
    );
}

// O que se perde ao desligar uma parte (pergunta antes, para não apagar um vídeo carregado sem querer)
const filled = {
    video: (l) => !!l.url.trim() || (l.checks ?? []).length > 0,
    material: (l) => l.attachments.length > 0,
    notas: (l) => !!l.body.trim(),
};

function LessonEditor({ l, set, upload, confirm, c, canAvatar }) {
    const id = `l-${l.key}`;
    const parts = l.parts ?? [];
    const avatarTest = l.kind === 'teste' && l.evaluation === 'avatar';
    const maxMin = avatarTest || l.kind === 'roleplay' ? AVATAR_MAX : 600;

    const togglePart = async (k) => {
        if (parts.includes(k)) {
            const label = t(PARTS.find(([p]) => p === k)[1]);
            if (filled[k](l) && !(await confirm({
                title: t('Tirar “:part” desta aula?', { part: label }),
                body: t('O que puseste nesta parte deixa de aparecer ao aluno e é apagado quando o curso for guardado.'),
                action: t('Tirar'),
                danger: true,
            }))) return;
            set((x) => { x.parts = (x.parts ?? []).filter((p) => p !== k); });
        } else {
            // Mantém a ordem do editor: vídeo, material, notas, avatar
            set((x) => { x.parts = PARTS.map(([p]) => p).filter((p) => p === k || (x.parts ?? []).includes(p)); });
        }
    };
    return (
        <div className="border-t border-line px-3.5 pb-4 sm:pl-[66px]">
            <div className="mt-3 grid gap-x-4 sm:grid-cols-[1fr_150px]">
                <Field label={t('Título')} id={`${id}-t`} required className="mb-5">
                    <input id={`${id}-t`} className={inputCls} value={l.title} maxLength={200} placeholder={t('Ex.: Introdução ao sistema')}
                        onChange={(e) => set((x) => { x.title = e.target.value; })} />
                </Field>
                <Field label={t('Duração (min)')} id={`${id}-m`} className="mb-5" hint={avatarTest ? t('Podes aumentar até :n.', { n: AVATAR_MAX }) : undefined}>
                    <input id={`${id}-m`} type="number" min="0" max={maxMin} className={inputCls} value={l.minutes} placeholder={avatarTest ? String(AVATAR_MIN) : '10'}
                        onChange={(e) => set((x) => { x.minutes = e.target.value === '' ? '' : Math.max(0, Math.min(maxMin, parseInt(e.target.value, 10) || 0)); })} />
                </Field>
            </div>

            {l.kind === 'teste' && <TestEditor l={l} set={set} c={c} canAvatar={canAvatar} id={id} />}
            {l.kind === 'exercicio' && <ExerciseEditor l={l} set={set} c={c} id={id} attachments={<Attachments l={l} set={set} upload={upload} />} />}
            {l.kind === 'roleplay' && <RoleplayEditor l={l} set={set} canAvatar={canAvatar} id={id} />}
            {(l.kind ?? 'aula') === 'aula' && <>
            <span className="mb-1.5 block font-display text-[13px] font-semibold uppercase tracking-[0.04em]">
                {t('O que tem esta aula?')}
                <span className="ml-1 font-sans text-xs font-normal normal-case tracking-normal text-muted">{t('Liga só o que precisas. Podes ligar várias.')}</span>
            </span>
            <div data-guide="parts" className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-3" role="group" aria-label={t('O que tem esta aula')}>
                {PARTS.map(([k, label, hint]) => {
                    const on = parts.includes(k);
                    return (
                        <button key={k} type="button" aria-pressed={on} onClick={() => togglePart(k)}
                            className={`flex min-h-[64px] items-start gap-2.5 border p-3 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${on ? 'border-ink bg-accent/10' : 'border-line bg-surface hover:border-muted'}`}>
                            <span aria-hidden="true" className={`relative mt-0.5 h-5 w-[34px] flex-none rounded-full transition-colors ${on ? 'bg-accent' : 'bg-track'}`}>
                                <span className={`absolute left-[3px] top-[3px] h-3.5 w-3.5 rounded-full bg-white shadow transition-transform ${on ? 'translate-x-[14px]' : ''}`} />
                            </span>
                            <span className="min-w-0">
                                <b className="block font-display text-sm font-bold">{t(label)}</b>
                                <small className="block text-xs leading-snug text-muted">{t(hint)}</small>
                            </span>
                        </button>
                    );
                })}
            </div>

            {parts.includes('video') && (
                <Block title={t('Vídeo')} onRemove={() => togglePart('video')}
                    hint={t('A aula fica concluída quando o aluno vê 90% do vídeo. Indica os minutos acima.')}>
                    <VideoUpload l={l} set={set} />
                    {isUploadedVideo(l.url) && <CaptionsEditor l={l} set={set} />}
                    <div className="mt-4"><ChecksEditor l={l} set={set} /></div>
                </Block>
            )}

            {parts.includes('material') && (
                <Block title={t('Material didático')} onRemove={() => togglePart('material')}
                    hint={t('O aluno vê e descarrega ao lado da aula. Põe aqui as fichas técnicas e os esquemas.')}>
                    <Attachments l={l} set={set} upload={upload} bare />
                </Block>
            )}

            {parts.includes('notas') && (
                <Block title={t('Notas')} onRemove={() => togglePart('notas')}
                    hint={t('Texto que o aluno lê durante a aula: avisos, resumos, passos a seguir.')}>
                    <textarea id={`${id}-b`} aria-label={t('Notas da aula')} rows={5} className={inputCls} value={l.body} placeholder={t('Escreve as notas da aula…')}
                        onChange={(e) => set((x) => { x.body = e.target.value; })} />
                </Block>
            )}

            </>}
        </div>
    );
}

const blankCheck = () => ({ key: newKey(), id: null, question: '', options: ['', '', ''], correct: 0, explanation: '' });

// Perguntas rápidas no fim do vídeo: são opcionais para o aluno e não contam para a nota
function ChecksEditor({ l, set }) {
    const checks = l.checks ?? [];
    return (
        <div className="mb-5 flex flex-col gap-1.5">
            <span className="font-display text-[13px] font-semibold uppercase tracking-[0.04em]">
                {t('Perguntas rápidas')}
                <span className="ml-1 font-sans text-xs font-normal normal-case tracking-normal text-muted">
                    {t('(2 a 3, no fim do vídeo; o aluno responde se quiser e não conta para a nota)')}
                </span>
            </span>
            {checks.map((q, qi) => (
                <div key={qi} className="bg-surface p-3.5">
                    <div className="flex gap-2">
                        <input className={inputCls} value={q.question} maxLength={500} placeholder={t('Pergunta :v1', { v1: qi + 1 })} aria-label={t('Pergunta rápida :v1', { v1: qi + 1 })}
                            onChange={(e) => set((x) => { x.checks[qi].question = e.target.value; })} />
                        <IconButton label={t('Remover pergunta')} danger onClick={() => set((x) => { x.checks.splice(qi, 1); })}>✕</IconButton>
                    </div>
                    {q.options.map((o, oi) => (
                        <div key={oi} className="mt-1.5 flex items-center gap-2">
                            <input className={inputCls} value={o} maxLength={300} placeholder={t('Opção :v1', { v1: oi + 1 })} aria-label={t('Pergunta rápida :v1, opção :v2', { v1: qi + 1, v2: oi + 1 })}
                                onChange={(e) => set((x) => { x.checks[qi].options[oi] = e.target.value; })} />
                            <label className="flex items-center gap-1 whitespace-nowrap text-xs text-muted">
                                <input type="radio" name={`chk-${l.key}-${qi}`} checked={q.correct === oi} className="text-accent focus:ring-ink"
                                    onChange={() => set((x) => { x.checks[qi].correct = oi; })} />
                                {t('certa')}
                            </label>
                        </div>
                    ))}
                    {q.options.length < 4 && <AddLink onClick={() => set((x) => { x.checks[qi].options.push(''); })}>{t('+ Opção')}</AddLink>}
                    <input className={`${inputCls} mt-1.5`} value={q.explanation ?? ''} maxLength={500} placeholder={t('Explicação mostrada depois de responder (opcional)')}
                        aria-label={t('Explicação da pergunta rápida :v1', { v1: qi + 1 })} onChange={(e) => set((x) => { x.checks[qi].explanation = e.target.value; })} />
                </div>
            ))}
            <div className="flex flex-wrap items-center gap-4">
                {checks.length < 5 && (
                    <AddLink onClick={() => set((x) => { x.checks = [...(x.checks ?? []), blankCheck()]; })}>{t('+ Adicionar pergunta rápida')}</AddLink>
                )}
                <button type="button" disabled title={t('Em breve: a IA gera as perguntas a partir do vídeo')}
                    className="cursor-not-allowed py-1.5 font-display text-[13.5px] font-semibold text-muted">
                    {t('✦ Gerar com IA')}{' '}<span className="font-sans text-xs font-normal">{t('(em breve)')}</span>
                </button>
            </div>
        </div>
    );
}

const VIDEO_CHUNK = 1536 * 1024; // igual a CourseBuilder::VIDEO_CHUNK_BYTES

// Duração do vídeo lida no próprio browser, para preencher os minutos da aula
const videoMinutes = (file) => new Promise((resolve) => {
    const v = document.createElement('video');
    const url = URL.createObjectURL(file);
    const done = (m) => { URL.revokeObjectURL(url); resolve(m); };
    v.preload = 'metadata';
    v.onloadedmetadata = () => done(Number.isFinite(v.duration) ? Math.max(1, Math.round(v.duration / 60)) : null);
    v.onerror = () => done(null);
    v.src = url;
});

// Upload do vídeo da aula aos pedaços (com barra de progresso); o endereço fica no link da aula
// Vídeos a carregar neste momento: o editor avisa antes de sair da página (sair perde o envio)
// O envio continua quando se fecha a aula ou se muda de passo (antes parava sem aviso e o ficheiro perdia-se);
// só pára quando se sai do editor (stop). O editor mostra "A carregar…" e os erros (notify).
export const activeUploads = { count: 0, stop: false, lessons: {}, notify: null };
const startUpload = (key) => {
    activeUploads.count++;
    activeUploads.lessons[key] = (activeUploads.lessons[key] ?? 0) + 1;
    activeUploads.notify?.();
};
const endUpload = (key, error = '') => {
    activeUploads.count--;
    activeUploads.lessons[key] = Math.max(0, (activeUploads.lessons[key] ?? 1) - 1);
    activeUploads.notify?.(error);
};

// O Bunny prepara o vídeo depois do envio (alguns minutos): mostra em que ponto está, até ficar pronto
function BunnyStatus({ guid }) {
    const state = useContext(VideoStates)[guid];
    if (state === 'ready') return <span className="font-mono text-[12px] font-semibold uppercase text-success-ink"><span aria-hidden="true">✓ </span>{t('Pronto a ver')}</span>;
    if (state === 'failed') return <span role="alert" className="text-xs font-semibold text-live-ink">{t('O vídeo não ficou bem. Carrega-o outra vez.')}</span>;
    if (state === 'preparing') return <span className="text-xs text-muted" role="status">{t('A preparar as várias qualidades… Podes continuar a editar, mas só publicas quando estiver pronto.')}</span>;
    return null;
}

// Onde fica o vídeo (2026-12-28): o formador escolhe em cada um, pelo que muda para ele e não pela marca do serviço.
// Automática = Bunny (várias qualidades, já selecionada); Original = o nosso servidor. Só aparece com o Bunny ligado.
const PLACES = {
    bunny: ['Automática', 'Ajusta-se à internet do aluno. Demora alguns minutos a ficar pronto.'],
    servidor: ['Original', 'Fica pronto logo que o envio acaba, só com a qualidade do ficheiro.'],
};

function PlacePicker({ name, value, onChange }) {
    return (
        <fieldset className="mt-2.5 border-t border-line pt-2.5">
            <legend className="sr-only">{t('Qualidade do vídeo')}</legend>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm">
                <span aria-hidden="true" className="font-semibold">{t('Qualidade do vídeo')}</span>
                {Object.entries(PLACES).map(([id, [title]]) => (
                    <label key={id} className="flex cursor-pointer items-center gap-2">
                        <input type="radio" name={name} value={id} checked={value === id} onChange={() => onChange(id)} className="text-accent focus:ring-ink" />
                        <span>{t(title)}{id === 'bunny' && <span className="text-[12.5px] text-muted"> {t('(recomendado)')}</span>}</span>
                    </label>
                ))}
            </div>
            <p className="mt-1.5 text-[12.5px] text-muted" aria-live="polite">{t(PLACES[value][1])}</p>
        </fieldset>
    );
}

function VideoUpload({ l, set }) {
    const { videoMaxMb = 1024, videoStorage = 'servidor' } = usePage().props;
    const canChoose = videoStorage === 'bunny';
    const [place, setPlace] = useState(videoStorage);
    const [swapping, setSwapping] = useState(false); // «Trocar vídeo» com escolha: mostra outra vez a caixa de envio
    const [progress, setProgress] = useState(null);
    const [err, setErr] = useState('');
    const [name, setName] = useState('');
    const cancel = useRef(false);
    const uploaded = isUploadedVideo(l.url);
    const guid = bunnyGuid(l.url);

    const send = async (file) => {
        if (!file) return;
        setErr('');
        if (!/\.(mp4|webm)$/i.test(file.name)) { setErr(t('O vídeo tem de ser MP4 ou WebM. Se for .mov, exporta-o em MP4 (H.264).')); return; }
        if (file.size > videoMaxMb * 1024 * 1024) { setErr(t('O vídeo não pode ter mais de :videoMaxMb MB.', { videoMaxMb })); return; }
        const minutes = await videoMinutes(file);
        const id = crypto.randomUUID();
        const total = Math.ceil(file.size / VIDEO_CHUNK);
        cancel.current = false;
        setName(file.name);
        setProgress(0);
        startUpload(l.key);
        let failed = '';
        try {
            let res;
            // Para o Bunny: o ficheiro vai direto do browser para lá; o nosso servidor só cria o vídeo e assina o envio
            if (place === 'bunny') {
                res = await window.axios.post('/formador/videos/bunny', { name: file.name, size: file.size });
                const sent = await tusUpload(file, {
                    ...res.data, onProgress: setProgress, cancelled: () => cancel.current || activeUploads.stop,
                });
                if (!sent) return;
            }
            for (let i = 0; place !== 'bunny' && i < total; i++) {
                if (cancel.current || activeUploads.stop) { setProgress(null); return; }
                const form = new FormData();
                form.append('id', id);
                form.append('index', i);
                form.append('total', total);
                form.append('size', file.size);
                form.append('name', file.name);
                form.append('chunk', file.slice(i * VIDEO_CHUNK, (i + 1) * VIDEO_CHUNK), 'chunk');
                res = await window.axios.post('/formador/videos', form);
                setProgress((i + 1) / total);
            }
            set((x) => {
                x.url = res.data.url;
                if (minutes && !Number(x.minutes)) x.minutes = minutes;
            });
            setSwapping(false);
        } catch (e) {
            const d = e.response?.data;
            failed = d?.message && e.response.status !== 500 ? (Object.values(d.errors ?? {})[0]?.[0] ?? d.message) : t('Não foi possível carregar o vídeo. Tenta outra vez.');
            setErr(failed);
        } finally {
            endUpload(l.key, failed && t('Vídeo “:name”: :error', { name: file.name, error: failed }));
            setProgress(null);
        }
    };

    if (progress !== null) {
        return (
            <div className="flex flex-col gap-2 bg-surface p-3">
                <div className="flex items-center gap-3 text-sm">
                    <span className="min-w-0 flex-1 truncate">{t('A carregar')}{' '}<b>{name}</b>…</span>
                    <span className="font-mono text-xs font-semibold">{Math.round(progress * 100)}%</span>
                    <button type="button" onClick={() => { cancel.current = true; }} className="font-display text-[13px] font-semibold text-muted hover:text-live-ink">{t('Cancelar')}</button>
                </div>
                <div className="h-1.5 bg-track"><div className="h-full bg-accent transition-[width]" style={{ width: `${progress * 100}%` }} /></div>
                <p className="text-xs text-muted">{t('Não feches esta página até terminar.')}</p>
            </div>
        );
    }

    return (
        <div className="flex flex-col gap-1.5">
            {uploaded && (
                <div className="flex flex-wrap items-center gap-3 bg-surface p-2.5">
                    {!guid && <video src={l.url} preload="metadata" muted className="aspect-video w-[120px] bg-black object-cover" />}
                    <span className="bg-ink px-2 py-0.5 font-mono text-[12px] font-semibold uppercase text-on-ink">{t('Vídeo carregado')}</span>
                    {(canChoose || guid) && <span className="border border-line px-2 py-0.5 font-mono text-[12px] font-semibold uppercase text-muted">{guid ? t('Qualidade automática') : t('Qualidade original')}</span>}
                    {guid ? <BunnyStatus guid={guid} /> : (
                        <span className="font-mono text-[12px] font-semibold uppercase text-success-ink"><span aria-hidden="true">✓ </span>{t('Leitor t.academy')}</span>
                    )}
                    <span className="ml-auto flex gap-3">
                        {canChoose ? (
                            <button type="button" aria-expanded={swapping} onClick={() => { setPlace(videoStorage); setSwapping((s) => !s); }} className="font-display text-[13px] font-semibold text-accent-ink hover:text-ink">
                                {swapping ? t('Cancelar') : t('Trocar vídeo')}
                            </button>
                        ) : (
                            <label className="cursor-pointer font-display text-[13px] font-semibold text-accent-ink hover:text-ink">
                                {t('Trocar vídeo')}
                                <input type="file" accept="video/mp4,video/webm,.mp4,.webm" className="sr-only" onChange={(e) => { send(e.target.files[0]); e.target.value = ''; }} />
                            </label>
                        )}
                        <button type="button" onClick={() => { setSwapping(false); set((x) => { x.url = ''; x.captions = []; }); }} className="font-display text-[13px] font-semibold text-muted hover:text-live-ink">{t('Remover')}</button>
                    </span>
                </div>
            )}
            {(!uploaded || (canChoose && swapping)) && (
                <div className="border border-dashed border-line bg-surface px-3 py-2.5 focus-within:border-muted hover:border-muted">
                    <label className="flex cursor-pointer flex-wrap items-center gap-3 text-sm">
                        <span className="rounded-full bg-ink px-3 py-1.5 font-display text-xs font-bold uppercase tracking-[0.04em] text-on-ink">{t('Carregar vídeo')}</span>
                        <span className="text-muted">{t('MP4 ou WebM, até')}{' '}{videoMaxMb >= 1024 ? `${(videoMaxMb / 1024).toString().replace('.', ',')} GB` : `${videoMaxMb} MB`}</span>
                        <input type="file" accept="video/mp4,video/webm,.mp4,.webm" className="sr-only" onChange={(e) => { send(e.target.files[0]); e.target.value = ''; }} />
                    </label>
                    {canChoose && <PlacePicker name={`qualidade-${l.key}`} value={place} onChange={setPlace} />}
                </div>
            )}
            {err && <span className="text-xs font-semibold text-live-ink" role="alert">{err}</span>}
        </div>
    );
}

// PDF e imagens abrem na caixa do Material da aula; PowerPoint só para descarregar (2026-12-05). Google Slides e Forms entram por link (GoogleLinkAdd).
const ATTACH_TYPES = /\.(pdf|jpe?g|png|webp|pptx?)$/i;

// Anexos das aulas: enviados aos pedaços, como os vídeos (sem limite do servidor por pedido, com progresso)
// bare: dentro do bloco "Material didático" (sem título próprio, com a caixa grande para carregar)
function Attachments({ l, set, bare, main = bare }) {
    const { attachmentMaxMb = 100 } = usePage().props;
    const [progress, setProgress] = useState(null); // null = parado; 0..1 = a enviar
    const [name, setName] = useState('');
    const [err, setErr] = useState('');
    const [linking, setLinking] = useState(false);
    const cancel = useRef(false);

    const send = async (file) => {
        if (!file) return;
        setErr('');
        if (!ATTACH_TYPES.test(file.name)) { setErr(t('Este tipo de ficheiro não é aceite. Usa PDF, imagens (JPG, PNG, WebP) ou PowerPoint.')); return; }
        if (file.size > attachmentMaxMb * 1024 * 1024) { setErr(t('O ficheiro não pode ter mais de :mb MB.', { mb: attachmentMaxMb })); return; }
        const id = crypto.randomUUID();
        const total = Math.max(1, Math.ceil(file.size / VIDEO_CHUNK));
        cancel.current = false;
        setName(file.name);
        setProgress(0);
        startUpload(l.key);
        let failed = '';
        try {
            let res;
            for (let i = 0; i < total; i++) {
                if (cancel.current || activeUploads.stop) return;
                const form = new FormData();
                form.append('id', id);
                form.append('index', i);
                form.append('total', total);
                form.append('size', file.size);
                form.append('name', file.name);
                form.append('chunk', file.slice(i * VIDEO_CHUNK, (i + 1) * VIDEO_CHUNK), 'chunk');
                res = await window.axios.post('/formador/anexos', form);
                setProgress((i + 1) / total);
            }
            const r = res.data;
            set((x) => { x.attachments.push({ name: r.name, path: r.path, size: r.size, url: r.url }); });
        } catch (e) {
            const d = e.response?.data;
            failed = d?.message && e.response.status !== 500 ? (Object.values(d.errors ?? {})[0]?.[0] ?? d.message) : t('Não foi possível carregar o ficheiro. Tenta outra vez.');
            setErr(failed);
        } finally {
            endUpload(l.key, failed && t('Ficheiro “:name”: :error', { name: file.name, error: failed }));
            setProgress(null);
        }
    };
    const busy = progress !== null;

    return (
        <div className="flex flex-col gap-1.5">
            {!bare && (
                <span className="font-display text-[13px] font-semibold uppercase tracking-[0.04em]">
                    {main ? <>{t('Documento')}<span className="text-accent-ink"> *</span></> : t('Materiais de apoio')}
                    {!main && <span className="ml-1 font-sans text-xs font-normal normal-case tracking-normal text-muted">{t('(opcional: fichas técnicas, esquemas)')}</span>}
                </span>
            )}
            {l.attachments.map((a, i) => (
                <div key={a.path} className={`flex items-center gap-2.5 px-2.5 py-2 text-[13.5px] ${bare ? 'bg-surface' : 'bg-page'}`}>
                    <AttachTag a={a} />
                    <a href={a.url} target="_blank" rel="noopener noreferrer" className="min-w-0 truncate hover:underline">{a.name}</a>
                    <small className="shrink-0 text-muted">{GOOGLE[a.kind] ? GOOGLE[a.kind] : formatBytes(a.size)}</small>
                    <IconButton label={t('Remover ficheiro')} danger className="ml-auto" onClick={() => set((x) => { x.attachments.splice(i, 1); })}>✕</IconButton>
                </div>
            ))}
            {busy && (
                <div className="flex flex-col gap-2 bg-surface p-3">
                    <div className="flex items-center gap-3 text-sm">
                        <span className="min-w-0 flex-1 truncate">{t('A carregar')}{' '}<b>{name}</b>…</span>
                        <span className="font-mono text-xs font-semibold">{Math.round(progress * 100)}%</span>
                        <button type="button" onClick={() => { cancel.current = true; }} className="font-display text-[13px] font-semibold text-muted hover:text-live-ink">{t('Cancelar')}</button>
                    </div>
                    <div className="h-1.5 bg-track"><div className="h-full bg-accent transition-[width]" style={{ width: `${progress * 100}%` }} /></div>
                </div>
            )}
            {l.attachments.length < 20 && !busy && !linking && (
                <div className={main ? 'grid gap-2 sm:grid-cols-2' : 'flex flex-wrap gap-x-5'}>
                <label className={main
                    ? 'block cursor-pointer border-[1.5px] border-dashed border-line bg-surface p-4 text-center text-sm text-muted hover:border-accent hover:text-ink'
                    : 'cursor-pointer self-start py-1 font-display text-[13.5px] font-semibold text-accent-ink hover:text-ink'}>
                    <input type="file" className="sr-only" accept=".pdf,.jpg,.jpeg,.png,.webp,.ppt,.pptx"
                        onChange={(e) => { send(e.target.files[0]); e.target.value = ''; }} />
                    {main ? <><b className="text-ink">{t('Carregar ficheiro')}</b>{' '}{t('· PDF, imagens ou PowerPoint · até :mb MB', { mb: attachmentMaxMb })}</> : t('+ Anexar ficheiro')}
                </label>
                <button type="button" onClick={() => setLinking(true)} className={main
                    ? 'border-[1.5px] border-dashed border-line bg-surface p-4 text-center text-sm text-muted hover:border-accent hover:text-ink'
                    : 'self-start py-1 font-display text-[13.5px] font-semibold text-accent-ink hover:text-ink'}>
                    {main ? <><b className="text-ink">{t('+ Link do Google')}</b>{' '}{t('· Google Slides ou Google Forms')}</> : t('+ Link do Google')}
                </button>
                </div>
            )}
            {linking && (
                <GoogleLinkAdd onCancel={() => setLinking(false)} has={(path) => l.attachments.some((a) => a.path === path)}
                    onAdd={(a) => { set((x) => { x.attachments.push(a); }); setLinking(false); }} />
            )}
            {err && <p className="text-[13px] text-live-ink">{err}</p>}
            <a href="/formador/guia-pdf" target="_blank" rel="noopener" className="self-start py-1 text-[13px] font-semibold text-muted underline underline-offset-4 hover:text-ink">
                {t('Como fazer um PDF que todos conseguem ler')}<span className="sr-only"> {t('(abre num separador novo)')}</span>
            </a>
        </div>
    );
}

const GOOGLE = { slides: 'Google Slides', forms: 'Google Forms' };

// Etiqueta do anexo na lista do editor: o tipo do ficheiro, ou Slides/Forms com a cor do Google
function AttachTag({ a }) {
    const cls = a.kind === 'slides' ? 'bg-[#E8A400] text-white' : a.kind === 'forms' ? 'bg-[#6C4BC4] text-white' : 'bg-ink text-on-ink';
    const label = a.kind === 'slides' ? 'Slides' : a.kind === 'forms' ? 'Forms' : a.name.split('.').pop();
    return <span className={`shrink-0 px-1.5 py-0.5 font-mono text-[12px] font-bold uppercase ${cls}`}>{label}</span>;
}

/**
 * «+ Link do Google» (2026-12-05): o formador cola o link de um Google Slides ou Forms; o servidor confirma o tipo, se o
 * Google o abre sem login e sugere o nome. Só se adiciona quando está partilhado (ou quando o Google não respondeu).
 */
function GoogleLinkAdd({ onAdd, onCancel, has }) {
    const [url, setUrl] = useState('');
    const [res, setRes] = useState(null); // null | 'wait' | { … resposta do servidor } | { error }
    const [name, setName] = useState('');
    const input = useRef(null);
    useEffect(() => { input.current?.focus(); }, []);
    useEffect(() => {
        const v = url.trim();
        if (!v) { setRes(null); return undefined; }
        setRes('wait');
        let live = true;
        const timer = setTimeout(() => {
            window.axios.post('/formador/links/google', { url: v })
                .then(({ data }) => { if (!live) return; setRes(data); setName(data.title || GOOGLE[data.kind]); })
                .catch((e) => { if (live) setRes({ error: e.response?.status === 422 ? (e.response.data?.message ?? t('Este link não abre na aula.')) : t('Não foi possível confirmar o link. Tenta outra vez.') }); });
        }, 450);
        return () => { live = false; clearTimeout(timer); };
    }, [url]);

    const dup = res?.path && has(res.path);
    const canAdd = res?.path && !dup && (res.status === 'ok' || res.status === 'unknown');
    const add = () => canAdd && onAdd({ name: name.trim() || GOOGLE[res.kind], path: res.path, size: 0, url: res.url, kind: res.kind });
    const what = res?.kind && GOOGLE[res.kind];

    return (
        <div className="flex flex-col gap-2.5 bg-surface p-3 ring-[1.5px] ring-inset ring-ink">
            <div className="flex gap-2">
                <input ref={input} className={inputCls} value={url} onChange={(e) => setUrl(e.target.value)} maxLength={500}
                    placeholder={t('Cola aqui o link (docs.google.com/…)')} aria-label={t('Link do Google Slides ou Google Forms')}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } if (e.key === 'Escape') onCancel(); }} />
                <button type="button" className="ui-btn ui-btn-line" onClick={onCancel}>{t('Cancelar')}</button>
            </div>
            {res === 'wait' && <p className="bg-page px-3 py-2 text-[13px] text-muted" role="status">{t('A confirmar com o Google se o link está partilhado…')}</p>}
            {res?.error && <p className="bg-[#FBE7E3] px-3 py-2 text-[13px] text-[#7A2112]" role="alert"><b>{t('Este link não abre na aula.')}</b>{' '}{res.error}</p>}
            {dup && <p className="bg-[#FFF4D6] px-3 py-2 text-[13px] text-[#6B4A00]" role="alert">{t('Este link já está nesta aula.')}</p>}
            {!dup && res?.status === 'private' && (
                <p className="bg-[#FFF4D6] px-3 py-2 text-[13px] text-[#6B4A00]" role="alert">
                    <b>{t(':what · ainda não está partilhado.', { what })}</b>{' '}
                    {t('O Google pede login para o abrir, por isso os alunos não o veriam. Em Partilhar, escolhe «Qualquer pessoa com o link» e cola o link outra vez.')}
                </p>
            )}
            {!dup && res?.status === 'missing' && <p className="bg-[#FBE7E3] px-3 py-2 text-[13px] text-[#7A2112]" role="alert">{t('O Google não encontrou este ficheiro. Confirma o link.')}</p>}
            {!dup && res?.status === 'ok' && (
                <p className="bg-[#E3F3E9] px-3 py-2 text-[13px] text-[#14532D]" role="status">
                    <b>{t('✓ :what · partilhado.', { what })}</b>{' '}
                    {res.kind === 'forms' ? t('Abre na caixa do Material. As respostas ficam no teu Google e não contam para a nota.') : t('Abre na caixa do Material, com setas para passar os diapositivos.')}
                </p>
            )}
            {!dup && res?.status === 'unknown' && (
                <p className="bg-page px-3 py-2 text-[13px] text-text" role="status">
                    <b>{what}.</b>{' '}{t('Não conseguimos confirmar com o Google se está partilhado. Confirma que escolheste «Qualquer pessoa com o link».')}
                </p>
            )}
            {canAdd && (
                <div className="flex flex-wrap items-end gap-2">
                    <label className="flex min-w-[220px] flex-1 flex-col gap-1 text-xs font-semibold">
                        {t('Nome que o aluno vê')}
                        <input className={inputCls} value={name} maxLength={190} onChange={(e) => setName(e.target.value)}
                            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
                    </label>
                    <button type="button" className="ui-btn ui-btn-accent" onClick={add}>{t('Adicionar à aula')}</button>
                </div>
            )}
            <p className="text-xs text-muted">{t('No Google, em Partilhar, escolhe «Qualquer pessoa com o link» (leitor). Nos Forms, desliga «Recolher endereços de email» se não precisares deles.')}</p>
        </div>
    );
}
