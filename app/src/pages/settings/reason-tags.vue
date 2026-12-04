<template>
  <view class="page tags-page">
    <AppBar title="错因标签" />
    <view v-if="!allowed" class="blocked">
      <text>这里只有家长能看</text>
    </view>
    <view v-else class="body">
      <view class="cell-group">
        <view v-for="tag in tags" :key="tag.id" class="cell" @tap="rename(tag)">
          <text>{{ tag.name }}</text>
          <view class="v"><text class="rename">改名</text><text class="arrow">›</text></view>
        </view>
      </view>

      <view class="add" @tap="add">＋ 新增标签</view>
      <text class="hint">改名会同步改掉已录入错题的错因标签。</text>
    </view>
  </view>
</template>

<script setup>
import { ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import AppBar from '../../components/AppBar.vue'
import { api } from '../../api/client'
import { assertParent, useParentGuard } from '../../utils/guard'

const tags = ref([])
const { allowed, check } = useParentGuard()

onLoad(async () => {
  if (!check()) return
  await load()
})

async function load() {
  try {
    const data = await api.getReasonTags()
    tags.value = data.items
  } catch (err) {
    uni.showToast({ title: err.message || '标签没拉到', icon: 'none' })
  }
}

function add() {
  if (!assertParent()) return
  uni.showModal({
    title: '新增标签',
    editable: true,
    placeholderText: '比如：单位写错',
    success: async (res) => {
      if (!res.confirm) return
      const name = String(res.content || '').trim()
      if (!name) return
      try {
        await api.saveReasonTag({ name })
        await load()
      } catch (err) {
        uni.showToast({ title: err.message || '没加上，请再试一次', icon: 'none' })
      }
    },
  })
}

function rename(tag) {
  if (!assertParent()) return
  uni.showModal({
    title: '改标签名',
    editable: true,
    content: tag.name,
    success: async (res) => {
      if (!res.confirm) return
      const name = String(res.content || '').trim()
      if (!name || name === tag.name) return
      try {
        await api.saveReasonTag({ id: tag.id, name })
        await load()
      } catch (err) {
        uni.showToast({ title: err.message || '没改成，请再试一次', icon: 'none' })
      }
    },
  })
}
</script>

<style lang="scss" scoped>
.tags-page {
  padding-top: 0;
}
.body {
  padding-top: 24rpx;
}
.add {
  background: #fff;
  border: 1rpx solid var(--c-line);
  border-radius: var(--radius-card);
  text-align: center;
  padding: 28rpx;
  color: var(--c-blue);
  font-weight: 600;
  font-size: 28rpx;
  margin-bottom: 16rpx;
}
.blocked {
  padding: 140rpx 30rpx;
  text-align: center;
  color: var(--c-sub);
  font-size: 27rpx;
}
.rename {
  color: var(--c-blue);
  font-size: 23rpx;
}
.hint {
  display: block;
  margin-top: 18rpx;
}
</style>
