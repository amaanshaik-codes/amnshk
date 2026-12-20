// Keep the plain list of links on wide pages and without scripting. If the
// shortcuts would wrap, make them a disclosure on one line with Top.
(() => {
  const links = document.getElementById('jump-links');
  const nav = links.parentElement;
  const button = nav.querySelector('button');
  const label = nav.querySelector('span');

  function expand(open) {
    button.setAttribute('aria-expanded', String(open));
    links.hidden = !open;
  }

  let lastWidth;
  function fit() {
    const available = nav.clientWidth;
    // Opening and closing changes the height. Re-measuring then would hide
    // the focused control and send keyboard users back to the document.
    if (available === lastWidth) return;
    lastWidth = available;
    const focused = nav.contains(document.activeElement);
    const wasOpen = !button.hidden && !links.hidden;
    nav.classList.add('fitted');
    nav.classList.remove('compact');
    label.hidden = false;
    button.hidden = true;
    links.hidden = false;
    const compact = nav.scrollWidth > available;
    nav.classList.toggle('compact', compact);
    label.hidden = compact;
    button.hidden = !compact;
    expand(!compact || wasOpen);
    if (focused && document.activeElement === document.body) {
      (compact ? button : links.firstElementChild).focus({ preventScroll: true });
    }
  }

  button.addEventListener('click', () => expand(links.hidden));
  nav.addEventListener('click', event => {
    if (!button.hidden && event.target.closest('a')) expand(false);
  });
  nav.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !button.hidden && !links.hidden) {
      expand(false);
      button.focus();
    }
  });
  nav.addEventListener('focusout', event => {
    if (!button.hidden && !nav.contains(event.relatedTarget)) expand(false);
  });
  fit();
  new ResizeObserver(fit).observe(nav);
})();
