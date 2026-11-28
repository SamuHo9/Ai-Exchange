export interface Ranked { score: number; responseMs: number; joinedAt: number; lines?: number }
 export const quizLeaderboard = <T extends Ranked>(items: T[]) => [...items].sort((a, b) => b.score - a.score || a.responseMs - b.responseMs || a.joinedAt - b.joinedAt)
 export const bingoLeaderboard = <T extends Ranked>(items: T[]) => [...items].sort((a, b) => (b.lines ?? 0) - (a.lines ?? 0) || a.responseMs - b.responseMs || a.joinedAt - b.joinedAt)
 export const selectAwards = <T extends Ranked & { id: string }>(items: T[], wins: { participantId: string; at: number }[]) => {
 const quiz = quizLeaderboard(items)[0] ?? null
 const bingo = bingoLeaderboard(items).find(p => (p.lines ?? 0) > 0) ?? null
 const first = [...wins].sort((a, b) => a.at - b.at)[0]
 return { quizChampion: quiz, firstBingo: items.find(p => p.id === first?.participantId) ?? null, bingoMaster: bingo }
 }
