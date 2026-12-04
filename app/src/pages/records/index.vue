<template>
  <view class="page records">
    <AppBar title="我的记录" />
    <view class="body">
      <view class="streakline">
        <text class="label">最长连续</text>
        <text class="val"><text class="n">{{ longest }}</text> 天</text>
      </view>

      <view class="mhead">
        <text class="ar" @tap="prevMonth">‹</text>
        <text class="mt">{{ monthLabel }}</text>
        <text class="ar" :class="{ off: isCurrentMonth }" @tap="nextMonth">›</text>
      </view>

      <view class="weekhead">
        <text v-for="w in ['一', '二', '三', '四', '五', '六', '日']" :key="w">{{ w }}</text>
      </view>

      <view class="month">
        <view
          v-for="(cell, index) in cells"
          :key="index"
          class="day"
          :class="cellClass(cell)"
          @tap="openDetail(cell)"
        >
          <text v-if="cell.day">{{ cell.day }}</text>
          <view v-if="cell.checked" class="dot"></view>
        </view>
      </view>

      <text class="hint">有记录的日子点亮；点一天看当天做了什么。最长连续按全部历史记录算。</text>

      <view v-if="rows.length" class="msum">
        <view>
          <text class="n">{{ activeDays }}</text>
          <text class="l">本月有记录</text>
        </view>
        <view>
          <text class="n">{{ monthTotals.dictation }}</text>
          <text class="l">听写</text>
        </view>
        <view>
          <text class="n">{{ monthTotals.redo }}</text>
          <text class="l">重做</text>
        </view>
        <view>
          <text class="n">{{ monthTotals.recite }}</text>
          <text class="l">背诵</text>
        </view>
      </view>
    </view>

    <Sheet :visible="detailVisible" :title="detailTitle" @close="detailVisible = false">
      <view class="cell">
        <text>听写</text>
        <view class="v">{{ countText(detail.dictation, '次') }}</view>
      </view>
      <view class="cell">
        <text>重做错题</text>
        <view class="v">{{ countText(detail.mistakeRedo, '道') }}</view>
      </view>
      <view class="cell">
        <text>背诵复习</text>
        <view class="v">{{ countText(detail.recite, '轮') }}</view>
      </view>
    </Sheet>
  </view>
</template>

<script setup>
import { computed, ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import AppBar from '../../components/AppBar.vue'
import Sheet from '../../components/Sheet.vue'
import { api } from '../../api/client'
import { useFamilyStore } from '../../store/family'

const family = useFamilyStore()
const childId = ref('')
const month = ref(currentMonth())
const longest = ref(0)
const rows = ref([])
const detailVisible = ref(false)
const detail = ref({ date: '', dictation: 0, mistakeRedo: 0, recite: 0 })
const loading = ref(false)
const error = ref('')

let reqSeq = 0

const activeDays = computed(
  () => rows.value.filter((r) => r.dictation || r.recite || r.mistakeRedo).length,
)
const monthTotals = computed(() =>
  rows.value.reduce(
    (acc, r) => ({
      dictation: acc.dictation + (r.dictation || 0),
      redo: acc.redo + (r.mistakeRedo || 0),
      recite: acc.recite + (r.recite || 0),
    }),
    { dictation: 0, redo: 0, recite: 0 },
  ),
)
const isCurrentMonth = computed(() => month.value >= currentMonth())

const monthLabel = computed(() => {
  const [y, m] = month.value.split('-')
  return `${y} 年 ${Number(m)} 月`
})
const detailTitle = computed(() => detail.value.date.replace(/-/g, ' / '))

const cells = computed(() => {
  const [y, m] = month.value.split('-').map(Number)
  const first = new Date(Date.UTC(y, m - 1, 1))
  const offset = (first.getUTCDay() + 6) % 7
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const map = new Map(rows.value.map((r) => [r.date, r]))
  const list = []
  for (let i = 0; i < offset; i += 1) list.push({ day: 0, date: '', checked: false })
  for (let d = 1; d <= daysInMonth; d += 1) {
    const date = `${month.value}-${String(d).padStart(2, '0')}`
    const row = map.get(date)
    list.push({
      day: d,
      date,
      checked: Boolean(row && (row.dictation || row.recite || row.mistakeRedo)),
    })
  }
  return list
})

onLoad(async (query) => {
  try {
    await family.load()
  } catch (err) {
    uni.showToast({ title: err.message || '网络不太好，请再试一次', icon: 'none' })
  }
  // URL 没带 childId 时跟「我的」用同一个当前孩子，不要传空
  childId.value = query.childId || family.currentChild?.id || ''
  load()
})

function currentMonth() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

async function load() {
  if (!childId.value) {
    error.value = '还没有孩子档案'
    return
  }
  const seq = ++reqSeq
  loading.value = true
  error.value = ''
  try {
    const data = await api.getMonthCheckins(childId.value, month.value)
    if (seq !== reqSeq) return
    rows.value = data.days
    longest.value = data.longest
  } catch (err) {
    if (seq !== reqSeq) return
    error.value = err.message || '记录没拉到'
    uni.showToast({ title: error.value, icon: 'none' })
  } finally {
    if (seq === reqSeq) loading.value = false
  }
}

function shiftMonth(delta) {
  const [y, m] = month.value.split('-').map(Number)
  const d = new Date(Date.UTC(y, m - 1 + delta, 1))
  month.value = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
  load()
}

function prevMonth() {
  shiftMonth(-1)
}

function nextMonth() {
  if (isCurrentMonth.value) return
  shiftMonth(1)
}

function cellClass(cell) {
  return {
    mute: !cell.day,
    on: cell.checked,
  }
}

function countText(value, unit) {
  return value ? `${value} ${unit}` : '没有'
}

function openDetail(cell) {
  if (!cell.checked) return
  const row = rows.value.find((r) => r.date === cell.date)
  detail.value = row || { date: cell.date, dictation: 0, mistakeRedo: 0, recite: 0 }
  detailVisible.value = true
}
</script>

<style lang="scss" scoped>
.records {
  padding-top: 0;
}
.body {
  padding-top: 24rpx;
}
.streakline {
  display: flex;
  justify-content: space-between;
  align-items: center;
  background: #fff;
  border: 1rpx solid var(--c-line);
  border-radius: 18rpx;
  padding: 16rpx 24rpx;
  margin-bottom: 20rpx;
  font-size: 24rpx;
  color: var(--c-sub);
}
.streakline .n {
  font-size: 32rpx;
  font-weight: 700;
  color: var(--c-orange);
}
.mhead {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 14rpx;
}
.mhead .mt {
  font-size: 30rpx;
  font-weight: 700;
}
.mhead .ar {
  color: #9aa5bb;
  font-size: 34rpx;
  padding: 0 20rpx;
}
.mhead .ar.off {
  color: #dfe4ee;
}
.weekhead {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  text-align: center;
  font-size: 21rpx;
  color: var(--c-muted);
  margin-bottom: 10rpx;
}
.month {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 8rpx;
  background: #fff;
  border: 1rpx solid var(--c-line);
  border-radius: 22rpx;
  padding: 18rpx 14rpx;
}
.day {
  height: 82rpx;
  border-radius: 14rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 24rpx;
  position: relative;
}
.day.mute {
  color: transparent;
}
.day.on {
  background: var(--c-orange-soft);
  color: #a75f10;
  font-weight: 700;
}
.day .dot {
  width: 8rpx;
  height: 8rpx;
  border-radius: 50%;
  background: var(--c-orange);
  position: absolute;
  bottom: 10rpx;
}
.hint {
  display: block;
  margin-top: 16rpx;
}
.msum {
  display: flex;
  gap: 12rpx;
  margin-top: 20rpx;
  background: #fff;
  border: 1rpx solid var(--c-line);
  border-radius: 20rpx;
  padding: 18rpx 10rpx;
}
.msum view {
  flex: 1;
  text-align: center;
}
.msum .n {
  display: block;
  font-size: 34rpx;
  font-weight: 700;
  line-height: 1.3;
}
.msum .l {
  font-size: 20rpx;
  color: var(--c-sub);
}
</style>