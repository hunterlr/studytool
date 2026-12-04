<template>
  <view class="page home">
    <view class="topbar" :style="{ paddingTop: statusBar }">
      <view class="hello">
        <text class="hi">{{ greeting }}</text>
        <text class="date">{{ todayText }}</text>
      </view>
      <view v-if="session.isParent" class="flag"><view class="dot"></view>家长身份</view>
    </view>

    <EmptyState
      v-if="!family.children.length"
      text="先把孩子加进来。"
      action="开始"
      @action="goAdd"
    />

    <template v-else>
      <view v-if="family.children.length > 1" class="rowhead">
        <text>点孩子可切换</text>
      </view>

      <view class="childrow" :class="{ single: family.children.length === 1 }">
        <ChildCard
          v-for="(child, index) in family.children"
          :key="child.id"
          :child="child"
          :color="colors[index % colors.length]"
          :active="currentId === child.id"
          :wide="family.children.length === 1"
          @tap="onChildTap(child)"
        />
        <view
          v-if="session.isParent"
          class="addcard"
          :class="{ block: family.children.length === 1 }"
          @tap="goAdd"
        >
          <text class="plus">+</text>
          <text class="addtxt">添加</text>
        </view>
      </view>
    </template>

    <view v-if="family.children.length && checkin" class="checkin" @tap="goRecords">
      <view class="ck-head">
        <text class="ck-num">{{ checkin.streak }}</text>
        <text class="ck-txt">天连续打卡</text>
        <text class="ck-share" @tap.stop="shareVisible = true">分享</text>
      </view>
      <text class="ck-sub">{{ checkin.todayDone ? '今天已完成' : '今天还没打卡' }}</text>
      <view class="dots7">
        <view v-for="(day, index) in checkin.days" :key="day.date" :class="{ today: index === 6 }">
          <view class="dot" :class="{ on: day.checked }"></view>
          <text>{{ weekdayLabel(day.date, index) }}</text>
        </view>
      </view>
    </view>

    <view v-if="family.children.length" class="entry" @tap="goReview">
      <view class="ic">诵</view>
      <view class="mid">
        <text class="tt">背诵复习</text>
        <text class="dd">单词卡 · 古诗文默写 · 错词复听</text>
      </view>
      <text class="go" :class="{ due: reviewDue > 0 }">{{ reviewLabel }} ›</text>
    </view>

    <view v-if="family.children.length" class="entry" @tap="goDictation">
      <view class="ic dict">听</view>
      <view class="mid">
        <text class="tt">{{ recentTitle }}</text>
        <text class="dd">{{ recentLabel }}</text>
      </view>
      <text class="go">去听写 ›</text>
    </view>

    <view v-if="family.children.length && checkin" class="weekcard" @tap="goRecords">
      <view class="wk">
        <text class="n">{{ weekStats.dictation }}</text>
        <text class="l">本周听写</text>
      </view>
      <view class="wk">
        <text class="n">{{ weekStats.redo }}</text>
        <text class="l">重做错题</text>
      </view>
      <view class="wk">
        <text class="n">{{ weekStats.recite }}</text>
        <text class="l">背诵复习</text>
      </view>
      <text class="wk-go">记录 ›</text>
    </view>

    <Sheet :visible="shareVisible" title="分享" @close="shareVisible = false">
      <view class="cell" @tap="goShare">
        <text>保存卡片到相册</text>
        <view class="v"><text class="arrow">›</text></view>
      </view>
      <button class="share-btn" open-type="share">转发给好友</button>
      <view class="switch-row">
        <text>卡片上显示昵称</text>
        <switch :checked="showNickname" color="#f08c3c" @change="showNickname = $event.detail.value" />
      </view>
    </Sheet>

    <Sheet :visible="sheetVisible" title="切换孩子" @close="sheetVisible = false">
      <view
        v-for="child in family.children"
        :key="child.id"
        class="cell sheet-cell"
        @tap="pickChild(child)"
      >
        <text>{{ child.nickname }}</text>
        <view class="v">
          <text>{{ gradeLabel(child.grade) }} · {{ child.term }}</text>
          <text v-if="currentId === child.id" class="cur">当前</text>
        </view>
      </view>
      <view v-if="session.isParent" class="cell sheet-cell" @tap="goAdd">
        <text class="link">添加孩子</text>
      </view>
    </Sheet>
  </view>
</template>

<script setup>
import { computed, ref } from 'vue'
import { onPullDownRefresh, onShareAppMessage, onShow } from '@dcloudio/uni-app'
import ChildCard from '../../components/ChildCard.vue'
import EmptyState from '../../components/EmptyState.vue'
import Sheet from '../../components/Sheet.vue'
import { api } from '../../api/client'
import { gradeLabel } from '../../config/subjects'
import { useFamilyStore } from '../../store/family'
import { useSessionStore } from '../../store/session'

const family = useFamilyStore()
const session = useSessionStore()
const sheetVisible = ref(false)
const shareVisible = ref(false)
const showNickname = ref(false)
const checkin = ref(null)
const reviewDue = ref(0)
const recentSession = ref(null)
const colors = ['#3b6ef5', '#f08c3c', '#18a978', '#7a5cf0']

const info = uni.getWindowInfo ? uni.getWindowInfo() : uni.getSystemInfoSync()
const statusBar = `${info.statusBarHeight || 20}px`

const greeting = computed(() => {
  const hour = new Date().getHours()
  if (hour < 6) return '夜深了'
  if (hour < 11) return '早上好'
  if (hour < 14) return '中午好'
  if (hour < 18) return '下午好'
  return '晚上好'
})
const todayText = computed(() => {
  const d = new Date()
  const week = ['日', '一', '二', '三', '四', '五', '六'][d.getDay()]
  return `${d.getMonth() + 1} 月 ${d.getDate()} 日 · 周${week}`
})
const reviewLabel = computed(() =>
  reviewDue.value ? `今日待复习 ${reviewDue.value} 项` : '今天没有待复习',
)
const recentTitle = computed(() => (recentSession.value ? '最近一次听写' : '还没开始听写'))
const recentLabel = computed(() => {
  const s = recentSession.value
  if (!s) return '选一课词表，几分钟就能练一轮'
  return `${s.textbookTitle} · ${s.correct}/${s.total}`
})
const weekStats = computed(() => {
  const days = checkin.value?.days || []
  return days.reduce(
    (acc, d) => ({
      dictation: acc.dictation + (d.dictation || 0),
      redo: acc.redo + (d.mistakeRedo || 0),
      recite: acc.recite + (d.recite || 0),
    }),
    { dictation: 0, redo: 0, recite: 0 },
  )
})

const currentId = computed(() => family.currentChild?.id || '')

onShow(() => {
  loadPage()
})

onPullDownRefresh(async () => {
  await loadPage()
  uni.stopPullDownRefresh()
})

async function loadPage() {
  try {
    await family.load()
    if (!family.family) uni.reLaunch({ url: '/pages/setup/index' })
    else await Promise.all([loadCheckin(), loadReviewDue(), loadRecent()])
  } catch (err) {
    uni.showToast({ title: err.message || '网络不太好，请再试一次', icon: 'none' })
  }
}

function weekdayLabel(date, index) {
  if (index === 6) return '今天'
  const names = ['日', '一', '二', '三', '四', '五', '六']
  return names[new Date(`${date}T00:00:00`).getDay()]
}

function goRecords() {
  if (!currentId.value) return
  uni.navigateTo({ url: `/pages/records/index?childId=${currentId.value}` })
}

function goShare() {
  shareVisible.value = false
  if (!currentId.value) return
  uni.navigateTo({
    url: `/pages/share/index?childId=${currentId.value}&nickname=${showNickname.value ? 1 : 0}`,
  })
}

onShareAppMessage(() => ({
  title: '每天的练习记录',
  path: '/pages/index/index',
}))

function onChildTap(child) {
  // 单个孩子也弹出列表，家长顺手能点「添加孩子」
  sheetVisible.value = true
}

function pickChild(child) {
  session.setChild(child.id)
  sheetVisible.value = false
  loadCheckin()
  loadReviewDue()
  loadRecent()
}

async function loadCheckin() {
  if (!currentId.value) {
    checkin.value = null
    return
  }
  try {
    checkin.value = await api.getCheckins(currentId.value)
  } catch (err) {
    checkin.value = null
  }
}

async function loadReviewDue() {
  if (!currentId.value) {
    reviewDue.value = 0
    return
  }
  try {
    const data = await api.getReviewSummary(currentId.value)
    reviewDue.value = data.due
  } catch (err) {
    reviewDue.value = 0
  }
}

async function loadRecent() {
  if (!currentId.value) {
    recentSession.value = null
    return
  }
  try {
    const data = await api.getSessions(currentId.value, 1)
    recentSession.value = data.items[0] || null
  } catch (err) {
    recentSession.value = null
  }
}

function goDictation() {
  uni.switchTab({ url: '/pages/dictation/index' })
}

function goReview() {
  if (!currentId.value) return
  uni.navigateTo({ url: '/pages/review/index' })
}

function goAdd() {
  if (!session.isParent) return
  uni.navigateTo({ url: '/pages/child/edit?mode=add' })
}
</script>

<style lang="scss" scoped>
.home {
  padding-top: 0;
}
.topbar {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  padding-bottom: 18rpx;
}
.hello {
  display: flex;
  flex-direction: column;
}
.hi {
  font-size: 40rpx;
  font-weight: 700;
  line-height: 1.25;
  letter-spacing: 1rpx;
}
.date {
  font-size: 23rpx;
  color: var(--c-sub);
  margin-top: 4rpx;
}
.flag {
  display: inline-flex;
  align-items: center;
  gap: 10rpx;
  font-size: 22rpx;
  color: #7b879c;
  background: #fff;
  border: 1rpx solid var(--c-line);
  border-radius: 999rpx;
  padding: 4rpx 18rpx;
  margin-top: 8rpx;
}
.flag .dot {
  width: 10rpx;
  height: 10rpx;
  border-radius: 50%;
  background: var(--c-orange);
}
.rowhead {
  width: 100%;
  font-size: 22rpx;
  color: var(--c-muted);
  margin: 2rpx 4rpx 6rpx;
}
.childrow {
  display: flex;
  gap: 20rpx;
  overflow-x: auto;
  padding: 8rpx 0 16rpx;
}
.childrow.single {
  flex-wrap: wrap;
  overflow: visible;
}
.addcard {
  flex: none;
  width: 148rpx;
  border: 1rpx dashed #c6d0e3;
  border-radius: var(--radius-card);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  color: #9aa5bb;
  background: #fbfcff;
}
.plus {
  font-size: 40rpx;
  line-height: 1;
}
.addtxt {
  font-size: 22rpx;
  margin-top: 10rpx;
}
.addcard.block {
  width: 100%;
  height: 96rpx;
  flex-direction: row;
  gap: 12rpx;
  margin-top: 4rpx;
}
.addcard.block .plus {
  margin: 0;
}
.addcard.block .addtxt {
  margin: 0;
}
.sheet-cell .cur {
  color: var(--c-blue);
  font-weight: 700;
  margin-left: 12rpx;
}
.link {
  color: var(--c-blue);
  font-weight: 600;
}
.checkin {
  background: linear-gradient(150deg, #fff8f0, #ffeede);
  border: 1rpx solid #f7d9b6;
  border-radius: 28rpx;
  padding: 24rpx;
  margin-top: 24rpx;
}
.ck-head {
  display: flex;
  align-items: baseline;
  gap: 10rpx;
}
.ck-num {
  font-size: 52rpx;
  font-weight: 700;
  color: #c26a16;
  line-height: 1.1;
}
.ck-txt {
  font-size: 24rpx;
  color: #a86a2c;
}
.ck-share {
  margin-left: auto;
  font-size: 23rpx;
  color: #c26a16;
  border: 1rpx solid #efc79a;
  background: #fff;
  border-radius: 999rpx;
  padding: 2rpx 20rpx;
}
.ck-sub {
  display: block;
  font-size: 22rpx;
  color: #a86a2c;
  margin-top: 2rpx;
}
.entry {
  display: flex;
  align-items: center;
  gap: 20rpx;
  background: #fff;
  border: 1rpx solid var(--c-line);
  border-radius: 24rpx;
  padding: 24rpx;
  margin-top: 20rpx;
  box-shadow: 0 8rpx 30rpx rgba(31, 42, 68, 0.06);
}
.entry .ic {
  width: 76rpx;
  height: 76rpx;
  border-radius: 20rpx;
  background: var(--c-teal-soft);
  color: var(--c-teal);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 30rpx;
  font-weight: 700;
}
.entry .ic.dict {
  background: var(--c-blue-soft);
  color: var(--c-blue);
}
.entry .mid {
  display: flex;
  flex-direction: column;
}
.entry .tt {
  font-size: 29rpx;
  font-weight: 700;
}
.entry .dd {
  font-size: 21rpx;
  color: var(--c-sub);
}
.entry .go {
  margin-left: auto;
  font-size: 22rpx;
  color: var(--c-teal);
  font-weight: 600;
  text-align: right;
  max-width: 220rpx;
}
.entry .go.due {
  color: #c26a16;
}
.weekcard {
  display: flex;
  align-items: center;
  background: #fff;
  border: 1rpx solid var(--c-line);
  border-radius: 22rpx;
  padding: 18rpx 22rpx;
  margin-top: 18rpx;
}
.weekcard .wk {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
}
.weekcard .n {
  font-size: 34rpx;
  font-weight: 700;
  line-height: 1.3;
}
.weekcard .l {
  font-size: 20rpx;
  color: var(--c-sub);
}
.weekcard .wk-go {
  font-size: 21rpx;
  color: var(--c-muted);
}
.dots7 {
  display: flex;
  justify-content: space-between;
  margin-top: 20rpx;
}
.dots7 view {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8rpx;
}
.dots7 .dot {
  width: 40rpx;
  height: 40rpx;
  border-radius: 50%;
  background: #fff;
  border: 1rpx solid #f0d3b2;
}
.dots7 .dot.on {
  background: var(--c-orange);
  border-color: var(--c-orange);
}
.dots7 text {
  font-size: 20rpx;
  color: #b08a63;
}
.dots7 .today text {
  color: #c26a16;
  font-weight: 700;
}
.share-btn {
  height: 92rpx;
  line-height: 92rpx;
  background: #fff;
  color: var(--c-ink);
  font-size: 28rpx;
  text-align: left;
  padding: 0 14rpx;
  border-bottom: 1rpx solid var(--c-line);
  border-radius: 0;
  margin: 0;
}
.share-btn::after {
  border: 0;
}
.switch-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 20rpx 14rpx;
  font-size: 26rpx;
  color: var(--c-sub);
}
</style>
