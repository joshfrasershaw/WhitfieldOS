/** A short, sharp retail-style scanner beep encoded as PCM WAV. The native
 * media element uses device media audio; Web Audio is a fallback. */
const BEEP_FREQUENCY = 2600
const BEEP_DURATION = 0.105
const BEEP_ATTACK = 0.002
const BEEP_RELEASE = 0.009

export function makeScanBeepWav(): ArrayBuffer {
  const sampleRate = 24000
  const sampleCount = Math.round(sampleRate * BEEP_DURATION)
  const buffer = new ArrayBuffer(44 + sampleCount * 2)
  const view = new DataView(buffer)
  const text = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++)
      view.setUint8(offset + i, value.charCodeAt(i))
  }
  text(0, 'RIFF')
  view.setUint32(4, buffer.byteLength - 8, true)
  text(8, 'WAVE')
  text(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  text(36, 'data')
  view.setUint32(40, sampleCount * 2, true)
  let phase = 0
  for (let i = 0; i < sampleCount; i++) {
    const t = i / sampleRate
    phase += (2 * Math.PI * BEEP_FREQUENCY) / sampleRate
    const envelope = Math.min(
      1,
      t / BEEP_ATTACK,
      (BEEP_DURATION - t) / BEEP_RELEASE,
    )
    const sample = Math.sin(phase) * envelope * 0.84
    view.setInt16(44 + i * 2, Math.round(sample * 32767), true)
  }
  return buffer
}

export class ScanBeep {
  private media: HTMLAudioElement | null = null
  private url: string | null = null
  private context: AudioContext | null = null

  /** Call directly from a real button press to activate audio on mobile. */
  unlock(): Promise<boolean> {
    try {
      if (!this.media) {
        this.url = URL.createObjectURL(
          new Blob([makeScanBeepWav()], { type: 'audio/wav' }),
        )
        this.media = new Audio(this.url)
        this.media.preload = 'auto'
      }
    } catch {
      // Web Audio can still provide the chirp.
    }
    try {
      if (!this.context || this.context.state === 'closed')
        this.context = new AudioContext()
      void this.context.resume().catch(() => {})
    } catch {
      // Native audio may still work.
    }
    return this.play()
  }

  async play(): Promise<boolean> {
    // Reuse the same activated media element for every scan on iOS.
    try {
      if (this.media) {
        if (this.media.currentTime !== 0) this.media.currentTime = 0
        await this.media.play()
        return true
      }
    } catch {
      // Fall back if the browser rejects native audio.
    }
    try {
      const context = this.context
      if (context?.state !== 'running') return false
      const tone = context.createOscillator()
      const gain = context.createGain()
      const now = context.currentTime
      tone.frequency.setValueAtTime(BEEP_FREQUENCY, now)
      gain.gain.setValueAtTime(0, now)
      gain.gain.linearRampToValueAtTime(0.72, now + BEEP_ATTACK)
      gain.gain.setValueAtTime(0.72, now + BEEP_DURATION - BEEP_RELEASE)
      gain.gain.linearRampToValueAtTime(0, now + BEEP_DURATION)
      tone.connect(gain)
      gain.connect(context.destination)
      tone.start(now)
      tone.stop(now + BEEP_DURATION)
      return true
    } catch {
      return false
    }
  }

  dispose() {
    if (this.media) this.media.pause()
    if (this.url) URL.revokeObjectURL(this.url)
    if (this.context) void this.context.close().catch(() => {})
  }
}
