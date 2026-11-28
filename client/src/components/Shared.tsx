import { useEffect, useState, type ReactNode } from 'react'
 import { en } from '../i18n/en'

export function Shell({ children, showNav = true }: { children: ReactNode; showNav?: boolean }) {
 return <main className="min-h-screen"><header className="topbar"><a href="/" className="brand-mark" aria-label="AI Exchange home">✳</a><div><b>AI Exchange 2026</b><span>FAST FORWARD · Quiz & Digital Bingo</span></div>{showNav && <nav><a href="/">Join</a><a href="/play">Player</a><a href="/screen">Event screen</a><a href="/host">Host</a></nav>}</header>{children}</main>
 }

/**
 * Route-aware header for the public Join page: brand only, NO navigation links.
 * Staff reach the Host page and Shared Screen directly via their URLs (their own
 * routes keep their own authorization checks); players land on /play after a
 * successful join or resume.
 */
 export function PublicJoinHeader() {
 return <header className="topbar public-header"><a href="/" className="brand-mark" aria-label="AI Exchange home">✳</a><div><b>AI Exchange 2026</b><span>FAST FORWARD · Quiz & Digital Bingo</span></div></header>
 }

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) { return <section className={`card ${className}`}>{children}</section> }

export function Pill({ children, tone = 'blue' }: { children: ReactNode; tone?: string }) { return <span className={`pill ${tone}`}>{children}</span> }

export interface ButtonProps {
 children: ReactNode
 onClick?: () => void
 disabled?: boolean
 variant?: 'primary' | 'outline' | 'ghost' | 'danger' | 'gold'
 type?: 'button' | 'submit'
 loading?: boolean
 loadingLabel?: string
 title?: string
 }

/**
 * Standard action button. While `loading` is true it renders a spinner plus
 * the loading label (default: original label + “…”), stays disabled, and keeps
 * its width so the layout does not shift. Rapid clicks are ignored while loading.
 */
 export function Button({ children, onClick, disabled = false, variant = 'primary', type = 'button', loading = false, loadingLabel, title }: ButtonProps) {
 const busy = loading || disabled
 const label = loading ? (loadingLabel ?? (typeof children === 'string' ? `${children}…` : 'Working…')) : children
 return <button type={type} className={`button ${variant} ${loading ? 'is-loading' : ''}`} onClick={busy ? undefined : onClick} disabled={busy} aria-busy={loading || undefined} title={title}>{loading && <span className="button-spinner" aria-hidden="true"/>}<span>{label}</span></button>
 }

export function Empty({ title, detail }: { title: string; detail?: string }) { return <div className="empty"><div className="empty-icon">✦</div><h2>{title}</h2>{detail && <p>{detail}</p>}</div> }

/** Small connection indicator used on Player/Host/Screen pages. */
 export function ConnectionStatus({ connected }: { connected: boolean }) {
 return <span className={`connection ${connected ? 'on' : ''}`}>● {connected ? en.connected : en.disconnected}</span>
 }

export interface ConfirmState { title: string; body: string; confirmLabel: string; danger?: boolean; onConfirm: () => void }

/**
 * Confirmation dialog for destructive host actions (reset, end event, remove
 * simulated players). Returns null when `state` is null. Closes on cancel or
 * Escape; the confirm button performs exactly one action.
 */
 export function ConfirmDialog({ state, onClose }: { state: ConfirmState | null; onClose: () => void }) {
 const [closing, setClosing] = useState(false)
 useEffect(() => {
 if (!state) return
 const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
 window.addEventListener('keydown', onKey)
 return () => window.removeEventListener('keydown', onKey)
 }, [state, onClose])
 if (!state) return null
 const confirm = () => { setClosing(true); state.onConfirm() }
 return <div className="confirm-backdrop" role="presentation" onClick={() => !closing && onClose()}><div className="confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" onClick={e => e.stopPropagation()}><div className="confirm-icon">{state.danger ? '⚠' : '✦'}</div><h3 id="confirm-title">{state.title}</h3><p>{state.body}</p><div className="confirm-actions"><Button variant="ghost" onClick={() => !closing && onClose()}>Cancel</Button><Button variant={state.danger ? 'danger' : 'primary'} onClick={confirm} loading={closing} title="This action runs exactly once">{state.confirmLabel}</Button></div></div></div>
 }

/** Lightweight “How to Play” modal with the five-step flow and award rules. */
 export function HowToPlay({ open, onClose }: { open: boolean; onClose: () => void }) {
 useEffect(() => {
 if (!open) return
 const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
 window.addEventListener('keydown', onKey)
 return () => window.removeEventListener('keydown', onKey)
 }, [open, onClose])
 if (!open) return null
 const steps = [
 { n: '1', title: 'Join', body: 'Enter your name and employee ID to receive a unique Digital Bingo board.' },
 { n: '2', title: 'Listen', body: 'Listen to each AI Exchange presentation. Quiz questions appear after each presentation.' },
 { n: '3', title: 'Answer', body: 'Answer correctly and quickly to earn more Quiz points and build a streak.' },
 { n: '4', title: 'Complete Bingo', body: 'Correct answers mark matching cells. Wrong or unanswered questions lock those cells.' },
 { n: '5', title: 'Win', body: 'Compete for Quiz Champion, First Bingo, and Bingo Master.' },
 ]
 return <div className="confirm-backdrop howto-backdrop" role="presentation" onClick={onClose}><div className="howto-dialog" role="dialog" aria-modal="true" aria-labelledby="howto-title" onClick={e => e.stopPropagation()}><div className="howto-head"><div><div className="eyebrow">GAME FLOW</div><h3 id="howto-title">How to play</h3></div><button className="howto-close" onClick={onClose} aria-label="Close help">×</button></div><ol className="howto-steps">{steps.map(s => <li key={s.n}><span className="howto-step-no">{s.n}</span><div><b>{s.title}</b><p>{s.body}</p></div></li>)}</ol><div className="howto-awards"><div className="eyebrow">AWARDS</div><p><b>Quiz Champion</b> — highest final score. <b>First Bingo</b> — first completed Bingo line. <b>Bingo Master</b> — most completed Bingo lines.</p></div><Button onClick={onClose} variant="primary">Got it</Button></div></div>
 }
