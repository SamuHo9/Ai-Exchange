import { beforeEach, describe, expect, it } from 'vitest'
 import { clearGame, db } from '../server/src/repositories/database'
 import {
 catalog, createPresenter, createQuestion, deletePresenter, moveQuestion,
 renumberQuestions, removeQuestion, updatePresenter, updateQuestion,
 } from '../server/src/services/catalogService'
 import { answer, endEvent, joinPlayer, questions, reveal, selectSegment, setIo, startEvent, startQuestion } from '../server/src/services/gameService'

const Q = (text: string, correctIndex = 0) => ({ presenterId: 'p1', text, choices: ['A', 'B', 'C', 'D'], correctIndex, explanation: 'because' })

describe('Emergency content management (server-authoritative)', () => {
 beforeEach(() => {
 clearGame(); setIo(undefined)
 // Tests share one SQLite file: restore the seed catalog (8 presenters, 24 questions)
 // so each case starts from the exact same baseline.
 db.prepare('DELETE FROM questions WHERE number > 24').run()
 db.prepare('DELETE FROM presenters WHERE orderIdx > 8').run()
 })

 it('seeds the default 8 presenters and 24 questions on a fresh database', () => {
 const c = catalog()
 expect(c.presenters.length).toBe(8)
 expect(c.questions.length).toBe(24)
 expect(c.questions.map(q => q.number)).toEqual(Array.from({ length: 24 }, (_, i) => i + 1))
 })

 it('creates and updates presenters and questions during the event', () => {
 startEvent()
 const presenter = createPresenter({ name: 'Test Speaker', title: 'A New Topic' })
 expect(presenter.order).toBe(9)
 expect(catalog().presenters).toHaveLength(9)
 expect(() => createPresenter({ name: '', title: 'X' })).toThrow(/Presenter name must not be blank/)

 const q = createQuestion(Q('Brand new question?'))
 expect(catalog().questions).toHaveLength(25)
 expect(q.number).toBe(25)

 const updated = updateQuestion(q.id, Q('Updated wording?', 2))
 expect(updated.text).toBe('Updated wording?')
 expect(updated.correctIndex).toBe(2)
 const renamed = updatePresenter(presenter.id, { name: 'Renamed Speaker', title: 'A New Topic' })
 expect(renamed.name).toBe('Renamed Speaker')
 })

 it('rejects invalid question payloads', () => {
 for (const payload of [
 { ...Q('x'), correctIndex: undefined }, // missing correctIndex
 { ...Q('x'), choices: ['A', 'B', 'C'] },
 { ...Q('x'), choices: ['A', 'B', '', 'D'] },
 { ...Q('x'), correctIndex: 5 },
 { ...Q('x'), correctIndex: -1 },
 { ...Q('x'), presenterId: 'nope' },
 { ...Q(''), choices: ['A', 'B', 'C', 'D'] }, // blank text
 ]) expect(() => createQuestion(payload)).toThrow()
 // A well-formed payload is accepted (the previous case was valid by design).
 expect(createQuestion(Q('valid question?')).text).toBe('valid question?')
 })

 it('protects the active and already-answered questions from edits and deletion', () => {
 startEvent()
 selectSegment('p1')
 startQuestion()
 const activeId = questions()[0].id
 expect(() => updateQuestion(activeId, Q('hacked?'))).toThrow(/currently active/)
 expect(() => removeQuestion(activeId)).toThrow(/currently active/)
 expect(() => deletePresenter('p1')).toThrow(/currently active/)

 // A player answers, then the question is revealed: it now has history.
 const p = joinPlayer('Guard', '000001') as any
 answer(p.participant.id, activeId, questions()[0].correctIndex)
 reveal()
 expect(() => updateQuestion(activeId, Q('hacked?'))).toThrow(/answers recorded/)
 expect(() => removeQuestion(activeId)).toThrow(/answers recorded/)

 // An unplayed question in the same presenter can still be edited.
 const next = questions()[1]
 expect(() => updateQuestion(next.id, Q('Still editable?'))).not.toThrow()
 })

 it('moves questions within their presenter and renumbers after deletion', () => {
 startEvent()
 const first = questions()[0]
 const second = questions()[1]
 // Move the first question down (it is unplayed and not active).
 expect(moveQuestion(first.id, 'down').moved).toBe(true)
 expect(questions().slice(0, 2).map(q => q.id)).toEqual([second.id, first.id])
 // Remove a question and renumber so numbers stay contiguous.
 removeQuestion(second.id)
 renumberQuestions()
 expect(questions().map(q => q.number)).toEqual(Array.from({ length: 23 }, (_, i) => i + 1))
 })

 it('deleting a presenter removes only its unplayed questions', () => {
 startEvent()
 const before = catalog().questions.length
 const result = deletePresenter('p8') // last presenter: none of its questions were played
 expect(result.deletedQuestions).toBe(3)
 expect(catalog().questions.length).toBe(before - 3)
 })

 it('blocks all content editing after the event ends', () => {
 startEvent()
 endViaCompletedPhase()
 expect(() => createPresenter({ name: 'Nope', title: 'Nope' })).toThrow(/not available after the event has ended/)
 expect(() => createQuestion(Q('late?'))).toThrow(/not available after the event has ended/)
 })
 })

// Helper: drive the event to COMPLETED without the full ceremony dance.
 function endViaCompletedPhase() {
 selectSegment('p1'); startQuestion(); reveal(); endEvent()
 }
