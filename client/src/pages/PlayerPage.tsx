import { useEffect, useRef, useState } from 'react'
 import { Shell, Card, Pill, Empty, ConnectionStatus, HowToPlay } from '../components/Shared'
 import { ParticipantAvatar, AvatarGlyph } from '../components/Avatar'
 import { Celebration } from '../components/Celebration'
 import { avatarById } from '../data/avatars'
 import { useGame } from '../hooks/useGame'
 import { socket } from '../services/socket'
 import { en } from '../i18n/en'
 import type { Participant } from '../types/game'

export function PlayerPage() {
 const { snapshot, player, connected, message, setMessage } = useGame()
 const [tab, setTab] = useState('quiz'); const [seconds, setSeconds] = useState(0); const [notice, setNotice] = useState('')
 const [showHelp, setShowHelp] = useState(false)
 const submitting = useRef(false)
 const [celebration, setCelebration] = useState(0)
 const event = snapshot?.event; const question = snapshot?.questions.find(q => q.id === event?.questionId); const presenter = snapshot?.presenters.find(p => p.id === event?.presenterId)
 const phase = event?.phase
 useEffect(() => {
  const baseRemaining = event?.remainingMs ?? 0
  if (!event?.timerRunning) {
   setSeconds(Math.ceil(baseRemaining / 1000))
   return
  }
  const syncedAt = Date.now()
  const update = () => {
   const left = Math.max(0, baseRemaining - (Date.now() - syncedAt))
   setSeconds(Math.ceil(left / 1000))
  }
  update()
  const timer = setInterval(update, 200)
  return () => clearInterval(timer)
 }, [event?.remainingMs, event?.deadline, event?.timerRunning, event?.questionId])
 useEffect(() => { const win = (value: any) => { if (value.participantId === player?.participant.id) { setNotice(`Bingo! You completed ${value.lineCount} new line${value.lineCount > 1 ? 's' : ''}.`); setCelebration(c => c + 1); setTimeout(() => setNotice(''), 5000) } }; socket.on('bingo:new-winner', win); return () => { socket.off('bingo:new-winner', win) } }, [player?.participant.id])
 useEffect(() => { if (!notice && !message) return; const t = setTimeout(() => { setNotice(''); setMessage('') }, 6000); return () => clearTimeout(t) }, [notice, message])
 // Correct-answer celebration: fires ONLY after the question has closed / been revealed
 // and the server result says this player's answer was correct.
 const isRevealed = phase === 'QUESTION_RESULT' || phase === 'LEADERBOARD' || phase === 'COMPLETED'
 const isCurrentQ = Boolean(event?.questionId && player?.answerQuestionId === event.questionId)
 const isCorrectReveal = Boolean(isRevealed && isCurrentQ && player?.answerResult?.isCorrect)
 useEffect(() => { if (isCorrectReveal) setCelebration(c => c + 1) }, [isCorrectReveal, event?.questionId])
 useEffect(() => { submitting.current = false }, [event?.questionId])
 const ceremony = phase === 'COMPLETED' ? event?.awardCeremony : null
 if (!player) return <Shell showNav={false}><div className="page-wrap"><Empty title="Join the event first" detail="Your player profile and Bingo board will appear here."/><div className="center"><a className="button primary" href="/">Go to join page →</a></div></div></Shell>
 const submitted = Boolean(player.answerSubmitted && isCurrentQ)
 const resultVisible = Boolean(isRevealed && submitted && player.answerResult)
 const questionVisible = ['QUESTION_ACTIVE', 'QUESTION_RESULT', 'LEADERBOARD', 'COMPLETED'].includes(phase ?? '')
 const canAnswer = phase === 'QUESTION_ACTIVE' && !submitted && !submitting.current
 const submit = (choice: number) => {
 if (submitting.current || phase !== 'QUESTION_ACTIVE' || !question || submitted) return
 submitting.current = true
 void socket.emit('answer:submit', { participantId: player.participant.id, questionId: question.id, choice }, (r: any) => {
 submitting.current = false
 if (!r?.ok) setNotice(r?.error ?? 'Answer failed')
 else setMessage('')
 })
 }
 return <Shell showNav={false}><div className="page-wrap">
 <div className="player-heading"><div><div className="eyebrow">AI EXCHANGE 2026 · {en.slogan} <ConnectionStatus connected={connected}/></div><h1>Good to see you, {player.participant.name.split(' ')[0]}.</h1></div><div className="mini-profile"><ParticipantAvatar participant={player.participant} avatarUrl={player.avatarUrl}/><span>{player.participant.employeeId}</span><button className="help-link" onClick={() => setShowHelp(true)} aria-label="How to play">?</button></div></div>
 <div className="stat-grid"><Card className="stat-card green-tint"><span>YOUR SCORE</span><b>{player.participant.score.toLocaleString()}</b><small>points earned</small></Card><Card className="stat-card"><span>CURRENT RANK</span><b>#{player.rank || '—'}</b><small>of {event?.participantCount ?? snapshot?.participants.length ?? 0} players</small></Card><Card className="stat-card violet-tint"><span>CURRENT STREAK</span><b>{player.participant.streak} <i>✦</i></b><small>correct in a row</small></Card></div>
 {ceremony
 ? <CeremonyView stage={ceremony} awards={snapshot?.awards} podium={podium(snapshot?.leaderBoard ?? [])} playerId={player.participant.id}/>
 : <>
 <div className="tabs"><button className={tab === 'quiz' ? 'selected' : ''} onClick={() => setTab('quiz')}>◉ &nbsp;{en.quiz}</button><button className={tab === 'bingo' ? 'selected' : ''} onClick={() => setTab('bingo')}>▦ &nbsp;{en.bingo} <span className="tab-count">{player.completedLines.length}</span></button><button className={tab === 'leaderboard' ? 'selected' : ''} onClick={() => setTab('leaderboard')}>♧ &nbsp;{en.leaderboard}</button></div>
 {notice && <div className="bingo-toast">✦ &nbsp;{notice}</div>}{message && <div className="error-note">{message}</div>}
 {tab === 'quiz' && <QuizTab phase={phase} question={question} presenter={presenter} player={player} seconds={seconds} canAnswer={canAnswer} submit={submit} snapshot={snapshot}/>}
 {tab === 'bingo' && <Card className="bingo-card"><div className="section-heading"><div><Pill tone="violet">YOUR PERSONAL BOARD</Pill><h2>Digital Bingo</h2><p className="muted">Get question numbers right to light up your board.</p></div><div className="line-count"><b>{player.completedLines.length}</b><span>LINES</span></div></div><div className="bingo-grid">{player.board.cells.map((cell, i) => <div key={i} className={`bingo-cell ${cell.status.toLowerCase()}`}> <span>Q{String(cell.questionNumber).padStart(2, '0')}</span><b>{cell.status === 'CORRECT' ? '✓' : cell.status === 'LOCKED' ? '×' : '·'}</b><small>{cell.status === 'PENDING' ? en.pending : cell.status === 'CORRECT' ? en.correct : en.locked}</small></div>)}</div><div className="legend"><span><i className="dot pending"/> Pending</span><span><i className="dot correct"/> Correct ✓</span><span><i className="dot locked"/> Locked ×</span></div></Card>}
 {tab === 'leaderboard' && <Card><div className="section-heading"><div><div className="eyebrow">THE TOP PLAYERS</div><h2>Quiz leaderboard</h2></div><Pill>{event?.participantCount ?? snapshot?.participants.length ?? 0} PLAYERS</Pill></div><Leaderboard items={snapshot?.leaderBoard ?? []} selfId={player.participant.id}/></Card>}
 </>}
 <Celebration trigger={celebration} label={en.correctCelebration}/>
 <HowToPlay open={showHelp} onClose={() => setShowHelp(false)}/>
 </div></Shell>
 }

/** Player-side award ceremony view (server stage drives everything). */
 function CeremonyView({ stage, awards, podium, playerId }: { stage: string; awards: any; podium: Participant[]; playerId: string }) {
 return (
 <Card className={`ceremony-view ceremony-${stage.toLowerCase().replace(/_/g, '-')}`}>
 <Celebration trigger={stage === 'FINAL_PODIUM' ? 1 : 0}/>
 {stage === 'AWARDS_READY' && <><div className="question-symbol">🏆</div><Pill tone="gold">AWARDS READY</Pill><h2>{en.ceremony.ready}</h2><p className="muted">Stay here — the host is about to start the award ceremony.</p></>}
 {stage === 'CEREMONY_INTRO' && <><div className="question-symbol">✦</div><Pill tone="gold">AWARD CEREMONY</Pill><h2>{en.ceremony.intro}</h2><p className="muted">The winners of AI Exchange 2026 will be revealed one by one.</p></>}
 {stage === 'REVEAL_BINGO_MASTER' && <AwardReveal label="BINGO MASTER" icon="▦" person={awards?.bingoMaster} empty="No Bingo winner this time."/>}
 {stage === 'REVEAL_FIRST_BINGO' && <AwardReveal label="FIRST BINGO" icon="✦" person={awards?.firstBingo} empty="No Bingo winner this time."/>}
 {stage === 'REVEAL_QUIZ_CHAMPION' && <AwardReveal label="QUIZ CHAMPION" icon="🏆" person={awards?.quizChampion} empty="—"/>}
 {stage === 'FINAL_PODIUM' && <><div className="eyebrow">FINAL PODIUM</div><h2>The winners of AI Exchange 2026</h2><PodiumView podium={podium}/><YourAwards awards={awards} playerId={playerId}/><div className="final-slogan">Find Opportunities · Adopt AI · Share & Scale · Transform Together</div></>}
 </Card>
 )
 }

function AwardReveal({ label, icon, person, empty }: { label: string; icon: string; person?: Participant | null; empty: string }) {
 return (
 <div className="ceremony-reveal" role="status">
 <div className="question-symbol">{icon}</div>
 <Pill tone="gold">{label}</Pill>
 <h2>{person ? person.name : '—'}</h2>
 {person && <p className="muted">{person.employeeId} · {person.score.toLocaleString()} pts{person.lines ? ` · ${person.lines} bingo lines` : ''}</p>}
 {!person && <p className="muted">{empty}</p>}
 </div>
 )
 }

function PodiumView({ podium }: { podium: Participant[] }) {
 // 2–1–3 layout (first place centered). Handles fewer than three players.
 const slots = [podium[1], podium[0], podium[2]]
 const places = [2, 1, 3]
 return (
 <div className="podium">
 {slots.map((p, i) => p && (
 <div key={p.id} className={`podium-slot podium-${places[i]}`} style={{ order: i + 1 }}>
 <ParticipantAvatar participant={p} size={places[i] === 1 ? 56 : 44}/>
 <b className="podium-place">{places[i] === 1 ? '1st' : places[i] === 2 ? '2nd' : '3rd'}</b>
 <span className="podium-name">{p.name}</span>
 <small>{p.score.toLocaleString()} pts</small>
 </div>
 ))}
 {slots.every(s => !s) && <p className="muted">No players joined this event.</p>}
 </div>
 )
 }

function YourAwards({ awards, playerId }: { awards: any; playerId?: string }) {
 if (!awards || !playerId) return null
 const parts: string[] = []
 if (awards.quizChampion?.id === playerId) parts.push('Quiz Champion 🏆')
 if (awards.firstBingo?.id === playerId) parts.push('First Bingo ✦')
 if (awards.bingoMaster?.id === playerId) parts.push('Bingo Master ▦')
 if (!parts.length) return null
 return <div className="player-awards"><div className="eyebrow">YOUR AWARDS</div><p className="muted">Congratulations! You won: <b>{parts.join(' · ')}</b></p></div>
 }

function podium(items: Participant[]): Participant[] { return (items ?? []).slice(0, 3) }

export function QuizTab({ phase, question, presenter, player, seconds, canAnswer, submit, snapshot }: { phase?: string; question?: any; presenter?: any; player: any; seconds: number; canAnswer: boolean; submit: (choice: number) => void; snapshot?: any }) {
 const isRevealed = phase === 'QUESTION_RESULT' || phase === 'LEADERBOARD' || phase === 'COMPLETED'
 const isCurrentQ = Boolean(snapshot?.event?.questionId && player.answerQuestionId === snapshot.event.questionId)
 const submitted = Boolean(player.answerSubmitted && isCurrentQ)
 const resultVisible = Boolean(isRevealed && submitted && isCurrentQ && player.answerResult)
 if (!question) {
 const done = phase === 'COMPLETED'
 return <Card className="question-card"><div className="question-idle"><div className="question-symbol">✦</div><Pill tone={done ? 'gold' : 'blue'}>{done ? 'EVENT COMPLETE' : presenter?.title ?? 'READY WHEN YOU ARE'}</Pill><h2>{done ? 'That’s a wrap!' : 'Stay curious.'}</h2><p>{done ? 'Thanks for playing the AI Exchange 2026.' : 'Your next quiz question will appear here.'}</p></div></Card>
 }
 return <Card className="question-card">
 <Celebration trigger={resultVisible && player.answerResult?.isCorrect ? 1 : 0} label={en.correctCelebration}/>
 <div className="question-top"><Pill>QUESTION {question.number} / {(snapshot?.questions.length ?? 24)}</Pill><div className={`timer ${seconds <= 5 ? 'urgent' : ''}`}><span>◷</span> 00:{String(seconds).padStart(2, '0')}</div></div><div className="eyebrow">{presenter?.title ?? 'AI EXCHANGE'}</div><h2>{question.text}</h2><div className="answer-grid">{question.choices.map((choice: string, index: number) => {
 const isCorrectChoice = resultVisible && index === player.answerResult?.correctIndex
 const isWrongSelected = resultVisible && !player.answerResult?.isCorrect && index === player.answerResult?.choice
 const isMine = isCorrectChoice && Boolean(player.answerResult?.isCorrect)
 return <button key={choice} disabled={!canAnswer} className={`answer-button ${isCorrectChoice ? 'answer-correct' : ''} ${isWrongSelected ? 'answer-wrong' : ''} ${isMine ? 'answer-mine' : ''}`} onClick={() => submit(index)}><span className="choice-key">{String.fromCharCode(65 + index)}</span>{choice}{isCorrectChoice && <span className="answer-mark">✓</span>}{isWrongSelected && <span className="answer-mark wrong">✕</span>}</button>
 })}</div>{submitted ? (
  resultVisible && player.answerResult && player.answerResult.isCorrect ? (
   <div className="submitted-note score-pop-card">
    <div className="score-pop-head">
     <span>✓ &nbsp;Correct!</span>
     <b className="score-pop-total">+{player.answerResult.earned.toLocaleString()} pts</b>
    </div>
    <div className="score-pop-breakdown">
     <span>Speed &amp; Base <b>+{player.answerResult.baseScore.toLocaleString()}</b></span>
     <span>·</span>
     <span>Streak 🔥 <b>+{player.answerResult.streakBonus.toLocaleString()}</b></span>
    </div>
   </div>
  ) : (
   <div className={`submitted-note ${resultVisible && player.answerResult && !player.answerResult.isCorrect ? 'wrong' : ''}`}>{resultVisible && player.answerResult && !player.answerResult.isCorrect ? '✕' : '✓'} &nbsp;{en.submitted}{resultVisible && player.answerResult && <> · Not quite. +{player.answerResult.earned} points</>}</div>
  )
 ) : phase === 'QUESTION_ACTIVE' ? <div className="muted question-hint">Choose one answer. Results are revealed by the host.</div> : <div className="waiting-note">The answer window has closed.</div>}</Card>
 }

export function Leaderboard({ items, selfId }: { items: any[]; selfId?: string }) {
 return <div className="leaderboard">{items.slice(0, 10).map((p, i) => <div className={`leader-row ${p.id === selfId ? 'self' : ''} leader-enter`} key={p.id} style={{ animationDelay: `${Math.min(i, 10) * 40}ms` }}><span className={`rank-medal rank-${i + 1}`}>{i < 3 ? ['01', '02', '03'][i] : String(i + 1).padStart(2, '0')}</span><ParticipantAvatar participant={p} size={26}/><span className="leader-name">{p.name}{p.simulated && <small> DEMO</small>}</span><span className="leader-lines">{p.lines} lines</span><b>{p.score.toLocaleString()} <small>pts</small></b></div>)}{!items.length && <p className="muted">Scores appear after the first question.</p>}</div>
 }

export { avatarById }
