import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { signatureHtml, signatureOpts } from '../../api/_lib/signature.js';
import { SignatureFrame } from './Signature';
import { uploadAttachment, sendMail, fmtSize, saveDraft, deleteDraft, draftHasContent } from './lib/mailApi';

const MAX_TOTAL = 30 * 1024 * 1024;

// draft: { to, cc, subject, text, quoted_header?, quoted_body?, reply_to_message_id?, attachments? (forwarded),
//          signature?: bool, draft_id?, saved_at? (abierto desde Borradores) }
// Se muestra en el panel de lectura (no es un popup: no se cierra con un clic
// afuera). Varios abiertos a la vez: los no activos quedan montados y ocultos
// (hidden) y aparecen como pestañas minimizadas abajo (MailApp).
// draft.draft_id lo asigna MailApp; draft.saved_at = ya existe en Borradores.
// onClose(saved: bool): saved = quedó guardado en Borradores.
// onMinimize(): pasar a la barra de abajo. onTitle(asunto): para la pestaña.
// closeRequest: número que cambia cuando la pestaña pide cerrar (guarda y cierra).
// onDraftsChanged(): la lista de borradores cambió (para refrescar la carpeta).
export default function Compose({
  mailbox, draft, hidden = false, closeRequest = 0, onClose, onSent, onMinimize, onTitle, onDraftsChanged,
}) {
  const [showCc, setShowCc] = useState(Boolean(draft.cc));
  const [withSig, setWithSig] = useState(draft.signature ?? mailbox.signature_enabled !== false);
  const sigPreview = useMemo(() => signatureHtml(mailbox.signature_text || '', signatureOpts(mailbox)),
    [mailbox.signature_text, mailbox.signature_html, mailbox.signature_image_url, mailbox.signature_image_link]);
  const [atts, setAtts] = useState(draft.attachments || []);
  const [uploading, setUploading] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const clientId = useRef(crypto.randomUUID()); // idempotency: double-click won't send twice
  const fileRef = useRef(null);
  const formRef = useRef(null);
  // Borrador: se guarda en cuanto el usuario toca algo (no al abrir una respuesta vacía).
  const dirty = useRef(Boolean(draft.saved_at));
  const saveTimer = useRef(null);
  const draftId = useRef(draft.draft_id || crypto.randomUUID());
  const stored = useRef(Boolean(draft.saved_at)); // existe en Borradores
  const chain = useRef(Promise.resolve());        // guardados en orden, de a uno
  const [saveState, setSaveState] = useState(draft.saved_at ? 'saved' : null); // saving | saved | error

  const snapshot = useCallback(() => {
    const fd = new FormData(formRef.current);
    return {
      to: String(fd.get('to') ?? draft.to ?? ''),
      cc: String(fd.get('cc') ?? draft.cc ?? ''),
      subject: String(fd.get('subject') ?? ''),
      text: String(fd.get('text') ?? ''),
      quoted_header: draft.quoted_header || '',
      quoted_body: draft.quoted_body || '',
      reply_to_message_id: draft.reply_to_message_id || null,
      attachments: atts,
      signature: withSig,
    };
  }, [atts, withSig, draft]);

  const persist = useCallback(() => {
    clearTimeout(saveTimer.current);
    if (!dirty.current || !formRef.current) return chain.current;
    const d = { ...snapshot(), draft_id: draftId.current };
    const has = draftHasContent(d);
    if (!has && !stored.current) return chain.current;
    chain.current = chain.current.then(async () => {
      setSaveState('saving');
      try {
        if (has) { await saveDraft(mailbox.id, d); stored.current = true; }
        else { await deleteDraft(mailbox.id, d.draft_id); stored.current = false; }
        setSaveState(has ? 'saved' : null);
      } catch { setSaveState('error'); }
    });
    return chain.current;
  }, [mailbox.id, snapshot]);

  const touch = () => {
    dirty.current = true;
    onTitle?.(formRef.current?.elements.subject?.value || '');
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(persist, 800);
  };
  // Adjuntos / firma cambian fuera del onInput del form.
  useEffect(() => { if (dirty.current) persist(); }, [atts, withSig]); // eslint-disable-line react-hooks/exhaustive-deps
  // Cerrar la pestaña o recargar: guardar lo último.
  useEffect(() => {
    window.addEventListener('beforeunload', persist);
    return () => { window.removeEventListener('beforeunload', persist); clearTimeout(saveTimer.current); };
  }, [persist]);

  const close = async () => {
    if (busy) return;
    await persist();
    onClose(stored.current);
    onDraftsChanged?.();
  };
  const discard = async () => {
    if (busy) return;
    clearTimeout(saveTimer.current);
    dirty.current = false;
    await chain.current;
    if (stored.current) await deleteDraft(mailbox.id, draftId.current).catch(() => {});
    onClose(false);
    onDraftsChanged?.();
  };

  // Cerrar pedido desde la pestaña minimizada.
  useEffect(() => { if (closeRequest) close(); }, [closeRequest]); // eslint-disable-line react-hooks/exhaustive-deps

  const total = atts.reduce((s, a) => s + (a.size || 0), 0);

  const addFiles = async (files) => {
    setErr(null);
    for (const f of files) {
      if (total + f.size > MAX_TOTAL) { setErr('Los adjuntos no pueden superar 30 MB en total.'); break; }
      setUploading((n) => n + 1);
      try {
        const a = await uploadAttachment(mailbox.id, f);
        dirty.current = true;
        setAtts((list) => [...list, a]);
      } catch (e) {
        setErr(`No se pudo subir ${f.name}: ${e.message}`);
      } finally {
        setUploading((n) => n - 1);
      }
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setBusy(true);
    setErr(null);
    try {
      await sendMail({
        mailbox_id: mailbox.id,
        client_id: clientId.current,
        to: String(fd.get('to') || ''),
        cc: String(fd.get('cc') || ''),
        subject: String(fd.get('subject') || ''),
        text: String(fd.get('text') || ''),
        signature: withSig,
        quoted_header: draft.quoted_header || '',
        quoted_body: draft.quoted_body || '',
        reply_to_message_id: draft.reply_to_message_id || null,
        attachments: atts,
      });
      clearTimeout(saveTimer.current);
      dirty.current = false;
      await chain.current;
      if (stored.current) await deleteDraft(mailbox.id, draftId.current).catch(() => {});
      onSent();
      onDraftsChanged?.();
    } catch (e2) {
      setErr(e2.message);
      setBusy(false);
    }
  };

  const title = draft.reply_to_message_id ? 'Responder' : draft.subject?.startsWith('Fwd:') ? 'Reenviar' : 'Nuevo mensaje';

  return (
    <section className="ml-compose-pane" hidden={hidden} aria-label={title}>
      <header className="ml-compose-head">
        <h2>{title}</h2>
        {saveState && (
          <span className={`ml-draft-note ${saveState === 'error' ? 'adm-error-text' : 'adm-muted'}`}>
            {saveState === 'saving' ? 'Guardando…' : saveState === 'error' ? 'No se pudo guardar' : 'Guardado en Borradores'}
          </span>
        )}
        <button type="button" className="adm-icon-btn" onClick={onMinimize} disabled={busy} title="Minimizar" aria-label="Minimizar">—</button>
        <button type="button" className="adm-icon-btn" onClick={close} disabled={busy} title="Cerrar (queda en Borradores)" aria-label="Cerrar">✕</button>
      </header>
      <form ref={formRef} className="ml-compose" onSubmit={submit} onInput={touch}>
        <div className="ml-from adm-muted">De: {mailbox.display_name ? `${mailbox.display_name} <${mailbox.address}>` : mailbox.address}</div>
        <label className="adm-field">
          <span>Para <small className="adm-muted">(separá varias direcciones con coma)</small></span>
          <div className="adm-input-group">
            <input name="to" type="text" defaultValue={draft.to || ''} required autoFocus={!draft.to} autoComplete="email" />
            {!showCc && <button type="button" className="adm-btn ghost small" onClick={() => setShowCc(true)}>CC</button>}
          </div>
        </label>
        {showCc && (
          <label className="adm-field"><span>CC</span><input name="cc" type="text" defaultValue={draft.cc || ''} /></label>
        )}
        <label className="adm-field"><span>Asunto</span><input name="subject" type="text" defaultValue={draft.subject || ''} /></label>
        {/* Hoja del mail como la ve el destinatario: texto, firma (sola, como en
            Outlook) y el mensaje citado. */}
        <div className="ml-paper">
          <textarea name="text" rows={10} aria-label="Mensaje" placeholder="Escribí tu mensaje…"
            defaultValue={draft.text || ''} autoFocus={Boolean(draft.to)} />
          {withSig && <SignatureFrame html={sigPreview} fit />}
          {(draft.quoted_header || draft.quoted_body) && (
            <details className="ml-quoted">
              <summary>{draft.reply_to_message_id ? 'Mensaje original (se incluye abajo)' : 'Mensaje reenviado (se incluye abajo)'}</summary>
              <pre>{draft.quoted_header}{'\n'}{draft.quoted_body}</pre>
            </details>
          )}
        </div>
        <label className="ml-sig-toggle">
          <input type="checkbox" checked={withSig} onChange={(e) => { dirty.current = true; setWithSig(e.target.checked); }} />
          Firma
        </label>

        <div className="ml-atts">
          {atts.map((a) => (
            <span key={a.storage_path} className="ml-att">
              📎 {a.filename} <small>{fmtSize(a.size)}</small>
              <button type="button" className="adm-icon-btn" aria-label={`Quitar ${a.filename}`}
                onClick={() => { dirty.current = true; setAtts((l) => l.filter((x) => x.storage_path !== a.storage_path)); }}>✕</button>
            </span>
          ))}
          {uploading > 0 && <span className="adm-muted">Subiendo {uploading}…</span>}
        </div>
        <input ref={fileRef} type="file" multiple hidden onChange={(e) => { addFiles([...e.target.files]); e.target.value = ''; }} />

        {err && <p className="adm-error">{err}</p>}
        <div className="ml-compose-actions">
          <button type="button" className="adm-btn ghost" onClick={() => fileRef.current.click()} disabled={busy}>Adjuntar</button>
          <span style={{ flex: 1 }} />
          <button type="button" className="adm-btn ghost" onClick={discard} disabled={busy} title="Borra el borrador">Descartar</button>
          <button className="adm-btn primary" disabled={busy || uploading > 0}>{busy ? 'Enviando…' : 'Enviar'}</button>
        </div>
      </form>
    </section>
  );
}
