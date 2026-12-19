// Форма волны из ВС Музыки. Анализ не меняет тракт воспроизведения <audio>.
function createWaveform(canvas, seek) {
  const cache = new Map();
  let currentUrl = null;
  let controller;
  let peaks;

  function draw() {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.round(rect.width * scale), height = Math.round(rect.height * scale);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, width, height);
    const bars = Math.max(1, Math.floor(rect.width / 4));
    const progress = seek.valueAsNumber / Number(seek.max);
    for (let i = 0; i < bars; i++) {
      let peak = 0;
      if (peaks) {
        const first = Math.floor(i * peaks.length / bars);
        const end = Math.max(first + 1, Math.floor((i + 1) * peaks.length / bars));
        for (let j = first; j < end; j++) peak = Math.max(peak, peaks[j]);
      }
      const h = Math.max(3 * scale, height * Math.pow(peak, .8) * .92);
      ctx.fillStyle = (i + .5) / bars <= progress ? '#fff' : 'rgba(255,255,255,.36)';
      ctx.fillRect(i * width / bars, (height - h) / 2, 2.2 * scale, h);
    }
  }

  async function load(url, duration) {
    if (url === currentUrl) return;
    controller?.abort();
    currentUrl = url;
    peaks = cache.get(url);
    draw();
    const OfflineContext = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!url || cache.has(url) || duration > 900 || !OfflineContext) return;
    controller = new AbortController();
    const { signal } = controller;
    try {
      const response = await fetch(url, { signal });
      if (!response.ok) return;
      const buffer = await response.arrayBuffer();
      if (signal.aborted) return;
      const audio = await new OfflineContext(1, 1, 11025).decodeAudioData(buffer);
      if (signal.aborted) return;
      const bins = new Float32Array(240);
      for (let ch = 0; ch < audio.numberOfChannels; ch++) {
        const samples = audio.getChannelData(ch);
        for (let i = 0; i < samples.length; i += 3) {
          const bin = Math.floor(i * bins.length / samples.length);
          bins[bin] = Math.max(bins[bin], Math.abs(samples[i]));
        }
      }
      const max = Math.max(...bins) || 1;
      peaks = bins.map(value => value / max);
      if (cache.size >= 24) cache.delete(cache.keys().next().value);
      cache.set(url, peaks);
      draw();
    } catch { /* Перемотка работает и без данных формы волны. */ }
  }

  new ResizeObserver(draw).observe(canvas);
  return { load, draw };
}
