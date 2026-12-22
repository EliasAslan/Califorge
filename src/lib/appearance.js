// User-selectable appearance: theme + accent color.
// Applied by setting a class / CSS variables on <html>; consumed across the app.
//
// Each accent has a soft tone for the dark theme and a deeper tone for the
// light theme, so filled buttons and selected states keep their edge on a
// near-white background. Text on any accent fill is always dark ink.

export const ACCENTS = {
  stone:  { key: 'stone',  label: 'Chalk Stone', color: '#E4D5BE', light: '#7D6340', fg: '#111214', lightFg: '#FFFFFF' },
  blue:   { key: 'blue',   label: 'Butter',      color: '#F2F0A8', light: '#E6D86E', fg: '#111214', lightFg: '#111214' },
  green:  { key: 'green',  label: 'Mint',        color: '#BCE3D8', light: '#8AD0BE', fg: '#111214', lightFg: '#111214' },
  violet: { key: 'violet', label: 'Lavender',    color: '#D5C8EE', light: '#B8A6E4', fg: '#111214', lightFg: '#111214' },
  orange: { key: 'orange', label: 'Peach',       color: '#F3D2B3', light: '#E8B88A', fg: '#111214', lightFg: '#111214' },
  pink:   { key: 'pink',   label: 'Blush',       color: '#F6C8E0', light: '#EE9EC7', fg: '#111214', lightFg: '#111214' },
  cyan:   { key: 'cyan',   label: 'Sky',         color: '#B8D9EE', light: '#8CC2E4', fg: '#111214', lightFg: '#111214' },
};

export const ACCENT_LIST = Object.values(ACCENTS);

const THEME_COLOR = { dark: '#0F1012', light: '#F6F6F4' };

export const applyAppearance = ({ theme = 'dark', accent = 'stone' } = {}) => {
  const root = document.documentElement;
  const isLight = theme === 'light';
  root.classList.toggle('theme-light', isLight);
  const a = ACCENTS[accent] || ACCENTS.stone;
  root.style.setProperty('--brand', isLight ? a.light : a.color);
  root.style.setProperty('--brand-fg', isLight ? (a.lightFg || a.fg) : a.fg);
  root.style.setProperty('--page-bg', isLight ? THEME_COLOR.light : THEME_COLOR.dark);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', isLight ? THEME_COLOR.light : THEME_COLOR.dark);
};
