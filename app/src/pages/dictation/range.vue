<template>
  <view class="page range">
    <AppBar title="选范围" :custom-back="step === 2" @back="onBack" />
    <view class="body">
      <view class="steps">
        <i v-for="n in 3" :key="n" :class="{ on: n <= step }"></i>
      </view>
      <text class="steplabel">第 {{ step }} 步 / 共 3 步 · {{ stepLabel }}</text>
      <text v-if="step === 2" class="ctx">{{ gradeShort(grade) }}年级 · {{ term }}学期 · {{ editionName }}</text>

      <!-- 第 1 步 -->
      <template v-if="step === 1">
        <text class="glabel">年级</text>
        <view class="grades">
          <view
            v-for="g in 9"
            :key="g"
            :class="{ on: grade === g }"
            @tap="setGrade(g)"
          >{{ gradeShort(g) }}</view>
        </view>

        <text class="glabel two">学期</text>
        <view class="seg">
          <view :class="{ on: term === '上' }" @tap="setTerm('上')">上</view>
          <view :class="{ on: term === '下' }" @tap="setTerm('下')">下</view>
        </view>

        <text class="glabel two">教材版本</text>
        <view v-if="!editions.length" class="emptybox small">
          <text class="eb">这个学科还没有可选版本</text>
          <text class="hint center">先去「我的 · 教材版本」看看，或换一门学科。</text>
        </view>
        <view class="cell-group">
          <view v-for="e in editions" :key="e.id" class="cell" @tap="setEdition(e)">
            <view class="radio" :class="{ on: editionId === e.id }"></view>
            <text>{{ e.name }}</text>
            <view class="v">
              <text v-if="!availableIds.has(e.id)" class="tag tag-warn">暂未收录</text>
            </view>
          </view>
        </view>
        <text class="hint">版本可以临时换，只对这一次有效；下次进来还是档案里的版本。</text>
      </template>

      <!-- 第 2 步 -->
      <template v-else>
        <view v-if="booksLoading" class="emptybox">
          <text class="eb">正在加载课次…</text>
        </view>
        <view v-else-if="!groups.length" class="emptybox">
          <text class="eb">这部分内容还没录入</text>
          <text class="hint center">换一个年级、学期或版本试试。</text>
        </view>

        <view v-for="unit in groups" :key="unit.id" class="unit">
          <view class="uh">
            <text>{{ unit.title }}</text>
            <text class="all" @tap="toggleUnit(unit)">全选本单元</text>
          </view>
          <view
            v-for="lesson in unit.lessons"
            :key="lesson.id"
            class="lesson"
            @tap="toggleLesson(lesson)"
          >
            <view class="c" :class="{ on: isSelected(lesson.id) }">✓</view>
            <text>{{ lesson.title }}</text>
            <text class="n">{{ lesson.wordCount }} 个词</text>
          </view>
        </view>

        <view v-if="groups.length" class="sum">
          <text class="txt">已选 <text class="b">{{ selectedIds.length }}</text> 课 · 共 <text class="b">{{ selectedWords }}</text> 个词</text>
          <view class="btn btn-primary go" @tap="openMode">下一步</view>
        </view>
      </template>
    </view>

    <view v-if="step === 1" class="footbar">
      <view class="btn btn-primary" @tap="toStep2">下一步</view>
    </view>

    <Sheet :visible="sheetVisible" title="怎么听写" @close="sheetVisible = false">
      <view
        v-for="item in modes"
        :key="item.key"
        class="opt"
        :class="{ on: mode === item.key }"
        @tap="mode = item.key"
      >
        <text>{{ item.name }}</text>
        <text class="v">{{ item.desc }}</text>
      </view>
      <text class="glabel">数量</text>
      <view class="chips">
        <view
          v-for="c in counts"
          :key="c"
          :class="{ on: count === c }"
          @tap="count = c"
        >{{ c || '全部' }}</view>
      </view>
      <view class="btn btn-green" @tap="start">{{ preparing ? '正在准备…' : '开始听写' }}</view>
    </Sheet>
  </view>
</template>

<script setup>
import { computed, ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import AppBar from '../../components/AppBar.vue'
import Sheet from '../../components/Sheet.vue'
import { api } from '../../api/client'
import { GRADE_NAMES, SUBJECTS, subjectByName } from '../../config/subjects'
import { MODES, pickWords } from '../../utils/dictation'
import { useFamilyStore } from '../../store/family'
import { useDictationStore } from '../../store/dictation'
import { useReviewStore } from '../../store/review'

const family = useFamilyStore()
const dictation = useDictationStore()
const reviewStore = useReviewStore()
const reviewMode = ref(false)

const subject = ref('en')
const grade = ref(7)
const term = ref('上')
const editions = ref([])
const availableIds = ref(new Set())
const editionId = ref('')
const textbookId = ref('')
const groups = ref([])
const selectedIds = ref([])
const step = ref(1)
const mode = ref('listen')
const count = ref(0)
const sheetVisible = ref(false)
const busy = ref(false)
const preparing = ref(false)
const booksLoading = ref(false)

// 快速切年级/学期/版本时，只认最后一次请求的结果
let reqSeq = 0

const counts = [0, 10, 15, 20]
const grades = GRADE_NAMES

const subjectName = computed(() => SUBJECTS.find((s) => s.code === subject.value)?.name || '')
const modes = computed(() => MODES[subject.value] || [])
const stepLabel = computed(() =>
  step.value === 1 ? '年级、学期、版本' : step.value === 2 ? '勾选课次' : '怎么听写',
)
const selectedWords = computed(() => {
  let sum = 0
  for (const unit of groups.value) {
    for (const lesson of unit.lessons) {
      if (selectedIds.value.includes(lesson.id)) sum += lesson.wordCount
    }
  }
  return sum
})
const editionName = computed(
  () => editions.value.find((e) => e.id === editionId.value)?.name || '',
)

onLoad(async (query) => {
  subject.value = query.subject === 'zh' ? 'zh' : 'en'
  reviewMode.value = query.mode === 'review'
  try {
    await family.load()
  } catch (err) {
    uni.showToast({ title: err.message || '网络不太好，请再试一次', icon: 'none' })
  }
  const child = family.currentChild
  if (child) {
    grade.value = child.grade
    term.value = child.term
  }
  mode.value = modes.value[0]?.key || 'listen'
  await refreshForSelection()
})

function onBack() {
  if (step.value === 2) {
    step.value = 1
    return
  }
  uni.navigateBack()
}

function gradeShort(g) {
  return GRADE_NAMES[g - 1]
}

async function loadEditions(seq) {
  const [all, avail] = await Promise.all([
    api.getEditions(subject.value),
    api.getAvailableEditions(grade.value, term.value),
  ])
  if (seq !== reqSeq) return
  editions.value = all.items
  const group = avail.items.find((g) => g.subject === subject.value)
  availableIds.value = new Set((group?.editions || []).map((e) => e.id))
}

async function selectDefaultEdition(seq) {
  const child = family.currentChild
  const saved = child?.textbooks?.[subjectName.value]
  if (saved && availableIds.value.has(saved)) {
    editionId.value = saved
  } else {
    editionId.value = [...availableIds.value][0] || editions.value[0]?.id || ''
  }
  await loadBooks(seq)
}

async function loadBooks(seq) {
  booksLoading.value = true
  try {
    const units = []
    if (!editionId.value) {
      groups.value = []
      return
    }

    const books = await api.getTextbooks(subject.value, grade.value, term.value)
    if (seq !== reqSeq) return
    const book = books.items.find((t) => t.edition.id === editionId.value)
    if (!book) {
      textbookId.value = ''
      groups.value = []
      return
    }

    textbookId.value = book.id
    const [unitList, lessonList] = await Promise.all([
      api.getUnits(book.id),
      api.getLessons(book.id),
    ])
    if (seq !== reqSeq) return
    for (const unit of unitList.items) {
      units.push({
        ...unit,
        lessons: lessonList.items.filter((l) => l.unitId === unit.id),
      })
    }
    groups.value = units
    selectedIds.value = []
  } catch (err) {
    if (seq === reqSeq) {
      groups.value = []
      uni.showToast({ title: err.message || '内容没拉到，请再试一次', icon: 'none' })
    }
  } finally {
    if (seq === reqSeq) booksLoading.value = false
  }
}

async function setGrade(g) {
  if (grade.value === g) return
  grade.value = g
  await refreshForSelection()
}

async function setTerm(t) {
  if (term.value === t) return
  term.value = t
  await refreshForSelection()
}

async function refreshForSelection() {
  const seq = ++reqSeq
  step.value = 1
  selectedIds.value = []
  booksLoading.value = true
  try {
    await loadEditions(seq)
    if (seq !== reqSeq) return
    await selectDefaultEdition(seq)
  } catch (err) {
    if (seq === reqSeq) {
      uni.showToast({ title: err.message || '网络不太好，请再试一次', icon: 'none' })
    }
  } finally {
    if (seq === reqSeq) booksLoading.value = false
  }
}

async function setEdition(edition) {
  if (!availableIds.value.has(edition.id)) {
    uni.showToast({ title: '这个版本的内容还没录入', icon: 'none' })
    return
  }
  editionId.value = edition.id
  selectedIds.value = []
  await loadBooks(++reqSeq)
}

function isSelected(id) {
  return selectedIds.value.includes(id)
}

function toggleLesson(lesson) {
  if (isSelected(lesson.id)) {
    selectedIds.value = selectedIds.value.filter((id) => id !== lesson.id)
  } else {
    selectedIds.value = [...selectedIds.value, lesson.id]
  }
}

function toggleUnit(unit) {
  const ids = unit.lessons.map((l) => l.id)
  const allIn = ids.every((id) => isSelected(id))
  if (allIn) {
    selectedIds.value = selectedIds.value.filter((id) => !ids.includes(id))
  } else {
    selectedIds.value = [...new Set([...selectedIds.value, ...ids])]
  }
}

function toStep2() {
  if (!textbookId.value) {
    uni.showToast({ title: '这个版本的内容还没录入', icon: 'none' })
    return
  }
  step.value = 2
}

function openMode() {
  if (!selectedIds.value.length) {
    uni.showToast({ title: '先选课次', icon: 'none' })
    return
  }
  sheetVisible.value = true
}

async function fetchAllWords(lessonId) {
  const list = []
  let page = 1
  for (;;) {
    const data = await api.getWords(lessonId, page, 100)
    list.push(...data.items)
    if (data.items.length < 100) break
    page += 1
  }
  return list.map((w) => ({ ...w, subject: subject.value, lessonId }))
}

async function start() {
  if (busy.value) return
  busy.value = true
  preparing.value = true
  try {
    const child = family.currentChild
    if (!child) throw new Error('先把孩子加进来')

    const lessonIds = [...selectedIds.value]
    // 多课次并行拉词，少等一会儿
    const lists = await Promise.all(lessonIds.map(fetchAllWords))
    const pool = lists.flat()
    if (!pool.length) {
      uni.showToast({ title: '这部分内容还没录入', icon: 'none' })
      return
    }

    const config = {
      childId: child.id,
      subject: subject.value,
      textbookId: textbookId.value,
      lessonIds,
      mode: mode.value,
      count: count.value,
    }

    if (reviewMode.value) {
      reviewStore.reset()
      reviewStore.setNewWords(pool, child.id)
      sheetVisible.value = false
      uni.redirectTo({ url: '/pages/review/card' })
      return
    }

    dictation.setRun(config, pool, pickWords(pool, count.value))
    sheetVisible.value = false
    uni.navigateTo({ url: '/pages/dictation/run' })
  } catch (err) {
    uni.showToast({ title: err.message || '网络不太好，请再试一次', icon: 'none' })
  } finally {
    busy.value = false
    preparing.value = false
  }
}
</script>

<style lang="scss" scoped>
.range {
  padding-top: 0;
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}
.body {
  flex: 1;
  padding-top: 20rpx;
  padding-bottom: 120rpx;
}
.steps {
  display: flex;
  gap: 8rpx;
}
.steps i {
  flex: 1;
  height: 8rpx;
  border-radius: 4rpx;
  background: var(--c-line);
}
.steps i.on {
  background: var(--c-blue);
}
.steplabel {
  display: block;
  font-size: 23rpx;
  color: var(--c-sub);
  margin: 16rpx 0 20rpx;
}
.ctx {
  display: inline-block;
  font-size: 22rpx;
  color: var(--c-blue);
  background: var(--c-blue-soft);
  border-radius: 999rpx;
  padding: 2rpx 18rpx;
  margin: -8rpx 0 16rpx;
}
.glabel {
  display: block;
  font-size: 23rpx;
  color: var(--c-sub);
  margin: 0 0 12rpx 6rpx;
}
.glabel.two {
  margin-top: 24rpx;
}
.grades {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 14rpx;
}
.grades view {
  height: 76rpx;
  border: 1rpx solid var(--c-line);
  border-radius: 16rpx;
  background: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 27rpx;
}
.grades view.on {
  border-color: var(--c-blue);
  background: var(--c-blue-soft);
  color: var(--c-blue);
  font-weight: 700;
}
.seg {
  display: flex;
  background: #f0f3f9;
  border-radius: 16rpx;
  padding: 6rpx;
  gap: 6rpx;
}
.seg view {
  flex: 1;
  text-align: center;
  padding: 12rpx 0;
  font-size: 27rpx;
  color: var(--c-sub);
  border-radius: 12rpx;
}
.seg view.on {
  background: #fff;
  color: var(--c-blue);
  font-weight: 700;
}
.radio {
  width: 34rpx;
  height: 34rpx;
  border-radius: 50%;
  border: 1rpx solid #c2cadb;
  flex: none;
  margin-right: 16rpx;
}
.radio.on {
  border: 10rpx solid var(--c-blue);
}
.unit {
  background: #fff;
  border: 1rpx solid var(--c-line);
  border-radius: 22rpx;
  margin-bottom: 20rpx;
  overflow: hidden;
}
.uh {
  display: flex;
  align-items: center;
  padding: 20rpx 24rpx;
  background: #fbfcff;
  border-bottom: 1rpx solid var(--c-line);
  font-size: 27rpx;
  font-weight: 700;
}
.uh .all {
  margin-left: auto;
  font-size: 23rpx;
  color: var(--c-blue);
  font-weight: 600;
}
.lesson {
  display: flex;
  align-items: center;
  gap: 18rpx;
  padding: 20rpx 24rpx;
  border-bottom: 1rpx solid #f1f4fa;
  font-size: 27rpx;
}
.lesson:last-child {
  border-bottom: 0;
}
.lesson .c {
  width: 34rpx;
  height: 34rpx;
  border: 1rpx solid #c2cadb;
  border-radius: 8rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 22rpx;
  color: transparent;
  flex: none;
}
.lesson .c.on {
  background: var(--c-blue);
  border-color: var(--c-blue);
  color: #fff;
}
.lesson .n {
  margin-left: auto;
  font-size: 23rpx;
  color: var(--c-muted);
}
.sum {
  position: fixed;
  left: 32rpx;
  right: 32rpx;
  bottom: 32rpx;
  background: #fff;
  border: 1rpx solid var(--c-line);
  border-radius: 24rpx;
  box-shadow: 0 16rpx 40rpx rgba(31, 42, 68, 0.12);
  padding: 18rpx 22rpx;
  display: flex;
  align-items: center;
  gap: 16rpx;
}
.sum .txt {
  font-size: 24rpx;
  color: var(--c-sub);
}
.sum .txt .b {
  color: var(--c-ink);
  font-size: 28rpx;
  font-weight: 700;
}
.sum .go {
  margin-left: auto;
  width: 190rpx;
  height: 68rpx;
  font-size: 27rpx;
  border-radius: 16rpx;
}
.emptybox {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 120rpx 0;
}
.emptybox.small {
  padding: 40rpx 0 24rpx;
}
.emptybox .eb {
  font-size: 30rpx;
  font-weight: 700;
}
.center {
  text-align: center;
  margin-top: 12rpx;
}
.footbar {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  padding: 20rpx 32rpx 32rpx;
  background: #fff;
  border-top: 1rpx solid var(--c-line);
}
.opt {
  display: flex;
  align-items: center;
  padding: 24rpx;
  border: 1rpx solid var(--c-line);
  border-radius: 18rpx;
  margin-bottom: 14rpx;
  font-size: 28rpx;
}
.opt.on {
  border-color: var(--c-blue);
  background: var(--c-blue-soft);
}
.opt .v {
  margin-left: auto;
  font-size: 23rpx;
  color: var(--c-sub);
}
.chips {
  display: flex;
  gap: 14rpx;
  margin-bottom: 24rpx;
}
.chips view {
  flex: 1;
  text-align: center;
  padding: 16rpx 0;
  border: 1rpx solid var(--c-line);
  border-radius: 16rpx;
  font-size: 26rpx;
  background: #fff;
}
.chips view.on {
  border-color: var(--c-blue);
  background: var(--c-blue-soft);
  color: var(--c-blue);
  font-weight: 700;
}
.btn-green {
  background: var(--c-green);
  color: #fff;
}
</style>
