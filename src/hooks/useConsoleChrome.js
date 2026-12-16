import { useEffect } from 'react';

// Match the overscroll gutter and colorScheme behind the workout console to
// the active theme (refined obsidian in dark mode, warm chalk in light mode),
// then restore the app chrome as soon as the user leaves the session.
export default function useConsoleChrome() {
  useEffect(() => {
    const { body } = document;
    const root = document.documentElement;
    const previous = {
      backgroundImage: body.style.backgroundImage,
      backgroundColor: body.style.backgroundColor,
      colorScheme: body.style.colorScheme,
    };

    const syncTheme = () => {
      const isLight = root.classList.contains('theme-light');
      body.style.backgroundImage = 'none';
      body.style.backgroundColor = isLight ? '#F7F6F2' : '#111211';
      body.style.colorScheme = isLight ? 'light' : 'dark';
    };

    body.style.transition = 'background-color 220ms ease';
    syncTheme();

    const observer = new MutationObserver(syncTheme);
    observer.observe(root, { attributes: true, attributeFilter: ['class'] });

    return () => {
      observer.disconnect();
      body.style.backgroundImage = previous.backgroundImage;
      body.style.backgroundColor = previous.backgroundColor;
      body.style.colorScheme = previous.colorScheme;
    };
  }, []);
}

