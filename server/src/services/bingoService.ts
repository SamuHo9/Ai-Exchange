import type { Cell } from '../types/domain'
 export const createBoard = (questionNumbers: number[], random = Math.random): Cell[] => {
 const pool = [...questionNumbers]
 for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]] }
 return pool.slice(0, 16).map(questionNumber => ({ questionNumber, status: 'PENDING', updatedAt: null }))
 }
 export const completedLineIndexes = (cells: Cell[]) => {
 const lines: number[][] = []
 for (let row = 0; row < 4; row++) lines.push([0, 1, 2, 3].map(col => row * 4 + col))
 for (let col = 0; col < 4; col++) lines.push([0, 1, 2, 3].map(row => row * 4 + col))
 lines.push([0, 5, 10, 15], [3, 6, 9, 12])
 return lines.flatMap((line, index) => line.every(i => cells[i]?.status === 'CORRECT') ? [index] : [])
 }
 export const markBoard = (cells: Cell[], questionNumber: number, correct: boolean, at: number) => cells.map(cell => cell.questionNumber === questionNumber && cell.status === 'PENDING' ? { ...cell, status: correct ? 'CORRECT' as const : 'LOCKED' as const, updatedAt: at } : cell)
 export const newCompletedLines = (cells: Cell[], previous: number[]) => completedLineIndexes(cells).filter(index => !previous.includes(index))
