// Measure at the reader's actual width and font size. Without this script
// the full Markdown stays visible and there is no inactive control.
const text = document.getElementById('intro-text');
const toggle = text.nextElementSibling;
let expanded = false;

function updateIntro() {
  text.classList.add('preview');
  const overflows = text.scrollHeight > text.clientHeight + 1;
  text.classList.toggle('preview', overflows && !expanded);
  toggle.hidden = !overflows;
  toggle.setAttribute('aria-expanded', String(expanded));
  toggle.textContent = expanded ? 'Show less' : 'Read more';
}

toggle.addEventListener('click', () => {
  expanded = !expanded;
  updateIntro();
  if (!expanded && text.getBoundingClientRect().top < 0) {
    text.scrollIntoView({ block: 'start' });
  }
});

// Tab navigation should never land on a link clipped by the preview.
text.addEventListener('focusin', event => {
  if (!expanded && event.target.getBoundingClientRect().bottom > text.getBoundingClientRect().bottom) {
    expanded = true;
    updateIntro();
  }
});

updateIntro();
new ResizeObserver(updateIntro).observe(text);
