/* Local outline editor. Points are stored as fractions of the decoded image. */
(() => {
  'use strict';

  function createStudioOutline(onApply) {
    const dialog = document.getElementById('studio-outline-dialog');
    const canvas = document.getElementById('studio-outline-canvas');
    const apply = document.getElementById('outline-apply');
    const clear = document.getElementById('outline-clear');
    const hint = document.getElementById('outline-hint');
    const context = canvas.getContext('2d');

    let image = null, points = [], gesture = null;
    const defaultHint = '应用后保留圈内像素。';

    function area() {
      let sum = 0;
      points.forEach((point, index) => {
        const next = points[(index + 1) % points.length];
        sum += point.x * next.y - next.x * point.y;
      });
      return Math.abs(sum / 2);
    }

    function paint() {
      context.clearRect(0, 0, canvas.width, canvas.height);
      if (!image) return;
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const valid = points.length >= 3 && area() > .0004;
      apply.disabled = !valid || Boolean(gesture);
      clear.disabled = !points.length;
      if (!points.length) return;

      const unit = canvas.width / Math.max(1, canvas.getBoundingClientRect().width);
      context.save();
      context.beginPath();
      points.forEach(({x, y}, index) => {
        const px = canvas.width * x, py = canvas.height * y;
        if (index === 0) context.moveTo(px, py);
        else context.lineTo(px, py);
      });
      if (valid && !gesture) {
        context.closePath();
        context.fillStyle = 'rgba(77, 229, 236, .17)';
        context.fill('evenodd');
      }
      context.strokeStyle = '#9dfbff';
      context.lineWidth = 2.4 * unit;
      context.lineCap = 'round';
      context.lineJoin = 'round';
      context.shadowColor = '#06181b';
      context.shadowBlur = 3 * unit;
      context.stroke();
      if (points.length <= 18 && !gesture) {
        context.fillStyle = '#d2fcff';
        for (const point of points) {
          context.beginPath();
          context.arc(point.x * canvas.width, point.y * canvas.height, 3.7 * unit, 0, 2 * Math.PI);
          context.fill();
        }
      }
      context.restore();
    }

    function coordinate(event) {
      const box = canvas.getBoundingClientRect();
      return {
        x:Math.max(0, Math.min(1, (event.clientX - box.left) / Math.max(1, box.width))),
        y:Math.max(0, Math.min(1, (event.clientY - box.top) / Math.max(1, box.height)))
      };
    }

    canvas.addEventListener('pointerdown', event => {
      if (gesture || event.button !== 0 || !event.isPrimary) return;
      gesture = {pointer:event.pointerId, start:coordinate(event), previous:points, stroke:false};
      canvas.setPointerCapture(event.pointerId);
      apply.disabled = true;
    });
    canvas.addEventListener('pointermove', event => {
      if (!gesture || event.pointerId !== gesture.pointer) return;
      const now = coordinate(event), box = canvas.getBoundingClientRect();
      const previous = gesture.stroke ? points[points.length - 1] : gesture.start;
      const distance = Math.hypot((now.x - previous.x) * box.width, (now.y - previous.y) * box.height);
      if (!gesture.stroke && distance >= 4) {
        points = [gesture.start];
        gesture.stroke = true;
      }
      if (gesture.stroke && distance >= 1.7) {
        points.push(now);
        paint();
      }
    });
    canvas.addEventListener('pointerup', event => {
      if (!gesture || event.pointerId !== gesture.pointer) return;
      points.push(coordinate(event));
      gesture = null;
      hint.textContent = defaultHint;
      paint();
    });
    canvas.addEventListener('pointercancel', event => {
      if (!gesture || event.pointerId !== gesture.pointer) return;
      points = gesture.previous;
      gesture = null;
      paint();
    });
    clear.addEventListener('click', () => {
      points = [];
      hint.textContent = defaultHint;
      paint();
    });
    document.getElementById('outline-cancel').addEventListener('click', () => dialog.close());
    apply.addEventListener('click', () => {
      if (apply.disabled || !dialog.open) return;
      const outline = points.slice();
      dialog.close();
      onApply(outline);
    });
    dialog.addEventListener('close', () => {
      image = null;
      points = [];
      gesture = null;
      canvas.width = canvas.height = 0;
    });

    return (source, savedPoints) => {
      if (!context || dialog.open) return;
      image = source.canvas;
      points = savedPoints ? savedPoints.slice() : [];
      canvas.width = image.width;
      canvas.height = image.height;
      hint.textContent = defaultHint;
      dialog.showModal();
      paint();
    };
  }

  window.createStudioOutline = createStudioOutline;
})();
