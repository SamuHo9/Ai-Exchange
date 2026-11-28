export type Phase = 'WAITING' | 'PRESENTATION' | 'QUESTION_ACTIVE' | 'QUESTION_RESULT' | 'LEADERBOARD' | 'COMPLETED'
 export type CellStatus = 'PENDING' | 'CORRECT' | 'LOCKED'
 export interface Cell { questionNumber: number; status: CellStatus; updatedAt: number | null }
 export interface Participant { id: string; name: string; employeeId: string; simulated: boolean; joinedAt: number; score: number; streak: number; responseMs: number; correctCount: number; submitted: boolean; lines: number; avatar: string }
 export interface QuizAnswer { participantId: string; questionId: string; choice: number | null; submittedAt: number | null; responseMs: number; correct: boolean; baseScore: number; streakBonus: number; earned: number }
 /**
 * Host-controlled award ceremony stages (only meaningful while phase === 'COMPLETED').
 * AWARDS_READY = event ended, waiting for the host to start; FINAL_PODIUM = ceremony done.
 * The stage is server state, so every connected client (and late joiners) is synchronized
 * through the snapshot.
 */
 export type AwardCeremonyStage = 'AWARDS_READY' | 'CEREMONY_INTRO' | 'REVEAL_BINGO_MASTER' | 'REVEAL_FIRST_BINGO' | 'REVEAL_QUIZ_CHAMPION' | 'FINAL_PODIUM'
 export interface EventSession { phase: Phase; presenterId: string | null; questionIndex: number; questionId: string | null; deadline: number | null; remainingMs: number | null; timerRunning: boolean; startedAt: number | null; awardCeremony: AwardCeremonyStage | null }
