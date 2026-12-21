/**
 * Sets the theme before the page is painted, so that it does not flash. It is
 * a file of its own because the security policy refuses scripts inside pages.
 */
(() => {
  const root = document.documentElement;
  const system = matchMedia('(prefers-color-scheme: dark)');
  // A choice lasts as long as the browser tab, as in src/app/settings.ts.
  const chosen = () => {
    try {
      return sessionStorage.getItem('stillsays-theme');
    } catch {
      return null;
    }
  };
  const apply = () => {
    root.dataset.theme = chosen() ?? (system.matches ? 'dark' : 'light');
  };
  system.addEventListener('change', apply);
  apply();
})();
