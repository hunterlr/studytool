<template>
  <view class="page card-search">
    <AppBar title="搜索" />

    <view class="body">
      <view class="searchbar">
        <input
          v-model="q"
          class="q"
          placeholder="搜知识点、语法、公式、方法"
          :maxlength="30"
          confirm-type="search"
          :focus="true"
          @confirm="run"
        />
        <text v-if="q" class="clr" @tap="clear">✕</text>
        <text class="go" @tap="run">搜索</text>
      </view>

      <view v-if="!searched" class="suggest">
        <text class="st">试试搜</text>
        <view class="schips">
          <view v-for="word in suggestions" :key="word" @tap="quick(word)">{{ word }}</view>
        </view>
      </view>

      <view v-if="searched && !groups.length" class="empty">
        <text class="tt">没找到“{{ lastQ }}”</text>
        <text class="dd">换个关键词试试，比如：现在完成时、说明方法</text>
      </view>

      <block v-for="g in groups" :key="g.subject">
        <view class="gt"><text class="b">{{ g.name }}</text><text class="c"> · {{ g.items.length }} 张</text></view>
        <view v-for="item in g.items" :key="item.id" class="sr" @tap="openCard(item.id)">
          <view class="mid">
            <text class="tt"><text v-for="(seg, i) in hl(item.title)" :key="i" :class="{ hit: seg.hit }">{{ seg.text }}</text></text>
            <text class="dd"><text v-for="(seg, i) in hl(item.summary)" :key="i" :class="{ hit: seg.hit }">{{ seg.text }}</text></text>
          </view>
          <text class="tag">{{ item.category }}</text>
          <text class="v">›</text>
        </view>
      </block>
    </view>
  </view>
</template>

<script setup>
import { ref } from 'vue'
import AppBar from '../../components/AppBar.vue'
import { api } from '../../api/client'

const q = ref('')
const lastQ = ref('')
const searched = ref(false)
const groups = ref([])
const suggestions = ['比喻句', '现在完成时', '长度单位', '说明方法']

async function run() {
  const keyword = q.value.trim()
  if (!keyword) return
  searched.value = true
  lastQ.value = keyword
  try {
    const data = await api.searchCards(keyword)
    groups.value = data.groups
  } catch (err) {
    groups.value = []
    uni.showToast({ title: err.message || '搜索失败', icon: 'none' })
  }
}

function clear() {
  q.value = ''
  groups.value = []
  searched.value = false
}

function quick(word) {
  q.value = word
  run()
}

function hl(text) {
  const source = String(text || '')
  const keyword = lastQ.value
  if (!keyword) return [{ text: source, hit: false }]
  const parts = []
  let rest = source
  while (rest) {
    const at = rest.toLowerCase().indexOf(keyword.toLowerCase())
    if (at < 0) {
      parts.push({ text: rest, hit: false })
      break
    }
    if (at > 0) parts.push({ text: rest.slice(0, at), hit: false })
    parts.push({ text: rest.slice(at, at + keyword.length), hit: true })
    rest = rest.slice(at + keyword.length)
  }
  return parts
}

function openCard(id) {
  uni.navigateTo({ url: `/pages/cards/detail?id=${id}` })
}
</script>

<style lang="scss" scoped>
.card-search {
  padding-top: 0;
}
.body {
  padding-top: 20rpx;
}
.searchbar {
  height: 84rpx;
  background: #fff;
  border: 1rpx solid #c9d7ff;
  border-radius: 20rpx;
  display: flex;
  align-items: center;
  gap: 14rpx;
  padding: 0 20rpx;
}
.q {
  flex: 1;
  font-size: 27rpx;
}
.clr {
  color: #b9c3d6;
  font-size: 26rpx;
  padding: 0 6rpx;
}
.go {
  font-size: 25rpx;
  color: var(--c-blue);
  font-weight: 600;
}
.gt {
  margin: 26rpx 6rpx 12rpx;
  font-size: 22rpx;
  color: var(--c-sub);
}
.gt .b {
  color: var(--c-ink);
  font-size: 25rpx;
  font-weight: 700;
}
.sr {
  display: flex;
  align-items: flex-start;
  gap: 12rpx;
  background: #fff;
  border: 1rpx solid var(--c-line);
  border-radius: 20rpx;
  padding: 22rpx;
  margin-bottom: 14rpx;
  box-shadow: 0 8rpx 30rpx rgba(31, 42, 68, 0.06);
}
.sr .mid {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.sr .tt {
  font-size: 28rpx;
  font-weight: 600;
}
.sr .dd {
  font-size: 22rpx;
  color: var(--c-sub);
}
.hit {
  color: var(--c-orange);
  font-weight: 700;
}
.sr .tag {
  font-size: 20rpx;
  color: var(--c-teal);
  background: var(--c-teal-soft);
  border-radius: 999rpx;
  padding: 2rpx 12rpx;
  margin-top: 4rpx;
}
.sr .v {
  color: var(--c-muted);
  margin-top: 6rpx;
}
.empty {
  padding: 140rpx 30rpx;
  text-align: center;
  display: flex;
  flex-direction: column;
  gap: 12rpx;
}
.empty .tt {
  font-size: 29rpx;
  font-weight: 700;
}
.empty .dd {
  font-size: 23rpx;
  color: var(--c-sub);
}
.suggest {
  margin-top: 28rpx;
  background: #fff;
  border: 1rpx solid var(--c-line);
  border-radius: 24rpx;
  padding: 24rpx;
}
.suggest .st {
  display: block;
  font-size: 23rpx;
  color: var(--c-sub);
  margin-bottom: 16rpx;
}
.schips {
  display: flex;
  flex-wrap: wrap;
  gap: 14rpx;
}
.schips view {
  padding: 10rpx 24rpx;
  border: 1rpx solid var(--c-line);
  border-radius: 999rpx;
  font-size: 24rpx;
  color: var(--c-ink);
  background: #fbfcff;
}
</style>