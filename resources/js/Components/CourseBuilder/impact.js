import { t } from '@/i18n';

// O que muda para quem já está inscrito quando o formador envia alterações (lote 13, 2026-12-30).
// Compara o curso guardado (old) com o do editor (now) e junta os números do servidor (GET …/impacto).
// Só entra na lista o que essa alteração muda mesmo; devolve [{ key, title, note, warn }] para a janela de confirmação.

const flat = (c) => c.modules.flatMap((m, mi) => m.lessons.map((l, li) => ({ l, label: `${mi + 1}.${li + 1} · ${l.title.trim() || t('Sem título')}` })));
const quizKey = (list, weighted) => JSON.stringify((list ?? []).map((q) => [q.question, q.options, q.correct, weighted ? Number(q.points) : 0]));
const isTest = (l) => l.kind === 'teste' && l.evaluation === 'quiz';
const people = (n, one, many) => (n === 1 ? one : many.replace(':n', n));
const names = (list) => list.map((x) => x.label).join(', ');

export function impactOf(old, now, stats) {
    const before = flat(old);
    const after = flat(now);
    const oldById = new Map(before.filter((x) => x.l.id).map((x) => [x.l.id, x]));
    const kept = new Set(after.map((x) => x.l.id).filter(Boolean));
    const added = after.filter((x) => !oldById.has(x.l.id));
    const removed = before.filter((x) => !kept.has(x.l.id));
    const same = after.filter((x) => oldById.has(x.l.id)).map((x) => ({ ...x, was: oldById.get(x.l.id).l }));
    const list = [];

    if (added.length) {
        const total = before.length;
        const half = Math.floor(total / 2);
        // O exemplo só é certo quando não se apagou nada
        const example = !removed.length && total > 1
            ? ' ' + t('Exemplo: quem tinha :a% fica com :b%.', { a: Math.floor((half / total) * 100), b: Math.floor((half / after.length) * 100) })
            : '';
        list.push({
            key: 'added',
            title: added.length === 1 ? t('Juntaste :what', { what: added[0].label }) : t('Juntaste :n atividades: :what', { n: added.length, what: names(added) }),
            note: t('Entra no curso de quem já está inscrito. O progresso dessas pessoas desce um pouco.') + example,
        });
    }

    removed.forEach((x) => {
        const tries = stats.tests?.[x.l.id] ?? 0;
        const done = stats.done?.[x.l.id] ?? 0;
        list.push({
            key: `r${x.l.id}`,
            warn: tries > 0 || done > 0,
            title: t('Apagaste :what', { what: x.label }),
            note: tries > 0 && isTest(x.l)
                ? people(tries, t('1 pessoa já fez este teste.'), t(':n pessoas já fizeram este teste.')) + ' ' + t('As notas e as tentativas deixam de contar, e a nota média pode mudar. Não se pode desfazer.')
                : tries > 0 || done > 0
                    ? people(Math.max(tries, done), t('1 pessoa já tinha feito esta atividade.'), t(':n pessoas já tinham feito esta atividade.')) + ' ' + t('Deixa de contar no progresso e as notas que lá escreveram deixam de se ver. Não se pode desfazer.')
                    : t('Ainda ninguém tinha feito esta atividade.'),
        });
    });

    same.filter((x) => isTest(x.l) && isTest(x.was) && (stats.tests?.[x.l.id] ?? 0) > 0 && quizKey(x.l.quiz, x.l.weighted) !== quizKey(x.was.quiz, x.was.weighted)).forEach((x) => list.push({
        key: `q${x.l.id}`,
        title: t('Mudaste as perguntas de :what', { what: x.label }),
        note: people(stats.tests[x.l.id], t('1 pessoa já fez este teste.'), t(':n pessoas já fizeram este teste.')) + ' ' + t('Quem já o fez fica com a nota que teve. As perguntas novas só contam a partir de agora.'),
    }));
    if (stats.final > 0 && now.final_mode === 'questions' && old.final_mode === 'questions' && quizKey(now.final_quiz, now.final_weighted) !== quizKey(old.final_quiz, old.final_weighted)) list.push({
        key: 'final',
        title: t('Mudaste as perguntas da avaliação final'),
        note: people(stats.final, t('1 pessoa já a fez.'), t(':n pessoas já a fizeram.')) + ' ' + t('Quem já o fez fica com a nota que teve. As perguntas novas só contam a partir de agora.'),
    });

    const videos = same.filter((x) => (x.was.url ?? '') && (x.l.url ?? '') !== x.was.url);
    if (videos.length) list.push({
        key: 'videos',
        title: t('Mudaste o vídeo de :what', { what: names(videos) }),
        note: t('Quem já tinha concluído a aula continua com ela concluída.'),
    });

    const rules = ['certificate_enabled', 'certificate_min_progress', 'certificate_min_score', 'requires_attendance', 'final_mode', 'final_pass', 'final_weight']
        .some((k) => String(now[k]) !== String(old[k]));
    if (rules) list.push({
        key: 'rules',
        title: t('Mudaste as regras da nota ou do certificado'),
        note: t('Quem ainda não tem certificado passa a ter de cumprir as regras novas.'),
    });

    const months = (c) => Number(c.access_months) || Infinity;
    if (months(now) !== months(old)) {
        const shorter = months(now) < months(old);
        list.push({
            key: 'access',
            warn: shorter,
            title: t('Mudaste o tempo de acesso ao curso'),
            note: shorter
                ? t('Conta desde a inscrição de cada pessoa: quem se inscreveu há mais tempo pode perder já o acesso.')
                : t('Conta desde a inscrição de cada pessoa.'),
        });
    }
    if ((Number(now.deadline_days) || 0) !== (Number(old.deadline_days) || 0)) list.push({
        key: 'deadline', title: t('Mudaste o prazo para concluir'), note: t('Conta desde a inscrição de cada pessoa.'),
    });

    if (stats.certificates > 0 && (added.length || removed.length || rules)) list.push({
        key: 'certs',
        title: people(stats.certificates, t('1 pessoa já tem certificado'), t(':n pessoas já têm certificado')),
        note: t('Fica como está, mesmo sem fazer o que é novo.'),
    });
    if (!list.length) list.push({
        key: 'none',
        title: t('Nada muda no progresso nem nas notas'),
        note: t('Quem está inscrito passa a ver os textos e os ficheiros novos.'),
    });

    return list;
}
