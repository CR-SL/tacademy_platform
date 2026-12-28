import { t } from '@/i18n';
// Formatação partilhada pelo editor de cursos e pela lista "Os meus cursos".

export const levelLabels = {
    get iniciante() { return t('Iniciante'); },
    get intermedio() { return t('Intermédio'); },
    get avancado() { return t('Avançado'); },
};

// "1 curso" / "3 cursos": o texto do plural leva o número no :n
export const plural = (n, one, many) => (n === 1 ? one : many.replace(':n', n));

export function formatMinutes(m) {
    if (!m) return t('0 min');
    return m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? String(m % 60).padStart(2, '0') : ''}` : `${m} min`;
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
