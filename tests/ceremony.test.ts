import { beforeEach, describe, expect, it } from 'vitest'
 import { clearGame } from '../server/src/repositories/database'
 import {
 advanceCeremony, answer, endEvent, getSnapshot, joinPlayer, questions, resetDemo, restartCeremony,
 selectSegment, setIo, skipCeremony, startCeremony, startEvent, startQuestion, reveal,
 } from '../server/src/services/gameService'
 import { CEREMONY_ORDER } from '../server/src/services/eventStateService'

/** Drive the event to COMPLETED so a deterministic quiz winner exists. */
 const runToCompleted = () => {
 const a = joinPlayer('Champ', '900001') as any
 joinPlayer('Runner', '900002')
 startEvent(); selectSegment('p1'); startQuestion()
 // The champ answers correctly and quickly; the runner stays silent.
 const q = questions()[0]
 answer(a.participant.id, q.id, q.correctIndex)
 return { a }
 }

function makeFakeIo() {
 const emitted: { event: string; payload?: any }[] = []
 const io: any = {
 emit: (event: string, payload?: any) => { emitted.push({ event, payload }) },
 to: () => ({ emit: (event: string, payload?: any) => emitted.push({ event, payload }) }),
 engine: { clientsCount: 0 },
 }
 return { io, emitted }
 }

describe('Host-controlled award ceremony', () => {
 let emitted: { event: string; payload?: any }[]
 beforeEach(() => {
 resetDemo()
 const fake = makeFakeIo()
 emitted = fake.emitted
 setIo(fake.io)
 })

 it('advances through every stage in order, emitting ceremony:stage each time', () => {
 runToCompleted()
 reveal(); endEvent()
 expect(getSnapshot().event.awardCeremony).toBe('AWARDS_READY')

 expect(startCeremony().stage).toBe('CEREMONY_INTRO')
 for (let i = 2; i < CEREMONY_ORDER.length; i++) {
 const { stage } = advanceCeremony()
 expect(stage).toBe(CEREMONY_ORDER[i])
 }
 expect(getSnapshot().event.awardCeremony).toBe('FINAL_PODIUM')
 // Each stage broadcast exactly once.
 for (let i = 1; i < CEREMONY_ORDER.length; i++) {
 expect(emitted.filter(e => e.event === 'ceremony:stage' && e.payload.stage === CEREMONY_ORDER[i]).length).toBe(1)
 }
 })

 it('never recalculates awards while presenting: every stage shows identical winners', () => {
 runToCompleted()
 reveal(); endEvent()
 const baseline = JSON.stringify(getSnapshot().awards)
 startCeremony()
 advanceCeremony(); advanceCeremony(); advanceCeremony(); advanceCeremony()
 expect(JSON.stringify(getSnapshot().awards)).toBe(baseline)
 })

 it('skips directly to the final podium', () => {
 runToCompleted(); reveal(); endEvent()
 expect(skipCeremony().stage).toBe('FINAL_PODIUM')
 expect(getSnapshot().event.awardCeremony).toBe('FINAL_PODIUM')
 })

 it('restarts the presentation without changing the podium state until advanced', () => {
 runToCompleted(); reveal(); endEvent()
 startCeremony(); advanceCeremony()
 expect(restartCeremony().stage).toBe('CEREMONY_INTRO')
 expect(getSnapshot().event.awardCeremony).toBe('CEREMONY_INTRO')
 // After a full replay we arrive back at the podium with the same awards.
 const awardsBefore = JSON.stringify(getSnapshot().awards)
 advanceCeremony(); advanceCeremony(); advanceCeremony(); advanceCeremony()
 expect(getSnapshot().event.awardCeremony).toBe('FINAL_PODIUM')
 expect(JSON.stringify(getSnapshot().awards)).toBe(awardsBefore)
 })

 it('guards every ceremony action before the event ends and at the podium', () => {
 expect(() => startCeremony()).toThrow(/not available before the event has started/)
 expect(() => advanceCeremony()).toThrow(/not available before the event has started/)
 runToCompleted(); reveal(); endEvent()
 expect(() => advanceCeremony()).toThrow(/Start the award ceremony first/)
 // Skip is allowed straight from AWARDS_READY (jumps directly to the podium).
 expect(() => skipCeremony()).not.toThrow()
 expect(getSnapshot().event.awardCeremony).toBe('FINAL_PODIUM')
 expect(() => advanceCeremony()).toThrow(/already reached the final podium/)
 expect(() => skipCeremony()).toThrow(/already on the final podium/)
 })
 })
