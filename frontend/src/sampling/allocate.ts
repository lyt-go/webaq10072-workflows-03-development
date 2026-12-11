import { MODULE_BY_KEY } from '@/data/modules'
import { listRows } from '@/data/local-store'
import { SAMPLING_THRESHOLD, type CandidateSnapshot } from './types'
import { SAMPLING_CANDIDATE_KEYS, withSchedule } from './candidates'

/** 与运营概览 aggregateSecuritySummary 完全一致的整数公布口径。 */
export function publishedRateOf(safe: number, total: number): number {
  return total > 0 ? Math.round((safe / total) * 100) : 0
}

export function exactRateOf(safe: number, total: number): number {
  return total > 0 ? (safe / total) * 100 : 0
}

/** 读取某个模块当前真实的安全条数与总条数（不做任何冻结）。 */
export function liveCounts(moduleKey: string): { safe: number; total: number } {
  const rows = listRows(moduleKey)
  const safe = rows.filter((row) => String(row['安全判定'] ?? '') === '安全').length
  return { safe, total: rows.length }
}

/**
 * 构建本轮候选的实时数字快照。
 * 顺序固定按复盘时间先后（事件属性在前，URL解析在后）。
 */
export function buildCandidates(): CandidateSnapshot[] {
  return SAMPLING_CANDIDATE_KEYS.map((key) => {
    const meta = MODULE_BY_KEY.get(key)
    if (!meta) throw new Error(`抽核候选模块 ${key} 未登记`)
    const { safe, total } = liveCounts(key)
    return withSchedule({
      moduleKey: key,
      moduleName: meta.name,
      safe,
      total,
      actualRate: exactRateOf(safe, total),
      publishedRate: publishedRateOf(safe, total),
    })
  }).sort((a, b) => a.reviewAt.localeCompare(b.reviewAt))
}

export interface Allocation {
  winnerKey: string
  winnerName: string
  reason: string
}

function rateText(c: CandidateSnapshot): string {
  return `${c.moduleName} 安全${c.safe}条/总${c.total}条（实际${c.actualRate.toFixed(2)}%，整数公布${c.publishedRate}%）`
}

/**
 * 每班一个名额的分配规则（口径：整数公布安全率，阈值 80%）：
 * 1. 公布率低于 80% 的候选优先抽核；多个低于时取公布率最低、再按复盘先后。
 * 2. 没有低于 80% 的项目时，名额留给复盘时间最先到点的候选。
 * 值班长不能另行挑选模块。
 */
export function allocateOneQuota(candidates: CandidateSnapshot[], threshold: number = SAMPLING_THRESHOLD): Allocation {
  if (candidates.length === 0) throw new Error('本班没有可分配的抽核候选')
  const below = candidates.filter((c) => c.publishedRate < threshold)
  const orderedByReview = [...candidates].sort((a, b) => a.reviewAt.localeCompare(b.reviewAt))

  if (below.length > 0) {
    const winner = [...below].sort(
      (a, b) => a.publishedRate - b.publishedRate || a.reviewAt.localeCompare(b.reviewAt),
    )[0]
    const others = candidates.filter((c) => c.moduleKey !== winner.moduleKey)
    const reason = [
      `按本班采用的「整数公布安全率」口径（阈值 ${threshold}%）排位，${rateText(winner)}，公布率低于 ${threshold}%，属于先抽核项目，本班唯一抽核名额分配给${winner.moduleName}。`,
      others.length > 0 ? `其余候选：${others.map(rateText).join('；')}，本轮不获名额，保留原待抽核资格。` : '',
    ].filter(Boolean).join('')
    return { winnerKey: winner.moduleKey, winnerName: winner.moduleName, reason }
  }

  const winner = orderedByReview[0]
  const rest = orderedByReview.slice(1)
  const tieDescription = orderedByReview.map((c) => `${c.moduleName}公布率${c.publishedRate}%`).join('、')
  const reason = [
    `按本班采用的「整数公布安全率」口径（阈值 ${threshold}%）排位，${tieDescription}，均不低于 ${threshold}%，没有低于口径的项目。`,
    `因此本班把唯一抽核名额留给复盘时间最先到点的${winner.moduleName}（${winner.reviewLabel}）；${rateText(winner)}。`,
    rest.length > 0
      ? `其后到点的候选为${rest.map((c) => `${c.moduleName}（${c.reviewLabel}，${rateText(c)}）`).join('；')}，本轮不获名额，保留原待抽核资格。`
      : '',
  ].filter(Boolean).join('')
  return { winnerKey: winner.moduleKey, winnerName: winner.moduleName, reason }
}
