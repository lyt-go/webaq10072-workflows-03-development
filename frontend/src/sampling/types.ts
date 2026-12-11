/**
 * 晚班安全率抽核领域模型。
 *
 * 排位口径固定采用运营概览模块表对外公布的整数安全率
 * （safe / total 四舍五入到整数百分比），与值班长在概览表看到的
 * 80% / 78% 完全一致；真实安全条数、总条数与精确比率只在报告快照里留底。
 */

export const SAMPLING_THRESHOLD = 80

export type SamplingCaliber = 'published-integer'

export const SAMPLING_CALIBER_LABEL: Record<SamplingCaliber, string> = {
  'published-integer': '运营概览整数公布安全率（四舍五入，阈值 80%）',
}

export type SamplingShift = '早班' | '晚班' | '发布值守'

/** 某一轮抽核时，一个候选模块的冻结数字。 */
export interface CandidateSnapshot {
  moduleKey: string
  moduleName: string
  /** 抽核时点真实安全条数（安全判定 === '安全'）。 */
  safe: number
  /** 抽核时点真实登记总条数。 */
  total: number
  /** 精确比率（百分数，不四舍五入），例如 79.5。 */
  actualRate: number
  /** 运营概览按整数公布的比率，例如 80。 */
  publishedRate: number
  /** 复盘排期时间（ISO，仅用于排序）。 */
  reviewAt: string
  /** 复盘时间的可读标签（不依赖浏览器时区）。 */
  reviewLabel: string
}

export type SamplingRoundStatus = '待确认' | '已确认' | '已交接'

/** 一轮“每班一个名额”的抽核报告，数字在分配瞬间冻结。 */
export interface SamplingRound {
  id: string
  shift: SamplingShift
  caliber: SamplingCaliber
  threshold: number
  createdAt: string
  confirmedAt?: string
  status: SamplingRoundStatus
  /** 按复盘先后排序的全部候选及其当轮数字快照。 */
  candidates: CandidateSnapshot[]
  winnerKey: string
  winnerName: string
  /** 获选缘由（人类可读，写入交接材料正文）。 */
  reason: string
  /** 生成的交接材料 id（handover ledger）。 */
  materialId?: string
  /** 送交后生成的交接单 id。 */
  handoverId?: string
  handoverDesk?: SamplingShift
}

/** 交接材料/回执里携带的抽核依据（与 SamplingRound 的报告部分同构）。 */
export type SamplingBasis = SamplingRound
