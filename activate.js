const launchSequence = (() => {
  'use strict';
  const button = document.getElementById('activate-button');
  const captions = document.getElementById('launch-captions');
  const text = captions.querySelector('span');
  const messages = ['燃油加满', '发动机预热', '启动成功'];
  let running = false;
  let holding = false;
  let animations = [];
  let run = 0;
  function clearCaptions() {
    animations.forEach(animation => animation.cancel());
    animations = [];
    captions.hidden = true;
    text.replaceChildren();
  }
  function reset() {
    run++;
    clearCaptions();
    running = holding = false;
    instruments.reset();
    button.removeAttribute('aria-disabled');
    button.removeAttribute('aria-busy');
  }
  function playCaptions() {
    clearCaptions();
    captions.hidden=false;
    text.replaceChildren(...messages.map(message => {
      const line = document.createElement('span');
      line.className = 'launch-line';
      line.textContent = message;
      return line;
    }));
    animations = [...text.children].map((line, index) => {
      const frames = [
            {opacity:0, transform:'translateY(112px)', offset:0},
            {opacity:1, transform:'translateY(86.08px)', offset:.18},
            {opacity:1, transform:'translateY(18.4px)', offset:.65},
            {opacity:0, transform:'translateY(-32px)', offset:1}
          ];
      return line.animate(frames, {
        duration:3000, delay:index * 600, easing:'linear', fill:'both'
      });
    });
  }
  function hold() {
    if (running || holding) return;
    holding = true;
    instruments.hold();
    playCaptions();
  }
  function release() {
    if (!holding) return;
    holding = false;
    clearCaptions();
    instruments.release();
  }
  button.addEventListener('click', async event => {
    if (running) {
      event.preventDefault();
      return;
    }
    finish(null,true);
    release();
    if (button.dataset.animation === 'false') return;
    event.preventDefault();
    running = true;
    const current = ++run;
    const destination = button.href;
    button.setAttribute('aria-disabled', 'true');
    button.setAttribute('aria-busy', 'true');
    try {
      instruments.launch();
      playCaptions();
      await Promise.all(animations.map(animation => animation.finished));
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
  window.addEventListener('pageshow', event => { if (event.persisted) reset(); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) reset();
  });
  return {hold,release,reset,get busy(){return running}};
})();
