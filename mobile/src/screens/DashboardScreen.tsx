import React, { useState, useEffect, useMemo, useCallback } from 'react'
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  Alert
} from 'react-native'
import { useFocusEffect } from '@react-navigation/native'
import { RADIUS, SPACING, ThemeColors } from '../constants/theme'
import { useTheme } from '../context/ThemeContext'
import { Header } from '../components/Header'
import { studentApi } from '../api/student.api'
import {
  TrendingUp,
  Clock,
  Award,
  CheckCircle2,
  Sparkles,
  Target,
  Play,
  Wand2
} from 'lucide-react-native'

const DIFFICULTIES = [
  { key: 'all', label: 'Mọi mức' },
  { key: 'nhan_biet', label: 'Nhận biết' },
  { key: 'thong_hieu', label: 'Thông hiểu' },
  { key: 'van_dung', label: 'Vận dụng' },
  { key: 'van_dung_cao', label: 'VD cao' }
]

export const DashboardScreen = ({ navigation }: any) => {
  const { colors } = useTheme()
  const styles = useMemo(() => createStyles(colors), [colors])

  const [dashboard, setDashboard] = useState<any>(null)
  const [practiceOpts, setPracticeOpts] = useState<any>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  // Custom Topic & Difficulty Practice Builder
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('all')
  const [selectedTopic, setSelectedTopic] = useState<string>('all')
  const [selectedDiff, setSelectedDiff] = useState<string>('all')
  const [selectedCount, setSelectedCount] = useState<number>(5)
  const [isGenerating, setIsGenerating] = useState(false)

  // AI Study Roadmap
  const [roadmap, setRoadmap] = useState<any>(null)
  const [isLoadingRoadmap, setIsLoadingRoadmap] = useState(false)

  const loadAll = async () => {
    try {
      const [dRes, pRes] = await Promise.all([
        studentApi.getDashboard().catch(() => null),
        studentApi.getPracticeOptions().catch(() => null)
      ])
      if (dRes?.data) setDashboard(dRes.data)
      if (pRes?.data) setPracticeOpts(pRes.data)
    } finally {
      setIsLoading(false)
      setRefreshing(false)
    }
  }

  useFocusEffect(
    useCallback(() => {
      loadAll()
    }, [])
  )

  const handleStartPractice = async (overrides?: { subject_id?: string; topic?: string; difficulty?: string; count?: number }) => {
    setIsGenerating(true)
    try {
      const res = await studentApi.generatePractice({
        subject_id: overrides?.subject_id ?? selectedSubjectId,
        topic: overrides?.topic ?? selectedTopic,
        difficulty: overrides?.difficulty ?? selectedDiff,
        count: overrides?.count ?? selectedCount
      })
      if (res?.success && res?.data?.questions?.length > 0) {
        navigation.navigate('ExamRoom', {
          examData: {
            ...res.data,
            is_custom_practice: true,
            code: 'LUYEN_TAP'
          }
        })
      } else {
        Alert.alert('Thông báo', res?.message || 'Không tìm thấy câu hỏi phù hợp')
      }
    } catch (err: any) {
      Alert.alert('Thông báo', err?.response?.data?.message || 'Không tìm thấy câu hỏi khớp bộ lọc')
    } finally {
      setIsGenerating(false)
    }
  }

  const handleGenerateRoadmap = async () => {
    setIsLoadingRoadmap(true)
    try {
      const res = await studentApi.getStudyRoadmap()
      if (res?.data) setRoadmap(res.data)
    } catch (err: any) {
      Alert.alert('Lỗi', err?.response?.data?.message || 'Không thể tải lộ trình ôn tập AI')
    } finally {
      setIsLoadingRoadmap(false)
    }
  }

  const ov = dashboard?.overview || {}
  const subjects: any[] = practiceOpts?.subjects || []
  const topics: any[] = (practiceOpts?.topics || []).filter(
    (t: any) => selectedSubjectId === 'all' || String(t.subject_id) === selectedSubjectId
  )
  const maxAvailableMobileQ = topics
    .filter((t: any) => selectedTopic === 'all' || t.topic === selectedTopic)
    .reduce((sum: number, t: any) => sum + (selectedDiff === 'all' ? Number(t.total || 0) : Number(t[selectedDiff] || 0)), 0)
  const mobileCountOptions = Array.from(
    new Set(
      [5, 10, 15, 20]
        .filter((n) => n <= maxAvailableMobileQ)
        .concat(maxAvailableMobileQ > 0 ? [maxAvailableMobileQ] : [])
    )
  ).sort((a, b) => a - b)
  const effectiveMobileCount =
    maxAvailableMobileQ === 0
      ? 0
      : mobileCountOptions.includes(selectedCount)
      ? selectedCount
      : mobileCountOptions[mobileCountOptions.length - 1]

  return (
    <View style={styles.container}>
      <Header subtitle="DASHBOARD HỌC TẬP CÁ NHÂN & AI" />

      {isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.scrollBody}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true)
                loadAll()
              }}
              tintColor={colors.primary}
            />
          }
        >
          {/* 4 KPI Cards */}
          <View style={styles.kpiGrid}>
            <View style={styles.kpiCard}>
              <View style={styles.kpiTop}>
                <Text style={styles.kpiLabel}>ĐIỂM TB</Text>
                <TrendingUp size={15} color={colors.primary} />
              </View>
              <Text style={[styles.kpiValue, { color: colors.primary }]}>
                {ov.average_score ?? 0}<Text style={styles.kpiUnit}>/10</Text>
              </Text>
              <Text style={styles.kpiSub}>Cao nhất: {ov.highest_score ?? 0}đ</Text>
            </View>

            <View style={styles.kpiCard}>
              <View style={styles.kpiTop}>
                <Text style={styles.kpiLabel}>HOÀN THÀNH</Text>
                <CheckCircle2 size={15} color={colors.success} />
              </View>
              <Text style={[styles.kpiValue, { color: colors.success }]}>
                {ov.completed_exams ?? 0}
              </Text>
              <Text style={styles.kpiSub}>Đúng {ov.accuracy_rate ?? 0}%</Text>
            </View>

            <View style={styles.kpiCard}>
              <View style={styles.kpiTop}>
                <Text style={styles.kpiLabel}>THỜI GIAN TB</Text>
                <Clock size={15} color={colors.warning} />
              </View>
              <Text style={[styles.kpiValue, { color: colors.warning, fontSize: 19 }]}>
                {ov.avg_duration_seconds
                  ? `${Math.floor(ov.avg_duration_seconds / 60)}p ${ov.avg_duration_seconds % 60}s`
                  : '—'}
              </Text>
              <Text style={styles.kpiSub}>{ov.avg_seconds_per_question || 0}s / câu</Text>
            </View>

            <View style={styles.kpiCard}>
              <View style={styles.kpiTop}>
                <Text style={styles.kpiLabel}>HUY HIỆU</Text>
                <Award size={15} color="#38bdf8" />
              </View>
              <Text style={[styles.kpiValue, { color: '#38bdf8' }]}>
                {ov.unlocked_badges_count ?? 0}<Text style={styles.kpiUnit}>/6</Text>
              </Text>
              <Text style={styles.kpiSub}>Thành tích cá nhân</Text>
            </View>
          </View>

          {/* AI Study Roadmap Section */}
          <View style={styles.aiCard}>
            <View style={styles.sectionHeader}>
              <Wand2 size={17} color={colors.primary} />
              <Text style={styles.sectionTitle}>AI Lộ trình ôn tập & Lỗ hổng</Text>
            </View>
            <Text style={styles.sectionDesc}>
              AI phân tích lịch sử câu sai và đề xuất các bước luyện tập phù hợp nhất cho bạn.
            </Text>

            <TouchableOpacity
              style={styles.aiBtn}
              onPress={handleGenerateRoadmap}
              disabled={isLoadingRoadmap}
              activeOpacity={0.85}
            >
              {isLoadingRoadmap ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <>
                  <Sparkles size={15} color="#fff" />
                  <Text style={styles.aiBtnText}>
                    {roadmap ? 'Phân tích lại lộ trình AI' : 'Tạo lộ trình ôn tập bằng AI'}
                  </Text>
                </>
              )}
            </TouchableOpacity>

            {roadmap && (
              <View style={{ marginTop: 12, gap: 10 }}>
                <Text style={styles.roadmapSummary}>{roadmap.summary}</Text>
                {(roadmap.roadmap_steps || []).map((st: any, idx: number) => (
                  <View key={idx} style={styles.stepBox}>
                    <View style={styles.stepTop}>
                      <Text style={styles.stepTag}>BƯỚC {st.step || idx + 1}</Text>
                      <Text style={styles.stepCount}>{st.recommended_questions || 5} câu</Text>
                    </View>
                    <Text style={styles.stepTitle}>{st.title}</Text>
                    <Text style={styles.stepGoal}>{st.goal}</Text>
                    <TouchableOpacity
                      style={styles.stepActionBtn}
                      onPress={() => {
                        if (st.action_type === 'recovery') {
                          navigation.navigate('Recovery')
                        } else {
                          handleStartPractice({
                            topic: st.topic || 'all',
                            difficulty: st.difficulty || 'all',
                            count: Number(st.recommended_questions) || 5
                          })
                        }
                      }}
                    >
                      <Play size={13} color={colors.primary} />
                      <Text style={styles.stepActionText}>Luyện bước này ngay</Text>
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            )}
          </View>

          {/* Score Trend Chart + Weak Topics (Đồng nhất 100% với Web Dashboard) */}
          <View style={styles.card}>
            <Text style={[styles.sectionTitle, { marginBottom: 10 }]}>📊 Biểu đồ tiến độ điểm số gần đây</Text>
            {(dashboard?.score_trend || []).length === 0 ? (
              <Text style={{ fontSize: 12, color: colors.textMuted, textAlign: 'center', paddingVertical: 14 }}>
                Hoàn thành bài kiểm tra đầu tiên để xem biểu đồ tiến độ điểm!
              </Text>
            ) : (
              <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: 120, gap: 8, paddingTop: 14 }}>
                {(dashboard.score_trend || []).map((pt: any, idx: number) => {
                  const sc = Number(pt.score || 0)
                  const barPct = Math.max(10, Math.min(100, (sc / 10) * 100))
                  const barColor = sc >= 8 ? colors.success : sc >= 5 ? colors.primary : colors.danger
                  return (
                    <View key={pt.attempt_id || idx} style={{ flex: 1, alignItems: 'center', height: '100%', justifyContent: 'flex-end', gap: 4 }}>
                      <Text style={{ fontSize: 10, fontWeight: '800', color: barColor }}>{sc}</Text>
                      <View
                        style={{
                          width: '75%',
                          maxWidth: 28,
                          height: `${barPct}%` as any,
                          backgroundColor: barColor,
                          borderTopLeftRadius: 6,
                          borderTopRightRadius: 6
                        }}
                      />
                      <Text style={{ fontSize: 9.5, color: colors.textMuted }}>#{idx + 1}</Text>
                    </View>
                  )
                })}
              </View>
            )}
          </View>

          <View style={styles.card}>
            <Text style={[styles.sectionTitle, { marginBottom: 8 }]}>🎯 Kiến thức cần cải thiện</Text>
            {(dashboard?.weak_topics || []).length === 0 ? (
              <Text style={{ fontSize: 12, color: colors.success, fontWeight: '600' }}>
                🎉 Hiện chưa phát hiện lỗ hổng kiến thức nghiêm trọng nào!
              </Text>
            ) : (
              <View style={{ gap: 8 }}>
                {dashboard.weak_topics.slice(0, 4).map((wt: any) => (
                  <View
                    key={wt.topic}
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: 10,
                      borderRadius: RADIUS.md,
                      backgroundColor: colors.subtleBg,
                      borderWidth: 1,
                      borderColor: colors.cardBorder,
                      gap: 8
                    }}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 13, fontWeight: '700', color: colors.text }}>{wt.topic}</Text>
                      <Text style={{ fontSize: 11, color: colors.textMuted }}>
                        Đúng {wt.correct}/{wt.total} câu ({wt.accuracy}%)
                      </Text>
                    </View>
                    <TouchableOpacity
                      onPress={() => handleStartPractice({ topic: wt.topic, difficulty: 'all', count: 5 })}
                      style={{
                        paddingHorizontal: 11,
                        paddingVertical: 6,
                        borderRadius: RADIUS.sm,
                        borderWidth: 1,
                        borderColor: 'rgba(49,213,160,0.4)',
                        backgroundColor: 'rgba(49,213,160,0.12)'
                      }}
                    >
                      <Text style={{ fontSize: 11.5, fontWeight: '800', color: colors.success }}>Ôn ngay</Text>
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            )}
          </View>

          {/* Topic & Difficulty Self-Practice */}
          <View style={styles.card}>
            <View style={styles.sectionHeader}>
              <Target size={17} color={colors.success} />
              <Text style={styles.sectionTitle}>Luyện tập theo Chủ đề & Mức độ</Text>
            </View>

            {subjects.length > 0 && (
              <>
                <Text style={styles.subLabel}>Chọn môn học:</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingBottom: 6 }}>
                  <TouchableOpacity
                    style={[styles.chip, selectedSubjectId === 'all' && styles.chipActive]}
                    onPress={() => {
                      setSelectedSubjectId('all')
                      setSelectedTopic('all')
                    }}
                  >
                    <Text style={[styles.chipText, selectedSubjectId === 'all' && styles.chipTextActive]}>
                      Tất cả môn
                    </Text>
                  </TouchableOpacity>
                  {subjects.map((s: any) => (
                    <TouchableOpacity
                      key={s.id}
                      style={[styles.chip, selectedSubjectId === String(s.id) && styles.chipActive]}
                      onPress={() => {
                        setSelectedSubjectId(String(s.id))
                        setSelectedTopic('all')
                      }}
                    >
                      <Text style={[styles.chipText, selectedSubjectId === String(s.id) && styles.chipTextActive]}>
                        {s.name}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </>
            )}

            <Text style={styles.subLabel}>Chọn chủ đề:</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingBottom: 8 }}>
              <TouchableOpacity
                style={[styles.chip, selectedTopic === 'all' && styles.chipActive]}
                onPress={() => setSelectedTopic('all')}
              >
                <Text style={[styles.chipText, selectedTopic === 'all' && styles.chipTextActive]}>
                  Tất cả ({practiceOpts?.total_questions ?? 0})
                </Text>
              </TouchableOpacity>
              {topics.map((t: any, idx: number) => (
                <TouchableOpacity
                  key={`${t.topic}_${idx}`}
                  style={[styles.chip, selectedTopic === t.topic && styles.chipActive]}
                  onPress={() => setSelectedTopic(t.topic)}
                >
                  <Text style={[styles.chipText, selectedTopic === t.topic && styles.chipTextActive]}>
                    {t.topic} ({t.total})
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <Text style={styles.subLabel}>Chọn mức độ khó:</Text>
            <View style={styles.chipWrap}>
              {DIFFICULTIES.map((d) => (
                <TouchableOpacity
                  key={d.key}
                  style={[styles.chip, selectedDiff === d.key && styles.chipActive]}
                  onPress={() => setSelectedDiff(d.key)}
                >
                  <Text style={[styles.chipText, selectedDiff === d.key && styles.chipTextActive]}>
                    {d.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.subLabel}>Số lượng câu hỏi (tối đa {maxAvailableMobileQ} câu):</Text>
            <View style={styles.chipWrap}>
              {mobileCountOptions.length === 0 ? (
                <Text style={{ color: colors.textMuted, fontSize: 12 }}>Không có câu hỏi phù hợp</Text>
              ) : (
                mobileCountOptions.map((n) => (
                  <TouchableOpacity
                    key={n}
                    style={[styles.chip, effectiveMobileCount === n && styles.chipActive]}
                    onPress={() => setSelectedCount(n)}
                  >
                    <Text style={[styles.chipText, effectiveMobileCount === n && styles.chipTextActive]}>
                      {n} câu
                    </Text>
                  </TouchableOpacity>
                ))
              )}
            </View>

            <TouchableOpacity
              style={[styles.practiceBtn, (isGenerating || maxAvailableMobileQ === 0) && { opacity: 0.5 }]}
              onPress={() => handleStartPractice({ count: effectiveMobileCount })}
              disabled={isGenerating || maxAvailableMobileQ === 0}
            >
              {isGenerating ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <>
                  <Play size={15} color="#fff" />
                  <Text style={styles.practiceBtnText}>
                    {maxAvailableMobileQ === 0
                      ? 'Không có câu hỏi phù hợp'
                      : `Bắt đầu luyện tập (${effectiveMobileCount} câu)`}
                  </Text>
                </>
              )}
            </TouchableOpacity>
          </View>

          {/* Teacher Notes */}
          {(dashboard?.recent_teacher_notes || []).length > 0 && (
            <View style={styles.card}>
              <Text style={[styles.sectionTitle, { color: colors.warning, marginBottom: 8 }]}>
                📝 Nhận xét mới nhất từ Giáo viên
              </Text>
              {dashboard.recent_teacher_notes.slice(0, 3).map((n: any, i: number) => (
                <View key={i} style={styles.noteBox}>
                  <Text style={styles.noteTitle}>{n.exam_title} ({n.score}đ)</Text>
                  <Text style={styles.noteText}>{n.teacher_note}</Text>
                </View>
              ))}
            </View>
          )}

          {/* Achievements */}
          <View style={styles.card}>
            <Text style={[styles.sectionTitle, { marginBottom: 10 }]}>🏆 Huy hiệu thành tích cá nhân</Text>
            <View style={{ gap: 8 }}>
              {(dashboard?.achievements || []).map((b: any) => (
                <View
                  key={b.id}
                  style={[
                    styles.badgeRow,
                    b.unlocked && { borderColor: 'rgba(49,213,160,0.45)', backgroundColor: 'rgba(49,213,160,0.08)' }
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.badgeTitle, b.unlocked && { color: colors.success }]}>{b.title}</Text>
                    <Text style={styles.badgeDesc}>{b.desc}</Text>
                  </View>
                  <Text style={[styles.badgeStatus, b.unlocked && { color: colors.success }]}>
                    {b.unlocked ? '✓ Đạt' : `${b.progress}/${b.target}`}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        </ScrollView>
      )}
    </View>
  )
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.bg },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    scrollBody: { padding: SPACING.lg, paddingBottom: 90, gap: SPACING.md },
    kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    kpiCard: {
      width: '48%',
      backgroundColor: colors.panelSolid,
      borderRadius: RADIUS.lg,
      padding: SPACING.md,
      borderWidth: 1,
      borderColor: colors.cardBorder
    },
    kpiTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
    kpiLabel: { color: colors.textMuted, fontSize: 10, fontWeight: '700' },
    kpiValue: { fontSize: 22, fontWeight: '800' },
    kpiUnit: { fontSize: 12, color: colors.textMuted, fontWeight: '600' },
    kpiSub: { color: colors.textMuted, fontSize: 11, marginTop: 3 },
    aiCard: {
      backgroundColor: colors.panelSolid,
      borderRadius: RADIUS.lg,
      padding: SPACING.md,
      borderWidth: 1,
      borderColor: 'rgba(139,124,246,0.4)'
    },
    card: {
      backgroundColor: colors.panelSolid,
      borderRadius: RADIUS.lg,
      padding: SPACING.md,
      borderWidth: 1,
      borderColor: colors.cardBorder
    },
    sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
    sectionTitle: { color: colors.text, fontSize: 15, fontWeight: '800' },
    sectionDesc: { color: colors.textMuted, fontSize: 12, lineHeight: 18, marginBottom: 12 },
    aiBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      backgroundColor: colors.primary,
      borderRadius: RADIUS.md,
      paddingVertical: 11
    },
    aiBtnText: { color: '#fff', fontSize: 13, fontWeight: '700' },
    roadmapSummary: {
      color: colors.text,
      fontSize: 12.5,
      lineHeight: 19,
      backgroundColor: colors.subtleBg,
      padding: 10,
      borderRadius: RADIUS.md
    },
    stepBox: {
      backgroundColor: colors.subtleBg,
      borderRadius: RADIUS.md,
      padding: 12,
      borderWidth: 1,
      borderColor: colors.cardBorder,
      gap: 4
    },
    stepTop: { flexDirection: 'row', justifyContent: 'space-between' },
    stepTag: { color: colors.success, fontSize: 10, fontWeight: '800' },
    stepCount: { color: colors.primary, fontSize: 11, fontWeight: '700' },
    stepTitle: { color: colors.text, fontSize: 13.5, fontWeight: '700' },
    stepGoal: { color: colors.textMuted, fontSize: 12, lineHeight: 17 },
    stepActionBtn: {
      marginTop: 6,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 7,
      borderRadius: RADIUS.sm,
      borderWidth: 1,
      borderColor: 'rgba(139,124,246,0.4)'
    },
    stepActionText: { color: colors.primary, fontSize: 12, fontWeight: '700' },
    subLabel: { color: colors.textMuted, fontSize: 11, fontWeight: '700', marginTop: 8, marginBottom: 6 },
    chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 4 },
    chip: {
      paddingHorizontal: 11,
      paddingVertical: 6,
      borderRadius: RADIUS.full,
      backgroundColor: colors.subtleBg,
      borderWidth: 1,
      borderColor: colors.cardBorder
    },
    chipActive: {
      backgroundColor: 'rgba(139,124,246,0.2)',
      borderColor: colors.primary
    },
    chipText: { color: colors.textMuted, fontSize: 11.5, fontWeight: '600' },
    chipTextActive: { color: colors.primary, fontWeight: '700' },
    practiceBtn: {
      marginTop: 12,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      backgroundColor: colors.success,
      borderRadius: RADIUS.md,
      paddingVertical: 11
    },
    practiceBtnText: { color: '#fff', fontSize: 13.5, fontWeight: '800' },
    noteBox: {
      padding: 10,
      borderRadius: RADIUS.md,
      backgroundColor: 'rgba(245,173,82,0.1)',
      borderWidth: 1,
      borderColor: 'rgba(245,173,82,0.3)',
      marginBottom: 6
    },
    noteTitle: { color: colors.warning, fontSize: 12, fontWeight: '700', marginBottom: 2 },
    noteText: { color: colors.text, fontSize: 12, lineHeight: 17 },
    badgeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      padding: 10,
      borderRadius: RADIUS.md,
      backgroundColor: colors.subtleBg,
      borderWidth: 1,
      borderColor: colors.cardBorder
    },
    badgeTitle: { color: colors.text, fontSize: 13, fontWeight: '700' },
    badgeDesc: { color: colors.textMuted, fontSize: 11, marginTop: 2 },
    badgeStatus: { color: colors.textMuted, fontSize: 11, fontWeight: '700' }
  })
