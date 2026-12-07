// User-selectable appearance: theme + accent color.
// Applied by setting a class / CSS variables on <html>; consumed across the app.
//
// Each accent has a soft tone for the dark theme and a deeper tone for the
// light theme, so filled buttons and selected states keep their edge on a
// near-white background. Text on any accent fill is always dark ink.

export const ACCENTS = {
  blue:   { key: 'blue',   label: 'Butter',   color: '#F2F0A8', light: '#E3D45C', fg: '#141413' },
  green:  { key: 'green',  label: 'Mint',     color: '#BFE6DD', light: '#7CC7B6', fg: '#141413' },
  violet: { key: 'violet', label: 'Lavender', color: '#D5C8EB', light: '#B4A0E0', fg: '#141413' },
  orange: { key: 'orange', label: 'Ochre',    color: '#EBD3A2', light: '#DDB062', fg: '#141413' },
  pink:   { key: 'pink',   label: 'Blush',    color: '#F8CBE2', light: '#EE9DC5', fg: '#141413' },
  cyan:   { key: 'cyan',   label: 'Sky',      color: '#B8D8EB', light: '#86BCDD', fg: '#141413' },
};

export const ACCENT_LIST = Object.values(ACCENTS);

const THEME_COLOR = { dark: '#141413', light: '#F8F7F4' };

export const applyAppearance = ({ theme = 'dark', accent = 'blue' } = {}) => {
  const root = document.documentElement;
  const isLight = theme === 'light';
  root.classList.toggle('theme-light', isLight);
  const a = ACCENTS[accent] || ACCENTS.blue;
  root.style.setProperty('--brand', isLight ? a.light : a.color);
  root.style.setProperty('--brand-fg', a.fg);
  root.style.setProperty('--page-bg', isLight ? THEME_COLOR.light : THEME_COLOR.dark);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', isLight ? THEME_COLOR.light : THEME_COLOR.dark);
};
