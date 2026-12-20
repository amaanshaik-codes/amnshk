// Load a single badge when the page is actually visible, including when
// a background tab or a prerendered page is opened for the first time.
function showVisitors() {
  if (document.visibilityState !== 'visible' || document.prerendering) return;
  document.removeEventListener('visibilitychange', showVisitors);
  document.removeEventListener('prerenderingchange', showVisitors);

  const badge = new Image(108, 24);
  badge.className = 'visit-counter';
  badge.alt = 'Estimated unique visitors';
  badge.fetchPriority = 'low';
  badge.src = navigator.webdriver ? '/api/visitors' : '/api/visitors?visit=1';
  // Journal pages participate in the same count but have no footer.
  document.querySelector('.badges')?.append(badge);
}

document.addEventListener('visibilitychange', showVisitors);
document.addEventListener('prerenderingchange', showVisitors);
showVisitors();
