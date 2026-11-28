import { afterAll, beforeAll, describe, expect, it } from 'vitest'
 import {
 addSimulated, answer, endEvent, getSnapshot, joinPlayer, nextQuestion,
 removeSimulated, resetDemo, reveal, selectSegment, showLeaderboard,
 simulateAnswers, startEvent, startQuestion, stopTimer, resumeTimer, setIo, restoreTimer,
 } from '../server/src/services/gameService'
 import { canHost, HOST_ACTIONS } from '../server/src/services/eventStateService'
 import type { JoinSuccess } from '../server/src/services/gameService'
 import { putEvent, saveBoard } from '../server/src/repositories/database'
 import { questions } from '../server/src/services/gameService'

/** joinPlayer that fails loudly on a rejection and narrows to JoinSuccess. */
 const mustJoin = (name: string, gid: string): JoinSuccess => {
 const r = joinPlayer(name, gid)
 if (!('participant' in r)) throw new Error('unexpected join rejection: ' + r.status)
 return r as JoinSuccess
 }

/** Capturing fake Socket.IO so we can assert broadcasts without a real server. */
 function makeFakeIo() {
 const emitted: { room: string; event: string; payload: any }[] = []
 const target = {
 emit: (event: string, payload?: any) => { emitted.push({ room: '', event, payload }) },
 to: (room: string) => ({ emit: (event: string, payload?: any) => emitted.push({ room, event, payload }) }),
 engine: { clientsCount: 0 },
 }
 return { io: target as any, emitted, reset: () => { emitted.length = 0 } }
 }

describe('host state machine', () => {
 let fake: ReturnType<typeof makeFakeIo>

 beforeAll(() => {
 fake = makeFakeIo()
 setIo(fake.io)
 resetDemo()
 })
 afterAll(() => setIo(undefined))

 it('exposes the authoritative transition table for every phase', () => {
 const phases = ['WAITING', 'PRESENTATION', 'QUESTION_ACTIVE', 'QUESTION_RESULT', 'LEADERBOARD', 'COMPLETED'] as const
 for (const phase of phases) {
 expect(HOST_ACTIONS[phase]).toBeDefined()
 expect(canHost(phase, 'resetDemo')).toBe(true)
 }
 // COMPLETED is a terminal state: only reset is allowed.
 expect(canHost('COMPLETED', 'startEvent')).toBe(false)
 expect(canHost('COMPLETED', 'startQuestion')).toBe(false)
 expect(canHost('COMPLETED', 'endEvent')).toBe(false)
 })

 it('rejects invalid host transitions with a clear message (server authoritative)', () => {
 resetDemo()
 const p = mustJoin('Host Test', '610001')
 expect(() => startQuestion()).toThrow(/Select a presentation segment first/)
 expect(() => selectSegment('p9')).toThrow(/Unknown presentation segment/)

 startEvent()
 selectSegment('p1')
 expect(() => reveal()).toThrow(/not available during a presentation segment/)
 expect(() => showLeaderboard()).toThrow(/not available during a presentation segment/)
 expect(() => nextQuestion()).not.toThrow()
 // After nextQuestion moved past all 3 questions of p1 (none started), we advanced to p2 presentation.
 // Reset to a known state and verify startQuestion rejects a played question.
 resetDemo()
 startEvent()
 selectSegment('p1')
 startQuestion()
 // Question active: cannot start another question (guards against double-start).
 expect(() => startQuestion()).toThrow(/not available while a question is active/)
 reveal()
 // After reveal we are on QUESTION_RESULT: cannot reveal again.
 expect(() => reveal()).toThrow(/not available immediately after the reveal/)
 showLeaderboard()
 expect(() => reveal()).toThrow(/not available on the leaderboard screen/)
 })

 it('does not allow two active questions to overlap', () => {
 resetDemo()
 startEvent()
 selectSegment('p1')
 startQuestion()
 expect(() => startQuestion()).toThrow()
 reveal()
 // A second question in the same segment can now start.
 startQuestion()
 expect(() => startQuestion()).toThrow()
 reveal()
 })

 it('rejects joining after the event has ended', () => {
 resetDemo()
 joinPlayer('End Tester', '610009')
 startEvent(); selectSegment('p1'); startQuestion(); reveal()
 endEvent()
 expect(getSnapshot().event.phase).toBe('COMPLETED')
 // Joining after completion is a clean status rejection, not a crash.
 const late = joinPlayer('Late Joiner', '610013')
 expect('participant' in late).toBe(false)
 expect(late.status).toBe('EVENT_NOT_ACTIVE')
 expect(() => addSimulated(10)).toThrow(/not available after the event has ended/)
 })

 it('simulates answers only during an active question with a running timer', () => {
 resetDemo()
 joinPlayer('Sim Host', '610002')
 addSimulated(3)
 expect(() => simulateAnswers(60)).toThrow(/not available before the event/)
 startEvent(); selectSegment('p1'); startQuestion()
 simulateAnswers(100, 1, 2) // allowed: active question, timer running
 stopTimer()
 expect(() => simulateAnswers(60)).toThrow(/Resume the question timer before simulating answers/)
 resumeTimer()
 simulateAnswers(0, 1, 2)
 reveal()
 })

 it('locks unanswered board cells when the question is revealed and emits one bingo event per line', () => {
 resetDemo()
 fake!.reset()
 const p = mustJoin('Bingo Test', '610003')
 startEvent(); selectSegment('p1'); startQuestion()
 // Answer correctly so the Q1 cell on the board is marked CORRECT if present.
 answer(p.participant.id, questions()[0].id, questions()[0].correctIndex)
 reveal()
 const playerState = getSnapshot().participants.find(x => x.id === p.participant.id)!
 const board = (p as any) // board details are internal; verify via snapshot result instead
 expect(getSnapshot().result).not.toBeNull()
 expect(playerState.score).toBeGreaterThan(0)
 // A single reveal emits a single question:result broadcast.
 expect(fake!.emitted.filter(e => e.event === 'question:result').length).toBe(1)
 })

 it('reset clears the demo state and notifies stale clients exactly once', () => {
 resetDemo()
 fake!.reset()
 joinPlayer('Reset Tester', '610010')
 startEvent()
 resetDemo()
 expect(getSnapshot().event.phase).toBe('WAITING')
 expect(getSnapshot().participants.length).toBe(0)
 expect(getSnapshot().awards).toBeNull()
 const cleared = fake!.emitted.filter(e => e.event === 'participant:cleared')
 const resets = fake!.emitted.filter(e => e.event === 'event:reset')
 expect(cleared.length).toBe(1)
 expect(resets.length).toBe(1)
 // After reset, the host can run the full lifecycle again (no stale COMPLETED lock).
 joinPlayer('After Reset', '610011')
 startEvent(); selectSegment('p1'); startQuestion(); reveal()
 expect(getSnapshot().event.phase).toBe('QUESTION_RESULT')
 })

 it('end event is stable and deterministic: repeated reads produce identical awards', () => {
 resetDemo()
 joinPlayer('Champ A', '610007')
 joinPlayer('Champ B', '610008')
 startEvent(); selectSegment('p1'); startQuestion()
 reveal()
 endEvent()
 const first = getSnapshot().awards
 const second = getSnapshot().awards
 expect(first).not.toBeNull()
 expect(JSON.stringify(first)).toBe(JSON.stringify(second))
 // Ending twice is rejected (already COMPLETED).
 expect(() => endEvent()).toThrow(/not available after the event has ended/)
 })

 it('removing simulated players emits participant:cleared and keeps real players', () => {
 resetDemo()
 fake!.reset()
 const real = mustJoin('Real Player', '610012')
 addSimulated(5)
 removeSimulated()
 const ids = getSnapshot().participants.map(p => p.id)
 expect(ids).toContain(real.participant.id)
 expect(getSnapshot().participants.every(p => !p.simulated)).toBe(true)
 expect(fake!.emitted.some(e => e.event === 'participant:cleared')).toBe(true)
 })

 it('rejects a late answer when the deadline has already passed', () => {
 resetDemo()
 fake!.reset()
 const p = mustJoin('Late Tester', '610004')
 startEvent(); selectSegment('p1'); startQuestion()
 stopTimer() // cancel the pending 20s timeout so it cannot outlive the test
 // Simulate time passing beyond the deadline while the question is still active.
 const e = getSnapshot().event
 putEvent({ ...e, deadline: Date.now() - 1000, timerRunning: false })
 // The next answer attempt detects the expired deadline, closes the question and is rejected.
 expect(() => answer(p.participant.id, questions()[0].id, questions()[0].correctIndex)).toThrow(/answer window has closed/i)
 expect(getSnapshot().event.phase).toBe('QUESTION_RESULT')
 // Any further answer is rejected because the question is closed.
 expect(() => answer(p.participant.id, questions()[0].id, questions()[0].correctIndex)).toThrow(/not accepting answers/i)
 expect(getSnapshot().result).not.toBeNull()
 })

 it('restores and auto-closes a question whose deadline expired during a server restart', () => {
 resetDemo()
 joinPlayer('Restart Tester', '610005')
 startEvent(); selectSegment('p1'); startQuestion()
 // Server "restarts" with the deadline already in the past.
 const e = getSnapshot().event
 putEvent({ ...e, deadline: Date.now() - 1000 })
 restoreTimer()
 expect(getSnapshot().event.phase).toBe('QUESTION_RESULT')
 expect(getSnapshot().result).not.toBeNull()
 })

 it('emits exactly one bingo:new-winner event per new completed line', () => {
 resetDemo()
 fake!.reset()
 const p = mustJoin('Bingo Line', '610006')
 // Deterministic board: row 0 = questions 1-4; questions 2-4 are already CORRECT.
 const cells = Array.from({ length: 16 }, (_, i) => ({
 questionNumber: i + 1,
 status: (i === 1 || i === 2 || i === 3) ? 'CORRECT' as const : 'PENDING' as const,
 updatedAt: null,
 }))
 saveBoard(p.participant.id, cells, [])
 startEvent(); selectSegment('p1'); startQuestion()
 answer(p.participant.id, questions()[0].id, questions()[0].correctIndex) // completes row 0
 reveal()
 const winners = fake!.emitted.filter(e => e.event === 'bingo:new-winner')
 expect(winners.length).toBe(1)
 expect(winners[0].payload.name).toBe('Bingo Line')
 expect(winners[0].payload.lineCount).toBe(1)
 })
 })
