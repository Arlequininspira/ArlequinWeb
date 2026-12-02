-- ═══════════════════════════════════════════════════════════════════════════
--  013 — Borradores de correo (carpeta "Borradores" en /mails)
--  Pegar en Supabase → SQL Editor → Run. Idempotente. Requiere 006 y 007.
--
--  Redactar guarda solo mientras escribís. Varios borradores por casilla,
--  sincronizados entre dispositivos. Se borran al enviar o al descartar.
--  Los adjuntos ya subidos viven en Storage (<casilla>/out/...) y acá se
--  guarda la lista (jsonb) para volver a mandarlos.
-- ═══════════════════════════════════════════════════════════════════════════

create table if not exists public.mail_drafts (
  id                  uuid primary key,          -- lo genera el navegador
  mailbox_id          uuid not null references public.mailboxes (id) on delete cascade,
  to_addrs            text not null default '',
  cc_addrs            text not null default '',
  subject             text not null default '',
  body                text not null default '',
  quoted_header       text not null default '',
  quoted_body         text not null default '',
  reply_to_message_id uuid references public.mail_messages (id) on delete set null,
  attachments         jsonb not null default '[]',
  signature           boolean not null default true,
  updated_at          timestamptz not null default now(),
  created_at          timestamptz not null default now()
);
create index if not exists mail_drafts_list_idx on public.mail_drafts (mailbox_id, updated_at desc);

alter table public.mail_drafts enable row level security;

drop policy if exists mail_drafts_own on public.mail_drafts;
create policy mail_drafts_own on public.mail_drafts
  for all to authenticated
  using (public.owns_mailbox(mailbox_id)) with check (public.owns_mailbox(mailbox_id));

revoke all on public.mail_drafts from anon, authenticated;
grant select, insert, update, delete on public.mail_drafts to authenticated;
