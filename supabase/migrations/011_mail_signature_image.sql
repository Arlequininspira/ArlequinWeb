-- ═══════════════════════════════════════════════════════════════════════════
--  011 — Firma con imagen propia por casilla
--  Pegar en Supabase → SQL Editor → Run. Idempotente. Requiere 006–008.
--
--  Cada casilla puede subir su propia firma desde /mails → Firma:
--    · una imagen (tarjeta con nombre, teléfono…) con un link, o
--    · un HTML de firma (tabla de imágenes recortadas, cada una con su link);
--      las imágenes embebidas se suben al bucket y el HTML queda en signature_html.
--  Sin firma propia se usa la imagen fija de /firma (comercial@, info@, etc.).
--  Bucket público "mail-sig": los clientes de correo tienen que poder
--  cargar la imagen sin sesión. Ruta: <mailbox_id>/<uuid>.<ext>
-- ═══════════════════════════════════════════════════════════════════════════

alter table public.mailboxes add column if not exists signature_image_url text not null default '';
alter table public.mailboxes add column if not exists signature_image_link text not null default '';
alter table public.mailboxes add column if not exists signature_html text not null default '';

grant update (signature_text, signature_enabled, signature_image_url, signature_image_link, signature_html)
  on public.mailboxes to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('mail-sig', 'mail-sig', true, 2097152, array['image/png', 'image/jpeg', 'image/gif'])  -- 2 MB
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Lectura pública la da el bucket (public = true). Escribir/borrar: sólo en
-- carpetas de casillas propias (mail_path_owned, migración 006).
drop policy if exists mail_sig_upload on storage.objects;
create policy mail_sig_upload on storage.objects
  for insert to authenticated with check (bucket_id = 'mail-sig' and public.mail_path_owned(name));

drop policy if exists mail_sig_select on storage.objects;
create policy mail_sig_select on storage.objects
  for select to authenticated using (bucket_id = 'mail-sig' and public.mail_path_owned(name));

drop policy if exists mail_sig_delete on storage.objects;
create policy mail_sig_delete on storage.objects
  for delete to authenticated using (bucket_id = 'mail-sig' and public.mail_path_owned(name));
