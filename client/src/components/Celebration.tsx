import { useEffect, useMemo, useRef, useState } from 'react'

/**
 * Lightweight DOM confetti celebration for a correct answer (and reused for
 * Bingo moments). Runs for ~2.2 seconds, then removes itself completely
 * (no timers left, no DOM nodes). Pure CSS transforms/opacity — no
 * dependencies — and fully disabled under prefers-reduced-motion.
 *
 * It is decorative: pointer-events: none, so it never blocks answering,
 * navigation, or host controls.
 */
 const DURATION_MS = 2200
 const PARTICLES = 26

interface Piece { left: number; delay: number; duration: number; size: number; color: string; drift: number; spin: number }

const COLORS = ['#63ff32', '#8cff43', '#ffffff', '#ffc857', '#3b5bd6', '#1f9e8e']

export function Celebration({ trigger, label }: { trigger: number; label?: string }) {
 // `trigger` is a monotonically increasing counter; 0 = never fired.
 const [visible, setVisible] = useState(false)
 const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
 const lastTrigger = useRef(0)

 const pieces = useMemo<Piece[]>(() => Array.from({ length: PARTICLES }, () => ({
 left: 8 + Math.random() * 84,
 delay: Math.random() * 0.35,
 duration: 1.4 + Math.random() * 0.8,
 size: 7 + Math.random() * 7,
 color: COLORS[Math.floor(Math.random() * COLORS.length)],
 drift: (Math.random() - 0.5) * 120,
 spin: 240 + Math.random() * 480,
 })), [visible])

 useEffect(() => {
 if (!trigger || trigger === lastTrigger.current) return
 lastTrigger.current = trigger
 const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches
 if (reduced) return // no celebration under reduced motion
 setVisible(true)
 if (timer.current) clearTimeout(timer.current)
 timer.current = setTimeout(() => setVisible(false), DURATION_MS + 400)
 return () => { if (timer.current) clearTimeout(timer.current) }
 }, [trigger])

 if (!visible) return null
 return (
 <div className="celebration" aria-hidden="true">
 {pieces.map((p, i) => (
 <span key={i} className="confetti-piece" style={{
 left: `${p.left}%`,
 width: p.size,
 height: p.size * 0.6,
 background: p.color,
 animationDuration: `${p.duration}s`,
 animationDelay: `${p.delay}s`,
 ['--drift' as string]: `${p.drift}px`,
 ['--spin' as string]: `${p.spin}deg`,
 }}/>
 ))}
 {label && <div className="celebration-label">{label}</div>}
 </div>
 )
 }
