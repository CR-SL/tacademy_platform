import LanguageToggle from '@/Components/LanguageToggle';
import Logo from '@/Components/Logo';
import ThemeToggle from '@/Components/ThemeToggle';
import { t } from '@/i18n';

// Páginas da palavra-passe e da validação do email. O topo é igual ao da entrada:
// logótipo vertical a 48 px no canto, no mesmo sítio do da barra da plataforma (2026-11-29).
export default function GuestLayout({ children }) {
    return (
        <div className="flex min-h-screen flex-col items-center bg-page px-5 pb-10 text-ink">
            <div className="flex h-16 w-full max-w-[1200px] items-center justify-between">
                <a href="/" aria-label={t('t.academy, ir para o início')} className="block h-12">
                    <Logo variant="stacked" className="h-12" label={false} />
                </a>
                <div className="flex items-center gap-3">
                    <LanguageToggle />
                    <ThemeToggle />
                </div>
            </div>

            <div className="my-auto w-full bg-surface px-6 py-7 sm:max-w-md">{children}</div>
        </div>
    );
}
