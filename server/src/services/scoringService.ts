export const calculateBaseScore = (remainingMs: number, totalMs: number, minimum = 500, maximum = 1000) => Math.round(minimum + (maximum - minimum) * Math.max(0, Math.min(totalMs, remainingMs)) / totalMs)
 export const streakBonusFor = (streak: number) => streak === 2 ? 100 : streak === 3 ? 200 : streak >= 4 ? 300 : 0
 export const scoreAnswer = (correct: boolean, remainingMs: number, totalMs: number, priorStreak: number) => {
 const streak = correct ? priorStreak + 1 : 0
 const baseScore = correct ? calculateBaseScore(remainingMs, totalMs) : 0
 const streakBonus = correct ? streakBonusFor(streak) : 0
 return { streak, baseScore, streakBonus, earned: baseScore + streakBonus }
 }
