import { createHash, randomUUID, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
 import { createBoard, markBoard, newCompletedLines } from './bingoService'
 import { bingoLeaderboard, quizLeaderboard, selectAwards } from './leaderboardService'
 import { scoreAnswer } from './scoringService'
 import { CEREMONY_ORDER, assertHostAction } from './eventStateService'
 import { sanitizeAvatarId, setAvatar } from './avatarService'
 import {
 allParticipants, addLine, clearGame, db, deactivateParticipant, deleteAvatarMedia, getAnswer, getAnswerCount, getAvatarMedia,
 getEvent, getParticipant, getParticipantByEmployee, getParticipantCount, getParticipantRank, getPlayer, getSessionByParticipant,
 getSimulatedCount, getQuestion, getUnansweredParticipants, hasAnswer, insertParticipant, listAnswers, listPlayedQuestionIds,
 listPresenters, listQuestions, listWins, participantForToken, putAnswer, putEvent, saveBoard, upsertSession, updateParticipantPin, updateScore,
 } from '../repositories/database'
 import type { AwardCeremonyStage, EventSession, Phase } from '../types/domain'

let timer: ReturnType<typeof setTimeout> | null = null
 let snapshotTimer: ReturnType<typeof setTimeout> | null = null
 let ioRef: any
 let snapshotCache: { publicData: ReturnType<typeof computeSnapshotData>; hostQuestions: ReturnType<typeof questions>; publicQuestions: ReturnType<typeof questions> } | null = null
 const invalidateSnapshot = () => { snapshotCache = null }
 const now = () => Date.now()
 const event = () => getEvent() as EventSession
 const setEvent = (e: EventSession) => { putEvent(e); invalidateSnapshot() }
 const emitAll = () => {
 if (snapshotTimer) { clearTimeout(snapshotTimer); snapshotTimer = null }
 invalidateSnapshot()
 if (!ioRef) return
 ioRef.emit('snapshot', getSnapshot(false))
 ioRef.to?.('hosts')?.emit('snapshot', getSnapshot(true))
 }
 /** Coalesce high-frequency broadcasts (join, answer, disconnect) so 500 concurrent users do not cause an O(N^2) broadcast storm. */
 export const scheduleSnapshot = (delayMs = 500) => {
 invalidateSnapshot()
 if (!ioRef || snapshotTimer) return
 snapshotTimer = setTimeout(() => {
  snapshotTimer = null
  emitAll()
 }, delayMs)
 }

/** Authoritative catalog (server-owned in SQLite). */
 export const presenters = () => listPresenters().map(p => ({ id: p.id, name: p.name, title: p.title, order: p.orderIdx }))
 export const questions = () => listQuestions().map(q => ({ id: q.id, number: q.number, presenterId: q.presenterId, text: q.text, choices: q.choices, correctIndex: q.correctIndex, explanation: q.explanation, timeLimit: q.timeLimit, maxScore: q.maxScore, order: q.orderIdx }))
const answerStats = (questionId: string) => {
 const answers = listAnswers(questionId)
 const distribution = [0, 1, 2, 3].map(choice => ({ choice, count: answers.filter(a => a.choice === choice).length }))
 const q = getQuestion(questionId)
 const correctCount = answers.filter(a => a.correct).length
 const fastest = answers.filter(a => a.correct).sort((a, b) => a.responseMs - b.responseMs)[0]
 const fastestName = fastest ? getParticipant(fastest.participantId)?.name ?? null : null
 return { distribution, correctPercent: answers.length ? Math.round(correctCount / answers.length * 100) : 0, fastest: fastestName, correctIndex: q?.correctIndex ?? 0, explanation: q?.explanation ?? '' }
 }
 const finalizeAnswer = (participantId: string, choice: number | null, at: number, timedOut = false, skipPlayerPush = false, preloadedEvent?: EventSession, preloadedQuestion?: ReturnType<typeof getQuestion>) => {
 const e = preloadedEvent ?? event(); const q = preloadedQuestion ?? getQuestion(e.questionId ?? '')
 if (!q || hasAnswer(participantId, q.id)) return false
 const p = getParticipant(participantId); if (!p) return false
 const responseMs = Math.max(0, Math.min(q.timeLimit * 1000, at - (e.startedAt ?? at)))
 const acceptedAt = Math.max(e.startedAt ?? at, Math.min(at, e.deadline ?? at))
 const correct = !timedOut && choice === q.correctIndex
 const remaining = Math.max(0, q.timeLimit * 1000 - responseMs)
 const earned = scoreAnswer(correct, remaining, q.timeLimit * 1000, p.streak)
 putAnswer({ participantId, questionId: q.id, choice, submittedAt: timedOut ? null : acceptedAt, responseMs: timedOut ? 0 : responseMs, correct, baseScore: earned.baseScore, streakBonus: earned.streakBonus, earned: earned.earned })
 updateScore(p.id, p.score + earned.earned, earned.streak, p.responseMs + (timedOut ? 0 : responseMs), p.correctCount + Number(correct))
 const player = getPlayer(p.id)!
 const cells = markBoard(player.board.cells, q.number, correct, at)
 const previous = player.completedLines
 const fresh = newCompletedLines(cells, previous)
 const lines = [...previous, ...fresh]
 saveBoard(p.id, cells, lines)
 for (const line of fresh) addLine(p.id, line, at)
 if (fresh.length) {
 const win = { participantId: p.id, name: p.name, lineCount: fresh.length, at }
 ioRef?.emit('bingo:new-winner', win)
 }
 if (!skipPlayerPush) ioRef?.to(`player:${p.id}`).emit('participant:state', playerView(p.id, false))
 return true
 }
 const closeQuestion = () => {
 const e = event(); if (e.phase !== 'QUESTION_ACTIVE' || !e.questionId) return
 if (timer) clearTimeout(timer); timer = null
 const q = getQuestion(e.questionId)!
 const unanswered = getUnansweredParticipants(q.id)
 if (unanswered.length) {
  const tx = db.transaction(() => {
   for (const p of unanswered) finalizeAnswer(p.id, null, e.deadline ?? now(), true, true, e, q)
  })
  tx()
 }
 const updated: EventSession = { ...event(), phase: 'QUESTION_RESULT', timerRunning: false, deadline: null, remainingMs: null }
 setEvent(updated)
 const stats = answerStats(q.id)
 ioRef?.emit('question:result', { ...stats, questionId: q.id })
 if (ioRef?.sockets?.sockets) {
  for (const [, s] of ioRef.sockets.sockets) {
   const pid = s.data?.participantId
   if (pid) {
    const view = playerView(pid, false)
    if (view) s.emit('participant:state', view)
   }
  }
 }
 emitAll()
 }
 const schedule = () => {
 if (timer) clearTimeout(timer); timer = null
 const e = event()
 if (e.phase !== 'QUESTION_ACTIVE' || !e.timerRunning || !e.deadline) return
 timer = setTimeout(closeQuestion, Math.max(0, e.deadline - now()))
 }
 const publicEvent = () => {
 const e = event(); const connected = ioRef?.engine?.clientsCount ?? 0
 const current = e.phase === 'QUESTION_ACTIVE' && e.timerRunning ? Math.max(0, (e.deadline ?? now()) - now()) : e.remainingMs
 const playedQuestionIds = listPlayedQuestionIds()
 return { ...e, remainingMs: current, connectedCount: connected, participantCount: getParticipantCount(), simulatedCount: getSimulatedCount(), submittedCount: e.questionId ? getAnswerCount(e.questionId) : 0, playedQuestionIds }
 }
 const computeSnapshotData = () => {
 const e = event()
 const participants = allParticipants()
 const board = quizLeaderboard(participants)
 const totalBingoLines = participants.reduce((s, p) => s + (p.lines ?? 0), 0)
 const rawWins = listWins()
 const groupedWins: { participantId: string; name: string; lineCount: number; at: number }[] = []
 for (const w of rawWins) {
  const prev = groupedWins[groupedWins.length - 1]
  if (prev && prev.participantId === w.participantId && prev.at === w.at) {
   prev.lineCount += 1
  } else {
   groupedWins.push({ participantId: w.participantId, name: w.name, lineCount: 1, at: w.at })
  }
 }
 return {
  event: { ...publicEvent(), totalBingoLines },
  participants: participants.slice(0, 50),
  leaderBoard: board.slice(0, 20),
  bingoLeaderboard: bingoLeaderboard(participants).slice(0, 20),
  presenters: presenters(),
  winners: groupedWins,
  result: e.phase === 'QUESTION_RESULT' || e.phase === 'LEADERBOARD' ? (e.questionId ? { ...answerStats(e.questionId), questionId: e.questionId } : null) : null,
  awards: e.phase === 'COMPLETED' ? selectAwards(participants, rawWins) : null,
 }
 }
 const buildSnapshotCache = () => {
 const publicData = computeSnapshotData()
 const hostQuestions = questions()
 const publicQuestions = hostQuestions.map(q => ({ ...q, correctIndex: -1 }))
 snapshotCache = { publicData, hostQuestions, publicQuestions }
 return snapshotCache
 }
 export const getSnapshot = (includeSecrets = false) => {
 const cached = snapshotCache ?? buildSnapshotCache()
 const e = cached.publicData.event
 const remainingMs = e.phase === 'QUESTION_ACTIVE' && e.timerRunning ? Math.max(0, (e.deadline ?? now()) - now()) : e.remainingMs
 const connectedCount = ioRef?.engine?.clientsCount ?? 0
 return {
  ...cached.publicData,
  event: { ...e, remainingMs, connectedCount },
  questions: includeSecrets ? cached.hostQuestions : cached.publicQuestions,
 }
 }
 export const reconnectPlayer = (token: string) => { const row = participantForToken(token); return row ? getPlayer(row.participantId) : null }
 export type JoinStatus = 'PLAYER_CREATED' | 'PLAYER_RESUMED' | 'PLAYER_ALREADY_ACTIVE' | 'INVALID_ID' | 'INVALID_PIN' | 'PIN_REQUIRED' | 'EVENT_NOT_ACTIVE'
 export type JoinSuccess = { status: 'PLAYER_CREATED' | 'PLAYER_RESUMED' | 'PLAYER_ALREADY_ACTIVE'; token: string; participant: any; board: { cells: any[] }; completedLines: number[]; avatar: string }
 export type JoinRejection = { status: 'INVALID_ID' | 'INVALID_PIN' | 'PIN_REQUIRED' | 'EVENT_NOT_ACTIVE' }
 export type JoinResult = JoinSuccess | JoinRejection

/**
 * Flexible participant identifier (replaces the old 6-digit numeric GID).
 * - Trimmed, never converted to a number (leading zeroes preserved as text).
 * - 1-64 characters; letters, numbers and the separators - _ . and spaces.
 * - Matching is CASE-INSENSITIVE (a case-folded unique index guards the DB).
 */
 export const ID_MAX_LENGTH = 64
 export const ID_PATTERN = /^[\p{L}\p{N}][\p{L}\p{N} ._\-]*$/u
 export const PIN_PATTERN = /^\d{1,6}$/
 export const normalizeParticipantId = (raw: unknown) => (typeof raw === 'string' ? raw.trim().slice(0, ID_MAX_LENGTH) : '')
 export const isValidParticipantId = (id: string) => Boolean(id) && id.length <= ID_MAX_LENGTH && ID_PATTERN.test(id)
 export const normalizePin = (raw: unknown) => (typeof raw === 'string' || typeof raw === 'number' ? String(raw).trim() : '')
 export const isValidPin = (pin: string) => PIN_PATTERN.test(pin)
 export const MAX_PARTICIPANTS = Number(process.env.MAX_PARTICIPANTS ?? 1500)
 const pinFailures = new Map<string, { count: number; lockedUntil: number }>()
 const hashPin = (_participantId: string, pin: string) => {
  const salt = randomBytes(16).toString('hex')
  const derived = scryptSync(pin, salt, 32).toString('hex')
  return `scrypt:${salt}:${derived}`
 }
 const verifyPin = (participantId: string, pin: string, storedHash: string): boolean => {
  if (!storedHash) return false
  if (storedHash.startsWith('scrypt:')) {
   const parts = storedHash.split(':')
   if (parts.length !== 3) return false
   const derived = scryptSync(pin, parts[1], 32)
   const expected = Buffer.from(parts[2], 'hex')
   return derived.length === expected.length && timingSafeEqual(derived, expected)
  }
  // Legacy sha256 fallback
  const legacy = Buffer.from(createHash('sha256').update(`${participantId}:${pin}`).digest('hex'), 'hex')
  const expected = Buffer.from(storedHash, 'hex')
  return legacy.length === expected.length && timingSafeEqual(legacy, expected)
 }

const resumeSession = (participantId: string) => {
 let row = getSessionByParticipant(participantId)
 if (!row) { const token = randomBytes(32).toString('hex'); upsertSession(token, participantId); row = { token, participantId } }
 return row.token
 }

/**
 * Idempotent join:
 * - new valid identifier -> PLAYER_CREATED
 * - existing identifier -> PLAYER_RESUMED (or PLAYER_ALREADY_ACTIVE on a race) —
 * the player is NEVER duplicated; the session token is taken over so the
 * latest browser/session wins. If the player set a 1-6 digit PIN, it must match.
 * - invalid identifier -> INVALID_ID
 * - invalid or wrong PIN -> INVALID_PIN / PIN_REQUIRED
 * - finished event -> EVENT_NOT_ACTIVE
 */
 export const joinPlayer = (name: string, employeeId: string, simulated = false, avatar?: unknown, pin?: unknown): JoinResult => {
 const id = normalizeParticipantId(employeeId)
 const cleanName = name.trim()
 const cleanPin = normalizePin(pin)
 if (event().phase === 'COMPLETED') return { status: 'EVENT_NOT_ACTIVE' }
 if (!simulated && !isValidParticipantId(id)) return { status: 'INVALID_ID' }
 if (!simulated && cleanPin && !isValidPin(cleanPin)) return { status: 'INVALID_PIN' }
 // Without a name the participant is displayed by their identifier.
 const displayName = cleanName || (simulated ? employeeId : id)

 const existing = getParticipantByEmployee(id)
 if (existing) {
  if (!simulated && existing.pinHash) {
   const key = id.toLowerCase()
   const failState = pinFailures.get(key)
   if (failState && failState.lockedUntil > now()) return { status: 'INVALID_PIN' }
   if (!cleanPin) return { status: 'PIN_REQUIRED' }
   if (!verifyPin(existing.id, cleanPin, existing.pinHash)) {
    const nextCount = (failState?.count ?? 0) + 1
    pinFailures.set(key, { count: nextCount, lockedUntil: nextCount >= 5 ? now() + 60_000 : 0 })
    return { status: 'INVALID_PIN' }
   }
   pinFailures.delete(key)
  }
  return { status: 'PLAYER_RESUMED', token: resumeSession(existing.id), ...getPlayer(existing.id)!, avatar: participantAvatar(existing.id) }
 }

 if (getParticipantCount() >= MAX_PARTICIPANTS) throw new Error('This event has reached the maximum participant capacity.')
 const pid = randomUUID(); const token = randomBytes(32).toString('hex')
 const pinHash = !simulated && cleanPin ? hashPin(pid, cleanPin) : ''
 try {
 insertParticipant({ id: pid, name: displayName, employeeId: id, simulated, joinedAt: now() }, token, createBoard(questions().map(q => q.number)), sanitizeAvatarId(avatar), pinHash)
 } catch (error: any) {
 // A concurrent join won the unique-index race: resume the winning record instead of failing.
 if (error?.code === 'SQLITE_CONSTRAINT_UNIQUE') {
 const winner = getParticipantByEmployee(id)
 if (winner) {
  if (!simulated && winner.pinHash && (!cleanPin || !verifyPin(winner.id, cleanPin, winner.pinHash))) return { status: 'INVALID_PIN' }
  return { status: 'PLAYER_ALREADY_ACTIVE', token: resumeSession(winner.id), ...getPlayer(winner.id)!, avatar: participantAvatar(winner.id) }
 }
 }
 throw error
 }
 invalidateSnapshot()
 const player = getPlayer(pid)!
 return { status: 'PLAYER_CREATED', token, ...player, avatar: participantAvatar(pid) }
 }

/** 'custom' when a photo is stored, else the built-in avatar ID. */
 export const participantAvatar = (participantId: string): string => {
 const media = getAvatarMedia(participantId)
 if (media) return 'custom'
 return sanitizeAvatarId(getParticipant(participantId)?.avatar)
 }
 /** Data URL for a participant's photo (null when none). Demo-only payload, size-limited. */
 export const participantAvatarUrl = (participantId: string): string | null => {
 const media = getAvatarMedia(participantId)
 return media ? `data:${media.mime};base64,${media.data.toString('base64')}` : null
 }
 /** Lightweight HTTP path for a participant's photo (cache-busted by updatedAt) to avoid sending Base64 over WebSocket. */
 export const participantAvatarPath = (participantId: string): string | null => {
 const media = getAvatarMedia(participantId)
 return media ? `/api/avatar/${participantId}?v=${media.updatedAt || 0}` : null
 }

export const answer = (participantId: string, questionId: string, choice: number) => {
 const e = event(); if (e.phase !== 'QUESTION_ACTIVE' || e.questionId !== questionId) throw new Error('This question is not accepting answers.')
 if (e.deadline !== null && now() >= e.deadline) { closeQuestion(); throw new Error('The answer window has closed.') }
 const q = getQuestion(questionId); if (!q || !Number.isInteger(choice) || choice < 0 || choice > 3) throw new Error('Invalid answer choice.')
 if (!finalizeAnswer(participantId, choice, now())) throw new Error('You have already answered this question.')
 invalidateSnapshot()
 ioRef?.emit('question:submitted-count', { submittedCount: getAnswerCount(questionId) })
 scheduleSnapshot(500)
 return getPlayer(participantId)
 }
 export const setIo = (io: any) => { ioRef = io; restoreTimer() }
 /** Broadcast a fresh authoritative snapshot to every connected client. */
 export const emitSnapshot = () => emitAll()
 export const startEvent = () => { const e = event(); assertHostAction(e.phase, 'startEvent'); const first = presenters()[0]; setEvent({ ...e, phase: 'PRESENTATION', presenterId: e.presenterId ?? first?.id ?? null }); emitAll() }
 export const selectSegment = (presenterId: string) => { const e = event(); assertHostAction(e.phase, 'selectSegment'); if (!presenters().some(p => p.id === presenterId)) throw new Error('Unknown presentation segment.'); if (e.presenterId === presenterId) { setEvent({ ...e, phase: 'PRESENTATION', questionId: null, deadline: null, remainingMs: null, timerRunning: false }); emitAll(); return } setEvent({ ...e, phase: 'PRESENTATION', presenterId, questionIndex: 0, questionId: null, deadline: null, remainingMs: null, timerRunning: false }); emitAll() }
 export const startQuestion = (questionId?: string) => {
 const e = event();
 if (!e.presenterId) throw new Error('Select a presentation segment first.')
 assertHostAction(e.phase, 'startQuestion')
 const segmentQuestions = questions().filter(q => q.presenterId === e.presenterId)
 let q = questionId ? getQuestion(questionId) : segmentQuestions[e.questionIndex]
 if (!q) throw new Error('No question selected for this segment.')
 if (q.presenterId !== e.presenterId) throw new Error('Choose this question’s presentation segment first.')
 if (e.phase === 'QUESTION_ACTIVE') throw new Error('Reveal or close the current question before starting another.')
 const played = (id: string) => getAnswerCount(id) > 0
 if (played(q.id)) {
 if (questionId) throw new Error('This question has already been played. Select the next question or reset the demo.')
 const idx = segmentQuestions.findIndex(x => !played(x.id))
 if (idx === -1) throw new Error('All questions in this segment have been played. Move to the next presenter or end the event.')
 q = segmentQuestions[idx]
 }
 const start = now(); const next: EventSession = { ...e, phase: 'QUESTION_ACTIVE', questionId: q.id, questionIndex: segmentQuestions.findIndex(x => x.id === q.id), startedAt: start, deadline: start + q.timeLimit * 1000, remainingMs: q.timeLimit * 1000, timerRunning: true }
 setEvent(next); schedule(); ioRef?.emit('question:started', { question: q, deadline: next.deadline }); emitAll(); return q
 }
 export const stopTimer = () => { const e = event(); assertHostAction(e.phase, 'stopTimer'); if (!e.timerRunning) return; const remainingMs = Math.max(0, (e.deadline ?? now()) - now()); setEvent({ ...e, timerRunning: false, deadline: null, remainingMs }); if (timer) clearTimeout(timer); timer = null; emitAll() }
 export const resumeTimer = () => { const e = event(); assertHostAction(e.phase, 'resumeTimer'); if (e.timerRunning) return; const deadline = now() + (e.remainingMs ?? 0); setEvent({ ...e, timerRunning: true, deadline }); schedule(); emitAll() }
 export const reveal = () => { const e = event(); assertHostAction(e.phase, 'revealAnswer'); closeQuestion() }
 export const showLeaderboard = () => { const e = event(); assertHostAction(e.phase, 'showLeaderboard'); setEvent({ ...e, phase: 'LEADERBOARD' }); emitAll() }
 export const nextQuestion = () => { const e = event(); assertHostAction(e.phase, 'nextQuestion'); if (!e.presenterId) throw new Error('Select a presentation segment first.'); const next = questions().filter(q => q.presenterId === e.presenterId)[e.questionIndex + 1]; if (next) { setEvent({ ...e, phase: 'PRESENTATION', questionIndex: e.questionIndex + 1, questionId: null, timerRunning: false, deadline: null, remainingMs: null }); emitAll() } else { const presentersList = presenters(); const presenter = presentersList.findIndex(p => p.id === e.presenterId); const following = presentersList[presenter + 1]; if (following) selectSegment(following.id); else endEvent() } }
 export const endEvent = () => {
 const e = event(); assertHostAction(e.phase, 'endEvent')
 if (e.phase === 'QUESTION_ACTIVE') closeQuestion()
 const participants = allParticipants(); const awards = selectAwards(participants, listWins())
 setEvent({ ...e, phase: 'COMPLETED', timerRunning: false, deadline: null, remainingMs: null, awardCeremony: e.awardCeremony ?? 'AWARDS_READY' })
 ioRef?.emit('event:completed', awards); emitAll()
 }
 export const resetDemo = () => { const e = event(); assertHostAction(e.phase, 'resetDemo'); if (timer) clearTimeout(timer); timer = null; pinFailures.clear(); clearGame(); invalidateSnapshot(); ioRef?.emit('participant:cleared', { reason: 'reset' }); ioRef?.emit('event:reset', true); emitAll() }
 export const addSimulated = (count: number) => {
 assertHostAction(event().phase, 'addSimulated')
 const added = [] as string[]
 for (let i = 0; i < Math.min(count, 50); i++) { let n = allParticipants().filter(p => p.simulated).length + 1; let employeeId = `DEMO-${String(n).padStart(3, '0')}`; while (getParticipantByEmployee(employeeId)) { n++; employeeId = `DEMO-${String(n).padStart(3, '0')}` } const p = joinPlayer(`Demo Player ${String(n).padStart(2, '0')}`, employeeId, true) as { participant: { id: string } }; added.push(p.participant.id) }
 emitAll(); return added
 }
 export const removeSimulated = () => { assertHostAction(event().phase, 'removeSimulated'); const ids = allParticipants().filter(p => p.simulated).map(p => p.id); const tx = db.transaction(() => { for (const id of ids) { db.prepare('DELETE FROM sessions WHERE participantId=?').run(id); deleteAvatarMedia(id); deactivateParticipant(id) } }); tx(); for (const id of ids) ioRef?.to?.(`player:${id}`)?.emit?.('participant:cleared', { reason: 'removed' }); emitAll() }
 export const simulateAnswers = (accuracy: number, minSeconds = 2, maxSeconds = 18) => {
 const e = event(); assertHostAction(e.phase, 'simulateAnswers')
 if (e.phase !== 'QUESTION_ACTIVE' || !e.questionId) throw new Error('Start a question before simulating answers.')
 if (!e.timerRunning) throw new Error('Resume the question timer before simulating answers.')
 accuracy = Math.max(0, Math.min(100, accuracy)); minSeconds = Math.max(0, Math.min(19, minSeconds)); maxSeconds = Math.min(Math.max(minSeconds, maxSeconds), 20)
 const q = getQuestion(e.questionId)!
 for (const p of allParticipants().filter(p => p.simulated && !hasAnswer(p.id, q.id))) {
 const correct = Math.random() < accuracy / 100
 const choice = correct ? q.correctIndex : [0, 1, 2, 3].filter(x => x !== q.correctIndex)[Math.floor(Math.random() * 3)]
 const responseMs = (minSeconds + Math.random() * Math.max(0, maxSeconds - minSeconds)) * 1000
 finalizeAnswer(p.id, choice, (e.startedAt ?? now()) + responseMs)
 }
 ioRef?.emit('question:submitted-count', { submittedCount: listAnswers(q.id).length }); emitAll()
 }
 export const playerView = (participantId: string, forceReveal = false) => {
 const player = getPlayer(participantId); if (!player) return null
 const e = event(); const answerRow = e.questionId ? getAnswer(participantId, e.questionId) : null
 let answerResult = null
 if (answerRow && (forceReveal || e.phase === 'QUESTION_RESULT' || e.phase === 'LEADERBOARD' || e.phase === 'COMPLETED')) answerResult = { ...answerStats(e.questionId!), choice: answerRow.choice as number | null, isCorrect: Boolean(answerRow.correct), baseScore: answerRow.baseScore, streakBonus: answerRow.streakBonus, earned: answerRow.earned }
 const rank = getParticipantRank(player.participant)
 return { ...player, answerQuestionId: e.questionId, answerSubmitted: Boolean(answerRow), answerResult, rank, avatar: participantAvatar(participantId), avatarUrl: participantAvatarPath(participantId) }
 }
 export const awards = () => selectAwards(allParticipants(), listWins())
 export const eventState = () => publicEvent()
 export const restoreTimer = () => { const e = event(); if (e.phase === 'QUESTION_ACTIVE' && e.timerRunning && e.deadline !== null) { if (now() >= e.deadline) closeQuestion(); else schedule() } }

/** Change a participant's avatar (built-in ID or photo payload). Targeted event. */
 export const updateAvatar = (participantId: string, payload: unknown) => {
 const result = setAvatar(participantId, payload)
 invalidateSnapshot()
 ioRef?.to(`player:${participantId}`).emit('participant:avatar', { avatar: result.avatar, custom: result.custom, avatarUrl: participantAvatarPath(participantId) })
 return result
 }

/* ============================================================
 Host-controlled award ceremony (deterministic, server-owned)
 ============================================================ */
 const nextStage = (stage: AwardCeremonyStage): AwardCeremonyStage | null => {
 const i = CEREMONY_ORDER.indexOf(stage)
 return i >= 0 && i < CEREMONY_ORDER.length - 1 ? CEREMONY_ORDER[i + 1] : null
 }
 const requireCeremony = (e: EventSession, action: string) => {
 if (e.phase !== 'COMPLETED') throw new Error(`${action} is only available after the event has ended.`)
 if (!e.awardCeremony) throw new Error('The event ended without awards. Reset the demo to try again.')
 return e.awardCeremony
 }
 export const startCeremony = () => {
 const e = event(); assertHostAction(e.phase, 'startCeremony')
 const stage = requireCeremony(e, 'Starting the award ceremony')
 if (stage !== 'AWARDS_READY') throw new Error('The ceremony is already running. Use “Advance” or “Skip to podium”.')
 setEvent({ ...event(), awardCeremony: 'CEREMONY_INTRO' })
 ioRef?.emit('ceremony:stage', { stage: 'CEREMONY_INTRO' }); emitAll(); return { stage: 'CEREMONY_INTRO' as AwardCeremonyStage }
 }
 export const advanceCeremony = () => {
 const e = event(); assertHostAction(e.phase, 'advanceCeremony')
 const stage = requireCeremony(e, 'Advancing the award ceremony')
 if (stage === 'AWARDS_READY') throw new Error('Start the award ceremony first.')
 if (stage === 'FINAL_PODIUM') throw new Error('The ceremony has already reached the final podium.')
 const next = nextStage(stage)!
 setEvent({ ...event(), awardCeremony: next })
 ioRef?.emit('ceremony:stage', { stage: next }); emitAll(); return { stage: next }
 }
 export const skipCeremony = () => {
 const e = event(); assertHostAction(e.phase, 'skipCeremony')
 const stage = requireCeremony(e, 'Skipping to the final podium')
 if (stage === 'FINAL_PODIUM') throw new Error('The ceremony is already on the final podium.')
 // Allowed from AWARDS_READY (jump straight in) or from any in-progress stage.
 setEvent({ ...event(), awardCeremony: 'FINAL_PODIUM' })
 ioRef?.emit('ceremony:stage', { stage: 'FINAL_PODIUM' }); emitAll(); return { stage: 'FINAL_PODIUM' as AwardCeremonyStage }
 }
 export const restartCeremony = () => {
 const e = event(); assertHostAction(e.phase, 'restartCeremony')
 const stage = requireCeremony(e, 'Restarting the award ceremony')
 if (stage === 'AWARDS_READY') throw new Error('Start the award ceremony first.')
 // Replays the presentation only — awards are NOT recalculated or altered.
 setEvent({ ...event(), awardCeremony: 'CEREMONY_INTRO' })
 ioRef?.emit('ceremony:stage', { stage: 'CEREMONY_INTRO' }); emitAll(); return { stage: 'CEREMONY_INTRO' as AwardCeremonyStage }
 }
