'use client'

import React, { useState, useRef, useEffect } from 'react'
import { Volume2, VolumeX, SlidersHorizontal, Music } from 'lucide-react'
import { useTheme } from '@/lib/theme-context'
import { useBackgroundMusic, MUSIC_TRACKS } from '@/lib/music-context'

interface BackgroundMusicToggleProps {
  compact?: boolean
  style?: React.CSSProperties
}

export function BackgroundMusicToggle({ compact = false, style }: BackgroundMusicToggleProps) {
  const { isDark } = useTheme()
  const { isPlaying, volume, track, toggleMusic, setVolume, setTrack } = useBackgroundMusic()
  const [openMenu, setOpenMenu] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!openMenu) return
    const onOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpenMenu(false)
      }
    }
    document.addEventListener('mousedown', onOutside)
    return () => document.removeEventListener('mousedown', onOutside)
  }, [openMenu])

  return (
    <div ref={wrapRef} style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', ...style }}>
      <div
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          borderRadius: 10,
          border: `1px solid ${isPlaying ? 'rgba(49, 213, 160, 0.45)' : 'var(--line)'}`,
          background: isPlaying
            ? isDark
              ? 'rgba(49, 213, 160, 0.12)'
              : 'rgba(16, 185, 129, 0.1)'
            : isDark
            ? 'rgba(255, 255, 255, 0.04)'
            : '#f8fafc',
          overflow: 'hidden',
          transition: 'all 0.18s ease'
        }}
      >
        {/* Main 1-Click Speaker Toggle Button */}
        <button
          type="button"
          onClick={toggleMusic}
          title={isPlaying ? 'Nhạc thư giãn đang BẬT — Bấm để tắt' : 'Bấm để BẬT nhạc nền thư giãn'}
          aria-label={isPlaying ? 'Tắt nhạc nền' : 'Bật nhạc nền'}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: compact ? '6px 9px' : '6px 10px',
            border: 0,
            background: 'transparent',
            color: isPlaying ? (isDark ? '#31d5a0' : '#059669') : isDark ? '#94a3b8' : '#64748b',
            fontSize: 11.5,
            fontWeight: 600,
            cursor: 'pointer'
          }}
        >
          {isPlaying ? <Volume2 size={15} /> : <VolumeX size={15} />}
          {!compact && <span>{isPlaying ? 'Nhạc nền' : 'Nhạc tắt'}</span>}
          {isPlaying && (
            <span
              style={{
                width: 6,
                height: 6,
                borderRadius: '50%',
                background: '#31d5a0',
                boxShadow: '0 0 8px #31d5a0'
              }}
            />
          )}
        </button>

        {/* Mini Settings Trigger (Track & Volume) */}
        <button
          type="button"
          onClick={() => setOpenMenu((p) => !p)}
          title="Chọn giai điệu & chỉnh âm lượng nhạc nền"
          aria-label="Tùy chỉnh nhạc nền"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '6px 7px',
            border: 0,
            borderLeft: '1px solid var(--line)',
            background: 'transparent',
            color: isDark ? '#94a3b8' : '#64748b',
            cursor: 'pointer'
          }}
        >
          <SlidersHorizontal size={12} />
        </button>
      </div>

      {/* Popover: Track Selector & Volume Slider */}
      {openMenu && (
        <div
          style={{
            position: 'absolute',
            top: 'calc(100% + 8px)',
            right: 0,
            width: 250,
            padding: 14,
            borderRadius: 14,
            background: isDark ? '#14192b' : '#ffffff',
            border: `1px solid ${isDark ? 'rgba(139,124,246,0.35)' : 'rgba(15,23,42,0.12)'}`,
            boxShadow: isDark ? '0 16px 40px rgba(0,0,0,0.5)' : '0 14px 35px rgba(15,23,42,0.12)',
            zIndex: 120
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, color: isDark ? '#f8fafc' : '#0f172a' }}>
              <Music size={14} color="#8b7cf6" /> Nhạc nền thư giãn
            </span>
            <button
              type="button"
              onClick={toggleMusic}
              style={{
                padding: '3px 9px',
                borderRadius: 99,
                border: 0,
                fontSize: 10.5,
                fontWeight: 700,
                cursor: 'pointer',
                background: isPlaying ? 'rgba(239,68,68,0.15)' : 'rgba(49,213,160,0.18)',
                color: isPlaying ? '#ef4444' : isDark ? '#31d5a0' : '#059669'
              }}
            >
              {isPlaying ? 'Tắt nhạc' : 'Bật ngay'}
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 12 }}>
            {MUSIC_TRACKS.map((t) => {
              const active = track === t.id
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setTrack(t.id)
                    if (!isPlaying) toggleMusic()
                  }}
                  style={{
                    textAlign: 'left',
                    padding: '7px 10px',
                    borderRadius: 9,
                    border: `1px solid ${active ? '#8b7cf6' : 'var(--line)'}`,
                    background: active
                      ? isDark
                        ? 'rgba(139,124,246,0.18)'
                        : 'rgba(109,91,226,0.1)'
                      : 'transparent',
                    cursor: 'pointer'
                  }}
                >
                  <div style={{ fontSize: 12, fontWeight: 700, color: active ? '#8b7cf6' : isDark ? '#e2e8f0' : '#1e293b' }}>
                    {active ? '♪ ' : ''}{t.name}
                  </div>
                  <div style={{ fontSize: 10.5, color: isDark ? '#94a3b8' : '#64748b', marginTop: 1 }}>{t.desc}</div>
                </button>
              )
            })}
          </div>

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: isDark ? '#94a3b8' : '#64748b', marginBottom: 4 }}>
              <span>Âm lượng</span>
              <strong>{Math.round(volume * 100)}%</strong>
            </div>
            <input
              type="range"
              min={5}
              max={100}
              value={Math.round(volume * 100)}
              onChange={(e) => setVolume(Number(e.target.value) / 100)}
              style={{ width: '100%', accentColor: '#8b7cf6', cursor: 'pointer' }}
            />
          </div>
        </div>
      )}
    </div>
  )
}
