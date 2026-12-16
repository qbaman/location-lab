(() => {
  'use strict';
  const key = 'location-lab-theme';
  const system = matchMedia('(prefers-color-scheme: dark)');
  let preference = 'system';
  try {
    const stored = localStorage.getItem(key);
    if (stored === 'dark' || stored === 'light') preference = stored;
  } catch { /* The setting still works for this visit. */ }

  function apply() {
    const dark = preference === 'system' ? system.matches : preference === 'dark';
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.querySelector('meta[name="theme-color"]').content = dark ? '#121a1e' : '#f5f7f8';
  }

  apply();
  system.addEventListener('change', apply);
  document.addEventListener('DOMContentLoaded', () => {
    const select = document.getElementById('themeChoice');
    select.value = preference;
    select.addEventListener('change', () => {
      preference = select.value;
      apply();
      try { localStorage.setItem(key, preference); } catch { /* Storage is optional. */ }
    });
  });
})();
