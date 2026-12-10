-- ═══════════════════════════════════════════════════════════════════════════
--  015 — Corrige Para/CC de mails internos ya recibidos (reemplaza a 014)
--  Pegar en Supabase → SQL Editor → Run. Idempotente. Requiere 006.
--
--  014 buscaba la copia en "Enviados" por Message-ID, pero el proveedor de
--  envío lo reemplaza al despachar, así que nunca coincidía. Acá se empareja
--  por remitente + asunto + hora (±15 min) y se copian Para/CC reales.
-- ═══════════════════════════════════════════════════════════════════════════

update public.mail_messages r
set to_addrs = s.to_addrs,
    cc_addrs = s.cc_addrs
from public.mail_messages s
where s.folder = 'sent'
  and r.folder <> 'sent'
  and r.id <> s.id
  and r.from_addr = s.from_addr
  and r.subject = s.subject
  and r.sent_at between s.sent_at - interval '15 minutes' and s.sent_at + interval '15 minutes'
  and (r.to_addrs is distinct from s.to_addrs or r.cc_addrs is distinct from s.cc_addrs);
