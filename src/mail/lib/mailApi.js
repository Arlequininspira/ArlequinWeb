import { supabase, q } from '../../admin/lib/supabase';

const LIST_COLS = 'id,folder,from_addr,from_name,to_addrs,cc_addrs,subject,snippet,is_read,has_attachments,sent_at';

// select * so it keeps working before migration 008 adds the signature columns.
export const myMailboxes = () =>
  q(supabase.from('mailboxes').select('*').order('address'));

// fields: { signature_text, signature_enabled, signature_image_url?, signature_image_link? }
export const saveSignature = (mailboxId, fields) =>
  q(supabase.from('mailboxes').update(fields).eq('id', mailboxId).select('*'));

// Firma con imagen propia: se achica a 960px de ancho (se ve a 480, nítida en
// retina) y se sube al bucket público mail-sig. Devuelve la URL pública.
const SIG_MAX_W = 960;
async function shrinkImage(file) {
  if (file.type === 'image/gif') return file; // animado: tal cual
  const bmp = await createImageBitmap(file);
  if (bmp.width <= SIG_MAX_W && file.size < 400 * 1024) return file;
  const w = Math.min(SIG_MAX_W, bmp.width);
  const h = Math.round(bmp.height * (w / bmp.width));
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bmp, 0, 0, w, h);
  const type = file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png';
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('No se pudo procesar la imagen.'))), type, 0.9));
}

// raw: subir tal cual (recortes de una firma HTML, ya tienen su tamaño).
export async function uploadSignatureImage(mailboxId, file, { raw = false } = {}) {
  if (!/^image\/(png|jpeg|gif)$/.test(file.type)) throw new Error('Usá una imagen PNG, JPG o GIF.');
  const blob = raw ? file : await shrinkImage(file);
  if (blob.size > 2 * 1024 * 1024) throw new Error('La imagen supera 2 MB.');
  const ext = blob.type === 'image/jpeg' ? 'jpg' : blob.type === 'image/gif' ? 'gif' : 'png';
  const path = `${mailboxId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from('mail-sig').upload(path, blob, { contentType: blob.type, cacheControl: '31536000' });
  if (error) throw new Error(error.message);
  return supabase.storage.from('mail-sig').getPublicUrl(path).data.publicUrl;
}

// Borra una imagen vieja de la firma (best effort).
export async function removeSignatureImage(url) {
  const m = /\/mail-sig\/(.+)$/.exec(url || '');
  if (m) await supabase.storage.from('mail-sig').remove([decodeURIComponent(m[1])]).catch(() => {});
}

// ── Borradores (tabla mail_drafts, migración 013) ───────────────────────
// Forma en la app: { draft_id, to, cc, subject, text, quoted_header, quoted_body,
//                    reply_to_message_id, attachments, signature, saved_at }
// Sin la migración (tabla inexistente) caen a localStorage de este navegador.
export const draftHasContent = (d) => Boolean(d && (d.to?.trim() || d.cc?.trim() || d.subject?.trim() || d.text?.trim() || d.attachments?.length));

const localKey = (mailboxId) => `ml-drafts:${mailboxId}`;
const readLocal = (mailboxId) => { try { return JSON.parse(localStorage.getItem(localKey(mailboxId)) || '{}'); } catch { return {}; } };
const writeLocal = (mailboxId, all) => { try { localStorage.setItem(localKey(mailboxId), JSON.stringify(all)); } catch { /* lleno */ } };
let noTable = false;
const missingTable = (e) => /mail_drafts|PGRST205|42P01|schema cache/i.test(e?.message || '');

const fromRow = (r) => ({
  draft_id: r.id, to: r.to_addrs, cc: r.cc_addrs, subject: r.subject, text: r.body,
  quoted_header: r.quoted_header, quoted_body: r.quoted_body, reply_to_message_id: r.reply_to_message_id,
  attachments: r.attachments || [], signature: r.signature, saved_at: Date.parse(r.updated_at),
});
const toRow = (mailboxId, d) => ({
  id: d.draft_id, mailbox_id: mailboxId, to_addrs: d.to || '', cc_addrs: d.cc || '', subject: d.subject || '',
  body: d.text || '', quoted_header: d.quoted_header || '', quoted_body: d.quoted_body || '',
  reply_to_message_id: d.reply_to_message_id || null, attachments: d.attachments || [],
  signature: d.signature !== false, updated_at: new Date().toISOString(),
});

export async function listDrafts(mailboxId) {
  if (!noTable) {
    const { data, error } = await supabase.from('mail_drafts').select('*').eq('mailbox_id', mailboxId)
      .order('updated_at', { ascending: false }).limit(200);
    if (!error) return data.map(fromRow);
    if (!missingTable(error)) throw new Error(error.message);
    noTable = true;
  }
  return Object.values(readLocal(mailboxId)).sort((a, b) => b.saved_at - a.saved_at);
}

export async function saveDraft(mailboxId, d) {
  if (!noTable) {
    const { error } = await supabase.from('mail_drafts').upsert(toRow(mailboxId, d));
    if (!error) return;
    if (!missingTable(error)) throw new Error(error.message);
    noTable = true;
  }
  writeLocal(mailboxId, { ...readLocal(mailboxId), [d.draft_id]: { ...d, saved_at: Date.now() } });
}

export async function deleteDraft(mailboxId, draftId) {
  if (!noTable) {
    const { error } = await supabase.from('mail_drafts').delete().eq('id', draftId);
    if (!error) return;
    if (!missingTable(error)) throw new Error(error.message);
    noTable = true;
  }
  const all = readLocal(mailboxId);
  delete all[draftId];
  writeLocal(mailboxId, all);
}

// Borrador viejo (versión anterior: uno por casilla en localStorage) → carpeta Borradores.
export async function migrateOldDraft(mailboxId) {
  const key = `ml-draft:${mailboxId}`;
  let old = null;
  try { old = JSON.parse(localStorage.getItem(key) || 'null'); } catch { /* */ }
  if (!old) return;
  if (draftHasContent(old)) await saveDraft(mailboxId, { ...old, draft_id: crypto.randomUUID() });
  localStorage.removeItem(key);
}

export function listMessages(mailboxId, folder, search = '') {
  let query = supabase.from('mail_messages').select(LIST_COLS)
    .eq('mailbox_id', mailboxId).eq('folder', folder)
    .order('sent_at', { ascending: false }).limit(200);
  // PostgREST "or" syntax breaks on , ( ) — strip them from the term.
  const t = search.replace(/[,()*%\\]/g, ' ').trim();
  if (t) query = query.or(['subject', 'from_addr', 'from_name', 'snippet'].map((c) => `${c}.ilike.*${t}*`).join(','));
  return q(query);
}

export async function unreadCount(mailboxId) {
  const { count, error } = await supabase.from('mail_messages').select('id', { count: 'exact', head: true })
    .eq('mailbox_id', mailboxId).eq('folder', 'inbox').eq('is_read', false);
  if (error) throw new Error(error.message);
  return count ?? 0;
}

export async function getMessage(id) {
  const [msg] = await q(supabase.from('mail_messages').select('*').eq('id', id));
  if (!msg) throw new Error('El mensaje ya no existe.');
  const attachments = msg.has_attachments
    ? await q(supabase.from('mail_attachments').select('id,filename,content_type,size,storage_path').eq('message_id', id).order('created_at'))
    : [];
  return { ...msg, attachments };
}

export const markRead = (id, is_read = true) => q(supabase.from('mail_messages').update({ is_read }).eq('id', id));
export const moveTo = (id, folder) => q(supabase.from('mail_messages').update({ folder }).eq('id', id));
export const deleteForever = (id) => q(supabase.from('mail_messages').delete().eq('id', id).eq('folder', 'trash'));

export async function attachmentUrl(path, filename) {
  const { data, error } = await supabase.storage.from('mail').createSignedUrl(path, 300, { download: filename || true });
  if (error) throw new Error(error.message);
  return data.signedUrl;
}

// Only formats the browser renders without running sender code: PDF (sandboxed
// viewer) and raster images. SVG/HTML are excluded — as a same-origin blob they
// could run script.
const PREVIEW_TYPES = {
  pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
  gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp',
};
export function previewType(a) {
  const ext = (a.filename || '').split('.').pop().toLowerCase();
  const ct = (a.content_type || '').toLowerCase();
  if (PREVIEW_TYPES[ext]) return PREVIEW_TYPES[ext];
  return Object.values(PREVIEW_TYPES).includes(ct) ? ct : null;
}

// Blob URL with a forced, safe MIME type (never trusts the stored one).
export async function attachmentPreviewUrl(a) {
  const type = previewType(a);
  if (!type) throw new Error('Este tipo de archivo no tiene vista previa.');
  const { data, error } = await supabase.storage.from('mail').download(a.storage_path);
  if (error) throw new Error(error.message);
  return URL.createObjectURL(new Blob([data], { type }));
}

export async function uploadAttachment(mailboxId, file) {
  const name = file.name.replace(/[\\/\x00-\x1f]/g, '_').slice(0, 150) || 'archivo';
  // Storage keys reject accents/ñ and most symbols; the real name travels in `filename`.
  const key = name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w.\-()]/g, '_') || 'archivo';
  const path = `${mailboxId}/out/${crypto.randomUUID()}/${key}`;
  const { error } = await supabase.storage.from('mail').upload(path, file, { contentType: file.type || 'application/octet-stream' });
  if (error) throw new Error(error.message);
  return { storage_path: path, filename: name, content_type: file.type || null, size: file.size };
}

export async function sendMail(payload) {
  const { data } = await supabase.auth.getSession();
  const res = await fetch('/api/mail/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session?.access_token}` },
    body: JSON.stringify(payload),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(j.error || `Error ${res.status}`);
  return j;
}

// ── Formatting helpers ──────────────────────────────────────────────────
export function fmtDate(iso, long = false) {
  const d = new Date(iso);
  const now = new Date();
  if (long) return d.toLocaleString('es-AR', { dateStyle: 'full', timeStyle: 'short' });
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
  if (d.getFullYear() === now.getFullYear()) return d.toLocaleDateString('es-AR', { day: 'numeric', month: 'short' });
  return d.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: '2-digit' });
}

export const fmtSize = (n) => (n == null ? '' : n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(0)} KB` : `${(n / 1048576).toFixed(1)} MB`);

export function htmlToText(html = '') {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('style,script,head').forEach((n) => n.remove());
  doc.querySelectorAll('br').forEach((n) => n.replaceWith('\n'));
  doc.querySelectorAll('p,div,tr,li,h1,h2,h3,h4').forEach((n) => n.append('\n'));
  return (doc.body.textContent || '').replace(/\n{3,}/g, '\n\n').trim();
}

export const bodyText = (m) => m.text_body || htmlToText(m.html_body || '');
