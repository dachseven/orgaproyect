const THEMES = [
  { id: 'dark', name: 'Oscuro', icon: '◐' },
  { id: 'light', name: 'Claro', icon: '◑' }
];

let currentThemeIdx = 0;

function applyTheme(idx) {
  currentThemeIdx = ((idx % THEMES.length) + THEMES.length) % THEMES.length;
  const theme = THEMES[currentThemeIdx];
  document.body.dataset.colorMode = theme.id;

  const indicator = document.getElementById('theme-indicator');
  if (indicator) {
    indicator.textContent = theme.icon + ' ' + theme.name;
    indicator.setAttribute('aria-label', `Tema ${theme.name.toLowerCase()}`);
  }

  try { localStorage.setItem('memsim-theme', currentThemeIdx); } catch(e) {}
}

function themePrev() { applyTheme(currentThemeIdx - 1); }
function themeNext() { applyTheme(currentThemeIdx + 1); }

// Restaurar tema guardado al cargar
(function() {
  try {
    const saved = localStorage.getItem('memsim-theme');
    if (saved !== null) {
      const parsed = parseInt(saved, 10);
      if (!isNaN(parsed) && parsed >= 0 && parsed < THEMES.length) {
        currentThemeIdx = parsed;
      }
    }
  } catch(e) {}
  document.addEventListener('DOMContentLoaded', () => applyTheme(currentThemeIdx));
})();
