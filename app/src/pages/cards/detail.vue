<template>
  <view class="page card-detail">
    <AppBar title="卡片">
      <template #right>
        <text class="fav" :class="{ on: card && card.favorited }" @tap="toggleFav">
          {{ card && card.favorited ? '★ 已收藏' : '☆ 收藏' }}
        </text>
      </template>
    </AppBar>

    <view v-if="card" class="body">
      <view class="dhead">
        <text class="path">{{ subjectName(card.subject) }} · {{ card.grade }} 年级 · {{ card.term }} · {{ card.unit }}</text>
        <text class="tt">{{ card.title }}</text>
        <text class="sum">{{ card.summary }}</text>
      </view>

      <view class="blocks">
        <view v-for="(b, i) in card.body" :key="i" class="blk">
          <text v-if="b.type === 'text'" class="p">{{ b.text }}</text>
          <view v-else-if="b.type === 'list'" class="ul">
            <text v-for="(it, j) in b.items" :key="j" class="li">· {{ it }}</text>
          </view>
          <scroll-view v-else-if="b.type === 'table'" scroll-x class="tablewrap">
            <view class="tbl">
              <view class="tr th">
                <text v-for="(h, j) in b.header" :key="j" class="td">{{ h }}</text>
              </view>
              <view v-for="(row, ri) in b.rows" :key="ri" class="tr">
                <text v-for="(c, ci) in row" :key="ci" class="td">{{ c }}</text>
              </view>
            </view>
          </scroll-view>
          <template v-else-if="b.type === 'image'">
            <image
              v-if="!failedImages.includes(i)"
              class="img"
              :src="b.path"
              mode="widthFix"
              @error="failedImages.push(i)"
            />
            <text v-else class="imgerr">图片打不开</text>
          </template>
        </view>
      </view>

      <view v-if="card.related.length" class="rel">
        <text class="rt">同组还有</text>
        <view v-for="item in card.related" :key="item.id" class="r" @tap="openRelated(item.id)">
          <text class="nm">{{ item.title }}</text>
          <text class="tag">{{ item.category }}</text>
          <text class="v">›</text>
        </view>
      </view>
    </view>

    <view v-if="card" class="footbar">
      <view class="btn" :class="card.favorited ? 'on' : ''" @tap="toggleFav">
        {{ card.favorited ? '★ 已收藏' : '☆ 收藏' }}
      </view>
    </view>
  </view>
</template>

<script setup>
import { ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import AppBar from '../../components/AppBar.vue'
import { api } from '../../api/client'
import { useFamilyStore } from '../../store/family'
import { pushRecent, subjectName } from '../../utils/recentCards'

const family = useFamilyStore()
const card = ref(null)
const childId = ref('')
const busy = ref(false)
const failedImages = ref([])

onLoad(async (query) => {
  await family.load()
  if (family.currentChild) childId.value = family.currentChild.id
  await load(query.id)
})

async function load(id) {
  if (!id) return
  try {
    card.value = await api.getCard(id, childId.value)
    pushRecent(card.value, childId.value)
  } catch (err) {
    uni.showToast({ title: err.message || '卡片打不开', icon: 'none' })
  }
}

async function toggleFav() {
  if (!card.value || busy.value) return
  if (!childId.value) {
    uni.showToast({ title: '先添加孩子，收藏会记在孩子名下', icon: 'none' })
    return
  }
  busy.value = true
  const next = !card.value.favorited
  card.value.favorited = next
  try {
    if (next) await api.addFavorite(card.value.id, childId.value)
    else await api.removeFavorite(card.value.id, childId.value)
  } catch (err) {
    card.value.favorited = !next
    uni.showToast({ title: err.message || '收藏没成功', icon: 'none' })
  } finally {
    busy.value = false
  }
}

function openRelated(id) {
  uni.redirectTo({ url: `/pages/cards/detail?id=${id}` })
}
</script>

<style lang="scss" scoped>
.card-detail {
  padding-top: 0;
  padding-bottom: 0;
}
.fav {
  font-size: 25rpx;
  color: var(--c-sub);
}
.fav.on {
  color: #c26a16;
  font-weight: 600;
}
.body {
  padding-top: 20rpx;
}
.dhead {
  background: #fff;
  border: 1rpx solid var(--c-line);
  border-radius: 24rpx;
  padding: 24rpx;
  box-shadow: 0 8rpx 30rpx rgba(31, 42, 68, 0.06);
}
.path {
  display: block;
  font-size: 21rpx;
  color: var(--c-sub);
}
.dhead .tt {
  display: block;
  font-size: 36rpx;
  font-weight: 700;
  line-height: 1.4;
  margin: 6rpx 0 8rpx;
}
.dhead .sum {
  font-size: 24rpx;
  color: var(--c-sub);
  line-height: 1.7;
}
.blocks {
  margin-top: 18rpx;
  display: flex;
  flex-direction: column;
  gap: 16rpx;
}
.blk {
  background: #fff;
  border: 1rpx solid var(--c-line);
  border-radius: 22rpx;
  padding: 22rpx;
  box-shadow: 0 8rpx 30rpx rgba(31, 42, 68, 0.06);
}
.blk .p {
  font-size: 27rpx;
  line-height: 1.85;
}
.blk .ul {
  display: flex;
  flex-direction: column;
  gap: 4rpx;
}
.blk .li {
  font-size: 26rpx;
  line-height: 1.8;
}
.tablewrap {
  width: 100%;
}
.tbl {
  min-width: 100%;
}
.tr {
  display: flex;
  border-bottom: 1rpx solid var(--c-line);
}
.tr:last-child {
  border-bottom: 0;
}
.th .td {
  color: var(--c-sub);
  font-weight: 600;
  background: #fafbfe;
}
.td {
  flex: 1;
  min-width: 190rpx;
  padding: 14rpx 12rpx;
  font-size: 24rpx;
  line-height: 1.7;
}
.img {
  width: 100%;
}
.imgerr {
  display: block;
  padding: 40rpx 0;
  text-align: center;
  font-size: 24rpx;
  color: var(--c-muted);
}
.rel {
  margin-top: 24rpx;
  padding-bottom: 20rpx;
}
.rel .rt {
  font-size: 25rpx;
  font-weight: 700;
}
.rel .r {
  display: flex;
  align-items: center;
  gap: 12rpx;
  background: #fff;
  border: 1rpx solid var(--c-line);
  border-radius: 18rpx;
  padding: 18rpx 22rpx;
  margin-top: 12rpx;
}
.rel .nm {
  font-size: 25rpx;
}
.rel .tag {
  font-size: 20rpx;
  color: var(--c-teal);
  background: var(--c-teal-soft);
  border-radius: 999rpx;
  padding: 2rpx 12rpx;
}
.rel .v {
  margin-left: auto;
  color: var(--c-muted);
}
.footbar {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  padding: 18rpx var(--pad) 28rpx;
  background: #fff;
  border-top: 1rpx solid var(--c-line);
}
.footbar .btn {
  height: 88rpx;
  border-radius: var(--radius-btn);
  background: var(--c-teal);
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 29rpx;
  font-weight: 600;
}
.footbar .btn.on {
  background: var(--c-orange-soft);
  color: #a75f10;
}
.card-detail .body {
  padding-bottom: 150rpx;
}
</style>