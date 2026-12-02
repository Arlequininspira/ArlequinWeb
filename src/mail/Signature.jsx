import { useMemo, useRef, useState } from 'react';
import { Modal } from '../admin/components/ui';
import { signatureHtml, splitSignature, joinSignature, safeLink } from '../../api/_lib/signature.js';
import { saveSignature, uploadSignatureImage, removeSignatureImage } from './lib/mailApi';
import { importSignatureHtml, sigHtmlImages } from './lib/sigHtml';

// Preview exactly as the recipient sees it (white mail background).
// fit: la altura se ajusta al contenido (en Redactar, debajo del texto).
// allow-same-origin sólo para medir la altura: sin allow-scripts no corre nada
// adentro, y el HTML de la firma ya viene limpio (sigHtml.js / safeSigHtml).
export function SignatureFrame({ html, fit = false }) {
  const doc = `<!doctype html><html><head><meta charset="utf-8"><base target="_blank">
<style>html,body{margin:0;padding:${fit ? '0 12px 8px' : '4px 10px 10px'};background:#fff}img{max-width:100%;height:auto}</style></head><body>${html}</body></html>`;
  const onLoad = (e) => {
    if (!fit) return;
    const f = e.currentTarget;
    const d = f.contentDocument;
    if (!d) return;
    const size = () => { f.style.height = `${d.documentElement.scrollHeight}px`; };
    size();
    d.querySelectorAll('img').forEach((img) => img.addEventListener('load', size));
  };
  return (
    <iframe className={`ml-sig-frame${fit ? ' fit' : ''}`} title="Firma" srcDoc={doc} onLoad={onLoad}
      sandbox={fit ? 'allow-popups allow-same-origin' : 'allow-popups'} />
  );
}

export function SignatureSettings({ mailbox, onClose, onSaved }) {
  const initial = splitSignature(mailbox.signature_text || '');
  const [above, setAbove] = useState(initial.above);
  const [below, setBelow] = useState(initial.below);
  const text = joinSignature(above, below);
  const [enabled, setEnabled] = useState(mailbox.signature_enabled !== false);
  const [imageUrl, setImageUrl] = useState(mailbox.signature_image_url || '');
  const [imageLink, setImageLink] = useState(mailbox.signature_image_link || '');
  const [sigHtml, setSigHtml] = useState(mailbox.signature_html || '');
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const uploaded = useRef([]); // subidas en esta sesión, para limpiar las que no se usen
  const fileRef = useRef(null);
  const htmlRef = useRef(null);
  const preview = useMemo(() => signatureHtml(text, { html: sigHtml, imageUrl, imageLink }), [text, sigHtml, imageUrl, imageLink]);
  const supported = 'signature_text' in mailbox;
  const imgSupported = 'signature_image_url' in mailbox;
  const linkOk = !imageLink.trim() || safeLink(imageLink);

  const pick = async (file) => {
    if (!file) return;
    setErr(null);
    setUploading(true);
    try {
      const url = await uploadSignatureImage(mailbox.id, file);
      uploaded.current.push(url);
      setImageUrl(url);
      setSigHtml('');
    } catch (e) {
      setErr(`No se pudo subir la imagen: ${e.message}`);
    } finally {
      setUploading(false);
    }
  };

  const pickHtml = async (file) => {
    if (!file) return;
    setErr(null);
    setUploading(true);
    try {
      const html = await importSignatureHtml(file, async (blob) => {
        const url = await uploadSignatureImage(mailbox.id, blob, { raw: true });
        uploaded.current.push(url);
        return url;
      });
      setSigHtml(html);
      setImageUrl('');
    } catch (e) {
      setErr(`No se pudo importar la firma: ${e.message}`);
    } finally {
      setUploading(false);
    }
  };
  const mode = sigHtml ? 'html' : imageUrl ? 'image' : 'default';

  const cancel = () => {
    if (busy) return;
    uploaded.current.forEach(removeSignatureImage);
    onClose();
  };

  const save = async () => {
    setBusy(true);
    setErr(null);
    try {
      const fields = { signature_text: text, signature_enabled: enabled };
      if (imgSupported) Object.assign(fields, { signature_image_url: imageUrl, signature_image_link: imageLink.trim(), signature_html: sigHtml });
      const [row] = await saveSignature(mailbox.id, fields);
      // Limpia imágenes que ya no se usan (las anteriores y subidas descartadas).
      const inUse = new Set([imageUrl, ...sigHtmlImages(sigHtml)]);
      [mailbox.signature_image_url, ...sigHtmlImages(mailbox.signature_html), ...uploaded.current]
        .filter((u) => u && !inUse.has(u)).forEach(removeSignatureImage);
      onSaved(row);
    } catch (e) {
      setErr(e.message);
      setBusy(false);
    }
  };

  return (
    <Modal title={`Firma · ${mailbox.address}`} onClose={cancel} width={640}>
      <div className="ml-compose">
        {!supported && <p className="adm-error">Falta correr la migración 008_mail_signature.sql en Supabase.</p>}
        {supported && !imgSupported && <p className="adm-error">Para subir una imagen propia falta correr la migración 011_mail_signature_image.sql en Supabase.</p>}
        <label className="adm-field">
          <span>Arriba de la imagen <small className="adm-muted">(la primera línea va en negrita; opcional)</small></span>
          <textarea rows={2} value={above} onChange={(e) => setAbove(e.target.value)} placeholder="Ariel Gonzalez" />
        </label>

        <div className="ml-sig-image">
          <div className="ml-sig-image-head">
            <span>Imagen</span>
            <span className="adm-muted">{mode === 'html' ? 'firma HTML propia (con links)' : mode === 'image' ? 'imagen propia' : 'de Arlequín (fija, con links)'}</span>
          </div>
          <div className="ml-sig-image-actions">
            <button type="button" className="adm-btn ghost small" disabled={!imgSupported || uploading || busy}
              onClick={() => fileRef.current.click()}>
              {uploading ? 'Subiendo…' : mode === 'image' ? 'Cambiar imagen' : 'Subir imagen'}
            </button>
            <button type="button" className="adm-btn ghost small" disabled={!imgSupported || uploading || busy}
              onClick={() => htmlRef.current.click()}>
              {mode === 'html' ? 'Cambiar firma HTML' : 'Importar firma HTML'}
            </button>
            {mode !== 'default' && (
              <button type="button" className="adm-btn ghost small" disabled={uploading || busy}
                onClick={() => { setImageUrl(''); setSigHtml(''); }}>Volver a la de Arlequín</button>
            )}
          </div>
          <input ref={htmlRef} type="file" accept=".html,.htm,text/html" hidden
            onChange={(e) => { pickHtml(e.target.files[0]); e.target.value = ''; }} />
          <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/gif" hidden
            onChange={(e) => { pick(e.target.files[0]); e.target.value = ''; }} />
          {mode === 'image' && (
            <label className="adm-field">
              <span>Link al hacer clic en la imagen <small className="adm-muted">(ej. https://wa.me/549…, https://arlequin.com.ar)</small></span>
              <input type="url" value={imageLink} onChange={(e) => setImageLink(e.target.value)} placeholder="https://arlequin.com.ar" />
              {!linkOk && <small className="adm-error">Tiene que empezar con https://, mailto: o tel:</small>}
            </label>
          )}
          <small className="adm-muted">Imagen: PNG o JPG, idealmente 960px de ancho (se ve a 480px); lleva a un solo link. Firma HTML: archivo .html con la imagen recortada en partes, cada una con su link (WhatsApp, mail, web). También podés escribir teléfono, mail o web abajo y quedan clickeables.</small>
        </div>

        <label className="adm-field">
          <span>Debajo de la imagen</span>
          <textarea rows={3} value={below} onChange={(e) => setBelow(e.target.value)}
            placeholder={'Cofundador · Jefe de Desarrollo Web\n+54 9 11 1234-5678 · ariel@arlequin.com.ar\nwww.arlequin.com.ar'} />
        </label>
        <label className="ml-sig-toggle">
          <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
          Agregar la firma por defecto en mails nuevos y respuestas
        </label>
        <span className="adm-muted">Vista previa:</span>
        <SignatureFrame html={preview} />
        {err && <p className="adm-error">{err}</p>}
        <div className="ml-compose-actions">
          <span style={{ flex: 1 }} />
          <button type="button" className="adm-btn ghost" onClick={cancel} disabled={busy}>Cancelar</button>
          <button type="button" className="adm-btn primary" onClick={save} disabled={busy || uploading || !supported || !linkOk}>{busy ? 'Guardando…' : 'Guardar'}</button>
        </div>
      </div>
    </Modal>
  );
}
