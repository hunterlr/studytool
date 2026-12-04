<template>
  <view class="page parent">
    <AppBar title="家长视图" />
    <view v-if="!allowed" class="empty">
      <text>这里只有家长能看</text>
      <text class="sub">请从「我的」切回家长身份</text>
    </view>
    <view v-else class="body">
      <view v-if="loading && !children.length" class="empty">
        <text>正在加载…</text>
      </view>
      <view v-else-if="error && !children.length" class="empty">
        <text>{{ error }}</text>
        <view class="btn btn-plain retry" @tap="load">重新加载</view>
      </view>
      <template v-else>
      <view class="range">
        <view :class="{ on: range === 'week' }" @tap="setRange('week')">本周</view>
        <view :class="{ on: range === '30d' }" @tap="setRange('30d')">近 30 天</view>
      </view>

      <view v-if="!children.length" class="empty">
        <text>还没有孩子档案</text>
      </view>

      <view v-for="(child, index) in children" :key="child.childId" class="pcard">
        <view class="ph">
          <view class="av" :style="{ background: color(index) }">{{ child.nickname.slice(0, 1) }}</view>
          <text class="nm">{{ child.nickname }}</text>
          <text class="rg">{{ range === 'week' ? '本周' : '近 30 天' }}</text>
        </view>

        <view class="grid">
          <view>
            <text class="num">{{ child.checkin.streak }}</text>
            <text class="lab">连续打卡</text>
          </view>
          <view>
            <text class="num">{{ child.checkin.weekDays }}</text>
            <text class="lab">本周有记录</text>
          </view>
          <view>
            <text class="num">{{ rateText(child.dictation.correctRate) }}</text>
            <text class="lab">听写正确率</text>
          </view>
        </view>

        <view class="grid">
          <view>
            <text class="num">{{ child.dictation.count }}</text>
            <text class="lab">{{ range === 'week' ? '本周听写' : '30 天听写' }}</text>
          </view>
          <view>
            <text class="num">{{ child.mistakes.todo }}</text>
            <text class="lab">待重做错题</text>
          </view>
          <view>
            <text class="num">{{ child.mistakes.weekCorrect }}</text>
            <text class="lab">{{ range === 'week' ? '本周做对' : '30 天做对' }}</text>
          </view>
        </view>

        <view class="trend">
          <view
            v-for="(point, i) in child.trend"
            :key="i"
            class="bar"
            :style="{ height: barHeight(point.rate) }"
          ></view>
        </view>
        <text class="tnote">每根柱子是一天的听写正确率，没有记录的日子留空。</text>
        <view class="taxis">
          <text>{{ child.trend[0] ? child.trend[0].date.slice(5) : '' }}</text>
          <text>{{ child.trend[child.trend.length - 1] ? child.trend[child.trend.length - 1].date.slice(5) : '' }}</text>
        </view>

        <text class="tnote strong">近 7 天（左右滑动）</text>
        <scroll-view scroll-x class="last7">
          <view v-for="day in child.last7" :key="day.date" class="daychip">
            <text class="wd">{{ day.date.slice(5) }}</text>
            <text class="v">听{{ day.dictation }} 做{{ day.mistakeRedo }} 背{{ day.recite }}</text>
          </view>
        </scroll-view>
      </view>

      <text class="hint">数字来自各自的记录；这里不做两个孩子之间的比较。</text>
      </template>
    </view>
  </view>
</template>

<script setup>
import { ref } from 'vue'
import { onLoad, onShow } from '@dcloudio/uni-app'
import AppBar from '../../components/AppBar.vue'
import { api } from '../../api/client'
import { useParentGuard } from '../../utils/guard'

const range = ref('week')
const children = ref([])
const loading = ref(false)
const error = ref('')
const { allowed, check } = useParentGuard()
let reqSeq = 0
const colors = [
  'linear-gradient(150deg,#3b6ef5,#5b8cff)',
  'linear-gradient(150deg,#f08c3c,#f5ac6b)',
  'linear-gradient(150deg,#18a978,#3fc79a)',
  'linear-gradient(150deg,#7a5cf0,#9b85ff)',
]

onLoad(() => {
  check()
})

onShow(() => {
  if (allowed.value) load()
})

async function load() {
  const seq = ++reqSeq
  loading.value = true
  error.value = ''
  try {
    const data = await api.getParentStats(range.value)
    if (seq !== reqSeq) return
    children.value = data.children
  } catch (err) {
    if (seq !== reqSeq) return
    error.value = err.message || '数据没拉到'
    uni.showToast({ title: error.value, icon: 'none' })
  } finally {
    if (seq === reqSeq) loading.value = false
  }
}

function setRange(next) {
  if (range.value === next) return
  range.value = next
  load()
}

function rateText(rate) {
  if (rate === null || rate === undefined) return '—'
  return `${Math.round(rate * 100)}%`
}

function barHeight(rate) {
  if (rate === null || rate === undefined) return '4rpx'
  return `${Math.max(8, Math.round(rate * 96))}rpx`
}

function color(index) {
  return colors[index % colors.length]
}
</script>

<style lang="scss" scoped>
.parent {
  padding-top: 0;
}
.body {
  padding-top: 20rpx;
  padding-bottom: 40rpx;
}
.range {
  display: flex;
  background: #eef1f7;
  border-radius: 16rpx;
  padding: 6rpx;
  margin-bottom: 20rpx;
}
.range view {
  flex: 1;
  text-align: center;
  padding: 12rpx 0;
  font-size: 26rpx;
  color: var(--c-sub);
  border-radius: 12rpx;
}
.range view.on {
  background: #fff;
  color: var(--c-blue);
  font-weight: 700;
}
.pcard {
  background: #fff;
  border: 1rpx solid var(--c-line);
  border-radius: 26rpx;
  padding: 22rpx;
  margin-bottom: 20rpx;
  box-shadow: 0 8rpx 30rpx rgba(31, 42, 68, 0.06);
}
.ph {
  display: flex;
  align-items: center;
  gap: 14rpx;
  margin-bottom: 16rpx;
}
.ph .av {
  width: 52rpx;
  height: 52rpx;
  border-radius: 16rpx;
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 22rpx;
  font-weight: 700;
}
.ph .nm {
  font-size: 28rpx;
  font-weight: 700;
}
.ph .rg {
  margin-left: auto;
  font-size: 22rpx;
  color: var(--c-muted);
}
.grid {
  display: flex;
  gap: 14rpx;
  margin-bottom: 14rpx;
}
.grid view {
  flex: 1;
  background: #f8fafd;
  border-radius: 16rpx;
  padding: 14rpx;
}
.grid .num {
  display: block;
  font-size: 34rpx;
  font-weight: 700;
  line-height: 1.3;
}
.grid .lab {
  font-size: 21rpx;
  color: var(--c-sub);
}
.trend {
  height: 100rpx;
  background: #f8fafd;
  border-radius: 16rpx;
  display: flex;
  align-items: flex-end;
  gap: 3rpx;
  padding: 10rpx;
  overflow: hidden;
}
.bar {
  flex: 1;
  min-width: 3rpx;
  background: linear-gradient(180deg, #7ba2f8, #3b6ef5);
  border-radius: 2rpx;
}
.tnote {
  display: block;
  font-size: 20rpx;
  color: var(--c-muted);
  margin: 8rpx 0 12rpx;
}
.tnote.strong {
  font-size: 22rpx;
  color: var(--c-sub);
  font-weight: 600;
  margin-top: 14rpx;
}
.taxis {
  display: flex;
  justify-content: space-between;
  font-size: 19rpx;
  color: var(--c-muted);
  margin: -8rpx 2rpx 4rpx;
}
.last7 {
  white-space: nowrap;
  width: 100%;
}
.daychip {
  display: inline-flex;
  flex-direction: column;
  width: 150rpx;
  margin-right: 10rpx;
  padding: 12rpx 14rpx;
  background: #f8fafd;
  border-radius: 14rpx;
  vertical-align: top;
}
.daychip .wd {
  font-size: 20rpx;
  color: var(--c-muted);
}
.daychip .v {
  font-size: 20rpx;
  color: var(--c-sub);
  white-space: nowrap;
}
.empty {
  padding: 120rpx 0;
  text-align: center;
  color: var(--c-sub);
  font-size: 27rpx;
}
.empty .sub {
  display: block;
  font-size: 23rpx;
  color: var(--c-muted);
  margin-top: 10rpx;
}
.empty .retry {
  width: 260rpx;
  height: 76rpx;
  margin: 24rpx auto 0;
}
.hint {
  display: block;
  text-align: center;
}
</style>