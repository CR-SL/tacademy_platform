// O Voltar do browser dentro de uma página (ex.: fechar o curso aberto no catálogo) sem o Inertia montar a página outra vez.
// O popstate corre pela ordem de registo, por isso este ficheiro é o primeiro import de app.jsx: tem de ficar antes do Inertia.
let handler = null;

if (typeof window !== 'undefined') window.addEventListener('popstate', (e) => handler?.(e));

/** A página trata do passo e chama e.stopImmediatePropagation(); se não o fizer, segue para o Inertia. Devolve como desligar. */
export function onBack(fn) {
    handler = fn;
    return () => { if (handler === fn) handler = null; };
}
