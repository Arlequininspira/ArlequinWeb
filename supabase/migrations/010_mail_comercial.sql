-- ═══════════════════════════════════════════════════════════════════════════
--  010 — ariel@ / lucas@ y casilla comercial@arlequin.com.ar
--  Pegar en Supabase → SQL Editor → Run. Idempotente. Requiere 006, 007 y 009.
--
--  1. Las casillas cambian de dirección (bandeja, mails y firma se conservan,
--     sólo cambia la address):
--       agonzalez@arlequin.com.ar   → ariel@arlequin.com.ar
--       lrementeria@arlequin.com.ar → lucas@arlequin.com.ar
--     Las direcciones viejas quedan como alias de las nuevas, así no se pierde
--     nada de lo que todavía llegue a agonzalez@ / lrementeria@.
--  2. comercial@ pasa a tener bandeja propia en /mails (además de seguir
--     siendo alias). Dueño: el login de ariel@. Miembros: ariel@ y lucas@.
--     Se elige en el menú "Casilla"; no tiene contraseña propia.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 1. Renombrar casillas ────────────────────────────────────────────────
update public.mailboxes set address = 'ariel@arlequin.com.ar'
where address = 'agonzalez@arlequin.com.ar'
  and not exists (select 1 from public.mailboxes where address = 'ariel@arlequin.com.ar');

update public.mailboxes set address = 'lucas@arlequin.com.ar'
where address = 'lrementeria@arlequin.com.ar'
  and not exists (select 1 from public.mailboxes where address = 'lucas@arlequin.com.ar');

-- comercial@ reparte ahora a las direcciones nuevas.
update public.mail_aliases set target = 'ariel@arlequin.com.ar'
where target = 'agonzalez@arlequin.com.ar'
  and not exists (select 1 from public.mail_aliases a2
                  where a2.address = mail_aliases.address and a2.target = 'ariel@arlequin.com.ar');
update public.mail_aliases set target = 'lucas@arlequin.com.ar'
where target = 'lrementeria@arlequin.com.ar'
  and not exists (select 1 from public.mail_aliases a2
                  where a2.address = mail_aliases.address and a2.target = 'lucas@arlequin.com.ar');
delete from public.mail_aliases where target in ('agonzalez@arlequin.com.ar', 'lrementeria@arlequin.com.ar');

-- Las viejas siguen recibiendo: alias → casilla nueva.
insert into public.mail_aliases (address, target) values
  ('agonzalez@arlequin.com.ar',   'ariel@arlequin.com.ar'),
  ('lrementeria@arlequin.com.ar', 'lucas@arlequin.com.ar')
on conflict do nothing;

-- ── 2. Casilla comercial@ ────────────────────────────────────────────────
insert into public.mailboxes (address, display_name, user_id)
select 'comercial@arlequin.com.ar', 'Arlequín Comercial', m.user_id
from public.mailboxes m
where m.address = 'ariel@arlequin.com.ar'
on conflict (address) do nothing;

insert into public.mailbox_members (mailbox_id, user_id)
select c.id, m.user_id
from public.mailboxes c
join public.mailboxes m on m.address in ('ariel@arlequin.com.ar', 'lucas@arlequin.com.ar')
where c.address = 'comercial@arlequin.com.ar'
on conflict do nothing;

-- ── Comprobación ─────────────────────────────────────────────────────────
-- Casillas: ariel@, lucas@ y comercial@ (con 2 miembros).
select c.address, c.display_name, count(mm.user_id) as miembros
from public.mailboxes c
left join public.mailbox_members mm on mm.mailbox_id = c.id
group by c.address, c.display_name
order by c.address;
-- Alias: agonzalez@→ariel@, lrementeria@→lucas@, comercial@→ariel@/lucas@/Gmails.
select address, target from public.mail_aliases order by address, target;
