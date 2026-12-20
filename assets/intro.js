// Measure at the reader's actual width and font size. Without this script
// the full Markdown stays visible and there is no inactive control.
const text = document.getElementById('intro-text');
const body = text.firstElementChild;
const toggle = text.nextElementSibling;
let expanded = false;

function updateIntro() {
  // Measure the unclipped content so the result is independent of click state.
  const previewHeight = 2 * parseFloat(getComputedStyle(text).lineHeight);
  const overflows = body.getBoundingClientRect().height > previewHeight + 0.5;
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
new ResizeObserver(updateIntro).observe(body);
