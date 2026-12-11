/**
 * 安全报告专用下载脚本。
 *
 * 该模块只在运营概览点击「安全报告」时由 Overview 动态 import() 拉取，
 * 生产构建会输出独立 chunk（assets/security-report-[hash].js）；
 * 仅打开运营概览查看模块表时不会请求本脚本。
 * 报告正文仍由 domain/analysis.generateSecurityReport 生成，内容保持原样。
 */
import { generateSecurityReport } from '@/domain/analysis'

export function downloadSecurityReport(): void {
  const report = generateSecurityReport()
  const blob = new Blob([report], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `security-report-${Date.now()}.txt`
  document.body.appendChild(anchor)
  anchor.click()
  document.body.removeChild(anchor)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
