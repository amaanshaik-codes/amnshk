// Measure at the reader's actual width and font size. Without this script
// the full Markdown stays visible and there is no inactive control.
const text = document.getElementById('intro-text');
const toggle = text.nextElementSibling;
const links = text.querySelectorAll('a');
let expanded = false;

function updateIntro() {
  text.classList.add('preview');
  const overflows = text.scrollHeight > text.clientHeight + 1;
  text.classList.toggle('preview', overflows && !expanded);
  // Clipped links still participate in tab order unless explicitly excluded.
  // Leave links that fit in the preview fully usable.
  const bottom = text.getBoundingClientRect().bottom;
  for (const link of links) {
    link.inert = !expanded && overflows && link.getBoundingClientRect().top >= bottom;
  }
  toggle.hidden = !overflows;
  toggle.setAttribute('aria-expanded', String(expanded));
  toggle.textContent = expanded ? 'Show less' : 'Read more';
}

toggle.addEventListener('click', event => {
  expanded = !expanded;
  updateIntro();
  if (expanded && event.detail === 0) {
    text.tabIndex = -1;
    text.focus({ preventScroll: true });
  }
  if (!expanded && text.getBoundingClientRect().top < 0) {
    text.scrollIntoView({ block: 'start' });
  }
});

updateIntro();
new ResizeObserver(updateIntro).observe(text);
