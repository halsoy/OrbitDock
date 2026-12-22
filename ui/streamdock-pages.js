// Stream Dock uses numbered pages within its registered OrbitDock scenes.
// Loaded after the original inspector; the original settings keys/reset behavior are retained.
(() => {
  const defaults = { Flight: 1, Ship: 2, 'On Foot': 3, Social: 4, Mining: 5, Salvage: 6, Scanning: 7 };
  const originalFill = fillPageSelect;
  const hints = new WeakMap();
  function describe(value) {
    if (/^page:([1-9]\d?)$/.test(value)) return 'Assigned manually: page ' + Number(value.slice(5)) + '.';
    if (defaults[value]) return 'Bundled default: page ' + defaults[value] + ' — ' + value + '.';
    if (value === 'Ship Weapons' || value === 'Ship IFCS') return 'No separate page on these docks; uses the seat fallback (normally Ship, page 2).';
    if (value === 'none') return 'This situation will not change pages.';
    if (value === 'same') return 'Uses the assignment of the seat/condition named above.';
    return 'Choose a bundled default or an explicit page number.';
  }
  fillPageSelect = function(select, value) {
    originalFill(select, value);
    for (const item of [...select.options]) {
      if (defaults[item.value]) item.textContent = item.value + ' — default page ' + defaults[item.value];
      if (item.value === 'Ship Weapons' || item.value === 'Ship IFCS') item.textContent = item.value + ' — seat fallback';
      // A restored manual assignment must not acquire a duplicate “custom” option.
      if (/^page:([1-9]\d?)$/.test(item.value)) item.textContent = 'Page ' + Number(item.value.slice(5)) + ' (manual)';
    }
    for (let page = 1; page <= 99; page++) {
      const key = 'page:' + page;
      if (![...select.options].some(item => item.value === key)) select.appendChild(option(key, 'Page ' + page + ' (manual)'));
    }
    let hint = hints.get(select);
    if (!hint) {
      hint = document.createElement('p'); hint.className = 'hint';
      select.parentNode.appendChild(hint); hints.set(select, hint);
      select.addEventListener('change', () => { hint.textContent = describe(select.value); });
    }
    hint.textContent = describe(value);
  };
  const panel = document.getElementById('global-profiles');
  if (panel) {
    const info = document.createElement('p'); info.className = 'hint'; info.setAttribute('id', 'orbitdock-page-help');
    info.textContent = 'Page assignments apply to the OrbitDock scene for each enabled dock. Select “Page N (manual)” to use your own arrangement, e.g. On foot → Page 5. Create that page in Stream Dock first; choosing a number does not create it. Settings apply to all enabled docks.';
    panel.insertBefore(info, panel.firstChild);
    const numbered = document.createElement('p'); numbered.className = 'hint';
    numbered.textContent = 'Bundled pages: 1 Flight (PILOT); 2 Ship (SHIP); 3 On Foot (SELF); 4 Social (SOCIAL); 5 Mining (MINE); 6 Salvage (SALV); 7 Scanning (SCAN). EVA follows On foot by default; gunner uses the crew-seat fallback. Switching requires Stream Dock 3.10.206 or newer.';
    panel.insertBefore(numbered, info.nextSibling || panel.firstChild);
  }
})();
