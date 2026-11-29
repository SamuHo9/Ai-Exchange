export type Phase = 'WAITING' | 'PRESENTATION' | 'QUESTION_ACTIVE' | 'QUESTION_RESULT' | 'LEADERBOARD' | 'COMPLETED'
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
 export const HOST_ACTIONS: Record<Phase, HostAction[]> = {
 WAITING: ['startEvent', 'selectSegment', 'addSimulated', 'removeSimulated', 'resetDemo'],
 PRESENTATION: ['selectSegment', 'startQuestion', 'nextQuestion', 'endEvent', 'addSimulated', 'removeSimulated', 'resetDemo'],
 QUESTION_ACTIVE: ['stopTimer', 'resumeTimer', 'revealAnswer', 'simulateAnswers', 'endEvent', 'resetDemo'],
 QUESTION_RESULT: ['startQuestion', 'showLeaderboard', 'selectSegment', 'nextQuestion', 'endEvent', 'addSimulated', 'removeSimulated', 'resetDemo'],
 LEADERBOARD: ['selectSegment', 'nextQuestion', 'endEvent', 'addSimulated', 'removeSimulated', 'resetDemo'],
 COMPLETED: ['resetDemo', 'startCeremony', 'advanceCeremony', 'skipCeremony', 'restartCeremony'],
 }
 export type CellStatus = 'PENDING' | 'CORRECT' | 'LOCKED'
 export type AwardCeremonyStage = 'AWARDS_READY' | 'CEREMONY_INTRO' | 'REVEAL_BINGO_MASTER' | 'REVEAL_FIRST_BINGO' | 'REVEAL_QUIZ_CHAMPION' | 'FINAL_PODIUM'
 export interface Presenter { id: string; name: string; title: string; order: number }
 export interface Question { id: string; number: number; presenterId: string; text: string; choices: string[]; correctIndex: number; explanation: string; timeLimit: number; maxScore: number; order: number }
 export interface Participant { id: string; name: string; employeeId: string; simulated: boolean; joinedAt: number; score: number; streak: number; responseMs: number; correctCount: number; submitted: boolean; lines: number; avatar: string; avatarUrl?: string | null }
 export interface BingoCell { questionNumber: number; status: CellStatus; updatedAt: number | null }
 export interface BingoBoard { cells: BingoCell[] }
 export interface BingoWin { participantId: string; name: string; lineCount: number; at: number }
 export interface AnswerStat { choice: number; count: number }
 export interface AnswerResult { correctIndex: number; explanation: string; distribution: AnswerStat[]; correctPercent: number; fastest: string | null; baseScore: number; streakBonus: number; earned: number; isCorrect: boolean; choice?: number | null }
 export interface AwardResult { quizChampion: Participant | null; firstBingo: Participant | null; bingoMaster: Participant | null }
 export interface EventState { phase: Phase; presenterId: string | null; questionIndex: number; questionId: string | null; deadline: number | null; remainingMs: number | null; timerRunning: boolean; submittedCount: number; connectedCount: number; participantCount: number; totalBingoLines?: number; awardCeremony: AwardCeremonyStage | null; playedQuestionIds: string[]; result: AnswerResult | null; winners: BingoWin[]; awards: AwardResult | null }
 export interface PlayerState { participant: Participant; board: BingoBoard; completedLines: number[]; answerQuestionId?: string | null; answerSubmitted: boolean; answerResult: AnswerResult | null; rank: number; avatar: string; avatarUrl: string | null }
 export interface AvatarInfo { avatar: string; custom: boolean; avatarUrl: string | null }
 export interface Snapshot { event: EventState; participants: Participant[]; leaderBoard: Participant[]; bingoLeaderboard: Participant[]; presenters: Presenter[]; questions: Question[]; winners: BingoWin[]; result: AnswerResult | null; awards: AwardResult | null }
