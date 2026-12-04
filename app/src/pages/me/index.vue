<template>
  <view class="page me">
    <view class="topspace" :style="{ height: statusBar }"></view>

    <view v-if="current" class="hero" :style="heroStyle">
      <view class="av">{{ current.nickname.slice(0, 1) }}</view>
      <view class="who">
        <text class="nm">{{ current.nickname }}</text>
        <text class="gd">{{ gradeLabel(current.grade) }} · {{ current.term }}学期</text>
      </view>
      <text v-if="session.isParent" class="switch" @tap="openSwitch">切换</text>
    </view>

    <!-- 家长 -->
    <template v-if="session.isParent">
      <view class="cell-group">
        <view class="cell" @tap="goEdit">
          <text>孩子档案</text>
          <view class="v"><text class="arrow">›</text></view>
        </view>
        <view class="cell" @tap="goTextbooks">
          <text>教材版本</text>
          <view class="v">{{ editionHint }}<text class="arrow">›</text></view>
        </view>
        <view class="cell" @tap="goPasscode">
          <text>家长口令</text>
          <view class="v">{{ session.hasPasscode ? '已设置' : '未设置' }}<text class="arrow">›</text></view>
        </view>
        <view class="cell" @tap="goReasonTags">
          <text>错因标签</text>
          <view class="v"><text class="arrow">›</text></view>
        </view>
        <view class="cell" @tap="goParent">
          <text>家长视图</text>
          <view class="v"><text class="arrow">›</text></view>
        </view>
      </view>

      <view class="cell-group">
        <view class="cell" @tap="goAbout">
          <text>关于与隐私说明</text>
          <view class="v"><text class="arrow">›</text></view>
        </view>
      </view>
    </template>

    <!-- 孩子 -->
    <template v-else>
      <view class="cell-group">
        <view class="cell" @tap="openSwitch">
          <text>切换到另一个孩子</text>
          <view class="v">{{ otherChildName }}<text class="arrow">›</text></view>
        </view>
        <view class="cell" @tap="toParent">
          <text>切换为家长</text>
          <view class="v"><text class="arrow">›</text></view>
        </view>
      </view>

      <view class="cell-group">
        <view class="cell" @tap="goAbout">
          <text>关于与隐私说明</text>
          <view class="v"><text class="arrow">›</text></view>
        </view>
      </view>

      <text class="note">孩子身份看不到档案、教材版本和家长视图</text>
    </template>

    <view class="helpcard">
      <text class="ht">数据说明</text>
      <text class="hd">听写、错题、打卡都按孩子保存；换手机后用同一个微信登录还能看到。</text>
    </view>

    <text class="verline">家庭学习 v0.1.0 · 数据按家庭隔离</text>

    <Sheet :visible="sheetVisible" title="切换孩子" @close="sheetVisible = false">
      <view v-for="child in family.children" :key="child.id" class="cell" @tap="pickChild(child)">
        <text>{{ child.nickname }}</text>
        <view class="v">
          <text>{{ gradeLabel(child.grade) }} · {{ child.term }}</text>
          <text v-if="current && current.id === child.id" class="cur">当前</text>
        </view>
      </view>
      <view v-if="session.isParent" class="cell" @tap="goAdd">
        <text class="link">添加孩子</text>
      </view>
      <view v-if="session.isParent" class="cell" @tap="enterAsChild">
        <text class="link">以孩子身份使用</text>
        <view class="v">当前：{{ current ? current.nickname : '未选' }}</view>
      </view>
    </Sheet>
  </view>
</template>

<script setup>
import { computed, ref } from 'vue'
import { onPullDownRefresh, onShow } from '@dcloudio/uni-app'
import Sheet from '../../components/Sheet.vue'
import { api } from '../../api/client'
import { childColor, gradeLabel } from '../../config/subjects'
import { useFamilyStore } from '../../store/family'
import { useSessionStore } from '../../store/session'
import { switchToChild, switchToParent } from '../../utils/guard'

const family = useFamilyStore()
const session = useSessionStore()
const sheetVisible = ref(false)
const editions = ref([])

const info = uni.getWindowInfo ? uni.getWindowInfo() : uni.getSystemInfoSync()
const statusBar = `${info.statusBarHeight || 20}px`

const current = computed(() => family.currentChild)
const color = computed(() => childColor(Math.max(0, family.children.findIndex((c) => c.id === current.value?.id))))
const heroStyle = computed(() => ({
  background: `linear-gradient(150deg, ${color.value}, ${color.value}cc)`,
}))
const otherChildName = computed(() => {
  const other = family.children.find((c) => c.id !== current.value?.id)
  return other?.nickname || ''
})
const editionHint = computed(() => {
  const child = current.value
  if (!child) return ''
  const names = []
  for (const [subject, id] of Object.entries(child.textbooks || {})) {
    const hit = editions.value.find((e) => e.id === id)
    if (hit) names.push(`${subject} ${hit.name}`)
  }
  if (!names.length) return ''
  return names.length === 1 ? names[0] : `${names[0]} 等 ${names.length} 科`
})

onShow(() => {
  loadPage()
})

onPullDownRefresh(async () => {
  await loadPage()
  uni.stopPullDownRefresh()
})

async function loadPage() {
  try {
    const [, list] = await Promise.all([family.load(), api.getEditions()])
    editions.value = list.items
  } catch (err) {
    uni.showToast({ title: err.message || '网络不太好，请再试一次', icon: 'none' })
  }
}

function openSwitch() {
  sheetVisible.value = true
}

function pickChild(child) {
  session.setChild(child.id)
  sheetVisible.value = false
  uni.showToast({ title: `已切到${child.nickname}`, icon: 'none' })
}

function enterAsChild() {
  const child = current.value
  if (!child) {
    uni.showToast({ title: '先添加一个孩子', icon: 'none' })
    return
  }
  sheetVisible.value = false
  switchToChild(child.id)
}

function toParent() {
  switchToParent()
}

function goEdit() {
  if (!current.value) return
  uni.navigateTo({ url: `/pages/child/edit?id=${current.value.id}` })
}

function goTextbooks() {
  if (!current.value) return
  uni.navigateTo({ url: `/pages/settings/textbooks?childId=${current.value.id}` })
}

function goPasscode() {
  uni.navigateTo({ url: '/pages/settings/passcode' })
}

function goReasonTags() {
  uni.navigateTo({ url: '/pages/settings/reason-tags' })
}

function goParent() {
  uni.navigateTo({ url: '/pages/parent/index' })
}

function goAbout() {
  uni.navigateTo({ url: '/pages/about/index' })
}

function goAdd() {
  sheetVisible.value = false
  uni.navigateTo({ url: '/pages/child/edit?mode=add' })
}
</script>

<style lang="scss" scoped>
.me {
  padding-top: 0;
}
.hero {
  display: flex;
  align-items: center;
  gap: 22rpx;
  border-radius: var(--radius-card);
  padding: 30rpx 28rpx;
  margin: 20rpx 0 24rpx;
  box-shadow: 0 18rpx 38rpx rgba(59, 110, 245, 0.22);
}
.hero .av {
  width: 88rpx;
  height: 88rpx;
  border-radius: 26rpx;
  background: rgba(255, 255, 255, 0.22);
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 34rpx;
  font-weight: 700;
}
.who {
  display: flex;
  flex-direction: column;
}
.nm {
  font-size: 32rpx;
  font-weight: 700;
  color: #fff;
  max-width: 340rpx;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.gd {
  font-size: 23rpx;
  color: rgba(255, 255, 255, 0.82);
}
.switch {
  margin-left: auto;
  font-size: 23rpx;
  color: #fff;
  font-weight: 600;
  background: rgba(255, 255, 255, 0.18);
  border-radius: 999rpx;
  padding: 6rpx 22rpx;
}
.note {
  display: block;
  text-align: center;
  font-size: 23rpx;
  color: var(--c-muted);
  margin-top: 16rpx;
}
.cur {
  color: var(--c-blue);
  font-weight: 700;
  margin-left: 12rpx;
}
.link {
  color: var(--c-blue);
  font-weight: 600;
}
.verline {
  display: block;
  text-align: center;
  font-size: 20rpx;
  color: var(--c-muted);
  margin: 40rpx 0 24rpx;
}
.helpcard {
  background: #fff;
  border: 1rpx dashed #cfd8e8;
  border-radius: 20rpx;
  padding: 20rpx 22rpx;
  margin-bottom: 24rpx;
}
.helpcard .ht {
  display: block;
  font-size: 23rpx;
  font-weight: 700;
  color: var(--c-sub);
}
.helpcard .hd {
  display: block;
  font-size: 21rpx;
  color: var(--c-muted);
  line-height: 1.7;
  margin-top: 4rpx;
}
</style>
