(() => {
  function words(value) {
    return value.normalize('NFKD').toLowerCase().replace(/\p{M}/gu, '')
      .replace(/['’]/g, '').match(/[\p{L}\p{N}]+/gu) || [];
  }

  function stem(word) {
    if (word.length < 4) return word;
    if (word === 'movies') return 'movie';
    if (word.endsWith('ies') && word.length > 5) return word.slice(0, -3) + 'y';
    if (word.endsWith('s') && !/(ss|us|is)$/.test(word)) return word.slice(0, -1);
    return word.length > 5 ? word.replace(/(ing|ed)$/, '') : word;
  }

  // Each group starts with its main subject. Recognise related language in
  // queries without treating e.g. "Watch Dogs" as a film about dogs.
  const related = new Map();
  for (const group of [
    'film movie cinema watch flick', 'music song album listen artist band soundtrack',
    'book novel author literature library', 'readings article read', 'game gaming videogame play',
    'journal diary entry daily log calendar', 'writing essay opinion thoughts',
    'instagram socialmedia socials', 'phone smartphone mobile',
    'economics money economy finance wealth', 'psychology mind behaviour behavior mental',
    'history historical past stories', 'people biographies biography person',
    'law legal legislation', 'philosophy philosopher', 'links websites bookmarks resources',
    'directory sitemap files tree', 'consulting consultant consultancy',
  ]) {
    const terms = group.split(' ').map(stem);
    for (const term of terms) related.set(term, terms[0]);
  }
  const filler = new Set(('a an the and of for in on from my me to is are i you your what whats where ' +
    'why how can do did does about show find give some any with looking something please ' +
    'by should would could want like using use tell when who which recommend recommendations').split(' '));

  // Allow a single substitution, transposition, dropped or extra letter.
  function close(a, b) {
    if (a.length < 4 || Math.abs(a.length - b.length) > 1 || /\d/.test(a)) return false;
    let i = 0;
    while (i < a.length && a[i] === b[i]) i++;
    if (a.length !== b.length) {
      return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
    }
    return a.slice(i + 1) === b.slice(i + 1) ||
      (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  }

  function createSearch(pages) {
    const tokens = text => {
      const terms = new Set(words(text).map(stem));
      if (terms.has('social') && (terms.has('media') || terms.has('network'))) terms.add('socialmedia');
      return terms;
    };
    const index = pages.map(page => {
      const title = words(page.title);
      return {
        page, phrase: title.join(' '), title: tokens(page.title),
        subject: stem(title.at(-1) || ''), section: tokens(page.section),
        preview: tokens(page.preview), body: tokens(page.terms),
      };
    });

    function score(word, item, terms) {
      const { title, section, preview, body, subject } = item;
      if (title.has(word)) return 12;
      // In “music by [artist]”, don't count “music” twice if the name
      // also happens to be a music-related term.
      const subjectWord = related.get(word);
      const topic = subjectWord !== word && terms.includes(subjectWord) ? null : subjectWord;
      if (topic && subject === topic) return 12;
      if (topic && section.has(topic)) return 6;
      let best = section.has(word) ? 5 : preview.has(word) ? 4 : body.has(word) ? 2 : 0;
      if (topic) {
        if (title.has(topic)) return 9;
        if (preview.has(topic)) best = Math.max(best, 3);
      }
      // Limit approximate matching to short fields, even for very long books.
      for (const term of title) {
        if (word.length >= 2 && term.startsWith(word)) return 8;
        if (!topic && close(word, term)) best = Math.max(best, 7);
      }
      return best;
    }

    return query => {
      const raw = words(query);
      if (!raw.length) return [];
      const phrase = raw.join(' ');
      const meaningful = phrase.replace(/\bsocial (media|networks?)\b/g, 'socialmedia')
        .replace(/\bvideo games?\b/g, 'videogame').split(' ').filter(w => !filler.has(w));
      // A request for something to watch is about films. Keep literal
      // searches for titles like “Watch Dogs” intact.
      if (meaningful.length === 1 && /\b(what|something|recommend)\b/.test(phrase)
          && ['watch', 'listen', 'play', 'read'].includes(meaningful[0])) {
        meaningful[0] = related.get(meaningful[0]);
      }
      const terms = [...new Set((meaningful.length ? meaningful : raw).map(stem))];
      const results = [];
      let bestCoverage = 0;
      for (const item of index) {
        const weights = terms.map(term => score(term, item, terms));
        const hits = weights.filter(Boolean).length;
        const exact = item.phrase === phrase;
        // A direct topic match can still answer a longer question. Avoid
        // letting scattered words in a book outweigh a focused page title.
        const strongTitle = weights.some(weight => weight >= 9);
        if (!exact && !strongTitle && hits < Math.ceil(terms.length / 2)) continue;
        const coverage = hits / terms.length;
        const rank = (exact ? 100 : item.phrase.startsWith(phrase) ? 8 : 0)
          + (terms.length === 1 && related.get(terms[0]) === item.subject ? 10 : 0)
          + (terms.length > 1 && hits === terms.length ? 8 : 0)
          + (strongTitle ? 9 : 0) + 4 * coverage
          + weights.reduce((sum, n) => sum + n, 0) * (.6 + .4 * coverage);
        bestCoverage = Math.max(bestCoverage, hits);
        results.push({ page: item.page, rank, hits, strongTitle });
      }
      return results.filter(result => result.hits === bestCoverage || result.strongTitle)
        .sort((a, b) => b.rank - a.rank ||
          b.page.href.split('#')[0].localeCompare(a.page.href.split('#')[0]) ||
          a.page.title.localeCompare(b.page.title))
        .map(result => result.page);
    };
  }

  // Use the same tokenizer for the static build and the browser.
  if (typeof module !== 'undefined') {
    module.exports = { words, createSearch };
    return;
  }

  const trigger = document.querySelector('.search-trigger');
  const panel = document.getElementById('site-search');
  const input = document.getElementById('search-query');
  const status = panel.querySelector('.search-status');
  const list = panel.querySelector('.search-results');
  let search, loading, returnFocus, returnY;

  function render() {
    list.replaceChildren();
    const query = input.value.trim();
    panel.hidden = !query;
    if (!query) {
      status.textContent = '';
      return;
    }
    if (!search) {
      status.textContent = loading ? 'Loading search…' : 'Search could not load. Close and reopen to retry.';
      return;
    }
    const results = search(query);
    status.textContent = results.length
      ? results.length + (results.length === 1 ? ' result' : ' results')
      : 'No results';
    const fragment = document.createDocumentFragment();
    for (const { href, title, section, preview } of results) {
      const row = document.createElement('li');
      const link = document.createElement('a');
      link.href = href;
      const name = document.createElement('span');
      name.textContent = title;
      link.append(name);
      if (section) {
        const path = document.createElement('small');
        path.textContent = section;
        link.append(path);
      }
      if (preview) {
        const excerpt = document.createElement('span');
        excerpt.className = 'search-excerpt';
        excerpt.textContent = preview;
        link.append(excerpt);
      }
      row.append(link);
      fragment.append(row);
    }
    list.append(fragment);

  }

  function openSearch() {
    if (input.hidden) {
      returnFocus = document.activeElement;
      returnY = window.scrollY;
    }
    input.hidden = false;
    trigger.setAttribute('aria-expanded', 'true');
    trigger.setAttribute('aria-label', 'Close search');
    trigger.title = 'Close search (Esc)';
    input.focus();
    input.select();
    if (!search && !loading) {
      loading = fetch('/search-index.json').then(response => {
        if (!response.ok) throw new Error('Search unavailable');
        return response.json();
      }).then(pages => { search = createSearch(pages); })
        .catch(() => { search = null; })
        .finally(() => { loading = null; render(); });
    }
    render();
  }

  function closeSearch(restore = true) {
    input.hidden = true;
    input.value = '';
    trigger.setAttribute('aria-expanded', 'false');
    trigger.setAttribute('aria-label', 'Search site');
    trigger.title = 'Search site (/)';
    render();
    if (restore) {
      const previous = returnFocus === document.body ? trigger : returnFocus;
      previous.focus({ preventScroll: true });
      window.scrollTo(0, returnY);
    }
  }

  trigger.hidden = false;
  trigger.addEventListener('click', () => input.hidden ? openSearch() : closeSearch());
  // Reveal the original content before following a same-page anchor.
  list.addEventListener('click', event => {
    const link = event.target.closest('a');
    if (link && link.pathname === location.pathname && !event.ctrlKey && !event.metaKey && !event.shiftKey) closeSearch(false);
  });
  input.addEventListener('input', render);
  input.addEventListener('keydown', event => {
    if (event.isComposing) return;
    if (event.key === 'Enter') list.querySelector('a')?.click();
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      list.querySelector('a')?.focus();
    }
  });
  list.addEventListener('keydown', event => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const row = event.target.closest('li');
    if (!row) return;
    if (event.key === 'ArrowDown') row.nextElementSibling?.firstElementChild.focus();
    else (row.previousElementSibling?.firstElementChild || input).focus();
  });
  document.addEventListener('keydown', event => {
    if (!input.hidden && event.key === 'Escape' && !event.isComposing) {
      event.preventDefault();
      closeSearch();
      return;
    }
    if (event.altKey || event.target.isContentEditable ||
        event.target.matches('input, textarea, select')) return;
    if ((event.key === '/' && !event.ctrlKey && !event.metaKey) ||
        (event.key.toLowerCase() === 'k' && (event.ctrlKey || event.metaKey))) {
      event.preventDefault();
      openSearch();
    }
  });
})();
