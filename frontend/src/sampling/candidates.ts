import type { CandidateSnapshot } from './types'

/**
 * 本轮晚班抽核的两个固定候选模块。
 * 复盘时间按场景排期固定：事件属性先到点，URL解析后到。
 * reviewAt 仅用于先后排序；reviewLabel 直接展示，避免浏览器时区改写。
 */
export const SAMPLING_CANDIDATE_KEYS = ['event2', 'url'] as const

export const REVIEW_SCHEDULE: Record<string, { reviewAt: string; reviewLabel: string }> = {
  event2: {
    reviewAt: '2026-12-11T14:00:00+08:00',
    reviewLabel: '2026-12-11 14:00（北京时间）复盘',
  },
  url: {
    reviewAt: '2026-12-11T16:00:00+08:00',
    reviewLabel: '2026-12-11 16:00（北京时间）复盘',
  },
}

/** 候选在抽核队列里的固定展示顺序（复盘先后）。 */
export function candidateOrder(key: string): number {
  const index = (SAMPLING_CANDIDATE_KEYS as readonly string[]).indexOf(key)
  return index < 0 ? Number.MAX_SAFE_INTEGER : index
}

export function withSchedule(snapshot: Omit<CandidateSnapshot, 'reviewAt' | 'reviewLabel'>): CandidateSnapshot {
  const schedule = REVIEW_SCHEDULE[snapshot.moduleKey]
  if (!schedule) throw new Error(`候选模块 ${snapshot.moduleKey} 没有复盘排期`)
  return { ...snapshot, reviewAt: schedule.reviewAt, reviewLabel: schedule.reviewLabel }
}
