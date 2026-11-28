import type { AwardCeremonyStage, EventSession, Phase } from '../types/domain'

/** Host actions that the control room can trigger. */
 export type HostAction =
 | 'startEvent'
 | 'selectSegment'
 | 'startQuestion'
 | 'stopTimer'
 | 'resumeTimer'
 | 'revealAnswer'
 | 'showLeaderboard'
 | 'nextQuestion'
 | 'endEvent'
 | 'resetDemo'
 | 'addSimulated'
 | 'removeSimulated'
 | 'simulateAnswers'
 | 'startCeremony'
 | 'advanceCeremony'
 | 'skipCeremony'
 | 'restartCeremony'

/**
 * Authoritative state machine for the demo event.
 * The server enforces this table; the client mirrors it only to disable
 * controls and explain why (the server remains the source of truth).
 */
 export const HOST_ACTIONS: Record<Phase, HostAction[]> = {
 WAITING: ['startEvent', 'selectSegment', 'addSimulated', 'removeSimulated', 'resetDemo'],
 PRESENTATION: ['selectSegment', 'startQuestion', 'nextQuestion', 'endEvent', 'addSimulated', 'removeSimulated', 'resetDemo'],
 QUESTION_ACTIVE: ['stopTimer', 'resumeTimer', 'revealAnswer', 'simulateAnswers', 'endEvent', 'resetDemo'],
 QUESTION_RESULT: ['startQuestion', 'showLeaderboard', 'selectSegment', 'nextQuestion', 'endEvent', 'addSimulated', 'removeSimulated', 'resetDemo'],
 LEADERBOARD: ['selectSegment', 'nextQuestion', 'endEvent', 'addSimulated', 'removeSimulated', 'resetDemo'],
 COMPLETED: ['resetDemo', 'startCeremony', 'advanceCeremony', 'skipCeremony', 'restartCeremony'],
 }

const PHASE_CONTEXT: Record<Phase, string> = {
 WAITING: 'before the event has started',
 PRESENTATION: 'during a presentation segment',
 QUESTION_ACTIVE: 'while a question is active',
 QUESTION_RESULT: 'immediately after the reveal',
 LEADERBOARD: 'on the leaderboard screen',
 COMPLETED: 'after the event has ended',
 }

/** Human-readable label for each host action (used in error messages). */
 export const HOST_ACTION_LABELS: Record<HostAction, string> = {
 startEvent: 'Starting the event',
 selectSegment: 'Selecting a presenter',
 startQuestion: 'Starting a question',
 stopTimer: 'Stopping the timer',
 resumeTimer: 'Resuming the timer',
 revealAnswer: 'Revealing the answer',
 showLeaderboard: 'Showing the leaderboard',
 nextQuestion: 'Advancing to the next question',
 endEvent: 'Ending the event',
 resetDemo: 'Resetting the demo',
 addSimulated: 'Adding simulated participants',
 removeSimulated: 'Removing simulated participants',
 simulateAnswers: 'Simulating answers',
 startCeremony: 'Starting the award ceremony',
 advanceCeremony: 'Advancing the award ceremony',
 skipCeremony: 'Skipping to the final podium',
 restartCeremony: 'Restarting the ceremony presentation',
 }

export const canHost = (phase: Phase, action: HostAction) => HOST_ACTIONS[phase]?.includes(action) ?? false

/** Build the standard rejection message for an invalid host transition. */
 export const transitionError = (phase: Phase, action: HostAction) =>
 new Error(`${HOST_ACTION_LABELS[action]} is not available ${PHASE_CONTEXT[phase]}.`)

export const assertHostAction = (phase: Phase, action: HostAction) => {
 if (!canHost(phase, action)) throw transitionError(phase, action)
 }

/** The award ceremony advances through these stages, controlled entirely by the host. */
 export const CEREMONY_ORDER: AwardCeremonyStage[] = ['AWARDS_READY', 'CEREMONY_INTRO', 'REVEAL_BINGO_MASTER', 'REVEAL_FIRST_BINGO', 'REVEAL_QUIZ_CHAMPION', 'FINAL_PODIUM']

export const initialEventState = (): EventSession => ({ phase: 'WAITING', presenterId: null, questionIndex: 0, questionId: null, deadline: null, remainingMs: null, timerRunning: false, startedAt: null, awardCeremony: null })
 export const transition = (state: EventSession, phase: Phase): EventSession => ({ ...state, phase })
