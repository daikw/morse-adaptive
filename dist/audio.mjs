import { pulses } from './words.mjs';

// Mono, 16-bit PCM. Encode locally so playback can start in the tap handler.
export function morseWave(text, {speed, freq}) {
  const rate = 24000;
  const unit = rate * 1.2 / speed;
  const sequence = pulses(text);
  const last = sequence.at(-1);
  const padding = Math.round(rate * .08);
  const count = padding * 2 + Math.ceil((last.start + last.length) * unit);
  const data = new DataView(new ArrayBuffer(44 + count * 2));
  function tag(offset, value) {
    for (let i = 0; i < value.length; i++) data.setUint8(offset + i, value.charCodeAt(i));
  }
  tag(0, 'RIFF');
  data.setUint32(4, data.byteLength - 8, true);
  tag(8, 'WAVEfmt ');
  data.setUint32(16, 16, true);
  data.setUint16(20, 1, true);
  data.setUint16(22, 1, true);
  data.setUint32(24, rate, true);
  data.setUint32(28, rate * 2, true);
  data.setUint16(32, 2, true);
  data.setUint16(34, 16, true);
  tag(36, 'data');
  data.setUint32(40, count * 2, true);
  const fade = rate * .004;
  for (const pulse of sequence) {
    const offset = padding + Math.round(pulse.start * unit);
    const length = Math.round(pulse.length * unit);
    for (let i = 0; i < length; i++) {
      const envelope = Math.min(1, i / fade, (length - 1 - i) / fade);
      const sample = Math.sin(2 * Math.PI * freq * i / rate) * envelope;
      data.setInt16(44 + 2 * (offset + i), Math.round(sample * 8192), true);
    }
  }
  return new Blob([data], {type:'audio/wav'});
}
