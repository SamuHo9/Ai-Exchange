import { describe, expect, it } from 'vitest'
 import { calculateBaseScore, scoreAnswer, streakBonusFor } from '../server/src/services/scoringService'
 import { bingoLeaderboard, quizLeaderboard, selectAwards } from '../server/src/services/leaderboardService'
 import { completedLineIndexes, markBoard, newCompletedLines } from '../server/src/services/bingoService'
 import type { Cell } from '../server/src/types/domain'

const board = (): Cell[] => Array.from({ length: 16 }, (_, questionNumber) => ({ questionNumber: questionNumber + 1, status: 'PENDING', updatedAt: null }))
 describe('quiz scoring', () => {
 it('awards more points for faster correct answers with limits', () => { expect(calculateBaseScore(20000, 20000)).toBe(1000); expect(calculateBaseScore(0, 20000)).toBe(500); expect(calculateBaseScore(-1, 20000)).toBe(500); expect(calculateBaseScore(30000, 20000)).toBe(1000) })
 it('calculates streak bonuses and resets on a miss', () => { expect(streakBonusFor(1)).toBe(0); expect(streakBonusFor(2)).toBe(100); expect(streakBonusFor(3)).toBe(200); expect(streakBonusFor(4)).toBe(300); expect(scoreAnswer(false, 10000, 20000, 4)).toEqual({ streak: 0, baseScore: 0, streakBonus: 0, earned: 0 }) })
 it('sorts quiz leaderboard by score, time, then join time', () => { const rows = [{ id: 'c', score: 100, responseMs: 300, joinedAt: 1 }, { id: 'b', score: 100, responseMs: 200, joinedAt: 4 }, { id: 'a', score: 100, responseMs: 200, joinedAt: 2 }]; expect(quizLeaderboard(rows).map(x => x.id)).toEqual(['a', 'b', 'c']) })
 })
 describe('Bingo', () => {
 it('detects rows, columns and both diagonals', () => { let cells = board(); for (const i of [0,1,2,3,4,8,12,5,10,15,6,9,14]) cells[i].status = 'CORRECT'; expect(completedLineIndexes(cells)).toEqual([0,4,6,8,9]) })
 it('detects multiple new lines from one answer and prevents duplicate lines', () => { const cells = board(); for (const i of [0,1,2,4,8]) cells[i].status = 'CORRECT'; expect(newCompletedLines(cells, [])).toEqual([]); cells[3].status = 'CORRECT'; cells[12].status = 'CORRECT'; const fresh = newCompletedLines(cells, []); expect(fresh).toEqual([0,4]); expect(newCompletedLines(cells, fresh)).toEqual([]) })
 it('changes only pending cells and locks permanently', () => { let cells = markBoard(board(), 1, false, 100); cells = markBoard(cells, 1, true, 200); expect(cells[0]).toEqual({ questionNumber: 1, status: 'LOCKED', updatedAt: 100 }) })
 it('selects First Bingo by timestamp and Bingo Master with response-time tie break', () => { const players = [{ id: 'a', score: 1, responseMs: 30, joinedAt: 1, lines: 2 }, { id: 'b', score: 5, responseMs: 10, joinedAt: 2, lines: 2 }, { id: 'c', score: 0, responseMs: 1, joinedAt: 3, lines: 0 }]; const awards = selectAwards(players, [{ participantId: 'b', at: 20 }, { participantId: 'a', at: 10 }]); expect(awards.firstBingo?.id).toBe('a'); expect(awards.bingoMaster?.id).toBe('b'); expect(awards.quizChampion?.id).toBe('b') })
 it('does not invent an award when nobody completes a line', () => { const awards = selectAwards([{ id: 'x', score: 1, responseMs: 0, joinedAt: 1, lines: 0 }], []); expect(awards.firstBingo).toBeNull(); expect(awards.bingoMaster).toBeNull() })
 it('sorts Bingo board by lines then response time', () => { const rows = [{ id: 'a', score: 2, responseMs: 20, joinedAt: 1, lines: 1 }, { id: 'b', score: 0, responseMs: 30, joinedAt: 2, lines: 2 }]; expect(bingoLeaderboard(rows).map(x => x.id)).toEqual(['b', 'a']) })
 })
