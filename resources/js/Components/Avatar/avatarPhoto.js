// A imagem do avatar (2026-12-06): a foto que o servidor manda (hoje só o Alex geral tem foto); sem foto, um quadro
// escuro com a inicial do nome, para outro avatar nunca aparecer com a cara do Alex.
export function avatarPhoto(photo, name) {
    if (photo) return photo;
    const initial = (String(name || '').trim()[0] || 'A').toUpperCase().replace(/[<>&"']/g, '');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300"><rect width="300" height="300" fill="#2A2D33"/>`
        + `<text x="150" y="150" dy=".35em" text-anchor="middle" font-family="Manrope, system-ui, sans-serif" font-size="120" font-weight="600" fill="#F4F4F2">${initial}</text></svg>`;
    return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
