// The optional native server accepts only mono PCM. Decode in the browser so
// the server never has to parse uploaded media containers or save recordings.
export async function captureLocal(lang, signal, ready, processing) {
  const mic = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true } });
  let sound, timer;
  try {
    signal.throwIfAborted();
    const recorder = new MediaRecorder(mic);
    sound = new AudioContext();
    await sound.resume();
    signal.throwIfAborted();
    const levels = sound.createAnalyser();
    levels.fftSize = 1024;
    sound.createMediaStreamSource(mic).connect(levels);
    const frame = new Float32Array(levels.fftSize);
    const audio = await new Promise((resolve, reject) => {
      const chunks = [];
      recorder.ondataavailable = (e) => chunks.push(e.data);
      recorder.onerror = () => reject(new Error('Recording unavailable'));
      recorder.onstop = () => resolve(new Blob(chunks, { type: recorder.mimeType }));
      function stop() { if (recorder.state === 'recording') recorder.stop(); }
      recorder.start();
      signal.addEventListener('abort', stop, { once: true });
      ready(stop);
      const start = performance.now();
      let lastVoice = 0, voiced = 0;
      timer = setInterval(() => {
        const now = performance.now();
        levels.getFloatTimeDomainData(frame);
        const rms = Math.sqrt(frame.reduce((sum, v) => sum + v * v, 0) / frame.length);
        if (rms > 0.014) { lastVoice = now; voiced++; }
        if (now - start > 15000 || (voiced > 2 && now - lastVoice > 1400)) stop();
      }, 80);
    });
    signal.throwIfAborted();
    clearInterval(timer);
    mic.getTracks().forEach((track) => track.stop());
    processing();
    const decoder = new OfflineAudioContext(1, 1, 16000);
    const buffer = await decoder.decodeAudioData(await audio.arrayBuffer());
    const samples = buffer.getChannelData(0);
    const response = await fetch('/api/speech?language=' + lang, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: samples, signal });
    if (!response.ok) throw new Error('No transcript');
    const data = await response.json();
    return data.transcript.trim();
  } finally {
    clearInterval(timer);
    mic.getTracks().forEach((track) => track.stop());
    if (sound) await sound.close();
  }
}
