// Modo claro / oscuro del panel (/login) y del correo (/mails).
// Se guarda en localStorage y se aplica como clase en <html> (html.adm-light).
// Por defecto: claro.
import { useEffect, useState } from 'react';

const KEY = 'adm-theme';
const read = () => { try { return localStorage.getItem(KEY) === 'dark' ? 'dark' : 'light'; } catch { return 'light'; } };

export function useTheme() {
  const [theme, setTheme] = useState(read);
  useEffect(() => {
    document.documentElement.classList.toggle('adm-light', theme === 'light');
    try { localStorage.setItem(KEY, theme); } catch { /* */ }
  }, [theme]);
  useEffect(() => () => document.documentElement.classList.remove('adm-light'), []);
  return [theme, () => setTheme((t) => (t === 'light' ? 'dark' : 'light'))];
}

export function ThemeButton({ theme, onToggle }) {
  return (
    <button type="button" className="adm-btn ghost block adm-switch adm-theme-btn" onClick={onToggle}>
      {theme === 'light' ? '☾ Modo oscuro' : '☀ Modo claro'}
    </button>
  );
}
