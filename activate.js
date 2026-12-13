(() => {
  'use strict';
  const button = document.getElementById('activate-button');
  const captions = document.getElementById('launch-captions');
  const text = captions.querySelector('span');
  const messages = ['燃油加满', '发动机预热', '启动成功'];
  let running = false;
  let animation = null;
  let run = 0;
  function reset() {
    run++;
    animation?.cancel();
    animation = null;
    running = false;
    captions.hidden = true;
    text.textContent = '';
    button.removeAttribute('aria-disabled');
    button.removeAttribute('aria-busy');
  }
  button.addEventListener('click', async event => {
    event.preventDefault();
    if (running) return;
    running = true;
    const current = ++run;
    const destination = button.href;
    button.setAttribute('aria-disabled', 'true');
    button.setAttribute('aria-busy', 'true');
    captions.hidden = false;
    const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    try {
      for (const message of messages) {
        if (run !== current) return;
        text.textContent = message;
        const shift = reduceMotion ? 0 : 28;
        animation = text.animate([
          {opacity:0, transform:'translateY(' + shift + 'px)', offset:0},
          {opacity:1, transform:'translateY(0)', offset:.25},
          {opacity:1, transform:'translateY(-4px)', offset:.65},
          {opacity:0, transform:'translateY(-' + shift + 'px)', offset:1}
        ], {duration:1300, easing:'ease-in-out', fill:'forwards'});
        await animation.finished;
        animation.cancel();
        animation = null;
      }
      if (run !== current || document.visibilityState !== 'visible') return;
      reset();
      window.location.href = destination;
    } catch {
      // Cancellation when leaving the page also cancels the pending launch.
    } finally {
      if (run === current) reset();
    }
  });
  window.addEventListener('pagehide', reset);
  window.addEventListener('pageshow', reset);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && running) reset();
  });
})();
