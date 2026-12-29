import { Head, usePage } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import StudentLayout from '@/Layouts/StudentLayout';
import { LEARN_SPOTS, learningBoxes, pendingSummary, Welcome } from '@/Components/Home/learningBoxes';
import { ADMIN_START, place, workBoxes } from '@/Components/Home/workBoxes';
import MessagesPanel from '@/Components/Panels/MessagesPanel';
import PanelBoard, { PanelsMenu } from '@/Components/Panels/PanelBoard';
import PendingPanel, { PendingAll, PendingCards } from '@/Components/Panels/PendingPanel';
import usePanelBoard from '@/Components/Panels/usePanelBoard';

import { t } from '@/i18n';

// Início (2026-11-10): uma só página para todos os perfis, em caixas que se arrastam, redimensionam,
// minimizam e escondem. Cada caixa só chega do servidor a quem tem a permissão dela:
// as de aprender ("Fazer cursos") em learningBoxes, as de trabalho em workBoxes.

function greeting() {
    const h = new Date().getHours();
    return h < 12 ? t('Bom dia') : h < 20 ? t('Boa tarde') : t('Boa noite');
}

// Ordem inicial quando há trabalho (as caixas de aprender, se as houver, vêm a seguir)
const WORK_ORDER = ['pendentes', 'semana', 'atencao', 'pedidos', 'compras', 'resumo', 'catalogo', 'pessoas', 'equipas', 'vistos', 'novo', 'rascunhos', 'ensino', 'avaliacoes', 'mensagens'];
// Formador (lote 11): primeiro o que precisa dele, depois os cursos
const TEACH_ORDER = ['pendentes', 'novo', 'rascunhos', 'ensino', 'mensagens', 'avaliacoes'];
// Ordem das caixas do aluno no menu dos painéis e no telemóvel (uma só coluna)
const LEARN_ORDER = ['equipa', 'continuar', 'pendentes', 'cursos', 'documentos', 'avatar', 'mensagens', 'resultados', 'notas', 'sugestoes', 'pausa'];

// Disposições prontas do aluno (lote 8): [coluna, linha, largura, altura]. A "Essencial" é a inicial; as outras caixas
// abrem-se em Painéis visíveis. A "Completa" é a que havia antes, com os lugares de LEARN_SPOTS e learningBoxes.
const TOP = { continuar: [0, 0, 13, 12], cursos: [13, 0, 6, 12], avatar: [19, 0, 5, 12] };
const ESSENTIAL = { ...TOP, pendentes: [0, 12, 24, 6] };
const STUDY = { ...TOP, notas: [0, 12, 14, 10], documentos: [14, 12, 10, 10] };

export default function Dashboard(props) {
    const { learns, pending, messages, starter = [], savedLayout } = props;
    const [best, setBest] = useState(0);
    const [allPending, setAllPending] = useState(false);
    const { auth } = usePage().props;
    const firstName = (auth?.user?.name ?? '').split(' ')[0];
    const startWith = new URLSearchParams(window.location.search).get('conversa');

    const work = workBoxes(props);
    const { equipa, ...workOnly } = work;
    const learning = learns ? learningBoxes(props, { best, setBest }) : {};
    const hasWork = Object.keys(workOnly).length > 0;

    const common = {
        pendentes: {
            title: t('Pendentes'), w: 8, h: 11,
            label: t('Pendentes · :length', { length: pending.length }),
            summary: pendingSummary(pending) ?? (pending.length ? t(':n por fazer', { n: pending.length }) : t('Nada por fazer')),
            body: <PendingPanel pending={pending} />,
        },
    };
    if (messages) {
        const unread = messages.threads.reduce((n, tx) => n + (tx.unread > 0 ? 1 : 0), 0);
        common.mensagens = {
            title: t('Mensagens'), w: 8, h: 12,
            label: unread ? t('Mensagens · :unread por ler', { unread }) : t('Mensagens'),
            summary: messages.threads[0] ? `${messages.threads[0].name}, ${messages.threads[0].when}` : t('Sem mensagens'),
            body: <MessagesPanel
                key={startWith ?? ''}
                messages={messages}
                startWith={startWith}
                empty={learns ? undefined : t('Ainda não tens mensagens. Quando um aluno te escrever sobre um curso, a conversa aparece aqui.')}
            />,
        };
    }

    const defs = { ...common, ...work, ...learning };
    const teaches = !!defs.ensino && !defs.catalogo;
    if (teaches) {
        // "Precisa de ti": os mesmos cartões dos Pendentes do aluno, com o pormenor sempre à vista
        Object.assign(defs.pendentes, {
            title: t('Precisa de ti'), w: 16, h: 8,
            label: pending.length ? t('Precisa de ti · :n', { n: pending.length }) : t('Precisa de ti'),
            summary: pending[0]?.title ?? t('Nada por fazer'),
            mini: <PendingAll pending={pending} all={allPending} onToggle={() => setAllPending((v) => !v)} />,
            body: <PendingCards pending={pending} all={allPending} details />,
        });
    }
    const order = hasWork
        ? [...new Set([...(teaches ? TEACH_ORDER : WORK_ORDER), ...LEARN_ORDER])]
        : LEARN_ORDER;
    let presets;
    if (!hasWork) {
        // Só aprender: abre com a disposição Essencial; a equipa do team leader fica em cima
        Object.assign(defs.pendentes, LEARN_SPOTS.pendentes, {
            minW: 6, minH: 6,
            label: t('Pendentes'),
            mini: <PendingAll pending={pending} all={allPending} onToggle={() => setAllPending((v) => !v)} />,
            body: <PendingCards pending={pending} all={allPending} />,
        });
        if (defs.mensagens) Object.assign(defs.mensagens, LEARN_SPOTS.mensagens);
        if (equipa) {
            Object.entries(defs).forEach(([id, d]) => { if (id !== 'equipa') d.y += equipa.h; });
            Object.assign(equipa, { x: 0, y: 0 });
        }
        const spots = (list) => Object.fromEntries([
            ...(equipa ? [['equipa', [0, 0, equipa.w, equipa.h]]] : []),
            ...Object.entries(list).filter(([id]) => defs[id]).map(([id, [x, y, w, h]]) => [id, [x, y + (equipa?.h ?? 0), w, h]]),
        ]);
        const essential = spots(ESSENTIAL);
        presets = [
            { label: t('Essencial'), spots: essential },
            { label: t('Estudo'), spots: spots(STUDY) },
            { label: t('Completa'), spots: Object.fromEntries(Object.entries(defs).map(([id, d]) => [id, [d.x, d.y, d.w, d.h]])) },
        ];
        Object.entries(defs).forEach(([id, d]) => {
            if (!essential[id]) { d.hidden = true; return; }
            [d.x, d.y, d.w, d.h] = essential[id];
        });
    } else {
        // Com trabalho: filas pela ordem de cada perfil; o admin (todas as permissões) começa só com algumas
        if (auth?.role === 'admin') Object.entries(defs).forEach(([id, d]) => { d.hidden = !ADMIN_START.includes(id); });
        place(order, defs);
    }
    const panels = Object.fromEntries(order.filter((id) => defs[id]).map((id) => [id, defs[id]]));

    const board = usePanelBoard({ view: 'inicio', panels, saved: savedLayout, presets });

    // "Ler a mensagem" e "Perguntar ao formador" (?conversa=…) abrem a caixa Mensagens, se estiver fechada
    useEffect(() => {
        if (startWith && panels.mensagens && board.layout.hidden.includes('mensagens')) board.show('mensagens', false);
    }, [startWith]);

    // Primeiro uso de quem só aprende: sem cursos, tarefas, conversas nem equipa, o Início é só boas-vindas
    if (learns && !hasWork && !equipa && !props.courses.length && !pending.length && !messages?.threads.length) {
        return (
            <StudentLayout>
                <Head title={t('Início')} />
                <Welcome firstName={firstName} starter={starter} />
            </StudentLayout>
        );
    }

    const failing = props.failing ?? 0; // resultados de alunos que ainda não passaram (formador)
    const todoLine = pendingSummary(pending) ?? (pending.length ? t(':n por fazer', { n: pending.length }) : null);
    const summaryLine = [teaches && pending.length ? t(':n por ver', { n: pending.length }) : todoLine, !teaches && failing > 0 && (failing === 1 ? t('1 resultado por passar') : t(':n resultados por passar', { n: failing }))]
        .filter(Boolean).join(' · ') || (props.resume || hasWork ? t('Tudo em dia') : null);
    const hello = (
        <>
            <h1 className="pn-disp">{greeting()}{firstName ? `, ${firstName}` : ''}.</h1>
            {summaryLine && <p>{summaryLine}</p>}
        </>
    );

    return (
        <StudentLayout navTools={(
            <>
                {/* Cumprimento e resumo na barra, ao lado de Painéis visíveis (2026-11-10) */}
                <div className="pn-hello">{hello}</div>
                <PanelsMenu board={board} />
            </>
        )}>
            <Head title={t('Início')} />
            {/* Janelas estreitas: a barra não tem espaço, o cumprimento fica por cima das caixas */}
            <div className="pn-root pn-hello-narrow">
                <div className="pn-top">{hello}</div>
            </div>
            <PanelBoard board={board} />
        </StudentLayout>
    );
}
