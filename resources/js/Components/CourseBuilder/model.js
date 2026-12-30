// Estado do editor de cursos e as mesmas regras de publicação do servidor (CourseBuilder::publishProblems).
import { isHttpUrl, isUploadedVideo } from './format';
import { lessonGuid, videoReady } from './videoStates';

import { t } from '@/i18n';

let n = 0;
// Chave dos módulos/aulas novos até o servidor lhes dar um id
export const newKey = () => `n${Date.now().toString(36)}${(n++).toString(36)}`;

export function blankCourse() {
    return {
        ulid: null,
        slug: null,
        status: 'draft',
        expected_month: '', // «Brevemente»: mês previsto (opcional)
        waiting: 0,
        title: '',
        category_id: null,
        level: null,
        thumbnail_url: null,
        short_description: '',
        description: '',
        learning_outcomes: [''],
        prerequisites: '',
        audience: '',
        study_hours: '',
        is_free: false,
        price: '',
        access_months: null,
        deadline_days: null,
        requires_attendance: false,
        avatar_enabled: false,
        avatar_name: '',
        avatar_pal_id: '',
        avatar_face_id: '',
        avatar_blocked: false,
        certificate_enabled: true,
        certificate_min_progress: 100,
        certificate_min_score: 70,
        final_mode: 'none',
        final_pass: 70,
        final_minutes: 15,
        final_attempts: '', // '' = o valor da plataforma
        final_prompt: '',
        final_pal_id: '',
        final_weight: 50,
        final_weighted: false,
        final_quiz: [],
        modules: [{
            key: newKey(), id: null, title: '', description: '',
            lessons: [blankLessonData()],
        }],
    };
}

export const totalMinutes = (c) => c.modules.reduce((a, m) => a + m.lessons.reduce((b, l) => b + (Number(l.minutes) || 0), 0), 0);
export const onlyLessons = (c) => c.modules.every((m) => m.lessons.every((l) => (l.kind ?? 'aula') === 'aula'));
export const lessonCount = (c) => c.modules.reduce((a, m) => a + m.lessons.length, 0);

// Atividade nova (fase 2, 2026-11-27): aula, teste, exercício ou roleplay
export const blankLessonData = () => ({
    key: newKey(), id: null, kind: 'aula', title: '', type: 'video_link', parts: ['video'], evaluation: 'none', evaluation_prompt: '',
    evaluation_pal_id: '', roleplay_role: '', graded: false, weighted: false, max_attempts: '',
    url: '', minutes: '', body: '', attachments: [], captions: [], quiz: [], checks: [],
});

const newQuestion = () => ({ key: newKey(), id: null, question: '', points: 1, options: ['', ''], option_ids: [null, null], correct: 0, explanation: '', review: '' });

export function blankActivity(kind) {
    const l = blankLessonData();
    l.kind = kind;
    if (kind === 'aula') return l;
    l.parts = [];
    if (kind === 'teste') { l.evaluation = 'quiz'; l.quiz = [newQuestion()]; }
    if (kind === 'exercicio') l.evaluation = 'none';
    if (kind === 'roleplay') { l.evaluation = 'avatar'; l.graded = true; l.minutes = 8; }
    return l;
}

// Cada pergunta: texto, 2 opções com texto e a opção certa com texto (igual a CourseBuilder::quizReady)
export const questionsReady = (list) => (list ?? []).length > 0 && list.every((q) => q.question.trim() && q.options.filter((o) => o.trim()).length >= 2 && (q.options[q.correct] ?? '').trim());
// Com a % de cada pergunta escolhida, a soma tem de dar 100 (igual a CourseBuilder::quizReady)
export const percentsReady = (list, weighted) => !weighted || (list ?? []).reduce((s, q) => s + (Number(q.points) || 0), 0) === 100;

// O que ainda falta na atividade (igual a CourseBuilder::lessonComplete no servidor); vazio = completa
export function lessonMissing(l) {
    const parts = l.parts ?? [];
    const kind = l.kind ?? 'aula';
    const miss = [];
    if (!l.title.trim()) miss.push(t('título'));
    if (kind === 'aula') {
        if (!parts.length) miss.push(t('escolher o que a aula tem'));
        if (parts.includes('video') && !(isHttpUrl(l.url) || isUploadedVideo(l.url))) miss.push(t('vídeo'));
        if (parts.includes('video') && !(Number(l.minutes) > 0)) miss.push(t('minutos do vídeo'));
        if (parts.includes('material') && !l.attachments.length) miss.push(t('material'));
        if (parts.includes('notas') && !l.body.trim()) miss.push(t('notas'));
    }
    if ((kind === 'teste' || kind === 'exercicio') && l.evaluation === 'quiz' && !questionsReady(l.quiz)) miss.push(t('perguntas'));
    // O exercício não conta para a nota, por isso as percentagens só contam no teste
    if (kind === 'teste' && l.evaluation === 'quiz' && !percentsReady(l.quiz, l.weighted)) miss.push(t('percentagens a somar 100%'));
    if (kind === 'exercicio' && l.evaluation !== 'quiz' && !l.body.trim()) miss.push(t('o que o aluno tem de fazer'));
    // Teste com avatar e roleplay: a persona do Tavus, onde está o guião (opção 1)
    if ((kind === 'teste' && l.evaluation === 'avatar') || kind === 'roleplay') {
        if (!(l.evaluation_pal_id ?? '').trim()) miss.push(t('código do avatar'));
    }
    if (kind === 'roleplay') {
        if (!(l.roleplay_role ?? '').trim()) miss.push(t('papel do avatar'));
        if (!l.body.trim()) miss.push(t('situação'));
    }
    return miss;
}

/**
 * «Recomendado» antes de publicar (lote 13, 2026-12-30): avisa, nunca impede. Só devolve o que falta:
 * { id, text, why, step, lesson } (lesson: a aula que o «Fazer» abre).
 */
export function recommendations(c) {
    const lessons = c.modules.flatMap((m, mi) => m.lessons.map((l, li) => ({ n: `${mi + 1}.${li + 1}`, l })));
    const list = [];
    if (!(c.learning_outcomes ?? []).some((x) => x.trim())) list.push({ id: 'goals', step: 0, text: t('Objetivos do curso'), why: t('O aluno sabe o que vai aprender.') });
    if (!(c.prerequisites ?? '').trim()) list.push({ id: 'pre', step: 0, text: t('Pré-requisitos'), why: t('Evita inscrições de quem ainda não tem as bases.') });
    const mute = lessons.filter(({ l }) => (l.parts ?? []).includes('video') && isUploadedVideo(l.url) && !(l.captions ?? []).length);
    if (mute.length) list.push({
        id: 'captions', step: 1, lesson: mute[0].l.key, why: t('Para quem não ouve ou está na oficina com barulho.'),
        text: mute.length === 1 ? t('Legendas no vídeo :n', { n: mute[0].n })
            : t('Legendas em :n vídeos: :list', { n: mute.length, list: mute.slice(0, 6).map((x) => x.n).join(', ') + (mute.length > 6 ? '…' : '') }),
    });
    const blank = (qs) => (qs ?? []).filter((q) => !(q.explanation ?? '').trim()).length;
    const tests = lessons.filter(({ l }) => l.evaluation === 'quiz' && blank(l.quiz));
    const missing = tests.reduce((a, { l }) => a + blank(l.quiz), 0) + (c.final_mode === 'questions' ? blank(c.final_quiz) : 0);
    if (missing) list.push({
        id: 'explain', step: tests.length ? 1 : 3, lesson: tests[0]?.l.key, why: t('Ajuda o aluno a perceber o erro no fim.'),
        text: missing === 1 ? t('Explicação em 1 pergunta') : t('Explicação em :n perguntas', { n: missing }),
    });
    return list;
}

export const lessonComplete = (l) => lessonMissing(l).filter((m) => m !== t('minutos do vídeo')).length === 0;
// [texto, passo do editor, ok] (passos: 0 Informação, 1 Programa, 2 Avatar de ajuda, 3 Avaliação final, 4 Preço, 5 Rever)
export function checklist(c, shortMax, videos = {}) {
    const lessons = c.modules.flatMap((m) => m.lessons);
    return [
        [t('Título do curso'), 0, !!c.title.trim()],
        [t('Área e nível'), 0, !!c.category_id && !!c.level],
        [t('Imagem de capa'), 0, !!c.thumbnail_url],
        [t('Descrição curta'), 0, !!c.short_description.trim() && c.short_description.length <= shortMax],
        [t('Pelo menos 1 módulo com 1 atividade'), 1, lessons.length > 0],
        [t('Todos os módulos têm título'), 1, c.modules.every((m) => m.title.trim())],
        [t('Todas as atividades completas (título + link/conteúdo)'), 1, lessons.every(lessonComplete)],
        // Igual ao servidor: sem os minutos, o vídeo não conclui a aula
        [t('Minutos em todas as aulas de vídeo'), 1, lessons.every((l) => !(l.parts ?? []).includes('video') || Number(l.minutes) > 0)],
        // Só aparece com vídeos no Bunny (os do nosso servidor estão sempre prontos)
        ...(lessons.some(lessonGuid) ? [[t('Vídeos prontos a ver'), 1, lessons.every((l) => videoReady(l, videos))]] : []),
        [t('Nome e código do avatar de ajuda'), 2, !c.avatar_enabled || (!!(c.avatar_pal_id ?? '').trim() && !!(c.avatar_name ?? '').trim())],
        [t('Perguntas da avaliação final'), 3, c.final_mode !== 'questions' || (questionsReady(c.final_quiz) && percentsReady(c.final_quiz, c.final_weighted))],
        [t('Código do avatar da avaliação final'), 3, c.final_mode !== 'avatar' || !!(c.final_pal_id ?? '').trim()],
        [t('Preço definido'), 4, c.is_free || Number(c.price) > 0],
    ];
}
