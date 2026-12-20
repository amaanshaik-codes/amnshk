// Search only the visible catalogue data. Never fetch the contents of notes.
(() => {
  const controls = document.querySelector('.filter');
  const input = controls.querySelector('input');
  const clear = controls.querySelector('button');
  const status = controls.querySelector('[role="status"]');
  const list = document.getElementById('filter-list');
  const normalize = text => text.toLowerCase().normalize('NFD')
    .replace(/\p{M}/gu, '').replace(/[-_/]/g, ' ').trim();
  const folders = [...list.querySelectorAll('.tree-branch')];
  const details = [...list.querySelectorAll('details')];
  const month = new Intl.DateTimeFormat('en', { month: 'long', timeZone: 'UTC' });
  const rows = [...list.querySelectorAll('.tree-line, .tag-list li')].map(row => {
    const path = [];
    for (let branch = row.closest('.tree-branch'); branch; branch = branch.parentElement.closest('.tree-branch')) {
      path.unshift(branch.querySelector('.DIR').textContent);
    }
    const date = row.querySelector('time');
    const title = row.querySelector('a span, .DIR').textContent;
    const terms = [...path, title];
    if (date) terms.push(date.textContent, date.dateTime, month.format(new Date(date.dateTime)));
    return { row, text: normalize(terms.join(' ')) };
  });

  let saved;
  function filter() {
    const query = normalize(input.value);
    const words = query.split(/\s+/);
    if (query && !saved) saved = details.map(folder => folder.open);
    let count = 0;
    for (const { row, text } of rows) {
      const matched = words.every(word => text.includes(word));
      row.hidden = !matched;
      if (matched) count++;
    }
    // A matching child also needs its path and all enclosing folders.
    for (const branch of folders) {
      branch.hidden = !branch.querySelector('.tree-line:not([hidden])');
      branch.querySelector('.tree-line').hidden = false;
    }
    details.forEach((folder, i) => {
      if (query) folder.open = true;
      else if (saved) folder.open = saved[i];
    });
    if (!query) saved = null;
    clear.hidden = !input.value;
    status.textContent = !query ? '' : count ? count + (count === 1 ? ' match' : ' matches') : 'No matches';
  }

  clear.addEventListener('click', () => {
    input.value = '';
    filter();
    input.focus();
  });
  input.addEventListener('input', filter);
  input.addEventListener('keydown', event => {
    if (event.key === 'Escape' && input.value) {
      event.preventDefault();
      clear.click();
    }
  });
  controls.hidden = false;
  filter();
})();
