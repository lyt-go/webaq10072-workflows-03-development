import type { SamplingRound } from './types'

function formatTime(iso?: string): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

/**
 * 把已确认的抽核报告渲染成交接材料正文。
 * 正文只读取轮次快照，绝不重新统计，因此补登后的数字变化不会改写依据。
 */
export function renderSamplingReportBody(round: SamplingRound): string {
  const lines: string[] = []
  lines.push('晚班安全率抽核报告（交接依据）')
  lines.push(`报告轮次：${round.id}`)
  lines.push(`值守班次：${round.shift}（每班一个抽核名额）`)
  lines.push(`排位口径：运营概览按整数公布的安全率（安全条数÷总条数后四舍五入到整数百分比），80% 为排位阈值`)
  lines.push(`报告生成时间：${formatTime(round.createdAt)}`)
  if (round.confirmedAt) lines.push(`值班长确认时间：${formatTime(round.confirmedAt)}`)
  lines.push('')
  lines.push(`获选模块：${round.winnerName}（模块标识 ${round.winnerKey}）`)
  lines.push('获选缘由：')
  lines.push(round.reason)
  lines.push('')
  lines.push('本轮两个候选的安全条数与总条数（分配当时冻结，之后重新统计不覆盖本依据）：')
  round.candidates.forEach((candidate, index) => {
    lines.push(
      `  ${index + 1}. ${candidate.moduleName}（${candidate.moduleKey}）：安全 ${candidate.safe} 条，总条数 ${candidate.total} 条；`
      + `精确比率 ${candidate.actualRate.toFixed(2)}%，运营概览整数公布 ${candidate.publishedRate}%；复盘时间：${candidate.reviewLabel}。`
      + (candidate.moduleKey === round.winnerKey ? '【本轮获名额】' : '【未获名额，保留待抽核资格】'),
    )
  })
  lines.push('')
  lines.push('办理要求：晚班按本报告获选模块实际抽核办结；未获名额的候选不得随同本报告办理。下载的内部回执应与本报告记载的模块、缘由及候选数字一致。')
  lines.push('（本报告由注入过滤管理台晚班抽核流程自动生成并经值班长确认）')
  return lines.join('\n')
}

/** 交接材料标题（≤80 字符）。 */
export function samplingMaterialTitle(round: SamplingRound): string {
  const stamp = round.createdAt.slice(0, 10).replace(/-/g, '')
  return `晚班抽核报告·${round.winnerName}·${stamp}·${round.id.slice(-6)}`
}
