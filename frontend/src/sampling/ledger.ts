import {
  changeRelease,
  dispatchMaterial,
  readLedger,
  registerSamplingMaterial,
  type Desk,
} from '@/handover/ledger'
import { allocateOneQuota, buildCandidates } from './allocate'
import {
  SAMPLING_CALIBER_LABEL,
  SAMPLING_THRESHOLD,
  type SamplingRound,
  type SamplingShift,
} from './types'

const STORAGE_KEY = 'inject-filter-desk:sampling:v1'

type SamplingStore = { version: 1; rounds: SamplingRound[] }

const now = () => new Date().toISOString()
const newId = () => globalThis.crypto?.randomUUID?.() ?? `sampling-${Date.now()}-${Math.random().toString(36).slice(2)}`

export function readSamplingStore(): SamplingStore {
  if (typeof window === 'undefined' || !window.localStorage) return { version: 1, rounds: [] }
  const raw = window.localStorage.getItem(STORAGE_KEY)
  if (!raw) return { version: 1, rounds: [] }
  try {
    const parsed = JSON.parse(raw) as Partial<SamplingStore>
    if (parsed.version !== 1 || !Array.isArray(parsed.rounds)) throw new Error('抽核台账格式无法读取')
    return { version: 1, rounds: parsed.rounds }
  } catch (cause) {
    if (cause instanceof Error && cause.message === '抽核台账格式无法读取') throw cause
    window.localStorage.removeItem(STORAGE_KEY)
    return { version: 1, rounds: [] }
  }
}

function writeStore(store: SamplingStore): void {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store))
}

function updateStore<T>(operation: (store: SamplingStore) => T): T {
  const store = readSamplingStore()
  const result = operation(store)
  writeStore(store)
  return result
}

export function listRounds(): SamplingRound[] {
  return readSamplingStore().rounds.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export function getRound(id: string): SamplingRound | undefined {
  return readSamplingStore().rounds.find((round) => round.id === id)
}

/** 某班次最新一轮（页面打开时优先展示）。 */
export function latestRoundForShift(shift: SamplingShift): SamplingRound | undefined {
  return listRounds().find((round) => round.shift === shift)
}

/**
 * 值班长申请抽核：读取当前真实条数 → 按采用口径分配每班唯一名额
 * → 生成带候选数字快照的待确认报告。全程不允许手工挑模块。
 */
export function applySampling(shift: SamplingShift): SamplingRound {
  const candidates = buildCandidates()
  const allocation = allocateOneQuota(candidates, SAMPLING_THRESHOLD)
  const timestamp = now()
  const round: SamplingRound = {
    id: `SP-${timestamp.slice(0, 10).replace(/-/g, '')}-${newId().slice(0, 8)}`,
    shift,
    caliber: 'published-integer',
    threshold: SAMPLING_THRESHOLD,
    createdAt: timestamp,
    status: '待确认',
    candidates,
    winnerKey: allocation.winnerKey,
    winnerName: allocation.winnerName,
    reason: allocation.reason,
  }
  return updateStore((store) => {
    store.rounds.push(round)
    return round
  })
}

/** 值班长确认报告；确认后快照即为交给晚班的依据，不再随统计变化。 */
export function confirmRound(id: string): SamplingRound {
  return updateStore((store) => {
    const round = store.rounds.find((item) => item.id === id)
    if (!round) throw new Error('没有找到这份抽核报告')
    if (round.status !== '待确认') throw new Error('抽核报告已经确认或已交接')
    round.status = '已确认'
    round.confirmedAt = now()
    return round
  })
}

/** 用已确认报告在交接台账登记一份草稿材料（正文=冻结报告）。 */
export function createMaterialForRound(id: string): string {
  const round = getRound(id)
  if (!round) throw new Error('没有找到这份抽核报告')
  if (round.status === '待确认') throw new Error('请先确认抽核报告')
  if (round.materialId) return round.materialId
  const materialId = registerSamplingMaterial(round)
  updateStore((store) => {
    const target = store.rounds.find((item) => item.id === id)
    if (target) target.materialId = materialId
  })
  return materialId
}

/** 核发报告材料第 1 版。 */
export function releaseRoundMaterial(id: string): void {
  const round = getRound(id)
  if (!round?.materialId) throw new Error('请先生成交接材料')
  changeRelease(round.materialId, 1, '已核发')
}

/** 把已核发的报告材料送交指定接班席（默认晚班），生成交接单。 */
export function dispatchRound(id: string, desk: Desk): string {
  const round = getRound(id)
  if (!round?.materialId) throw new Error('请先生成交接材料')
  if (round.handoverId) return round.handoverId
  const handoverId = dispatchMaterial(round.materialId, 1, desk, round.id)
  updateStore((store) => {
    const target = store.rounds.find((item) => item.id === id)
    if (target) {
      target.handoverId = handoverId
      target.handoverDesk = desk as SamplingShift
      target.status = '已交接'
    }
  })
  return handoverId
}

/** 一键完成：登记材料 → 核发 → 送交本班接班席（场景中即晚班）。 */
export function quickHandoverToNight(id: string): { materialId: string; handoverId: string } {
  const materialId = createMaterialForRound(id)
  const round = getRound(id)
  if (!round) throw new Error('没有找到这份抽核报告')
  // 若材料尚未核发则核发（已核发时 changeRelease 会按状态报错）。
  const ledger = readLedger()
  const material = ledger.materials.find((item) => item.id === materialId)
  const revision = material?.revisions.find((item) => item.number === 1)
  if (!revision) throw new Error('交接材料版本缺失')
  if (revision.state === '草稿') changeRelease(materialId, 1, '已核发')
  const handoverId = dispatchRound(id, round.shift)
  return { materialId, handoverId }
}

export function caliberLabel(): string {
  return SAMPLING_CALIBER_LABEL['published-integer']
}
