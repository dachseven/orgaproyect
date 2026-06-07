// ══════════════════════════════════════════════════════════
// THEME SWITCHER — MEM_SIM v4.0
// Carga automática de temas desde css/ — agrega un CSS y
// aparece solo. Orden: alfabético, con "dark" primero.
// ══════════════════════════════════════════════════════════

// ── Lista de temas disponibles en css/ ──────────────────
// Para agregar un tema: ponés styles-NOMBRE.css en css/
// y agregás su entrada acá con id, name e icon.
// El id debe coincidir con el nombre del archivo sin "styles-" y ".css"
// (dark es especial: usa styles.css)

const THEMES = [
  {
    id: 'dark',
    name: 'Dark',
    file: 'css/styles.css',
    icon: '◼'
  },
  {
    id: 'blueprint',
    name: 'Blueprint',
    file: 'css/styles-blueprint.css',
    icon: '◈'
  },
  {
    id: 'retro',
    name: 'Retro',
    file: 'css/styles-retro.css',
    icon: '▣'
  },
  {
    id: 'diario',
    name: 'Diario',
    file: 'css/styles-diario.css',
    icon: '✦'
  },
  {
    id: 'steamdeck',
    name: 'Steam Deck',
    file: 'css/styles-STEAM-DECK-FULL.css',
    icon: '🎮'
  },
  {
    id: 'aineural',
    name: 'AI Neural Network',
    file: 'css/styles-AI-NEURAL-NETWORK-FULL.css',
    icon: '🧠'
  },
  {
    id: 'cyberpunk',
    name: 'Cyberpunk Neon',
    file: 'css/styles-CYBERPUNK-NEON.css',
    icon: '🌆'
  },
  {
    id: 'industrial',
    name: 'Industrial Brutalist',
    file: 'css/styles-INDUSTRIAL-BRUTALIST.css',
    icon: '🏭'
  }
];

// ── Íconos sugeridos para nuevos temas ──────────────────
// ◼ ◈ ▣ ✦ ◆ ◉ ▲ ★ ⬟ ⬡ ◐ ⊕ ✿ ⬢ ◇ ⊞ ⬛ ⊠

let currentThemeIdx = 0;

function applyTheme(idx) {
  currentThemeIdx = ((idx % THEMES.length) + THEMES.length) % THEMES.length;
  const theme = THEMES[currentThemeIdx];

  const link = document.getElementById('main-stylesheet');
  if (link) link.href = theme.file;

  const indicator = document.getElementById('theme-indicator');
  if (indicator) indicator.textContent = theme.icon + ' ' + theme.name;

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
        currentThemeIdx = parsed - 1; // applyTheme suma 1
      }
    }
  } catch(e) {}
  document.addEventListener('DOMContentLoaded', () => applyTheme(currentThemeIdx));
})();
