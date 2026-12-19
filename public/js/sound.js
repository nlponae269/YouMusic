// Десятиполосный эквалайзер и визуализатор «Винил» из плеера ВС Музыки.
function createPlayerSound(audio, canvas, toast) {
  const BANDS = 48;
  let context, source, analyser, filters, gain, bins, frame;
  let visible = false, art, vinylAngle = 0;
  let palette = {};
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const preset = document.querySelector('#eqPreset');
  const controls = document.querySelector('#eqBands');
  const EQ_F = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
  const EQ_PRESETS = {
    flat: ['Обычный', [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]], bass: ['Басы', [6, 5, 4, 2, 0, 0, 0, 0, 0, 0]],
    pop: ['Поп', [-1, 1, 3, 4, 3, 0, -1, -1, 1, 2]], rock: ['Рок', [5, 3, -1, -3, -1, 2, 4, 5, 5, 5]],
    edm: ['Электроника', [6, 5, 1, 0, -2, 1, 0, 2, 4, 5]], hiphop: ['Хип-хоп', [6, 5, 2, 3, -1, -1, 1, 0, 2, 3]],
    vocal: ['Вокал', [-2, -3, -2, 1, 4, 4, 3, 1, 0, -1]], jazz: ['Джаз', [3, 2, 1, 2, -1, -1, 0, 1, 2, 3]],
    classic: ['Классика', [4, 3, 2, 1, -1, -1, 0, 2, 3, 4]], acoustic: ['Акустика', [4, 3, 2, 1, 1, 1, 2, 3, 3, 2]],
  };
  preset.add(new Option('Выключен', 'off'));
  for (const [key, [label]] of Object.entries(EQ_PRESETS)) preset.add(new Option(label, key));
  preset.add(new Option('Свои настройки', 'custom'));
  const sliders = EQ_F.map(frequency => {
    const label = document.createElement('label');
    label.textContent = frequency >= 1000 ? frequency / 1000 + ' кГц' : frequency + ' Гц';
    const input = document.createElement('input');
    input.type = 'range'; input.min = -12; input.max = 12; input.value = 0;
    label.append(input);
    controls.append(label);
    input.oninput = () => {
      if (!enable()) { input.value = 0; return; }
      preset.value = 'custom';
      applyBands();
    };
    return input;
  });
  function enable() {
    try {
      if (!context) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        context = new AudioCtx();
        analyser = context.createAnalyser();
        analyser.fftSize = 1024;
        bins = new Uint8Array(analyser.frequencyBinCount);
        filters = EQ_F.map((frequency, index) => {
          const filter = context.createBiquadFilter();
          filter.type = index === 0 ? 'lowshelf' : index === EQ_F.length - 1 ? 'highshelf' : 'peaking';
          filter.frequency.value = frequency;
          filter.Q.value = 1.1;
          return filter;
        });
        gain = context.createGain();
        source = context.createMediaElementSource(audio);
        let previous = source;
        for (const node of [...filters, gain, analyser, context.destination]) {
          previous.connect(node);
          previous = node;
        }
      }
      if (context.state !== 'running') context.resume().catch(() => toast('Звуковые эффекты недоступны'));
      return true;
    } catch {
      toast('Звуковые эффекты недоступны');
      return false;
    }
  }
  function applyBands() {
    const levels = sliders.map(input => input.valueAsNumber);
    filters.forEach((filter, i) => { filter.gain.value = levels[i]; });
    gain.gain.value = Math.pow(10, -Math.max(0, ...levels) / 40);
  }
  preset.onchange = () => {
    if (!enable()) { preset.value = 'off'; return; }
    if (preset.value !== 'custom') {
      const levels = (EQ_PRESETS[preset.value] || EQ_PRESETS.flat)[1];
      sliders.forEach((input, i) => { input.value = levels[i]; });
    }
    applyBands();
  };
  audio.addEventListener('play', () => { if (context?.state === 'suspended') context.resume().catch(() => {}); });
  function fitCanvas(cv) {
    const r = cv.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    return { w, h, dpr };
  }
  function drawVinyl(cv, sp, pal, dt, playing) {
    const { w, h, dpr } = fitCanvas(cv), x = cv.getContext('2d');
    x.clearRect(0, 0, w, h);
    const cx = w / 2, cy = h / 2, sz = Math.min(w, h), R = sz * 0.3;
    if (playing) vinylAngle += dt * 0.9;
    // свечение в цвет обложки
    const glow = x.createRadialGradient(cx, cy, R * 0.6, cx, cy, R * 1.9);
    glow.addColorStop(0, pal.c1); glow.addColorStop(1, 'transparent');
    x.globalAlpha = 0.35 + sp[0] * 0.4; x.fillStyle = glow; x.fillRect(0, 0, w, h); x.globalAlpha = 1;
    // столбики спектра по кругу (зеркально)
    const N = 96, lw = Math.max(2 * dpr, 2 * Math.PI * R / N * 0.5);
    x.lineCap = 'round'; x.lineWidth = lw;
    for (let i = 0; i < N; i++) {
      const half = N / 2, bi = Math.floor((i < half ? i : N - 1 - i) / half * BANDS), v = sp[Math.min(bi, BANDS - 1)];
      const a = i / N * Math.PI * 2 - Math.PI / 2, len = 4 * dpr + v * sz * 0.17;
      const r1 = R + 8 * dpr, r2 = r1 + len;
      x.strokeStyle = i % 2 ? pal.c2 : pal.c1; x.globalAlpha = 0.55 + v * 0.45;
      x.beginPath(); x.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); x.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2); x.stroke();
    }
    x.globalAlpha = 1;
    // пластинка: чёрный диск с бороздками, обложка — «яблоко» в центре, крутится
    x.save(); x.translate(cx, cy); x.rotate(vinylAngle);
    x.beginPath(); x.arc(0, 0, R, 0, Math.PI * 2); x.fillStyle = '#0d0b12'; x.fill();
    x.strokeStyle = 'rgba(255,255,255,.06)'; x.lineWidth = 1 * dpr;
    for (let r = R * 0.66; r < R * 0.98; r += 3 * dpr) { x.beginPath(); x.arc(0, 0, r, 0, Math.PI * 2); x.stroke(); }
    const shine = x.createLinearGradient(-R, -R, R, R);
    shine.addColorStop(0.35, 'rgba(255,255,255,0)'); shine.addColorStop(0.5, 'rgba(255,255,255,.12)'); shine.addColorStop(0.65, 'rgba(255,255,255,0)');
    x.fillStyle = shine; x.beginPath(); x.arc(0, 0, R, 0, Math.PI * 2); x.fill();
    const lr = R * 0.6;
    x.save(); x.beginPath(); x.arc(0, 0, lr, 0, Math.PI * 2); x.clip();
    if (pal.img) x.drawImage(pal.img, -lr, -lr, lr * 2, lr * 2);
    else { const g = x.createLinearGradient(-lr, -lr, lr, lr); g.addColorStop(0, pal.c1); g.addColorStop(1, pal.c2); x.fillStyle = g; x.fillRect(-lr, -lr, lr * 2, lr * 2); }
    x.restore();
    x.beginPath(); x.arc(0, 0, R * 0.05, 0, Math.PI * 2); x.fillStyle = '#0d0b12'; x.fill();
    x.restore();
  }
  const spectrum = new Float32Array(BANDS);
  let previousTime = 0;
  function paint(now) {
    if (!visible || document.hidden) return;
    analyser.getByteFrequencyData(bins);
    for (let i = 0; i < BANDS; i++) {
      const bin = Math.floor(Math.pow(bins.length - 1, i / (BANDS - 1)));
      spectrum[i] = bins[bin] / 255;
    }
    palette.img = art?.complete && art.naturalWidth ? art : null;
    const animate = !audio.paused && !reducedMotion.matches;
    drawVinyl(canvas, spectrum, palette, Math.min(.1, (now - previousTime) / 1000), animate);
    previousTime = now;
    if (animate) frame = requestAnimationFrame(paint);
  }
  function redraw() {
    cancelAnimationFrame(frame);
    if (visible) frame = requestAnimationFrame(paint);
  }
  for (const event of ['play', 'pause', 'seeked']) audio.addEventListener(event, redraw);
  document.addEventListener('visibilitychange', redraw);
  reducedMotion.addEventListener('change', redraw);
  new ResizeObserver(redraw).observe(canvas);
  function showVinyl(on, image, hue) {
    visible = on;
    art = image;
    palette = { c1: `hsl(${hue} 72% 54%)`, c2: `hsl(${(hue + 55) % 360} 70% 66%)` };
    redraw();
  }
  return { enable, showVinyl };
}
