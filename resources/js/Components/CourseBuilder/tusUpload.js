// Envio de um ficheiro diretamente do browser para o Bunny Stream, pelo protocolo TUS (https://tus.io), aos pedaços:
// se a ligação falhar, pergunta até onde chegou e continua daí. Os cabeçalhos com a assinatura vêm do nosso servidor.
// Sem o axios da página, de propósito: os cookies e o token da plataforma não podem ir para outro site.

const CHUNK = 8 * 1024 * 1024;
const RETRIES = 5;
const base64 = (text) => btoa(String.fromCharCode(...new TextEncoder().encode(text)));
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });

function request(method, url, headers, body, { onProgress, onStart } = {}) {
    return new Promise((resolve, reject) => {
        const x = new XMLHttpRequest();
        x.open(method, url);
        Object.entries({ 'Tus-Resumable': '1.0.0', ...headers }).forEach(([k, v]) => x.setRequestHeader(k, v));
        if (onProgress) x.upload.onprogress = (e) => onProgress(e.loaded);
        x.onload = () => (x.status >= 200 && x.status < 300 ? resolve(x) : reject(Object.assign(new Error(`HTTP ${x.status}`), { status: x.status })));
        x.onerror = () => reject(new Error('rede'));
        x.onabort = () => reject(new Error('cancelado'));
        onStart?.(x);
        x.send(body ?? null);
    });
}

const offsetOf = (x) => {
    const n = Number.parseInt(x.getResponseHeader('Upload-Offset') ?? '', 10);
    if (!Number.isFinite(n)) throw new Error('sem Upload-Offset');
    return n;
};

/**
 * Envia o ficheiro. Devolve true quando acaba e false se foi cancelado (cancelled() a true).
 * Falha (throw) depois de várias tentativas seguidas sem avançar, ou se o servidor recusar a assinatura.
 */
export async function tusUpload(file, { endpoint, headers, onProgress, cancelled }) {
    const type = file.type || (/\.webm$/i.test(file.name) ? 'video/webm' : 'video/mp4');
    const created = await request('POST', endpoint, {
        ...headers,
        'Upload-Length': String(file.size),
        'Upload-Metadata': `filetype ${base64(type)},title ${base64(file.name)}`,
    });
    const location = created.getResponseHeader('Location');
    if (!location) throw new Error('sem Location');
    const url = new URL(location, endpoint).href;

    let offset = 0;
    let failures = 0;
    while (offset < file.size) {
        if (cancelled()) return false;
        let watch;
        try {
            const from = offset;
            // eslint-disable-next-line no-await-in-loop
            const x = await request('PATCH', url, { ...headers, 'Upload-Offset': String(from), 'Content-Type': 'application/offset+octet-stream' },
                file.slice(from, from + CHUNK), {
                    onProgress: (sent) => onProgress(Math.min(1, (from + sent) / file.size)),
                    // Cancelar pára logo, sem esperar pelo fim do pedaço
                    onStart: (xhr) => { watch = setInterval(() => { if (cancelled()) xhr.abort(); }, 250); },
                });
            offset = offsetOf(x);
            if (offset > from) failures = 0;
            else if (++failures > RETRIES) throw Object.assign(new Error('sem avançar'), { status: 400 });
        } catch (e) {
            if (cancelled()) return false;
            // Recusado (assinatura inválida ou expirada, ficheiro não aceite): repetir não resolve. O 409 é só o ponto errado.
            if (e.status >= 400 && e.status < 500 && ![408, 409, 423, 429].includes(e.status)) throw e;
            if (++failures > RETRIES) throw e;
            // eslint-disable-next-line no-await-in-loop
            await wait(1000 * 2 ** (failures - 1));
            if (cancelled()) return false;
            try {
                // eslint-disable-next-line no-await-in-loop
                offset = offsetOf(await request('HEAD', url, headers));
            } catch { /* continua do último ponto conhecido na próxima tentativa */ }
        } finally {
            clearInterval(watch);
        }
        onProgress(offset / file.size);
    }

    return true;
}
