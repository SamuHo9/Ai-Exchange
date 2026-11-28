import express from 'express'
 import cors from 'cors'
 import { existsSync } from 'node:fs'
 import { createServer } from 'node:http'
 import { resolve } from 'node:path'
 import { Server, Socket } from 'socket.io'
 import {
 setIo, getSnapshot, joinPlayer, reconnectPlayer, playerView, answer, startEvent, selectSegment,
 startQuestion, stopTimer, resumeTimer, reveal, showLeaderboard, nextQuestion, endEvent, resetDemo,
 addSimulated, removeSimulated, simulateAnswers, eventState, awards, emitSnapshot, scheduleSnapshot,
 startCeremony, advanceCeremony, skipCeremony, restartCeremony, updateAvatar,
 } from './services/gameService'
 import {
 createPresenter, updatePresenter, deletePresenter, createQuestion, updateQuestion,
 removeQuestion, moveQuestion, renumberQuestions,
 } from './services/catalogService'

const app = express()
 app.use(cors())
 app.use(express.json())
 app.get('/api/health', (_req, res) => res.json({ ok: true, mode: 'local-demo' }))
 const server = createServer(app)
 const io = new Server(server, { cors: { origin: true } })
 setIo(io)
 const hostOnly = (socket: Socket, callback?: (result: unknown) => void) => {
 if (socket.data.host === true) return true
 const error = 'Authenticate with the demo host PIN first.'
 socket.emit('action:error', error)
 callback?.({ ok: false, error })
 return false
 }
 /**
 * Run a host action and acknowledge with { ok, result } or { ok: false, error }
 * via the Socket.IO acknowledgement callback. Every host control goes through
 * this wrapper so the client always receives exactly one acknowledgement and
 * can show loading/error states reliably (no fire-and-forget actions).
 */
 /**
 * Normalize a Socket.IO handler for host actions. Socket.IO passes client
 * arguments positionally, so both calling conventions must be supported:
 * - emit(event, payload, ack) -> (payload, callback)
 * - emit(event, ack) -> (callback) (no-payload actions)
 */
 const hostAction = (socket: Socket, name: string, action: (payload?: unknown) => unknown, opts?: { broadcast?: boolean }) => (...args: unknown[]) => {
 let payload: unknown = undefined
 let callback: ((result: unknown) => void) | undefined
 if (typeof args[args.length - 1] === 'function') {
 callback = args[args.length - 1] as (result: unknown) => void
 payload = args.length > 1 ? args[0] : undefined
 }
 if (!hostOnly(socket, callback)) return
 try { const result = action(payload); if (opts?.broadcast) emitSnapshot(); callback?.({ ok: true, result }) }
 catch (error) { const message = error instanceof Error ? error.message : 'Action failed'; console.error(`[host:${name}]`, message); callback?.({ ok: false, error: message }) }
 }
 const HOST_PIN = process.env.HOST_PIN ?? '2468'
 io.on('connection', socket => {
 socket.emit('snapshot', getSnapshot(false))
 socket.on('host:authenticate', (pin: string, callback?: (result: unknown) => void) => { if (pin === HOST_PIN) { socket.data.host = true; socket.join('hosts'); socket.emit('host:authenticated', true); socket.emit('snapshot', getSnapshot(true)); callback?.({ ok: true }) } else { socket.emit('action:error', 'Incorrect demo host PIN.'); callback?.({ ok: false, error: 'Incorrect demo host PIN.' }) } })
 socket.on('participant:join', (payload, callback) => {
 try {
 const joined = joinPlayer(payload?.name ?? '', payload?.employeeId ?? '', false, payload?.avatar, payload?.pin)
 // Rejection shapes carry a clear, user-friendly message (the status is
 // included so clients can localize if needed).
 if (!('participant' in joined)) {
 const status = joined.status
 const error = status === 'INVALID_ID'
 ? 'A valid participant ID is 1–64 characters of letters, numbers, spaces, hyphens, underscores or dots (leading zeroes are preserved).'
 : status === 'PIN_REQUIRED'
 ? 'This ID is protected with a PIN. Enter your 1–6 digit PIN to log back in.'
 : status === 'INVALID_PIN'
 ? 'Invalid or incorrect PIN. Enter 1–6 numeric digits matching this participant ID.'
 : 'This event has ended. Ask the host to reset the demo to join again.'
 return callback?.({ ok: false, status, error })
 }
 socket.data.participantId = joined.participant.id
 socket.join(`player:${joined.participant.id}`)
 // Nested `result` matches every other acknowledgement (Ack<T> shape).
 callback?.({ ok: true, result: { status: joined.status === 'PLAYER_CREATED' ? 'PLAYER_CREATED' : 'PLAYER_RESUMED', token: joined.token, participant: joined.participant, avatar: joined.avatar } })
 socket.emit('participant:state', playerView(joined.participant.id))
 scheduleSnapshot()
 } catch (error) { callback?.({ ok: false, error: error instanceof Error ? error.message : 'Could not join.' }) }
 })
 socket.on('participant:reconnect', (token: string, callback) => { const restored = reconnectPlayer(token); if (!restored) return callback?.({ ok: false, error: 'Session not found. Join again to start a new demo session.' }); socket.data.participantId = restored.participant.id; socket.join(`player:${restored.participant.id}`); callback?.({ ok: true, ...restored }); socket.emit('participant:state', playerView(restored.participant.id)) })
 socket.on('participant:subscribe', (id: string) => { if (playerView(id)) { socket.join(`player:${id}`); socket.emit('participant:state', playerView(id)) } })
 socket.on('participant:avatar', (payload, callback) => {
 try {
 const participantId = typeof payload?.participantId === 'string' ? payload.participantId : ''
 if (!participantId) return callback?.({ ok: false, error: 'Unknown participant.' })
 if (socket.data.participantId && socket.data.participantId !== participantId) return callback?.({ ok: false, error: 'Session mismatch. Please refresh and rejoin.' })
 const result = updateAvatar(participantId, payload)
 callback?.({ ok: true, result })
 } catch (error) { callback?.({ ok: false, error: error instanceof Error ? error.message : 'Avatar update failed' }) }
 })
socket.on('answer:submit', (payload, callback) => { try { if (socket.data.participantId && payload?.participantId !== socket.data.participantId) return callback?.({ ok: false, error: 'Session mismatch. Please refresh and rejoin.' }); const result = answer(payload?.participantId, payload?.questionId, payload?.choice); callback?.({ ok: true, player: result }) } catch (error) { callback?.({ ok: false, error: error instanceof Error ? error.message : 'Answer failed' }) } })
 socket.on('host:start-event', hostAction(socket, 'startEvent', startEvent))
 socket.on('host:select-segment', hostAction(socket, 'selectSegment', (payload: unknown) => selectSegment(String(payload))))
 socket.on('host:start-question', hostAction(socket, 'startQuestion', (payload: unknown) => startQuestion(payload ? String(payload) : undefined)))
 socket.on('host:stop-timer', hostAction(socket, 'stopTimer', stopTimer))
 socket.on('host:resume-timer', hostAction(socket, 'resumeTimer', resumeTimer))
 socket.on('host:reveal-answer', hostAction(socket, 'revealAnswer', reveal))
 socket.on('host:show-leaderboard', hostAction(socket, 'showLeaderboard', showLeaderboard))
 socket.on('host:next-question', hostAction(socket, 'nextQuestion', nextQuestion))
 socket.on('host:end-event', hostAction(socket, 'endEvent', endEvent))
 socket.on('host:reset-demo', hostAction(socket, 'resetDemo', resetDemo))
 socket.on('host:add-simulated', hostAction(socket, 'addSimulated', (payload: unknown) => addSimulated(Number(payload) || 10)))
 socket.on('host:remove-simulated', hostAction(socket, 'removeSimulated', removeSimulated))
 socket.on('host:simulate-answers', hostAction(socket, 'simulateAnswers', (payload: any) => simulateAnswers(Number(payload?.accuracy) || 60, Number(payload?.minSeconds) || 2, Number(payload?.maxSeconds) || 18)))
 // Emergency content management (host-gated, server-validated, broadcast).
 socket.on('host:presenter-create', hostAction(socket, 'presenterCreate', (payload: unknown) => createPresenter(payload), { broadcast: true }))
 socket.on('host:presenter-update', hostAction(socket, 'presenterUpdate', (payload: any) => updatePresenter(String(payload?.id ?? ''), payload), { broadcast: true }))
 socket.on('host:presenter-delete', hostAction(socket, 'presenterDelete', (payload: any) => { const result = deletePresenter(String(payload?.id ?? '')); renumberQuestions(); return result }, { broadcast: true }))
 socket.on('host:question-create', hostAction(socket, 'questionCreate', (payload: unknown) => createQuestion(payload), { broadcast: true }))
 socket.on('host:question-update', hostAction(socket, 'questionUpdate', (payload: any) => updateQuestion(String(payload?.id ?? ''), payload), { broadcast: true }))
 socket.on('host:question-delete', hostAction(socket, 'questionDelete', (payload: any) => { const result = removeQuestion(String(payload?.id ?? '')); renumberQuestions(); return result }, { broadcast: true }))
 socket.on('host:question-move', hostAction(socket, 'questionMove', (payload: any) => moveQuestion(String(payload?.id ?? ''), payload?.direction === 'up' ? 'up' : 'down'), { broadcast: true }))
 // Award ceremony (host-gated, deterministic, server-controlled stages).
 socket.on('host:ceremony-start', hostAction(socket, 'startCeremony', startCeremony))
 socket.on('host:ceremony-advance', hostAction(socket, 'advanceCeremony', advanceCeremony))
 socket.on('host:ceremony-skip', hostAction(socket, 'skipCeremony', skipCeremony))
 socket.on('host:ceremony-restart', hostAction(socket, 'restartCeremony', restartCeremony))
 socket.on('host:get-awards', (callback) => { if (!hostOnly(socket, callback)) return; const snapshot = getSnapshot(); callback?.({ ok: true, awards: snapshot.awards ?? awards() }) })
 socket.on('disconnect', () => scheduleSnapshot(300))
 })
 const distDir = resolve('dist')
 if (existsSync(resolve(distDir, 'index.html'))) {
  app.use(express.static(distDir))
  app.get('*', (_req, res) => res.sendFile(resolve(distDir, 'index.html')))
 }
 const port = Number(process.env.PORT ?? 3001)
 server.listen(port, () => console.log(`AI Exchange local game server listening on http://localhost:${port}`))
