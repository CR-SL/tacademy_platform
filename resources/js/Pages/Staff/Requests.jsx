import { Head, Link, router, useForm } from '@inertiajs/react';
import { useMemo, useState } from 'react';
import StudentLayout from '@/Layouts/StudentLayout';
import MembersEditor from '@/Components/Teams/MembersEditor';
import { Box, btn, Chip, Drawer, FlashToast, inputCls, PageHead, Tabs, Td, Th } from '@/Components/Teams/ui';
import { Field, useConfirm } from '@/Components/ui';
import HintChip from '@/Components/ui/HintChip';
import { IconPlus, PickBox, PickHead, usePick } from '@/Components/ui/pick';

import { t } from '@/i18n';

// O vermelho fica só para o que está atrasado (lote 9)
const tone = { novo: 'mut', em_esclarecimento: 'info', aguardar_pagamento: 'warn', pago: 'ok', equipa_criada: 'dark', concluido: 'mut', cancelado: 'mut' };
const FLOW = ['novo', 'em_esclarecimento', 'aguardar_pagamento', 'pago', 'equipa_criada', 'concluido'];

// O que quer dizer cada estado: aparece no balão da etiqueta
const meaning = () => ({
    novo: t('Acabou de chegar. Falta alguém responder.'),
    em_esclarecimento: t('Já respondemos e a conversa continua.'),
    aguardar_pagamento: t('Falta o cliente pagar. Não conta como atrasado.'),
    pago: t('Falta dar o acesso ou criar a equipa.'),
    equipa_criada: t('A empresa já tem a equipa e os convites.'),
    concluido: t('Não falta fazer nada.'),
    cancelado: t('O pedido foi anulado.'),
});

const VIEWS = {
    abertos: (r) => r.open,
    meus: (r) => r.open && r.mine,
    atribuir: (r) => r.open && !r.assignee,
    atrasados: (r) => r.late,
    todos: () => true,
};
const CLOSED = ['concluido', 'cancelado'];

// "Pedidos" do Gestor de Cursos e do admin.
export default function Requests({ requests, open, statuses, kinds, changeTypes, courses }) {
    // Os Pendentes do Início abrem a lista já filtrada (?vista=atrasados&estado=novo)
    const query = new URLSearchParams(window.location.search);
    const [view, setView] = useState(VIEWS[query.get('vista')] ? query.get('vista') : 'abertos');
    const [state, setState] = useState(statuses[query.get('estado')] ? query.get('estado') : '');
    const [selected, setSelected] = useState(open);
    const [creating, setCreating] = useState(false);

    const rows = useMemo(() => {
        const list = requests.filter((r) => VIEWS[view](r) && (!state || r.status === state));
        return view === 'atrasados' ? list.reverse() : list; // nos atrasados, o mais antigo primeiro
    }, [requests, view, state]);
    const current = requests.find((r) => r.id === selected);
    const views = [['abertos', t('Abertos')], ['meus', t('Meus')], ['atribuir', t('Por atribuir')], ['atrasados', t('Atrasados')], ['todos', t('Todos')]]
        .map(([k, label]) => [k, label, requests.filter(VIEWS[k]).length]);
    const states = meaning();

    // Só se escolhem os que ainda não têm responsável
    const free = useMemo(() => rows.filter((r) => r.open && !r.assignee).map((r) => r.id), [rows]);
    const pick = usePick(free);
    const [taking, setTaking] = useState(false);
    const take = (ids) => router.post('/gestao/pedidos/atribuir', { ids }, {
        preserveScroll: true, preserveState: true,
        onStart: () => setTaking(true), onFinish: () => setTaking(false), onSuccess: pick.clear,
    });

    // Um estado fechado só existe em "Todos"
    const pickState = (s) => {
        setState(s);
        if (CLOSED.includes(s)) setView('todos');
    };
    // A vista escolhida fica à vista quando a linha desliza
    const pickView = (v) => {
        setView(v);
        if (v !== 'todos' && CLOSED.includes(state)) setState('');
        requestAnimationFrame(() => document.querySelector('.rq-tabs [aria-pressed="true"]')?.scrollIntoView({ inline: 'center', block: 'nearest' }));
    };

    return (
        <StudentLayout>
            <Head title={t('Pedidos')} />
            <PageHead title={t('Pedidos')} sub={t('Esclarecimentos, compras de cursos e alterações pedidas pelos team leaders.')} />
            {/* No telemóvel e no tablet ao alto: uma linha que se arrasta para o lado (2026-12-28) */}
            <div className="rq-bar">
                <Tabs className="rq-tabs" label={t('Ver pedidos')} items={views} value={view} onChange={pickView} />
                <select className="rq-state" aria-label={t('Filtrar por estado')} value={state} onChange={(e) => pickState(e.target.value)}>
                    <option value="">{t('Todos os estados')}</option>
                    {Object.entries(statuses).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
                </select>
            </div>

            <div className="bg-surface px-3.5 py-2 max-[900px]:bg-transparent max-[900px]:p-0">
                {rows.length ? (
                    <div className="overflow-x-auto">
                        <table className="bo-cards w-full border-collapse text-[15px]">
                            <thead><tr className={pick.list.length ? 'pk-head' : undefined}><Th>
                                {pick.list.length ? (
                                    <PickHead count={pick.list.length === 1 ? t('1 escolhido') : t(':n escolhidos', { n: pick.list.length })} onClear={pick.clear}>
                                        <button type="button" className="pk-act" disabled={taking} onClick={() => take(pick.list)}><IconPlus />{pick.list.length === 1 ? t('Ficar com este') : t('Ficar com estes')}</button>
                                    </PickHead>
                                ) : '#'}
                            </Th><Th>{t('Pedido')}</Th><Th>{t('Tipo')}</Th><Th className="hidden lg:table-cell">{t('Curso')}</Th><Th>{t('Estado')}</Th><Th className="hidden md:table-cell">{t('Responsável')}</Th><Th className="hidden md:table-cell">{t('Recebido')}</Th></tr></thead>
                            <tbody>
                                {rows.map((r) => (
                                    <tr key={r.id} onClick={() => setSelected(r.id)} className={`cursor-pointer hover:bg-page ${pick.has(r.id) ? 'pk-on' : ''}`}>
                                        <Td className="c-off font-mono text-xs text-muted">
                                            {free.includes(r.id) ? <PickBox pick={pick} id={r.id} label={t('Escolher o pedido #:id de :name', { id: r.id, name: r.company || r.name })}>{r.id}</PickBox> : r.id}
                                        </Td>
                                        <Td className="c-main">
                                            <button type="button" className="text-left" onClick={() => setSelected(r.id)}>
                                                <b className="block font-semibold">{r.company || r.name}</b>
                                                <small className="text-[12.5px] text-muted">{r.company ? r.name : r.type === 'particular' ? t('Particular') : r.email}<span className="min-[901px]:hidden"> · #{r.id}</span></small>
                                            </button>
                                        </Td>
                                        <Td l={t('Tipo')}>{r.kind === 'alteracao' ? <Chip tone="dark">{kinds[r.kind]}</Chip> : kinds[r.kind]}</Td>
                                        <Td className="c-wide hidden lg:table-cell">
                                            {r.minutes ? t(':n min de avatar · :course', { n: r.minutes, course: r.course?.title }) : r.course?.title ?? (r.change_type ? changeTypes[r.change_type] : '—')}
                                            {r.packs ? <span className="text-muted"> · {r.packs === 1 ? t('1 pack') : t(':n packs', { n: r.packs })}</span> : null}
                                        </Td>
                                        <Td className="c-chip"><HintChip tone={tone[r.status]} text={states[r.status]}>{statuses[r.status]}</HintChip></Td>
                                        <Td l={t('Responsável')} className="hidden md:table-cell">{r.assignee ?? (r.open ? (
                                            <button type="button" className="pk-act pk-tap" disabled={taking} aria-label={t('Ficar com o pedido #:id de :name', { id: r.id, name: r.company || r.name })}
                                                onClick={(e) => { e.stopPropagation(); take([r.id]); }}><IconPlus />{t('Ficar com este')}</button>
                                        ) : <span className="text-muted">—</span>)}</Td>
                                        <Td l={t('Recebido')} className="hidden whitespace-nowrap text-muted md:table-cell"><span title={r.date} className={r.late ? 'font-semibold text-live-ink' : undefined}>{r.ago}{r.late && ` · ${t('atrasado')}`}</span></Td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                ) : <p className="px-4 py-10 text-center text-muted">{t('Sem pedidos nesta vista.')}</p>}
            </div>

            {current && !creating && (
                <RequestDrawer key={current.id} r={current} statuses={statuses} kinds={kinds} changeTypes={changeTypes} onClose={() => setSelected(null)} onCreateTeam={() => setCreating(true)} />
            )}
            {current && creating && <CreateTeam r={current} courses={courses} onClose={() => setCreating(false)} />}
            <FlashToast />
        </StudentLayout>
    );
}

function RequestDrawer({ r, statuses, kinds, changeTypes, onClose, onCreateTeam }) {
    const reply = useForm({ body: '' });
    const isChange = r.kind === 'alteracao';
    const minutes = r.kind === 'minutos';
    const personal = (r.kind === 'compra' || minutes) && r.type === 'particular';
    const stateOptions = isChange || r.kind === 'esclarecimento' ? ['novo', 'em_esclarecimento', 'concluido', 'cancelado'] : Object.keys(statuses);
    const patch = (data) => router.patch(`/gestao/pedidos/${r.id}`, data, { preserveScroll: true, preserveState: true });

    const send = (e) => {
        e.preventDefault();
        reply.post(`/gestao/pedidos/${r.id}/responder`, { preserveScroll: true, preserveState: true, onSuccess: () => reply.reset() });
    };
    const [confirm, confirmDialog] = useConfirm();
    // Compra pessoal ou de minutos ainda por autorizar. Com dinheiro envolvido, só com a referência do pagamento.
    const authorizable = personal && ['aguardar_pagamento', 'pago'].includes(r.status);
    const pay = useForm({ payment_ref: r.payment_ref ?? '' });
    const missingRef = r.needs_payment && !pay.data.payment_ref.trim();
    const authorize = async () => {
        if (missingRef) {
            pay.setError('payment_ref', t('Escreve a referência do pagamento (MB Way, transferência, fatura…) antes de autorizar.'));
            document.getElementById('payment_ref')?.focus();
            return;
        }
        const body = minutes ? t('Recebe :n minutos de avatar no curso “:v1”.', { n: r.minutes, v1: r.course?.title }) : t('Passa a ter acesso ao curso “:v1”.', { v1: r.course?.title });
        if (await confirm({ title: t('Autorizar o acesso de :name?', { name: r.name }), body, action: t('Autorizar o acesso') })) {
            pay.post(`/gestao/pedidos/${r.id}/autorizar`, { preserveScroll: true, preserveState: true });
        }
    };

    return (
        <Drawer
            sub={t('Pedido #:id · :v2:v3', { id: r.id, v2: kinds[r.kind], v3: personal ? t(' (pessoal)') : '' })}
            title={r.company || r.name}
            onClose={onClose}
            footer={
                <>
                    <select aria-label={t('Estado do pedido')} className={`${inputCls} w-auto`} value={r.status} onChange={(e) => patch({ status: e.target.value })}>
                        {stateOptions.map((s) => <option key={s} value={s}>{statuses[s]}</option>)}
                    </select>
                    {!r.mine && <button type="button" className={btn.small} onClick={() => patch({ assign: true })}>{t('Atribuir a mim')}</button>}
                    <span className="flex-1" />
                    {r.kind === 'compra' && !personal && r.status === 'pago' && !r.team && (
                        <button type="button" className={btn.accent} onClick={onCreateTeam}>{t('Criar equipa ▶')}</button>
                    )}
                    {authorizable && (
                        <button type="button" className={btn.accent} onClick={authorize} disabled={pay.processing}>{t('Autorizar acesso ▶')}</button>
                    )}
                    {r.team && (
                        <Link href={`/gestao/equipas/${r.team.ulid}`} className={btn.dark}>{isChange ? t('Abrir equipa ▶') : t('Ver equipa ▶')}</Link>
                    )}
                </>
            }
        >
            {!isChange && r.kind === 'compra' && !personal && (
                <div className="flex flex-wrap gap-1">
                    {FLOW.map((s, i) => {
                        const idx = FLOW.indexOf(r.status);
                        return (
                            <span key={s} className={`px-2 py-1 font-mono text-[10.5px] font-semibold uppercase tracking-[0.04em] ${
                                i < idx ? 'bg-ink text-on-ink' : i === idx ? 'bg-accent text-on-accent' : 'bg-surface2 text-muted'
                            }`}>{statuses[s]}</span>
                        );
                    })}
                </div>
            )}
            {authorizable && (
                <div className="flex flex-col gap-3 bg-accent/15 px-4 py-3 text-sm">
                    <p>{r.needs_payment
                        ? (minutes
                            ? t('O pagamento pela plataforma ainda não está ativo. Envia ao aluno os dados de pagamento (responde em baixo) e, quando o pagamento chegar, escreve a referência e autoriza: os minutos entram no curso do aluno.')
                            : t('O pagamento pela plataforma ainda não está ativo. Envia ao aluno os dados de pagamento (responde em baixo) e, quando o pagamento chegar, escreve a referência e autoriza: o aluno passa a ter o curso.'))
                        : t('Curso gratuito: ao autorizar, o aluno passa a ter o curso.')}</p>
                    {r.amount > 0 && <p><b>{t('Valor')}:</b> {r.amount.toLocaleString('pt-PT', { style: 'currency', currency: 'EUR' })}</p>}
                    {r.needs_payment && (
                        <Field id="payment_ref" label={t('Referência do pagamento')} hint={t('Ex.: MB Way 912 345 678 · 12/11, transferência, n.º da fatura.')} error={pay.errors.payment_ref} required>
                            <input id="payment_ref" className={inputCls} maxLength={120} value={pay.data.payment_ref}
                                onChange={(e) => { pay.setData('payment_ref', e.target.value); pay.clearErrors('payment_ref'); }} />
                        </Field>
                    )}
                </div>
            )}
            {personal && r.payment_ref && !authorizable && (
                <p className="text-sm"><span className="text-muted">{t('Referência do pagamento')}:</span> {r.payment_ref}</p>
            )}

            <Box title={t('Contacto')}>
                <dl className="grid grid-cols-[110px_1fr] gap-x-3.5 gap-y-1.5 text-sm">
                    <dt className="text-muted">{t('Nome')}</dt><dd>{r.name}</dd>
                    <dt className="text-muted">{t('Email')}</dt><dd className="break-all">{r.email}</dd>
                    {r.phone && <><dt className="text-muted">{t('Telefone')}</dt><dd>{r.phone}</dd></>}
                    {r.company && <><dt className="text-muted">{t('Empresa')}</dt><dd>{r.company}</dd></>}
                    {r.nif && <><dt className="text-muted">{t('NIF')}</dt><dd>{r.nif}</dd></>}
                    {r.team_size && <><dt className="text-muted">{t('Nº pessoas')}</dt><dd>{r.team_size}</dd></>}
                    {r.course && <><dt className="text-muted">{t('Curso')}</dt><dd>{r.course.title}</dd></>}
                    {r.minutes && <><dt className="text-muted">{t('Avatar')}</dt><dd>{t(':n minutos', { n: r.minutes })}</dd></>}
                    {r.packs && <><dt className="text-muted">{isChange ? t('Pedido') : t('Packs')}</dt><dd>{r.packs}{' '}{t('× 10 lugares')}</dd></>}
                    {r.change_type && <><dt className="text-muted">{t('Alteração')}</dt><dd><b>{changeTypes[r.change_type]}</b></dd></>}
                    <dt className="text-muted">{t('Recebido')}</dt><dd>{r.date}</dd>
                </dl>
            </Box>

            {r.people.length > 0 && (
                <Box title={isChange ? (r.change_type === 'retirar' ? t('Pessoa a retirar') : t('Pessoa a adicionar')) : t('Alunos indicados (:length)', { length: r.people.length })}>
                    {r.people.map((p) => (
                        <div key={p.email} className="flex justify-between gap-3 border-b border-line py-1.5 text-sm last:border-0">
                            <span>{p.name}</span><span className="break-all text-muted">{p.email}</span>
                        </div>
                    ))}
                </Box>
            )}

            <Box title={t('Conversa')}>
                <div className="flex flex-col gap-2">
                    {r.messages.length ? r.messages.map((m, i) => (
                        <div key={i} className={`px-3.5 py-3 text-sm ${m.staff ? 'ml-8 bg-accent/10' : 'bg-page'}`}>
                            <p className="mb-1 flex justify-between gap-3 font-display text-[12.5px] font-semibold">{m.author}<small className="font-sans font-normal text-muted">{m.when}</small></p>
                            <p className="whitespace-pre-line">{m.body}</p>
                        </div>
                    )) : <span className="text-muted">{t('Sem mensagens.')}</span>}
                </div>
                <form onSubmit={send} className="mt-3 flex flex-col gap-2">
                    <label htmlFor="reply" className="font-display text-[12.5px] font-semibold uppercase tracking-[0.04em]">{t('Responder')}</label>
                    <textarea id="reply" rows={4} className={inputCls} value={reply.data.body} maxLength={5000}
                        placeholder={t('A resposta é enviada por email para :email', { email: r.email })} onChange={(e) => reply.setData('body', e.target.value)} />
                    {reply.errors.body && <span className="text-[13px] text-live-ink">{reply.errors.body}</span>}
                    <button type="submit" disabled={reply.processing || !reply.data.body.trim()} className={`${btn.line} self-end disabled:opacity-45`}>
                        {reply.processing ? t('A enviar…') : t('Enviar resposta')}
                    </button>
                </form>
            </Box>
            {confirmDialog}
        </Drawer>
    );
}

function CreateTeam({ r, courses, onClose }) {
    const initial = r.people.length ? r.people : [{ name: r.name, email: r.email }];
    const [people, setPeople] = useState(initial);
    const [leader, setLeader] = useState(initial[0]?.email ?? '');
    const [company, setCompany] = useState(r.company ?? '');
    const [nif, setNif] = useState(r.nif ?? '');
    const [packs, setPacks] = useState(r.packs || Math.max(1, Math.ceil(initial.length / 10)));
    const [courseIds, setCourseIds] = useState(r.course?.id ? [r.course.id] : []);
    const [errors, setErrors] = useState({});
    const [busy, setBusy] = useState(false);

    const submit = () => {
        setBusy(true);
        router.post(`/gestao/pedidos/${r.id}/equipa`, { company, nif, packs, course_ids: courseIds, people, leader }, {
            onError: setErrors,
            onFinish: () => setBusy(false),
        });
    };

    return (
        <Drawer
            sub={t('Criar equipa · pedido #:id', { id: r.id })}
            title={company || t('Nova equipa')}
            onClose={onClose}
            footer={
                <>
                    <span className="text-[13px] text-muted">{t('Ao criar, o pedido passa a “Equipa criada” e são enviados os convites.')}</span>
                    <span className="flex-1" />
                    <button type="button" className={btn.accent} disabled={busy || people.length > packs * 10} onClick={submit}>
                        {busy ? t('A criar…') : t('Criar equipa e enviar convites')}
                    </button>
                </>
            }
        >
            <Box title={t('Empresa')}>
                <div className="grid gap-3 sm:grid-cols-[1fr_160px]">
                    <label className="flex flex-col gap-1.5 text-sm">
                        <span className="font-display text-[12.5px] font-semibold uppercase tracking-[0.04em]">{t('Nome')}</span>
                        <input className={inputCls} value={company} maxLength={150} onChange={(e) => setCompany(e.target.value)} />
                        {errors.company && <span className="text-live-ink">{errors.company}</span>}
                    </label>
                    <label className="flex flex-col gap-1.5 text-sm">
                        <span className="font-display text-[12.5px] font-semibold uppercase tracking-[0.04em]">{t('NIF')}</span>
                        <input className={inputCls} value={nif} maxLength={20} onChange={(e) => setNif(e.target.value)} />
                    </label>
                </div>
            </Box>
            <Box title={t('Cursos e lugares')}>
                <label className="mb-3 flex items-center gap-3 text-sm">
                    <span className="font-display text-[12.5px] font-semibold uppercase tracking-[0.04em]">{t('Packs de 10 lugares')}</span>
                    <input type="number" min="1" max="50" className={`${inputCls} w-24`} value={packs} onChange={(e) => setPacks(Math.max(1, parseInt(e.target.value, 10) || 1))} />
                </label>
                <div className="flex flex-col gap-1">
                    {courses.map((c) => (
                        <label key={c.id} className="flex items-center gap-2 text-sm">
                            <input type="checkbox" className="text-accent focus:ring-ink" checked={courseIds.includes(c.id)}
                                onChange={(e) => setCourseIds(e.target.checked ? [...courseIds, c.id] : courseIds.filter((x) => x !== c.id))} />
                            {c.title}
                        </label>
                    ))}
                </div>
                {errors.course_ids && <p className="mt-2 text-sm text-live-ink">{t('Escolhe pelo menos um curso.')}</p>}
                <p className="mt-2 text-[12.5px] text-muted">{t('Todos os membros da equipa têm acesso a todos os cursos escolhidos.')}</p>
            </Box>
            <MembersEditor people={people} setPeople={setPeople} leader={leader} setLeader={setLeader} seats={packs * 10} errors={errors} />
        </Drawer>
    );
}
