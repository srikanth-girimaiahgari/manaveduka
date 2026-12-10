const systemTheme = matchMedia('(prefers-color-scheme: dark)');
const themeChoices = { system: 'System', light: 'Light', dark: 'Dark' };

function themePreference() {
  try {
    const saved = localStorage.getItem('mv_theme');
    return Object.hasOwn(themeChoices, saved) ? saved : 'system';
  } catch {
    return 'system';
  }
}

let selectedTheme = themePreference();

function applyTheme() {
  const dark = selectedTheme === 'dark' || (selectedTheme === 'system' && systemTheme.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#1a141b' : '#FFF4DF');
  document.querySelectorAll('[data-theme-choice]').forEach(button => {
    button.setAttribute('aria-pressed', String(button.dataset.themeChoice === selectedTheme));
  });
}

function mountThemeMenu(container) {
  if (!container) return;
  container.innerHTML = `<details class="language theme-menu">
    <summary aria-label="${tr('Appearance')}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
      stroke-width="1.7" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/></svg></summary>
    <div class="language-options"></div></details>`;
  const menu = container.querySelector('details');
  for (const [value, label] of Object.entries(themeChoices)) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.themeChoice = value;
    button.textContent = tr(label);
    button.addEventListener('click', () => {
      selectedTheme = value;
      try { localStorage.setItem('mv_theme', value); } catch {}
      applyTheme();
      menu.open = false;
      menu.querySelector('summary').focus();
    });
    menu.querySelector('.language-options').append(button);
  }
  applyTheme();
}

systemTheme.addEventListener('change', applyTheme);
window.addEventListener('storage', event => {
  if (event.key === 'mv_theme') {
    selectedTheme = themePreference();
    applyTheme();
  }
});
document.addEventListener('click', event => {
  document.querySelectorAll('.theme-menu[open]').forEach(menu => {
    if (!menu.contains(event.target)) menu.open = false;
  });
});
document.addEventListener('keydown', event => {
  const menu = event.target.closest?.('.theme-menu');
  if (!menu) return;
  if (event.key === 'Escape' && menu.open) {
    event.preventDefault();
    menu.open = false;
    menu.querySelector('summary').focus();
  }
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();
    menu.open = true;
    const buttons = [...menu.querySelectorAll('button')];
    const position = buttons.indexOf(event.target);
    const step = event.key === 'ArrowDown' ? 1 : -1;
    const index = position < 0 ? (step > 0 ? 0 : buttons.length - 1) :
      (position + step + buttons.length) % buttons.length;
    buttons[index].focus();
  }
});
applyTheme();
