/* global AudioWorkletProcessor, registerProcessor, sampleRate */

class VoiceRecorder extends AudioWorkletProcessor {
  constructor() {
    super();
    this.samples = new Int16Array(2048);
    this.used = 0;
    this.total = 0;
    this.phase = 0;
    this.sum = 0;
    this.count = 0;
    this.stopped = false;
    this.port.onmessage = () => this.stop();
  }

  flush() {
    if (!this.used) return;
    const chunk = this.samples.slice(0, this.used);
    this.port.postMessage(chunk, [chunk.buffer]);
    this.used = 0;
  }

  stop() {
    if (this.stopped) return;
    this.stopped = true;
    this.flush();
    this.port.postMessage(null);
  }

  process(inputs) {
    if (this.stopped) return false;
    for (const sample of inputs[0]?.[0] ?? []) {
      this.phase += 16000;
      this.sum += sample;
      this.count++;
      if (this.phase < sampleRate) continue;
      this.phase -= sampleRate;
      const amplitude = Math.max(-1, Math.min(1, this.sum / this.count));
      this.samples[this.used++] = amplitude * 32767;
      this.sum = 0;
      this.count = 0;
      if (this.used === this.samples.length) this.flush();
      if (++this.total === 179 * 16000) {
        this.stop();
        return false;
      }
    }
    return true;
  }
}

registerProcessor('lamma-voice', VoiceRecorder);
