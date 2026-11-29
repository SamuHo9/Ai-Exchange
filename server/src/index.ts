import express from 'express'
 import cors from 'cors'
 import { timingSafeEqual } from 'node:crypto'
 import { existsSync, readFileSync } from 'node:fs'
 import { createServer } from 'node:http'
 import { resolve } from 'node:path'
 import { fileURLToPath } from 'node:url'

 // Load .env from project root when present (without overriding existing process.env)
 try {
  const envPath = fileURLToPath(new URL('../../.env', import.meta.url))
  if (existsSync(envPath)) {
   for (const rawLine of readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const eq = line.indexOf('=')
    if (eq <= 0) continue
    const key = line.slice(0, eq).trim()
    const val = line.slice(eq + 1).trim().replace(/^['"]|['"]$/g, '')
    if (!(key in process.env)) process.env[key] = val
   }
  }
 } catch { /* ignore .env read errors */ }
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
 import { db, getAvatarMedia } from './repositories/database'

const ALLOWED_ORIGINS = process.env.ALLOWED_ORIGINS
 ? process.env.ALLOWED_ORIGINS.split(',').map(s => s.trim()).filter(Boolean)
 : null
 const corsOrigin = ALLOWED_ORIGINS && ALLOWED_ORIGINS.length > 0 ? ALLOWED_ORIGINS : true

const app = express()
 app.set('trust proxy', 1)
 app.use(cors({ origin: corsOrigin }))
 app.use(express.json({ limit: '512kb' }))
 app.get('/api/health', (_req, res) => res.json({ ok: true, mode: process.env.NODE_ENV === 'production' ? 'production' : 'local-demo' }))
 app.get('/api/avatar/:id', (req, res) => {
  const media = getAvatarMedia(req.params.id)
  if (!media) { res.status(404).end(); return }
  res.setHeader('Content-Type', media.mime)
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Content-Security-Policy', "default-src 'none'")
  res.send(media.data)
 })
 const server = createServer(app)
 const io = new Server(server, {
  cors: { origin: corsOrigin },
  pingTimeout: 30000,
  pingInterval: 15000,
 })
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
 const IS_PROD = process.env.NODE_ENV === 'production'
 const HOST_PIN = process.env.HOST_PIN ?? (IS_PROD ? '' : '2468')
 if (IS_PROD && !HOST_PIN) console.warn('[security] HOST_PIN is not set in production mode; host login is disabled.')

 const safeEqual = (a: string, b: string) => {
  const ba = Buffer.from(a, 'utf8')
  const bb = Buffer.from(b, 'utf8')
  return ba.length === bb.length && timingSafeEqual(ba, bb)
 }
 let hostFailCount = 0
 let hostLockedUntil = 0
 const checkSocketRate = (socket: Socket, bucket: string, maxPerWindow: number, windowMs: number) => {
  const now = Date.now()
  const rates: Record<string, { count: number; resetAt: number }> = (socket.data.rates ??= {})
  const entry = rates[bucket]
  if (!entry || now >= entry.resetAt) {
   rates[bucket] = { count: 1, resetAt: now + windowMs }
   return true
  }
  if (entry.count >= maxPerWindow) return false
  entry.count += 1
  return true
 }

 io.on('connection', socket => {
 socket.emit('snapshot', getSnapshot(false))
 socket.on('host:authenticate', (pin: string, callback?: (result: unknown) => void) => {
  if (!HOST_PIN) {
   const msg = 'Host login is disabled because HOST_PIN is not configured.'
   socket.emit('action:error', msg); callback?.({ ok: false, error: msg }); return
  }
  if (Date.now() < hostLockedUntil) {
   const msg = 'Too many failed host PIN attempts. Wait 30 seconds and try again.'
   socket.emit('action:error', msg); callback?.({ ok: false, error: msg }); return
  }
  if (typeof pin === 'string' && safeEqual(pin, HOST_PIN)) {
   hostFailCount = 0; hostLockedUntil = 0
   socket.data.host = true; socket.join('hosts'); socket.emit('host:authenticated', true); socket.emit('snapshot', getSnapshot(true)); callback?.({ ok: true })
  } else {
   hostFailCount += 1
   if (hostFailCount >= 5) { hostLockedUntil = Date.now() + 30_000; hostFailCount = 0 }
   socket.emit('action:error', 'Incorrect demo host PIN.'); callback?.({ ok: false, error: 'Incorrect demo host PIN.' })
  }
 })
 socket.on('participant:join', (payload, callback) => {
 try {
 if (!checkSocketRate(socket, 'join', 10, 10_000)) return callback?.({ ok: false, error: 'Too many join attempts. Please wait a moment.' })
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
 if (typeof payload?.avatarData === 'string' && typeof payload?.avatarMime === 'string') {
  try { updateAvatar(joined.participant.id, { avatarData: payload.avatarData, avatarMime: payload.avatarMime }) } catch { /* ignore invalid photo on join fallback */ }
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
 socket.on('participant:subscribe', (id: string) => { if (!socket.data.participantId || socket.data.participantId !== id) return; const view = playerView(id); if (view) { socket.join(`player:${id}`); socket.emit('participant:state', view) } })
 socket.on('participant:avatar', (payload, callback) => {
 try {
 if (!checkSocketRate(socket, 'avatar', 5, 10_000)) return callback?.({ ok: false, error: 'Too many avatar updates. Please wait a moment.' })
 const participantId = typeof payload?.participantId === 'string' ? payload.participantId : ''
 if (!participantId) return callback?.({ ok: false, error: 'Unknown participant.' })
 if (!socket.data.participantId || socket.data.participantId !== participantId) return callback?.({ ok: false, error: 'Session mismatch. Please refresh and rejoin.' })
 const result = updateAvatar(participantId, payload)
 callback?.({ ok: true, result })
 } catch (error) { callback?.({ ok: false, error: error instanceof Error ? error.message : 'Avatar update failed' }) }
 })
socket.on('answer:submit', (payload, callback) => { try { if (!checkSocketRate(socket, 'answer', 5, 5_000)) return callback?.({ ok: false, error: 'Too many answer requests. Please wait a moment.' }); if (!socket.data.participantId || payload?.participantId !== socket.data.participantId) return callback?.({ ok: false, error: 'Session mismatch. Please refresh and rejoin.' }); const result = answer(payload?.participantId, payload?.questionId, payload?.choice); callback?.({ ok: true, player: result }) } catch (error) { callback?.({ ok: false, error: error instanceof Error ? error.message : 'Answer failed' }) } })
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
 const distDir = fileURLToPath(new URL('../../dist', import.meta.url))
 if (existsSync(resolve(distDir, 'index.html'))) {
  app.use(express.static(distDir))
  app.get('*', (_req, res) => res.sendFile(resolve(distDir, 'index.html')))
 }
 const port = Number(process.env.PORT ?? 3001)
 const host = process.env.HOST ?? '0.0.0.0'
 server.listen(port, host, () => console.log(`AI Exchange game server listening on http://${host}:${port}`))

 const shutdown = (signal: string) => {
  console.log(`[server] ${signal} received, closing cleanly...`)
  io.close()
  server.close(() => {
   try { db.close() } catch { /* ignore */ }
   process.exit(0)
  })
  setTimeout(() => { try { db.close() } catch { /* ignore */ }; process.exit(1) }, 5000).unref()
 }
 process.on('SIGINT', () => shutdown('SIGINT'))
 process.on('SIGTERM', () => shutdown('SIGTERM'))
