/** Aviso do fim do descanso: dois toques curtos e, onde existe, vibração. */
let context: AudioContext | null = null

export const hasSound = typeof window !== 'undefined' && 'AudioContext' in window

/** O navegador só libera o som a partir de um toque: chame ao concluir a série. */
export function unlockSound() {
  if (!hasSound) return
  context ??= new AudioContext()
  if (context.state === 'suspended') void context.resume()
}

export function playRestEnd() {
  navigator.vibrate?.([180, 90, 180])
  if (context?.state !== 'running') return
  for (const delay of [0, 0.28]) {
    const at = context.currentTime + delay
    const tone = context.createOscillator()
    const volume = context.createGain()
    tone.frequency.value = 880
    volume.gain.setValueAtTime(0.0001, at)
    volume.gain.exponentialRampToValueAtTime(0.35, at + 0.02)
    volume.gain.exponentialRampToValueAtTime(0.0001, at + 0.2)
    tone.connect(volume).connect(context.destination)
    tone.start(at)
    tone.stop(at + 0.22)
  }
}
