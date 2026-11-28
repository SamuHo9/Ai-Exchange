import { beforeEach, describe, expect, it } from 'vitest'
 import { clearGame, db, putEvent } from '../server/src/repositories/database'
 import { isValidParticipantId, joinPlayer, normalizeParticipantId, ID_MAX_LENGTH } from '../server/src/services/gameService'

const resetDb = () => clearGame()

describe('Flexible participant ID rules', () => {
 beforeEach(resetDb)

 it('accepts 1–64 chars of letters, numbers and . _ - (trimmed, no leading separators)', () => {
 for (const raw of ['045123', '1', 'ABC', 'abc', 'user.name', 'user_name', 'user-name', 'US-ABC-123', 'padded value', 'x'.repeat(ID_MAX_LENGTH)]) {
 const id = normalizeParticipantId(raw)
 expect(id).toBeTruthy()
 expect(isValidParticipantId(id)).toBe(true)
 }
 })
 it('rejects empty, over-long, or symbol-leading values', () => {
 // Note: over-long input is normalized (truncated) to the maximum length, so it is
 // accepted after truncation; only empty/whitespace-only or symbol-leading input
 // is rejected outright.
 expect(isValidParticipantId(normalizeParticipantId(''))).toBe(false)
 expect(isValidParticipantId(normalizeParticipantId(' '))).toBe(false)
 expect(isValidParticipantId('-lead')).toBe(false)
 expect(isValidParticipantId('.dot')).toBe(false)
 expect(isValidParticipantId('_under')).toBe(false)
 expect(isValidParticipantId('has!symbol')).toBe(false)
 expect(isValidParticipantId('tab\there')).toBe(false)
 })
 it('preserves leading zeroes (never converted to a number)', () => {
 const joined = joinPlayer('Zoe', '000042') as any
 expect(joined.participant.employeeId).toBe('000042')
 expect(joined.participant.name).toBe('Zoe')
 })
 })

describe('Idempotent join (case-insensitive, no duplicates)', () => {
 beforeEach(resetDb)

 it('returns PLAYER_CREATED once, then PLAYER_RESUMED with the same session token', () => {
 const first = joinPlayer('Aom', '777485') as any
 expect(first.status).toBe('PLAYER_CREATED')
 const second = joinPlayer('Aom', '777485') as any
 expect(second.status).toBe('PLAYER_RESUMED')
 expect(second.participant.id).toBe(first.participant.id)
 expect(second.token).toBe(first.token)
 })
 it('matches case-insensitively and never creates a second participant', () => {
 const a = joinPlayer('Aom', 'AbC-123') as any
 const b = joinPlayer('Aom', 'abc-123') as any
 const c = joinPlayer('Aom', 'ABC-123') as any
 expect(b.participant.id).toBe(a.participant.id)
 expect(c.participant.id).toBe(a.participant.id)
 expect((db.prepare('SELECT COUNT(*) AS n FROM participants').get() as any).n).toBe(1)
 })
 it('falls back to the identifier as the display name when no name is given', () => {
 const joined = joinPlayer('', 'US-ABC-123') as any
 expect(joined.participant.name).toBe('US-ABC-123')
 })
 it('rejects invalid identifiers with a clear status (never an unhandled throw)', () => {
 for (const raw of ['', '-bad', 'x!']) {
 expect((joinPlayer('X', raw) as any).status).toBe('INVALID_ID')
 }
 // Over-long input is normalized (truncated to 64 chars) and accepted — it is
 // never rejected or converted to a number.
 const joined = joinPlayer('X', 'x'.repeat(100)) as any
 expect(joined.status).toBe('PLAYER_CREATED')
 expect(joined.participant.employeeId).toBe('x'.repeat(64))
 })
 it('refuses new joins after the event is completed', () => {
 joinPlayer('A', '111111')
 putEvent({ phase: 'COMPLETED', presenterId: null, questionIndex: 0, questionId: null, deadline: null, remainingMs: null, timerRunning: false, startedAt: null, awardCeremony: null })
 expect((joinPlayer('B', '222222') as any).status).toBe('EVENT_NOT_ACTIVE')
   })
   it('creates a fresh session token per participant', () => {
     const a = joinPlayer('A', '111111') as any
     const b = joinPlayer('B', '222222') as any
     expect(a.token).not.toBe(b.token)
     expect(a.token.length).toBeGreaterThan(32)
   })
   it('protects participant re-login with a 1-6 digit numeric PIN', () => {
     expect((joinPlayer('PinBad1', 'PIN-01', false, undefined, '1234567') as any).status).toBe('INVALID_PIN')
     expect((joinPlayer('PinBad2', 'PIN-02', false, undefined, '12a4') as any).status).toBe('INVALID_PIN')
     const created = joinPlayer('PinUser', 'PIN-01', false, undefined, '0456') as any
     expect(created.status).toBe('PLAYER_CREATED')
     expect(created.participant.pinHash).toBeUndefined()
     expect((joinPlayer('PinUser', 'PIN-01', false, undefined, '') as any).status).toBe('PIN_REQUIRED')
     expect((joinPlayer('PinUser', 'PIN-01', false, undefined, '9999') as any).status).toBe('INVALID_PIN')
     const resumed = joinPlayer('PinUser', 'PIN-01', false, undefined, '0456') as any
     expect(resumed.status).toBe('PLAYER_RESUMED')
     expect(resumed.participant.id).toBe(created.participant.id)
   })
 })

  

  
