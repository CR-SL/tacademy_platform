import { t } from '@/i18n';
// Formatação partilhada pelo editor de cursos e pela lista "Os meus cursos".

export const levelLabels = {
    get iniciante() { return t('Iniciante'); },
    get intermedio() { return t('Intermédio'); },
    get avancado() { return t('Avançado'); },
};

// "1 curso" / "3 cursos": o texto do plural leva o número no :n
export const plural = (n, one, many) => (n === 1 ? one : many.replace(':n', n));

// "8 aulas" quando são só aulas; com testes, exercícios ou roleplays pelo meio, "8 atividades" (catálogo e editor)
export function countText(n, onlyLessons = true) {
    if (onlyLessons) return n === 1 ? t('1 aula') : t(':n aulas', { n });
    return n === 1 ? t('1 atividade') : t(':n atividades', { n });
}

export function formatMinutes(m) {
    if (!m) return t('0 min');
    return m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? String(m % 60).padStart(2, '0') : ''}` : `${m} min`;
}

/** Aviso ao passar um curso a rascunho: o que acontece e a quantos alunos. */
export function draftNotice(students = 0) {
    if (!students) return t('Sai do catálogo até voltar a publicar. Não tem alunos inscritos.');
    return students === 1
        ? t('Sai do catálogo até voltar a publicar. O aluno inscrito continua a ter acesso. O que mudares só lhe chega quando carregares em «Enviar aos inscritos».')
        : t('Sai do catálogo até voltar a publicar. Os :n alunos inscritos continuam a ter acesso. O que mudares só lhes chega quando carregares em «Enviar aos inscritos».', { n: students });
}

/** Preço como se escreve em Portugal: "125,00". */
export const priceText = (v) => (v === '' || v == null || Number.isNaN(Number(v)) ? '' : Number(v).toFixed(2).replace('.', ','));
/** O que se escreveu ("125", "125,5", "1.250,00") para o número que se grava ("125.5"); vazio se não for um preço. */
export function priceValue(text) {
    let s = String(text).replace(/[^\d.,]/g, '');
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    const n = Number(s);
    return s === '' || s === '.' || Number.isNaN(n) ? '' : String(Math.round(n * 100) / 100);
}

export function formatEuro(v) {
    return new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' }).format(Number(v) || 0);
}

export function formatBytes(b = 0) {
    return b > 1e6 ? `${(b / 1e6).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`;
}

export const isHttpUrl = (u) => /^https?:\/\/[^\s/$.?#][^\s]*\.[^\s]+$/i.test((u ?? '').trim());


// Vídeo carregado pelo formador (leitor próprio): no nosso servidor ou no Bunny ("bunny:<guid>")
export const bunnyGuid = (u) => ((u ?? '').trim().match(/^bunny:([0-9a-f-]{36})$/) ?? [])[1] ?? null;
export const isUploadedVideo = (u) => /^\/storage\/cursos\/videos\/[\w-]+\.(mp4|webm)$/i.test((u ?? '').trim()) || !!bunnyGuid(u);
