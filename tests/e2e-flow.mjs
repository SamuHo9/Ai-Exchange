/**
 * End-to-end demo flow verification against the running local server.
 * Usage: node tests/e2e-flow.mjs
 * This simulates the host, a real player and mock participants over Socket.IO,
 * exercising the full lifecycle plus the error/edge cases from the audit.
 */
 import { io } from 'socket.io-client'

const URL = 'http://localhost:3001'
 const sleep = ms => new Promise(r => setTimeout(r, ms))
 let failures = 0
 const pass = (label) => console.log(` ✓ ${label}`)
 const fail = (label, detail) => { failures++; console.error(` ✗ ${label}${detail ? ` — ${detail}` : ''}`) }
 const check = (label, cond, detail) => (cond ? pass(label) : fail(label, detail))

function connect() {
 const s = io(URL, { transports: ['websocket'] })
 s.state = { lastSnapshot: null, lastEvent: {} }
 const track = (event) => (payload) => { s.state.lastEvent[event] = payload }
 s.on('snapshot', (p) => { s.state.lastSnapshot = p; track('snapshot')(p) })
 s.on('question:result', track('question:result'))
 s.on('event:completed', track('event:completed'))
 s.on('bingo:new-winner', (p) => { (s.state.lastEvent['bingo:new-winner'] ??= []).push(p) })
 return s
 }
 /** Poll the latest tracked snapshot until the predicate is true. */
 function waitFor(socket, pred, label = 'condition', timeout = 4000) {
 return new Promise((resolve, reject) => {
 const started = Date.now()
 const t = setTimeout(() => reject(new Error(`timeout waiting for ${label} (last phase=${socket.state.lastSnapshot?.event?.phase ?? 'none'})`)), timeout)
 const iv = setInterval(() => {
 if (socket.state.lastSnapshot && pred(socket.state.lastSnapshot)) { clearTimeout(t); clearInterval(iv); resolve(socket.state.lastSnapshot) }
 else if (Date.now() - started > timeout) { clearTimeout(t); clearInterval(iv); reject(new Error(`timeout: ${label}`)) }
 }, 100)
 })
 }
 function waitEvent(socket, event, timeout = 4000) {
 return new Promise((resolve, reject) => {
 if (socket.state.lastEvent[event] !== undefined) return resolve(socket.state.lastEvent[event])
 const t = setTimeout(() => reject(new Error(`timeout waiting for ${event}`)), timeout)
 socket.once(event, (payload) => { clearTimeout(t); resolve(payload) })
 })
 }
 function emitAck(socket, event, payload, timeout = 4000) {
 return new Promise((resolve) => {
 let done = false
 const finish = (value) => { if (!done) { done = true; clearTimeout(t); resolve(value ?? { ok: true, result: undefined }) } }
 const t = setTimeout(() => finish({ ok: false, error: `SCRIPT TIMEOUT: no ack for ${event}` }), timeout)
 if (payload === undefined) socket.emit(event, (value) => finish(value))
 else socket.emit(event, payload, (value) => finish(value))
 })
 }
 const phase = (snap) => snap?.event?.phase

async function main() {
 console.log('== E2E flow verification ==')
 const host = connect(); await waitEvent(host, 'snapshot')
 const screen = connect(); const screenSnap = await waitEvent(screen, 'snapshot')
 const player = connect(); await waitEvent(player, 'snapshot')

 // --- Host authentication ---
 console.log('\n[1] Host authentication')
 const badAuth = await emitAck(host, 'host:authenticate', '0000')
 check('wrong PIN rejected', badAuth?.ok === false && /Incorrect/.test(badAuth?.error ?? ''))
 const goodAuth = await emitAck(host, 'host:authenticate', '2468')
 check('correct PIN accepted', goodAuth?.ok === true)
 const initialReset = await emitAck(host, 'host:reset-demo')
 check('initial reset to clean state', initialReset?.ok === true)

 // --- Join flow ---
 console.log('\n[2] Player join + duplicate protection (idempotent)')
 const invalid = await emitAck(player, 'participant:join', { name: 'E2E Player', employeeId: 'has!symbols' })
 check('invalid participant ID rejected with clear message', invalid?.ok === false && /1–64 characters/i.test(invalid?.error ?? ''))
 // 'ABC-101' style IDs are now perfectly valid (flexible ID rules).
 const abc = await emitAck(player, 'participant:join', { name: 'ABC Ten', employeeId: 'ABC-101' })
 check('mixed letter/number ID accepted (flexible IDs)', abc?.ok === true && abc?.result?.status === 'PLAYER_CREATED')
 await emitAck(host, 'host:reset-demo') // keep the join-flow assertions below deterministic
 const join = await emitAck(player, 'participant:join', { name: 'E2E Player', employeeId: ' 045123 ' })
 check('join with padded GID succeeds (trimmed)', join?.ok === true && Boolean(join?.result?.token))
 check('join returns PLAYER_CREATED', join?.result?.status === 'PLAYER_CREATED')
 const duplicate = await emitAck(player, 'participant:join', { name: 'Dup', employeeId: '045123' })
 check('same GID resumes instead of duplicating', duplicate?.ok === true && duplicate?.result?.status === 'PLAYER_RESUMED' && duplicate.result.participant.id === join.result.participant.id)
 // Flat normalized view of the join result for the rest of the script.
 const p1 = { token: join?.result?.token, participant: join?.result?.participant }

 // Reconnect with the stored token (simulates refresh)
 const player2 = connect(); await waitFor(player2, s => Boolean(s), 'player2 snapshot')
 const rejoin = await emitAck(player2, 'participant:reconnect', p1.token)
 check('reconnect restores session', rejoin?.ok === true && rejoin?.participant?.id === p1.participant.id)
 const rejoinBad = await emitAck(player2, 'participant:reconnect', 'bogus-token')
 check('invalid token rejected', rejoinBad?.ok === false)

 // --- Add simulated participants (before event start, must be allowed) ---
 console.log('\n[3] Simulation before event')
 const add10 = await emitAck(host, 'host:add-simulated', 10)
 check('add 10 simulated players', add10?.ok === true)
 const snap1 = await waitFor(screen, s => s.event.participantCount === 11, 'screen 11 participants')
 check('screen shows 11 participants', snap1.event.participantCount === 11, `got ${snap1.event.participantCount}`)
 const simBefore = await emitAck(host, 'host:simulate-answers', { accuracy: 80 })
 check('simulate before event rejected', simBefore?.ok === false && /not available/i.test(simBefore?.error ?? ''))

 // --- Start event ---
 console.log('\n[4] Event start + state transitions')
 const startEv = await emitAck(host, 'host:start-event')
 check('start event ok', startEv?.ok === true)
 const startAgain = await emitAck(host, 'host:start-event')
 check('double start rejected', startAgain?.ok === false)
 const selectSeg = await emitAck(host, 'host:select-segment', 'p1')
 check('select segment ok', selectSeg?.ok === true)

 // --- Question lifecycle ---
 console.log('\n[5] Question lifecycle')
 const qStart = await emitAck(host, 'host:start-question')
 check('start question ok', qStart?.ok === true)
 const qStartAgain = await emitAck(host, 'host:start-question')
 check('double start rejected (active)', qStartAgain?.ok === false)

 // Player submits twice (double-click scenario)
 const a1 = await emitAck(player, 'answer:submit', { participantId: p1.participant.id, questionId: qStart.result?.id, choice: 0 })
 const a2 = await emitAck(player, 'answer:submit', { participantId: p1.participant.id, questionId: qStart.result?.id, choice: 1 })
 check('first answer accepted', a1?.ok === true)
 check('second answer rejected', a2?.ok === false && /already answered/i.test(a2?.error ?? ''))

 // Simulate mock answers
 const sim = await emitAck(host, 'host:simulate-answers', { accuracy: 80, minSeconds: 2, maxSeconds: 10 })
 check('simulate answers during active question', sim?.ok === true)
 const snap2 = await waitFor(screen, s => s.event.submittedCount >= 11, 'submitted count >= 11')
 check('submitted count updated', snap2.event.submittedCount >= 11, `got ${snap2.event.submittedCount}`)

 // Reveal (double reveal must fail)
 const reveal = await emitAck(host, 'host:reveal-answer')
 check('reveal ok', reveal?.ok === true)
 const revealAgain = await emitAck(host, 'host:reveal-answer')
 check('double reveal rejected', revealAgain?.ok === false)
 const resultSnap = await waitFor(screen, s => phase(s) === 'QUESTION_RESULT' && Boolean(s.result), 'result phase')
 check('result phase with stats', phase(resultSnap) === 'QUESTION_RESULT' && resultSnap.result && resultSnap.result.distribution.length === 4)
 check('correct percent computed', resultSnap.result.correctPercent >= 0 && resultSnap.result.correctPercent <= 100)

 // Late answer after reveal must fail
 const late = await emitAck(player, 'answer:submit', { participantId: p1.participant.id, questionId: qStart.result?.id, choice: 2 })
 check('late answer after reveal rejected', late?.ok === false)

 const lb = await emitAck(host, 'host:show-leaderboard')
 check('show leaderboard ok', lb?.ok === true)
 const lbSnap = await waitFor(screen, s => phase(s) === 'LEADERBOARD', 'leaderboard phase')
 check('leaderboard phase', phase(lbSnap) === 'LEADERBOARD')

 // --- Next question ---
 console.log('\n[6] Next question + next presenter')
 const next = await emitAck(host, 'host:next-question')
 check('next question ok', next?.ok === true)
 const nextSnap = await waitFor(screen, s => phase(s) === 'PRESENTATION', 'presentation phase', 6000)
 check('back to presentation with next question preview', phase(nextSnap) === 'PRESENTATION', `got ${phase(nextSnap)}`)

 // Play through remaining questions quickly
 for (let i = 0; i < 6; i++) {
 const s = await emitAck(host, 'host:start-question')
 if (s?.ok !== true) break
 await emitAck(host, 'host:simulate-answers', { accuracy: 90, minSeconds: 1, maxSeconds: 5 })
 await emitAck(host, 'host:reveal-answer')
 const n = await emitAck(host, 'host:next-question')
 if (n?.ok !== true) { break }
 }
 const after = screen.state.lastSnapshot
 check('event progressed through questions', after && ['PRESENTATION', 'QUESTION_RESULT', 'LEADERBOARD', 'COMPLETED'].includes(phase(after)), `got ${phase(after)}`)

 // --- End event + awards ---
 console.log('\n[7] End event + final awards')
 const endEv = await emitAck(host, 'host:end-event')
 check('end event ok', endEv?.ok === true)
 const endAgain = await emitAck(host, 'host:end-event')
 check('double end rejected', endAgain?.ok === false)
 const completedSnap = await waitFor(screen, s => phase(s) === 'COMPLETED', 'completed phase')
 check('completed phase', phase(completedSnap) === 'COMPLETED')
 check('awards included in snapshot', completedSnap.awards && completedSnap.awards.quizChampion, JSON.stringify(completedSnap.awards).slice(0, 120))
 const awardsAgain = await emitAck(host, 'host:get-awards')
 check('get-awards stable after refresh', awardsAgain?.ok === true && JSON.stringify(awardsAgain.awards) === JSON.stringify(completedSnap.awards))
 const joinAfter = await emitAck(player, 'participant:join', { name: 'Late', employeeId: '610014' })
 check('join after completion rejected', joinAfter?.ok === false && /ended/i.test(joinAfter?.error ?? ''))

 // --- Reset ---
 console.log('\n[8] Reset demo')
 const reset = await emitAck(host, 'host:reset-demo')
 check('reset ok', reset?.ok === true)
 const resetSnap = await waitFor(screen, s => phase(s) === 'WAITING' && s.event.participantCount === 0, 'reset to waiting', 6000)
 check('back to WAITING, 0 participants', phase(resetSnap) === 'WAITING' && resetSnap.event.participantCount === 0, `phase=${phase(resetSnap)} participants=${resetSnap.event.participantCount}`)
 check('awards cleared after reset', resetSnap.awards === null)

 // Stale player session must be cleared (player2 still connected with old token)
 const stale = await emitAck(player2, 'participant:reconnect', p1.token)
 check('stale session invalidated after reset', stale?.ok === false)
 // New join works again
 const rejoinFresh = await emitAck(player, 'participant:join', { name: 'Fresh', employeeId: '045123' })
 check('join works after reset (fresh player for the GID)', rejoinFresh?.ok === true && rejoinFresh?.result?.status === 'PLAYER_CREATED')

 // --- Host actions while disconnected from auth (new socket, no PIN) ---
 console.log('\n[9] Host gating')
 const guest = connect(); await waitFor(guest, s => Boolean(s), 'guest snapshot')
 const guestAction = await emitAck(guest, 'host:start-event')
 check('host action without PIN rejected', guestAction?.ok === false)
 guest.close()

 console.log(failures === 0 ? '\n== ALL E2E CHECKS PASSED ==\n' : `\n== ${failures} E2E CHECK(S) FAILED ==\n`)
 host.close(); screen.close(); player.close(); player2.close()
 process.exit(failures === 0 ? 0 : 1)
 }

main().catch(e => { console.error('E2E script error:', e); process.exit(2) })
