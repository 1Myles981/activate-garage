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
    text.replaceChildren();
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
      text.replaceChildren(...messages.map(message => {
        const line = document.createElement('span');
        line.className = 'launch-line';
        line.textContent = message;
        return line;
      }));
      const frames = reduceMotion
        ? [{opacity:0}, {opacity:1, offset:.2}, {opacity:1, offset:.7}, {opacity:0}]
        : [
            {transform:'translateY(' + captions.clientHeight + 'px)'},
            {transform:'translateY(-' + text.scrollHeight + 'px)'}
          ];
      animation = text.animate(frames, {duration:3900, easing:'linear', fill:'forwards'});
      await animation.finished;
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
