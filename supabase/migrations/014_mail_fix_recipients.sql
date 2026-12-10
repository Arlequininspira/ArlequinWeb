-- ═══════════════════════════════════════════════════════════════════════════
--  014 — Corrige Para/CC de mails internos ya recibidos
--  Pegar en Supabase → SQL Editor → Run. Idempotente. Requiere 006.
--
--  Los mails recibidos guardaban como "Para" la casilla que recibió la copia
--  (ej.: Lucas manda a un externo con CC a Ariel → Ariel veía "Para: ariel").
--  Si el mail salió desde el panel, la copia en "Enviados" tiene el mismo
--  Message-ID y los destinatarios reales: se copian de ahí.
-- ═══════════════════════════════════════════════════════════════════════════

update public.mail_messages r
set to_addrs = s.to_addrs,
    cc_addrs = s.cc_addrs
from public.mail_messages s
where s.folder = 'sent'
  and r.folder <> 'sent'
  and r.id <> s.id
  and r.message_id is not null
  and btrim(r.message_id, '<> ') = btrim(s.message_id, '<> ')
  and (r.to_addrs is distinct from s.to_addrs or r.cc_addrs is distinct from s.cc_addrs);
