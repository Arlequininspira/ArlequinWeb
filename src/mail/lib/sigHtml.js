// Importa una firma HTML (ej. tabla de imágenes recortadas con links, como la
// que exporta Photoshop/Figma o firma-lucas-arlequin.html) para usarla en /mails.
// - Sólo deja tablas, imágenes, links y texto básico (lista blanca de tags y
//   atributos): nada de scripts, estilos globales ni eventos.
// - Las imágenes embebidas (data:image/…;base64) se suben al bucket público
//   mail-sig, porque Gmail/Outlook no muestran imágenes base64.

const TAGS = new Set(['TABLE', 'TBODY', 'THEAD', 'TR', 'TD', 'TH', 'A', 'IMG', 'SPAN', 'B', 'STRONG', 'I', 'EM', 'BR', 'P', 'DIV', 'FONT', 'U', 'SMALL']);
const ATTRS = new Set(['href', 'src', 'width', 'height', 'alt', 'title', 'style', 'colspan', 'rowspan', 'cellpadding', 'cellspacing', 'border', 'role', 'target', 'rel', 'align', 'valign', 'bgcolor', 'color', 'face', 'size']);
const SAFE_HREF = /^(https?:|mailto:|tel:)/i;
const SAFE_SRC = /^(https:|data:image\/(png|jpe?g|gif);base64,)/i;
const BAD_STYLE = /expression|url\s*\(|javascript:|@import|behavior/i;

export const MAX_SIG_HTML = 60_000;

function clean(node) {
  for (const el of [...node.children]) {
    if (!TAGS.has(el.tagName)) { el.remove(); continue; }
    for (const { name, value } of [...el.attributes]) {
      const n = name.toLowerCase();
      if (!ATTRS.has(n)
        || (n === 'href' && !SAFE_HREF.test(value.trim()))
        || (n === 'src' && !SAFE_SRC.test(value.trim()))
        || (n === 'style' && BAD_STYLE.test(value))) el.removeAttribute(name);
    }
    if (el.tagName === 'A') { el.setAttribute('target', '_blank'); el.setAttribute('rel', 'noopener noreferrer'); }
    if (el.tagName === 'IMG' && !el.getAttribute('src')) { el.remove(); continue; }
    clean(el);
  }
}

// file: File .html → HTML listo para guardar en mailboxes.signature_html.
// upload(blob) → URL pública (https).
export async function importSignatureHtml(file, upload) {
  const raw = await file.text();
  const doc = new DOMParser().parseFromString(raw, 'text/html');
  const body = doc.body;
  clean(body);
  const cache = new Map(); // misma imagen embebida → una sola subida
  for (const img of body.querySelectorAll('img')) {
    const src = img.getAttribute('src');
    if (!src.startsWith('data:')) continue;
    if (!cache.has(src)) cache.set(src, fetch(src).then((r) => r.blob()).then(upload));
    img.setAttribute('src', await cache.get(src));
  }
  const html = body.innerHTML.replace(/\n\s*/g, '\n').trim();
  if (!html) throw new Error('El archivo no tiene contenido de firma.');
  if (html.length > MAX_SIG_HTML) throw new Error('La firma HTML es demasiado grande.');
  return html;
}

// URLs de imágenes del bucket mail-sig usadas por una firma HTML.
export const sigHtmlImages = (html = '') =>
  [...String(html).matchAll(/src="([^"]*\/mail-sig\/[^"]+)"/g)].map((m) => m[1]);
