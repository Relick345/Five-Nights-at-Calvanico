// ============================================================================
// Five Nights at Calvanico — Spotify-Style Record Wall (FILE UNICO COMPLETO)
// Include sia RecordWallManager (JS) che tutti gli stili CSS (auto-iniettati).
// ============================================================================
(function injectRecordWallBundleStyles() {
  if (typeof document === 'undefined' || document.getElementById('rw-bundle-styles')) return;
  const style = document.createElement('style');
  style.id = 'rw-bundle-styles';
  style.textContent = "/* =========================================================\n   RECORD WALL — MURO DEI DISCHI (MUSICA LOBBY)\n   ========================================================= */\n.nav-music-btn {\n  display: inline-flex;\n  align-items: center;\n  gap: 7px;\n  padding: 7px 12px;\n  border-radius: 8px;\n  background: rgba(24, 24, 34, 0.92);\n  color: #f8fafc;\n  border: 1px solid rgba(239, 68, 68, 0.42);\n  font-family: var(--font-display);\n  font-size: 0.78rem;\n  font-weight: 700;\n  letter-spacing: 0.8px;\n  cursor: pointer;\n  transition: background 0.16s, border-color 0.16s, transform 0.16s;\n}\n.nav-music-btn:hover {\n  background: rgba(40, 26, 30, 0.96);\n  border-color: #f59e0b;\n  transform: translateY(-1px);\n}\n.nav-music-disc {\n  width: 15px;\n  height: 15px;\n  border-radius: 50%;\n  flex: none;\n  background: radial-gradient(circle, #ef4444 0 28%, #09090b 30% 100%);\n  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.28);\n}\n.nav-music-btn.is-playing {\n  border-color: #f5c518;\n  box-shadow: 0 0 14px rgba(245, 197, 24, 0.22);\n}\n.nav-music-btn.is-playing .nav-music-disc {\n  animation: rwSpin 2.2s linear infinite;\n}\n\n.rw-overlay {\n  --rw-ease: cubic-bezier(.22, .72, .18, 1);\n  --rw-ink: #f8f5ef;\n  --rw-soft: rgba(248, 245, 239, 0.6);\n  --rw-line: rgba(255, 255, 255, 0.12);\n  --rw-accent: #f5c518;\n  --rw-red: #dc2626;\n  position: fixed;\n  inset: 0;\n  z-index: 88;\n  display: flex;\n  align-items: stretch;\n  justify-content: center;\n  background: rgba(5, 7, 12, 0.94);\n  opacity: 0;\n  transition: opacity 0.24s ease;\n  font-family: 'Plus Jakarta Sans', 'Inter', system-ui, sans-serif;\n  color: var(--rw-ink);\n  user-select: none;\n}\n.rw-overlay.is-visible {\n  opacity: 1;\n}\n\n.rw-room {\n  position: relative;\n  width: 100%;\n  height: 100%;\n  overflow: hidden;\n  display: flex;\n  flex-direction: column;\n  background:\n    radial-gradient(65% 48% at 50% 24%, rgba(185, 28, 28, 0.2), transparent 72%),\n    radial-gradient(80% 55% at 50% 100%, rgba(15, 23, 42, 0.92), transparent 65%),\n    linear-gradient(180deg, #10131c 0%, #0b0e16 62%, #07090e 100%);\n}\n.rw-bg-glow {\n  position: absolute;\n  inset: 0;\n  pointer-events: none;\n  background:\n    repeating-linear-gradient(90deg, rgba(255, 255, 255, 0.018) 0 1px, transparent 1px 120px),\n    radial-gradient(46% 36% at 50% 42%, rgba(255, 235, 200, 0.045), transparent 75%);\n}\n\n/* Header */\n.rw-head {\n  position: relative;\n  z-index: 12;\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 12px;\n  padding: 14px 22px;\n  border-bottom: 1px solid var(--rw-line);\n  background: rgba(9, 12, 20, 0.72);\n  backdrop-filter: blur(12px);\n  -webkit-backdrop-filter: blur(12px);\n}\n.rw-brand {\n  display: flex;\n  align-items: center;\n  gap: 11px;\n  min-width: 0;\n}\n.rw-brand-logo {\n  width: 34px;\n  height: 34px;\n  border-radius: 7px;\n  object-fit: cover;\n  border: 1px solid rgba(255, 255, 255, 0.2);\n}\n.rw-brand strong {\n  display: block;\n  font-family: 'Chakra Petch', sans-serif;\n  font-size: 0.98rem;\n  letter-spacing: 1.5px;\n  line-height: 1.1;\n}\n.rw-brand small {\n  display: block;\n  font-size: 0.68rem;\n  color: var(--rw-soft);\n  margin-top: 2px;\n}\n\n.rw-mode-toggle {\n  display: flex;\n  border: 1px solid var(--rw-line);\n  border-radius: 7px;\n  overflow: hidden;\n  font: 700 0.68rem/1 'JetBrains Mono', monospace;\n  letter-spacing: 0.06em;\n  text-transform: uppercase;\n}\n.rw-mode-toggle button {\n  padding: 8px 14px;\n  background: transparent;\n  color: var(--rw-soft);\n  border: 0;\n  cursor: pointer;\n  transition: background 0.2s, color 0.2s;\n}\n.rw-mode-toggle button[aria-pressed='true'] {\n  background: var(--rw-ink);\n  color: #0b0e16;\n}\n\n.rw-head-right {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n}\n.rw-pill-btn {\n  padding: 7px 13px;\n  border-radius: 8px;\n  border: 1px solid var(--rw-line);\n  background: rgba(255, 255, 255, 0.06);\n  color: var(--rw-ink);\n  font-size: 0.76rem;\n  font-weight: 700;\n  cursor: pointer;\n  transition: background 0.18s, border-color 0.18s, color 0.18s;\n}\n.rw-pill-btn:hover {\n  background: rgba(255, 255, 255, 0.12);\n}\n.rw-pill-btn.is-active {\n  background: var(--rw-accent);\n  color: #090b10;\n  border-color: var(--rw-accent);\n}\n.rw-close-btn {\n  padding: 7px 14px;\n  border-radius: 8px;\n  border: 1px solid rgba(239, 68, 68, 0.48);\n  background: rgba(185, 28, 28, 0.2);\n  color: #fecaca;\n  font-size: 0.78rem;\n  font-weight: 700;\n  cursor: pointer;\n  transition: background 0.18s;\n}\n.rw-close-btn:hover {\n  background: rgba(220, 38, 38, 0.38);\n}\n\n/* Lobby status bar */\n.rw-lobby-bar {\n  position: relative;\n  z-index: 10;\n  display: flex;\n  align-items: center;\n  justify-content: center;\n  flex-wrap: wrap;\n  gap: 10px;\n  padding: 7px 18px;\n  background: rgba(12, 16, 26, 0.65);\n  border-bottom: 1px solid rgba(255, 255, 255, 0.07);\n  font-size: 0.72rem;\n}\n.rw-lobby-bar-label {\n  font-family: 'JetBrains Mono', monospace;\n  font-size: 0.64rem;\n  letter-spacing: 0.1em;\n  color: var(--rw-soft);\n}\n.rw-active-label {\n  font-weight: 800;\n  color: var(--rw-accent);\n  letter-spacing: 0.02em;\n}\n.rw-lobby-bar-actions {\n  display: flex;\n  gap: 6px;\n}\n.rw-mini-toggle {\n  padding: 3px 9px;\n  border-radius: 6px;\n  border: 1px solid rgba(255, 255, 255, 0.16);\n  background: rgba(255, 255, 255, 0.04);\n  color: rgba(248, 245, 239, 0.75);\n  font-size: 0.66rem;\n  font-weight: 700;\n  cursor: pointer;\n}\n.rw-mini-toggle.is-active {\n  background: #334155;\n  color: #fde047;\n  border-color: rgba(253, 224, 71, 0.55);\n}\n\n/* Idle Cover Carousel Row */\n.rw-row {\n  position: relative;\n  flex: 1;\n  min-height: 210px;\n  display: flex;\n  align-items: center;\n  overflow: hidden;\n  cursor: grab;\n  touch-action: pan-y;\n  transition: opacity 0.36s ease, transform 0.5s var(--rw-ease);\n}\n.rw-row.is-drag {\n  cursor: grabbing;\n}\n.rw-room.is-open .rw-row {\n  opacity: 0;\n  transform: translateY(16px);\n  pointer-events: none;\n}\n.rw-track {\n  position: absolute;\n  left: 0;\n  display: flex;\n  align-items: center;\n  gap: 16px;\n  will-change: transform;\n}\n.rw-track.anim {\n  transition: transform 0.58s var(--rw-ease);\n}\n.rw-cv {\n  position: relative;\n  flex: none;\n  width: 132px;\n  height: 132px;\n  transform-origin: 50% 50%;\n  transition: transform 0.5s var(--rw-ease), opacity 0.35s ease;\n  opacity: 0.68;\n}\n.rw-cv img {\n  width: 100%;\n  height: 100%;\n  object-fit: cover;\n  border-radius: 7px;\n  display: block;\n  box-shadow: 0 20px 38px -18px rgba(0, 0, 0, 0.8);\n  pointer-events: none;\n  border: 1px solid rgba(255, 255, 255, 0.14);\n}\n.rw-cv.is-featured img {\n  border-color: rgba(239, 68, 68, 0.6);\n  box-shadow: 0 24px 48px -14px rgba(185, 28, 28, 0.5);\n}\n.rw-cv.is-empty img {\n  opacity: 0.55;\n}\n.rw-cv.on {\n  transform: scale(1.42);\n  margin: 0 26px;\n  z-index: 3;\n  opacity: 1;\n}\n.rw-cv-badge {\n  position: absolute;\n  top: 7px;\n  right: 7px;\n  padding: 2px 6px;\n  border-radius: 4px;\n  background: var(--rw-accent);\n  color: #090b10;\n  font: 800 8px/1.2 'JetBrains Mono', monospace;\n  letter-spacing: 0.06em;\n  opacity: 0;\n  transition: opacity 0.25s;\n}\n.rw-cv.is-equipped .rw-cv-badge {\n  opacity: 1;\n}\n.rw-cap {\n  position: absolute;\n  left: 50%;\n  top: 142px;\n  transform: translateX(-50%) scale(0.76);\n  text-align: center;\n  white-space: nowrap;\n  font-size: 11px;\n  line-height: 1.4;\n  opacity: 0;\n  transition: opacity 0.35s ease;\n  pointer-events: none;\n}\n.rw-cap b {\n  display: block;\n  font-weight: 800;\n  font-size: 12px;\n}\n.rw-cap i {\n  display: block;\n  font-style: normal;\n  font: 600 9px/1.3 'JetBrains Mono', monospace;\n  letter-spacing: 0.08em;\n  color: var(--rw-accent);\n}\n.rw-cv.is-empty .rw-cap i {\n  color: var(--rw-soft);\n}\n.rw-cv.on .rw-cap {\n  opacity: 1;\n}\n\n/* Pulled Record Deck */\n.rw-deck {\n  position: absolute;\n  left: 0;\n  right: 0;\n  top: 102px;\n  bottom: 186px;\n  z-index: 6;\n  display: flex;\n  flex-direction: column;\n  align-items: center;\n  justify-content: space-between;\n  gap: 12px;\n  padding: 10px 26px 12px;\n  pointer-events: none;\n  opacity: 0;\n  transition: opacity 0.3s ease;\n}\n.rw-room.is-open .rw-deck {\n  pointer-events: auto;\n  opacity: 1;\n}\n\n.rw-stage-center {\n  flex: 1;\n  width: 100%;\n  max-width: 980px;\n  display: flex;\n  align-items: center;\n  justify-content: center;\n  gap: 54px;\n  min-height: 0;\n  overflow: hidden;\n}\n\n.rw-vinyl-wrap {\n  position: relative;\n  width: 340px;\n  height: 248px;\n  flex: none;\n}\n.rw-disc {\n  position: absolute;\n  left: 8px;\n  top: 10px;\n  width: 228px;\n  height: 228px;\n  border-radius: 50%;\n  opacity: 0;\n  translate: 0 0;\n  transition: translate 0.72s var(--rw-ease), opacity 0.25s;\n  cursor: pointer;\n  background:\n    radial-gradient(circle, #0b0d12 0 4%, var(--rw-lab, #dc2626) 4.4% 26%, #111 26.8% 28.5%, transparent 29%),\n    repeating-radial-gradient(circle, #0d0e11 0 1.4px, #1d1e24 1.6px 2.8px),\n    #111;\n  box-shadow: 0 18px 34px -10px rgba(0, 0, 0, 0.78);\n}\n.rw-disc::after {\n  content: \"\";\n  position: absolute;\n  inset: 0;\n  border-radius: 50%;\n  background: conic-gradient(from 18deg, transparent 0 9%, rgba(255, 255, 255, 0.19) 13%, transparent 19% 50%, rgba(255, 255, 255, 0.13) 56%, transparent 62%);\n}\n.rw-room.is-out:not(.is-empty-track) .rw-disc {\n  opacity: 1;\n  translate: 112px 0;\n}\n.rw-room.is-play .rw-disc {\n  animation: rwSpin 1.9s linear infinite;\n}\n@keyframes rwSpin {\n  from { rotate: 0deg; }\n  to { rotate: 360deg; }\n}\n\n.rw-sleeve {\n  position: relative;\n  width: 248px;\n  height: 248px;\n  transform-origin: 0 0;\n  cursor: pointer;\n  will-change: transform;\n  z-index: 2;\n}\n.rw-sleeve img {\n  width: 100%;\n  height: 100%;\n  object-fit: cover;\n  border-radius: 7px;\n  display: block;\n  box-shadow: 0 28px 54px -18px rgba(0, 0, 0, 0.85);\n  border: 1px solid rgba(255, 255, 255, 0.18);\n  pointer-events: none;\n}\n\n.rw-arm {\n  position: absolute;\n  right: -12px;\n  top: 8px;\n  width: 56px;\n  height: 148px;\n  opacity: 0;\n  transform-origin: 42px 12px;\n  transform: rotate(-10deg);\n  transition: transform 0.8s var(--rw-ease), opacity 0.35s 0.2s;\n  pointer-events: none;\n  z-index: 4;\n}\n.rw-room.is-out:not(.is-empty-track) .rw-arm {\n  opacity: 1;\n}\n.rw-room.is-play .rw-arm {\n  transform: rotate(25deg);\n}\n.rw-arm i {\n  position: absolute;\n  display: block;\n  background: #e2e8f0;\n  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.5);\n}\n.rw-arm-pv {\n  left: 33px;\n  top: 3px;\n  width: 18px;\n  height: 18px;\n  border-radius: 50%;\n}\n.rw-arm-rd {\n  left: 40.5px;\n  top: 12px;\n  width: 3px;\n  height: 112px;\n  border-radius: 2px;\n}\n.rw-arm-hd {\n  left: 35px;\n  top: 118px;\n  width: 14px;\n  height: 22px;\n  border-radius: 2px;\n  background: #ef4444;\n  transform: rotate(14deg);\n}\n\n.rw-info {\n  flex: 1;\n  max-width: 440px;\n  min-width: 0;\n  opacity: 0;\n  transform: translateY(12px);\n  transition: opacity 0.4s ease, transform 0.55s var(--rw-ease);\n}\n.rw-room.is-out .rw-info {\n  opacity: 1;\n  transform: none;\n  transition-delay: 0.1s;\n}\n.rw-info small {\n  display: inline-block;\n  font: 700 0.68rem/1.2 'JetBrains Mono', monospace;\n  letter-spacing: 0.14em;\n  color: var(--rw-accent);\n  text-transform: uppercase;\n}\n.rw-info h1 {\n  margin: 8px 0 8px;\n  font-family: 'Chakra Petch', sans-serif;\n  font-size: clamp(1.7rem, 3.2vw, 2.55rem);\n  font-weight: 700;\n  line-height: 0.98;\n  letter-spacing: -0.01em;\n  text-transform: uppercase;\n}\n.rw-info p {\n  margin: 0;\n  font-size: 0.88rem;\n  color: var(--rw-soft);\n  line-height: 1.45;\n}\n\n.rw-action-row {\n  display: flex;\n  flex-wrap: wrap;\n  gap: 9px;\n  margin-top: 16px;\n}\n.rw-btn-equip {\n  padding: 11px 20px;\n  border-radius: 999px;\n  border: 1px solid #1db954;\n  background: #1db954;\n  color: #090b10;\n  font-family: 'Plus Jakarta Sans', 'Inter', sans-serif;\n  font-size: 0.86rem;\n  font-weight: 800;\n  letter-spacing: 0.01em;\n  cursor: pointer;\n  transition: transform 0.14s, filter 0.14s, background 0.14s;\n}\n.rw-btn-equip:hover {\n  background: #1ed760;\n  transform: scale(1.02);\n}\n.rw-btn-equip.is-active {\n  background: rgba(29, 185, 84, 0.18);\n  border-color: #1db954;\n  color: #4ade80;\n}\n.rw-btn-shuffle {\n  display: inline-flex;\n  align-items: center;\n  gap: 6px;\n  padding: 11px 16px;\n  border-radius: 999px;\n  border: 1px solid rgba(255, 255, 255, 0.22);\n  background: rgba(255, 255, 255, 0.07);\n  color: var(--rw-ink);\n  font-family: 'Plus Jakarta Sans', 'Inter', sans-serif;\n  font-size: 0.83rem;\n  font-weight: 700;\n  cursor: pointer;\n  transition: background 0.16s, border-color 0.16s, color 0.16s;\n}\n.rw-btn-shuffle:hover {\n  background: rgba(255, 255, 255, 0.14);\n}\n.rw-btn-shuffle.is-active {\n  background: rgba(29, 185, 84, 0.18);\n  border-color: #1db954;\n  color: #86efac;\n}\n.rw-btn-lyrics .rw-ico-mic {\n  width: 15px;\n  height: 15px;\n  fill: currentColor;\n  flex: none;\n}\n\n.rw-note-line {\n  margin-top: 10px;\n  font-size: 0.73rem;\n  color: rgba(248, 245, 239, 0.52);\n  line-height: 1.4;\n}\n.rw-error-banner {\n  margin-top: 10px;\n  padding: 8px 11px;\n  border-radius: 7px;\n  background: rgba(185, 28, 28, 0.25);\n  border: 1px solid rgba(248, 113, 113, 0.45);\n  font-size: 0.76rem;\n  color: #fecaca;\n}\n.rw-error-banner a {\n  color: #fde047;\n  font-weight: 700;\n  margin-left: 6px;\n}\n\n/* Spotify-style matte bottom player */\n.rw-player {\n  width: 100%;\n  max-width: 1060px;\n  display: grid;\n  grid-template-columns: minmax(190px, 1fr) minmax(280px, 1.5fr) minmax(170px, 1fr);\n  align-items: center;\n  gap: 16px;\n  padding: 10px 16px;\n  border-radius: 12px;\n  background: rgba(18, 18, 18, 0.96);\n  border: 1px solid rgba(255, 255, 255, 0.08);\n  box-shadow: 0 20px 44px -18px rgba(0, 0, 0, 0.85);\n  backdrop-filter: blur(18px);\n  -webkit-backdrop-filter: blur(18px);\n  opacity: 0;\n  transform: translateY(10px);\n  transition: opacity 0.4s ease, transform 0.55s var(--rw-ease);\n}\n.rw-room.is-out .rw-player {\n  opacity: 1;\n  transform: none;\n  transition-delay: 0.16s;\n}\n.rw-player-left {\n  display: flex;\n  align-items: center;\n  gap: 12px;\n  min-width: 0;\n}\n.rw-player img {\n  width: 48px;\n  height: 48px;\n  border-radius: 6px;\n  object-fit: cover;\n  flex: none;\n  box-shadow: 0 6px 14px rgba(0, 0, 0, 0.45);\n}\n.rw-player-track {\n  min-width: 0;\n  flex: 1;\n}\n.rw-player-track b,\n.rw-player-track span {\n  display: block;\n  white-space: nowrap;\n  overflow: hidden;\n  text-overflow: ellipsis;\n}\n.rw-player-track b {\n  font-size: 0.86rem;\n  font-weight: 700;\n  color: #ffffff;\n}\n.rw-player-track span {\n  font-size: 0.7rem;\n  color: rgba(255, 255, 255, 0.62);\n  margin-top: 2px;\n}\n\n.rw-player-center {\n  display: flex;\n  flex-direction: column;\n  align-items: center;\n  gap: 5px;\n  min-width: 0;\n}\n.rw-player-btns {\n  display: flex;\n  align-items: center;\n  gap: 12px;\n  flex: none;\n}\n.rw-player-btns button {\n  width: 30px;\n  height: 30px;\n  border-radius: 50%;\n  border: none;\n  background: transparent;\n  color: rgba(255, 255, 255, 0.78);\n  display: grid;\n  place-items: center;\n  cursor: pointer;\n  transition: color 0.15s, transform 0.12s, background 0.15s;\n}\n.rw-player-btns button:hover:not(:disabled) {\n  color: #ffffff;\n  transform: scale(1.06);\n}\n.rw-player-btns button:disabled {\n  opacity: 0.35;\n  cursor: not-allowed;\n}\n.rw-player-btns svg {\n  width: 16px;\n  height: 16px;\n  fill: currentColor;\n}\n.rw-player-btns .rw-pp {\n  width: 34px;\n  height: 34px;\n  background: #ffffff;\n  color: #000000;\n}\n.rw-player-btns .rw-pp:hover:not(:disabled) {\n  background: #ffffff;\n  color: #000000;\n  transform: scale(1.07);\n}\n.rw-player-btns .rw-ico-pause { display: none; }\n.rw-room.is-play .rw-ico-play { display: none; }\n.rw-room.is-play .rw-ico-pause { display: block; }\n\n.rw-progress-row {\n  width: 100%;\n  display: flex;\n  align-items: center;\n  gap: 8px;\n}\n.rw-time {\n  font: 500 0.68rem/1 'JetBrains Mono', monospace;\n  font-variant-numeric: tabular-nums;\n  color: rgba(255, 255, 255, 0.62);\n  min-width: 34px;\n  text-align: center;\n}\n\n/* Spotify slim progress / volume sliders */\n#rw-seek,\n#rw-vol {\n  -webkit-appearance: none;\n  appearance: none;\n  height: 4px;\n  border-radius: 999px;\n  background: linear-gradient(\n    to right,\n    #ffffff 0%,\n    #ffffff var(--rw-prog, 0%),\n    rgba(255, 255, 255, 0.24) var(--rw-prog, 0%),\n    rgba(255, 255, 255, 0.24) 100%\n  );\n  cursor: pointer;\n  outline: none;\n}\n#rw-seek {\n  flex: 1;\n  min-width: 90px;\n}\n#rw-vol {\n  width: 78px;\n  --rw-prog: 62%;\n}\n.rw-progress-row:hover #rw-seek,\n.rw-vol-wrap:hover #rw-vol {\n  background: linear-gradient(\n    to right,\n    #1db954 0%,\n    #1db954 var(--rw-prog, 0%),\n    rgba(255, 255, 255, 0.24) var(--rw-prog, 0%),\n    rgba(255, 255, 255, 0.24) 100%\n  );\n}\n#rw-seek::-webkit-slider-thumb,\n#rw-vol::-webkit-slider-thumb {\n  -webkit-appearance: none;\n  appearance: none;\n  width: 12px;\n  height: 12px;\n  border-radius: 50%;\n  background: #ffffff;\n  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.45);\n  opacity: 0;\n  transition: opacity 0.14s, transform 0.14s;\n}\n#rw-seek::-moz-range-thumb,\n#rw-vol::-moz-range-thumb {\n  width: 12px;\n  height: 12px;\n  border: none;\n  border-radius: 50%;\n  background: #ffffff;\n  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.45);\n  opacity: 0;\n  transition: opacity 0.14s, transform 0.14s;\n}\n.rw-progress-row:hover #rw-seek::-webkit-slider-thumb,\n.rw-vol-wrap:hover #rw-vol::-webkit-slider-thumb,\n.rw-progress-row:hover #rw-seek::-moz-range-thumb,\n.rw-vol-wrap:hover #rw-vol::-moz-range-thumb {\n  opacity: 1;\n}\n\n.rw-player-right {\n  display: flex;\n  align-items: center;\n  justify-content: flex-end;\n  gap: 10px;\n}\n.rw-eq {\n  display: flex;\n  align-items: flex-end;\n  gap: 2.5px;\n  height: 14px;\n  flex: none;\n}\n.rw-eq i {\n  width: 2.5px;\n  height: 4px;\n  background: #1db954;\n  border-radius: 2px;\n}\n.rw-room.is-play .rw-eq i {\n  animation: rwEq 0.78s ease-in-out infinite alternate;\n}\n.rw-eq i:nth-child(2) { animation-delay: -0.25s; }\n.rw-eq i:nth-child(3) { animation-delay: -0.52s; }\n.rw-eq i:nth-child(4) { animation-delay: -0.12s; }\n@keyframes rwEq {\n  to { height: 14px; }\n}\n\n.rw-mic-btn {\n  position: relative;\n  width: 30px;\n  height: 30px;\n  border: none;\n  background: transparent;\n  color: rgba(255, 255, 255, 0.7);\n  display: grid;\n  place-items: center;\n  cursor: pointer;\n  border-radius: 50%;\n  transition: color 0.15s;\n}\n.rw-mic-btn svg {\n  width: 17px;\n  height: 17px;\n  fill: currentColor;\n}\n.rw-mic-btn:hover:not(:disabled) {\n  color: #ffffff;\n}\n.rw-mic-btn:disabled {\n  opacity: 0.3;\n  cursor: not-allowed;\n}\n.rw-mic-btn.is-active {\n  color: #1db954;\n}\n.rw-mic-btn.is-active::after {\n  content: '';\n  position: absolute;\n  bottom: 1px;\n  left: 50%;\n  width: 4px;\n  height: 4px;\n  margin-left: -2px;\n  border-radius: 50%;\n  background: #1db954;\n}\n\n.rw-vol-wrap {\n  display: flex;\n  align-items: center;\n  gap: 6px;\n  color: rgba(255, 255, 255, 0.72);\n}\n.rw-ico-vol {\n  width: 16px;\n  height: 16px;\n  fill: currentColor;\n  flex: none;\n}\n.rw-ext-link {\n  display: inline-flex;\n  align-items: center;\n  justify-content: center;\n  width: 28px;\n  height: 28px;\n  border-radius: 50%;\n  border: 1px solid rgba(255, 255, 255, 0.16);\n  color: rgba(255, 255, 255, 0.7);\n  text-decoration: none;\n  font-size: 0.8rem;\n}\n.rw-ext-link:hover {\n  color: #ffffff;\n  border-color: #1db954;\n}\n\n/* Hints */\n.rw-hint {\n  position: relative;\n  z-index: 5;\n  text-align: center;\n  font: 600 0.7rem/1 'JetBrains Mono', monospace;\n  letter-spacing: 0.12em;\n  text-transform: uppercase;\n  color: var(--rw-soft);\n  margin-bottom: 10px;\n  transition: opacity 0.3s;\n}\n.rw-room.is-open .rw-hint {\n  opacity: 0;\n}\n.rw-unlock-hint {\n  position: fixed;\n  top: 72px;\n  left: 50%;\n  transform: translateX(-50%);\n  z-index: 40;\n  padding: 5px 12px;\n  border-radius: 999px;\n  background: rgba(15, 23, 42, 0.9);\n  border: 1px solid rgba(245, 197, 24, 0.45);\n  color: #fde047;\n  font-size: 0.72rem;\n  font-weight: 700;\n  pointer-events: none;\n}\n\n/* Chunky (\"più cicciotti\") Vertical Spines Shelf */\n.rw-shelf-wrap {\n  position: relative;\n  z-index: 10;\n  padding: 0 18px 18px;\n  border-top: 1px solid rgba(255, 255, 255, 0.08);\n  background: linear-gradient(180deg, rgba(16, 19, 28, 0.9) 0%, #090b12 100%);\n  display: flex;\n  justify-content: center;\n  overflow-x: auto;\n}\n.rw-shelf {\n  position: relative;\n  display: flex;\n  align-items: flex-end;\n  justify-content: center;\n  gap: 10px;\n  height: 162px;\n  padding: 10px 10px 8px;\n  min-width: max-content;\n}\n.rw-shelf::after {\n  content: \"\";\n  position: absolute;\n  left: 0;\n  right: 0;\n  bottom: 0;\n  height: 8px;\n  border-radius: 3px;\n  background: linear-gradient(180deg, #334155 0%, #0f172a 100%);\n  box-shadow: 0 -2px 10px rgba(0, 0, 0, 0.55);\n}\n\n.rw-sp {\n  position: relative;\n  flex: none;\n  width: 62px;\n  height: var(--rw-h, 134px);\n  border-radius: 6px 6px 2px 2px;\n  border: 1px solid rgba(255, 255, 255, 0.16);\n  background: linear-gradient(90deg, rgba(255, 255, 255, 0.12) 0%, transparent 16%, transparent 82%, rgba(0, 0, 0, 0.34) 100%), var(--rw-c);\n  color: var(--rw-t);\n  transform-origin: 50% 100%;\n  transform: rotate(var(--rw-r, 0deg));\n  transition: transform 0.36s var(--rw-ease), filter 0.3s, border-color 0.25s, box-shadow 0.25s;\n  cursor: pointer;\n  z-index: 2;\n  box-shadow: 0 8px 18px -6px rgba(0, 0, 0, 0.72), inset 0 2px 0 rgba(255, 255, 255, 0.22);\n}\n.rw-sp.is-empty {\n  border-style: dashed;\n  border-color: rgba(148, 163, 184, 0.28);\n  opacity: 0.72;\n}\n.rw-sp.is-featured {\n  width: 72px;\n  border-color: rgba(248, 113, 113, 0.7);\n  box-shadow: 0 10px 26px -6px rgba(185, 28, 28, 0.55), inset 0 2px 0 rgba(255, 255, 255, 0.34);\n}\n.rw-sp.is-equipped {\n  border-color: var(--rw-accent);\n  box-shadow: 0 0 0 2px rgba(245, 197, 24, 0.45), 0 12px 26px -6px rgba(245, 197, 24, 0.35);\n}\n.rw-sp:hover,\n.rw-sp:focus-visible {\n  transform: rotate(var(--rw-r, 0deg)) translateY(-14px);\n  opacity: 1;\n  outline: none;\n}\n.rw-sp.out {\n  transform: translateY(-28px);\n  filter: brightness(0.7);\n}\n.rw-sp-text {\n  position: absolute;\n  left: 0;\n  right: 0;\n  top: 10px;\n  bottom: 30px;\n  writing-mode: vertical-rl;\n  transform: rotate(180deg);\n  display: flex;\n  align-items: center;\n  justify-content: flex-start;\n  gap: 6px;\n  white-space: nowrap;\n  overflow: hidden;\n  padding: 4px 2px;\n}\n.rw-sp-text strong {\n  font-family: 'Chakra Petch', sans-serif;\n  font-weight: 700;\n  font-size: 0.68rem;\n  letter-spacing: 0.06em;\n  text-transform: uppercase;\n  overflow: hidden;\n  text-overflow: ellipsis;\n}\n.rw-sp-text em {\n  font: 600 0.56rem/1 'JetBrains Mono', monospace;\n  font-style: normal;\n  opacity: 0.72;\n  text-transform: uppercase;\n  flex: none;\n}\n.rw-sp-dot {\n  position: absolute;\n  left: 50%;\n  bottom: 11px;\n  width: 14px;\n  height: 14px;\n  margin-left: -7px;\n  border-radius: 50%;\n  border: 2px solid currentColor;\n  opacity: 0.72;\n}\n.rw-sp-dot::after {\n  content: \"\";\n  position: absolute;\n  inset: 3px;\n  border-radius: 50%;\n  background: currentColor;\n}\n\n/* Tooltip & toast */\n.rw-tip {\n  position: absolute;\n  z-index: 30;\n  padding: 6px 10px;\n  border-radius: 6px;\n  background: #0f172a;\n  border: 1px solid rgba(255, 255, 255, 0.16);\n  color: #f8fafc;\n  font-size: 0.74rem;\n  white-space: nowrap;\n  pointer-events: none;\n  opacity: 0;\n  transform: translate(-50%, -6px);\n  transition: opacity 0.16s;\n}\n.rw-tip b { font-weight: 700; }\n.rw-tip i { font-style: normal; color: var(--rw-accent); margin-left: 7px; font-size: 0.68rem; }\n.rw-tip.on { opacity: 1; }\n\n.rw-toast {\n  position: fixed;\n  top: 72px;\n  left: 50%;\n  transform: translate(-50%, -10px);\n  z-index: 95;\n  padding: 9px 16px;\n  border-radius: 9px;\n  background: rgba(15, 23, 42, 0.96);\n  border: 1px solid rgba(245, 197, 24, 0.55);\n  color: #fef08a;\n  font-size: 0.8rem;\n  font-weight: 700;\n  opacity: 0;\n  pointer-events: none;\n  transition: opacity 0.2s, transform 0.2s;\n}\n.rw-toast.on {\n  opacity: 1;\n  transform: translate(-50%, 0);\n}\n\n/* Spotify-style full-color Lyrics Canvas */\n.rw-room.has-lyrics .rw-stage-center {\n  max-width: 1240px;\n  gap: 28px;\n}\n.rw-room.has-lyrics .rw-vinyl-wrap {\n  transform: scale(0.84);\n  transform-origin: center;\n  margin: -14px -20px;\n}\n.rw-lyrics-panel {\n  flex: 1 1 460px;\n  max-width: 560px;\n  height: 100%;\n  max-height: 100%;\n  min-height: 0;\n  display: flex;\n  flex-direction: column;\n  border-radius: 16px;\n  background: linear-gradient(\n    165deg,\n    color-mix(in srgb, var(--rw-lyrics-bg, #b91c1c) 82%, #111114) 0%,\n    color-mix(in srgb, var(--rw-lyrics-bg, #b91c1c) 46%, #0c0c0e) 58%,\n    #111114 100%\n  );\n  border: 1px solid rgba(255, 255, 255, 0.08);\n  box-shadow: 0 24px 52px -18px rgba(0, 0, 0, 0.82);\n  overflow: hidden;\n  opacity: 0;\n  transform: translateY(10px);\n  transition: opacity 0.3s ease, transform 0.45s var(--rw-ease), background 0.35s ease;\n}\n.rw-room.is-out .rw-lyrics-panel {\n  opacity: 1;\n  transform: none;\n}\n.rw-lyrics-head {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 10px;\n  padding: 12px 16px 10px;\n  background: linear-gradient(180deg, rgba(0, 0, 0, 0.24) 0%, transparent 100%);\n  flex: none;\n}\n.rw-lyrics-head-left {\n  display: flex;\n  align-items: center;\n  min-width: 0;\n}\n.rw-lyrics-badge {\n  font: 700 0.68rem/1 'Plus Jakarta Sans', 'Inter', sans-serif;\n  letter-spacing: 0.04em;\n  color: rgba(255, 255, 255, 0.88);\n  background: rgba(0, 0, 0, 0.28);\n  padding: 5px 10px;\n  border-radius: 999px;\n  white-space: nowrap;\n}\n.rw-lyrics-badge.is-exact {\n  background: rgba(29, 185, 84, 0.26);\n  color: #bbf7d0;\n}\n.rw-lyrics-head-actions {\n  display: flex;\n  align-items: center;\n  gap: 6px;\n  flex: none;\n}\n.rw-lrc-btn {\n  display: inline-flex;\n  align-items: center;\n  padding: 5px 10px;\n  border-radius: 999px;\n  border: 1px solid rgba(255, 255, 255, 0.22);\n  background: rgba(0, 0, 0, 0.26);\n  color: rgba(255, 255, 255, 0.92);\n  font: 700 0.66rem/1 'Plus Jakarta Sans', 'Inter', sans-serif;\n  cursor: pointer;\n  transition: background 0.15s, border-color 0.15s;\n}\n.rw-lrc-btn:hover {\n  background: rgba(255, 255, 255, 0.16);\n  border-color: rgba(255, 255, 255, 0.44);\n}\n.rw-lrc-btn.is-reset {\n  color: #fecaca;\n  border-color: rgba(248, 113, 113, 0.4);\n}\n.rw-lyrics-close {\n  width: 28px;\n  height: 28px;\n  padding: 0;\n  display: grid;\n  place-items: center;\n  line-height: 1;\n  flex: none;\n  border-radius: 50%;\n  border: none;\n  background: rgba(0, 0, 0, 0.3);\n  color: rgba(255, 255, 255, 0.9);\n  font-size: 0.78rem;\n  cursor: pointer;\n  transition: background 0.15s;\n}\n.rw-lyrics-close:hover {\n  background: rgba(0, 0, 0, 0.55);\n}\n\n.rw-lyrics-body {\n  position: relative;\n  flex: 1;\n  min-height: 0;\n  overflow-y: auto;\n  padding: 28px 28px 88px;\n  display: flex;\n  flex-direction: column;\n  gap: 18px;\n  user-select: text;\n  scrollbar-width: thin;\n  scrollbar-color: rgba(255, 255, 255, 0.24) transparent;\n}\n.rw-lyrics-body::-webkit-scrollbar {\n  width: 6px;\n}\n.rw-lyrics-body::-webkit-scrollbar-thumb {\n  background: rgba(255, 255, 255, 0.22);\n  border-radius: 999px;\n}\n\n.rw-sp-line {\n  font-family: 'Plus Jakarta Sans', 'Inter', system-ui, sans-serif;\n  font-size: clamp(1.22rem, 2.0vw, 1.72rem);\n  font-weight: 800;\n  line-height: 1.38;\n  letter-spacing: -0.02em;\n  color: rgba(255, 255, 255, 0.34);\n  cursor: pointer;\n  transform-origin: left center;\n  transition: color 0.18s ease, opacity 0.18s ease, transform 0.22s ease;\n}\n.rw-sp-line.is-past {\n  color: rgba(255, 255, 255, 0.54);\n}\n.rw-sp-line.is-future {\n  color: rgba(255, 255, 255, 0.34);\n}\n.rw-sp-line.is-current {\n  color: rgba(255, 255, 255, 0.44);\n  transform: scale(1.015);\n}\n.rw-sp-line:hover {\n  color: rgba(255, 255, 255, 0.78);\n}\n\n.rw-word {\n  display: inline;\n  cursor: pointer;\n  border-radius: 4px;\n  transition: color 0.12s ease, text-shadow 0.12s ease;\n}\n.rw-word:hover {\n  color: #ffffff !important;\n  text-decoration: underline;\n  text-underline-offset: 4px;\n  text-decoration-thickness: 2px;\n}\n.rw-sp-line.is-current .rw-word.is-sung {\n  color: #ffffff;\n}\n.rw-sp-line.is-current .rw-word.is-active-word {\n  color: #ffffff;\n  text-shadow: 0 0 18px rgba(255, 255, 255, 0.45);\n}\n\n.rw-lyrics-empty {\n  flex: 1;\n  display: flex;\n  flex-direction: column;\n  align-items: center;\n  justify-content: center;\n  text-align: center;\n  padding: 20px 18px;\n  gap: 10px;\n}\n.rw-lyrics-empty-ico {\n  width: 56px;\n  height: 56px;\n  border-radius: 50%;\n  background: rgba(0, 0, 0, 0.28);\n  color: rgba(255, 255, 255, 0.9);\n  display: grid;\n  place-items: center;\n  font-size: 1.55rem;\n}\n.rw-lyrics-empty h3 {\n  margin: 4px 0 0;\n  font-family: 'Plus Jakarta Sans', 'Inter', sans-serif;\n  font-size: 1.25rem;\n  font-weight: 800;\n  color: #ffffff;\n}\n.rw-lyrics-empty p {\n  margin: 0;\n  max-width: 300px;\n  font-size: 0.84rem;\n  line-height: 1.5;\n  color: rgba(255, 255, 255, 0.78);\n}\n.rw-empty-lrc-cta {\n  margin-top: 6px;\n  padding: 10px 20px;\n  border-radius: 999px;\n  border: none;\n  background: #ffffff;\n  color: #090b10;\n  font-family: 'Plus Jakarta Sans', 'Inter', sans-serif;\n  font-size: 0.82rem;\n  font-weight: 800;\n  cursor: pointer;\n  transition: transform 0.14s, background 0.14s;\n}\n.rw-empty-lrc-cta:hover {\n  background: #1db954;\n  transform: scale(1.03);\n}\n\n/* Responsive */\n@media (max-width: 1080px) {\n  .rw-room.has-lyrics .rw-stage-center {\n    flex-direction: column;\n    overflow-y: auto;\n    justify-content: flex-start;\n    padding-bottom: 8px;\n    gap: 12px;\n  }\n  .rw-room.has-lyrics .rw-vinyl-wrap {\n    transform: scale(0.78);\n    margin: -22px 0 -24px;\n  }\n  .rw-lyrics-panel {\n    flex: none;\n    width: 100%;\n    max-width: 600px;\n    height: 250px;\n    max-height: 250px;\n  }\n  .rw-lyrics-body {\n    padding: 18px 20px 64px;\n    gap: 12px;\n  }\n  .rw-sp-line {\n    font-size: 1.18rem;\n  }\n}\n\n@media (max-width: 820px) {\n  .rw-head { padding: 10px 12px; flex-wrap: wrap; }\n  .rw-brand small { display: none; }\n  .rw-deck { top: 106px; bottom: 162px; padding: 8px 14px; }\n  .rw-stage-center { flex-direction: column; gap: 14px; }\n  .rw-vinyl-wrap { width: 220px; height: 156px; }\n  .rw-sleeve { width: 154px; height: 154px; }\n  .rw-disc { width: 144px; height: 144px; top: 5px; left: 4px; }\n  .rw-room.is-out:not(.is-empty-track) .rw-disc { translate: 72px 0; }\n  .rw-arm { display: none; }\n  .rw-info { text-align: center; max-width: 100%; }\n  .rw-action-row { justify-content: center; }\n  .rw-player {\n    grid-template-columns: 1fr;\n    gap: 8px;\n    padding: 10px 12px;\n  }\n  .rw-player-right {\n    justify-content: center;\n  }\n  .rw-vol-wrap { display: none; }\n  .rw-sp { width: 48px; }\n  .rw-sp.is-featured { width: 58px; }\n  .rw-shelf { height: 146px; gap: 7px; }\n}\n";
  document.head.appendChild(style);
})();

// ============================================================================
// Five Nights at Calvanico — Record Wall & Fortnite-Style Lobby Music Manager
// ============================================================================
// Uses direct external streaming (zero heavy audio bundled in repo).
// In the Lobby: plays punchy chorus/highlight snippets with smooth fades.
// In the Record Wall: plays the full track from 0:00 with full seek controls.

const STORAGE_KEY = 'fnac_lobby_music_v1';
const CUSTOM_LRC_KEY = 'fnac_custom_lrc_v1';

// Official lyrics extracted verbatim from FlowMusic for fnac_original (178.84s).
// FlowMusic reports lyrics_timing.status = "not_requested", so timestamps are weighted estimates.
const FNAC_ORIGINAL_SECTIONS = [
  {
    type: 'verse',
    lines: [
      'Cinque notti dentro a Calvanico',
      "Vado da Freddy per la pizza ma qui c'è il panico",
      'Perché in questi corridoi stretti e bui',
      "C'è Gaudieri come Bonnie e sembra proprio lui",
    ],
  },
  {
    type: 'verse',
    lines: [
      'Cinque notti con le scienze intorno',
      'I Lorchi ti fissano a mezzogiorno',
      'Gaudieri promette un bel più sul registro',
      'Ma non lo mette mai questo brutto mostro',
    ],
  },
  {
    type: 'verse',
    lines: [
      'Guarda Russo di scienze che passa',
      'Sembra stralunato con la vista bassa',
      'Perché da zio Benne ha appena mangiato',
      'Eppure Chiodo non ha ancora spiegato',
    ],
  },
  {
    type: 'verse',
    lines: [
      'Mano sulla faccia e dorme Chiodo in cattedra',
      "Chiede a Lorenzo Brancux se sta in quest'algebra",
      'Ma tu sei sempre stato in questa classe qua',
      'Se non capisci niente se ciao ti fa',
    ],
  },
  {
    type: 'chorus',
    lines: [
      'Five nights at Calvanico',
      'Five nights at Calvanico',
      'Five nights at Calvanico',
      'Five nights at Calvanico',
    ],
  },
  {
    type: 'verse',
    lines: [
      'Gaudieri, Bonnie e Blue',
      'Sweetie, Fox e tante più',
      'Girano intorno a Russo e Chiodo come',
      'Pianeti attorno al sole',
    ],
  },
  {
    type: 'verse',
    lines: [
      'Gaudieri, Bonnie e Blue',
      'Sweetie, Fox e tante più',
      "Promette un' annotazione positiva",
      'Ma resta solo un sogno che non arriva',
    ],
  },
  {
    type: 'chorus',
    lines: [
      'Five nights at Calvanico',
      'Five nights at Calvanico',
      'Five nights at Calvanico',
      'Five nights at Calvanico',
    ],
  },
  {
    type: 'verse',
    lines: [
      'Questo è un avvertimento per gli studenti futuri',
      'Con Chiodo che si addormenta contro i muri',
      'A quelli di quarta invece dico piano',
      'Che anche i prof non sanno dove andiamo',
    ],
  },
  {
    type: 'verse',
    lines: [
      'Gaudieri da Calvanico ride sul divano',
      'Ride sul divano',
      'Ride sul divano',
      'Ride sul divano',
      'Ride sul divano',
      'Ride sul divano',
      'Ride sul divano',
    ],
  },
  {
    type: 'chorus',
    lines: [
      'Five nights at Calvanico',
      'Five nights at Calvanico',
      'Five nights at Calvanico',
      'Five nights at Calvanico',
    ],
  },
];

function distributeWords(text, start, end) {
  const rawWords = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (!rawWords.length) return [];
  const dur = Math.max(0.25, end - start);
  const weights = rawWords.map((w) => {
    const cleanLen = w.replace(/[^a-zA-Z0-9À-ÿ]/g, '').length;
    return Math.max(1.2, cleanLen + (/[,.!?]$/.test(w) ? 1.4 : 0));
  });
  const totalW = weights.reduce((a, b) => a + b, 0) || 1;
  let cursor = start;
  return rawWords.map((w, i) => {
    const span = dur * (weights[i] / totalW);
    const t = cursor;
    cursor += span;
    return { w, t, end: cursor };
  });
}

function buildTimedLinesFromSections(sections, startSec = 9, endSec = 171) {
  const items = [];
  sections.forEach((sec, sIdx) => {
    sec.lines.forEach((text, lIdx) => {
      const charWeight = Math.max(14, text.length);
      const weight = sec.type === 'chorus' ? charWeight * 0.92 : charWeight * 1.04;
      const breathAfter = lIdx === sec.lines.length - 1 && sIdx < sections.length - 1 ? 1.35 : 0.18;
      items.push({ text, type: sec.type, weight, breathAfter });
    });
  });
  const totalUnits = items.reduce((sum, it) => sum + it.weight + it.breathAfter * 10, 0) || 1;
  const totalSpan = Math.max(10, endSec - startSec);
  let cursor = startSec;
  return items.map((it) => {
    const lineSpan = totalSpan * (it.weight / totalUnits);
    const gapSpan = totalSpan * ((it.breathAfter * 10) / totalUnits);
    const start = cursor;
    const end = start + lineSpan;
    cursor = end + gapSpan;
    return {
      text: it.text,
      start,
      end,
      sectionType: it.type,
      words: distributeWords(it.text, start, end),
    };
  });
}

const FNAC_ORIGINAL_LYRICS = buildTimedLinesFromSections(FNAC_ORIGINAL_SECTIONS, 9, 171);

function parseTimestamp(minStr, secStr, fracStr = '') {
  const m = Number(minStr) || 0;
  const s = Number(secStr) || 0;
  let frac = 0;
  if (fracStr) {
    const norm = fracStr.length === 1 ? fracStr + '00' : fracStr.length === 2 ? fracStr + '0' : fracStr.slice(0, 3);
    frac = (Number(norm) || 0) / 1000;
  }
  return Math.max(0, m * 60 + s + frac);
}

function parseLrc(rawText) {
  const text = String(rawText || '').replace(/\r/g, '');
  let offsetSec = 0;
  const offsetMatch = text.match(/\[offset:\s*([+-]?\d+)\s*\]/i);
  if (offsetMatch) offsetSec = (Number(offsetMatch[1]) || 0) / 1000;

  const entries = [];
  let hasExactWords = false;

  for (const rawLine of text.split('\n')) {
    const line = rawLine.trim();
    if (!line) continue;
    const tagRe = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
    const times = [];
    let m;
    while ((m = tagRe.exec(line)) !== null) {
      times.push(Math.max(0, parseTimestamp(m[1], m[2], m[3]) + offsetSec));
    }
    if (!times.length) continue;

    const content = line.replace(tagRe, '').trim();
    if (!content) continue;

    // Enhanced LRC word tags: <mm:ss.xx> word
    const wordTagRe = /<(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?>\s*([^<]*)/g;
    const wordMatches = [];
    let wm;
    while ((wm = wordTagRe.exec(content)) !== null) {
      const wt = Math.max(0, parseTimestamp(wm[1], wm[2], wm[3]) + offsetSec);
      const chunk = (wm[4] || '').trim();
      if (chunk) {
        chunk.split(/\s+/).filter(Boolean).forEach((w) => {
          wordMatches.push({ w, t: wt, end: wt + 0.35 });
        });
      }
    }

    if (wordMatches.length) {
      hasExactWords = true;
      const cleanText = wordMatches.map((x) => x.w).join(' ');
      for (let i = 0; i < wordMatches.length - 1; i++) {
        wordMatches[i].end = Math.max(wordMatches[i].t + 0.08, wordMatches[i + 1].t);
      }
      entries.push({
        start: Math.min(times[0], wordMatches[0].t),
        text: cleanText,
        words: wordMatches,
        exactWords: true,
      });
    } else {
      times.forEach((t) => {
        entries.push({
          start: t,
          text: content,
          words: null,
          exactWords: false,
        });
      });
    }
  }

  entries.sort((a, b) => a.start - b.start);
  const lines = entries.map((e, i) => {
    const nextStart = entries[i + 1]?.start;
    const end = nextStart != null && nextStart > e.start
      ? Math.min(e.start + 12, nextStart)
      : e.start + Math.max(2.2, Math.min(6, e.text.length * 0.085));
    const words = e.words
      ? e.words.map((w, wi) => ({
          w: w.w,
          t: w.t,
          end: wi === e.words.length - 1 ? Math.max(w.t + 0.2, end) : w.end,
        }))
      : distributeWords(e.text, e.start, end);
    return { text: e.text, start: e.start, end, words };
  });

  return { lines, isExactWords: hasExactWords };
}

function loadCustomLrcMap() {
  try {
    const raw = localStorage.getItem(CUSTOM_LRC_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveCustomLrcMap(map) {
  try {
    localStorage.setItem(CUSTOM_LRC_KEY, JSON.stringify(map));
  } catch {}
}

export const RECORD_TRACKS = [
  {
    id: 'fnac_original',
    empty: false,
    title: 'Five Nights at Calvanico',
    shortTitle: 'FNC · Sigla',
    subtitle: 'Sigla Originale · Club Groove',
    artist: 'instantShare77',
    year: 2026,
    tag: 'SIGLA ORIGINALE',
    genre: 'Synth-Rock · Club Groove',
    cover: './assets/logo.png',
    audioUrl: 'https://media.flowmusic.app/clips/66165e34-6583-48ea-b57d-3764e756575c.m4a',
    pageUrl: 'https://www.flowmusic.app/song/66165e34-6583-48ea-b57d-3764e756575c',
    color: '#b91c1c',
    labelColor: '#dc2626',
    spineLabel: 'Sigla',
    dark: true,
    // Relative chorus/highlight windows cycled while chilling in the Lobby
    highlights: [
      { startPct: 0.24, durationSec: 26 },
      { startPct: 0.50, durationSec: 28 },
      { startPct: 0.72, durationSec: 24 },
    ],
    lyrics: FNAC_ORIGINAL_LYRICS,
    lyricsSource: 'estimated',
  },
  {
    id: 'fnaf1_original',
    empty: false,
    title: "Five Nights at Freddy's 1",
    shortTitle: 'FNAF 1',
    subtitle: 'File Caricato',
    artist: 'The Living Tombstone',
    year: 2014,
    tag: 'AUDIO CARICATO',
    genre: 'Electronic · Horror Synth',
    cover: './assets/logo.png',
    audioUrl: './assets/aistudio/test_69ce63a5.mp3',
    pageUrl: null,
    trimStartSec: 5,
    color: '#5b21b6',
    labelColor: '#7c3aed',
    spineLabel: 'Base',
    dark: true,
    highlights: [
      { startPct: 0.29, durationSec: 26 },
      { startPct: 0.71, durationSec: 25 },
    ],
    lyrics: null,
    lyricsSource: 'none',
    lyricsEmptyTitle: 'Testo non disponibile',
    lyricsEmptySub: 'Importa un file .lrc (anche con tag parola <mm:ss.xx>) per attivare la sincronizzazione precisa.',
  },
  {
    id: 'fnac_talkbox',
    empty: false,
    title: 'Five Nights (Clean Base + Talk Box Vocal)',
    shortTitle: 'Talk Box',
    subtitle: 'Clean Base + Talk Box Vocal',
    artist: 'instantShare77',
    year: 2026,
    tag: 'TALK BOX VOCAL',
    genre: 'Clean Base · Talk Box Vocal',
    cover: './assets/logo.png',
    audioUrl: 'https://media.flowmusic.app/clips/943ac597-e290-4112-b2d6-17ee9c62450f.m4a',
    pageUrl: 'https://www.flowmusic.app/song/943ac597-e290-4112-b2d6-17ee9c62450f',
    color: '#b45309',
    labelColor: '#f59e0b',
    spineLabel: 'Talk Box',
    dark: true,
    highlights: [
      { startPct: 0.25, durationSec: 26 },
      { startPct: 0.52, durationSec: 26 },
      { startPct: 0.74, durationSec: 24 },
    ],
    lyrics: null,
    lyricsSource: 'none',
    lyricsEmptyTitle: 'Traccia strumentale',
    lyricsEmptySub: 'Secondo i dati di Flow Music questa versione è indicata come [Instrumental].',
  },
  // Empty chunky placeholder slots waiting for future tracks
  ...Array.from({ length: 7 }, (_, idx) => {
    const palette = [
      '#242731',
      '#1e2430',
      '#2a2226',
      '#1f2624',
      '#252231',
      '#272522',
      '#1f222c',
    ];
    return {
      id: `empty_${idx + 1}`,
      empty: true,
      slotNumber: idx + 4,
      title: `Slot ${String(idx + 4).padStart(2, '0')}`,
      shortTitle: 'VUOTO',
      spineLabel: 'Vuoto',
      subtitle: 'In arrivo prossimamente',
      artist: '—',
      year: '—',
      tag: 'VUOTO',
      genre: 'Nessuna traccia assegnata',
      cover: null,
      audioUrl: null,
      pageUrl: null,
      color: palette[idx % palette.length],
      labelColor: '#3f3f46',
      dark: true,
      highlights: [],
    };
  }),
];

const PLAYABLE_TRACKS = RECORD_TRACKS.filter((t) => !t.empty && t.audioUrl);

function loadPrefs() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { mode: 'track', trackId: 'fnac_original', volume: 0.62 };
    const parsed = JSON.parse(raw);
    const mode = ['track', 'shuffle', 'classic', 'off'].includes(parsed?.mode)
      ? parsed.mode
      : 'track';
    const trackExists = PLAYABLE_TRACKS.some((t) => t.id === parsed?.trackId);
    const trackId = trackExists ? parsed.trackId : PLAYABLE_TRACKS[0].id;
    const volume =
      typeof parsed?.volume === 'number' && Number.isFinite(parsed.volume)
        ? Math.max(0.05, Math.min(1, parsed.volume))
        : 0.62;
    return { mode, trackId, volume };
  } catch {
    return { mode: 'track', trackId: 'fnac_original', volume: 0.62 };
  }
}

function savePrefs(prefs) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {}
}

function fmtTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const s = Math.floor(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function makeEmptySleeveDataUrl(slotNumber) {
  const label = String(slotNumber).padStart(2, '0');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">
    <rect width="400" height="400" fill="#181b24"/>
    <rect x="20" y="20" width="360" height="360" rx="14" fill="none" stroke="#475569" stroke-width="3" stroke-dasharray="12 10"/>
    <circle cx="200" cy="182" r="76" fill="none" stroke="#334155" stroke-width="2" stroke-dasharray="6 6"/>
    <circle cx="200" cy="182" r="22" fill="#0f172a" stroke="#475569" stroke-width="2"/>
    <text x="200" y="305" text-anchor="middle" font-family="Plus Jakarta Sans,sans-serif" font-weight="800" font-size="24" letter-spacing="4" fill="#94a3b8">SLOT ${label}</text>
    <text x="200" y="336" text-anchor="middle" font-family="JetBrains Mono,monospace" font-size="13" letter-spacing="2" fill="#64748b">IN ARRIVO</text>
  </svg>`;
  return 'data:image/svg+xml,' + encodeURIComponent(svg);
}

export class RecordWallManager {
  constructor({ onExternalAudioChange, isMutedFn } = {}) {
    this.onExternalAudioChange = typeof onExternalAudioChange === 'function' ? onExternalAudioChange : () => {};
    this.isMutedFn = typeof isMutedFn === 'function' ? isMutedFn : () => false;

    this.prefs = loadPrefs();
    this.isOpen = false;
    this.screen = 'splash';
    this.lobbyVisible = false;
    this.muted = !!this.isMutedFn();

    // Wall UI state
    this.focusIdx = 0;
    this.openIdx = -1;
    this.wallPlaying = false;
    this.wallFreshStart = true;
    this.wallMode = 'full'; // 'full' while user previews in wall
    this.lyricsOpen = false;
    this.activeLyricIdx = -1;
    this.activeWordIdx = -1;
    this.customLrcMap = loadCustomLrcMap();
    this._resolvedLyrics = { lines: [], source: 'none', isExactWords: false };
    this._lyricRafId = 0;
    this._userScrolledUntil = 0;
    this._lyricLineEls = [];
    this._lyricWordEls = [];
    this.drag = null;

    // Lobby highlight playback state
    this.currentLobbyTrackId = this.prefs.trackId;
    this.highlightIdx = 0;
    this.highlightEndAt = 0;
    this.fadeTimer = 0;
    this.highlightCheckTimer = 0;
    this.audioError = false;
    this.needsUnlock = false;
    this.isFadingOutForLobbyJump = false;

    // Single HTML5 audio element for streaming external URL cleanly
    this.audio = new Audio();
    this.audio.preload = 'metadata';
    this.audio.volume = 0;
    this.activeUrl = '';
    this.pendingSeekSec = null;

    // DOM refs
    this.overlay = null;
    this.room = null;
    this.shelf = null;
    this.trackEl = null;
    this.row = null;
    this.sleeve = null;
    this.disc = null;
    this.tip = null;
    this.spines = [];
    this.covers = [];

    this._bindAudioEvents();
    this._bindUnlockGesture();
    this._mountUI();
    this._syncNavButton();
  }

  // -------------------------------------------------------
  // AUDIO ENGINE
  // -------------------------------------------------------
  _bindAudioEvents() {
    this.audio.addEventListener('loadedmetadata', () => {
      this.audioError = false;
      this._updatePlayerUI();
      if (this.pendingSeekSec != null) {
        const target = this._clampSeek(this.pendingSeekSec);
        this.pendingSeekSec = null;
        try {
          this.audio.currentTime = target;
        } catch {}
      }
      if (!this.isOpen && this._shouldPlayLobbyTrack() && !this.audio.paused) {
        this._scheduleNextHighlightWindow();
      }
    });

    this.audio.addEventListener('timeupdate', () => {
      this._updateProgressUI();
      // Lobby highlight mode: fade out and jump to the next chorus snippet
      if (!this.isOpen && this._shouldPlayLobbyTrack() && !this.isFadingOutForLobbyJump) {
        const now = this.audio.currentTime;
        if (this.highlightEndAt > 0 && now >= this.highlightEndAt - 2.0) {
          this._transitionToNextHighlight();
        }
      }
    });

    this.audio.addEventListener('ended', () => {
      if (this.isOpen) {
        this.wallPlaying = false;
        this._stopLyricRaf();
        this.room?.classList.remove('is-play');
        this._updatePlayerUI();
        this._syncNavButton();
      } else if (this._shouldPlayLobbyTrack()) {
        this._transitionToNextHighlight(true);
      }
    });

    this.audio.addEventListener('error', () => {
      this.audioError = true;
      this._updateErrorBanner();
      this.onExternalAudioChange(false);
    });

    this.audio.addEventListener('play', () => {
      this.needsUnlock = false;
      this._updateUnlockHint();
      this._notifyExternalActive();
    });

    this.audio.addEventListener('pause', () => {
      this._notifyExternalActive();
    });
  }

  _bindUnlockGesture() {
    const unlock = () => {
      if (this.needsUnlock && this._shouldPlayLobbyTrack() && !this.isOpen) {
        this._startLobbyHighlight(false);
      }
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
  }

  _getTrimStart(track) {
    return Math.max(0, Number(track?.trimStartSec) || 0);
  }

  _clampSeek(sec, track = null) {
    const minStart = this._getTrimStart(track || RECORD_TRACKS[this.openIdx] || this._getCurrentLobbyTrack());
    const d = this.audio.duration;
    if (!Number.isFinite(d) || d <= 0) return Math.max(minStart, sec);
    return Math.max(minStart, Math.min(Math.max(minStart, d - 1), sec));
  }

  _setVolumeSmooth(target, ms = 600, onDone = null) {
    clearInterval(this.fadeTimer);
    const clampedTarget = Math.max(0, Math.min(1, this.muted ? 0 : target));
    const start = this.audio.volume;
    const delta = clampedTarget - start;
    if (ms <= 20 || Math.abs(delta) < 0.005) {
      this.audio.volume = clampedTarget;
      if (onDone) onDone();
      return;
    }
    const startTs = performance.now();
    this.fadeTimer = setInterval(() => {
      const p = Math.min(1, (performance.now() - startTs) / ms);
      // Smooth ease curve
      const eased = p * (2 - p);
      this.audio.volume = Math.max(0, Math.min(1, start + delta * eased));
      if (p >= 1) {
        clearInterval(this.fadeTimer);
        if (onDone) onDone();
      }
    }, 30);
  }

  _loadTrack(track, startSec = null) {
    if (!track || track.empty || !track.audioUrl) return false;
    this.audioError = false;
    this._updateErrorBanner();
    const needsSrc = this.activeUrl !== track.audioUrl;
    if (needsSrc) {
      this.activeUrl = track.audioUrl;
      this.audio.src = track.audioUrl;
      this.audio.load();
    }
    if (startSec != null) {
      if (this.audio.readyState >= 1 && Number.isFinite(this.audio.duration) && this.audio.duration > 0) {
        try {
          this.audio.currentTime = this._clampSeek(startSec, track);
          this.pendingSeekSec = null;
        } catch {
          this.pendingSeekSec = startSec;
        }
      } else {
        this.pendingSeekSec = startSec;
      }
    }
    return true;
  }

  _getHighlightSegment(track, index) {
    const minStart = this._getTrimStart(track);
    const dur = this.audio.duration;
    if (!Number.isFinite(dur) || dur <= 0) {
      // Fallback before metadata arrives (assume ~2:30 track)
      const list = track.highlights || [];
      if (!list.length) return { start: minStart, end: minStart };
      const seg = list[index % list.length];
      const est = Math.max(minStart, Math.round(150 * seg.startPct));
      return { start: est, end: est + seg.durationSec };
    }
    if (dur - minStart <= 52) {
      return { start: minStart, end: dur };
    }
    const list = track.highlights || [];
    if (!list.length) {
      const s = Math.max(minStart, Math.min(20, dur * 0.2));
      return { start: s, end: Math.min(dur, s + 26) };
    }
    const seg = list[index % list.length];
    const start = Math.max(minStart, Math.min(dur - 14, dur * seg.startPct));
    const end = Math.min(dur - 1, start + seg.durationSec);
    return { start, end };
  }

  _scheduleNextHighlightWindow() {
    const track = this._getCurrentLobbyTrack();
    if (!track) return;
    const seg = this._getHighlightSegment(track, this.highlightIdx);
    this.highlightEndAt = seg.end;
  }

  _getCurrentLobbyTrack() {
    if (this.prefs.mode === 'classic' || this.prefs.mode === 'off') return null;
    if (this.prefs.mode === 'shuffle') {
      return PLAYABLE_TRACKS.find((t) => t.id === this.currentLobbyTrackId) || PLAYABLE_TRACKS[0] || null;
    }
    return PLAYABLE_TRACKS.find((t) => t.id === this.prefs.trackId) || PLAYABLE_TRACKS[0] || null;
  }

  _pickRandomTrack(avoidId = null) {
    if (PLAYABLE_TRACKS.length === 0) return null;
    if (PLAYABLE_TRACKS.length === 1) return PLAYABLE_TRACKS[0];
    const pool = PLAYABLE_TRACKS.filter((t) => t.id !== avoidId);
    return pool[Math.floor(Math.random() * pool.length)];
  }

  _shouldPlayLobbyTrack() {
    return (
      !this.muted &&
      this.lobbyVisible &&
      (this.prefs.mode === 'track' || this.prefs.mode === 'shuffle') &&
      PLAYABLE_TRACKS.length > 0 &&
      !this.audioError
    );
  }

  _notifyExternalActive() {
    const active =
      !this.muted &&
      !this.audioError &&
      ((this.isOpen && this.wallPlaying) ||
        (this.lobbyVisible && (this.prefs.mode === 'track' || this.prefs.mode === 'shuffle' || this.prefs.mode === 'off')));
    this.onExternalAudioChange(active);
  }

  _startLobbyHighlight(pickRandomStart = true) {
    if (this.isOpen) return;
    if (!this._shouldPlayLobbyTrack()) {
      this._fadeOutAndPause(350);
      this._notifyExternalActive();
      return;
    }

    let track = this._getCurrentLobbyTrack();
    if (this.prefs.mode === 'shuffle' && pickRandomStart) {
      track = this._pickRandomTrack(this.currentLobbyTrackId);
      if (track) this.currentLobbyTrackId = track.id;
    }
    if (!track) return;

    if (pickRandomStart && track.highlights?.length) {
      this.highlightIdx = Math.floor(Math.random() * track.highlights.length);
    }

    const seg = this._getHighlightSegment(track, this.highlightIdx);
    this.highlightEndAt = seg.end;
    this.isFadingOutForLobbyJump = false;

    this._loadTrack(track, seg.start);
    this.audio.volume = 0;

    const p = this.audio.play();
    if (p && typeof p.then === 'function') {
      p.then(() => {
        this.needsUnlock = false;
        this._setVolumeSmooth(this.prefs.volume, 1100);
        this._syncNavButton();
        this._notifyExternalActive();
      }).catch(() => {
        this.needsUnlock = true;
        this._updateUnlockHint();
        this._syncNavButton();
        this._notifyExternalActive();
      });
    } else {
      this._setVolumeSmooth(this.prefs.volume, 1100);
      this._syncNavButton();
      this._notifyExternalActive();
    }
  }

  _transitionToNextHighlight(immediate = false) {
    if (this.isOpen || !this._shouldPlayLobbyTrack()) return;
    this.isFadingOutForLobbyJump = true;

    const jump = () => {
      if (this.isOpen || !this._shouldPlayLobbyTrack()) {
        this.isFadingOutForLobbyJump = false;
        return;
      }
      let track = this._getCurrentLobbyTrack();
      if (this.prefs.mode === 'shuffle' && PLAYABLE_TRACKS.length > 1) {
        track = this._pickRandomTrack(this.currentLobbyTrackId);
        if (track) this.currentLobbyTrackId = track.id;
      }
      if (!track) {
        this.isFadingOutForLobbyJump = false;
        return;
      }
      this.highlightIdx = (this.highlightIdx + 1) % Math.max(1, track.highlights?.length || 1);
      const seg = this._getHighlightSegment(track, this.highlightIdx);
      this.highlightEndAt = seg.end;
      this._loadTrack(track, seg.start);
      this.audio.play().catch(() => {});
      this._setVolumeSmooth(this.prefs.volume, 1100);
      this.isFadingOutForLobbyJump = false;
    };

    if (immediate) jump();
    else this._setVolumeSmooth(0, 1400, jump);
  }

  _fadeOutAndPause(ms = 420) {
    clearTimeout(this.highlightCheckTimer);
    if (this.audio.paused) return;
    this._setVolumeSmooth(0, ms, () => {
      if (this.isOpen && this.wallPlaying) return;
      if (!this.isOpen && this._shouldPlayLobbyTrack()) return;
      try {
        this.audio.pause();
      } catch {}
    });
  }

  // -------------------------------------------------------
  // EXTERNAL LIFECYCLE HOOKS (called by main.js)
  // -------------------------------------------------------
  setScreen(screenName, lobbyTab = 'lobby') {
    const prevLobby = this.lobbyVisible;
    this.screen = screenName;
    this.lobbyVisible = screenName === 'lobby' && lobbyTab !== 'garage';

    if (screenName !== 'lobby' && this.isOpen) {
      this.close();
    }

    if (this.lobbyVisible && !prevLobby) {
      if (this._shouldPlayLobbyTrack()) {
        this._startLobbyHighlight(true);
      } else {
        this._fadeOutAndPause(300);
      }
    } else if (!this.lobbyVisible && prevLobby) {
      this._fadeOutAndPause(450);
    }

    this._notifyExternalActive();
    this._syncNavButton();
  }

  setMuted(muted) {
    this.muted = !!muted;
    if (this.muted) {
      this._setVolumeSmooth(0, 180, () => {
        if (this.muted) {
          try {
            this.audio.pause();
          } catch {}
        }
      });
    } else {
      if (this.isOpen && this.wallPlaying) {
        this.audio.play().catch(() => {});
        this._setVolumeSmooth(this.prefs.volume, 300);
      } else if (this.lobbyVisible && this._shouldPlayLobbyTrack()) {
        this._startLobbyHighlight(false);
      }
    }
    this._notifyExternalActive();
    this._syncNavButton();
  }

  handleEscape() {
    if (!this.isOpen) return false;
    if (this.openIdx >= 0) {
      this.closeRecord();
    } else {
      this.close();
    }
    return true;
  }

  // -------------------------------------------------------
  // FORTNITE-STYLE SELECTION MODES
  // -------------------------------------------------------
  selectTrackForLobby(trackId) {
    const track = PLAYABLE_TRACKS.find((t) => t.id === trackId);
    if (!track) return;
    this.prefs.mode = 'track';
    this.prefs.trackId = track.id;
    this.currentLobbyTrackId = track.id;
    savePrefs(this.prefs);
    this._updateSelectionUI();
    this._syncNavButton();
    this._notifyExternalActive();
    this._showWallToast(`♫ Selezionata per la Lobby: ${track.title}`);
  }

  toggleShuffleMode() {
    if (this.prefs.mode === 'shuffle') {
      this.prefs.mode = 'track';
    } else {
      this.prefs.mode = 'shuffle';
      const picked = this._pickRandomTrack(null);
      if (picked) this.currentLobbyTrackId = picked.id;
    }
    savePrefs(this.prefs);
    this._updateSelectionUI();
    this._syncNavButton();
    this._notifyExternalActive();
    this._showWallToast(
      this.prefs.mode === 'shuffle'
        ? '⇄ Riproduzione casuale ATTIVA in Lobby'
        : '♫ Riproduzione casuale disattivata'
    );
  }

  setClassicLobbyMode() {
    this.prefs.mode = this.prefs.mode === 'classic' ? 'track' : 'classic';
    savePrefs(this.prefs);
    this._updateSelectionUI();
    this._syncNavButton();
    this._notifyExternalActive();
    this._showWallToast(
      this.prefs.mode === 'classic'
        ? '♪ Musica Lobby: Synth Classico'
        : '♫ Musica Lobby: Brano selezionato'
    );
  }

  setLobbyMusicOff() {
    this.prefs.mode = this.prefs.mode === 'off' ? 'track' : 'off';
    savePrefs(this.prefs);
    this._updateSelectionUI();
    this._syncNavButton();
    this._notifyExternalActive();
    this._showWallToast(
      this.prefs.mode === 'off' ? '✕ Musica Lobby disattivata' : '♫ Musica Lobby riattivata'
    );
  }

  setVolume(val) {
    this.prefs.volume = Math.max(0.05, Math.min(1, Number(val) || 0.62));
    savePrefs(this.prefs);
    if (!this.muted && !this.audio.paused) {
      this.audio.volume = this.prefs.volume;
    }
  }

  // -------------------------------------------------------
  // WALL OPEN / CLOSE
  // -------------------------------------------------------
  open() {
    if (this.isOpen) return;
    this.isOpen = true;
    this.overlay.style.display = 'flex';
    // Re-trigger entrance animation
    requestAnimationFrame(() => {
      this.overlay.classList.add('is-visible');
      this._centerCarousel(false);
    });
    this._updateSelectionUI();
    this._updatePlayerUI();
    this._updateUnlockHint();
    this._syncNavButton();
    this._notifyExternalActive();
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.overlay.classList.remove('is-visible');
    if (this.wallPlaying) {
      this.wallPlaying = false;
      this.room?.classList.remove('is-play');
    }
    this._stopLyricRaf();
    this.openIdx = -1;
    this._setLyricsOpen(false);
    this.room?.classList.remove('is-open', 'is-out');
    this.spines.forEach((s) => s.classList.remove('out'));
    setTimeout(() => {
      if (!this.isOpen) this.overlay.style.display = 'none';
    }, 240);

    // Return to lobby highlight playback (ritornelli) when leaving the Record Wall
    if (this.lobbyVisible && this._shouldPlayLobbyTrack()) {
      this._startLobbyHighlight(true);
    } else {
      this._fadeOutAndPause(360);
    }
    this._syncNavButton();
    this._notifyExternalActive();
  }

  // -------------------------------------------------------
  // FULL-SONG PREVIEW INSIDE RECORD WALL
  // -------------------------------------------------------
  pullRecord(idx, autoPlay = true) {
    const track = RECORD_TRACKS[idx];
    if (!track) return;
    if (idx === this.openIdx) {
      this.closeRecord();
      return;
    }

    if (this.openIdx >= 0 && this.spines[this.openIdx]) {
      this.spines[this.openIdx].classList.remove('out');
    }

    this.stopWallPlayback();
    this.isFadingOutForLobbyJump = false;
    this.highlightEndAt = 0;
    try {
      clearInterval(this.fadeTimer);
      this.audio.pause();
    } catch {}
    this.wallFreshStart = true;
    this.openIdx = idx;
    this.spines[idx]?.classList.add('out');
    this.tip.classList.remove('on');

    // Fill deck metadata
    const imgSrc = track.empty ? makeEmptySleeveDataUrl(track.slotNumber) : track.cover;
    this._q('#rw-sleeve-img').src = imgSrc;
    this._q('#rw-player-img').src = imgSrc;
    this._q('#rw-info-tag').textContent = track.empty ? 'SLOT VUOTO · PROSSIMAMENTE' : track.tag;
    this._q('#rw-info-title').textContent = track.title;
    this._q('#rw-info-sub').textContent = track.empty
      ? 'Questo disco è pronto per una futura canzone di Five Nights at Calvanico.'
      : `${track.subtitle} · ${track.artist}`;
    this._q('#rw-player-title').textContent = track.title;
    const resolvedLyrics = this._getResolvedLyrics(track);
    this._q('#rw-player-sub').textContent = track.empty
      ? 'Nessun audio caricato'
      : resolvedLyrics.source === 'lrc'
        ? 'Ascolto completo · Sincronizzato LRC'
        : resolvedLyrics.source === 'estimated'
          ? 'Ascolto completo · Testo sincronizzato'
          : track.lyricsEmptyTitle === 'Traccia strumentale'
            ? 'Ascolto completo · Strumentale'
            : 'Ascolto completo';

    const noteLine = this._q('#rw-note-line');
    if (noteLine) {
      noteLine.textContent = track.empty
        ? 'Aggiungeremo qui nuove canzoni nei prossimi aggiornamenti.'
        : resolvedLyrics.lines.length
          ? 'In lobby parte il ritornello · Tocca qualsiasi parola nel testo per saltare al punto.'
          : 'In lobby parte il ritornello a rotazione · Qui puoi ascoltarla tutta dall\'inizio alla fine.';
    }

    this.disc.style.setProperty('--rw-lab', track.labelColor);
    this.room.style.setProperty('--rw-lyrics-bg', track.color || '#1f2937');
    this.room.classList.toggle('is-empty-track', !!track.empty);
    this.room.classList.add('is-open');
    this.room.classList.remove('is-out');
    this._q('#rw-mode-wall').setAttribute('aria-pressed', 'false');
    this._q('#rw-mode-shelf').setAttribute('aria-pressed', 'true');

    const linkBtn = this._q('#rw-ext-link');
    if (linkBtn) {
      if (track.pageUrl) {
        linkBtn.href = track.pageUrl;
        linkBtn.style.display = 'inline-flex';
      } else {
        linkBtn.style.display = 'none';
      }
    }

    this._renderLyricsForTrack(track);
    this._setLyricsOpen(!track.empty && resolvedLyrics.lines.length > 0 && window.innerWidth > 1080);

    this.focusIdx = idx;
    this._centerCarousel(false);
    this._updateSelectionUI();
    this._updatePlayerUI();

    // Animate sleeve rising from its chunky spine slot (adapted from reference record-wall)
    const spineEl = this.spines[idx];
    const hasRM = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (spineEl && !hasRM) {
      const sRect = spineEl.getBoundingClientRect();
      const dRect = this.sleeve.getBoundingClientRect();
      if (dRect.width > 0 && dRect.height > 0) {
        const tx = sRect.left - dRect.left;
        const ty = sRect.top - dRect.top;
        const sx = Math.max(0.18, sRect.width / dRect.width);
        const sy = Math.max(0.28, sRect.height / dRect.height);
        this.sleeve.getAnimations().forEach((a) => a.cancel());
        const anim = this.sleeve.animate(
          [
            { transform: `translate(${tx}px, ${ty}px) scale(${sx}, ${sy})`, filter: 'brightness(0.7)' },
            {
              transform: `translate(${tx * 0.45}px, ${ty * 0.3}px) scale(${Math.max(sx, 0.45)}, ${sy + (1 - sy) * 0.65})`,
              filter: 'brightness(0.92)',
              offset: 0.48,
            },
            { transform: 'none', filter: 'none' },
          ],
          { duration: 640, easing: 'cubic-bezier(.22,.82,.24,1)' }
        );
        anim.finished
          .then(() => {
            if (this.openIdx === idx) {
              this.room.classList.add('is-out');
              if (autoPlay && !track.empty) this.startWallPlayback();
            }
          })
          .catch(() => {});
        return;
      }
    }

    this.room.classList.add('is-out');
    if (autoPlay && !track.empty) this.startWallPlayback();
  }

  closeRecord() {
    if (this.openIdx < 0) return;
    const prevIdx = this.openIdx;
    this.stopWallPlayback();
    this.openIdx = -1;
    this._setLyricsOpen(false);
    this.room.classList.remove('is-out');

    const spineEl = this.spines[prevIdx];
    const hasRM = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (spineEl && !hasRM) {
      const sRect = spineEl.getBoundingClientRect();
      const dRect = this.sleeve.getBoundingClientRect();
      if (dRect.width > 0 && dRect.height > 0) {
        const tx = sRect.left - dRect.left;
        const ty = sRect.top - dRect.top;
        const sx = Math.max(0.18, sRect.width / dRect.width);
        const sy = Math.max(0.28, sRect.height / dRect.height);
        this.sleeve.getAnimations().forEach((a) => a.cancel());
        const anim = this.sleeve.animate(
          [
            { transform: 'none', opacity: 1 },
            { transform: `translate(${tx}px, ${ty}px) scale(${sx}, ${sy})`, opacity: 0.85 },
          ],
          { duration: 380, delay: 90, easing: 'cubic-bezier(.5,0,.3,1)', fill: 'both' }
        );
        anim.finished
          .then(() => {
            anim.cancel();
            if (this.openIdx < 0) {
              this.room.classList.remove('is-open');
              spineEl.classList.remove('out');
            }
          })
          .catch(() => {});
        this._q('#rw-mode-wall').setAttribute('aria-pressed', 'true');
        this._q('#rw-mode-shelf').setAttribute('aria-pressed', 'false');
        return;
      }
    }

    this.room.classList.remove('is-open');
    spineEl?.classList.remove('out');
    this._q('#rw-mode-wall').setAttribute('aria-pressed', 'true');
    this._q('#rw-mode-shelf').setAttribute('aria-pressed', 'false');
  }

  startWallPlayback() {
    const track = RECORD_TRACKS[this.openIdx];
    if (!track || track.empty || !track.audioUrl) return;
    if (this.muted) {
      this._showWallToast('🔇 Audio di gioco disattivato: riattivalo dal menu Option');
      return;
    }

    // Start full song from trimStartSec (e.g. 0:05) or 0:00 the first time a record is opened in the Wall;
    // subsequent pause/resume keeps the user's current playback position.
    const minStart = this._getTrimStart(track);
    const isAtEnd =
      Number.isFinite(this.audio.duration) &&
      this.audio.duration > 0 &&
      this.audio.currentTime >= this.audio.duration - 1.5;
    const beforeTrim = (this.audio.currentTime || 0) < minStart - 0.1;
    const seekStart =
      this.wallFreshStart || this.activeUrl !== track.audioUrl || isAtEnd || beforeTrim
        ? minStart
        : null;
    this.wallFreshStart = false;
    this.isFadingOutForLobbyJump = false;
    this.highlightEndAt = 0;
    this._loadTrack(track, seekStart);

    this.wallPlaying = true;
    this.room.classList.add('is-play');
    this._updatePlayerUI();
    this._startLyricRaf();

    this.audio.play()
      .then(() => {
        this._setVolumeSmooth(this.prefs.volume, 450);
        this._notifyExternalActive();
        this._syncNavButton();
      })
      .catch(() => {
        this.wallPlaying = false;
        this._stopLyricRaf();
        this.room.classList.remove('is-play');
        this._showWallToast(
          track.pageUrl
            ? '⚠️ Impossibile avviare la traccia: prova ad aprire FlowMusic'
            : '⚠️ Impossibile avviare il file audio'
        );
        this._updatePlayerUI();
      });
  }

  stopWallPlayback() {
    if (!this.wallPlaying) return;
    this.wallPlaying = false;
    this._stopLyricRaf();
    this.room?.classList.remove('is-play');
    this._fadeOutAndPause(260);
    this._updatePlayerUI();
    this._syncNavButton();
    this._notifyExternalActive();
  }

  toggleWallPlayback() {
    const track = RECORD_TRACKS[this.openIdx];
    if (!track || track.empty) return;
    if (this.wallPlaying) this.stopWallPlayback();
    else this.startWallPlayback();
  }

  stepRecord(dir) {
    if (this.openIdx < 0) return;
    const next = (this.openIdx + dir + RECORD_TRACKS.length) % RECORD_TRACKS.length;
    this.pullRecord(next, false);
  }

  // -------------------------------------------------------
  // DOM BUILD & EVENTS
  // -------------------------------------------------------
  _q(sel) {
    return this.overlay?.querySelector(sel) || null;
  }

  _mountUI() {
    if (document.getElementById('record-wall-overlay')) {
      this.overlay = document.getElementById('record-wall-overlay');
      return;
    }

    const overlay = document.createElement('div');
    overlay.id = 'record-wall-overlay';
    overlay.className = 'rw-overlay';
    overlay.style.display = 'none';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Muro dei Dischi - Musica Lobby');

    overlay.innerHTML = `
      <div class="rw-room" id="rw-room">
        <div class="rw-bg-glow"></div>

        <!-- Top Bar -->
        <div class="rw-head">
          <div class="rw-brand">
            <img src="./assets/logo.png" alt="FNC" class="rw-brand-logo" />
            <div>
              <strong>MURO DEI DISCHI</strong>
              <small>Musica Lobby · Five Nights at Calvanico</small>
            </div>
          </div>

          <div class="rw-mode-toggle" role="group" aria-label="Vista">
            <button type="button" id="rw-mode-wall" aria-pressed="true">Parete</button>
            <button type="button" id="rw-mode-shelf" aria-pressed="false">Disco</button>
          </div>

          <div class="rw-head-right">
            <button type="button" id="rw-shuffle-top-btn" class="rw-pill-btn" title="Riproduzione casuale in Lobby (come Fortnite)">
              ⇄ Casuale
            </button>
            <button type="button" id="rw-close-btn" class="rw-close-btn">✕ Lobby</button>
          </div>
        </div>

        <!-- Mode Selector Strip (Fortnite-style Lobby Music bar) -->
        <div class="rw-lobby-bar">
          <span class="rw-lobby-bar-label">ATTIVO IN LOBBY:</span>
          <span id="rw-active-label" class="rw-active-label">Five Nights at Calvanico</span>
          <div class="rw-lobby-bar-actions">
            <button type="button" id="rw-classic-btn" class="rw-mini-toggle" title="Usa il synth dark-noir originale">Synth Classico</button>
            <button type="button" id="rw-off-btn" class="rw-mini-toggle" title="Silenzia solo la musica lobby">Off</button>
          </div>
        </div>

        <!-- Cover Row Carousel (Idle Wall) -->
        <div class="rw-row" id="rw-row">
          <div class="rw-track" id="rw-track"></div>
        </div>

        <!-- Pulled Record Deck -->
        <div class="rw-deck" id="rw-deck">
          <div class="rw-stage-center">
            <div class="rw-vinyl-wrap">
              <div class="rw-disc" id="rw-disc" role="button" tabindex="0" aria-label="Riproduci o ferma disco">
                <span></span>
              </div>
              <div class="rw-arm" aria-hidden="true">
                <i class="rw-arm-pv"></i>
                <i class="rw-arm-rd"></i>
                <i class="rw-arm-hd"></i>
              </div>
              <div class="rw-sleeve" id="rw-sleeve" role="button" tabindex="0" aria-label="Rimetti il disco sullo scaffale">
                <img id="rw-sleeve-img" alt="" />
              </div>
            </div>

            <div class="rw-info">
              <small id="rw-info-tag">SIGLA ORIGINALE</small>
              <h1 id="rw-info-title">Five Nights at Calvanico</h1>
              <p id="rw-info-sub">Sigla Originale · Club Groove</p>

              <div class="rw-action-row" id="rw-track-actions">
                <button type="button" id="rw-equip-btn" class="rw-btn-equip">
                  ♫ Seleziona questa canzone
                </button>
                <button type="button" id="rw-shuffle-deck-btn" class="rw-btn-shuffle">
                  ⇄ Riproduzione casuale
                </button>
                <button type="button" id="rw-lyrics-btn" class="rw-btn-shuffle rw-btn-lyrics" style="display:none;">
                  <svg class="rw-ico-mic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5-3a1 1 0 1 0-2 0 3 3 0 0 1-6 0 1 1 0 1 0-2 0 5 5 0 0 0 4 4.9V19H8a1 1 0 1 0 0 2h8a1 1 0 1 0 0-2h-3v-3.1A5 5 0 0 0 17 11z"/></svg>
                  Testo
                </button>
              </div>
              <div id="rw-note-line" class="rw-note-line">
                In lobby parte il ritornello a rotazione · Qui puoi ascoltarla tutta dall'inizio alla fine.
              </div>
              <div id="rw-error-banner" class="rw-error-banner" style="display:none;">
                <span id="rw-error-text">Impossibile caricare la traccia audio.</span>
                <a id="rw-ext-fallback" href="https://www.flowmusic.app/song/66165e34-6583-48ea-b57d-3764e756575c" target="_blank" rel="noopener noreferrer">Apri su FlowMusic ↗</a>
              </div>
            </div>

            <aside class="rw-lyrics-panel" id="rw-lyrics-panel" aria-label="Testo della canzone" style="display:none;">
              <div class="rw-lyrics-head">
                <div class="rw-lyrics-head-left">
                  <span class="rw-lyrics-badge" id="rw-lyrics-badge">Sincronizzazione stimata</span>
                </div>
                <div class="rw-lyrics-head-actions">
                  <button type="button" id="rw-lrc-import-btn" class="rw-lrc-btn" title="Importa file .lrc con timing esatto">Importa .lrc</button>
                  <button type="button" id="rw-lrc-reset-btn" class="rw-lrc-btn is-reset" title="Rimuovi LRC personalizzato" style="display:none;">Reset</button>
                  <button type="button" id="rw-lyrics-close" class="rw-lyrics-close" aria-label="Chiudi testo">✕</button>
                </div>
              </div>
              <input type="file" id="rw-lrc-input" accept=".lrc,.txt" hidden />
              <div class="rw-lyrics-body" id="rw-lyrics-body"></div>
            </aside>
          </div>

          <!-- Spotify-style Bottom Player -->
          <div class="rw-player">
            <div class="rw-player-left">
              <img id="rw-player-img" alt="" />
              <div class="rw-player-track">
                <b id="rw-player-title">Five Nights at Calvanico</b>
                <span id="rw-player-sub">Ascolto completo</span>
              </div>
            </div>
            <div class="rw-player-center">
              <div class="rw-player-btns">
                <button type="button" id="rw-prev-btn" aria-label="Disco precedente" title="Precedente">
                  <svg viewBox="0 0 24 24"><path d="M6 5h2v14H6zM20 5v14L9 12z"/></svg>
                </button>
                <button type="button" class="rw-pp" id="rw-pp-btn" aria-label="Play o Pausa" title="Play / Pausa">
                  <svg class="rw-ico-play" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
                  <svg class="rw-ico-pause" viewBox="0 0 24 24"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>
                </button>
                <button type="button" id="rw-next-btn" aria-label="Disco successivo" title="Successivo">
                  <svg viewBox="0 0 24 24"><path d="M16 5h2v14h-2zM4 5v14l11-7z"/></svg>
                </button>
              </div>
              <div class="rw-progress-row">
                <span id="rw-time-cur" class="rw-time">0:00</span>
                <input type="range" id="rw-seek" min="0" max="100" value="0" step="0.1" aria-label="Posizione brano" />
                <span id="rw-time-dur" class="rw-time">--:--</span>
              </div>
            </div>
            <div class="rw-player-right">
              <span class="rw-eq" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
              <button type="button" id="rw-player-lyrics-btn" class="rw-mic-btn" aria-label="Mostra o nascondi testo" title="Testo">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5-3a1 1 0 1 0-2 0 3 3 0 0 1-6 0 1 1 0 1 0-2 0 5 5 0 0 0 4 4.9V19H8a1 1 0 1 0 0 2h8a1 1 0 1 0 0-2h-3v-3.1A5 5 0 0 0 17 11z"/></svg>
              </button>
              <label class="rw-vol-wrap" title="Volume musica lobby">
                <svg class="rw-ico-vol" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10v4h4l5 5V5L7 10H3zm13.5 2c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"/></svg>
                <input type="range" id="rw-vol" min="5" max="100" value="${Math.round(this.prefs.volume * 100)}" />
              </label>
              <a id="rw-ext-link" class="rw-ext-link" href="#" target="_blank" rel="noopener noreferrer" title="Apri su FlowMusic">↗</a>
            </div>
          </div>
        </div>

        <div class="rw-hint" id="rw-hint">Scegli un disco dallo scaffale per ascoltarlo tutto</div>
        <div class="rw-unlock-hint" id="rw-unlock-hint" style="display:none;">Tocca un punto qualsiasi per avviare la musica lobby</div>

        <!-- Chunky Vertical Spines Shelf -->
        <div class="rw-shelf-wrap">
          <div class="rw-shelf" id="rw-shelf"></div>
        </div>

        <div class="rw-tip" id="rw-tip"></div>
        <div class="rw-toast" id="rw-toast"></div>
      </div>
    `;

    document.body.appendChild(overlay);
    this.overlay = overlay;
    this.room = this._q('#rw-room');
    this.shelf = this._q('#rw-shelf');
    this.trackEl = this._q('#rw-track');
    this.row = this._q('#rw-row');
    this.sleeve = this._q('#rw-sleeve');
    this.disc = this._q('#rw-disc');
    this.tip = this._q('#rw-tip');

    this._buildShelfAndCarousel();
    this._bindUIEvents();
    this._updateSelectionUI();
  }

  _buildShelfAndCarousel() {
    this.shelf.innerHTML = '';
    this.trackEl.innerHTML = '';
    this.spines = [];
    this.covers = [];

    RECORD_TRACKS.forEach((rec, i) => {
      // Chunky vertical spine
      const sp = document.createElement('button');
      sp.type = 'button';
      sp.className = 'rw-sp' + (rec.empty ? ' is-empty' : ' is-featured');
      sp.style.setProperty('--rw-c', rec.color);
      sp.style.setProperty('--rw-t', rec.dark ? '#f8f1e5' : '#18181b');
      const h = rec.empty ? 122 + ((i * 19) % 14) : 148;
      const tilt = rec.empty ? ((i % 3) - 1) * 0.4 : 0;
      sp.style.setProperty('--rw-h', `${h}px`);
      sp.style.setProperty('--rw-r', `${tilt}deg`);
      sp.setAttribute('aria-label', rec.empty ? `${rec.title} - Vuoto` : `${rec.title} - ${rec.subtitle}`);
      sp.innerHTML = `
        <span class="rw-sp-text">
          <strong>${escapeHtml(rec.empty ? rec.title : rec.shortTitle)}</strong>
          <em>${escapeHtml(rec.spineLabel || (rec.empty ? 'Vuoto' : 'Sigla'))}</em>
        </span>
        <i class="rw-sp-dot" aria-hidden="true"></i>
      `;
      sp.addEventListener('click', () => this.pullRecord(i, true));
      sp.addEventListener('pointerenter', () => {
        const r = sp.getBoundingClientRect();
        const rr = this.room.getBoundingClientRect();
        this.tip.innerHTML = rec.empty
          ? `<b>${escapeHtml(rec.title)}</b><i>Vuoto · In arrivo</i>`
          : `<b>${escapeHtml(rec.title)}</b><i>${escapeHtml(rec.subtitle)}</i>`;
        this.tip.style.left = `${r.left + r.width / 2 - rr.left}px`;
        this.tip.style.top = `${r.top - rr.top - 36}px`;
        this.tip.classList.add('on');
      });
      sp.addEventListener('pointerleave', () => this.tip.classList.remove('on'));
      this.shelf.appendChild(sp);
      this.spines.push(sp);

      // Wall cover card
      const cv = document.createElement('div');
      cv.className = 'rw-cv' + (rec.empty ? ' is-empty' : ' is-featured');
      const imgSrc = rec.empty ? makeEmptySleeveDataUrl(rec.slotNumber) : rec.cover;
      cv.innerHTML = `
        <img alt="${escapeHtml(rec.title)}" src="${imgSrc}" draggable="false" />
        ${rec.empty ? '' : '<span class="rw-cv-badge" data-track-badge="' + escapeHtml(rec.id) + '">IN LOBBY</span>'}
        <div class="rw-cap">
          <b>${escapeHtml(rec.empty ? 'Vuoto' : rec.artist)}</b>
          ${escapeHtml(rec.title)}
          <i>${escapeHtml(rec.empty ? 'Prossimamente' : rec.tag)}</i>
        </div>
      `;
      this.trackEl.appendChild(cv);
      this.covers.push(cv);
    });
  }

  _centerCarousel(anim = true) {
    if (!this.row || !this.trackEl) return;
    this.covers.forEach((c, k) => c.classList.toggle('on', k === this.focusIdx));
    this.trackEl.classList.toggle('anim', anim);
    const cardStep = 148; // width + gap
    const w = this.row.clientWidth || window.innerWidth;
    let x = 0;
    for (let k = 0; k < this.focusIdx; k++) x += cardStep;
    x += 26 + 66; // focused margin + half width
    this.trackEl.style.transform = `translate3d(${w / 2 - x}px, 0, 0)`;
  }

  _bindUIEvents() {
    this._q('#rw-close-btn').addEventListener('click', () => this.close());
    this._q('#rw-mode-wall').addEventListener('click', () => this.closeRecord());
    this._q('#rw-mode-shelf').addEventListener('click', () => {
      if (this.openIdx < 0) this.pullRecord(this.focusIdx, false);
    });
    this._q('#rw-shuffle-top-btn').addEventListener('click', () => this.toggleShuffleMode());
    this._q('#rw-classic-btn').addEventListener('click', () => this.setClassicLobbyMode());
    this._q('#rw-off-btn').addEventListener('click', () => this.setLobbyMusicOff());

    this._q('#rw-equip-btn').addEventListener('click', () => {
      const rec = RECORD_TRACKS[this.openIdx];
      if (rec && !rec.empty) this.selectTrackForLobby(rec.id);
    });
    this._q('#rw-shuffle-deck-btn').addEventListener('click', () => this.toggleShuffleMode());
    this._q('#rw-lyrics-btn').addEventListener('click', () => this._setLyricsOpen(!this.lyricsOpen));
    this._q('#rw-player-lyrics-btn')?.addEventListener('click', () => this._setLyricsOpen(!this.lyricsOpen));
    this._q('#rw-lyrics-close').addEventListener('click', () => this._setLyricsOpen(false));

    const lrcInput = this._q('#rw-lrc-input');
    this._q('#rw-lrc-import-btn')?.addEventListener('click', () => lrcInput?.click());
    lrcInput?.addEventListener('change', () => this._handleLrcFileChange(lrcInput));
    this._q('#rw-lrc-reset-btn')?.addEventListener('click', () => this._resetCustomLrc());

    const lyricsBody = this._q('#rw-lyrics-body');
    if (lyricsBody) {
      const pauseAutoScroll = () => {
        this._userScrolledUntil = performance.now() + 4000;
      };
      lyricsBody.addEventListener('wheel', pauseAutoScroll, { passive: true });
      lyricsBody.addEventListener('touchstart', pauseAutoScroll, { passive: true });
      lyricsBody.addEventListener('pointerdown', pauseAutoScroll, { passive: true });
    }

    this.disc.addEventListener('click', () => this.toggleWallPlayback());
    this.sleeve.addEventListener('click', () => this.closeRecord());
    this._q('#rw-pp-btn').addEventListener('click', () => this.toggleWallPlayback());
    this._q('#rw-prev-btn').addEventListener('click', () => this.stepRecord(-1));
    this._q('#rw-next-btn').addEventListener('click', () => this.stepRecord(1));

    const seek = this._q('#rw-seek');
    seek.addEventListener('input', () => {
      const track = RECORD_TRACKS[this.openIdx];
      if (!track || track.empty || !Number.isFinite(this.audio.duration)) return;
      const minStart = this._getTrimStart(track);
      const target = this._clampSeek(minStart + Number(seek.value), track);
      try {
        this.audio.currentTime = target;
      } catch {}
      this._userScrolledUntil = 0;
      this._syncLyricsAtTime(target, true);
      this._updateProgressFill(seek);
    });

    const vol = this._q('#rw-vol');
    vol.addEventListener('input', () => {
      this.setVolume(Number(vol.value) / 100);
      this._updateProgressFill(vol);
    });
    this._updateProgressFill(vol);

    // Carousel drag & click
    this.row.addEventListener('pointerdown', (e) => {
      this.drag = { x: e.clientX, f: this.focusIdx, moved: false };
      try {
        this.row.setPointerCapture(e.pointerId);
      } catch {}
    });
    this.row.addEventListener('pointermove', (e) => {
      if (!this.drag) return;
      const dx = e.clientX - this.drag.x;
      if (Math.abs(dx) > 6) {
        this.drag.moved = true;
        this.row.classList.add('is-drag');
      }
      const next = Math.max(0, Math.min(RECORD_TRACKS.length - 1, this.drag.f - Math.round(dx / 148)));
      if (next !== this.focusIdx) {
        this.focusIdx = next;
        this._centerCarousel(true);
      }
    });
    this.row.addEventListener('pointerup', (e) => {
      this.row.classList.remove('is-drag');
      if (this.drag && !this.drag.moved) {
        const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('.rw-cv');
        if (el) {
          const k = this.covers.indexOf(el);
          if (k >= 0) {
            if (k === this.focusIdx) this.pullRecord(k, true);
            else {
              this.focusIdx = k;
              this._centerCarousel(true);
            }
          }
        }
      }
      this.drag = null;
    });
    this.row.addEventListener(
      'wheel',
      (e) => {
        const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
        if (Math.abs(d) < 10) return;
        e.preventDefault();
        if (this.row._wl) return;
        this.row._wl = setTimeout(() => (this.row._wl = 0), 200);
        this.focusIdx = Math.max(0, Math.min(RECORD_TRACKS.length - 1, this.focusIdx + (d > 0 ? 1 : -1)));
        this._centerCarousel(true);
      },
      { passive: false }
    );

    window.addEventListener('resize', () => {
      if (this.isOpen) this._centerCarousel(false);
    });
    window.addEventListener('keydown', (e) => {
      if (!this.isOpen) return;
      if (e.code === 'Space' && this.openIdx >= 0) {
        e.preventDefault();
        this.toggleWallPlayback();
      } else if (e.code === 'ArrowRight') {
        if (this.openIdx >= 0) this.stepRecord(1);
        else {
          this.focusIdx = Math.min(RECORD_TRACKS.length - 1, this.focusIdx + 1);
          this._centerCarousel(true);
        }
      } else if (e.code === 'ArrowLeft') {
        if (this.openIdx >= 0) this.stepRecord(-1);
        else {
          this.focusIdx = Math.max(0, this.focusIdx - 1);
          this._centerCarousel(true);
        }
      }
    });
  }

  _updateSelectionUI() {
    if (!this.overlay) return;
    const isShuffle = this.prefs.mode === 'shuffle';
    const isClassic = this.prefs.mode === 'classic';
    const isOff = this.prefs.mode === 'off';

    const topShuffle = this._q('#rw-shuffle-top-btn');
    if (topShuffle) topShuffle.classList.toggle('is-active', isShuffle);

    const classicBtn = this._q('#rw-classic-btn');
    if (classicBtn) classicBtn.classList.toggle('is-active', isClassic);

    const offBtn = this._q('#rw-off-btn');
    if (offBtn) offBtn.classList.toggle('is-active', isOff);

    const activeLabel = this._q('#rw-active-label');
    if (activeLabel) {
      if (isOff) activeLabel.textContent = 'Disattivata';
      else if (isClassic) activeLabel.textContent = 'Synth Classico (Originale)';
      else if (isShuffle) activeLabel.textContent = '⇄ Riproduzione casuale';
      else {
        const eq = PLAYABLE_TRACKS.find((t) => t.id === this.prefs.trackId);
        activeLabel.textContent = eq ? eq.title : '—';
      }
    }

    // Highlight equipped badge on carousel covers & spines
    RECORD_TRACKS.forEach((rec, i) => {
      const equipped =
        !rec.empty &&
        ((this.prefs.mode === 'track' && this.prefs.trackId === rec.id) ||
          (this.prefs.mode === 'shuffle' && this.currentLobbyTrackId === rec.id));
      this.spines[i]?.classList.toggle('is-equipped', equipped);
      this.covers[i]?.classList.toggle('is-equipped', equipped);
    });

    // Deck buttons
    const cur = RECORD_TRACKS[this.openIdx];
    const equipBtn = this._q('#rw-equip-btn');
    const deckShuffleBtn = this._q('#rw-shuffle-deck-btn');
    const actionsRow = this._q('#rw-track-actions');
    if (actionsRow) actionsRow.style.display = cur && cur.empty ? 'none' : 'flex';
    if (equipBtn && cur && !cur.empty) {
      const isThisEquipped = this.prefs.mode === 'track' && this.prefs.trackId === cur.id;
      equipBtn.classList.toggle('is-active', isThisEquipped);
      equipBtn.textContent = isThisEquipped
        ? '✓ In uso in Lobby'
        : '♫ Seleziona questa canzone';
    }
    if (deckShuffleBtn) {
      deckShuffleBtn.classList.toggle('is-active', isShuffle);
      deckShuffleBtn.textContent = isShuffle
        ? '✓ Casuale attivo'
        : '⇄ Riproduzione casuale';
    }
  }

  _updatePlayerUI() {
    if (!this.overlay) return;
    const cur = RECORD_TRACKS[this.openIdx];
    const pp = this._q('#rw-pp-btn');
    if (pp) pp.disabled = !cur || cur.empty;
    const seek = this._q('#rw-seek');
    if (seek) seek.disabled = !cur || cur.empty;
    this._updateProgressUI();
    this._updateErrorBanner();
  }

  _updateProgressFill(inputEl) {
    if (!inputEl) return;
    const min = Number(inputEl.min) || 0;
    const max = Number(inputEl.max) || 100;
    const val = Number(inputEl.value) || 0;
    const pct = max > min ? Math.max(0, Math.min(100, ((val - min) / (max - min)) * 100)) : 0;
    inputEl.style.setProperty('--rw-prog', `${pct}%`);
  }

  _updateProgressUI() {
    if (!this.overlay) return;
    const seek = this._q('#rw-seek');
    const curEl = this._q('#rw-time-cur');
    const durEl = this._q('#rw-time-dur');
    const rec = RECORD_TRACKS[this.openIdx];
    if (!rec || rec.empty) {
      if (seek) {
        seek.max = '100';
        seek.value = '0';
        this._updateProgressFill(seek);
      }
      if (curEl) curEl.textContent = '0:00';
      if (durEl) durEl.textContent = '--:--';
      return;
    }
    const minStart = this._getTrimStart(rec);
    const dur = this.audio.duration;
    const rawCur = this.audio.currentTime || 0;
    const dispCur = Math.max(0, rawCur - minStart);
    if (Number.isFinite(dur) && dur > 0) {
      const dispDur = Math.max(0, dur - minStart);
      if (seek) {
        seek.max = String(dispDur.toFixed(1));
        seek.value = String(Math.min(dispDur, dispCur).toFixed(1));
        this._updateProgressFill(seek);
      }
      if (durEl) durEl.textContent = fmtTime(dispDur);
    } else if (durEl) {
      durEl.textContent = '--:--';
    }
    if (curEl) curEl.textContent = fmtTime(dispCur);
    this._syncLyricsAtTime(rawCur, false);
  }

  _getResolvedLyrics(track) {
    if (!track || track.empty) return { lines: [], source: 'none', isExactWords: false };
    const customRaw = this.customLrcMap?.[track.id];
    if (customRaw) {
      const parsed = parseLrc(customRaw);
      if (parsed.lines.length) {
        return { lines: parsed.lines, source: 'lrc', isExactWords: parsed.isExactWords };
      }
    }
    if (Array.isArray(track.lyrics) && track.lyrics.length) {
      return {
        lines: track.lyrics,
        source: track.lyricsSource || 'estimated',
        isExactWords: false,
      };
    }
    return { lines: [], source: 'none', isExactWords: false };
  }

  _handleLrcFileChange(input) {
    const file = input?.files?.[0];
    input.value = '';
    const rec = RECORD_TRACKS[this.openIdx];
    if (!file || !rec || rec.empty) return;
    const reader = new FileReader();
    reader.onload = () => {
      const raw = String(reader.result || '');
      const parsed = parseLrc(raw);
      if (!parsed.lines.length) {
        this._showWallToast('⚠️ Nessun timestamp [mm:ss.xx] valido trovato nel file');
        return;
      }
      this.customLrcMap[rec.id] = raw;
      saveCustomLrcMap(this.customLrcMap);
      this._renderLyricsForTrack(rec);
      this._setLyricsOpen(true);
      this._syncLyricsAtTime(this.audio.currentTime || 0, true);
      this._showWallToast(
        parsed.isExactWords
          ? `✓ Testo LRC parola-per-parola caricato (${parsed.lines.length} righe)`
          : `✓ Testo LRC sincronizzato caricato (${parsed.lines.length} righe)`
      );
    };
    reader.onerror = () => this._showWallToast('⚠️ Impossibile leggere il file .lrc');
    reader.readAsText(file, 'utf-8');
  }

  _resetCustomLrc() {
    const rec = RECORD_TRACKS[this.openIdx];
    if (!rec || !this.customLrcMap?.[rec.id]) return;
    delete this.customLrcMap[rec.id];
    saveCustomLrcMap(this.customLrcMap);
    this._renderLyricsForTrack(rec);
    this._showWallToast('Testo personalizzato rimosso');
  }

  _seekAndPlay(rawTargetSec) {
    const rec = RECORD_TRACKS[this.openIdx];
    if (!rec || rec.empty) return;
    const minStart = this._getTrimStart(rec);
    const target = Math.max(minStart, rawTargetSec);
    this.wallFreshStart = false;
    this._userScrolledUntil = 0;
    this._loadTrack(rec, target);
    if (!this.wallPlaying) {
      this.startWallPlayback();
    } else {
      try {
        this.audio.currentTime = this._clampSeek(target, rec);
      } catch {}
    }
    this._syncLyricsAtTime(target, true);
  }

  _renderLyricsForTrack(track) {
    const btn = this._q('#rw-lyrics-btn');
    const playerMic = this._q('#rw-player-lyrics-btn');
    const body = this._q('#rw-lyrics-body');
    const badge = this._q('#rw-lyrics-badge');
    const resetBtn = this._q('#rw-lrc-reset-btn');
    const playerSub = this._q('#rw-player-sub');
    const isPlayable = Boolean(track && !track.empty);
    const resolved = this._getResolvedLyrics(track);
    this._resolvedLyrics = resolved;
    this.activeLyricIdx = -1;
    this.activeWordIdx = -1;
    this._lyricLineEls = [];
    this._lyricWordEls = [];

    if (btn) btn.style.display = isPlayable ? 'inline-flex' : 'none';
    if (playerMic) playerMic.disabled = !isPlayable;
    if (resetBtn) resetBtn.style.display = this.customLrcMap?.[track?.id] ? 'inline-flex' : 'none';

    if (badge) {
      if (resolved.source === 'lrc') {
        badge.textContent = resolved.isExactWords ? 'Sincronizzato LRC · Parola' : 'Sincronizzato LRC';
        badge.classList.add('is-exact');
      } else if (resolved.source === 'estimated') {
        badge.textContent = 'Sincronizzazione stimata';
        badge.classList.remove('is-exact');
      } else {
        badge.textContent = track?.lyricsEmptyTitle === 'Traccia strumentale' ? 'Strumentale' : 'Nessun testo';
        badge.classList.remove('is-exact');
      }
    }

    if (playerSub && isPlayable) {
      playerSub.textContent =
        resolved.source === 'lrc'
          ? 'Ascolto completo · Sincronizzato LRC'
          : resolved.source === 'estimated'
            ? 'Ascolto completo · Sincronizzazione stimata'
            : track.lyricsEmptyTitle === 'Traccia strumentale'
              ? 'Ascolto completo · Strumentale'
              : 'Ascolto completo';
    }

    if (!body) return;
    body.scrollTop = 0;

    if (!isPlayable || !resolved.lines.length) {
      const title = track?.lyricsEmptyTitle || 'Testo non disponibile';
      const sub = track?.lyricsEmptySub || 'Carica un file .lrc per sincronizzare il testo parola per parola.';
      const isInst = title === 'Traccia strumentale';
      body.innerHTML = `
        <div class="rw-lyrics-empty">
          <div class="rw-lyrics-empty-ico" aria-hidden="true">${isInst ? '♫' : '♪'}</div>
          <h3>${escapeHtml(title)}</h3>
          <p>${escapeHtml(sub)}</p>
          ${isPlayable && !isInst ? '<button type="button" class="rw-empty-lrc-cta" id="rw-empty-lrc-cta">Carica file .lrc</button>' : ''}
        </div>
      `;
      this._q('#rw-empty-lrc-cta')?.addEventListener('click', () => this._q('#rw-lrc-input')?.click());
      return;
    }

    const minStart = this._getTrimStart(track);
    body.innerHTML = resolved.lines
      .map((line, lIdx) => {
        const wordsHtml = (line.words || [])
          .map(
            (wd, wIdx) =>
              `<span class="rw-word" data-li="${lIdx}" data-wi="${wIdx}" data-time="${wd.t.toFixed(3)}" title="Salta a ${fmtTime(Math.max(0, wd.t - minStart))}">${escapeHtml(wd.w)}</span>`
          )
          .join(' ');
        return `<div class="rw-sp-line is-future" data-line-idx="${lIdx}" data-time="${line.start.toFixed(3)}">${wordsHtml}</div>`;
      })
      .join('');

    this._lyricLineEls = Array.from(body.querySelectorAll('.rw-sp-line'));
    this._lyricWordEls = this._lyricLineEls.map((el) => Array.from(el.querySelectorAll('.rw-word')));

    body.onclick = (e) => {
      const wordEl = e.target.closest('.rw-word');
      if (wordEl) {
        const t = Number(wordEl.getAttribute('data-time'));
        if (Number.isFinite(t)) this._seekAndPlay(t);
        return;
      }
      const lineEl = e.target.closest('.rw-sp-line');
      if (lineEl) {
        const t = Number(lineEl.getAttribute('data-time'));
        if (Number.isFinite(t)) this._seekAndPlay(t);
      }
    };

    this._syncLyricsAtTime(this.audio.currentTime || 0, true);
  }

  _setLyricsOpen(open) {
    const rec = RECORD_TRACKS[this.openIdx];
    const isPlayable = Boolean(rec && !rec.empty);
    this.lyricsOpen = Boolean(open && isPlayable);
    const panel = this._q('#rw-lyrics-panel');
    const btn = this._q('#rw-lyrics-btn');
    const playerMic = this._q('#rw-player-lyrics-btn');
    if (panel) panel.style.display = this.lyricsOpen ? 'flex' : 'none';
    if (btn) btn.classList.toggle('is-active', this.lyricsOpen);
    if (playerMic) playerMic.classList.toggle('is-active', this.lyricsOpen);
    this.room?.classList.toggle('has-lyrics', this.lyricsOpen);
    if (this.lyricsOpen) {
      this._userScrolledUntil = 0;
      this._syncLyricsAtTime(this.audio.currentTime || 0, true);
      if (this.wallPlaying) this._startLyricRaf();
    } else {
      this._stopLyricRaf();
    }
  }

  _startLyricRaf() {
    if (this._lyricRafId) return;
    const tick = () => {
      if (!this.isOpen || !this.wallPlaying) {
        this._lyricRafId = 0;
        return;
      }
      const rec = RECORD_TRACKS[this.openIdx];
      if (rec && !rec.empty) {
        const rawCur = this.audio.currentTime || 0;
        const seek = this._q('#rw-seek');
        const dur = this.audio.duration;
        if (seek && Number.isFinite(dur) && dur > 0) {
          const minStart = this._getTrimStart(rec);
          const dispCur = Math.max(0, rawCur - minStart);
          const dispDur = Math.max(0, dur - minStart);
          seek.value = String(Math.min(dispDur, dispCur).toFixed(1));
          this._updateProgressFill(seek);
        }
        if (this.lyricsOpen) {
          this._syncLyricsAtTime(rawCur, false);
        }
      }
      this._lyricRafId = requestAnimationFrame(tick);
    };
    this._lyricRafId = requestAnimationFrame(tick);
  }

  _stopLyricRaf() {
    if (this._lyricRafId) {
      cancelAnimationFrame(this._lyricRafId);
      this._lyricRafId = 0;
    }
  }

  _syncLyricsAtTime(curSec, forceScroll = false) {
    if (!this.lyricsOpen || !this._lyricLineEls.length) return;
    const lines = this._resolvedLyrics?.lines || [];
    if (!lines.length) return;

    let lineIdx = -1;
    for (let i = 0; i < lines.length; i++) {
      if (curSec >= lines[i].start) lineIdx = i;
      else break;
    }

    const lineChanged = lineIdx !== this.activeLyricIdx;
    if (lineChanged) {
      const prevIdx = this.activeLyricIdx;
      this.activeLyricIdx = lineIdx;
      this.activeWordIdx = -1;

      this._lyricLineEls.forEach((el, i) => {
        el.classList.toggle('is-past', lineIdx >= 0 && i < lineIdx);
        el.classList.toggle('is-current', i === lineIdx);
        el.classList.toggle('is-future', i > lineIdx);
        if (i !== lineIdx && (i === prevIdx || forceScroll)) {
          const wEls = this._lyricWordEls[i] || [];
          const pastLine = lineIdx >= 0 && i < lineIdx;
          for (let k = 0; k < wEls.length; k++) {
            wEls[k].classList.toggle('is-sung', pastLine);
            wEls[k].classList.remove('is-active-word');
          }
        }
      });

      if (lineIdx >= 0 && (forceScroll || performance.now() > this._userScrolledUntil)) {
        const body = this._q('#rw-lyrics-body');
        const activeEl = this._lyricLineEls[lineIdx];
        if (body && activeEl) {
          const targetTop = Math.max(0, activeEl.offsetTop - body.clientHeight * 0.38 + activeEl.offsetHeight * 0.5);
          body.scrollTo({ top: targetTop, behavior: forceScroll ? 'auto' : 'smooth' });
        }
      }
    }

    if (lineIdx >= 0) {
      const lineWords = lines[lineIdx].words || [];
      const wEls = this._lyricWordEls[lineIdx] || [];
      let activeWi = -1;
      for (let w = 0; w < lineWords.length; w++) {
        if (curSec >= lineWords[w].t) activeWi = w;
        else break;
      }
      if (lineChanged || activeWi !== this.activeWordIdx) {
        this.activeWordIdx = activeWi;
        for (let w = 0; w < wEls.length; w++) {
          wEls[w].classList.toggle('is-sung', w <= activeWi);
          wEls[w].classList.toggle('is-active-word', w === activeWi);
        }
      }
    }
  }

  _updateErrorBanner() {
    const el = this._q('#rw-error-banner');
    if (!el) return;
    el.style.display = this.audioError ? 'block' : 'none';
    if (!this.audioError) return;
    const cur = RECORD_TRACKS[this.openIdx] || this._getCurrentLobbyTrack();
    const txt = this._q('#rw-error-text');
    const fb = this._q('#rw-ext-fallback');
    if (cur?.pageUrl) {
      if (txt) txt.textContent = 'Impossibile caricare lo stream audio esterno.';
      if (fb) {
        fb.href = cur.pageUrl;
        fb.style.display = 'inline';
      }
    } else {
      if (txt) txt.textContent = 'Impossibile riprodurre questo file audio.';
      if (fb) fb.style.display = 'none';
    }
  }

  _updateUnlockHint() {
    const el = this._q('#rw-unlock-hint');
    if (!el) return;
    el.style.display = this.needsUnlock && !this.isOpen ? 'block' : 'none';
  }

  _showWallToast(text) {
    const el = this._q('#rw-toast');
    if (!el) return;
    el.textContent = text;
    el.classList.add('on');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => el.classList.remove('on'), 2600);
  }

  _syncNavButton() {
    const btn = document.getElementById('open-record-wall-btn');
    if (!btn) return;
    const playingNow =
      !this.muted &&
      !this.audioError &&
      ((this.prefs.mode === 'track' || this.prefs.mode === 'shuffle') &&
        this.lobbyVisible &&
        !this.audio.paused);
    btn.classList.toggle('is-playing', playingNow);
    const label = btn.querySelector('.nav-music-lbl');
    if (label) {
      if (this.prefs.mode === 'off' || this.muted) label.textContent = 'Musica OFF';
      else if (this.prefs.mode === 'shuffle') label.textContent = 'Casuale';
      else if (this.prefs.mode === 'classic') label.textContent = 'Synth';
      else label.textContent = 'Musica';
    }
  }
}
