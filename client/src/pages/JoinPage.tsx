import { useRef, useState } from 'react'
 import { socket, emitWithAck } from '../services/socket'
 import { Button, Card, PublicJoinHeader, HowToPlay } from '../components/Shared'
 import { AvatarGlyph } from '../components/Avatar'
 import { AVATARS, DEFAULT_AVATAR_ID } from '../data/avatars'
 import { en } from '../i18n/en'
 import { TOKEN_KEY } from '../hooks/useGame'

/**
 * Flexible participant ID rules (mirrored server-side):
 * trimmed, 1–64 characters of letters/numbers with . _ - and spaces,
 * leading zeroes preserved (always handled as text, never a number).
 */
 const ID_MAX_LENGTH = 64
 const ID_PATTERN = /^[\p{L}\p{N}][\p{L}\p{N} ._\-]*$/u
 const isValidId = (id: string) => Boolean(id) && id.length <= ID_MAX_LENGTH && ID_PATTERN.test(id)
 const PIN_PATTERN = /^\d{1,6}$/

const AVATAR_MAX_BYTES = 200 * 1024

/**
 * Crop to the center square and resize to ~256px on a canvas, returning a
 * JPEG data URL. Only safe image formats render in a browser Image element;
 * the server re-validates MIME + magic bytes + size (the browser type is not
 * trusted).
 */
 const processAvatarFile = (file: File): Promise<string> => new Promise((resolve, reject) => {
 const reader = new FileReader()
 reader.onerror = () => reject(new Error(en.joinMessages.avatarFailed))
 reader.onload = () => {
 const img = new Image()
 img.onerror = () => reject(new Error(en.joinMessages.avatarFailed))
 img.onload = () => {
 try {
 const size = 256
 const canvas = document.createElement('canvas')
 canvas.width = size; canvas.height = size
 const ctx = canvas.getContext('2d')
 if (!ctx) return reject(new Error(en.joinMessages.avatarFailed))
 const side = Math.min(img.width, img.height)
 const sx = (img.width - side) / 2
 const sy = (img.height - side) / 2
 ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size)
 let quality = 0.85
 const encode = () => {
 canvas.toBlob(blob => {
 if (!blob) return reject(new Error(en.joinMessages.avatarFailed))
 if (blob.size > AVATAR_MAX_BYTES && quality > 0.4) { quality -= 0.15; return encode() }
 if (blob.size > AVATAR_MAX_BYTES) return reject(new Error(en.joinMessages.avatarTooBig))
 const fr = new FileReader()
 fr.onload = () => resolve(String(fr.result).split(',')[1])
 fr.onerror = () => reject(new Error(en.joinMessages.avatarFailed))
 fr.readAsDataURL(blob)
 }, 'image/jpeg', quality)
 }
 encode()
 } catch { reject(new Error(en.joinMessages.avatarFailed)) }
 }
 img.src = String(reader.result)
 }
 reader.readAsDataURL(file)
 })

export function JoinPage() {
 const [name, setName] = useState('')
 const [employeeId, setEmployeeId] = useState('')
 const [pin, setPin] = useState('')
 const [error, setError] = useState('')
 const [info, setInfo] = useState('')
 const [busy, setBusy] = useState<'join' | 'demo' | 'continue' | null>(null)
 const [showHelp, setShowHelp] = useState(false)
 const [avatar, setAvatar] = useState<string>(DEFAULT_AVATAR_ID)
 const [customAvatar, setCustomAvatar] = useState<{ data: string; mime: string } | null>(null)
 const [avatarBusy, setAvatarBusy] = useState(false)
 const fileRef = useRef<HTMLInputElement>(null)
 const hasSession = Boolean(localStorage.getItem(TOKEN_KEY))

 /** Store the token and move the player to the Player page. */
 const finishJoin = (result: { token: string; participant: { id: string } }) => {
 localStorage.setItem(TOKEN_KEY, result.token)
 localStorage.setItem('ai-exchange-player-id', result.participant.id)
 window.location.href = '/play'
 }

 const join = (demo = false) => {
 if (busy || avatarBusy) return
 const id = employeeId.trim().slice(0, ID_MAX_LENGTH)
 const cleanPin = pin.trim()
 if (!demo) {
 if (!id) { setError(en.joinMessages.joinNeedId); return }
 if (!isValidId(id)) { setError(en.joinMessages.invalidId); return }
 if (!PIN_PATTERN.test(cleanPin)) { setError('Please enter a numeric PIN (1–6 digits) so you can log back in later.'); return }
 }
 setError(''); setInfo('')
 setBusy(demo ? 'demo' : 'join')
 const randomTag = () => (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function' ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10))
 const randomPin = () => String(Math.floor(100000 + Math.random() * 900000))
 const payload: Record<string, unknown> = demo
 ? { name: `Guest ${Math.floor(100 + Math.random() * 900)}`, employeeId: `GUEST-${randomTag()}`, pin: randomPin() }
 : { name: name.trim(), employeeId: id, pin: cleanPin }
 if (customAvatar) { payload.avatarData = customAvatar.data; payload.avatarMime = customAvatar.mime }
 else { payload.avatar = avatar }
 void emitWithAck<{ status: string; token: string; participant: { id: string } }>('participant:join', payload).then(result => {
 setBusy(null)
 if (!result.ok) { setError(result.error); return }
 const payload = result.result
 if (!payload || !payload.token || !payload.participant) { setError('Could not join. Please try again.'); return }
 // Resuming an existing ID is not an error — show a friendly notice before redirecting.
 if (payload.status !== 'PLAYER_CREATED') setInfo(en.joinMessages.alreadyJoined)
 finishJoin({ token: payload.token, participant: payload.participant })
 })
 }

 const onAvatarFile = async (file: File | undefined) => {
 if (!file || avatarBusy) return
 setAvatarBusy(true); setError('')
 try {
 const data = await processAvatarFile(file)
 setCustomAvatar({ data, mime: 'image/jpeg' })
 } catch (e) {
 setError(e instanceof Error ? e.message : en.joinMessages.avatarFailed)
 } finally { setAvatarBusy(false); if (fileRef.current) fileRef.current.value = '' }
 }

 /** Re-verify the stored session token, then continue to the Player page. */
 const continueSession = () => {
 if (busy) return
 setBusy('continue')
 const token = localStorage.getItem(TOKEN_KEY)
 if (!token) { setBusy(null); return }
 socket.emit('participant:reconnect', token, (result: any) => {
 setBusy(null)
 if (result?.ok) { localStorage.setItem('ai-exchange-player-id', result.participant.id); window.location.href = '/play' }
 else {
 localStorage.removeItem(TOKEN_KEY); localStorage.removeItem('ai-exchange-player-id')
 setError('Your previous session is no longer available. Join again with your ID.')
 }
 })
 }

 return <><PublicJoinHeader/><main className="join-main">
 <section className="join-hero" aria-label="Event banner">
 <img src="/ai-exchange-2026-banner.png" alt="AI Exchange 2026 Fast Forward event banner" className="join-hero__banner" width={1774} height={887} loading="eager"/>
 <div className="join-hero__fade" aria-hidden="true"/>
 </section>

 <section className="join-content">
 <div className="join-copy">
 <div className="eyebrow join-eyebrow"><span className="live-dot"/> {en.event} · {en.slogan}</div>
 <p className="join-lead">Join the {en.game} session. Onsite and online, one shared game — listen to each presentation, answer the quiz after it, and complete your personal Digital Bingo board.</p>
 <div className="fast-strip" aria-label="FAST framework">
 {en.fast.map(f => <div key={f.letter} className="fast-item"><span className="fast-letter">{f.letter}</span><span className="fast-label">{f.label}</span></div>)}
 </div>
 <div className="join-metrics"><div><b>24</b><span>quick questions</span></div><div><b>4×4</b><span>your bingo board</span></div><div><b>3</b><span>awards to win</span></div></div>
 </div>

 <aside className="join-side">
 <Card className="join-card">
 <div className="form-icon">✦</div>
 <div className="eyebrow">YOUR EVENT STARTS HERE</div>
 <h2>Join the game</h2>
 <p className="muted">Enter your ID and pick an avatar to get your personal Bingo board.</p>
 <form onSubmit={e => { e.preventDefault(); join() }}>
 <label>{en.name} <small className="muted">(optional)</small><input value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Alex Morgan" maxLength={64} autoComplete="name" aria-label={en.name}/></label>
 <label>{en.id}<input value={employeeId} onChange={e => setEmployeeId(e.target.value)} placeholder={en.idPlaceholder} required maxLength={ID_MAX_LENGTH} autoComplete="off" spellCheck={false} aria-label={en.id} aria-describedby={error ? 'id-error' : undefined}/></label>
 <label>Personal PIN (1–6 digits)<input type="password" value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="e.g. 123456" required inputMode="numeric" pattern="[0-9]*" maxLength={6} autoComplete="off" aria-label="Personal PIN (1–6 digits)"/><small className="muted">Remember this PIN to log back in with the same ID.</small></label>
 <div className="avatar-pick">
 <span className="muted">{en.avatar}</span>
 <div className="avatar-grid" role="radiogroup" aria-label={en.avatar}>
 {AVATARS.map(a => <button type="button" key={a.id} role="radio" aria-checked={!customAvatar && avatar === a.id} className={`avatar-choice ${!customAvatar && avatar === a.id ? 'selected' : ''}`} onClick={() => { setAvatar(a.id); setCustomAvatar(null) }} disabled={Boolean(customAvatar)} title={a.label}><AvatarGlyph option={a} size={34}/></button>)}
 <label className={`avatar-choice avatar-upload ${customAvatar ? 'selected' : ''}`} title={en.avatarUpload}>
 {customAvatar
 ? <img src={`data:${customAvatar.mime};base64,${customAvatar.data}`} alt="" className="avatar-upload-preview" width={34} height={34}/>
 : <span className="avatar-upload-icon">📷</span>}
 <input type="file" accept="image/jpeg,image/png,image/webp" capture="user" hidden ref={fileRef} onChange={e => void onAvatarFile(e.target.files?.[0])} aria-label={en.avatarUpload}/>
 </label>
 </div>
 {customAvatar && <small className="avatar-privacy">{en.avatarPrivacy}</small>}
 </div>
 {error && <div className="error-note" id="id-error" role="alert">{error}</div>}
 {info && <div className="info-note" role="status">{info}</div>}
 <Button type="submit" loading={busy === 'join'} loadingLabel="Joining…">{en.join} <span>→</span></Button>
 </form>
 <div className="form-divider"><span/>or try the demo<span/></div>
 <Button variant="outline" onClick={() => join(true)} loading={busy === 'demo'} loadingLabel="Joining…">✦ &nbsp; {en.joinDemo}</Button>
 <small>Local demo only · no company account required</small>
 </Card>

 <Card className="join-side-card">
 <div className="eyebrow">HOW IT WORKS</div>
 <ul className="howto-mini">
 <li>Listen to each presentation</li>
 <li>Answer the Quiz after each segment</li>
 <li>Complete your Digital Bingo board</li>
 <li>Compete for the three awards</li>
 </ul>
 <Button variant="ghost" onClick={() => setShowHelp(true)}>How to play →</Button>
 </Card>

 <Card className="join-side-card">
 <div className="eyebrow">ALREADY JOINED?</div>
 <p className="muted">If you joined from this device before, continue with your saved session.</p>
 <Button variant={hasSession ? 'primary' : 'outline'} disabled={!hasSession} onClick={continueSession} loading={busy === 'continue'} loadingLabel="Restoring…">Continue as previous player →</Button>
 </Card>
 </aside>
 </section>
 <HowToPlay open={showHelp} onClose={() => setShowHelp(false)}/>
 </main></>
 }
