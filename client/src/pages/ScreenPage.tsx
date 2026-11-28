import { Shell, Pill } from '../components/Shared'
 import { ParticipantAvatar } from '../components/Avatar'
 import { Celebration } from '../components/Celebration'
 import { useGame } from '../hooks/useGame'
 import { Leaderboard } from './PlayerPage'
 import { useEffect, useState } from 'react'
 import { socket } from '../services/socket'
 import { en } from '../i18n/en'
 import type { AwardCeremonyStage, Participant } from '../types/game'

export function ScreenPage() {
 const { snapshot, connected } = useGame(); const [ms, setMs] = useState(0); const [awards, setAwards] = useState<any>(null)
 const [fullscreen, setFullscreen] = useState(false)
 const ev = snapshot?.event; const q = snapshot?.questions.find(x => x.id === ev?.questionId); const presenter = snapshot?.presenters.find(p => p.id === ev?.presenterId); const result = snapshot?.result
 useEffect(() => {
  const baseRemaining = ev?.remainingMs ?? 0
  if (!ev?.timerRunning) {
   setMs(Math.ceil(baseRemaining / 1000))
   return
  }
  const syncedAt = Date.now()
  const update = () => {
   const left = Math.max(0, baseRemaining - (Date.now() - syncedAt))
   setMs(Math.ceil(left / 1000))
  }
  update()
  const t = setInterval(update, 200)
  return () => clearInterval(t)
 }, [ev?.remainingMs, ev?.deadline, ev?.timerRunning, ev?.questionId])
 useEffect(() => { const complete = () => { if (snapshot?.awards) setAwards(snapshot.awards); else socket.emit('host:get-awards', (a: any) => setAwards(a?.awards ?? a)) }; socket.on('event:completed', setAwards); if (ev?.phase === 'COMPLETED') complete(); return () => { socket.off('event:completed', setAwards) } }, [ev?.phase])
 useEffect(() => { const onFs = () => setFullscreen(Boolean(document.fullscreenElement)); document.addEventListener('fullscreenchange', onFs); return () => document.removeEventListener('fullscreenchange', onFs) }, [])
 const toggleFullscreen = () => { if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined); else void document.documentElement.requestFullscreen().catch(() => undefined) }
 const joinUrl = `${window.location.protocol}//${window.location.host}`
 const ceremony = ev?.phase === 'COMPLETED' ? ev.awardCeremony : null
 return <Shell><div className="screen-page"><div className="screen-top"><div><span className="brand-mark small">✳</span><b>AI EXCHANGE 2026</b><span>{connected ? 'CONNECTED' : 'RECONNECTING…'} · QUIZ & DIGITAL BINGO</span></div><div className="screen-top-actions"><Pill tone={ev?.phase === 'QUESTION_ACTIVE' ? 'green' : 'blue'}>{ev?.phase?.replaceAll('_', ' ') ?? 'CONNECTING'}</Pill><button className="fullscreen-button" onClick={toggleFullscreen}>{fullscreen ? '⛶ Exit fullscreen' : '⛶ Fullscreen'}</button></div></div>
 {(!ev || ev.phase === 'WAITING') && <div className="screen-wait view-enter"><div className="wait-hero"><img src="/ai-exchange-fast-forward-hero.png" alt="AI Exchange Fast Forward neon-green event graphic" className="wait-hero-img" width={824} height={462} loading="eager"/></div><div className="eyebrow">WELCOME TO THE EVENT</div><h1>AI Exchange 2026<br/><em>FAST FORWARD</em></h1><p>From AI Adoption to Enterprise-Wide Transformation · Quiz & Digital Bingo</p><div className="wait-info"><div className="qr-placeholder"><span>✳</span><small>SCAN TO JOIN</small></div><div><div className="eyebrow">JOIN THE GAME</div><b>{joinUrl}</b><p>Open this address on your phone or laptop</p><div className="participant-live"><i/> {ev?.participantCount ?? 0} participants joined · {ev?.connectedCount ?? 0} connected</div></div></div></div>}
 {ev?.phase === 'PRESENTATION' && <div className="screen-presentation view-enter" key={`pres-${presenter?.id}`}><div className="presentation-number">SEGMENT {presenter?.order.toString().padStart(2, '0') ?? '01'} <i/></div><div className="presentation-copy"><span>NOW PRESENTING</span><h1>{presenter?.title}</h1><p>{presenter?.name}</p><div className="listen-box">◉ &nbsp;Listen carefully. The Quiz begins after this presentation.</div></div><div className="segment-count">{presenter?.order ?? 1}<small> / {String(snapshot?.presenters.length ?? 8).padStart(2, '0')}</small></div></div>}
 {ev?.phase === 'QUESTION_ACTIVE' && q && <div className="screen-question view-enter" key={`q-${q.id}`}><div className="question-screen-head"><Pill>QUESTION {q.number} / {(snapshot?.questions.length ?? 24)}</Pill><div className={`screen-timer ${ms < 6 ? 'urgent' : ''}`}>◷ &nbsp;00:{String(ms).padStart(2, '0')}</div></div><div className="screen-question-content"><div className="eyebrow">{presenter?.title} · QUESTION {q.number}</div><h1>{q.text}</h1><div className="screen-answers">{q.choices.map((choice, i) => <div key={choice}><span>{String.fromCharCode(65 + i)}</span>{choice}</div>)}</div></div><div className="answers-live"><span><i className="live-dot"/> LIVE</span><b>{ev.submittedCount}</b><small> answers submitted</small><div className="progress-track"><i style={{ width: `${Math.min(100, ev.participantCount ? ev.submittedCount / ev.participantCount * 100 : 0)}%` }}/></div></div></div>}
 {(ev?.phase === 'QUESTION_RESULT' || ev?.phase === 'LEADERBOARD') && q && result && <div className="screen-result view-enter" key={`r-${q.id}`}><div className="result-main"><div className="eyebrow">QUESTION {q.number} · THE ANSWER</div><h1>{q.text}</h1><div className="correct-answer reveal-pop"><span>{String.fromCharCode(65 + result.correctIndex)}</span>{q.choices[result.correctIndex]}<b>✓ CORRECT</b></div><p>{q.explanation}</p><div className="result-stats"><div><b>{result.correctPercent}%</b><span>got it right</span></div><div><b>{result.distribution.reduce((s, d) => s + d.count, 0)}</b><span>answers in</span></div><div><b>{result.fastest ?? '—'}</b><span>fastest correct</span></div></div>{snapshot?.winners.slice(-2).reverse().map((w, i) => <div className="screen-bingo-call reveal-pop" key={i}>✦ &nbsp;BINGO! {w.name} just completed a line</div>)}</div><div className="result-side"><div className="eyebrow">ANSWER DISTRIBUTION</div>{result.distribution.map((d, i) => <div className="distribution" key={i}><div><span>{String.fromCharCode(65 + i)} · {q.choices[i]}</span><b>{d.count}</b></div><i><b style={{ width: `${ev.submittedCount ? d.count / ev.submittedCount * 100 : 0}%`, background: i === result.correctIndex ? 'var(--color-neon-green)' : undefined }}/></i></div>)}<div className="eyebrow leaderboard-label">TOP 5 PLAYERS</div><Leaderboard items={snapshot?.leaderBoard.slice(0, 5) ?? []}/></div></div>}
 {ceremony
 ? <CeremonyScreen stage={ceremony} awards={awards ?? snapshot?.awards} leaderboard={snapshot?.leaderBoard ?? []}/>
 : null}
 <footer className="screen-footer"><span>✳ &nbsp;AI EXCHANGE 2026 · FAST FORWARD</span><span>ONE SESSION · ONSITE + ONLINE</span><span>{ev?.connectedCount ?? 0} CONNECTED</span></footer></div></Shell>
 }

/**
 * Shared-screen award ceremony. The stage comes from the authoritative
 * snapshot (server-controlled), so late joiners and refreshes always land on
 * the correct stage. Reveals are staged; the final podium shows the top
 * three quiz players in a 2–1–3 arrangement.
 */
 function CeremonyScreen({ stage, awards, leaderboard }: { stage: AwardCeremonyStage; awards: any; leaderboard: Participant[] }) {
 const podium = (leaderboard ?? []).slice(0, 3)
 return (
 <div className="ceremony-screen view-enter" key={stage}>
 {stage === 'AWARDS_READY' && <><div className="question-symbol big">🏆</div><Pill tone="gold">AWARDS READY</Pill><h1>That’s a wrap.<br/><em>The ceremony is about to start…</em></h1><p>Stay here — the host is starting the award ceremony.</p></>}
 {stage === 'CEREMONY_INTRO' && <><div className="question-symbol big">✦</div><Pill tone="gold">AWARD CEREMONY</Pill><h1>{en.ceremony.intro}</h1><p>The winners of AI Exchange 2026 will be revealed one by one.</p></>}
 {stage === 'REVEAL_BINGO_MASTER' && <Reveal label="BINGO MASTER" icon="▦" person={awards?.bingoMaster} empty="No Bingo winner this time."/>}
 {stage === 'REVEAL_FIRST_BINGO' && <Reveal label="FIRST BINGO" icon="✦" person={awards?.firstBingo} empty="No Bingo winner this time."/>}
 {stage === 'REVEAL_QUIZ_CHAMPION' && <Reveal label="QUIZ CHAMPION" icon="🏆" person={awards?.quizChampion} empty="—"/>}
 {stage === 'FINAL_PODIUM' && <>
 <Celebration trigger={1}/>
 <div className="eyebrow">FINAL PODIUM · {en.ceremony.podium.toUpperCase()}</div>
 <h1>And the winners are…</h1>
 <div className="podium podium-big">
 {[podium[1], podium[0], podium[2]].map((p, i) => p && (
 <div key={p.id} className={`podium-slot podium-${[2, 1, 3][i]}`} style={{ animationDelay: `${i * 180}ms` }}>
 <ParticipantAvatar participant={p} size={[48, 72, 48][i]}/>
 <b className="podium-place">{[2, 1, 3][i] === 1 ? '1st' : [2, 1, 3][i] === 2 ? '2nd' : '3rd'}</b>
 <span className="podium-name">{p.name}</span>
 <small>{p.score.toLocaleString()} pts{p.lines ? ` · ${p.lines} lines` : ''}</small>
 </div>
 ))}
 {!podium.length && <p className="muted">No players joined this event.</p>}
 </div>
 <div className="award-cards">
 <Award label="QUIZ CHAMPION" icon="🏆" person={awards?.quizChampion?.name}/>
 <Award label="FIRST BINGO" icon="✦" person={awards?.firstBingo?.name} empty="No Bingo winner"/>
 <Award label="BINGO MASTER" icon="▦" person={awards?.bingoMaster?.name} empty="No Bingo winner"/>
 </div>
 <div className="final-board"><div className="eyebrow">FINAL TOP 5</div><Leaderboard items={leaderboard.slice(0, 5)}/></div>
 <div className="final-slogan">Find Opportunities · Adopt AI · Share & Scale · Transform Together</div>
 </>}
 </div>
 )
 }

function Reveal({ label, icon, person, empty }: { label: string; icon: string; person?: Participant | null; empty: string }) {
 return (
 <div className="ceremony-reveal-big" role="status">
 <div className="question-symbol big reveal-pop">{icon}</div>
 <Pill tone="gold">{label}</Pill>
 <h1 className="reveal-pop">{person ? person.name : '—'}</h1>
 {person && <p>{person.employeeId} · {person.score.toLocaleString()} pts{person.lines ? ` · ${person.lines} bingo lines` : ''}</p>}
 {!person && <p className="muted">{empty}</p>}
 </div>
 )
 }

function Award({ label, icon, person, empty }: { label: string; icon: string; person?: string; empty?: string }) { return <div className="award-card"><i>{icon}</i><span>{label}</span><b>{person ?? empty ?? '—'}</b></div> }
