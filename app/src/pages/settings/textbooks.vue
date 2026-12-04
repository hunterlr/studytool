<template>
  <view class="page textbooks">
    <AppBar title="教材版本" />
    <view v-if="!allowed" class="blocked">
      <text>这里只有家长能看</text>
    </view>
    <view v-else class="body">
      <view class="verhead" v-if="child">
        <view class="av" :style="{ background: color }">{{ child.nickname.slice(0, 1) }}</view>
        <text class="nm">{{ child.nickname }}</text>
        <text class="gd">{{ gradeLabel(child.grade) }} · {{ child.term }}</text>
      </view>

      <view class="cell-group list">
        <view v-for="row in rows" :key="row.code" class="verrow" @tap="openSheet(row)">
          <view class="sdot" :style="{ background: row.color }"></view>
          <text class="sub-name">{{ row.name }}</text>
          <view class="v">
            <text>{{ row.editionName || '未选' }}</text>
            <text v-if="row.editionName && !row.available" class="tag tag-warn">暂未收录</text>
            <text class="arrow">›</text>
          </view>
        </view>
      </view>

      <text class="hint" v-if="rows.length">
        标「暂未收录」的还查不到课本，先按默认保存，内容录入后再改。
      </text>
      <view v-else class="hint-block">
        <text>这部分内容还没录入。</text>
      </view>
    </view>

    <view v-if="allowed" class="footbar">
      <view class="btn btn-ghost" @tap="useDefaults">用默认，稍后再改</view>
      <view class="btn btn-primary" @tap="save">{{ saving ? '正在保存…' : '保存' }}</view>
    </view>

    <Sheet :visible="sheetVisible" :title="sheetTitle" @close="sheetVisible = false">
      <view v-if="!sheetEditions.length" class="sheet-empty">
        <text>这个学科还没有可选版本</text>
        <text class="sub">内容录入后会自动出现。</text>
      </view>
      <view
        v-for="edition in sheetEditions"
        :key="edition.id"
        class="cell sheet-cell"
        :class="{ off: !edition.available }"
        @tap="pickEdition(edition)"
      >
        <text>{{ edition.name }}</text>
        <view class="v">
          <text v-if="edition.id === pickedEditionId" class="cur">已选</text>
          <text v-else-if="!edition.available" class="tag tag-plain">暂未收录</text>
        </view>
      </view>
    </Sheet>
  </view>
</template>

<script setup>
import { computed, ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import AppBar from '../../components/AppBar.vue'
import Sheet from '../../components/Sheet.vue'
import { useFamilyStore } from '../../store/family'
import { useSessionStore } from '../../store/session'
import {
  SUBJECTS,
  childColor,
  defaultEditionName,
  gradeLabel,
  subjectAvailableForGrade,
} from '../../config/subjects'
import { api } from '../../api/client'
import { assertParent, useParentGuard } from '../../utils/guard'

const family = useFamilyStore()
const session = useSessionStore()
const { allowed, check } = useParentGuard()

const childId = ref('')
const mode = ref('edit')
const saving = ref(false)
const editions = ref([])
const availableGroups = ref([])
const textbooks = ref({})

const sheetVisible = ref(false)
const subjectCode = ref('')

const child = computed(() => family.children.find((c) => c.id === childId.value) || null)
const grade = computed(() => child.value?.grade || 1)
const color = computed(() => {
  const index = family.children.findIndex((c) => c.id === childId.value)
  return childColor(index < 0 ? 0 : index)
})

const editionMap = computed(() => Object.fromEntries(editions.value.map((e) => [e.id, e])))
const availableIds = computed(() => {
  const set = new Set()
  for (const group of availableGroups.value) {
    for (const e of group.editions) set.add(e.id)
  }
  return set
})

const rows = computed(() =>
  SUBJECTS.filter((s) => subjectAvailableForGrade(s.code, grade.value)).map((s) => {
    const id = textbooks.value[s.name] || ''
    const edition = editionMap.value[id]
    return {
      ...s,
      editionId: id,
      editionName: edition?.name || '',
      available: availableIds.value.has(id),
    }
  }),
)

const sheetTitle = computed(() => {
  const subject = SUBJECTS.find((s) => s.code === subjectCode.value)
  return subject ? `${subject.name} · ${gradeLabel(grade.value)} · ${child.value?.term || '上'}` : ''
})

const sheetEditions = computed(() => {
  const subject = SUBJECTS.find((s) => s.code === subjectCode.value)
  if (!subject) return []

  const group = availableGroups.value.find((g) => g.subject === subject.code)
  const list = (group?.editions || []).map((e) => ({ ...e, available: true }))
  const selected = textbooks.value[subject.name]

  // 已选的版本没导入内容时，也放在列表里，标暂未收录
  if (selected && !list.some((e) => e.id === selected)) {
    const edition = editionMap.value[selected]
    if (edition) list.push({ ...edition, available: false })
  }
  return list
})

const pickedEditionId = computed(() => {
  const subject = SUBJECTS.find((s) => s.code === subjectCode.value)
  return subject ? textbooks.value[subject.name] || '' : ''
})

onLoad(async (query) => {
  if (!check()) return
  childId.value = query.childId || session.currentChildId || family.children[0]?.id || ''
  mode.value = query.mode || 'edit'

  try {
    if (!family.loaded) await family.load()
    const data = await Promise.all([api.getEditions(), api.getAvailableEditions(grade.value, child.value?.term || '上')])
    editions.value = data[0].items
    availableGroups.value = data[1].items

    textbooks.value = { ...(child.value?.textbooks || {}) }
    if (!Object.keys(textbooks.value).length) applyDefaults(false)
  } catch (err) {
    uni.showToast({ title: err.message || '网络不太好，请再试一次', icon: 'none' })
  }
})

function applyDefaults(notify = true) {
  const next = { ...textbooks.value }
  for (const subject of SUBJECTS) {
    if (!subjectAvailableForGrade(subject.code, grade.value)) continue
    if (next[subject.name]) continue
    const want = defaultEditionName(subject.code, grade.value)
    const edition = editions.value.find((e) => e.subject === subject.code && e.name === want)
    if (edition) next[subject.name] = edition.id
  }
  textbooks.value = next
  if (notify) uni.showToast({ title: '已按默认带出', icon: 'none' })
}

function openSheet(row) {
  subjectCode.value = row.code
  sheetVisible.value = true
}

function pickEdition(edition) {
  if (!edition.available) {
    uni.showToast({ title: '这部分内容还没录入', icon: 'none' })
    return
  }
  const subject = SUBJECTS.find((s) => s.code === subjectCode.value)
  if (subject) textbooks.value = { ...textbooks.value, [subject.name]: edition.id }
  sheetVisible.value = false
}

async function persist() {
  if (!assertParent() || !allowed.value) return
  if (!child.value) return
  saving.value = true
  try {
    await family.saveChild({
      id: child.value.id,
      nickname: child.value.nickname,
      grade: child.value.grade,
      term: child.value.term,
      textbooks: textbooks.value,
    })
    uni.showToast({ title: '已保存', icon: 'none' })
    setTimeout(() => {
      if (mode.value === 'first') uni.switchTab({ url: '/pages/index/index' })
      else uni.navigateBack()
    }, 500)
  } catch (err) {
    uni.showToast({ title: err.message || '保存失败，请再试一次', icon: 'none' })
  } finally {
    saving.value = false
  }
}

async function useDefaults() {
  applyDefaults()
  await persist()
}

async function save() {
  await persist()
}
</script>

<style lang="scss" scoped>
.textbooks {
  display: flex;
  flex-direction: column;
  min-height: 100vh;
  padding-top: 0;
}
.body {
  flex: 1;
  padding-top: 24rpx;
}
.verhead {
  display: flex;
  align-items: center;
  gap: 16rpx;
  margin-bottom: 20rpx;
}
.verhead .av {
  width: 56rpx;
  height: 56rpx;
  border-radius: 16rpx;
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 24rpx;
  font-weight: 700;
}
.verhead .nm {
  font-size: 29rpx;
  font-weight: 700;
}
.verhead .gd {
  font-size: 23rpx;
  color: var(--c-sub);
}
.list {
  padding: 0 24rpx;
}
.verrow {
  display: flex;
  align-items: center;
  gap: 16rpx;
  padding: 22rpx 0;
  border-bottom: 1rpx solid var(--c-line);
}
.verrow:last-child {
  border-bottom: 0;
}
.sdot {
  width: 16rpx;
  height: 16rpx;
  border-radius: 50%;
  flex: none;
}
.sub-name {
  font-size: 29rpx;
}
.verrow .v {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 10rpx;
  font-size: 26rpx;
  color: var(--c-sub);
}
.arrow {
  color: #c2cadb;
}
.hint {
  display: block;
  padding: 4rpx 8rpx;
}
.hint-block {
  padding: 60rpx 0;
  text-align: center;
  color: var(--c-sub);
  font-size: 28rpx;
}
.footbar {
  display: flex;
  gap: 20rpx;
  padding: 20rpx var(--pad) 32rpx;
  background: #fff;
  border-top: 1rpx solid var(--c-line);
}
.footbar .btn {
  flex: 1 1 0;
  min-width: 0;
}
.sheet-cell.off {
  color: #aab4c8;
}
.sheet-cell .cur {
  color: var(--c-blue);
  font-weight: 700;
}
.blocked {
  padding: 140rpx 30rpx;
  text-align: center;
  color: var(--c-sub);
  font-size: 27rpx;
}
.sheet-empty {
  padding: 40rpx 24rpx 24rpx;
  text-align: center;
  font-size: 26rpx;
  color: var(--c-sub);
  display: flex;
  flex-direction: column;
  gap: 8rpx;
}
.sheet-empty .sub {
  font-size: 22rpx;
  color: var(--c-muted);
}
</style>
