'use client'

import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react'

export type MusicTrackId = 'piano' | 'lofi' | 'ambient'

export const MUSIC_TRACKS: { id: MusicTrackId; name: string; desc: string }[] = [
  { id: 'piano', name: 'Piano Thư Giãn', desc: 'Giai điệu dương cầm nhẹ nhàng giảm căng thẳng' },
  { id: 'lofi', name: 'Lo-Fi Học Tập', desc: 'Hợp âm ấm áp giúp tập trung đọc đề & ôn bài' },
  { id: 'ambient', name: 'Không Gian Êm Dịu', desc: 'Âm thanh du dương tĩnh tâm sâu' }
]

// Chord progressions & gentle melody notes (frequencies in Hz)
const PROGRESSIONS: Record<MusicTrackId, { chords: number[][]; melody: number[]; tempoMs: number }> = {
  piano: {
    // Cmaj9 -> Am9 -> Fmaj7 -> G6
    chords: [
      [130.81, 196.0, 246.94, 293.66, 329.63],
      [110.0, 164.81, 220.0, 246.94, 261.63],
      [87.31, 174.61, 220.0, 261.63, 329.63],
      [98.0, 196.0, 246.94, 293.66, 329.63]
    ],
    melody: [523.25, 493.88, 392.0, 440.0, 392.0, 329.63, 349.23, 392.0],
    tempoMs: 3600
  },
  lofi: {
    // Dmaj9 -> Bm7 -> Em9 -> A13
    chords: [
      [146.83, 220.0, 277.18, 329.63],
      [123.47, 185.0, 220.0, 293.66],
      [164.81, 196.0, 246.94, 293.66, 369.99],
      [110.0, 164.81, 196.0, 277.18, 329.63]
    ],
    melody: [440.0, 369.99, 329.63, 293.66, 369.99, 329.63, 277.18, 293.66],
    tempoMs: 4000
  },
  ambient: {
    // Fmaj7 -> Cmaj7 -> Dm9 -> Bbmaj7
    chords: [
      [87.31, 174.61, 220.0, 261.63],
      [130.81, 196.0, 246.94, 329.63],
      [146.83, 220.0, 261.63, 329.63],
      [116.54, 174.61, 220.0, 293.66]
    ],
    melody: [349.23, 329.63, 261.63, 293.66, 261.63, 220.0, 293.66, 329.63],
    tempoMs: 4800
  }
}

interface MusicContextValue {
  isPlaying: boolean
  volume: number
  track: MusicTrackId
  toggleMusic: () => void
  setVolume: (v: number) => void
  setTrack: (t: MusicTrackId) => void
}

const MusicContext = createContext<MusicContextValue>({
  isPlaying: false,
  volume: 0.35,
  track: 'piano',
  toggleMusic: () => {},
  setVolume: () => {},
  setTrack: () => {}
})

export function BackgroundMusicProvider({ children }: { children: React.ReactNode }) {
  const [isPlaying, setIsPlaying] = useState(false)
  const [volume, setVolumeState] = useState(0.35)
  const [track, setTrackState] = useState<MusicTrackId>('piano')

  const audioCtxRef = useRef<AudioContext | null>(null)
  const masterGainRef = useRef<GainNode | null>(null)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const subTimersRef = useRef<ReturnType<typeof setTimeout>[]>([])
  const stepRef = useRef(0)
  const trackRef = useRef<MusicTrackId>('piano')
  const volumeRef = useRef(0.35)

  useEffect(() => {
    trackRef.current = track
  }, [track])

  useEffect(() => {
    volumeRef.current = volume
    if (masterGainRef.current && audioCtxRef.current) {
      masterGainRef.current.gain.setTargetAtTime(volume * 0.28, audioCtxRef.current.currentTime, 0.08)
    }
  }, [volume])

  const clearSubTimers = () => {
    subTimersRef.current.forEach((t) => clearTimeout(t))
    subTimersRef.current = []
  }

  const ensureAudioGraph = useCallback(() => {
    if (typeof window === 'undefined') return null
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext
    if (!AudioCtx) return null

    if (!audioCtxRef.current) {
      const ctx: AudioContext = new AudioCtx()
      const master = ctx.createGain()
      master.gain.value = volumeRef.current * 0.28

      // Warm low-pass filter + gentle echo delay for cozy acoustic/lofi feel
      const filter = ctx.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.value = 1050
      filter.Q.value = 0.7

      const delay = ctx.createDelay()
      delay.delayTime.value = 0.38
      const feedback = ctx.createGain()
      feedback.gain.value = 0.26
      const wetGain = ctx.createGain()
      wetGain.gain.value = 0.28

      filter.connect(master)
      filter.connect(delay)
      delay.connect(feedback)
      feedback.connect(delay)
      delay.connect(wetGain)
      wetGain.connect(master)
      master.connect(ctx.destination)

      audioCtxRef.current = ctx
      masterGainRef.current = filter as any
      // Store actual master gain on ctx for smooth volume updates
      ;(ctx as any).__edutestMasterGain = master
      masterGainRef.current = master
      ;(ctx as any).__edutestInputNode = filter
    }

    if (audioCtxRef.current.state === 'suspended') {
      audioCtxRef.current.resume().catch(() => {})
    }

    return audioCtxRef.current
  }, [])

  const playSoftNote = useCallback(
    (freq: number, durationSec: number, velocity = 0.18, oscType: OscillatorType = 'triangle') => {
      const ctx = audioCtxRef.current
      const inputNode: AudioNode | undefined = (ctx as any)?.__edutestInputNode
      if (!ctx || !inputNode || ctx.state !== 'running') return

      const now = ctx.currentTime
      const osc = ctx.createOscillator()
      const subOsc = ctx.createOscillator()
      const noteGain = ctx.createGain()

      osc.type = oscType
      osc.frequency.setValueAtTime(freq, now)

      // Subtle warm fundamental sine layer
      subOsc.type = 'sine'
      subOsc.frequency.setValueAtTime(freq, now)

      noteGain.gain.setValueAtTime(0.0001, now)
      noteGain.gain.linearRampToValueAtTime(velocity, now + 0.18)
      noteGain.gain.exponentialRampToValueAtTime(0.0008, now + durationSec)

      osc.connect(noteGain)
      subOsc.connect(noteGain)
      noteGain.connect(inputNode)

      osc.start(now)
      subOsc.start(now)
      osc.stop(now + durationSec + 0.05)
      subOsc.stop(now + durationSec + 0.05)
    },
    []
  )

  const triggerBar = useCallback(() => {
    const cfg = PROGRESSIONS[trackRef.current] || PROGRESSIONS.piano
    const idx = stepRef.current % cfg.chords.length
    const chord = cfg.chords[idx]
    const barSec = cfg.tempoMs / 1000

    clearSubTimers()

    // Gently roll chord notes (arpeggiated strum)
    chord.forEach((freq, i) => {
      const t = setTimeout(() => {
        playSoftNote(
          freq,
          barSec * 1.15,
          trackRef.current === 'ambient' ? 0.13 : 0.16,
          trackRef.current === 'ambient' ? 'sine' : 'triangle'
        )
      }, i * 110)
      subTimersRef.current.push(t)
    })

    // Play 2 delicate melody notes in the second half of the bar
    if (trackRef.current !== 'ambient') {
      const m1 = cfg.melody[(idx * 2) % cfg.melody.length]
      const m2 = cfg.melody[(idx * 2 + 1) % cfg.melody.length]
      subTimersRef.current.push(
        setTimeout(() => playSoftNote(m1, barSec * 0.55, 0.11, 'sine'), cfg.tempoMs * 0.38),
        setTimeout(() => playSoftNote(m2, barSec * 0.55, 0.095, 'sine'), cfg.tempoMs * 0.68)
      )
    }

    stepRef.current += 1
  }, [playSoftNote])

  const startLoop = useCallback(() => {
    const ctx = ensureAudioGraph()
    if (!ctx) return
    if (timerRef.current) clearInterval(timerRef.current)
    clearSubTimers()

    const cfg = PROGRESSIONS[trackRef.current] || PROGRESSIONS.piano
    // Small delay to ensure AudioContext is running before first chord
    setTimeout(() => triggerBar(), 60)
    timerRef.current = setInterval(() => {
      triggerBar()
    }, cfg.tempoMs)
  }, [ensureAudioGraph, triggerBar])

  const stopLoop = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }
    clearSubTimers()
    if (audioCtxRef.current && audioCtxRef.current.state === 'running') {
      audioCtxRef.current.suspend().catch(() => {})
    }
  }, [])

  // Restore saved preferences
  useEffect(() => {
    if (typeof window === 'undefined') return
    const savedVol = localStorage.getItem('edutest_bgm_volume')
    const savedTrack = localStorage.getItem('edutest_bgm_track') as MusicTrackId | null
    const savedEnabled = localStorage.getItem('edutest_bgm_enabled')

    if (savedVol !== null && !Number.isNaN(Number(savedVol))) {
      const v = Math.max(0.05, Math.min(1, Number(savedVol)))
      setVolumeState(v)
      volumeRef.current = v
    }
    if (savedTrack && ['piano', 'lofi', 'ambient'].includes(savedTrack)) {
      setTrackState(savedTrack)
      trackRef.current = savedTrack
    }

    // Resume smoothly on first interaction if user previously left BGM enabled
    if (savedEnabled === 'true') {
      const resumeOnce = () => {
        setIsPlaying(true)
        startLoop()
        window.removeEventListener('pointerdown', resumeOnce)
        window.removeEventListener('keydown', resumeOnce)
      }
      window.addEventListener('pointerdown', resumeOnce, { once: true })
      window.addEventListener('keydown', resumeOnce, { once: true })
      return () => {
        window.removeEventListener('pointerdown', resumeOnce)
        window.removeEventListener('keydown', resumeOnce)
      }
    }
  }, [startLoop])

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current)
      clearSubTimers()
    }
  }, [])

  const toggleMusic = useCallback(() => {
    setIsPlaying((prev) => {
      const next = !prev
      if (typeof window !== 'undefined') {
        localStorage.setItem('edutest_bgm_enabled', String(next))
      }
      if (next) {
        startLoop()
      } else {
        stopLoop()
      }
      return next
    })
  }, [startLoop, stopLoop])

  const setVolume = useCallback((v: number) => {
    const clamped = Math.max(0.05, Math.min(1, v))
    setVolumeState(clamped)
    if (typeof window !== 'undefined') {
      localStorage.setItem('edutest_bgm_volume', String(clamped))
    }
  }, [])

  const setTrack = useCallback(
    (t: MusicTrackId) => {
      setTrackState(t)
      trackRef.current = t
      if (typeof window !== 'undefined') {
        localStorage.setItem('edutest_bgm_track', t)
      }
      if (isPlaying) {
        startLoop()
      }
    },
    [isPlaying, startLoop]
  )

  return (
    <MusicContext.Provider value={{ isPlaying, volume, track, toggleMusic, setVolume, setTrack }}>
      {children}
    </MusicContext.Provider>
  )
}

export const useBackgroundMusic = () => useContext(MusicContext)
