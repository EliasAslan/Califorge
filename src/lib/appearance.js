// User-selectable appearance: theme + accent color.
// Applied by setting a class / CSS variables on <html>; consumed across the app.

export const ACCENTS = {
  blue:   { key: 'blue',   label: 'Butter',   color: '#F2F0A8', fg: '#1E1A2E' },
  green:  { key: 'green',  label: 'Mint',     color: '#D8ECE8', fg: '#1E1A2E' },
  violet: { key: 'violet', label: 'Lavender', color: '#D5C8EB', fg: '#1E1A2E' },
  orange: { key: 'orange', label: 'Ochre',    color: '#EBD3A2', fg: '#1E1A2E' },
  pink:   { key: 'pink',   label: 'Blush',    color: '#F8CBE2', fg: '#1E1A2E' },
  cyan:   { key: 'cyan',   label: 'Sky',      color: '#B8D8EB', fg: '#1E1A2E' },
};

export const ACCENT_LIST = Object.values(ACCENTS);

export const applyAppearance = ({ theme = 'dark', accent = 'blue' } = {}) => {
  const root = document.documentElement;
  if (theme === 'light') root.classList.add('theme-light');
  else root.classList.remove('theme-light');
  const a = ACCENTS[accent] || ACCENTS.blue;
  root.style.setProperty('--brand', a.color);
  root.style.setProperty('--brand-fg', a.fg);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'light' ? '#F7F6FA' : '#1E1A2E');
};