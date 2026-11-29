import { useEffect, useRef, useState } from 'react'
 import { Shell, Card, Pill, Button, ConfirmDialog, type ConfirmState } from '../components/Shared'
 import { useGame } from '../hooks/useGame'
 import { socket, emitWithAck } from '../services/socket'
 import { Leaderboard } from './PlayerPage'
 import { HOST_ACTIONS, type HostAction, type Presenter, type Question } from '../types/game'
 import { en } from '../i18n/en'

/** Actions that need a payload (id + data) instead of the plain hostAction convention. */
 const CONTENT_EVENTS: Record<string, string> = {
 presenterCreate: 'host:presenter-create', presenterUpdate: 'host:presenter-update', presenterDelete: 'host:presenter-delete',
 questionCreate: 'host:question-create', questionUpdate: 'host:question-update', questionDelete: 'host:question-delete',
 questionMove: 'host:question-move',
 }

export function HostPage() {
 const { snapshot, message } = useGame()
 const [pin, setPin] = useState('')
 const [authed, setAuthed] = useState(sessionStorage.getItem('host-auth') === 'yes')
 const [accuracy, setAccuracy] = useState(60); const [minSeconds, setMinSeconds] = useState(2); const [maxSeconds, setMaxSeconds] = useState(18)
 const [toast, setToast] = useState(''); const [toastKind, setToastKind] = useState<'ok' | 'err'>('ok')
 const [busy, setBusy] = useState<HostAction | null>(null)
 const [confirm, setConfirm] = useState<ConfirmState | null>(null)
 const [authBusy, setAuthBusy] = useState(false)
 const [authError, setAuthError] = useState('')
 const [contentOpen, setContentOpen] = useState(false)
 const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

 useEffect(() => { const ok = () => { setAuthed(true); sessionStorage.setItem('host-auth', 'yes') }; socket.on('host:authenticated', ok); return () => { socket.off('host:authenticated', ok) } }, [])
 useEffect(() => {
  const authenticate = () => {
   const savedPin = sessionStorage.getItem('host-pin')
   if (sessionStorage.getItem('host-auth') === 'yes' && savedPin) {
    void emitWithAck('host:authenticate', savedPin).then(r => {
     if (!r.ok) {
      sessionStorage.removeItem('host-auth')
      sessionStorage.removeItem('host-pin')
      setAuthed(false)
      setAuthError(r.error)
     }
    })
   }
  }
  socket.on('connect', authenticate)
  if (socket.connected) authenticate()
  return () => { socket.off('connect', authenticate) }
 }, [])
 useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current) }, [])

 const ev = snapshot?.event
 const phase = ev?.phase
 const question = snapshot?.questions.find(q => q.id === ev?.questionId)
 const presenter = snapshot?.presenters.find(p => p.id === ev?.presenterId)
 const segmentQuestions = snapshot?.questions.filter(q => q.presenterId === ev?.presenterId) ?? []
 const next = segmentQuestions[(ev?.questionIndex ?? 0) + 1]
 const can = (action: HostAction) => Boolean(phase && HOST_ACTIONS[phase]?.includes(action))
 const isBusy = (action: HostAction) => busy === action
 const anyBusy = busy !== null

 const flash = (text: string, kind: 'ok' | 'err') => {
 setToast(text); setToastKind(kind)
 if (toastTimer.current) clearTimeout(toastTimer.current)
 toastTimer.current = setTimeout(() => setToast(''), 3500)
 }

 /** Every host action goes through the server and only updates UI after acknowledgement. */
 const run = (action: HostAction, label: string, event: string, payload?: unknown, opts?: { loading?: string }) => {
 if (anyBusy || !can(action)) return
 setBusy(action)
 void emitWithAck(event, payload).then(result => {
 setBusy(null)
 if (!result.ok) { flash(result.error, 'err'); return }
 flash(`${label} — done.`, 'ok')
 })
 }

 /** Content-management actions: server-validated, acknowledged, snapshot-broadcast. */
 const runContent = (event: string, payload: unknown, label: string, loading: string) => {
 if (anyBusy) return
 const action = event as HostAction
 setBusy(action)
 void emitWithAck(event, payload).then(result => {
 setBusy(null)
 if (!result.ok) { flash(result.error, 'err'); return }
 flash(`${label} — saved.`, 'ok')
 })
 }

 const ask = (state: ConfirmState) => setConfirm(state)
 const withConfirm = (label: string, body: string, event: string, action: HostAction, opts?: { loading?: string }) =>
 ask({ title: label, body, confirmLabel: opts?.loading ?? label, onConfirm: () => { const action0 = action; setConfirm(null); run(action0, label, event, undefined, opts) } })

 if (!authed) {

 return <Shell><div className="pin-wrap"><Card className="pin-card"><div className="form-icon">⌑</div><div className="eyebrow">HOST ACCESS · AI EXCHANGE 2026</div><h1>Control room</h1><p className="muted">Enter the host PIN to manage this event.</p><form onSubmit={e => { e.preventDefault(); if (authBusy || !pin) return; setAuthBusy(true); void emitWithAck('host:authenticate', pin).then(r => { setAuthBusy(false); if (!r.ok) { setAuthError(r.error) } else { sessionStorage.setItem('host-pin', pin); setAuthError('') } }) }}><label>Host PIN<input type="password" value={pin} onChange={e => setPin(e.target.value)} placeholder="Enter host PIN" inputMode="numeric" autoFocus disabled={authBusy} aria-label="Host PIN"/></label><Button type="submit" loading={authBusy} loadingLabel="Unlocking…">Unlock host controls →</Button></form><small>Configured via HOST_PIN on the server</small>{authError && <div className="error-note" role="alert">{authError}</div>}</Card></div></Shell>
 }

 const simulatedCount = (ev as any)?.simulatedCount ?? snapshot?.participants.filter(p => p.simulated).length ?? 0
 const nextValidAction = nextValid(phase, ev?.presenterId, segmentQuestions.length, Boolean(next))
 const ceremonyStage = phase === 'COMPLETED' ? ev?.awardCeremony : null

 return <Shell><div className="page-wrap host-wrap">
 <div className="player-heading"><div><div className="eyebrow">EVENT CONTROL ROOM <span className="live-dot"/> LOCAL SESSION</div><h1>Host dashboard <span className="slogan-tag">FAST FORWARD</span></h1></div><div className="host-heading-actions"><button className="button ghost help-link-lg" onClick={() => window.open('/screen', '_blank')}>▣ Open event screen</button><button className="button outline help-link-lg" onClick={() => setContentOpen(o => !o)}>✎ Question management {contentOpen ? '▴' : '▾'}</button></div></div>
 <div className="host-grid"><div className="host-main">
 <Card className="event-status">
 <div className="status-head"><div><div className="eyebrow">CURRENT EVENT STATE</div><h2>{phase?.replaceAll('_', ' ') ?? 'CONNECTING'}</h2><small className="muted">Next valid action: <b>{nextValidAction}</b></small></div><Pill tone={phase === 'QUESTION_ACTIVE' ? 'green' : 'blue'}>{phase ?? 'LOADING'}</Pill></div>
 <div className="status-columns"><div><small>PRESENTER</small><b>{presenter ? `${presenter.name} · ${presenter.title}` : 'Not selected'}</b></div><div><small>QUESTION</small><b>{question ? `Q${question.number} · ${question.text}` : '—'}</b></div><div><small>PLAYERS</small><b>{ev?.connectedCount ?? 0} connected / {ev?.participantCount ?? 0} joined</b></div><div><small>ANSWERS</small><b>{ev?.submittedCount ?? 0} submitted</b></div></div>
 <div className="status-columns"><div><small>QUESTION PROGRESS</small><b>{ev?.questionId ? `Q${question?.number} of ${segmentQuestions.length} in this segment` : `Q ${(ev?.questionIndex ?? 0) + 1} of ${segmentQuestions.length} next`}</b></div><div><small>REMAINING TIME</small><b>{ev?.remainingMs != null ? `${Math.ceil(ev.remainingMs / 1000)}s ${ev.timerRunning ? '(running)' : '(paused)'}` : '—'}</b></div><div><small>BINGO LINES COMPLETED</small><b>{ev?.totalBingoLines ?? totalLines(snapshot?.participants)}</b></div><div><small>SIMULATED PLAYERS</small><b>{simulatedCount}</b></div></div>
 </Card>
 {contentOpen && <ContentManager snapshot={snapshot} anyBusy={anyBusy} runContent={runContent} ask={ask} close={() => setContentOpen(false)}/>}
 {ceremonyStage && <CeremonyControls stage={ceremonyStage} anyBusy={anyBusy} busy={busy} run={run} ask={ask} can={can}/>}
 <Card>
 <div className="section-heading"><div><div className="eyebrow">QUESTION CONTROLS</div><h2>Run the event</h2></div><Pill tone="violet">SERVER-TIMED</Pill></div>
 <div className="control-row">
 <Button onClick={() => run('startEvent', 'Event started', 'host:start-event', undefined, { loading: 'Starting event…' })} disabled={!can('startEvent') || anyBusy} loading={isBusy('startEvent')} loadingLabel="Starting event…" title={!can('startEvent') ? 'Available before the event starts.' : undefined}>▶ Start event</Button>
 <label className="select-label">Presenter / segment<select value={ev?.presenterId ?? ''} disabled={!can('selectSegment') || anyBusy} onChange={e => { if (e.target.value && e.target.value !== ev?.presenterId) run('selectSegment', 'Segment selected', 'host:select-segment', e.target.value) }} aria-label="Select presenter">{snapshot?.presenters.map(p => <option key={p.id} value={p.id}>{p.order}. {p.name} — {p.title}</option>)}</select></label>
 <Button onClick={() => run('startQuestion', 'Question started', 'host:start-question', undefined, { loading: 'Starting question…' })} disabled={!can('startQuestion') || anyBusy} loading={isBusy('startQuestion')} loadingLabel="Starting question…" title={!can('startQuestion') ? 'Available during a presentation segment.' : undefined}>◉ Start next question →</Button>
 </div>
 <div className="control-row secondary-controls">
 <Button variant="outline" onClick={() => run('stopTimer', 'Timer stopped', 'host:stop-timer', undefined, { loading: 'Stopping timer…' })} disabled={!can('stopTimer') || !ev?.timerRunning || anyBusy} loading={isBusy('stopTimer')} loadingLabel="Stopping timer…" title={!ev?.timerRunning ? 'The timer is not running.' : undefined}>Ⅱ Pause timer</Button>
 <Button variant="outline" onClick={() => run('resumeTimer', 'Timer resumed', 'host:resume-timer', undefined, { loading: 'Resuming timer…' })} disabled={!can('resumeTimer') || ev?.timerRunning || anyBusy} loading={isBusy('resumeTimer')} loadingLabel="Resuming timer…" title={!can('resumeTimer') || ev?.timerRunning ? 'Only available while the timer is paused.' : undefined}>▶ Resume timer</Button>
 <Button variant="gold" onClick={() => run('revealAnswer', 'Answer revealed', 'host:reveal-answer', undefined, { loading: 'Revealing answer…' })} disabled={!can('revealAnswer') || anyBusy} loading={isBusy('revealAnswer')} loadingLabel="Revealing answer…" title={!can('revealAnswer') ? 'Available while a question is active.' : undefined}>◉ Reveal answer</Button>
 <Button variant="outline" onClick={() => run('showLeaderboard', 'Leaderboard shown', 'host:show-leaderboard', undefined, { loading: 'Showing leaderboard…' })} disabled={!can('showLeaderboard') || anyBusy} loading={isBusy('showLeaderboard')} loadingLabel="Showing leaderboard…" title={!can('showLeaderboard') ? 'Available right after the reveal.' : undefined}>♧ Show leaderboard</Button>
 <Button variant="outline" onClick={() => run('nextQuestion', 'Advanced', 'host:next-question', undefined, { loading: 'Advancing…' })} disabled={!can('nextQuestion') || anyBusy} loading={isBusy('nextQuestion')} loadingLabel="Advancing…" title={!can('nextQuestion') ? 'Available after the reveal or leaderboard.' : undefined}>Next question / segment →</Button>
 </div>
 <div className="next-preview"><b>NEXT UP</b><span>{next ? `Q${next.number} · ${next.text}` : phase === 'COMPLETED' ? 'Event completed — run the award ceremony.' : segmentQuestions.length === 0 ? 'Select a presenter to see their questions.' : 'Next action moves to the next presenter.'}</span></div>
 </Card>
 <Card>
 <div className="section-heading"><div><div className="eyebrow">SIMULATION CONTROLS</div><h2>Simulated participants</h2></div><Pill tone="violet">SAME GAME RULES</Pill></div>
 <p className="muted">Fill the room so you can demo the live leaderboard from one computer. Simulated players answer only while a question is active.</p>
 <div className="control-row sim-controls">
 <Button variant="outline" onClick={() => run('addSimulated', '10 players added', 'host:add-simulated', 10, { loading: 'Adding players…' })} disabled={!can('addSimulated') || anyBusy} loading={isBusy('addSimulated')} loadingLabel="Adding…">＋ Add 10</Button>
 <Button variant="outline" onClick={() => run('addSimulated', '50 players added', 'host:add-simulated', 50, { loading: 'Adding players…' })} disabled={!can('addSimulated') || anyBusy} loading={isBusy('addSimulated')} loadingLabel="Adding…">＋ Add 50</Button>
 <Button variant="danger" onClick={() => withConfirm('Remove simulated players', 'This removes all simulated participants, their scores and their boards. Real players are not affected.', 'host:remove-simulated', 'removeSimulated', { loading: 'Removing players…' })} disabled={!can('removeSimulated') || simulatedCount === 0 || anyBusy} loading={isBusy('removeSimulated')} loadingLabel="Removing…" title={simulatedCount === 0 ? 'No simulated players present.' : undefined}>Remove simulated players</Button>
 </div>
 <div className="simulation-config">
 <label>Answer accuracy<select value={accuracy} onChange={e => setAccuracy(Number(e.target.value))} aria-label="Answer accuracy">{[40, 60, 80].map(v => <option key={v} value={v}>{v}%</option>)}</select></label>
 <label>Fastest (sec)<input type="number" min="0" max="19" value={minSeconds} onChange={e => setMinSeconds(Math.max(0, Math.min(19, Number(e.target.value))))} aria-label="Fastest response seconds"/></label>
 <label>Slowest (sec)<input type="number" min="1" max="20" value={maxSeconds} onChange={e => setMaxSeconds(Math.max(1, Math.min(20, Number(e.target.value))))} aria-label="Slowest response seconds"/></label>
 <Button disabled={!can('simulateAnswers') || anyBusy} onClick={() => run('simulateAnswers', 'Answers simulated', 'host:simulate-answers', { accuracy, minSeconds, maxSeconds }, { loading: 'Simulating answers…' })} loading={isBusy('simulateAnswers')} loadingLabel="Simulating answers…" title={!can('simulateAnswers') ? 'Start an active question first.' : undefined}>✦ Simulate active question</Button>
 </div>
 <div className="sim-count">{simulatedCount} simulated players · labeled “Demo Player”</div>
 </Card>
 <Card className="host-danger">
 <div><div className="eyebrow">EVENT CONTROLS · DESTRUCTIVE</div><b>End / reset the demo</b><p>End Event locks participation, calculates final awards and opens the award ceremony. Reset removes every player, score and board (the presenter/question catalog is kept).</p></div>
 <div className="host-danger-actions">
 <Button variant="danger" onClick={() => withConfirm('End the event', 'The event will be locked, final awards will be calculated, and participants can no longer join. You can then run the award ceremony or reset the demo.', 'host:end-event', 'endEvent', { loading: 'Ending event…' })} disabled={!can('endEvent') || anyBusy} loading={isBusy('endEvent')} loadingLabel="Ending event…" title={!can('endEvent') ? 'Available from any in-progress state.' : undefined}>End event</Button>
 <Button variant="danger" onClick={() => withConfirm('Reset the demo', 'This removes ALL participants, answers, scores, Bingo boards and uploaded photos. Every connected screen returns to the waiting state. The presenter/question catalog is NOT deleted. This cannot be undone.', 'host:reset-demo', 'resetDemo', { loading: 'Resetting demo…' })} disabled={!can('resetDemo') || anyBusy} loading={isBusy('resetDemo')} loadingLabel="Resetting demo…" title="Always available from any state.">Reset demo</Button>
 </div>
 </Card>
 </div>
 <div className="host-side">
 <Card><div className="section-heading"><div><div className="eyebrow">LIVE RANKINGS</div><h2>Quiz leaderboard</h2></div><span className="muted">TOP 10</span></div><Leaderboard items={snapshot?.leaderBoard ?? []}/></Card>
 <Card><div className="section-heading"><div><div className="eyebrow">BINGO WATCH</div><h2>Latest winners</h2></div></div>{snapshot?.winners.length ? snapshot.winners.slice(-5).reverse().map((w, i) => <div className="win-row" key={`${w.participantId}-${w.at}-${i}`}><span>✦</span><b>{w.name}</b><small>{new Date(w.at).toLocaleTimeString()}</small></div>) : <p className="muted">New completed lines will appear here.</p>}</Card>
 <Card><div className="section-heading"><div><div className="eyebrow">FINAL AWARDS</div><h2>Award preview</h2></div></div><AwardList awards={snapshot?.awards}/></Card>
 <Card className="host-banner"><img src="/ai-exchange-2026-banner.png" alt="AI Exchange 2026 Fast Forward event banner" className="host-banner-img" loading="lazy" width={1774} height={887}/></Card>
 </div></div>
 {toast && <div className={`toast ${toastKind === 'err' ? 'toast-error' : ''}`}>{toast}</div>}
 {message && <div className="error-note host-error">{message}</div>}
 <ConfirmDialog state={confirm} onClose={() => setConfirm(null)}/>
 </div></Shell>
 }

/* ============================================================
 Award ceremony controls (host advances; server is authoritative)
 ============================================================ */
 function CeremonyControls({ stage, anyBusy, busy, run, ask, can }: { stage: string; anyBusy: boolean; busy: HostAction | null; run: (a: HostAction, l: string, e: string, p?: unknown, o?: { loading?: string }) => void; ask: (s: ConfirmState) => void; can: (a: HostAction) => boolean }) {
 const is = (a: HostAction) => busy === a
 return (
 <Card className="ceremony-controls">
 <div className="section-heading"><div><div className="eyebrow">AWARD CEREMONY</div><h2>Host-controlled reveal</h2></div><Pill tone="gold">{stage?.replaceAll('_', ' ')}</Pill></div>
 <p className="muted">The shared screen and players follow your stage. Advancing never recalculates awards — it only presents them.</p>
 <div className="control-row">
 <Button variant="gold" onClick={() => run('startCeremony', 'Ceremony started', 'host:ceremony-start', undefined, { loading: en.ceremony.start })} disabled={!can('startCeremony') || anyBusy || stage !== 'AWARDS_READY'} loading={is('startCeremony')} loadingLabel={en.ceremony.start} title={stage !== 'AWARDS_READY' ? 'Available when the event has ended.' : undefined}>🏆 {en.ceremony.start}</Button>
 <Button onClick={() => run('advanceCeremony', 'Ceremony advanced', 'host:ceremony-advance', undefined, { loading: en.ceremony.advance })} disabled={!can('advanceCeremony') || anyBusy || stage === 'AWARDS_READY' || stage === 'FINAL_PODIUM'} loading={is('advanceCeremony')} loadingLabel={en.ceremony.advance} title={stage === 'AWARDS_READY' ? 'Start the ceremony first.' : stage === 'FINAL_PODIUM' ? 'Already at the final podium.' : undefined}>→ {en.ceremony.advance}</Button>
 <Button variant="outline" onClick={() => ask({ title: 'Skip to final podium', body: 'Jump straight to the podium view. Awards are not changed.', confirmLabel: en.ceremony.skip, onConfirm: () => run('skipCeremony', 'Skipped to podium', 'host:ceremony-skip', undefined, { loading: en.ceremony.skip }) })} disabled={!can('skipCeremony') || anyBusy || stage === 'AWARDS_READY' || stage === 'FINAL_PODIUM'} loading={is('skipCeremony')} loadingLabel={en.ceremony.skip}>⏭ {en.ceremony.skip}</Button>
 <Button variant="ghost" onClick={() => ask({ title: 'Restart ceremony presentation', body: 'Replay the staged presentation from the intro. Winners and scores are NOT recalculated or changed.', confirmLabel: en.ceremony.restart, onConfirm: () => run('restartCeremony', 'Ceremony restarted', 'host:ceremony-restart', undefined, { loading: en.ceremony.restart }) })} disabled={!can('restartCeremony') || anyBusy || stage === 'AWARDS_READY'} loading={is('restartCeremony')} loadingLabel={en.ceremony.restart}>↺ {en.ceremony.restart}</Button>
 </div>
 </Card>
 )
 }

/* ============================================================
 Emergency content management (presenters + questions)
 ============================================================ */
 interface ContentProps {
 snapshot: any; anyBusy: boolean
 runContent: (event: string, payload: unknown, label: string, loading: string) => void
 ask: (s: ConfirmState) => void
 close: () => void
 }

function ContentManager({ snapshot, anyBusy, runContent, ask, close }: ContentProps) {
 const [editingPresenterId, setEditingPresenterId] = useState<string | 'new' | null>(null)
 const [qDraft, setQDraft] = useState<{ mode: 'new'; presenterId: string } | { mode: 'edit'; id: string } | null>(null)
 const presenters: Presenter[] = snapshot?.presenters ?? []
 const questions: Question[] = snapshot?.questions ?? []
 const phase = snapshot?.event?.phase
 const activeId: string | null = phase === 'QUESTION_ACTIVE' ? snapshot?.event?.questionId ?? null : null
 const played: string[] = snapshot?.event?.playedQuestionIds ?? []
 const isCompleted = phase === 'COMPLETED'
 const lockReason = (q: Question) => q.id === activeId ? en.content.lockedActive : played.includes(q.id) ? en.content.lockedPlayed : null
 const contentLocked = isCompleted

 return (
 <Card className="content-manager view-enter">
 <div className="section-heading">
 <div><div className="eyebrow">✎ {en.content.title.toUpperCase()}</div><h2>{en.content.catalog}</h2><p className="muted">{en.content.subtitle}</p></div>
 <Button variant="ghost" onClick={close}>✕ Close</Button>
 </div>
 {contentLocked && <div className="info-note" role="status">{en.content.lockedCompleted}</div>}
 {presenters.map((p, pi) => {
 const pqs = questions.filter(q => q.presenterId === p.id)
 const editingThis = editingPresenterId === p.id
 return (
 <div className="content-presenter" key={p.id}>
 <div className="content-presenter-head">
 {editingThis
 ? <PresenterForm initial={p} busy={anyBusy} save={(name, title) => { runContent(CONTENT_EVENTS.presenterUpdate, { id: p.id, name, title }, `Presenter ${name} updated`, 'Saving…'); setEditingPresenterId(null) }} cancel={() => setEditingPresenterId(null)}/>
 : <><div className="content-presenter-id"><b>{p.order}.</b> {p.name} <small>{p.title}</small></div>
 <div className="content-presenter-actions">
 <Button variant="ghost" disabled={contentLocked || anyBusy} onClick={() => setEditingPresenterId(p.id)} title={en.content.edit}>✎ {en.content.edit}</Button>
 <Button variant="ghost" disabled={contentLocked || anyBusy || pqs.some(q => lockReason(q))} onClick={() => ask({ title: `Delete ${p.name}?`, body: en.content.confirmDeletePresenter, confirmLabel: en.content.delete, danger: true, onConfirm: () => runContent(CONTENT_EVENTS.presenterDelete, { id: p.id }, `Presenter ${p.name} deleted`, 'Deleting…') })} title={pqs.some(q => lockReason(q)) ? en.content.lockedPlayed : undefined}>🗑 {en.content.delete}</Button>
 </div></>}
 </div>
 <div className="content-questions">
 {pqs.map((q, qi) => {
 const reason = lockReason(q)
 const editingQ = qDraft?.mode === 'edit' && qDraft.id === q.id
 return (
 <div className={`content-question ${reason ? 'locked' : ''}`} key={q.id}>
 {editingQ
 ? <QuestionForm initial={q} presenterId={p.id} busy={anyBusy} save={(draft) => { runContent(CONTENT_EVENTS.questionUpdate, { id: q.id, ...draft }, 'Question updated', 'Saving…'); setQDraft(null) }} cancel={() => setQDraft(null)}/>
 : <><div className="content-q-main"><b>Q{q.number}</b> <span>{q.text}</span><small className="muted">{q.choices[q.correctIndex]}</small></div>
 <div className="content-q-actions">
 <button className="mini-action" disabled={contentLocked || anyBusy || Boolean(reason) || qi === 0} title={reason ?? (qi === 0 ? 'Already first' : 'Move up')} onClick={() => runContent(CONTENT_EVENTS.questionMove, { id: q.id, direction: 'up' }, 'Question moved up', 'Moving…')}>▲</button>
 <button className="mini-action" disabled={contentLocked || anyBusy || Boolean(reason) || qi === pqs.length - 1} title={reason ?? (qi === pqs.length - 1 ? 'Already last' : 'Move down')} onClick={() => runContent(CONTENT_EVENTS.questionMove, { id: q.id, direction: 'down' }, 'Question moved down', 'Moving…')}>▼</button>
 <Button variant="ghost" disabled={contentLocked || anyBusy || Boolean(reason)} onClick={() => setQDraft({ mode: 'edit', id: q.id })} title={reason ?? en.content.edit}>✎</Button>
 <Button variant="ghost" disabled={contentLocked || anyBusy || Boolean(reason)} onClick={() => ask({ title: `Delete Q${q.number}?`, body: en.content.confirmDeleteQuestion, confirmLabel: en.content.delete, danger: true, onConfirm: () => runContent(CONTENT_EVENTS.questionDelete, { id: q.id }, `Question Q${q.number} deleted`, 'Deleting…') })} title={reason ?? en.content.delete}>🗑</Button>
 </div>
 {reason && <Pill tone="gold">{reason}</Pill>}</>}
 </div>
 )
 })}
 <Button variant="outline" disabled={contentLocked || anyBusy} onClick={() => setQDraft({ mode: 'new', presenterId: p.id })} loading={false}>＋ {en.content.addQuestion}</Button>
 {qDraft?.mode === 'new' && qDraft.presenterId === p.id && <QuestionForm initial={undefined} presenterId={p.id} nextNumber={Math.max(0, ...questions.map(x => x.number)) + 1} busy={anyBusy} save={(draft) => { runContent(CONTENT_EVENTS.questionCreate, { presenterId: p.id, ...draft }, 'Question added', 'Saving…'); setQDraft(null) }} cancel={() => setQDraft(null)}/>}
 </div>
 {pi === presenters.length - 1 && !editingPresenterId && <Button variant="outline" disabled={contentLocked || anyBusy} onClick={() => setEditingPresenterId('new')}>＋ {en.content.addPresenter}</Button>}
 </div>
 )
 })}
 {editingPresenterId === 'new' && <div className="content-presenter"><PresenterForm initial={undefined} nextOrder={presenters.length + 1} busy={anyBusy} save={(name, title) => { runContent(CONTENT_EVENTS.presenterCreate, { name, title }, `Presenter ${name} added`, 'Saving…'); setEditingPresenterId(null) }} cancel={() => setEditingPresenterId(null)}/></div>}
 </Card>
 )
 }

function PresenterForm({ initial, nextOrder, busy, save, cancel }: { initial?: Presenter; nextOrder?: number; busy: boolean; save: (name: string, title: string) => void; cancel: () => void }) {
 const [name, setName] = useState(initial?.name ?? '')
 const [title, setTitle] = useState(initial?.title ?? '')
 return (
 <div className="content-form">
 <label>{en.content.name}<input value={name} onChange={e => setName(e.target.value)} maxLength={80} disabled={busy} aria-label={en.content.name}/></label>
 <label>{en.content.topic}<input value={title} onChange={e => setTitle(e.target.value)} maxLength={80} disabled={busy} aria-label={en.content.topic}/></label>
 <div className="content-form-actions">
 <Button loading={busy} loadingLabel="Saving…" disabled={!name.trim() || !title.trim()} onClick={() => save(name, title)}>{en.content.save}</Button>
 <Button variant="ghost" onClick={cancel}>{en.content.cancel}</Button>
 </div>
 <small className="muted">{initial ? `Order ${initial.order}` : `Will be added as segment ${nextOrder ?? '…'}`}</small>
 </div>
 )
 }

function QuestionForm({ initial, presenterId, nextNumber, busy, save, cancel }: { initial?: Question; presenterId: string; nextNumber?: number; busy: boolean; save: (draft: { text: string; choices: string[]; correctIndex: number; explanation: string }) => void; cancel: () => void }) {
 const [text, setText] = useState(initial?.text ?? '')
 const [choices, setChoices] = useState<string[]>(initial?.choices ?? ['', '', '', ''])
 const [correctIndex, setCorrectIndex] = useState(initial?.correctIndex ?? 0)
 const [explanation, setExplanation] = useState(initial?.explanation ?? '')
 const valid = text.trim().length > 0 && choices.every(c => c.trim().length > 0) && correctIndex >= 0 && correctIndex <= 3
 return (
 <div className="content-form">
 <label>{en.content.question}<input value={text} onChange={e => setText(e.target.value)} maxLength={300} disabled={busy} aria-label={en.content.question}/></label>
 {choices.map((c, i) => (
 <div className="content-choice" key={i}>
 <input type="radio" name={`correct-${initial?.id ?? 'new'}`} checked={correctIndex === i} onChange={() => setCorrectIndex(i)} disabled={busy} title={`${en.content.option} ${i + 1} (${en.content.correct}: ${correctIndex === i ? 'yes' : 'no'})`} aria-label={`Mark option ${i + 1} as correct`}/>
 <input value={c} onChange={e => setChoices(cs => cs.map((x, j) => j === i ? e.target.value : x))} maxLength={120} disabled={busy} placeholder={`${en.content.option} ${i + 1}`} aria-label={`${en.content.option} ${i + 1}`}/>
 {correctIndex === i && <span className="content-correct-mark">✓</span>}
 </div>
 ))}
 <label>{en.content.correct + ' / explanation (optional)'}<input value={explanation} onChange={e => setExplanation(e.target.value)} maxLength={300} disabled={busy} aria-label="Explanation"/></label>
 <div className="content-form-actions">
 <Button loading={busy} loadingLabel="Saving…" disabled={!valid} onClick={() => save({ text: text.trim(), choices: choices.map(c => c.trim()), correctIndex, explanation: explanation.trim() })}>{en.content.save}</Button>
 <Button variant="ghost" onClick={cancel}>{en.content.cancel}</Button>
 </div>
 {!valid && <small className="muted">All four options and one correct answer are required.</small>}
 {initial && <small className="muted">Current: Q{initial.number} · {initial.timeLimit}s limit · max {initial.maxScore} pts</small>}
 </div>
 )
 }

function AwardList({ awards }: { awards: any }) {
 return <div className="award-list">
 <div><i>🏆</i><span>Quiz Champion</span><b>{awards?.quizChampion?.name ?? '—'}</b></div>
 <div><i>✦</i><span>First Bingo</span><b>{awards?.firstBingo?.name ?? (awards ? 'No Bingo winner' : 'Ends when the event ends')}</b></div>
 <div><i>▦</i><span>Bingo Master</span><b>{awards?.bingoMaster?.name ?? (awards ? 'No Bingo winner' : 'Ends when the event ends')}</b></div>
 {!awards && <small className="muted">Awards are calculated when the host ends the event.</small>}
 </div>
 }

function totalLines(participants?: { lines: number }[]) { return participants?.reduce((s, p) => s + (p.lines ?? 0), 0) ?? 0 }

function nextValid(phase: string | undefined, presenterId: string | null | undefined, segmentCount: number, hasNext: boolean) {
 switch (phase) {
 case 'WAITING': return 'Start Event (or add participants first)'
 case 'PRESENTATION': return presenterId ? (segmentCount > 0 ? 'Start next question' : 'Select another presenter') : 'Select a presenter'
 case 'QUESTION_ACTIVE': return 'Reveal answer (or pause the timer)'
 case 'QUESTION_RESULT': return 'Show leaderboard'
 case 'LEADERBOARD': return hasNext ? 'Next question' : 'End event / next presenter'
 case 'COMPLETED': return 'Start the award ceremony'
 default: return 'Connect…'
 }
 }
