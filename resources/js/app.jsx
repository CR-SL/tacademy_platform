import './backButton'; // primeiro: antes do Inertia
// Letra da plataforma (Manrope, pesos variáveis, decidida pela equipa a 2026-11-19), alojada aqui e não na Google (RGPD, auditoria ponto 19)
import '@fontsource-variable/manrope';
import '../css/app.css';
import './bootstrap';

import { createInertiaApp } from '@inertiajs/react';
import { resolvePageComponent } from 'laravel-vite-plugin/inertia-helpers';
import { createRoot } from 'react-dom/client';
import { setLocale } from './i18n';
import AvatarHost from './Components/Avatar/AvatarCall';
import { ProblemToast } from './Components/ui';

const appName = import.meta.env.VITE_APP_NAME || 'Laravel';

createInertiaApp({
    title: (title) => `${title} - ${appName}`,
    resolve: (name) =>
        resolvePageComponent(
            `./Pages/${name}.jsx`,
            import.meta.glob('./Pages/**/*.jsx'),
        ),
    setup({ el, App, props }) {
        const root = createRoot(el);

        // A língua chega em cada página (props.locale) e fica definida antes de a página se desenhar
        root.render(
            <App {...props}>
                {({ Component, props: pageProps, key }) => {
                    setLocale(pageProps.locale);
                    const page = <Component {...pageProps} key={key} />;
                    // O avatar fica fora da página, para a conversa continuar quando o aluno muda de página
                    return (
                        <>
                            {Component.layout ? Component.layout(page) : page}
                            <AvatarHost />
                            <ProblemToast />
                        </>
                    );
                }}
            </App>,
        );
    },
    progress: {
        color: '#FFB81C',
    },
});
