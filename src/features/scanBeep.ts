/** A short, high-visibility scanner chirp encoded as PCM WAV. The native
 * media element uses device media audio; Web Audio is a fallback. */
export function makeScanBeepWav(): ArrayBuffer {
  const sampleRate = 24000
  const sampleCount = Math.round(sampleRate * 0.19)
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
    const frequency = t < 0.075 ? 1480 : 1960
    phase += (2 * Math.PI * frequency) / sampleRate
    const envelope = Math.min(1, t / 0.004, (0.19 - t) / 0.025)
    const sample = Math.sin(phase) * envelope * 0.84
    view.setInt16(44 + i * 2, Math.round(sample * 32767), true)
  }
  return buffer
}

export type ScanTone = 'success' | 'attention'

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
        this.media.preservesPitch = false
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

  async play(kind: ScanTone = 'success'): Promise<boolean> {
    // Reuse the same activated media element for every scan on iOS.
    try {
      if (this.media) {
        this.media.playbackRate = kind === 'success' ? 1 : 0.6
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
      const duration = kind === 'success' ? 0.19 : 0.32
      tone.frequency.setValueAtTime(kind === 'success' ? 1480 : 740, now)
      tone.frequency.setValueAtTime(
        kind === 'success' ? 1960 : 980,
        now + duration * 0.4,
      )
      gain.gain.setValueAtTime(0, now)
      gain.gain.linearRampToValueAtTime(0.72, now + 0.004)
      gain.gain.setValueAtTime(0.72, now + duration - 0.025)
      gain.gain.linearRampToValueAtTime(0, now + duration)
      tone.connect(gain)
      gain.connect(context.destination)
      tone.start(now)
      tone.stop(now + duration)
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
