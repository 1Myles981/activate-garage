/* Local image processing for the garage. Work with a small analysis image and
   project its mask back onto the full-resolution artwork. */
(() => {
  'use strict';

  const OUT_W = 1276;
  const OUT_H = 780;
  const FLOOR = 664;
  const DECODE_LIMIT = 1400;
  const ANALYSIS_LIMIT = 500;
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const mix = (a, b, t) => a + (b - a) * t;
  const luma = (r, g, b) => (54 * r + 183 * g + 19 * b) / 256;
  const smooth = t => {
    t = clamp(t, 0, 1);
    return t * t * (3 - 2 * t);
  };

  function canvas2d(width, height, read = false) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', read ? {willReadFrequently:true} : undefined);
    if (!ctx) throw new Error('Canvas is unavailable');
    ctx.imageSmoothingQuality = 'high';
    return {canvas, ctx};
  }

  function release(canvas) {
    canvas.width = canvas.height = 0;
  }

  // Bound the first intermediate allocation even for very large camera photos.
  function resample(source, crop, width, height, read = false) {
    let current = source;
    let rect = crop;
    while (rect.w > width * 2 || rect.h > height * 2) {
      const w = Math.max(width, Math.round(Math.min(rect.w / 2, width * 2)));
      const h = Math.max(height, Math.round(Math.min(rect.h / 2, height * 2)));
      const next = canvas2d(w, h);
      next.ctx.drawImage(current, rect.x, rect.y, rect.w, rect.h, 0, 0, w, h);
      if (current !== source) release(current);
      current = next.canvas;
      rect = {x:0, y:0, w, h};
    }
    const result = canvas2d(width, height, read);
    result.ctx.drawImage(current, rect.x, rect.y, rect.w, rect.h, 0, 0, width, height);
    if (current !== source) release(current);
    return result;
  }

  function boundedSize(w, h, limit) {
    const factor = Math.min(1, limit / Math.max(w, h));
    return [Math.max(1, Math.round(w * factor)), Math.max(1, Math.round(h * factor))];
  }

  async function decodeSource(file) {
    let decoded, objectUrl, normalized;
    try {
      if (typeof createImageBitmap === 'function') {
        try { decoded = await createImageBitmap(file, {imageOrientation:'from-image'}); } catch {}
      }
      if (!decoded) {
        objectUrl = URL.createObjectURL(file);
        decoded = new Image();
        decoded.src = objectUrl;
        await decoded.decode();
      }
      const w = decoded.naturalWidth || decoded.width;
      const h = decoded.naturalHeight || decoded.height;
      if (!w || !h) throw new Error('Empty image');
      const [width, height] = boundedSize(w, h, DECODE_LIMIT);
      normalized = resample(decoded, {x:0, y:0, w, h}, width, height).canvas;
      const analysis = analyse(normalized);
      return {
        canvas:normalized, analysis, recommendedMode:analysis.recommendedMode,
        dispose() {
          if (this.canvas) release(this.canvas);
          this.canvas = this.analysis = null;
        }
      };
    } catch (error) {
      if (normalized) release(normalized);
      throw error;
    } finally {
      decoded?.close?.();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    }
  }

  function percentile(values, p) {
    if (!values.length) return 0;
    values.sort((a, b) => a - b);
    return values[Math.floor((values.length - 1) * p)];
  }

  function distance(r, g, b, color) {
    return .31 * Math.abs(r - color[0]) + .48 * Math.abs(g - color[1]) + .21 * Math.abs(b - color[2]);
  }

  function medianColor(samples) {
    return [0, 1, 2].map(c => percentile(samples.map(s => s[c]), .5));
  }

  function clusterBorder(samples, count = 5) {
    if (!samples.length) return [[0, 0, 0]];
    const centers = [medianColor(samples)];
    const nearest = sample => {
      let best = 0;
      for (let i = 1; i < centers.length; i++) {
        if (distance(...sample, centers[i]) < distance(...sample, centers[best])) best = i;
      }
      return best;
    };
    while (centers.length < count) {
      const residuals = samples.map(sample => ({
        sample, error:distance(...sample, centers[nearest(sample)])
      })).sort((a, b) => b.error - a.error);
      const candidate = residuals[Math.floor((residuals.length - 1) * .08)];
      if (candidate.error < 8) break;
      centers.push(candidate.sample);
    }
    let groups;
    for (let pass = 0; pass < 4; pass++) {
      groups = centers.map(() => []);
      samples.forEach(sample => groups[nearest(sample)].push(sample));
      groups.forEach((group, i) => { if (group.length) centers[i] = medianColor(group); });
    }
    const supported = centers.filter((_, i) => groups[i].length >= samples.length * Math.min(.05, .24 / count));
    return supported.length ? supported : centers;
  }

  function analyse(source) {
    const [w, h] = boundedSize(source.width, source.height, ANALYSIS_LIMIT);
    const {canvas, ctx} = resample(source, {x:0, y:0, w:source.width, h:source.height}, w, h, true);
    const {data} = ctx.getImageData(0, 0, w, h);
    release(canvas);
    const gray = new Uint8Array(w * h);
    const edge = new Uint8Array(w * h);
    let transparent = 0, visible = 0, borderTransparent = 0, borderCount = 0;
    for (let i = 0; i < gray.length; i++) {
      const j = i * 4, alpha = data[j + 3];
      gray[i] = luma(data[j], data[j + 1], data[j + 2]);
      if (alpha < 250) transparent++;
      if (alpha > 12) visible++;
      const x = i % w, y = (i / w) | 0;
      if (x === 0 || x === w - 1 || y === 0 || y === h - 1) {
        borderCount++;
        if (alpha < 240) borderTransparent++;
      }
    }
    if (!visible) throw new Error('Image has no visible pixels');
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1, i = y * w + 1; x < w - 1; x++, i++) {
        const gx = gray[i - w + 1] + 2 * gray[i + 1] + gray[i + w + 1]
          - gray[i - w - 1] - 2 * gray[i - 1] - gray[i + w - 1];
        const gy = gray[i + w - 1] + 2 * gray[i + w] + gray[i + w + 1]
          - gray[i - w - 1] - 2 * gray[i - w] - gray[i - w + 1];
        edge[i] = Math.min(255, (Math.abs(gx) + Math.abs(gy)) / 4);
      }
    }

    // Collect robust local samples along each edge for the background gradient.
    const sections = 12;
    const samples = [];
    let textured = 0, textureSamples = 0;
    const profiles = Array.from({length:4}, (_, side) => {
      const horizontal = side < 2, length = horizontal ? w : h;
      const cross = horizontal ? h : w;
      return Array.from({length:sections}, (_, segment) => {
        const group = [];
        const start = Math.floor(segment * length / sections);
        const end = Math.max(start + 1, Math.floor((segment + 1) * length / sections));
        const inward = Math.max(1, Math.min(5, Math.round(cross * .014)));
        for (let p = start; p < end; p += 2) {
          for (let k = 0; k < inward; k++) {
            const q = side % 2 ? cross - 1 - k : k;
            const i = horizontal ? q * w + p : p * w + q, j = 4 * i;
            if (data[j + 3] < 242) continue;
            const color = [data[j], data[j + 1], data[j + 2]];
            group.push(color);
            samples.push(color);
            if (k) {
              if (edge[i] > 21) textured++;
              textureSamples++;
            }
          }
        }
        return group.length ? medianColor(group) : null;
      });
    });
    const palette = clusterBorder(samples);
    const typical = samples.length ? medianColor(samples) : [0, 0, 0];
    for (const profile of profiles) {
      profile.forEach((color, i) => { if (!color) profile[i] = typical; });
    }
    const borderSpread = percentile(samples.map(color => distance(...color, typical)), .88);
    const paletteError = percentile(samples.map(color =>
      Math.min(...palette.map(center => distance(...color, center)))), .9);
    const alpha = transparent > 0;
    const usefulAlpha = borderTransparent > borderCount * .035 || transparent > gray.length * .008;
    const flat = borderSpread < 24 && textured / Math.max(1, textureSamples) < .12;
    const dark = luma(...typical) < 45 && paletteError < 15 && borderSpread < 49
      && textured / Math.max(1, textureSamples) < .17;

    return {w, h, data, gray, edge, alpha, profiles, palette,
      simple:flat || dark, recommendedMode:usefulAlpha || flat || dark ? 'cutout' : 'spotlight'};
  }

  function sampleProfile(profile, t, c) {
    const p = clamp(t * profile.length - .5, 0, profile.length - 1);
    const i = Math.floor(p);
    return mix(profile[i][c], profile[Math.min(i + 1, profile.length - 1)][c], p - i);
  }

  // A Coons patch interpolates all four borders without double-counting corners.
  function backgroundAt({profiles}, u, v, target) {
    const [top, bottom, left, right] = profiles;
    for (let c = 0; c < 3; c++) {
      const last = top.length - 1;
      const tl = (top[0][c] + left[0][c]) / 2;
      const tr = (top[last][c] + right[0][c]) / 2;
      const bl = (bottom[0][c] + left[last][c]) / 2;
      const br = (bottom[last][c] + right[last][c]) / 2;
      const corners = mix(mix(tl, tr, u), mix(bl, br, u), v);
      target[c] = clamp(mix(sampleProfile(top, u, c), sampleProfile(bottom, u, c), v)
        + mix(sampleProfile(left, v, c), sampleProfile(right, v, c), u) - corners, 0, 255);
    }
    return target;
  }

  function findBounds(alpha, w, h, threshold = 12) {
    let left = w, top = h, right = -1, bottom = -1, count = 0;
    for (let i = 0; i < alpha.length; i++) {
      if (alpha[i] <= threshold) continue;
      const x = i % w, y = (i / w) | 0;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
      count++;
    }
    return count ? {x:left, y:top, w:right - left + 1, h:bottom - top + 1, count} : null;
  }

  function expandBounds(box, w, h, pad) {
    const x = Math.max(0, box.x - pad), y = Math.max(0, box.y - pad);
    return {x, y, w:Math.min(w, box.x + box.w + pad) - x, h:Math.min(h, box.y + box.h + pad) - y};
  }

  function keepForeground(background, w, h, queue) {
    const labels = new Int32Array(w * h);
    const components = [];
    for (let seed = 0; seed < labels.length; seed++) {
      if (background[seed] || labels[seed]) continue;
      const id = components.length + 1;
      let tail = 1, left = w, right = -1, top = h, bottom = -1, boundary = 0;
      queue[0] = seed;
      labels[seed] = id;
      for (let head = 0; head < tail; head++) {
        const i = queue[head], x = i % w, y = (i / w) | 0;
        left = Math.min(left, x); right = Math.max(right, x);
        top = Math.min(top, y); bottom = Math.max(bottom, y);
        if (x === 0 || x === w - 1 || y === 0 || y === h - 1) boundary++;
        for (let ny = Math.max(y - 1, 0); ny <= Math.min(y + 1, h - 1); ny++) {
          for (let nx = Math.max(x - 1, 0); nx <= Math.min(x + 1, w - 1); nx++) {
            const n = ny * w + nx;
            if (!background[n] && !labels[n]) {
              labels[n] = id;
              queue[tail++] = n;
            }
          }
        }
      }
      const centerDistance = Math.abs((left + right) / (2 * w) - .5)
        + .65 * Math.abs((top + bottom) / (2 * h) - .53);
      const score = tail * (1 - Math.min(.75, centerDistance))
        / (1 + 5 * boundary / Math.max(1, Math.sqrt(tail)));
      components.push({id,left,right,top,bottom,count:tail,score});
    }
    components.sort((a, b) => b.score - a.score);
    const main = components[0];
    if (!main || main.count < w * h * .011) return null;
    const keep = new Uint8Array(components.length + 1);
    keep[main.id] = 1;
    for (const part of components.slice(1)) {
      const dx = Math.max(0, part.left - main.right, main.left - part.right);
      const dy = Math.max(0, part.top - main.bottom, main.top - part.bottom);
      if (part.count > main.count * .022 && dx / w + dy / h < .055) keep[part.id] = 1;
    }
    const matte = new Uint8Array(labels.length);
    for (let i = 0; i < matte.length; i++) if (keep[labels[i]]) matte[i] = 255;
    return matte;
  }

  function sampleScene(analysis, background) {
    const [w, h] = boundedSize(analysis.w, analysis.h, 192);
    const pixels = new Uint8Array(w * h * 3);
    const prior = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const sx = Math.min(analysis.w - 1, Math.floor((x + .5) * analysis.w / w));
        const sy = Math.min(analysis.h - 1, Math.floor((y + .5) * analysis.h / h));
        const source = sy * analysis.w + sx, target = y * w + x;
        prior[target] = background[source];
        for (let c = 0; c < 3; c++) pixels[target * 3 + c] = analysis.data[source * 4 + c];
      }
    }
    const horizontal = new Uint8Array(w * h), vertical = new Uint8Array(w * h);
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        for (let c = 0, j = i * 3; c < 3; c++, j++) {
          horizontal[i] = Math.max(horizontal[i], Math.min(30, Math.abs(pixels[j + 3] - pixels[j - 3]) / 2));
          vertical[i] = Math.max(vertical[i], Math.min(30, Math.abs(pixels[j + 3 * w] - pixels[j - 3 * w]) / 2));
        }
      }
    }
    const dx = boxBlur(horizontal, w, h, 3, 1);
    const dy = boxBlur(vertical, w, h, 3, 1);
    const texture = new Uint8Array(w * h);
    for (let i = 0; i < texture.length; i++) texture[i] = Math.min(dx[i], dy[i]);
    return {w, h, pixels, prior, texture};
  }

  // Long stage lines are strong in one direction. Score two-dimensional
  // texture and pick the most substantial band to avoid labels above the car.
  function subjectBand(scene) {
    const {w, h, texture} = scene;
    const rows = new Float32Array(h), columns = new Float32Array(w);
    let peak = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        rows[y] += Math.max(0, texture[y * w + x] - 2) * (1 - 2 * (x / w - .5) ** 2) / w;
      }
      peak = Math.max(peak, rows[y]);
    }
    if (peak < 2.6) return null;
    const threshold = Math.max(.9, peak * .19);
    const gapLimit = Math.max(2, Math.round(h * .025));
    let start = -1, last = -1, mass = 0, best = null;
    for (let y = 0; y <= h; y++) {
      if (y < h && rows[y] >= threshold) {
        if (start < 0) start = y;
        last = y;
        mass += rows[y];
      } else if (start >= 0 && (y === h || y - last > gapLimit)) {
        if (last - start >= h * .09 && (!best || mass > best.mass)) best = {start, last, mass};
        start = last = -1;
        mass = 0;
      }
    }
    if (!best) return null;
    for (let y = best.start; y <= best.last; y++) {
      for (let x = 0; x < w; x++) columns[x] += Math.max(0, texture[y * w + x] - 3);
    }
    const [left, right] = weightedBounds(columns, .035);
    if (right - left < w * .2) return null;
    return {left, right, top:best.start, bottom:best.last, peak};
  }

  function colorAt(pixels, i) {
    return [pixels[3 * i], pixels[3 * i + 1], pixels[3 * i + 2]];
  }

  // Local binary graph cut on a bounded grid. The source represents the car.
  // Neighbor capacity is largest in smooth and similarly colored areas.
  function cutScene(scene, votes) {
    const {w, h, pixels} = scene;
    const n = w * h, source = n, sink = n + 1;
    const first = new Int32Array(n + 2).fill(-1);
    const edges = new Int32Array(n * 6);
    const next = new Int32Array(edges.length);
    const capacity = new Int32Array(edges.length);
    let edgeCount = 0;
    function link(a, b, forward, backward) {
      edges[edgeCount] = b; capacity[edgeCount] = forward;
      next[edgeCount] = first[a]; first[a] = edgeCount++;
      edges[edgeCount] = a; capacity[edgeCount] = backward;
      next[edgeCount] = first[b]; first[b] = edgeCount++;
    }
    function connect(a, b) {
      const j = a * 3, k = b * 3;
      const difference = .31 * Math.abs(pixels[j] - pixels[k])
        + .48 * Math.abs(pixels[j + 1] - pixels[k + 1]) + .21 * Math.abs(pixels[j + 2] - pixels[k + 2]);
      const weight = Math.round(4 + 51 / (1 + (difference / 11) ** 2));
      link(a, b, weight, weight);
    }
    for (let i = 0; i < n; i++) {
      if (votes[i] > 0) link(source, i, votes[i], 0);
      else if (votes[i] < 0) link(i, sink, -votes[i], 0);
      if (i % w < w - 1) connect(i, i + 1);
      if (i + w < n) connect(i, i + w);
    }

    const level = new Int32Array(n + 2), work = new Int32Array(n + 2);
    const queue = new Int32Array(n + 2), path = new Int32Array(n + 2);
    const limit = new Int32Array(n + 2);
    function buildLevels() {
      level.fill(-1);
      let tail = 1;
      queue[0] = source;
      level[source] = 0;
      for (let head = 0; head < tail; head++) {
        const at = queue[head];
        for (let e = first[at]; e !== -1; e = next[e]) {
          const to = edges[e];
          if (capacity[e] > 0 && level[to] < 0) {
            level[to] = level[at] + 1;
            queue[tail++] = to;
          }
        }
      }
      return level[sink] >= 0;
    }
    function sendFlow() {
      let at = source, depth = 0;
      limit[0] = 1 << 26;
      while (true) {
        if (at === sink) {
          const flow = limit[depth];
          for (let i = 0; i < depth; i++) {
            const e = path[i];
            capacity[e] -= flow;
            capacity[e ^ 1] += flow;
          }
          return flow;
        }
        let e = work[at];
        while (e !== -1 && (capacity[e] === 0 || level[edges[e]] !== level[at] + 1)) e = next[e];
        work[at] = e;
        if (e !== -1) {
          path[depth] = e;
          limit[depth + 1] = Math.min(limit[depth], capacity[e]);
          depth++;
          at = edges[e];
        } else {
          if (!depth) return 0;
          const previous = path[--depth];
          at = edges[previous ^ 1];
          work[at] = next[previous];
        }
      }
    }
    while (buildLevels()) {
      work.set(first);
      while (sendFlow()) {}
    }
    const matte = new Uint8Array(n);
    for (let i = 0; i < n; i++) if (level[i] >= 0) matte[i] = 255;
    return matte;
  }

  function nearestColor(r, g, b, palette) {
    let value = 255;
    for (const color of palette) value = Math.min(value, distance(r, g, b, color));
    return value;
  }

  function preserveInterior(mask, w, h) {
    const outside = new Uint8Array(mask.length), queue = new Int32Array(mask.length);
    let tail = 0;
    function visit(i) {
      if (mask[i] || outside[i]) return;
      outside[i] = 1;
      queue[tail++] = i;
    }
    for (let x = 0; x < w; x++) {
      visit(x);
      visit((h - 1) * w + x);
    }
    for (let y = 0; y < h; y++) {
      visit(y * w);
      visit(y * w + w - 1);
    }
    for (let head = 0; head < tail; head++) {
      const i = queue[head], x = i % w;
      if (x > 0) visit(i - 1);
      if (x + 1 < w) visit(i + 1);
      if (i >= w) visit(i - w);
      if (i + w < mask.length) visit(i + w);
    }
    return outside;
  }

  function liftSceneMask(analysis, scene, coarse) {
    const {w, h, data} = analysis;
    const matte = new Uint8Array(w * h);
    for (let y = 0, i = 0; y < h; y++) {
      const cy = (y + .5) * scene.h / h - .5;
      for (let x = 0; x < w; x++, i++) {
        const cx = (x + .5) * scene.w / w - .5;
        const xx = clamp(Math.round(cx), 0, scene.w - 1), yy = clamp(Math.round(cy), 0, scene.h - 1);
        const j = i * 4, center = yy * scene.w + xx;
        const expected = coarse[center];
        if (xx <= 0 || yy <= 0 || xx >= scene.w - 1 || yy >= scene.h - 1
          || (coarse[center - 1] === expected && coarse[center + 1] === expected
            && coarse[center - scene.w] === expected && coarse[center + scene.w] === expected)) {
          matte[i] = expected;
          continue;
        }
        let total = 0, kept = 0;
        for (let py = yy - 1; py <= yy + 1; py++) {
          for (let px = xx - 1; px <= xx + 1; px++) {
            const n = py * scene.w + px, k = n * 3;
            const delta = .31 * Math.abs(data[j] - scene.pixels[k])
              + .48 * Math.abs(data[j + 1] - scene.pixels[k + 1])
              + .21 * Math.abs(data[j + 2] - scene.pixels[k + 2]);
            const weight = 1 / ((.36 + (px - cx) ** 2 + (py - cy) ** 2) * (1 + (delta / 12) ** 2));
            total += weight;
            kept += weight * coarse[n];
          }
        }
        matte[i] = kept / total >= 122 ? 255 : 0;
      }
    }
    return matte;
  }

  // Identify colored stage regions that enter from the side of a screenshot.
  // The flood is tied to those exterior swatches, so a similarly bright
  // but disconnected lamp or body panel does not become background.
  function stageBackground(scene, band) {
    const {w, h, pixels} = scene;
    const samples = [];
    const left = Math.floor(band.left - w * .015), right = Math.ceil(band.right + w * .015);
    const isExterior = x => x < left || x > right;
    for (let y = 0; y < h; y += 2) {
      for (let x = 1; x < w - 1; x += 3) {
        if (!isExterior(x)) continue;
        const rgb = colorAt(pixels, y * w + x);
        if (luma(...rgb) > 19 && (Math.max(...rgb) - Math.min(...rgb) > 15 || luma(...rgb) > 84)) {
          samples.push(rgb);
        }
      }
    }
    const stage = new Uint8Array(w * h);
    if (samples.length < 22) return stage;
    const palette = clusterBorder(samples, 14);
    const queue = new Int32Array(w * h);
    const visited = new Uint8Array(w * h);
    for (const [number, swatch] of palette.entries()) {
      let tail = 0;
      const tag = number + 1;
      const bright = luma(...swatch) > 130;
      const tolerance = bright ? 17 : 13;
      function visit(i) {
        if (visited[i] === tag) return;
        visited[i] = tag;
        const j = i * 3, r = pixels[j], g = pixels[j + 1], b = pixels[j + 2];
        if (distance(r, g, b, swatch) > tolerance
          || Math.max(Math.abs(r - swatch[0]), Math.abs(g - swatch[1]), Math.abs(b - swatch[2])) > tolerance * 2.25) return;
        queue[tail++] = i;
      }
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          if (isExterior(x)) visit(y * w + x);
        }
      }
      for (let head = 0; head < tail; head++) {
        const i = queue[head], x = i % w, y = (i / w) | 0;
        for (let ny = Math.max(0, y - 1); ny < Math.min(h, y + 2); ny++) {
          for (let nx = Math.max(0, x - 1); nx < Math.min(w, x + 2); nx++) visit(ny * w + nx);
        }
      }
      for (let i = 0; i < tail; i++) stage[queue[i]] = 1;
      // A broad platform can reappear in the gap between a seat and antenna.
      // Only apply this across an established band of the same muted color.
      if (!bright && tail > w * h * .017 && Math.max(...swatch) - Math.min(...swatch) > 20) {
        const rows = new Uint16Array(h);
        for (let i = 0; i < tail; i++) rows[(queue[i] / w) | 0]++;
        for (let y = 0; y < h; y++) {
          if (Math.max(rows[y], rows[Math.max(0, y - 2)], rows[Math.min(h - 1, y + 2)]) < w * .13) continue;
          for (let x = Math.max(0, left); x <= Math.min(w - 1, right); x++) {
            const i = y * w + x, j = i * 3;
            if (distance(pixels[j], pixels[j + 1], pixels[j + 2], swatch) < tolerance * .89) stage[i] = 1;
          }
        }
      }
    }
    markLightStrips(scene, band, stage);
    return stage;
  }

  // Stage lighting often runs along a thin, pale-colored curve behind the wheels.
  // Require a path from the outside of the car and a predominantly lateral shape.
  function markLightStrips(scene, band, stage) {
    const {w, h, pixels, texture} = scene;
    const queue = new Int32Array(w * h), visited = new Uint8Array(w * h);
    const centerLeft = band.left + (band.right - band.left) * .26;
    const centerRight = band.right - (band.right - band.left) * .26;
    function pale(i) {
      const j = i * 3, r = pixels[j], g = pixels[j + 1], b = pixels[j + 2];
      return b - r > 18 && g - r >= 5 && b >= g - 9 && r > g * .61
        && luma(r, g, b) > 99 && texture[i] < 17;
    }
    for (let seed = 0; seed < visited.length; seed++) {
      if (visited[seed] || !pale(seed)) continue;
      const sx = seed % w;
      if (sx > band.left && sx < band.right) continue;
      const side = sx <= band.left ? -1 : 1;
      let tail = 1, minX = sx, maxX = sx, minY = h, maxY = -1;
      visited[seed] = 1;
      queue[0] = seed;
      for (let head = 0; head < tail; head++) {
        const i = queue[head], x = i % w, y = (i / w) | 0;
        minX = Math.min(minX, x); maxX = Math.max(maxX, x);
        minY = Math.min(minY, y); maxY = Math.max(maxY, y);
        for (let ny = Math.max(0, y - 1); ny < Math.min(h, y + 2); ny++) {
          for (let nx = Math.max(0, x - 1); nx < Math.min(w, x + 2); nx++) {
            if ((side === -1 && nx > centerLeft) || (side === 1 && nx < centerRight)) continue;
            const at = ny * w + nx;
            if (!visited[at] && pale(at)) {
              visited[at] = 1;
              queue[tail++] = at;
            }
          }
        }
      }
      const width = maxX - minX + 1, height = maxY - minY + 1;
      if (width < w * .10 || width / height < 2.6 || tail > width * 6) continue;
      for (let i = 0; i < tail; i++) {
        const at = queue[i], x = at % w;
        stage[at] = 1;
        // Include the softly lit rim of the same strip, away from the car center.
        for (const n of [at - w, at + w]) {
          if (n < 0 || n >= visited.length) continue;
          const [r, g, b] = colorAt(pixels, n);
          const flank = x < band.left + w * .075 || x > band.right - w * .075;
          if (flank && b - r > 24 && r > g * .5 && g >= r + 3 && luma(r, g, b) > 60) stage[n] = 1;
        }
      }
    }
  }

  function trimSideStreaks(matte, w, h) {
    const box = findBounds(matte, w, h);
    if (!box) return;
    let left = w, right = -1;
    const depth = Math.max(3, Math.round(box.h * .075));
    for (let x = box.x; x < box.x + box.w; x++) {
      let run = 0;
      for (let y = box.y; y < box.y + box.h; y++) {
        run = matte[y * w + x] ? run + 1 : 0;
        if (run >= depth) {
          left = Math.min(left, x);
          right = Math.max(right, x);
          break;
        }
      }
    }
    const pad = Math.ceil(box.w * .012);
    if (right - left < box.w * .63) return;
    for (let y = box.y; y < box.y + box.h; y++) {
      matte.fill(0, y * w + box.x, y * w + Math.max(box.x, left - pad));
      matte.fill(0, y * w + Math.min(box.x + box.w, right + pad + 1), y * w + box.x + box.w);
    }
  }

  function refineSceneCutout(analysis, prior, strength) {
    const scene = sampleScene(analysis, prior);
    const band = subjectBand(scene);
    if (!band) return null;
    const {w, h, pixels, texture, prior:outside} = scene;
    const spanX = band.right - band.left + 1, spanY = band.bottom - band.top + 1;
    const bounds = {
      left:band.left - Math.max(3, spanX * .095),
      right:band.right + Math.max(3, spanX * .095),
      top:band.top - Math.max(3, spanY * .1),
      bottom:band.bottom + Math.max(3, spanY * .09)
    };
    const far = new Uint8Array(w * h), cores = new Uint8Array(w * h);
    const fog = boxBlur(texture, w, h, 4, 1);
    const stage = stageBackground(scene, band);
    const fgSamples = [], bgSamples = [];
    const coreLimit = Math.max(6, Math.min(13, band.peak * 1.35));
    let coreCount = 0;
    for (let y = 0, i = 0; y < h; y++) {
      for (let x = 0; x < w; x++, i++) {
        const distant = x < bounds.left || x > bounds.right || y < bounds.top || y > bounds.bottom;
        far[i] = distant;
        if (!distant && !outside[i] && !stage[i] && x >= band.left && x <= band.right
          && y >= band.top && y <= band.bottom && texture[i] >= coreLimit && fog[i] >= coreLimit * .64) {
          cores[i] = 255;
          coreCount++;
          if (i % 7 === 0) fgSamples.push(colorAt(pixels, i));
        } else if (i % 13 === 0 && (distant || (outside[i] && fog[i] < 4))) {
          bgSamples.push(colorAt(pixels, i));
        }
      }
    }
    if (coreCount < w * h * .013 || fgSamples.length < 15 || bgSamples.length < 20) return null;
    const covered = boxBlur(cores, w, h, 6, 1);
    const fgPalette = clusterBorder(fgSamples, 11);
    const bgPalette = clusterBorder(bgSamples, 11);
    const votes = new Int16Array(w * h);
    for (let i = 0; i < votes.length; i++) {
      if (far[i] || stage[i]) { votes[i] = -1024; continue; }
      if (cores[i]) { votes[i] = 270; continue; }
      const [r, g, b] = colorAt(pixels, i);
      const fg = nearestColor(r, g, b, fgPalette);
      const bg = nearestColor(r, g, b, bgPalette);
      let vote = clamp((bg - fg) * .8, -27, 27) + (outside[i] ? -24 : 4);
      vote += 16 * smooth(covered[i] / 77) - 12;
      vote += mix(-4, 6, strength);
      votes[i] = Math.round(vote);
    }
    const coarse = cutScene(scene, votes);
    const kept = findBounds(coarse, w, h);
    if (!kept || kept.count < w * h * .033 || kept.w < spanX * .68 || kept.h < spanY * .58) return null;
    const coarseOutside = preserveInterior(coarse, w, h);
    const largest = keepForeground(coarseOutside, w, h, new Int32Array(w * h));
    if (!largest) return null;
    const detailed = liftSceneMask(analysis, scene, largest);
    trimSideStreaks(detailed, analysis.w, analysis.h);
    const box = findBounds(detailed, analysis.w, analysis.h);
    if (!box) return null;
    return {box:expandBounds(box, analysis.w, analysis.h, 2),
      matte:boxBlur(detailed, analysis.w, analysis.h, 1, 1)};
  }

  function cutoutMask(analysis, strength) {
    const {w, h, data, edge, palette, alpha} = analysis;
    const n = w * h;
    if (alpha) {
      const matte = new Uint8Array(n);
      for (let i = 0; i < n; i++) matte[i] = data[i * 4 + 3];
      const box = findBounds(matte, w, h);
      return box ? {box:expandBounds(box, w, h, 2), matte:null} : null;
    }
    if (w < 5 || h < 5) return null;
    const tolerance = mix(16, 38, strength);
    const edgeStop = mix(24, 47, strength);
    const background = new Uint8Array(n);
    const checked = new Uint8Array(n);
    const queue = new Int32Array(n);
    const expected = [0, 0, 0];
    let tail = 0;
    function visit(i, x, y, border = false) {
      if (checked[i]) return;
      checked[i] = 1;
      const j = i * 4, r = data[j], g = data[j + 1], b = data[j + 2];
      backgroundAt(analysis, x / (w - 1), y / (h - 1), expected);
      const localDiff = distance(r, g, b, expected);
      let diff = localDiff;
      for (const center of palette) diff = Math.min(diff, distance(r, g, b, center) + 4);
      const crossesEdge = edge[i] >= edgeStop && localDiff > 3.5;
      if (diff <= tolerance && (border || !crossesEdge)) {
        background[i] = 1;
        queue[tail++] = i;
      }
    }
    // Only grow from the perimeter. Bright silver panels must never seed holes.
    for (let x = 0; x < w; x++) {
      visit(x, x, 0, true);
      visit((h - 1) * w + x, x, h - 1, true);
    }
    for (let y = 1; y < h - 1; y++) {
      visit(y * w, 0, y, true);
      visit(y * w + w - 1, w - 1, y, true);
    }
    for (let head = 0; head < tail; head++) {
      const i = queue[head], x = i % w, y = (i / w) | 0;
      if (x > 0) visit(i - 1, x - 1, y);
      if (x + 1 < w) visit(i + 1, x + 1, y);
      if (y > 0) visit(i - w, x, y - 1);
      if (y + 1 < h) visit(i + w, x, y + 1);
    }
    if (!analysis.simple) return refineSceneCutout(analysis, background, strength);
    if (tail < n * .035 || tail > n * .989) return refineSceneCutout(analysis, background, strength);
    const matte = keepForeground(background, w, h, queue);
    const box = matte && findBounds(matte, w, h);
    if (!box || box.w < w * .1 || box.h < h * .055 || box.count < n * .013) return null;
    // Dark screenshot borders can look uniform while the retained stage reaches both sides.
    if (box.w >= w * .975 || box.h >= h * .975 || box.count > n * .86) {
      return refineSceneCutout(analysis, background, strength);
    }
    if (box.w / box.h > 12 || box.w / box.h < .48) return null;
    return {box:expandBounds(box, w, h, 2), matte:boxBlur(matte, w, h, 1, 1)};
  }

  function weightedBounds(values, trim = .08) {
    const total = values.reduce((sum, value) => sum + value, 0);
    let mass = 0, start = 0, end = values.length - 1, found = false;
    if (total <= 0) return [0, end];
    for (let i = 0; i < values.length; i++) {
      mass += values[i];
      if (!found && mass >= total * trim) { start = i; found = true; }
      if (mass >= total * (1 - trim)) { end = i; break; }
    }
    return [start, end];
  }

  function spotlightBounds(analysis) {
    const {w, h, data, edge, palette} = analysis;
    const xs = new Float32Array(w), ys = new Float32Array(h);
    for (let y = 0, i = 0; y < h; y++) {
      const ny = (y + .5) / h;
      for (let x = 0; x < w; x++, i++) {
        const nx = (x + .5) / w;
        const j = 4 * i, r = data[j], g = data[j + 1], b = data[j + 2];
        const edgeDistance = Math.min(nx, ny, 1 - nx, 1 - ny);
        const spatial = smooth(edgeDistance * 8) / (1 + 6 * (nx - .5) ** 2 + 9 * (ny - .56) ** 2);
        let contrast = 255;
        for (const color of palette) contrast = Math.min(contrast, distance(r, g, b, color));
        const score = spatial * (Math.min(edge[i], 65) * .72 + Math.min(contrast, 95) * .28)
          * (data[j + 3] / 255);
        xs[x] += score;
        ys[y] += score;
      }
    }
    const [left, right] = weightedBounds(xs), [top, bottom] = weightedBounds(ys);
    const cx = (left + right + 1) / 2, cy = (top + bottom + 1) / 2;
    const width = clamp((right - left + 1) * 1.32, w * .58, w);
    const minAspect = w < h ? 1.25 : 1.02;
    const height = Math.min(h, width / minAspect, Math.max(h * .34, (bottom - top + 1) * 1.48));
    return {x:clamp(cx - width / 2, 0, w - width), y:clamp(cy - height / 2, 0, h - height),
      w:width, h:height};
  }

  // Two sliding sums. Works on scalar masks or interleaved premultiplied RGBA.
  function boxBlur(values, w, h, radius, channels) {
    const temp = new Uint8ClampedArray(values.length);
    const result = new Uint8ClampedArray(values.length);
    function pass(input, output, rows, len, stride, rowStride) {
      const size = radius * 2 + 1;
      for (let row = 0; row < rows; row++) {
        for (let c = 0; c < channels; c++) {
          const offset = row * rowStride + c;
          let sum = 0;
          for (let j = -radius; j <= radius; j++) sum += input[offset + clamp(j, 0, len - 1) * stride];
          for (let j = 0; j < len; j++) {
            output[offset + j * stride] = sum / size;
            sum += input[offset + Math.min(len - 1, j + radius + 1) * stride]
              - input[offset + Math.max(0, j - radius) * stride];
          }
        }
      }
    }
    pass(values, temp, h, w, channels, w * channels);
    pass(temp, result, w, h, w * channels, channels);
    return result;
  }

  function bilinear(values, w, h, x, y) {
    x = clamp(x, 0, w - 1);
    y = clamp(y, 0, h - 1);
    const x0 = Math.floor(x), y0 = Math.floor(y);
    const x1 = Math.min(x0 + 1, w - 1), y1 = Math.min(y0 + 1, h - 1);
    return mix(mix(values[y0 * w + x0], values[y0 * w + x1], x - x0),
      mix(values[y1 * w + x0], values[y1 * w + x1], x - x0), y - y0);
  }

  function applyMask(pixels, mode, analysis, box, matte, strength, preserveEdges = false) {
    const {data, width:w, height:h} = pixels;
    const bg = [0, 0, 0];
    const inner = preserveEdges ? .96 : mix(.82, .61, strength);
    const roundness = preserveEdges ? 12 : 4;
    for (let y = 0, i = 0; y < h; y++) {
      const v = (y + .5) / h;
      for (let x = 0; x < w; x++, i += 4) {
        const u = (x + .5) / w;
        if (mode === 'fit') {
          const edge = Math.min(u, v, 1 - u, 1 - v);
          data[i + 3] *= smooth((edge - .002) / .018);
        } else if (mode === 'spotlight') {
          const r = (Math.abs(2 * u - 1) ** roundness + Math.abs(2 * v - 1) ** roundness) ** (1 / roundness);
          data[i + 3] *= 1 - smooth((r - inner) / (1 - inner));
        } else if (matte) {
          const ax = box.x + box.w * u - .5, ay = box.y + box.h * v - .5;
          let coverage = smooth((bilinear(matte, analysis.w, analysis.h, ax, ay) / 255 - .13) / .78);
          if (coverage > 0 && coverage < .99) {
            backgroundAt(analysis, (ax + .5) / analysis.w, (ay + .5) / analysis.h, bg);
            // Select the local palette color when it better describes the edge.
            let color = bg, error = distance(data[i], data[i + 1], data[i + 2], bg);
            for (const prototype of analysis.palette) {
              const candidate = distance(data[i], data[i + 1], data[i + 2], prototype) + 4;
              if (candidate < error) { error = candidate; color = prototype; }
            }
            const alpha = Math.max(.34, coverage);
            for (let c = 0; c < 3; c++) {
              const separated = clamp((data[i + c] - (1 - alpha) * color[c]) / alpha, 0, 255);
              data[i + c] = mix(data[i + c], separated, .76);
            }
            // Reject a nearly pure background pixel at the feather boundary.
            coverage *= mix(smooth(error / 15), 1, coverage ** 3);
          }
          data[i + 3] *= coverage;
        }
      }
    }
  }

  function histogramPoint(histogram, count, fraction) {
    let sum = 0;
    for (let i = 0; i < histogram.length; i++) {
      sum += histogram[i];
      if (sum >= count * fraction) return i;
    }
    return 255;
  }

  function enhancePhoto(pixels) {
    const {data, width:w, height:h} = pixels;
    const luminance = new Uint8Array(w * h);
    const histogram = new Uint32Array(256);
    let count = 0;
    for (let i = 0, j = 0; i < luminance.length; i++, j += 4) {
      luminance[i] = luma(data[j], data[j + 1], data[j + 2]);
      if (data[j + 3] >= 246) {
        histogram[luminance[i]]++;
        count++;
      }
    }
    if (!count) return;
    const black = Math.min(29, histogramPoint(histogram, count, .045) * .62);
    const white = histogramPoint(histogram, count, .975);
    const target = white < 180 ? clamp(white * 1.34, 130, 237) : 247;
    const gain = clamp(target / Math.max(16, white - black), .96, white < 145 ? 2.12 : 1.35);
    const fine = boxBlur(luminance, w, h, 1, 1);
    const radius = 3;
    const detail = boxBlur(luminance, w, h, radius, 1);

    for (let y = 0, i = 0; y < h; y++) {
      for (let x = 0; x < w; x++, i++) {
        const j = i * 4, alpha = data[j + 3];
        if (!alpha) continue;
        const y0 = luminance[i];
        const base = clamp((y0 - black) * gain, 0, 255);
        const t = base / 255;
        const tone = base + (smooth(t) - t) * 27;
        let sharpen = 0;
        if (alpha >= 250 && y >= radius && y < h - radius && x >= radius && x < w - radius) {
          const delta = radius * w;
          if (data[(i - delta - radius) * 4 + 3] >= 246 && data[(i - delta + radius) * 4 + 3] >= 246
            && data[(i + delta - radius) * 4 + 3] >= 246 && data[(i + delta + radius) * 4 + 3] >= 246
            && data[(i - radius) * 4 + 3] >= 246 && data[(i + radius) * 4 + 3] >= 246
            && data[(i - delta) * 4 + 3] >= 246 && data[(i + delta) * 4 + 3] >= 246) {
            const local = y0 - fine[i], wider = y0 - detail[i];
            if (Math.abs(local) > 2) sharpen += clamp(local * .52, -11, 11);
            if (Math.abs(wider) > 3) sharpen += clamp(wider * .19, -6, 6);
          }
        }
        const saturation = mix(1.08, 1, (Math.max(data[j], data[j + 1], data[j + 2])
          - Math.min(data[j], data[j + 1], data[j + 2])) / 255);
        const colorGain = Math.min(1.32, gain) * saturation;
        for (let c = 0; c < 3; c++) {
          const graded = tone + (data[j + c] - y0) * colorGain + sharpen;
          data[j + c] = mix(data[j + c], graded, smooth(alpha / 255));
        }
      }
    }
  }

  function contactRow(pixels) {
    const {data, width, height} = pixels;
    for (let y = height - 1; y >= 0; y--) {
      let solid = 0;
      for (let x = 0; x < width; x++) if (data[(y * width + x) * 4 + 3] > 48) solid++;
      if (solid >= Math.max(1, width * .016)) return y + 1;
    }
    return 0;
  }

  function drawReflection(target, artwork, x, y) {
    const quarter = 4;
    const [w, h] = [Math.ceil(OUT_W / quarter), Math.ceil(OUT_H / quarter)];
    const {canvas, ctx} = canvas2d(w, h, true);
    try {
      ctx.drawImage(artwork, x / quarter, y / quarter, artwork.width / quarter, artwork.height / quarter);
      const {data} = ctx.getImageData(0, 0, w, h);
      const bottom = new Int16Array(w);
      bottom.fill(-1);
      let left = w, right = -1;
      for (let col = 0; col < w; col++) {
        for (let row = Math.min(h - 1, Math.ceil((y + artwork.height) / quarter)); row >= 0; row--) {
          if (data[(row * w + col) * 4 + 3] <= 54) continue;
          bottom[col] = row;
          left = Math.min(left, col);
          right = Math.max(right, col);
          break;
        }
      }
      if (right <= left) return;
      const mirror = new Uint8ClampedArray(data.length);
      const ceiling = Math.min(h - 7, Math.ceil(FLOOR / quarter) + 24);
      for (let col = left; col <= right; col++) {
        if (bottom[col] < 0) continue;
        let sum = 0, weight = 0;
        for (let at = Math.max(left, col - 6); at <= Math.min(right, col + 6); at++) {
          if (bottom[at] < 0) continue;
          const influence = 7 - Math.abs(at - col);
          sum += bottom[at] * influence;
          weight += influence;
        }
        const floor = Math.round(Math.max(bottom[col] - 1, mix(bottom[col], sum / weight, .6)));
        for (let row = floor + 1; row < ceiling; row++) {
          const d = row - floor;
          const reflected = Math.round(floor - d / .29);
          if (reflected < 0) break;
          const source = (reflected * w + col) * 4, output = (row * w + col) * 4;
          const opacity = data[source + 3] / 255 * .32 * (1 - smooth(d / 23));
          mirror[output + 3] = 255 * opacity;
          for (let c = 0; c < 3; c++) mirror[output + c] = data[source + c] * opacity * .84;
        }
      }

      // Blur in premultiplied space so dark transparent neighbors cannot produce fringes.
      const blurred = boxBlur(boxBlur(mirror, w, h, 1, 4), w, h, 2, 4);
      for (let i = 0; i < blurred.length; i += 4) {
        const a = blurred[i + 3];
        if (a) for (let c = 0; c < 3; c++) blurred[i + c] = blurred[i + c] * 255 / a;
      }
      ctx.putImageData(new ImageData(blurred, w, h), 0, 0);
      target.drawImage(canvas, 0, 0, OUT_W, OUT_H);

      target.save();
      target.translate((left + right + 1) * quarter / 2, FLOOR + 3);
      target.scale((right - left + 1) * quarter * .58, 10);
      const shadow = target.createRadialGradient(0, 0, 0, 0, 0, 1);
      shadow.addColorStop(0, 'rgba(0,0,0,.62)');
      shadow.addColorStop(1, 'rgba(0,0,0,0)');
      target.fillStyle = shadow;
      target.fillRect(-1, -1, 2, 2);
      target.restore();
    } finally {
      release(canvas);
    }
  }

  function toBlob(canvas, type, quality) {
    return new Promise(resolve => canvas.toBlob(resolve, type, quality));
  }

  function outlineBounds(points, analysis) {
    const {w, h} = analysis;
    if (!Array.isArray(points) || points.length < 3) return null;
    let left = w, right = 0, top = h, bottom = 0;
    for (const {x, y} of points) {
      if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
      left = Math.min(left, clamp(x, 0, 1) * w);
      right = Math.max(right, clamp(x, 0, 1) * w);
      top = Math.min(top, clamp(y, 0, 1) * h);
      bottom = Math.max(bottom, clamp(y, 0, 1) * h);
    }
    if (right - left < 2 || bottom - top < 2) return null;
    return expandBounds({x:left, y:top, w:right - left, h:bottom - top}, w, h, 1);
  }

  function applyOutline(pixels, points, box, analysis) {
    const {width, height, data} = pixels;
    const {canvas, ctx} = canvas2d(width, height, true);
    try {
      ctx.beginPath();
      points.forEach(({x, y}, index) => {
        const px = (clamp(x, 0, 1) * analysis.w - box.x) * width / box.w;
        const py = (clamp(y, 0, 1) * analysis.h - box.y) * height / box.h;
        if (index === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.closePath();
      ctx.fill('evenodd');
      const {data:mask} = ctx.getImageData(0, 0, width, height);
      for (let i = 3; i < data.length; i += 4) data[i] *= mask[i] / 255;
    } finally {
      release(canvas);
    }
  }

  // Look for broad cuts through the middle of an opaque body. Small openings
  // around wheels and trim are expected, but repeated wide gaps are not.
  function assessCutout(analysis, cutout) {
    if (!cutout?.matte) return true;
    const {w, h, gray} = analysis, matte = cutout.matte;
    const box = findBounds(matte, w, h, 128);
    if (!box) return false;
    const firstRow = Math.floor(box.y + .37 * box.h);
    const lastRow = Math.ceil(box.y + .78 * box.h);
    const firstCol = Math.floor(box.x + .08 * box.w);
    const lastCol = Math.ceil(box.x + .92 * box.w);
    let bodyRows = 0, brokenRows = 0, darkCuts = 0, darkRetained = 0, inspected = 0;
    for (let y = firstRow; y < lastRow; y++) {
      let first = -1, last = -1, run = 0, longest = 0, retained = 0;
      for (let x = firstCol; x < lastCol; x++) {
        const i = y * w + x;
        if (matte[i] > 128) {
          if (first < 0) first = x;
          last = x;
          longest = Math.max(longest, run);
          run = 0;
          retained++;
        } else if (first >= 0) run++;
      }
      if (last < first || last - first < .46 * box.w) continue;
      bodyRows++;
      if (longest > .12 * box.w && retained / (last - first + 1) < .79) brokenRows++;
      for (let x = first; x <= last; x++) {
        const i = y * w + x;
        if (gray[i] < 43) {
          if (matte[i] > 128) darkRetained++;
          else darkCuts++;
        }
        inspected++;
      }
    }
    if (bodyRows >= 5 && brokenRows / bodyRows > .38) return false;
    return inspected === 0 || darkCuts < inspected * .14 || darkCuts < darkRetained * .58;
  }

  async function renderStudioPhoto(source, options = {}) {
    const {canvas, analysis} = source;
    if (!canvas || !analysis) throw new Error('Source is no longer available');
    let mode = ['cutout', 'spotlight', 'fit'].includes(options.mode) ? options.mode : source.recommendedMode;
    const strength = (clamp(Number(options.strength) || 50, 15, 85) - 15) / 70;
    let box, matte, fallback;
    const outline = mode === 'cutout' && outlineBounds(options.outline, analysis);
    if (outline) {
      box = outline;
    } else if (mode === 'cutout') {
      const cutout = cutoutMask(analysis, strength);
      if (cutout && assessCutout(analysis, cutout)) {
        ({box, matte} = cutout);
      } else {
        fallback = 'uncertain-cutout';
        mode = 'spotlight';
      }
    }
    if (mode === 'spotlight') {
      // Preserve the uploaded composition when a cutout would lose bodywork.
      box = fallback ? {x:0, y:0, w:analysis.w, h:analysis.h} : spotlightBounds(analysis);
    }
    if (mode === 'fit') box = {x:0, y:0, w:analysis.w, h:analysis.h};

    const sx = canvas.width / analysis.w, sy = canvas.height / analysis.h;
    const crop = {x:box.x * sx, y:box.y * sy, w:box.w * sx, h:box.h * sy};
    const scale = Math.min(OUT_W * .86 / crop.w, OUT_H * .76 / crop.h);
    const w = Math.max(1, Math.floor(crop.w * scale));
    const h = Math.max(1, Math.floor(crop.h * scale));
    const artwork = resample(canvas, crop, w, h, true);
    let output;
    try {
      const pixels = artwork.ctx.getImageData(0, 0, w, h);
      if (outline) applyOutline(pixels, options.outline, box, analysis);
      else applyMask(pixels, mode, analysis, box, matte, strength, Boolean(fallback));
      const contact = mode === 'cutout' ? contactRow(pixels) : h;
      if (!contact) {
        if (outline) throw new Error('The outline contains no visible pixels');
        const result = await renderStudioPhoto(source, {...options, mode:'fit'});
        return {...result, mode:'spotlight', fallback:'uncertain-cutout'};
      }
      if (options.enhance !== false) enhancePhoto(pixels);
      artwork.ctx.putImageData(pixels, 0, 0);

      output = canvas2d(OUT_W, OUT_H);
      const {ctx} = output;
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, OUT_W, OUT_H);
      if (options.flip) {
        ctx.translate(OUT_W, 0);
        ctx.scale(-1, 1);
      }
      const x = Math.round((OUT_W - w) / 2);
      const y = FLOOR - contact;
      if (mode === 'cutout') drawReflection(ctx, artwork.canvas, x, y);
      ctx.drawImage(artwork.canvas, x, y);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      // Leave a completely black border wider than a JPEG luma block.
      const margin = 16;
      ctx.fillRect(0, 0, OUT_W, margin);
      ctx.fillRect(0, OUT_H - margin, OUT_W, margin);
      ctx.fillRect(0, 0, margin, OUT_H);
      ctx.fillRect(OUT_W - margin, 0, margin, OUT_H);

      let blob = await toBlob(output.canvas, 'image/webp', .92);
      if (!blob || (blob.type === 'image/png' && blob.size > 650 * 1024)) {
        blob = await toBlob(output.canvas, 'image/jpeg', .92) || blob;
      }
      if (!blob) throw new Error('Could not encode studio photo');
      return {blob, mode, fallback};
    } finally {
      release(artwork.canvas);
      if (output) release(output.canvas);
    }
  }

  window.GarageStudio = Object.freeze({OUT_W, OUT_H, decodeSource, renderStudioPhoto});
})();
