<template>
  <section class="page handover-page sampling-page" data-testid="sampling-desk">
    <header class="page-head">
      <div>
        <h2>晚班抽核</h2>
        <p class="page-desc">运营概览安全率异常时，按每班一个名额办理晚班抽核；分配口径与概览表的整数公布安全率一致，报告数字在确认时冻结并随交接材料送交。</p>
      </div>
      <RouterLink class="btn" to="/">返回运营概览</RouterLink>
    </header>

    <div class="sampling-policy handover-card">
      <label class="sampling-shift-field">
        <span>值守班次（每班一个名额）</span>
        <select v-model="shift" data-testid="sampling-shift">
          <option v-for="name in shifts" :key="name" :value="name">{{ name }}</option>
        </select>
      </label>
      <p class="sampling-caliber" data-testid="caliber-note">排位口径：{{ caliberLabel() }}；低于 {{ threshold }}% 的项目先抽核；没有低于 {{ threshold }}% 时，名额留给复盘时间最先到点的项目。值班长无需也不能另行挑选模块。</p>
      <button class="btn primary" type="button" data-testid="apply-sampling" :disabled="busy" @click="apply">
        {{ busy ? '分配中…' : '申请抽核并分配名额' }}
      </button>
    </div>

    <h3>本轮候选与实时条数</h3>
    <div class="table-scroll">
      <table class="data-table" data-testid="candidate-table">
        <thead>
          <tr>
            <th>候选模块</th>
            <th>安全条数</th>
            <th>总条数</th>
            <th>实际比率</th>
            <th>概览整数公布率</th>
            <th>复盘时间</th>
            <th>当前资格</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="candidate in candidates" :key="candidate.moduleKey" :data-testid="`candidate-row-${candidate.moduleKey}`">
            <td>{{ candidate.moduleName }}</td>
            <td :data-testid="`candidate-safe-${candidate.moduleKey}`">{{ candidate.safe }}</td>
            <td :data-testid="`candidate-total-${candidate.moduleKey}`">{{ candidate.total }}</td>
            <td>{{ candidate.actualRate.toFixed(2) }}%</td>
            <td>
              <span class="safe-rate-tag" :class="candidate.publishedRate >= 80 ? 'pass-tag' : candidate.publishedRate >= 50 ? 'warn-tag' : 'fail-tag'" :data-testid="`candidate-published-${candidate.moduleKey}`">
                {{ candidate.publishedRate }}%
              </span>
            </td>
            <td>{{ candidate.reviewLabel }}</td>
            <td>
              <span v-if="active && active.winnerKey === candidate.moduleKey" class="pass-tag">本轮获名额</span>
              <span v-else class="warn-tag">待抽核</span>
            </td>
          </tr>
          <tr v-if="!candidates.length"><td colspan="7" class="empty-state">暂无抽核候选模块</td></tr>
        </tbody>
      </table>
    </div>

    <article v-if="active" class="handover-card sampling-report" data-testid="sampling-report" :data-round-id="active.id">
      <h3>
        抽核报告
        <span class="sampling-report-id" data-testid="report-id">{{ active.id }}</span>
        <span class="sampling-status" :class="`status-${active.status}`" data-testid="report-status">{{ active.status }}</span>
      </h3>
      <dl class="sampling-facts">
        <dt>值守班次</dt><dd data-testid="report-shift">{{ active.shift }}（每班一个名额）</dd>
        <dt>采用口径</dt><dd data-testid="report-caliber">{{ caliberLabel() }}；阈值 {{ active.threshold }}%</dd>
        <dt>获选模块</dt>
        <dd><strong class="sampling-winner" data-testid="winner-module">{{ active.winnerName }}（{{ active.winnerKey }}）</strong></dd>
        <dt>获选缘由</dt><dd class="sampling-reason" data-testid="report-reason">{{ active.reason }}</dd>
        <dt>生成时间</dt><dd>{{ formatTime(active.createdAt) }}</dd>
        <dt v-if="active.confirmedAt">确认时间</dt><dd v-if="active.confirmedAt" data-testid="confirm-time">{{ formatTime(active.confirmedAt) }}</dd>
      </dl>

      <h4>该轮两个候选的冻结数字（分配当时）</h4>
      <div class="table-scroll">
        <table class="data-table" data-testid="report-candidates">
          <thead>
            <tr><th>候选模块</th><th>安全条数</th><th>总条数</th><th>实际比率</th><th>整数公布率</th><th>复盘时间</th><th>本轮结果</th></tr>
          </thead>
          <tbody>
            <tr v-for="candidate in active.candidates" :key="candidate.moduleKey" :data-testid="`report-candidate-${candidate.moduleKey}`">
              <td>{{ candidate.moduleName }}</td>
              <td :data-testid="`report-safe-${candidate.moduleKey}`">{{ candidate.safe }}</td>
              <td :data-testid="`report-total-${candidate.moduleKey}`">{{ candidate.total }}</td>
              <td>{{ candidate.actualRate.toFixed(2) }}%</td>
              <td>{{ candidate.publishedRate }}%</td>
              <td>{{ candidate.reviewLabel }}</td>
              <td>
                <span v-if="candidate.moduleKey === active.winnerKey" class="pass-tag" data-testid="winner-flag">获选</span>
                <span v-else class="warn-tag" data-testid="loser-flag">未获名额·保留待抽核资格</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="sampling-actions">
        <button v-if="active.status === '待确认'" class="btn primary" type="button" data-testid="confirm-report" :disabled="busy" @click="confirmActive">
          确认抽核报告（冻结依据）
        </button>

        <template v-if="active.status !== '待确认'">
          <button v-if="!active.materialId" class="btn primary" type="button" data-testid="create-material" :disabled="busy" @click="createMaterial">
            用获选报告生成交接材料
          </button>

          <template v-if="active.materialId">
            <p class="sampling-material-line" data-testid="material-line">
              交接材料：《{{ activeMaterial?.title ?? '抽核报告材料' }}》 · 第 1 版 · {{ activeRevision?.state ?? '未知' }}
            </p>
            <button v-if="activeRevision?.state === '草稿'" class="btn" type="button" data-testid="release-material" :disabled="busy" @click="releaseMaterial">
              核发材料
            </button>
            <template v-if="activeRevision?.state === '已核发' && !active.handoverId">
              <label class="sampling-desk-pick">
                送交接班席
                <select v-model="dispatchDesk" data-testid="dispatch-desk">
                  <option v-for="name in receivingDesks" :key="name" :value="name">{{ name }}</option>
                </select>
              </label>
              <button class="btn primary" type="button" data-testid="dispatch-material" :disabled="busy" @click="dispatch">送交接班席</button>
            </template>
            <p v-if="active.handoverId" class="sampling-handover-line" data-testid="handover-line">
              已送交 {{ active.handoverDesk }} 接班席（交接单 {{ active.handoverId }}）。
              <RouterLink class="link" to="/handover/desk" data-testid="goto-handover-desk">前往接班办理领取并办结 →</RouterLink>
            </p>
          </template>

          <RouterLink v-if="active.handoverId" class="btn" to="/handover/desk" data-testid="goto-handover-desk-btn">前往接班办理</RouterLink>
          <button v-else class="btn ghost sampling-quick-btn" type="button" data-testid="quick-handover" :disabled="busy" @click="quickHandover">
            快捷：一键生成材料、核发并送交{{ active.shift }}
          </button>
        </template>
      </div>
    </article>

    <section class="sampling-queue" aria-label="待抽核资格队列">
      <h3>待抽核资格</h3>
      <ul class="handover-list" data-testid="eligibility-list">
        <li v-for="candidate in candidates" :key="candidate.moduleKey" :data-testid="`eligibility-${candidate.moduleKey}`">
          <strong>{{ candidate.moduleName }}</strong>
          <span v-if="active && active.winnerKey === candidate.moduleKey" class="pass-tag">已获本轮名额，报告随交接送晚班</span>
          <span v-else class="warn-tag">未获名额，保留原待抽核资格，不随同本报告办理</span>
        </li>
      </ul>
    </section>

    <section v-if="rounds.length" aria-label="历史抽核报告">
      <h3>历史抽核报告</h3>
      <ul class="handover-list" data-testid="round-history">
        <li v-for="round in rounds" :key="round.id">
          <button class="btn" type="button" :data-testid="`round-item-${round.id}`" @click="selectRound(round.id)">
            {{ round.createdAt.replace('T', ' ').slice(0, 19) }} · {{ round.shift }} · 获选 {{ round.winnerName }}
          </button>
          <span>{{ round.status }}</span>
        </li>
      </ul>
    </section>

    <p v-if="notice" role="status" class="sampling-notice" data-testid="sampling-notice">{{ notice }}</p>
    <p v-if="error" role="alert" class="error-text" data-testid="sampling-error">{{ error }}</p>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { buildCandidates } from '@/sampling/allocate'
import {
  applySampling,
  confirmRound,
  createMaterialForRound,
  dispatchRound,
  listRounds,
  quickHandoverToNight,
  releaseRoundMaterial,
  caliberLabel,
} from '@/sampling/ledger'
import { readLedger, receivingDesks, type Desk } from '@/handover/ledger'
import type { CandidateSnapshot, SamplingRound, SamplingShift } from '@/sampling/types'
import { SAMPLING_THRESHOLD } from '@/sampling/types'

const shifts: SamplingShift[] = ['早班', '晚班', '发布值守']
const threshold = SAMPLING_THRESHOLD

const shift = ref<SamplingShift>('晚班')
const dispatchDesk = ref<Desk>('晚班')
const candidates = ref<CandidateSnapshot[]>([])
const rounds = ref<SamplingRound[]>([])
const activeId = ref('')
const busy = ref(false)
const notice = ref('')
const error = ref('')
const handoverLedger = ref(readLedgerSafe())

function readLedgerSafe() {
  try { return readLedger() } catch { return { version: 1 as const, materials: [], handovers: [], events: [], checks: [] } }
}

const active = computed<SamplingRound | undefined>(() => {
  return rounds.value.find((round) => round.id === activeId.value) ?? rounds.value.find((round) => round.shift === shift.value)
})
const activeMaterial = computed(() => {
  const id = active.value?.materialId
  return id ? handoverLedger.value.materials.find((item) => item.id === id) : undefined
})
const activeRevision = computed(() => activeMaterial.value?.revisions.find((revision) => revision.number === 1))

function formatTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

function refresh() {
  try { candidates.value = buildCandidates() } catch (cause) { error.value = cause instanceof Error ? cause.message : '候选统计读取失败' }
  rounds.value = listRounds()
  handoverLedger.value = readLedgerSafe()
  if (activeId.value && !rounds.value.some((round) => round.id === activeId.value)) activeId.value = ''
  if (!activeId.value) {
    const latest = rounds.value.find((round) => round.shift === shift.value)
    if (latest) activeId.value = latest.id
  }
}

function onStorage() { refresh() }

onMounted(() => { refresh(); window.addEventListener('storage', onStorage) })
onUnmounted(() => window.removeEventListener('storage', onStorage))

function runAction(operation: () => unknown, message: string) {
  busy.value = true
  notice.value = ''
  error.value = ''
  try {
    operation()
    refresh()
    notice.value = message
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : '抽核办理失败'
  } finally {
    busy.value = false
  }
}

function apply() {
  busy.value = true
  notice.value = ''
  error.value = ''
  try {
    const round = applySampling(shift.value)
    activeId.value = round.id
    refresh()
    notice.value = `已按每班一个名额完成分配，获选模块：${round.winnerName}（${round.winnerKey}），请核对真实条数与采用口径后确认报告`
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : '抽核申请失败'
  } finally {
    busy.value = false
  }
}

function confirmActive() {
  if (!active.value) return
  const id = active.value.id
  runAction(() => confirmRound(id), '抽核报告已确认：获选模块、缘由及两个候选数字已冻结为交班依据')
}

function createMaterial() {
  if (!active.value) return
  const id = active.value.id
  runAction(() => createMaterialForRound(id), '已用获名额的真实报告生成交接材料草稿，下一步可核发')
}

function releaseMaterial() {
  if (!active.value) return
  const id = active.value.id
  runAction(() => releaseRoundMaterial(id), '交接材料第 1 版已核发')
}

function dispatch() {
  if (!active.value) return
  const id = active.value.id
  runAction(() => dispatchRound(id, dispatchDesk.value), `报告材料已送${dispatchDesk.value}接班席，可在「接班办理」领取`)
}

function quickHandover() {
  if (!active.value) return
  const id = active.value.id
  runAction(() => quickHandoverToNight(id), `获选报告已生成交接材料、核发并送交${active.value?.shift ?? '晚班'}`)
}

function selectRound(id: string) {
  activeId.value = id
  notice.value = ''
  error.value = ''
}
</script>

<style scoped>
.sampling-policy { display: flex; flex-wrap: wrap; align-items: center; gap: 14px; }
.sampling-shift-field { display: grid; gap: 4px; font-size: 13px; }
.sampling-shift-field select { padding: 8px 10px; border: 1px solid #9eafa4; border-radius: 6px; font: inherit; min-width: 140px; }
.sampling-caliber { flex: 1 1 320px; margin: 0; font-size: 13px; color: var(--muted); line-height: 1.7; }
.sampling-report { border-color: #9eafa4; }
.sampling-report-id { font-family: "IBM Plex Mono", monospace; font-size: 12px; color: var(--muted); margin: 0 8px; }
.sampling-status { font-size: 12px; padding: 2px 10px; border-radius: 999px; background: #e6ede7; color: #344e40; }
.sampling-status.status-已确认 { background: #c6f6d5; color: #1b5e21; }
.sampling-status.status-已交接 { background: #dce9cc; color: #163e32; }
.sampling-facts { display: grid; grid-template-columns: 96px 1fr; gap: 6px 12px; margin: 12px 0; }
.sampling-facts dt { color: var(--muted); font-size: 13px; }
.sampling-facts dd { margin: 0; font-size: 13px; line-height: 1.7; }
.sampling-winner { font-size: 15px; color: #163e32; }
.sampling-reason { white-space: pre-wrap; overflow-wrap: anywhere; }
.sampling-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-top: 12px; }
.sampling-material-line, .sampling-handover-line { margin: 0; font-size: 13px; }
.sampling-desk-pick { display: inline-flex; align-items: center; gap: 8px; font-size: 13px; }
.sampling-desk-pick select { padding: 6px 10px; border: 1px solid #9eafa4; border-radius: 6px; font: inherit; }
.sampling-quick-btn { margin-left: auto; }
.sampling-notice { color: #166534; background: #dcfce7; border: 1px solid #86efac; border-radius: 8px; padding: 8px 12px; font-size: 13px; }
</style>
