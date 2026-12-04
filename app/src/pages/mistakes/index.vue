<template>
  <view class="page mlist">
    <view :style="{ height: statusBar }"></view>

    <view v-if="child" class="kid">
      <view class="av">{{ child.nickname.slice(0, 1) }}</view>
      <view class="who">
        <text class="nm">{{ child.nickname }}</text>
        <text class="gd">{{ gradeLabel(child.grade) }} · {{ child.term }}</text>
      </view>
    </view>

    <view class="stat">
      <view><text class="b">{{ meta.total }}</text><text class="s">共 {{ meta.total }} 道</text></view>
      <view><text class="b due">{{ meta.due }}</text><text class="s">可重做</text></view>
      <view><text class="b ok">{{ meta.mastered }}</text><text class="s">已掌握</text></view>
    </view>

    <view class="tabline">
      <view :class="{ on: status === 'todo' }" @tap="setStatus('todo')">待重做</view>
      <view :class="{ on: status === 'mastered' }" @tap="setStatus('mastered')">已掌握</view>
      <view :class="{ on: status === 'all' }" @tap="setStatus('all')">全部</view>
    </view>

    <view class="filters">
      <view :class="{ on: Boolean(subject) }" @tap="subjectSheet = true">
        {{ subject ? subjectLabel(subject) : '全部学科' }}
      </view>
      <view :class="{ on: Boolean(reasonTag) }" @tap="tagSheet = true">{{ reasonTag || '错因' }}</view>
      <input
        v-model="keyword"
        class="search"
        placeholder="搜题目"
        :maxlength="50"
        confirm-type="search"
        @confirm="load"
      />
    </view>

    <view v-if="!child && !loading" class="empty">
      <text class="etitle">还没有孩子档案</text>
      <text class="hint center">先到「我的」添加孩子，再回来录错题。</text>
    </view>

    <view v-else-if="loading && !items.length" class="empty">
      <text class="etitle">正在加载…</text>
    </view>

    <view v-else-if="error && !items.length" class="empty">
      <text class="etitle">{{ error }}</text>
      <view class="btn btn-primary" @tap="loadData">重新加载</view>
    </view>

    <view v-else-if="!items.length" class="empty">
      <text class="etitle">{{ emptyTitle }}</text>
      <text class="hint center">{{ emptyHint }}</text>
      <view v-if="meta.total === 0" class="btn btn-primary" @tap="goEdit">录入第一道</view>
    </view>

    <view v-else class="list">
      <view v-for="item in items" :key="item.id" class="mcard" @tap="goDetail(item)">
        <view class="top">
          <text class="tag" :style="{ background: subjectColor(item.subject) + '1a', color: subjectColor(item.subject) }">
            {{ subjectLabel(item.subject) }}
          </text>
          <text class="tag plain">{{ item.reasonTag }}</text>
        </view>
        <view class="mid">
          <view v-if="item.images.length" class="thumb">
            <AuthImage :file-id="item.images[0]" />
          </view>
          <text class="stem">{{ item.stem || '（只有图片）' }}</text>
        </view>
        <view class="meta">
          <text :class="dueClass(item)">{{ dueText(item) }}</text>
          <text>{{ dayLabel(item.createdAt) }} 录入</text>
          <text class="redo">{{ item.status === 'mastered' ? '再练 ›' : '重做 ›' }}</text>
        </view>
      </view>
    </view>

    <view class="fab" v-if="child" @tap="goEdit">＋ 录入错题</view>
    <text v-if="meta.truncated" class="hint center trunc">
      共 {{ meta.matched }} 道，只显示了前 {{ items.length }} 道，用筛选或搜索缩小范围
    </text>

    <Sheet :visible="subjectSheet" title="按学科筛选" @close="subjectSheet = false">
      <view class="cell" @tap="pickSubject('')">
        <text>全部学科</text>
        <view class="v"><text v-if="!subject" class="cur">当前</text></view>
      </view>
      <view v-for="s in SUBJECTS" :key="s.code" class="cell" @tap="pickSubject(s.code)">
        <text>{{ s.name }}</text>
        <view class="v"><text v-if="subject === s.code" class="cur">当前</text></view>
      </view>
    </Sheet>

    <Sheet :visible="tagSheet" title="按错因筛选" @close="tagSheet = false">
      <view class="cell" @tap="pickTag('')">
        <text>全部错因</text>
        <view class="v"><text v-if="!reasonTag" class="cur">当前</text></view>
      </view>
      <view v-for="tag in tags" :key="tag.id" class="cell" @tap="pickTag(tag.name)">
        <text>{{ tag.name }}</text>
        <view class="v"><text v-if="reasonTag === tag.name" class="cur">当前</text></view>
      </view>
    </Sheet>
  </view>
</template>

<script setup>
import { computed, ref } from 'vue'
import { onPullDownRefresh, onShow } from '@dcloudio/uni-app'
import AuthImage from '../../components/AuthImage.vue'
import Sheet from '../../components/Sheet.vue'
import { api } from '../../api/client'
import { SUBJECTS, gradeLabel } from '../../config/subjects'
import { useFamilyStore } from '../../store/family'

const family = useFamilyStore()
const status = ref('todo')
const subject = ref('')
const reasonTag = ref('')
const keyword = ref('')
const items = ref([])
const meta = ref({ total: 0, due: 0, mastered: 0 })
const tags = ref([])
const tagSheet = ref(false)
const subjectSheet = ref(false)
const loading = ref(false)
const error = ref('')

// 快速切 tab/筛选时只认最后一次请求
let reqSeq = 0

const info = uni.getWindowInfo ? uni.getWindowInfo() : uni.getSystemInfoSync()
const statusBar = `${info.statusBarHeight || 20}px`

const child = computed(() => family.currentChild)
const emptyTitle = computed(() =>
  meta.value.total === 0 ? '还没有错题' : '没有符合条件的错题',
)
const emptyHint = computed(() =>
  meta.value.total === 0
    ? '作业、试卷上做错的题拍下来，标上错因，到期再重做一遍。'
    : '换个 tab 或清掉筛选再看看。',
)

onShow(() => {
  loadData()
})

onPullDownRefresh(async () => {
  await loadData()
  uni.stopPullDownRefresh()
})

async function loadData() {
  loading.value = true
  error.value = ''
  try {
    await family.load()
    if (!child.value) return
    await Promise.all([load(), loadTags()])
  } catch (err) {
    error.value = err.message || '网络不太好，请再试一次'
    uni.showToast({ title: error.value, icon: 'none' })
  } finally {
    loading.value = false
  }
}

async function loadTags() {
  try {
    const data = await api.getReasonTags()
    tags.value = data.items
  } catch (err) {
    // 标签拉不到不影响列表
  }
}

async function load() {
  if (!child.value) return
  const seq = ++reqSeq
  try {
    const data = await api.getMistakes(child.value.id, {
      status: status.value,
      subject: subject.value || undefined,
      reasonTag: reasonTag.value || undefined,
      q: keyword.value.trim() || undefined,
    })
    if (seq !== reqSeq) return
    items.value = data.items
    meta.value = data.meta
    error.value = ''
  } catch (err) {
    if (seq !== reqSeq) return
    error.value = err.message || '网络不太好，请再试一次'
    uni.showToast({ title: error.value, icon: 'none' })
  }
}

function setStatus(next) {
  status.value = next
  load()
}

function setSubject(next) {
  subject.value = next
  load()
}

function pickSubject(code) {
  subjectSheet.value = false
  if (subject.value === code) return
  setSubject(code)
}

function pickTag(name) {
  reasonTag.value = name
  tagSheet.value = false
  load()
}

function subjectLabel(code) {
  return SUBJECTS.find((s) => s.code === code)?.name || code
}

function subjectColor(code) {
  return SUBJECTS.find((s) => s.code === code)?.color || '#5d6b85'
}

function dueText(item) {
  if (item.status === 'mastered') return '已掌握'
  if (!item.dueAt || item.dueAt <= Date.now()) return '可重做'
  const days = Math.ceil((item.dueAt - Date.now()) / 86400000)
  return `${days} 天后`
}

function dueClass(item) {
  if (item.status === 'mastered') return 'ok'
  if (!item.dueAt || item.dueAt <= Date.now()) return 'due'
  return ''
}

function dayLabel(ms) {
  const d = new Date(ms)
  return `${d.getMonth() + 1}-${d.getDate()}`
}

function goDetail(item) {
  uni.navigateTo({ url: `/pages/mistakes/detail?id=${item.id}` })
}

function goEdit() {
  if (!child.value) return
  uni.navigateTo({ url: '/pages/mistakes/edit' })
}
</script>

<style lang="scss" scoped>
.mlist {
  padding-top: 0;
  padding-bottom: 170rpx;
}
.kid {
  display: flex;
  align-items: center;
  gap: 16rpx;
  margin: 20rpx 0 20rpx;
}
.kid .av {
  width: 64rpx;
  height: 64rpx;
  border-radius: 18rpx;
  background: linear-gradient(150deg, #7a5cf0, #9b85ff);
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 26rpx;
  font-weight: 700;
}
.who {
  display: flex;
  flex-direction: column;
}
.nm {
  font-size: 29rpx;
  font-weight: 700;
}
.gd {
  font-size: 22rpx;
  color: var(--c-sub);
}
.stat {
  display: flex;
  gap: 16rpx;
  margin-bottom: 20rpx;
}
.stat view {
  flex: 1;
  background: #fff;
  border: 1rpx solid var(--c-line);
  border-radius: 22rpx;
  padding: 18rpx;
  text-align: center;
  box-shadow: 0 8rpx 30rpx rgba(31, 42, 68, 0.06);
}
.stat .b {
  display: block;
  font-size: 40rpx;
  line-height: 1.2;
  font-weight: 700;
}
.stat .b.due {
  color: var(--c-orange);
}
.stat .b.ok {
  color: var(--c-green);
}
.stat .s {
  font-size: 22rpx;
  color: var(--c-sub);
}
.tabline {
  display: flex;
  gap: 34rpx;
  border-bottom: 1rpx solid var(--c-line);
  margin-bottom: 16rpx;
}
.tabline view {
  padding: 12rpx 0;
  font-size: 27rpx;
  color: var(--c-sub);
  border-bottom: 4rpx solid transparent;
}
.tabline view.on {
  color: var(--c-ink);
  font-weight: 700;
  border-bottom-color: var(--c-purple);
}
.filters {
  display: flex;
  gap: 14rpx;
  align-items: center;
  margin-bottom: 18rpx;
}
.filters view {
  flex: none;
  padding: 6rpx 20rpx;
  border: 1rpx solid var(--c-line);
  border-radius: 999rpx;
  font-size: 23rpx;
  background: #fff;
  color: var(--c-sub);
}
.filters view.on {
  border-color: var(--c-purple);
  background: #f0ecff;
  color: var(--c-purple);
  font-weight: 600;
}
.filters .search {
  flex: 1;
  min-width: 120rpx;
  height: 56rpx;
  background: #fff;
  border: 1rpx solid var(--c-line);
  border-radius: 999rpx;
  padding: 0 22rpx;
  font-size: 23rpx;
  color: var(--c-ink);
}
.mcard {
  background: #fff;
  border: 1rpx solid var(--c-line);
  border-radius: 22rpx;
  padding: 20rpx;
  margin-bottom: 18rpx;
  box-shadow: 0 8rpx 30rpx rgba(31, 42, 68, 0.06);
}
.mcard .top {
  display: flex;
  gap: 12rpx;
  margin-bottom: 10rpx;
}
.tag {
  font-size: 22rpx;
  padding: 2rpx 14rpx;
  border-radius: 999rpx;
  font-weight: 600;
}
.tag.plain {
  background: #f0f3f9;
  color: var(--c-sub);
}
.mid {
  display: flex;
  gap: 16rpx;
}
.thumb {
  width: 88rpx;
  height: 88rpx;
  border-radius: 14rpx;
  overflow: hidden;
  flex: none;
  border: 1rpx solid var(--c-line);
}
.stem {
  font-size: 27rpx;
  line-height: 1.6;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.meta {
  display: flex;
  align-items: center;
  gap: 14rpx;
  margin-top: 12rpx;
  font-size: 22rpx;
  color: var(--c-sub);
}
.meta .due {
  color: var(--c-orange);
  font-weight: 600;
}
.meta .ok {
  color: var(--c-green);
  font-weight: 600;
}
.meta .redo {
  margin-left: auto;
  color: var(--c-blue);
  font-weight: 600;
  font-size: 23rpx;
}
.empty {
  padding: 110rpx 0;
  display: flex;
  flex-direction: column;
  align-items: center;
}
.etitle {
  font-size: 31rpx;
  font-weight: 700;
}
.center {
  text-align: center;
  margin-top: 12rpx;
}
.empty .btn {
  margin-top: 30rpx;
  width: 300rpx;
}
.fab {
  position: fixed;
  right: 32rpx;
  bottom: 44rpx;
  height: 92rpx;
  padding: 0 36rpx;
  border-radius: 46rpx;
  background: var(--c-purple);
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 28rpx;
  font-weight: 600;
  box-shadow: 0 18rpx 36rpx rgba(122, 92, 240, 0.3);
}
.cur {
  color: var(--c-blue);
  font-weight: 700;
}
.trunc {
  display: block;
  margin: 8rpx 0 140rpx;
}
</style>
