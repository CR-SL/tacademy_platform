import { Head } from '@inertiajs/react';
import StudentLayout from '@/Layouts/StudentLayout';

import { t } from '@/i18n';

// Guia de uma página (lote 13, 2026-12-30), aberto no editor ao lado dos ficheiros do material.
export default function PdfGuide() {
    const steps = [
        [t('Usa os estilos de título'), t('No Word, escolhe «Título 1» e «Título 2» em vez de só aumentar a letra. No PowerPoint, dá um título a cada diapositivo.')],
        [t('Descreve as imagens importantes'), t('Carrega na imagem com o botão direito e escolhe «Texto alternativo». Num esquema, diz o que ele mostra.')],
        [t('Escreve texto a sério'), t('Uma página digitalizada é só uma fotografia: não se ouve nem se pesquisa.')],
        [t('Faz tabelas simples'), t('Uma linha de títulos em cima e sem células unidas.')],
        [t('Não uses só a cor'), t('Em vez de «os valores a vermelho», escreve também «fora do limite».')],
        [t('Verifica'), t('No separador «Rever», carrega em «Verificar acessibilidade» e corrige o que aparecer.')],
        [t('Guarda como PDF, não imprimas para PDF'), t('Usa «Guardar como» e confirma em «Opções» que as etiquetas de acessibilidade estão ligadas.')],
    ];

    return (
        <StudentLayout>
            <Head title={t('Como fazer um PDF que todos conseguem ler')} />
            <article className="max-w-[720px] bg-surface px-[18px] py-6 sm:px-9 sm:py-8">
                <h1 className="font-display text-[26px] font-bold leading-tight tracking-[-0.02em]">{t('Como fazer um PDF que todos conseguem ler')}</h1>
                <p className="mt-2 text-text">{t('Há alunos que ouvem os documentos com um leitor de ecrã. Estes passos fazem-se no Word ou no PowerPoint, antes de guardar.')}</p>
                <ol className="mt-5">
                    {steps.map(([title, text], i) => (
                        <li key={title} className="flex gap-4 border-t border-line py-3">
                            <span aria-hidden="true" className="w-5 flex-none font-bold text-accent-ink">{i + 1}</span>
                            <span><b className="block">{title}</b><span className="text-[15px] text-text">{text}</span></span>
                        </li>
                    ))}
                </ol>
            </article>
        </StudentLayout>
    );
}
