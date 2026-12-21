(() => {
  const messages = [
    'Bruh.',
    'Ayo?!',
    'Damn son!',
    'Hold up...',
    'Oh hell nah!',
    'Let him cook',
    'FBI, open up!',
    'What the fuck?',
    'Why you running?',
    'You had one job!',
    'Am I a joke to you?',
    'Bro, seriously?',
    'Well, well, well...',
    'Understandable.',
  ];
  const original = document.title;
  let next = 0;
  let timer = null;
  let wasVisible = document.visibilityState === 'visible';

  function showMessage() {
    document.title = messages[next];
    next = (next + 1) % messages.length;
  }

  function restore() {
    if (timer === null) return;
    clearInterval(timer);
    timer = null;
    document.title = original;
  }

  function update() {
    if (document.visibilityState === 'visible') {
      wasVisible = true;
      restore();
    } else if (wasVisible && timer === null) {
      showMessage();
      timer = setInterval(showMessage, 3000);
    }
  }

  document.addEventListener('visibilitychange', update);
  window.addEventListener('pagehide', () => {
    wasVisible = false;
    restore();
  });
  window.addEventListener('pageshow', update);
})();
