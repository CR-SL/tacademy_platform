// Reduz a capa no browser, antes de a enviar: uma fotografia de telemóvel tem vários MB e atrasava o catálogo.
// Fica em JPG (os emails também mostram a capa, e nem todos os programas de email abrem WebP).
const AREA = { w: 1000, h: 1250 }; // a capa vê-se em 4:5; chega para ecrãs de alta definição
const LONGEST = 2400; // panorâmicas
const TARGET = 500 * 1024;

export async function shrinkCover(file) {
    if (!/^image\/(jpeg|png|webp)$/.test(file?.type ?? '')) return file; // o servidor recusa e explica

    let image;
    try {
        image = await createImageBitmap(file); // respeita a rotação das fotografias
        const { width, height } = image;
        const scale = Math.min(1, Math.max(AREA.w / width, AREA.h / height), LONGEST / Math.max(width, height));
        if (scale === 1 && file.size <= TARGET) return file;

        const canvas = document.createElement('canvas');
        canvas.width = Math.round(width * scale);
        canvas.height = Math.round(height * scale);
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#fff'; // o JPG não tem transparência
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);

        let blob = null;
        for (const quality of [0.85, 0.75, 0.65]) {
            blob = await new Promise((done) => canvas.toBlob(done, 'image/jpeg', quality));
            if (!blob || blob.size <= TARGET) break;
        }
        if (!blob || blob.size >= file.size) return file;

        return new File([blob], `${file.name.replace(/\.[^.]+$/, '') || 'capa'}.jpg`, { type: 'image/jpeg' });
    } catch {
        return file; // imagem que o browser não abre: segue como está e o servidor valida
    } finally {
        image?.close();
    }
}
