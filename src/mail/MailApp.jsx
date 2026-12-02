import { useCallback, useEffect, useState } from 'react';
import { supabase, isConfigured } from '../admin/lib/supabase';
import { ADMIN_ICON } from '../admin/lib/format';
import Login from '../admin/pages/Login';
import MessageView from './MessageView';
import Compose from './Compose';
import { SignatureSettings } from './Signature';
import {
  myMailboxes, listMessages, unreadCount, getMessage, markRead, moveTo, deleteForever, fmtDate, bodyText,
  loadDraft, draftHasContent,
} from './lib/mailApi';
import '../admin/admin.css';
import { useTheme, ThemeButton } from '../admin/lib/theme';
import './mail.css';

const FOLDERS = [
  { id: 'inbox', label: 'Recibidos' },
  { id: 'sent', label: 'Enviados' },
  { id: 'trash', label: 'Papelera' },
];
const POLL_MS = 60_000;

const prefixed = (p, s = '') => (new RegExp(`^${p}:`, 'i').test(s.trim()) ? s.trim() : `${p}: ${s.trim()}`);

function useSession() {
  const [session, setSession] = useState(undefined);
  useEffect(() => {
    if (!isConfigured) return setSession(null);
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);
  return session;
}

function Mailbox({ session, boxes: initialBoxes, theme, onToggleTheme }) {
  const [boxes, setBoxes] = useState(initialBoxes);
  const [box, setBox] = useState(initialBoxes[0]);
  const [sigOpen, setSigOpen] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  useEffect(() => { supabase.rpc('is_admin').then(({ data }) => setIsAdmin(Boolean(data))); }, []);
  const [folder, setFolder] = useState('inbox');
  const [search, setSearch] = useState('');
  const [items, setItems] = useState(null);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(null);      // full message
  const [draft, setDraft] = useState(null);    // compose modal
  const [err, setErr] = useState(null);
  const [toast, setToast] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [hasDraft, setHasDraft] = useState(false);
  useEffect(() => { setHasDraft(draftHasContent(loadDraft(box.id))); }, [box.id]);

  // Un borrador por casilla: responder/reenviar con uno pendiente pide confirmación.
  const startDraft = (d) => {
    if (draftHasContent(loadDraft(box.id))
      && !window.confirm('Tenés un borrador sin enviar. ¿Reemplazarlo por este mensaje nuevo?')) return;
    setDraft(d);
  };
  const compose = () => { const d = loadDraft(box.id); setDraft(draftHasContent(d) ? d : {}); };

  const refresh = useCallback(async () => {
    try {
      const [list, n] = await Promise.all([listMessages(box.id, folder, search), unreadCount(box.id)]);
      setItems(list);
      setUnread(n);
      setErr(null);
    } catch (e) { setErr(e.message); }
  }, [box.id, folder, search]);

  useEffect(() => { setItems(null); setOpen(null); }, [box.id, folder]);
  useEffect(() => {
    const t = setTimeout(refresh, search ? 300 : 0);
    return () => clearTimeout(t);
  }, [refresh, search]);
  useEffect(() => {
    const tick = () => document.visibilityState === 'visible' && refresh();
    const id = setInterval(tick, POLL_MS);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', tick); };
  }, [refresh]);
  useEffect(() => {
    document.title = `${unread ? `(${unread}) ` : ''}Correo · ${box.address}`;
  }, [unread, box.address]);

  const flash = (t) => { setToast(t); setTimeout(() => setToast(null), 3000); };

  const openMsg = async (it) => {
    try {
      const m = await getMessage(it.id);
      setOpen(m);
      if (!m.is_read) {
        await markRead(m.id);
        setItems((l) => l.map((x) => (x.id === m.id ? { ...x, is_read: true } : x)));
        setUnread((n) => Math.max(0, n - 1));
      }
    } catch (e) { setErr(e.message); }
  };

  const act = async (fn, msg) => {
    try { await fn(); setOpen(null); flash(msg); refresh(); } catch (e) { setErr(e.message); }
  };

  const reply = (all) => {
    const m = open;
    const self = box.address;
    const to = m.folder === 'sent' ? m.to_addrs : [m.reply_to[0] || m.from_addr];
    const cc = all ? [...m.to_addrs, ...m.cc_addrs].filter((a) => a !== self && !to.includes(a)) : [];
    startDraft({
      to: to.join(', '), cc: cc.join(', '), subject: prefixed('Re', m.subject), reply_to_message_id: m.id,
      quoted_header: `El ${fmtDate(m.sent_at, true)}, ${m.from_name || m.from_addr} escribió:`,
      quoted_body: bodyText(m),
    });
  };

  const forward = () => {
    const m = open;
    startDraft({
      to: '', subject: prefixed('Fwd', m.subject), attachments: m.attachments,
      quoted_header: `---------- Mensaje reenviado ----------\nDe: ${m.from_name ? `${m.from_name} <${m.from_addr}>` : m.from_addr}\nFecha: ${fmtDate(m.sent_at, true)}\nAsunto: ${m.subject}\nPara: ${m.to_addrs.join(', ')}`,
      quoted_body: bodyText(m),
    });
  };

  return (
    <div className={`ml-shell${open ? ' reading' : ''}`}>
      <aside className={`adm-side ml-side${menuOpen ? ' open' : ''}`}>
        <div className="adm-brand">
          <img src={ADMIN_ICON} alt="" />
          <span>Arlequín<small>Correo</small></span>
        </div>
        {boxes.length > 1 && (
          <label className="adm-field ml-box-select">
            <span>Casilla</span>
            <select value={box.id} onChange={(e) => { setBox(boxes.find((b) => b.id === e.target.value)); setMenuOpen(false); }}>
              {boxes.map((b) => <option key={b.id} value={b.id}>{b.address}</option>)}
            </select>
          </label>
        )}
        <button className="adm-btn primary block ml-new" onClick={() => { compose(); setMenuOpen(false); }}>✉ {hasDraft ? 'Seguir borrador' : 'Redactar'}</button>
        <nav>
          {FOLDERS.map((f) => (
            <button key={f.id} className={f.id === folder ? 'active' : ''} onClick={() => { setFolder(f.id); setMenuOpen(false); }}>
              {f.label}
              {f.id === 'inbox' && unread > 0 && <span className="adm-nav-badge">{unread}</span>}
            </button>
          ))}
        </nav>
        <button className="adm-btn ghost block adm-switch" onClick={() => { setSigOpen(true); setMenuOpen(false); }}>✎ Firma</button>
        {isAdmin && <a className="adm-btn ghost block adm-switch" href="/login#cuentas">⚙ Administración</a>}
        <ThemeButton theme={theme} onToggle={onToggleTheme} />
        <div className="adm-user">
          <span title={session.user.email}>{box.address}</span>
          <button className="adm-btn ghost small" onClick={() => supabase.auth.signOut()}>Salir</button>
        </div>
      </aside>
      {menuOpen && <div className="adm-side-backdrop" onClick={() => setMenuOpen(false)} />}

      <section className="ml-list-pane">
        <header className="ml-list-head">
          <button className="adm-icon-btn adm-menu-btn" onClick={() => setMenuOpen(true)} aria-label="Menú">☰</button>
          <h1>{FOLDERS.find((f) => f.id === folder).label}</h1>
          <button className="adm-icon-btn" onClick={refresh} title="Actualizar" aria-label="Actualizar">⟳</button>
        </header>
        <input className="ml-search" type="search" placeholder="Buscar…" value={search} onChange={(e) => setSearch(e.target.value)} />
        {err && <p className="adm-error">{err}</p>}
        {items === null ? <div className="adm-spinner" /> : items.length === 0 ? (
          <p className="adm-muted ml-empty">{search ? 'Sin resultados.' : 'No hay mensajes.'}</p>
        ) : (
          <ul className="ml-list">
            {items.map((it) => (
              <li key={it.id}>
                <button className={`ml-item${it.is_read ? '' : ' unread'}${open?.id === it.id ? ' active' : ''}`} onClick={() => openMsg(it)}>
                  <span className="ml-item-top">
                    <span className="ml-item-from">{folder === 'sent' ? `Para: ${it.to_addrs.join(', ')}` : it.from_name || it.from_addr}</span>
                    <span className="ml-item-date">{it.has_attachments && '📎 '}{fmtDate(it.sent_at)}</span>
                  </span>
                  <span className="ml-item-subj">{it.subject || '(sin asunto)'}</span>
                  <span className="ml-item-snip">{it.snippet}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="ml-read-pane">
        {open ? (
          <MessageView
            msg={open}
            onBack={() => setOpen(null)}
            onReply={() => reply(false)}
            onReplyAll={() => reply(true)}
            onForward={forward}
            onToggleRead={() => act(() => markRead(open.id, false), 'Marcado como no leído')}
            onTrash={() => act(() => moveTo(open.id, 'trash'), 'Movido a la papelera')}
            onRestore={() => act(() => moveTo(open.id, open.from_addr === box.address ? 'sent' : 'inbox'), 'Restaurado')}
            onDelete={() => window.confirm('¿Borrar este mensaje para siempre? No se puede deshacer.') && act(() => deleteForever(open.id), 'Borrado')}
          />
        ) : (
          <div className="ml-placeholder adm-muted">Elegí un mensaje para leerlo.</div>
        )}
      </section>

      {draft && (
        <Compose mailbox={box} draft={draft}
          onClose={(saved) => {
            setDraft(null);
            const has = draftHasContent(loadDraft(box.id));
            setHasDraft(has);
            if (saved && has) flash('Borrador guardado');
          }}
          onSent={() => { setDraft(null); setHasDraft(false); flash('Mensaje enviado'); if (folder === 'sent') refresh(); }} />
      )}
      {sigOpen && (
        <SignatureSettings mailbox={box} onClose={() => setSigOpen(false)}
          onSaved={(row) => {
            setBoxes((l) => l.map((b) => (b.id === row.id ? row : b)));
            setBox(row);
            setSigOpen(false);
            flash('Firma guardada');
          }} />
      )}
      {toast && <div className="ml-toast" role="status">{toast}</div>}
    </div>
  );
}

export default function MailApp() {
  const session = useSession();
  const [theme, toggleTheme] = useTheme();
  const [boxes, setBoxes] = useState(undefined);
  const [denied, setDenied] = useState(false);

  useEffect(() => {
    document.title = 'Arlequín · Correo';
    document.documentElement.classList.add('adm-html');
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    document.head.appendChild(meta);
    const icon = document.querySelector("link[rel~='icon']") ?? document.head.appendChild(document.createElement('link'));
    icon.rel = 'icon';
    icon.type = 'image/avif';
    icon.href = ADMIN_ICON;
  }, []);

  useEffect(() => {
    if (!session) return setBoxes(undefined);
    myMailboxes().then((b) => {
      if (b.length) { setBoxes(b); setDenied(false); }
      else { setDenied(true); supabase.auth.signOut(); }
    }).catch(() => { setDenied(true); supabase.auth.signOut(); });
  }, [session]);

  if (!isConfigured) {
    return <div className="adm-root adm-center"><div className="adm-card"><h2>Falta configurar Supabase</h2></div></div>;
  }
  if (session === undefined || (session && !boxes)) {
    return <div className="adm-root adm-center"><div className="adm-spinner" /></div>;
  }
  return (
    <div className="adm-root">
      {session
        ? <Mailbox session={session} boxes={boxes} theme={theme} onToggleTheme={toggleTheme} />
        : <Login denied={denied} subtitle="Correo @arlequin.com.ar" deniedMessage="Ese usuario no tiene una casilla de correo asignada." />}
    </div>
  );
}
