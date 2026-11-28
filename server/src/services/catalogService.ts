import { randomUUID } from 'node:crypto'
 import {
 deletePresenter as deletePresenterRow, deleteQuestion as deleteQuestionRow, getEvent, listPresenters,
 listQuestions, maxQuestionNumber, maxPresenterOrder, maxQuestionOrderInPresenter,
 questionsOfPresenter, swapQuestionOrder, upsertPresenter, upsertQuestion,
 listAnswers,
 } from '../repositories/database'
 import type { Phase } from '../types/domain'

/**
 * Server-authoritative presenter/question management (emergency content
 * editing during the event). Every mutation validates content, enforces the
 * event-state safety policy, persists to SQLite, and the caller broadcasts a
 * fresh snapshot so all screens stay synchronized.
 *
 * Safety policy (authoritative — the client only mirrors it):
 * - WAITING: full content editing.
 * - PRESENTATION / QUESTION_RESULT / LEADERBOARD / QUESTION_ACTIVE:
 * creating new content and editing UNPLAYED content is allowed, but the
 * currently ACTIVE question and any question that has already received
 * answers can never be modified or deleted.
 * - COMPLETED: no content editing at all.
 */
 const EDITABLE_PHASES: Phase[] = ['WAITING', 'PRESENTATION', 'QUESTION_ACTIVE', 'QUESTION_RESULT', 'LEADERBOARD']

const requireEditablePhase = () => {
 const e = getEvent() as { phase: Phase; questionId: string | null }
 if (!EDITABLE_PHASES.includes(e.phase)) throw new Error('Content editing is not available after the event has ended.')
 return e
 }

/** True when the question has already received at least one answer (history). */
 export const isQuestionAnswered = (questionId: string) => listAnswers(questionId).length > 0
 /**
 * True only while the question is LIVE (phase QUESTION_ACTIVE). After the reveal
 * the event moves to QUESTION_RESULT while still remembering questionId — that
 * question is then protected by its answer history, not by "active" state.
 */
 export const isQuestionActive = (questionId: string) => {
 const e = getEvent() as { phase: Phase; questionId: string | null }
 return e.phase === 'QUESTION_ACTIVE' && e.questionId === questionId
 }

const guardQuestionSafe = (questionId: string) => {
 if (isQuestionActive(questionId)) throw new Error('This question is currently active on the live screen. Reveal it before editing.')
 if (isQuestionAnswered(questionId)) throw new Error('This question already has answers recorded — its history cannot be changed.')
 }

const clean = (value: unknown, label: string, max = 500) => {
 const text = typeof value === 'string' ? value.trim() : ''
 if (!text) throw new Error(`${label} must not be blank.`)
 if (text.length > max) throw new Error(`${label} is too long (max ${max} characters).`)
 return text
 }

const validateChoices = (choices: unknown, rawIndex: unknown) => {
 const list = Array.isArray(choices) ? choices.map(c => (typeof c === 'string' ? c.trim() : '')) : []
 if (list.length !== 4 || list.some(c => !c)) throw new Error('A question needs exactly four non-empty answer options.')
 const correctIndex = rawIndex as number
 if (!Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex > 3) throw new Error('Exactly one correct answer option must be selected.')
 return { list, correctIndex }
 }

const presenterDto = (row: { id: string; name: string; title: string; orderIdx: number }) => ({ id: row.id, name: row.name, title: row.title, order: row.orderIdx })
 const questionDto = (row: { id: string; number: number; presenterId: string; text: string; choices: string[]; correctIndex: number; explanation: string; timeLimit: number; maxScore: number; orderIdx: number }) => ({ id: row.id, number: row.number, presenterId: row.presenterId, text: row.text, choices: row.choices, correctIndex: row.correctIndex, explanation: row.explanation, timeLimit: row.timeLimit, maxScore: row.maxScore, order: row.orderIdx })

/** Live catalog snapshot used by the host editor and the gameplay flow. */
 export const catalog = () => ({ presenters: listPresenters().map(presenterDto), questions: listQuestions().map(questionDto) })

export const createPresenter = (payload: unknown) => {
 const e = requireEditablePhase()
 void e
 const name = clean((payload as any)?.name, 'Presenter name')
 const title = clean((payload as any)?.title, 'Presentation title')
 const id = `p_${randomUUID().slice(0, 8)}`
 upsertPresenter(id, name, title, maxPresenterOrder() + 1)
 return { id, name, title, order: maxPresenterOrder() }
 }

export const updatePresenter = (id: string, payload: unknown) => {
 requireEditablePhase()
 const existing = listPresenters().find(p => p.id === id)
 if (!existing) throw new Error('Unknown presenter. Refresh and try again.')
 const name = clean((payload as any)?.name, 'Presenter name')
 const title = clean((payload as any)?.title, 'Presentation title')
 upsertPresenter(id, name, title, existing.orderIdx)
 return { id, name, title, order: existing.orderIdx }
 }

export const deletePresenter = (id: string) => {
 requireEditablePhase()
 const existing = listPresenters().find(p => p.id === id)
 if (!existing) throw new Error('Unknown presenter. Refresh and try again.')
 const owned = questionsOfPresenter(id)
 for (const q of owned) guardQuestionSafe(q.id)
 deletePresenterRow(id)
 deleteQuestionByIds(owned.map(q => q.id))
 return { deletedQuestions: owned.length }
 }

const deleteQuestionByIds = (ids: string[]) => { for (const qid of ids) deleteQuestionRow(qid) }

export const createQuestion = (payload: unknown) => {
 requireEditablePhase()
 const presenterId = clean((payload as any)?.presenterId, 'Presenter', 64)
 if (!listPresenters().some(p => p.id === presenterId)) throw new Error('Select a presenter for this question first.')
 const text = clean((payload as any)?.text, 'Question text')
 const { list, correctIndex } = validateChoices((payload as any)?.choices, (payload as any)?.correctIndex)
 const explanation = typeof (payload as any)?.explanation === 'string' ? (payload as any).explanation.trim().slice(0, 500) : ''
 const number = maxQuestionNumber() + 1
 const id = `q_${randomUUID().slice(0, 8)}`
 const orderIdx = maxQuestionOrderInPresenter(presenterId) + 1
 upsertQuestion({ id, number, presenterId, text, choices: list, correctIndex, explanation, timeLimit: 20, maxScore: 1000, orderIdx })
 return questionDto({ id, number, presenterId, text, choices: list, correctIndex, explanation, timeLimit: 20, maxScore: 1000, orderIdx })
 }

export const updateQuestion = (id: string, payload: unknown) => {
 requireEditablePhase()
 const existing = listQuestions().find(q => q.id === id)
 if (!existing) throw new Error('Unknown question. Refresh and try again.')
 guardQuestionSafe(id)
 const text = clean((payload as any)?.text, 'Question text')
 const { list, correctIndex } = validateChoices((payload as any)?.choices, (payload as any)?.correctIndex)
 const explanation = typeof (payload as any)?.explanation === 'string' ? (payload as any).explanation.trim().slice(0, 500) : existing.explanation
 const dto = { ...existing, text, choices: list, correctIndex, explanation }
 upsertQuestion(dto)
 return questionDto(dto)
 }

export const removeQuestion = (id: string) => {
 requireEditablePhase()
 const existing = listQuestions().find(q => q.id === id)
 if (!existing) throw new Error('Unknown question. Refresh and try again.')
 guardQuestionSafe(id)
 deleteQuestionRow(id)
 return { deleted: true }
 }

/** Move a question up/down one position within its presenter (swap with neighbour). */
 export const moveQuestion = (id: string, direction: 'up' | 'down') => {
 requireEditablePhase()
 const existing = listQuestions().find(q => q.id === id)
 if (!existing) throw new Error('Unknown question. Refresh and try again.')
 guardQuestionSafe(id)
 const siblings = questionsOfPresenter(existing.presenterId)
 const index = siblings.findIndex(q => q.id === id)
 const neighbour = direction === 'up' ? siblings[index - 1] : siblings[index + 1]
 if (!neighbour) return { moved: false }
 if (isQuestionActive(neighbour.id)) throw new Error('The neighbouring question is currently active. Reveal it before reordering.')
 if (isQuestionAnswered(neighbour.id)) throw new Error('The neighbouring question already has answers recorded and cannot be reordered.')
 swapQuestionOrder(id, neighbour.id)
 return { moved: true, direction }
 }

/** Re-number question numbers after deletions so the board pool stays contiguous (1..N). */
 export const renumberQuestions = () => {
 const all = listQuestions()
 all.forEach((q, i) => { if (q.number !== i + 1) upsertQuestion({ ...q, number: i + 1 }) })
 }
