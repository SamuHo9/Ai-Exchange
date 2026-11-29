import { beforeEach, describe, expect, it } from 'vitest'
import { clearGame, getParticipantByEmployee } from '../server/src/repositories/database'
import { answer, joinPlayer, nextQuestion, playerView, questions, removeSimulated, resetDemo, reveal, selectSegment, setIo, startEvent, startQuestion, addSimulated, getSnapshot } from '../server/src/services/gameService'

function makeFakeIo() {
  const emitted: { room: string; event: string; payload: any }[] = []
  const target = {
    emit: (event: string, payload?: any) => { emitted.push({ room: '', event, payload }) },
    to: (room: string) => ({ emit: (event: string, payload?: any) => emitted.push({ room, event, payload }) }),
    engine: { clientsCount: 0 },
  }
  return { io: target as any, emitted }
}

describe('Security and regression fixes', () => {
  beforeEach(() => {
    clearGame()
    setIo(undefined)
  })

  it('does not allow overwriting PIN onto an existing pinless participant', () => {
    const first = joinPlayer('Guest', 'GUEST-001') as any
    expect(first.status).toBe('PLAYER_CREATED')
    const takeover = joinPlayer('Attacker', 'GUEST-001', false, undefined, '999999') as any
    expect(takeover.status).toBe('PLAYER_RESUMED')
    // Existing participant must remain without pinHash (cannot be locked out by attacker)
    const row = getParticipantByEmployee('GUEST-001')
    expect(row.pinHash).toBe('')
  })

  it('rate limits repeated wrong PIN guesses per employeeId', () => {
    joinPlayer('User', 'LOCK-01', false, undefined, '123456')
    for (let i = 0; i < 5; i++) {
      expect((joinPlayer('User', 'LOCK-01', false, undefined, '000000') as any).status).toBe('INVALID_PIN')
    }
    // Even the correct PIN is temporarily blocked while rate-limited
    expect((joinPlayer('User', 'LOCK-01', false, undefined, '123456') as any).status).toBe('INVALID_PIN')
  })

  it('removeSimulated only notifies removed simulated player rooms, not all clients', () => {
    const fake = makeFakeIo()
    setIo(fake.io)
    resetDemo()
    const real = joinPlayer('Real', 'REAL-01') as any
    const simIds = addSimulated(2)
    fake.emitted.length = 0

    removeSimulated()

    const clearedEvents = fake.emitted.filter(e => e.event === 'participant:cleared')
    expect(clearedEvents.length).toBe(2)
    expect(clearedEvents.every(e => e.room.startsWith('player:'))).toBe(true)
    expect(clearedEvents.some(e => e.room === `player:${real.participant.id}`)).toBe(false)
    for (const id of simIds) {
      expect(clearedEvents.some(e => e.room === `player:${id}`)).toBe(true)
    }
  })

  it('nextQuestion increments questionIndex when moving to the next question in the same presenter', () => {
    resetDemo()
    startEvent()
    selectSegment('p1')
    expect(getSnapshot().event.questionIndex).toBe(0)
    startQuestion()
    reveal()
    nextQuestion()
    expect(getSnapshot().event.phase).toBe('PRESENTATION')
    expect(getSnapshot().event.questionIndex).toBe(1)
  })

  it('does not reveal answerResult to players until the question closes / time expires', () => {
    const fake = makeFakeIo()
    setIo(fake.io)
    resetDemo()
    const p = joinPlayer('Early', 'EARLY-01') as any
    startEvent()
    selectSegment('p1')
    startQuestion()
    const q = questions()[0]
    fake.emitted.length = 0

    answer(p.participant.id, q.id, q.correctIndex)

    const pushed = fake.emitted.find(e => e.event === 'participant:state' && e.room === `player:${p.participant.id}`)
    expect(pushed).toBeDefined()
    expect(pushed!.payload.answerSubmitted).toBe(true)
    expect(pushed!.payload.answerResult).toBeNull()
    expect(playerView(p.participant.id)?.answerResult).toBeNull()

    reveal()
    expect(playerView(p.participant.id)?.answerResult).not.toBeNull()
    expect(playerView(p.participant.id)?.answerResult?.correctIndex).toBe(q.correctIndex)
  })
})
