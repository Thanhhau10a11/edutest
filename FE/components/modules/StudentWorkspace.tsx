'use client'

import { useState, useEffect, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Sparkles,
  GraduationCap,
  Clock3,
  Check,
  ArrowRight,
  Trophy,
  Zap,
  Coins,
  Star,
  BookOpen,
  Calendar,
  AlertCircle,
  HelpCircle,
  FileText,
  History,
  RotateCcw,
  CheckCircle2,
  XCircle,
  Image as ImageIcon,
  Shuffle,
  Megaphone,
  AlertTriangle,
  Bell,
  ShieldAlert,
  X,
  Lock,
  KeyRound,
  Laptop,
  Smartphone,
  BrainCircuit,
  ShieldCheck,
  ArrowLeft,
  LogOut,
  ChevronUp,
  ChevronDown,
  ChevronRight,
  PanelTopClose,
  PanelTopOpen,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  MoreHorizontal,
  Flag,
  LayoutDashboard,
  Target,
  Award,
  TrendingUp,
  Wand2
} from 'lucide-react'
import { api, getDeviceId, getDeviceName } from '@/lib/api'
import { useAuth } from '@/lib/auth-context'
import { ThemeToggle } from '@/components/ThemeToggle'
import { BackgroundMusicToggle } from '@/components/BackgroundMusicToggle'
import { cleanMathText } from '@/lib/math-format'
import { getSocket, joinStudentChannel, emitStudentCheatWarning, TeacherBroadcastPayload } from '@/lib/socket'

interface ExamCardItem {
  exam_id: number
  code: string
  title: string
  description: string
  duration_minutes: number
  total_questions: number
  teacher?: { full_name: string }
  is_open: boolean
  requires_pin?: boolean
  student_attempt?: {
    status: 'not_started' | 'in_progress' | 'completed'
    total_score: number | null
    correct_answers_count: number | null
    earned_coins: number
    earned_points: number
  }
}

export default function StudentWorkspace({ onBack }: { onBack: () => void }) {
  const router = useRouter()
  const { user, refreshUserData, logout } = useAuth()
  const [activeTab, setActiveTab] = useState<'dashboard' | 'exams' | 'practice' | 'testing' | 'recovery' | 'history' | 'wallet'>('dashboard')
  const [availableExams, setAvailableExams] = useState<ExamCardItem[]>([])
  const [isLoadingExams, setIsLoadingExams] = useState(false)

  // Student Personal Dashboard State
  const [dashboardData, setDashboardData] = useState<any>(null)
  const [isLoadingDashboard, setIsLoadingDashboard] = useState(false)

  // Topic & Difficulty Custom Practice State
  const [practiceOptions, setPracticeOptions] = useState<any>(null)
  const [practiceSubjectId, setPracticeSubjectId] = useState<string>('all')
  const [practiceTopic, setPracticeTopic] = useState<string>('all')
  const [practiceDifficulty, setPracticeDifficulty] = useState<string>('all')
  const [practiceCount, setPracticeCount] = useState<number>(5)
  const [isCustomPracticeSession, setIsCustomPracticeSession] = useState(false)
  const [isGeneratingPractice, setIsGeneratingPractice] = useState(false)

  // AI Study Roadmap & 3-Mode AI Explain State
  const [aiRoadmap, setAiRoadmap] = useState<any>(null)
  const [isLoadingRoadmap, setIsLoadingRoadmap] = useState(false)
  const [aiExplanations, setAiExplanations] = useState<Record<number, { loading?: boolean; mode?: string; modeLabel?: string; text?: string }>>({})

  // Test Taking State
  const [currentExam, setCurrentExam] = useState<any>(null)
  const [questions, setQuestions] = useState<any[]>([])
  const [currentQIndex, setCurrentQIndex] = useState(0)
  const [answers, setAnswers] = useState<Record<number, number>>({})
  const [tfAnswers, setTfAnswers] = useState<Record<number, Record<number, boolean>>>({})
  const [shortAnswers, setShortAnswers] = useState<Record<number, string>>({})
  const [flaggedQuestions, setFlaggedQuestions] = useState<Record<number, boolean>>({})
  const [remainingSeconds, setRemainingSeconds] = useState(900)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submissionResult, setSubmissionResult] = useState<any>(null)
  const [showReviewSolutions, setShowReviewSolutions] = useState(false)

  const isQuestionAnswered = (q: any) => {
    if (!q) return false
    const qType = q.question_type || 'single_choice'
    if (qType === 'short_answer') {
      return Boolean((shortAnswers[q.id] || '').trim())
    }
    if (qType === 'true_false') {
      return Object.keys(tfAnswers[q.id] || {}).length > 0
    }
    return answers[q.id] !== undefined
  }

  const answeredQuestionsCount = useMemo(
    () => questions.filter((q) => isQuestionAnswered(q)).length,
    [questions, answers, tfAnswers, shortAnswers]
  )

  // PIN & Single-Device Anti-Proxy Lock State
  const [pinModalExam, setPinModalExam] = useState<ExamCardItem | null>(null)
  const [enteredPin, setEnteredPin] = useState('')
  const [pinError, setPinError] = useState<string | null>(null)
  const [deviceLockAlert, setDeviceLockAlert] = useState<string | null>(null)
  const [isStartingExam, setIsStartingExam] = useState(false)

  // Smart Knowledge Recovery (Mistake Bank) State
  const [recoveryData, setRecoveryData] = useState<any>({
    summary: { total_mistakes_found: 0, pending_recovery_count: 0, recovered_count: 0, sessions_completed: 0 },
    questions: []
  })
  const [isLoadingRecovery, setIsLoadingRecovery] = useState(false)
  const [isRecoverySession, setIsRecoverySession] = useState(false)
  const [recoveryFilter, setRecoveryFilter] = useState<'all' | 'pending' | 'recovered'>('all')

  // Wallet and History State
  const [historyList, setHistoryList] = useState<any[]>([])
  const [walletData, setWalletData] = useState<any>({ balance: { wallet_coins: 80, reward_points: 40 }, transactions: [] })
  const [selectedHistoryAttempt, setSelectedHistoryAttempt] = useState<any | null>(null)
  const [isLoadingHistoryDetail, setIsLoadingHistoryDetail] = useState(false)

  const handleOpenHistoryDetail = async (attemptId: number) => {
    setIsLoadingHistoryDetail(true)
    try {
      const res = await api.student.getAttemptResult(attemptId)
      if (res?.data) {
        setSelectedHistoryAttempt(res.data)
      }
    } catch (err: any) {
      alert(err.message || 'Không thể tải chi tiết bài làm này')
    } finally {
      setIsLoadingHistoryDetail(false)
    }
  }

  // Live Teacher-Student Broadcast & Anti-Cheat State
  const [broadcasts, setBroadcasts] = useState<TeacherBroadcastPayload[]>([])
  const [activeBroadcastAlert, setActiveBroadcastAlert] = useState<TeacherBroadcastPayload | null>(null)
  const [showBroadcastDrawer, setShowBroadcastDrawer] = useState(false)
  const [unreadBroadcastCount, setUnreadBroadcastCount] = useState(0)
  const [tabSwitchWarnings, setTabSwitchWarnings] = useState(0)

  // Collapsible Student Sidebar & Exam Header State (persist in localStorage)
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false)
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false)
  const [isHeaderCollapsed, setIsHeaderCollapsed] = useState(false)

  useEffect(() => {
    if (typeof window === 'undefined') return
    if (localStorage.getItem('edutest_student_sidebar_collapsed') === 'true') {
      setIsSidebarCollapsed(true)
    }
    if (localStorage.getItem('edutest_student_header_collapsed') === 'true') {
      setIsHeaderCollapsed(true)
    }
  }, [])

  const toggleSidebarCollapsed = () => {
    setIsSidebarCollapsed((prev) => {
      const next = !prev
      if (typeof window !== 'undefined') {
        localStorage.setItem('edutest_student_sidebar_collapsed', String(next))
      }
      return next
    })
  }

  const toggleHeaderCollapsed = () => {
    setIsHeaderCollapsed((prev) => {
      const next = !prev
      if (typeof window !== 'undefined') {
        localStorage.setItem('edutest_student_header_collapsed', String(next))
      }
      return next
    })
  }

  const studentTabLabel =
    activeTab === 'dashboard'
      ? 'Tổng quan học tập'
      : activeTab === 'exams'
      ? 'Đề thi & Luyện tập'
      : activeTab === 'practice'
      ? 'Luyện tập chủ đề'
      : activeTab === 'recovery'
      ? 'Phục hồi kiến thức'
      : activeTab === 'history'
      ? 'Lịch sử làm bài'
      : activeTab === 'wallet'
      ? 'Ví thưởng & Xu'
      : 'Phòng thi trực tuyến'

  const fetchDashboard = async () => {
    setIsLoadingDashboard(true)
    try {
      const res = await api.student.getDashboard()
      if (res.data) setDashboardData(res.data)
    } catch {}
    finally {
      setIsLoadingDashboard(false)
    }
  }

  const fetchPracticeOptions = async () => {
    try {
      const res = await api.student.getPracticeOptions()
      if (res.data) setPracticeOptions(res.data)
    } catch {}
  }

  const handleGenerateAiRoadmap = async () => {
    setIsLoadingRoadmap(true)
    try {
      const res = await api.chat.getStudyRoadmap()
      if (res.data) setAiRoadmap(res.data)
    } catch (err: any) {
      alert(err.message || 'Không thể tạo lộ trình ôn tập AI lúc này')
    } finally {
      setIsLoadingRoadmap(false)
    }
  }

  const handleExplainQuestionWithAI = async (resItem: any, mode: 'short' | 'detailed' | 'step_by_step') => {
    const qId = Number(resItem.question_id)
    setAiExplanations((prev) => ({
      ...prev,
      [qId]: { ...prev[qId], loading: true, mode }
    }))
    try {
      const qType = resItem.question_type || 'single_choice'
      let correctOptionStr = ''
      let selectedOptionStr = ''

      if (qType === 'short_answer') {
        correctOptionStr = resItem.correct_answer_text || ''
        selectedOptionStr = resItem.answer_text || 'Bỏ trống'
      } else if (qType === 'true_false') {
        const bd = resItem.tf_breakdown || []
        correctOptionStr = bd
          .map((s: any) => `${s.option_key}) ${(s.expected ?? s.correct_choice) ? 'Đúng' : 'Sai'}`)
          .join('; ')
        selectedOptionStr = bd
          .map((s: any) => {
            const sel = s.selected !== undefined ? s.selected : s.student_choice
            return `${s.option_key}) ${sel === true ? 'Đúng' : sel === false ? 'Sai' : 'Bỏ trống'}`
          })
          .join('; ')
      } else {
        const rightOpt = (resItem.options || []).find((o: any) => o.id === resItem.correct_option_id)
        const chosenOpt = (resItem.options || []).find((o: any) => o.id === resItem.selected_option_id)
        correctOptionStr = rightOpt ? `${rightOpt.option_key}. ${rightOpt.content}` : ''
        selectedOptionStr = chosenOpt ? `${chosenOpt.option_key}. ${chosenOpt.content}` : ''
      }

      const resp = await api.chat.explainQuestion({
        question_content: resItem.content,
        options: resItem.options || [],
        correct_option: correctOptionStr,
        selected_option: selectedOptionStr,
        existing_explanation: resItem.explanation || '',
        mode
      })
      setAiExplanations((prev) => ({
        ...prev,
        [qId]: {
          loading: false,
          mode,
          modeLabel: resp.data?.mode_label || mode,
          text: resp.data?.explanation || 'Không có lời giải.'
        }
      }))
    } catch (err: any) {
      setAiExplanations((prev) => ({
        ...prev,
        [qId]: { loading: false, mode, text: err.message || 'Lỗi kết nối AI' }
      }))
    }
  }

  const handleStartCustomPractice = async (overrides?: { subject_id?: string; topic?: string; difficulty?: string; count?: number }) => {
    setIsGeneratingPractice(true)
    try {
      const res = await api.student.generatePractice({
        subject_id: overrides?.subject_id ?? practiceSubjectId,
        topic: overrides?.topic ?? practiceTopic,
        difficulty: overrides?.difficulty ?? practiceDifficulty,
        count: overrides?.count ?? practiceCount
      })
      if (res.data?.questions?.length > 0) {
        setIsRecoverySession(false)
        setIsCustomPracticeSession(true)
        setFlaggedQuestions({})
        setCurrentExam({
          id: 88888,
          code: 'LUYEN_TAP_CHU_DE',
          title: res.data.title || 'Luyện tập theo chủ đề',
          duration_minutes: res.data.duration_minutes || 15,
          total_questions: res.data.total_questions,
          variant_code: 'MĐ-LUYỆN TẬP'
        })
        setQuestions(res.data.questions)
        setAnswers({})
        setTfAnswers({})
        setShortAnswers({})
        setCurrentQIndex(0)
        setRemainingSeconds((res.data.duration_minutes || 15) * 60)
        window.history.pushState({ mode: 'testing' }, '')
        setActiveTab('testing')
      }
    } catch (err: any) {
      alert(err.message || 'Không tìm thấy câu hỏi phù hợp để tạo bài luyện tập')
    } finally {
      setIsGeneratingPractice(false)
    }
  }

  useEffect(() => {
    fetchDashboard()
    fetchPracticeOptions()
  }, [])

  const studentInitials = (user?.full_name || 'HS')
    .trim()
    .split(/\s+/)
    .slice(-2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('') || 'HS'

  // Client-side fallback shuffle helper (in case backend did not already shuffle)
  const ensureShuffledQuestions = (rawQuestions: any[], seedValue: number) => {
    let t = (seedValue || Date.now()) >>> 0
    const rng = () => {
      t += 0x6D2B79F5
      let r = Math.imul(t ^ (t >>> 15), t | 1)
      r ^= r + Math.imul(r ^ (r >>> 7), r | 61)
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296
    }
    const shuffleArr = <T,>(arr: T[]): T[] => {
      const copy = [...arr]
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1))
        ;[copy[i], copy[j]] = [copy[j], copy[i]]
      }
      return copy
    }
    const labels = ['A', 'B', 'C', 'D', 'E', 'F']
    const qShuffled = shuffleArr(rawQuestions)
    return qShuffled.map((q: any, idx: number) => {
      const qType = q.question_type || 'single_choice'
      if (qType === 'short_answer') {
        return {
          ...q,
          question_type: qType,
          display_order: idx + 1,
          options: []
        }
      }
      if (qType === 'true_false') {
        const tfKeys = ['a', 'b', 'c', 'd']
        const tfOpts = [...(q.options || [])]
          .sort((a: any, b: any) => String(a.option_key || '').localeCompare(String(b.option_key || '')))
          .map((opt: any, oIdx: number) => ({
            ...opt,
            original_option_key: opt.original_option_key || opt.option_key,
            option_key: (opt.option_key || tfKeys[oIdx] || String.fromCharCode(97 + oIdx)).toLowerCase()
          }))
        return {
          ...q,
          question_type: qType,
          display_order: idx + 1,
          options: tfOpts
        }
      }
      const opts = shuffleArr(q.options || []).map((opt: any, oIdx: number) => ({
        ...opt,
        original_option_key: opt.original_option_key || opt.option_key,
        option_key: labels[oIdx] || String.fromCharCode(65 + oIdx)
      }))
      return {
        ...q,
        question_type: qType,
        display_order: idx + 1,
        options: opts
      }
    })
  }

  // 1. Fetch available exams for student (strictly real database)
  const fetchAvailableExams = async () => {
    setIsLoadingExams(true)
    try {
      const res = await api.student.getAvailableExams()
      if (res.data && Array.isArray(res.data)) {
        setAvailableExams(res.data)
      } else {
        setAvailableExams([])
      }
    } catch (err: any) {
      console.warn('API error when fetching exams:', err)
      setAvailableExams([])
    } finally {
      setIsLoadingExams(false)
    }
  }

  // 2. Fetch Wallet, History & Knowledge Recovery (Mistake Bank)
  const fetchWalletAndHistory = async () => {
    try {
      const [walletRes, historyRes] = await Promise.all([
        api.student.getWallet().catch(() => null),
        api.student.getHistory().catch(() => null)
      ])
      if (walletRes?.data) setWalletData(walletRes.data)
      if (historyRes?.data) setHistoryList(historyRes.data)
    } catch (err) {
      console.debug('Failed to fetch wallet/history:', err)
    }
  }

  const fetchRecoveryQuestions = async () => {
    setIsLoadingRecovery(true)
    try {
      const res = await api.student.getRecoveryQuestions()
      if (res?.data) {
        setRecoveryData(res.data)
      }
    } catch (err) {
      console.debug('Failed to fetch recovery questions:', err)
    } finally {
      setIsLoadingRecovery(false)
    }
  }

  useEffect(() => {
    fetchAvailableExams()
    fetchWalletAndHistory()
    fetchRecoveryQuestions()
  }, [])

  // 3. Connect to Live Teacher-Student Broadcast Channel via Socket.IO
  useEffect(() => {
    const studentId = user?.id || 1
    const classId = (user as any)?.class_id || 1

    // Load recent broadcasts from API
    api.monitor.getBroadcasts({ classId, studentId })
      .then((res) => {
        if (Array.isArray(res?.data)) {
          setBroadcasts(res.data)
        }
      })
      .catch(() => {})

    joinStudentChannel(
      classId,
      studentId,
      currentExam?.id,
      user?.full_name || 'Học sinh'
    )

    const socket = getSocket()
    const handleTeacherBroadcast = (payload: TeacherBroadcastPayload) => {
      if (payload.studentId && studentId && Number(payload.studentId) !== Number(studentId)) {
        return
      }
      setBroadcasts((prev) => {
        if (payload.id && prev.some((b) => b.id === payload.id)) return prev
        return [payload, ...prev].slice(0, 30)
      })
      setActiveBroadcastAlert(payload)
      setUnreadBroadcastCount((prev) => prev + 1)
    }

    socket.on('teacher_broadcast', handleTeacherBroadcast)
    return () => {
      socket.off('teacher_broadcast', handleTeacherBroadcast)
    }
  }, [user?.id, currentExam?.id])

  // 4. Anti-Cheat Tab Switch Detection during Testing
  useEffect(() => {
    if (activeTab !== 'testing' || !currentExam) return

    const handleVisibilityChange = () => {
      if (document.hidden) {
        setTabSwitchWarnings((prev) => {
          const nextCount = prev + 1
          emitStudentCheatWarning({
            examId: currentExam?.id || 1,
            classId: (user as any)?.class_id || 1,
            student_id: user?.id,
            student_code: user?.code || 'HS',
            full_name: user?.full_name || 'Học sinh',
            reason: `Rời màn hình / chuyển tab lần thứ ${nextCount} khi đang làm đề ${currentExam?.code || ''}`,
            warningCount: nextCount
          })
          setActiveBroadcastAlert({
            id: `anti_cheat_${Date.now()}`,
            title: 'Cảnh báo Giám sát Phòng thi',
            message: `Hệ thống phát hiện bạn vừa rời khỏi màn hình làm bài (Lần ${nextCount}). Hành vi này đã được gửi tự động tới màn hình giám sát của Giáo viên!`,
            level: 'urgent',
            senderName: 'Hệ thống Giám sát Phòng thi',
            studentId: user?.id || null,
            timestamp: new Date().toISOString()
          })
          return nextCount
        })
      }
    }

    document.addEventListener('visibilitychange', handleVisibilityChange)
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange)
  }, [activeTab, currentExam, user])

  // Handle Browser Back Button (Prevent navigating to /login)
  useEffect(() => {
    const handlePopState = () => {
      if (activeTab === 'testing') {
        if (confirm('Bạn có muốn tạm thời thoát màn hình làm bài? Thời gian làm bài vẫn tiếp tục đếm ngược.')) {
          setActiveTab('exams')
        } else {
          window.history.pushState({ mode: 'testing' }, '')
        }
      } else if (activeTab !== 'exams') {
        setActiveTab('exams')
      }
    }

    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [activeTab])

  // Countdown timer when in testing mode
  useEffect(() => {
    if (activeTab !== 'testing' || !remainingSeconds) return
    const timer = setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          clearInterval(timer)
          handleSubmitExam()
          return 0
        }
        return prev - 1
      })
    }, 1000)
    return () => clearInterval(timer)
  }, [activeTab, remainingSeconds])

  // Request Start Exam -> Opens PIN Modal if exam requires PIN (unless PIN was already entered on this device)
  const handleRequestStartExam = (examItem: ExamCardItem) => {
    setPinError(null)
    setDeviceLockAlert(null)
    const cachedPin =
      typeof window !== 'undefined' ? sessionStorage.getItem(`edutest_pin_${examItem.exam_id}`) : null

    if (examItem.requires_pin !== false && !cachedPin) {
      setPinModalExam(examItem)
      setEnteredPin('')
      return
    }

    handleStartExam(examItem.exam_id, cachedPin || undefined, examItem)
  }

  // Start Exam (Strict Anti-Cheat, PIN Verification, Single-Device Lock & Randomized Questions + A-B-C-D)
  const handleStartExam = async (examId: number, pinCode?: string, examMeta?: ExamCardItem) => {
    setIsStartingExam(true)
    setPinError(null)
    setDeviceLockAlert(null)
    try {
      const res = await api.student.startExam(examId, {
        pin: pinCode,
        deviceId: getDeviceId(),
        deviceName: getDeviceName()
      })
      if (res.data?.exam) {
        if (pinCode && typeof window !== 'undefined') {
          sessionStorage.setItem(`edutest_pin_${examId}`, pinCode)
        }
        setPinModalExam(null)
        setIsRecoverySession(false)

        const exam = res.data.exam
        const attempt = res.data.attempt

        // Anti-cheat Real Timer Calculation:
        const totalDurationSec = (exam.duration_minutes || 15) * 60
        if (attempt?.started_at) {
          const startedAtMs = new Date(attempt.started_at).getTime()
          const elapsedSec = Math.max(0, Math.floor((Date.now() - startedAtMs) / 1000))
          const remainingSec = Math.max(0, totalDurationSec - elapsedSec)
          if (remainingSec <= 0) {
            alert('Thời gian làm bài cho lượt thi này đã hết! Bạn không thể tiếp tục làm bài.')
            await fetchAvailableExams()
            return
          }
          setRemainingSeconds(remainingSec)
        } else {
          setRemainingSeconds(totalDurationSec)
        }

        // Restore cached answers from localStorage
        const cacheKey = `edutest_answers_${exam.id}`
        try {
          const saved = localStorage.getItem(cacheKey)
          setAnswers(saved ? JSON.parse(saved) : {})
          const savedTf = localStorage.getItem(`edutest_tf_${exam.id}`)
          setTfAnswers(savedTf ? JSON.parse(savedTf) : {})
          const savedShort = localStorage.getItem(`edutest_short_${exam.id}`)
          setShortAnswers(savedShort ? JSON.parse(savedShort) : {})
        } catch {
          setAnswers({})
          setTfAnswers({})
          setShortAnswers({})
        }

        // Ensure questions & options A-B-C-D are shuffled per student
        const rawQuestions = exam.questions || []
        const seedVal = Number(attempt?.id || 1) * 131071 + Number(user?.id || 7) * 8191 + Number(exam.id || 1) * 524287
        const finalQuestions = exam.is_shuffled
          ? rawQuestions
          : ensureShuffledQuestions(rawQuestions, seedVal)

        const variantCode = exam.variant_code || `MĐ-${String(((seedVal % 900) + 100)).padStart(3, '0')}`
        setCurrentExam({ ...exam, is_shuffled: true, variant_code: variantCode })
        setQuestions(finalQuestions)
        setCurrentQIndex(0)
        setTabSwitchWarnings(0)
        window.history.pushState({ mode: 'testing' }, '')
        setActiveTab('testing')
        return
      }
    } catch (err: any) {
      if (err.code === 'INVALID_EXAM_PIN') {
        if (typeof window !== 'undefined') {
          sessionStorage.removeItem(`edutest_pin_${examId}`)
        }
        const targetExam =
          examMeta ||
          pinModalExam ||
          availableExams.find((e) => e.exam_id === examId) || {
            exam_id: examId,
            code: 'DE_THI',
            title: 'Đề kiểm tra trực tuyến',
            description: '',
            duration_minutes: 15,
            total_questions: 5,
            is_open: true,
            requires_pin: true
          }
        setPinModalExam(targetExam)
        setPinError(err.message || 'Mã PIN ca thi không chính xác! Vui lòng nhập mã PIN 6 số từ Giáo viên.')
        return
      }

      if (err.code === 'DEVICE_LOCKED' || err.status === 423) {
        setPinModalExam(null)
        setDeviceLockAlert(
          err.message ||
            'Tài khoản của bạn đang làm bài trên một thiết bị khác! Hệ thống giới hạn 1 tài khoản chỉ được thi trên 1 thiết bị duy nhất để chống làm hộ bài.'
        )
        return
      }

      alert(err.message || 'Không thể bắt đầu làm bài. Đề thi này hiện đang tắt hoặc chưa được giao cho lớp bạn.')
      await fetchAvailableExams()
    } finally {
      setIsStartingExam(false)
    }
  }

  // Start Smart Knowledge Recovery Practice (from historical wrong questions)
  const handleStartRecoveryPractice = (onlyUnrecovered: boolean = true) => {
    const allMistakes = recoveryData?.questions || []
    let pool = onlyUnrecovered ? allMistakes.filter((q: any) => !q.is_recovered) : allMistakes
    if (pool.length === 0) {
      pool = allMistakes
    }
    if (pool.length === 0) {
      alert('Hiện tại bạn chưa có câu hỏi làm sai nào cần phục hồi kiến thức!')
      return
    }

    const seedVal = Date.now()
    const normalized = pool.map((m: any) => ({
      id: m.question_id || m.id,
      question_type: m.question_type || 'single_choice',
      content: m.content,
      image_url: m.image_url,
      points: Number((10 / pool.length).toFixed(2)),
      explanation: m.explanation,
      explanation_image_url: m.explanation_image_url,
      options: m.options || m.raw_options || []
    }))

    const shuffledRecoveryQuestions = ensureShuffledQuestions(normalized, seedVal)

    setIsRecoverySession(true)
    setIsCustomPracticeSession(false)
    setFlaggedQuestions({})
    setCurrentExam({
      id: 99999,
      code: 'PHUC_HOI_KIEN_THUC',
      title: `Luyện tập Phục hồi Kiến thức (${shuffledRecoveryQuestions.length} câu từng làm sai)`,
      duration_minutes: Math.max(10, shuffledRecoveryQuestions.length * 2),
      total_questions: shuffledRecoveryQuestions.length,
      is_shuffled: true,
      variant_code: 'MĐ-PHỤC HỒI'
    })
    setQuestions(shuffledRecoveryQuestions)
    setAnswers({})
    setTfAnswers({})
    setShortAnswers({})
    setCurrentQIndex(0)
    setRemainingSeconds(Math.max(10, shuffledRecoveryQuestions.length * 2) * 60)
    window.history.pushState({ mode: 'testing' }, '')
    setActiveTab('testing')
  }

  // Submit Exam or Knowledge Recovery Practice (Strictly Real Grading — preserves student's shuffled question & option order)
  const handleSubmitExam = async () => {
    if (!currentExam) return
    setIsSubmitting(true)

    // Send all questions in the student's shuffled display order so backend grades & returns in the same order
    const formattedAnswers = questions.map((q: any) => {
      const qType = q.question_type || 'single_choice'
      if (qType === 'short_answer') {
        return {
          question_id: Number(q.id),
          selected_option_id: null,
          answer_text: (shortAnswers[q.id] || '').trim() || null
        }
      }
      if (qType === 'true_false') {
        const qTf = tfAnswers[q.id] || {}
        const hasAny = Object.keys(qTf).length > 0
        return {
          question_id: Number(q.id),
          selected_option_id: null,
          answer_text: hasAny ? JSON.stringify(qTf) : null,
          tf_answers: qTf
        }
      }
      return {
        question_id: Number(q.id),
        selected_option_id: answers[q.id] ?? null
      }
    })

    try {
      const res = isRecoverySession
        ? await api.student.submitRecoveryPractice({ answers: formattedAnswers })
        : isCustomPracticeSession
        ? await api.student.submitPractice({ title: currentExam.title, answers: formattedAnswers })
        : await api.student.submitExam(currentExam.id, { answers: formattedAnswers })

      if (res.data) {
        // Align options in questions_result with the student's shuffled A-B-C-D option order (only for single_choice)
        const studentQMap = new Map<number, any>()
        questions.forEach((q: any) => studentQMap.set(Number(q.id), q))

        const alignedQuestionsResult = (res.data.questions_result || []).map((qRes: any) => {
          const qType = qRes.question_type || 'single_choice'
          if (qType !== 'single_choice') {
            return qRes
          }
          const localQ = studentQMap.get(Number(qRes.question_id))
          if (!localQ || !Array.isArray(localQ.options)) return qRes
          const serverOptMap = new Map<number, any>()
          ;(qRes.options || []).forEach((o: any) => serverOptMap.set(Number(o.id), o))
          const mergedOptions = localQ.options.map((localOpt: any) => {
            const sOpt = serverOptMap.get(Number(localOpt.id)) || {}
            return {
              ...sOpt,
              ...localOpt,
              option_key: localOpt.option_key // Keep student's shuffled A, B, C, D label
            }
          })
          return {
            ...qRes,
            options: mergedOptions
          }
        })

        setSubmissionResult({
          ...res.data,
          questions_result: alignedQuestionsResult
        })
        // Clear cached answers
        localStorage.removeItem(`edutest_answers_${currentExam.id}`)
        localStorage.removeItem(`edutest_tf_${currentExam.id}`)
        localStorage.removeItem(`edutest_short_${currentExam.id}`)
        await refreshUserData()
        await fetchAvailableExams()
        await fetchWalletAndHistory()
        await fetchRecoveryQuestions()
        return
      }
    } catch (err: any) {
      alert('Lỗi nộp bài: ' + (err.message || 'Vui lòng kiểm tra lại kết nối'))
    } finally {
      setIsSubmitting(false)
    }
  }

  const formatTimer = (secs: number) => {
    const m = Math.floor(secs / 60).toString().padStart(2, '0')
    const s = (secs % 60).toString().padStart(2, '0')
    return `${m}:${s}`
  }

  // Current Question
  const activeQ = questions[currentQIndex]

  return (
    <main className={activeTab === 'testing' ? 'exam-shell' : 'app-shell'}>
      {/* Vertical Collapsible Sidebar (shown outside full-screen exam testing mode) */}
      {activeTab !== 'testing' && (
        <>
          {isMobileSidebarOpen && (
            <div
              className="sidebar-mobile-backdrop"
              onClick={() => setIsMobileSidebarOpen(false)}
            />
          )}

          <aside className={`sidebar ${isSidebarCollapsed ? 'collapsed' : ''} ${isMobileSidebarOpen ? 'mobile-open' : ''}`}>
            <div className="sidebar-brand-row">
              <div className="brand">
                <div className="brand-mark"><Sparkles size={17} /></div>
                {!isSidebarCollapsed && <span>Edu<span className="brand-accent">Test</span></span>}
              </div>
              <button
                type="button"
                className="sidebar-collapse-btn desktop-only"
                onClick={toggleSidebarCollapsed}
                title={isSidebarCollapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
                aria-label={isSidebarCollapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
              >
                {isSidebarCollapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
              </button>
              <button
                type="button"
                className="sidebar-collapse-btn mobile-only"
                onClick={() => setIsMobileSidebarOpen(false)}
                title="Đóng menu"
                aria-label="Đóng menu"
              >
                <X size={16} />
              </button>
            </div>

            <div className="workspace" title={`${user?.full_name || 'Học sinh'} · Mã: ${user?.code || 'HS001'}`}>
              <div className="workspace-avatar">{studentInitials}</div>
              {!isSidebarCollapsed && (
                <>
                  <div>
                    <strong>{user?.full_name || 'Học sinh EduTest'}</strong>
                    <span>Mã: {user?.code || 'HS001'} · Học sinh</span>
                  </div>
                  <ChevronDown size={15} />
                </>
              )}
            </div>

            <nav className="side-nav" aria-label="Điều hướng học sinh">
              <span className="nav-caption">{isSidebarCollapsed ? '' : 'HỌC TẬP'}</span>

              <button
                type="button"
                onClick={() => {
                  setActiveTab('dashboard')
                  fetchDashboard()
                  setIsMobileSidebarOpen(false)
                }}
                className={`nav-item ${activeTab === 'dashboard' ? 'active' : ''}`}
                title={isSidebarCollapsed ? 'Tổng quan học tập' : undefined}
              >
                <LayoutDashboard size={17} className="nav-item-icon" />
                {!isSidebarCollapsed && <span className="nav-item-label">Tổng quan học tập</span>}
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTab('exams')
                  fetchAvailableExams()
                  setIsMobileSidebarOpen(false)
                }}
                className={`nav-item ${activeTab === 'exams' ? 'active' : ''}`}
                title={isSidebarCollapsed ? 'Đề thi & Luyện tập' : undefined}
              >
                <BookOpen size={17} className="nav-item-icon" />
                {!isSidebarCollapsed && <span className="nav-item-label">Đề thi & Luyện tập</span>}
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTab('practice')
                  fetchPracticeOptions()
                  setIsMobileSidebarOpen(false)
                }}
                className={`nav-item ${activeTab === 'practice' ? 'active' : ''}`}
                title={isSidebarCollapsed ? 'Luyện tập chủ đề' : undefined}
              >
                <Target size={17} className="nav-item-icon" />
                {!isSidebarCollapsed && <span className="nav-item-label">Luyện tập chủ đề</span>}
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTab('recovery')
                  fetchRecoveryQuestions()
                  setIsMobileSidebarOpen(false)
                }}
                className={`nav-item ${activeTab === 'recovery' ? 'active' : ''}`}
                title={isSidebarCollapsed ? 'Phục hồi kiến thức' : undefined}
              >
                <BrainCircuit size={17} className="nav-item-icon" />
                {!isSidebarCollapsed && <span className="nav-item-label">Phục hồi kiến thức</span>}
                {(recoveryData?.summary?.pending_recovery_count ?? 0) > 0 && (
                  isSidebarCollapsed ? (
                    <b className="live-mini" />
                  ) : (
                    <span
                      style={{
                        marginLeft: 'auto',
                        padding: '1px 6px',
                        borderRadius: 99,
                        fontSize: 10,
                        fontWeight: 800,
                        background: '#ef5f70',
                        color: '#fff',
                        whiteSpace: 'nowrap'
                      }}
                    >
                      {recoveryData.summary.pending_recovery_count} câu sai
                    </span>
                  )
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTab('history')
                  fetchWalletAndHistory()
                  refreshUserData()
                  setIsMobileSidebarOpen(false)
                }}
                className={`nav-item ${activeTab === 'history' ? 'active' : ''}`}
                title={isSidebarCollapsed ? 'Lịch sử làm bài' : undefined}
              >
                <History size={17} className="nav-item-icon" />
                {!isSidebarCollapsed && <span className="nav-item-label">Lịch sử làm bài</span>}
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTab('wallet')
                  fetchWalletAndHistory()
                  refreshUserData()
                  setIsMobileSidebarOpen(false)
                }}
                className={`nav-item ${activeTab === 'wallet' ? 'active' : ''}`}
                title={isSidebarCollapsed ? 'Ví thưởng & Xu' : undefined}
              >
                <Coins size={17} className="nav-item-icon" />
                {!isSidebarCollapsed && <span className="nav-item-label">Ví thưởng & Xu</span>}
              </button>

              <span className="nav-caption space-top">{isSidebarCollapsed ? '' : 'TIỆN ÍCH'}</span>

              <button
                type="button"
                className="nav-item"
                onClick={() => {
                  setShowBroadcastDrawer((prev) => !prev)
                  setUnreadBroadcastCount(0)
                  setIsMobileSidebarOpen(false)
                }}
                title={isSidebarCollapsed ? 'Thông báo từ Giáo viên' : undefined}
              >
                <Bell size={17} className="nav-item-icon" />
                {!isSidebarCollapsed && <span className="nav-item-label">Thông báo GV</span>}
                {unreadBroadcastCount > 0 && (
                  isSidebarCollapsed ? (
                    <b className="live-mini" style={{ background: '#f5ad52', boxShadow: '0 0 8px #f5ad52' }} />
                  ) : (
                    <span
                      style={{
                        marginLeft: 'auto',
                        padding: '1px 6px',
                        borderRadius: 99,
                        fontSize: 10,
                        fontWeight: 800,
                        background: '#f5ad52',
                        color: '#0b0f1b'
                      }}
                    >
                      {unreadBroadcastCount}
                    </span>
                  )
                )}
              </button>

              <button
                type="button"
                className="nav-item"
                onClick={() => {
                  setIsMobileSidebarOpen(false)
                  if (typeof window !== 'undefined') {
                    window.dispatchEvent(new CustomEvent('edutest:open-chatbox'))
                  }
                }}
                style={{ color: 'var(--violet)', fontWeight: 600 }}
                title={isSidebarCollapsed ? 'Trợ lý AI Chatbox' : undefined}
              >
                <Sparkles size={17} className="nav-item-icon" />
                {!isSidebarCollapsed && <span className="nav-item-label">Trợ lý AI Chatbox</span>}
                <b className="live-mini" style={{ background: '#34d399', boxShadow: '0 0 8px #34d399' }} />
              </button>
            </nav>

            <div className="sidebar-bottom">
              {onBack && (
                <button
                  type="button"
                  className="nav-item"
                  onClick={onBack}
                  title={isSidebarCollapsed ? 'Quay lại' : undefined}
                >
                  <ArrowLeft size={17} className="nav-item-icon" />
                  {!isSidebarCollapsed && <span className="nav-item-label">Quay lại</span>}
                </button>
              )}

              <button
                type="button"
                className="nav-item"
                onClick={() => { logout(); router.push('/login') }}
                title={isSidebarCollapsed ? 'Đăng xuất' : undefined}
              >
                <LogOut size={17} className="nav-item-icon" />
                {!isSidebarCollapsed && <span className="nav-item-label">Đăng xuất</span>}
              </button>

              <div className="profile" title={`${user?.full_name || 'Học sinh'} (${user?.code || 'HS001'})`}>
                <div className="profile-avatar" style={{ background: '#1e3a4c', display: 'grid', placeItems: 'center', color: '#31d5a0', fontSize: 11, fontWeight: 700 }}>
                  {studentInitials}
                </div>
                {!isSidebarCollapsed && (
                  <>
                    <div>
                      <strong>{user?.full_name || 'Học sinh'}</strong>
                      <span>{user?.code || 'HS001'}</span>
                    </div>
                    <MoreHorizontal size={17} />
                  </>
                )}
              </div>
            </div>
          </aside>
        </>
      )}

      <section className="main-content">
        {/* Floating Re-open Pill when Exam Header is Collapsed (in testing mode) */}
        {activeTab === 'testing' && isHeaderCollapsed && (
          <div className="student-header-expand-bar">
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                fontSize: 12,
                fontWeight: 700,
                color: remainingSeconds < 180 ? '#ef5f70' : '#f7bd69',
                paddingRight: 8,
                borderRight: '1px solid var(--line)'
              }}
            >
              <Clock3 size={14} />
              {formatTimer(remainingSeconds)}
            </span>
            <span
              style={{
                fontSize: 11.5,
                fontWeight: 700,
                color: '#a78bfa',
                paddingRight: 8,
                borderRight: '1px solid var(--line)'
              }}
            >
              {answeredQuestionsCount}/{questions.length} câu
            </span>
            {unreadBroadcastCount > 0 && (
              <span
                style={{
                  padding: '1px 7px',
                  borderRadius: 99,
                  fontSize: 10.5,
                  fontWeight: 800,
                  background: '#ef5f70',
                  color: '#fff'
                }}
              >
                {unreadBroadcastCount} thông báo
              </span>
            )}
            <button
              type="button"
              onClick={toggleHeaderCollapsed}
              className="student-header-expand-btn"
              title="Mở thanh phòng thi"
              aria-label="Mở thanh phòng thi"
            >
              <PanelTopOpen size={14} />
              <span>Mở thanh thi</span>
              <ChevronDown size={14} />
            </button>
          </div>
        )}

        {/* Topbar */}
        {activeTab === 'testing' ? (
          <header className={`exam-topbar ${isHeaderCollapsed ? 'collapsed' : ''}`}>
            <div className="brand">
              <div className="brand-mark"><Sparkles size={17} /></div>
              <span>Edu<span className="brand-accent">Test</span></span>
            </div>

            <div className="exam-title">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <strong>{currentExam?.title || 'Phòng thi trực tuyến'}</strong>
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    padding: '3px 9px',
                    borderRadius: 99,
                    background: 'rgba(49,213,160,0.14)',
                    border: '1px solid rgba(49,213,160,0.35)',
                    color: '#31d5a0',
                    fontSize: 11,
                    fontWeight: 700
                  }}
                  title="Thứ tự câu hỏi và vị trí đáp án A-B-C-D đã được đảo ngẫu nhiên riêng cho bạn"
                >
                  <Shuffle size={12} />
                  {currentExam?.variant_code || 'MĐ-Ngẫu nhiên'} · Đảo câu & A-B-C-D
                </span>
              </div>
              <span>Học sinh: {user?.full_name || 'Nguyễn Văn An'} · {user?.code || 'HS001'}</span>
            </div>

            <div className="exam-tools">
              <BackgroundMusicToggle compact />
              <ThemeToggle compact />
              <button
                type="button"
                onClick={() => {
                  setShowBroadcastDrawer((prev) => !prev)
                  setUnreadBroadcastCount(0)
                }}
                style={{
                  position: 'relative',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '8px 12px',
                  borderRadius: 10,
                  background: unreadBroadcastCount > 0 ? 'rgba(245,173,82,0.18)' : 'rgba(255,255,255,0.04)',
                  border: `1px solid ${unreadBroadcastCount > 0 ? 'rgba(245,173,82,0.5)' : 'var(--line)'}`,
                  color: unreadBroadcastCount > 0 ? '#f5ad52' : '#c4b5fd',
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
                title="Kênh phát thông báo & cảnh báo tức thì từ Giáo viên"
              >
                <Megaphone size={15} />
                <span>Thông báo GV</span>
                {broadcasts.length > 0 && (
                  <span
                    style={{
                      padding: '1px 6px',
                      borderRadius: 99,
                      fontSize: 10,
                      fontWeight: 800,
                      background: unreadBroadcastCount > 0 ? '#ef5f70' : 'rgba(139,124,246,0.25)',
                      color: '#fff'
                    }}
                  >
                    {unreadBroadcastCount > 0 ? `${unreadBroadcastCount} mới` : broadcasts.length}
                  </span>
                )}
              </button>

              <div className="exam-progress">
                <span>TIẾN ĐỘ</span>
                <strong>{answeredQuestionsCount} / {questions.length}</strong>
              </div>

              <div className="countdown" style={{ borderColor: remainingSeconds < 180 ? 'rgba(239,95,112,0.5)' : undefined, color: remainingSeconds < 180 ? '#ef5f70' : undefined }}>
                <Clock3 size={16} />
                <strong>{formatTimer(remainingSeconds)}</strong>
                <span>CÒN LẠI</span>
              </div>

              <button
                className="exam-exit"
                onClick={() => {
                  if (confirm('Bạn có muốn tạm thời thoát màn hình làm bài? Lưu ý: Thời gian làm bài vẫn tiếp tục đếm ngược.')) {
                    setActiveTab('exams')
                  }
                }}
              >
                Thoát
              </button>

              <button
                type="button"
                className="student-header-collapse-btn"
                onClick={toggleHeaderCollapsed}
                title="Thu gọn thanh phòng thi cho gọn màn hình"
                aria-label="Thu gọn thanh phòng thi"
              >
                <ChevronUp size={16} />
              </button>
            </div>
          </header>
        ) : (
          <header className="topbar">
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <button
                type="button"
                className="topbar-sidebar-toggle mobile-only"
                onClick={() => setIsMobileSidebarOpen((prev) => !prev)}
                title="Mở menu điều hướng"
                aria-label="Mở menu điều hướng"
              >
                <Menu size={17} />
              </button>
              <div className="breadcrumb">
                <span>Học sinh</span>
                <ChevronRight size={14} />
                <strong>{studentTabLabel}</strong>
              </div>
            </div>

            <div className="top-actions">
              <BackgroundMusicToggle />
              <ThemeToggle />

              {/* Live Teacher Broadcast Bell */}
              <button
                type="button"
                className="student-action-btn"
                onClick={() => {
                  setShowBroadcastDrawer((prev) => !prev)
                  setUnreadBroadcastCount(0)
                }}
                style={{
                  position: 'relative',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '6px 11px',
                  borderRadius: 9,
                  background: unreadBroadcastCount > 0 ? 'rgba(245,173,82,0.16)' : 'rgba(255,255,255,0.035)',
                  border: `1px solid ${unreadBroadcastCount > 0 ? 'rgba(245,173,82,0.45)' : 'var(--line)'}`,
                  color: unreadBroadcastCount > 0 ? '#f5ad52' : '#d0d5e2',
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  flexShrink: 0
                }}
                title="Kênh thông báo & cảnh báo trực tiếp từ Giáo viên"
              >
                <Bell size={15} />
                <span className="student-btn-label">Thông báo</span>
                {broadcasts.length > 0 && (
                  <span
                    style={{
                      padding: '1px 6px',
                      borderRadius: 99,
                      fontSize: 10,
                      fontWeight: 700,
                      background: unreadBroadcastCount > 0 ? '#ef5f70' : 'rgba(139,124,246,0.25)',
                      color: '#fff',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    {unreadBroadcastCount > 0 ? unreadBroadcastCount : broadcasts.length}
                  </span>
                )}
              </button>

              {/* Student Wallet Widget */}
              <div
                className="student-wallet-widget"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  background: 'rgba(255,255,255,0.035)',
                  border: '1px solid var(--line)',
                  borderRadius: 9,
                  padding: '6px 11px',
                  whiteSpace: 'nowrap',
                  flexShrink: 0
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 5, color: '#f5ad52', fontWeight: 700, fontSize: 12 }}>
                  <Coins size={14} />
                  <span>{user?.wallet_coins ?? walletData.balance?.wallet_coins ?? 0} xu</span>
                </div>
                <span className="wallet-divider" style={{ color: 'var(--line)', opacity: 0.6 }}>|</span>
                <div className="wallet-points-part" style={{ display: 'flex', alignItems: 'center', gap: 5, color: '#8b7cf6', fontWeight: 700, fontSize: 12 }}>
                  <Star size={14} />
                  <span>{user?.reward_points ?? walletData.balance?.reward_points ?? 0}đ</span>
                </div>
              </div>

              <div
                className="student-role-badge"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  padding: '5px 10px',
                  borderRadius: 8,
                  background: 'rgba(49,213,160,0.12)',
                  border: '1px solid rgba(49,213,160,0.3)',
                  color: '#31d5a0',
                  fontSize: 12,
                  fontWeight: 600,
                  whiteSpace: 'nowrap',
                  flexShrink: 0
                }}
              >
                <BookOpen size={14} />
                <span>Học sinh</span>
              </div>
            </div>
          </header>
        )}

      {/* REAL-TIME TEACHER BROADCAST ALERT BANNER / POPUP */}
      <AnimatePresence>
        {activeBroadcastAlert && (
          <motion.div
            initial={{ opacity: 0, y: -18 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -18 }}
            style={{
              margin: '12px 24px 0',
              padding: '14px 18px',
              borderRadius: 14,
              background:
                activeBroadcastAlert.level === 'urgent'
                  ? 'linear-gradient(135deg, rgba(239,95,112,0.24), rgba(185,28,28,0.18))'
                  : activeBroadcastAlert.level === 'warning'
                  ? 'linear-gradient(135deg, rgba(245,173,82,0.22), rgba(180,83,9,0.15))'
                  : 'linear-gradient(135deg, rgba(139,124,246,0.22), rgba(49,213,160,0.12))',
              border: `1px solid ${
                activeBroadcastAlert.level === 'urgent'
                  ? 'rgba(239,95,112,0.6)'
                  : activeBroadcastAlert.level === 'warning'
                  ? 'rgba(245,173,82,0.55)'
                  : 'rgba(139,124,246,0.5)'
              }`,
              boxShadow: '0 12px 32px rgba(0,0,0,0.35)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 16,
              zIndex: 45
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 10,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  background:
                    activeBroadcastAlert.level === 'urgent'
                      ? 'rgba(239,95,112,0.25)'
                      : activeBroadcastAlert.level === 'warning'
                      ? 'rgba(245,173,82,0.25)'
                      : 'rgba(139,124,246,0.25)',
                  color:
                    activeBroadcastAlert.level === 'urgent'
                      ? '#ef5f70'
                      : activeBroadcastAlert.level === 'warning'
                      ? '#f5ad52'
                      : '#a78bfa',
                  flexShrink: 0
                }}
              >
                {activeBroadcastAlert.level === 'urgent' ? (
                  <ShieldAlert size={20} />
                ) : activeBroadcastAlert.level === 'warning' ? (
                  <AlertTriangle size={20} />
                ) : (
                  <Megaphone size={20} />
                )}
              </div>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 3 }}>
                  <span
                    style={{
                      fontSize: 10,
                      fontWeight: 800,
                      letterSpacing: '0.06em',
                      textTransform: 'uppercase',
                      padding: '2px 7px',
                      borderRadius: 5,
                      background:
                        activeBroadcastAlert.level === 'urgent'
                          ? '#ef5f70'
                          : activeBroadcastAlert.level === 'warning'
                          ? '#f5ad52'
                          : '#8b7cf6',
                      color: '#0b0f1a'
                    }}
                  >
                    {activeBroadcastAlert.level === 'urgent'
                      ? 'CẢNH BÁO KHẨN CẤP'
                      : activeBroadcastAlert.level === 'warning'
                      ? 'NHẮC NHỞ PHÒNG THI'
                      : 'THÔNG BÁO TỪ GIÁO VIÊN'}
                  </span>
                  {activeBroadcastAlert.studentId && (
                    <span style={{ fontSize: 11, fontWeight: 700, color: '#ef5f70' }}>
                      · Gửi trực tiếp tới bạn ({user?.full_name || 'Học sinh'})
                    </span>
                  )}
                  <span style={{ fontSize: 11, color: '#9ba4b5' }}>
                    · {activeBroadcastAlert.senderName || 'Giáo viên coi thi'}
                  </span>
                </div>
                <div style={{ fontSize: 14, fontWeight: 600, color: '#fff', lineHeight: 1.45 }}>
                  {activeBroadcastAlert.message}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setActiveBroadcastAlert(null)}
              style={{
                padding: '7px 14px',
                borderRadius: 8,
                border: '1px solid rgba(255,255,255,0.2)',
                background: 'rgba(255,255,255,0.08)',
                color: '#fff',
                fontSize: 12,
                fontWeight: 600,
                cursor: 'pointer',
                flexShrink: 0
              }}
            >
              Đã hiểu
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* BROADCAST HISTORY DRAWER */}
      <AnimatePresence>
        {showBroadcastDrawer && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            style={{
              position: 'fixed',
              top: 68,
              right: 24,
              width: 400,
              maxWidth: 'calc(100vw - 32px)',
              maxHeight: 460,
              background: '#121829',
              border: '1px solid rgba(139,124,246,0.35)',
              borderRadius: 16,
              boxShadow: '0 20px 50px rgba(0,0,0,0.6)',
              zIndex: 80,
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden'
            }}
          >
            <div style={{ padding: '14px 16px', borderBottom: '1px solid var(--line)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Megaphone size={16} color="#a78bfa" />
                <strong style={{ fontSize: 13, color: '#fff' }}>Kênh Thông báo & Cảnh báo Tức thì</strong>
              </div>
              <button
                type="button"
                onClick={() => setShowBroadcastDrawer(false)}
                style={{ background: 'none', border: 0, color: 'var(--muted)', cursor: 'pointer' }}
              >
                <X size={16} />
              </button>
            </div>

            <div style={{ padding: 14, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 10 }}>
              {broadcasts.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '28px 12px', color: 'var(--muted)', fontSize: 12 }}>
                  Hiện chưa có thông báo hoặc nhắc nhở nào từ Giáo viên coi thi.
                </div>
              ) : (
                broadcasts.map((b) => (
                  <div
                    key={b.id}
                    style={{
                      padding: '10px 12px',
                      borderRadius: 10,
                      background:
                        b.level === 'urgent'
                          ? 'rgba(239,95,112,0.12)'
                          : b.level === 'warning'
                          ? 'rgba(245,173,82,0.1)'
                          : 'rgba(255,255,255,0.03)',
                      border: `1px solid ${
                        b.level === 'urgent'
                          ? 'rgba(239,95,112,0.35)'
                          : b.level === 'warning'
                          ? 'rgba(245,173,82,0.3)'
                          : 'var(--line)'
                      }`
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                      <span
                        style={{
                          fontSize: 10,
                          fontWeight: 700,
                          color: b.level === 'urgent' ? '#ef5f70' : b.level === 'warning' ? '#f5ad52' : '#a78bfa'
                        }}
                      >
                        {b.level === 'urgent' ? '🚨 KHẨN CẤP' : b.level === 'warning' ? '⚠️ NHẮC NHỞ' : '📢 THÔNG BÁO'} · {b.senderName || 'Giáo viên'}
                      </span>
                      <span style={{ fontSize: 10, color: 'var(--muted)' }}>
                        {b.timestamp ? new Date(b.timestamp).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : 'Vừa xong'}
                      </span>
                    </div>
                    <p style={{ margin: 0, fontSize: 12, color: '#e2e8f0', lineHeight: 1.45 }}>{b.message}</p>
                  </div>
                ))
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* VIEW 0: Personal Student Learning Dashboard + AI Study Roadmap */}
      {activeTab === 'dashboard' && (
        <section className="content-wrap" style={{ maxWidth: 1180, paddingTop: 34 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 14, marginBottom: 24 }}>
            <div>
              <div className="eyebrow"><Sparkles size={13} /> DASHBOARD HỌC TẬP CÁ NHÂN</div>
              <h1 style={{ margin: '8px 0 4px', fontSize: 26, fontWeight: 800, color: '#fff' }}>
                Xin chào, {user?.full_name || 'Học sinh'}!
              </h1>
              <p style={{ margin: 0, fontSize: 13, color: 'var(--muted)' }}>
                Theo dõi điểm trung bình, thời gian làm bài, chủ đề cần ôn và lộ trình học tập thông minh cùng AI.
              </p>
            </div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button className="secondary-button" onClick={() => setActiveTab('practice')} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Target size={15} /> Luyện tập theo chủ đề
              </button>
              <button className="primary-button" onClick={() => setActiveTab('exams')} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <BookOpen size={15} /> Vào danh sách đề thi
              </button>
            </div>
          </div>

          {/* 4 KPI Cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 14, marginBottom: 22 }}>
            <div className="metric-card chart">
              <div className="metric-top"><span>ĐIỂM TRUNG BÌNH</span><TrendingUp size={15} /></div>
              <div className="metric-value" style={{ color: '#a78bfa' }}>
                {dashboardData?.overview?.average_score ?? 0}<span style={{ fontSize: 14, color: 'var(--muted)' }}>/10</span>
              </div>
              <div className="metric-detail">Cao nhất: {dashboardData?.overview?.highest_score ?? 0} điểm</div>
            </div>

            <div className="metric-card success">
              <div className="metric-top"><span>BÀI ĐÃ HOÀN THÀNH</span><CheckCircle2 size={15} /></div>
              <div className="metric-value" style={{ color: '#31d5a0' }}>{dashboardData?.overview?.completed_exams ?? 0}</div>
              <div className="metric-detail">Tỷ lệ đúng: {dashboardData?.overview?.accuracy_rate ?? 0}% ({dashboardData?.overview?.total_correct ?? 0}/{dashboardData?.overview?.total_answered ?? 0} câu)</div>
            </div>

            <div className="metric-card warning">
              <div className="metric-top"><span>THỜI GIAN LÀM BÀI TB</span><Clock3 size={15} /></div>
              <div className="metric-value" style={{ color: '#f5ad52' }}>
                {dashboardData?.overview?.avg_duration_seconds
                  ? `${Math.floor(dashboardData.overview.avg_duration_seconds / 60)}p ${dashboardData.overview.avg_duration_seconds % 60}s`
                  : '—'}
              </div>
              <div className="metric-detail">
                TB {dashboardData?.overview?.avg_seconds_per_question || 0} giây / câu hỏi
              </div>
            </div>

            <div className="metric-card">
              <div className="metric-top"><span>THÀNH TÍCH CÁ NHÂN</span><Award size={15} /></div>
              <div className="metric-value" style={{ color: '#38bdf8' }}>
                {dashboardData?.overview?.unlocked_badges_count ?? 0}<span style={{ fontSize: 14, color: 'var(--muted)' }}>/6</span>
              </div>
              <div className="metric-detail">Huy hiệu học tập đã mở khóa</div>
            </div>
          </div>

          {/* AI Study Roadmap Banner */}
          <div
            style={{
              background: 'linear-gradient(135deg, rgba(139,124,246,0.16), rgba(16,185,129,0.08))',
              border: '1px solid rgba(139,124,246,0.35)',
              borderRadius: 16,
              padding: '20px 24px',
              marginBottom: 22
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#c4b5fd', fontSize: 12, fontWeight: 800 }}>
                  <Wand2 size={16} /> AI PHÂN TÍCH LỖ HỔNG KIẾN THỨC & LỘ TRÌNH ÔN TẬP
                </div>
                <p style={{ margin: '4px 0 0', fontSize: 12.5, color: 'var(--muted)' }}>
                  AI tổng hợp lịch sử làm bài và câu sai của bạn để chỉ rõ điểm yếu và đề xuất chuỗi bài luyện tập phù hợp nhất.
                </p>
              </div>
              <button
                type="button"
                className="primary-button"
                disabled={isLoadingRoadmap}
                onClick={handleGenerateAiRoadmap}
              >
                <Sparkles size={15} /> {isLoadingRoadmap ? 'AI đang phân tích...' : aiRoadmap ? 'Phân tích lại lộ trình AI' : 'Tạo lộ trình ôn tập AI'}
              </button>
            </div>

            {aiRoadmap && (
              <div style={{ marginTop: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ padding: '12px 14px', borderRadius: 10, background: 'rgba(10,14,26,0.55)', border: '1px solid var(--line)', fontSize: 13, color: '#e2e8f0', lineHeight: 1.55 }}>
                  {aiRoadmap.summary}
                </div>

                {Array.isArray(aiRoadmap.roadmap_steps) && aiRoadmap.roadmap_steps.length > 0 && (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12 }}>
                    {aiRoadmap.roadmap_steps.map((st: any, idx: number) => (
                      <div key={idx} style={{ padding: '14px 16px', borderRadius: 12, background: 'rgba(18,23,39,0.85)', border: '1px solid var(--line)', display: 'flex', flexDirection: 'column', gap: 8 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span style={{ fontSize: 10.5, fontWeight: 800, color: '#31d5a0', background: 'rgba(49,213,160,0.12)', padding: '2px 8px', borderRadius: 6 }}>
                            BƯỚC {st.step || idx + 1}
                          </span>
                          <span style={{ fontSize: 11, color: '#a78bfa', fontWeight: 600 }}>{st.recommended_questions || 5} câu</span>
                        </div>
                        <strong style={{ fontSize: 13.5, color: '#fff' }}>{st.title}</strong>
                        <p style={{ margin: 0, fontSize: 12, color: 'var(--muted)', lineHeight: 1.45, flex: 1 }}>{st.goal}</p>
                        <button
                          type="button"
                          className="secondary-button"
                          onClick={() => {
                            if (st.action_type === 'recovery') {
                              setActiveTab('recovery')
                              fetchRecoveryQuestions()
                            } else {
                              handleStartCustomPractice({
                                topic: st.topic || 'all',
                                difficulty: st.difficulty || 'all',
                                count: Number(st.recommended_questions) || 5
                              })
                            }
                          }}
                          style={{ width: '100%', justifyContent: 'center', fontSize: 12, color: '#c4b5fd', borderColor: 'rgba(139,124,246,0.35)' }}
                        >
                          Bắt đầu luyện bước này →
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 2-Column Grid: Score Trend + Weak Topics / Teacher Notes */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 16, marginBottom: 22 }}>
            <div className="panel" style={{ padding: '18px 20px' }}>
              <h3 style={{ margin: '0 0 12px', fontSize: 14.5, color: '#fff' }}>Biểu đồ tiến độ điểm số gần đây</h3>
              {(dashboardData?.score_trend || []).length === 0 ? (
                <div style={{ padding: '26px 0', textAlign: 'center', fontSize: 12.5, color: 'var(--muted)' }}>
                  Hãy hoàn thành bài kiểm tra đầu tiên để xem biểu đồ tiến độ!
                </div>
              ) : (
                <div style={{ display: 'flex', alignItems: 'flex-end', gap: 10, height: 150, paddingTop: 18 }}>
                  {(dashboardData.score_trend || []).map((pt: any, i: number) => {
                    const pct = Math.max(8, Math.min(100, (Number(pt.score || 0) / 10) * 100))
                    return (
                      <div key={pt.attempt_id || i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, height: '100%', justifyContent: 'flex-end' }} title={`${pt.exam_title}: ${pt.score}/10đ`}>
                        <span style={{ fontSize: 10.5, fontWeight: 700, color: pt.score >= 8 ? '#31d5a0' : pt.score >= 5 ? '#a78bfa' : '#ef5f70' }}>
                          {pt.score}
                        </span>
                        <div
                          style={{
                            width: '100%',
                            maxWidth: 34,
                            height: `${pct}%`,
                            borderRadius: '6px 6px 2px 2px',
                            background: pt.score >= 8 ? 'linear-gradient(180deg, #31d5a0, #059669)' : pt.score >= 5 ? 'linear-gradient(180deg, #8b7cf6, #5b4bc4)' : 'linear-gradient(180deg, #ef5f70, #b91c1c)'
                          }}
                        />
                        <span style={{ fontSize: 9.5, color: 'var(--muted)', maxWidth: 46, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          #{i + 1}
                        </span>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>

            <div className="panel" style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <h3 style={{ margin: '0 0 10px', fontSize: 14.5, color: '#fff' }}>Kiến thức cần cải thiện</h3>
                {(dashboardData?.weak_topics || []).length === 0 ? (
                  <p style={{ margin: 0, fontSize: 12, color: '#31d5a0' }}>🎉 Hiện chưa phát hiện lỗ hổng kiến thức nghiêm trọng nào!</p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {dashboardData.weak_topics.slice(0, 4).map((wt: any) => (
                      <div key={wt.topic} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, padding: '8px 10px', borderRadius: 9, background: 'rgba(255,255,255,0.03)', border: '1px solid var(--line)' }}>
                        <div>
                          <strong style={{ fontSize: 12.5, color: '#fff' }}>{wt.topic}</strong>
                          <div style={{ fontSize: 11, color: 'var(--muted)' }}>Đúng {wt.correct}/{wt.total} ({wt.accuracy}%)</div>
                        </div>
                        <button
                          type="button"
                          className="secondary-button"
                          onClick={() => handleStartCustomPractice({ topic: wt.topic, difficulty: 'all', count: 5 })}
                          style={{ padding: '4px 10px', fontSize: 11, color: '#31d5a0', borderColor: 'rgba(49,213,160,0.35)' }}
                        >
                          Ôn ngay
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {(dashboardData?.recent_teacher_notes || []).length > 0 && (
                <div style={{ borderTop: '1px solid var(--line)', paddingTop: 12 }}>
                  <h4 style={{ margin: '0 0 8px', fontSize: 12.5, color: '#fbbf24' }}>📝 Nhận xét gần nhất từ Giáo viên</h4>
                  {dashboardData.recent_teacher_notes.slice(0, 2).map((n: any, i: number) => (
                    <div key={i} style={{ padding: '8px 10px', borderRadius: 8, background: 'rgba(245,173,82,0.08)', border: '1px solid rgba(245,173,82,0.25)', fontSize: 12, marginBottom: 6 }}>
                      <strong style={{ color: '#fde68a' }}>{n.exam_title} ({n.score}đ):</strong>{' '}
                      <span style={{ color: '#e2e8f0' }}>{n.teacher_note}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Personal Achievement Badges */}
          <div className="panel" style={{ padding: '18px 20px' }}>
            <h3 style={{ margin: '0 0 14px', fontSize: 14.5, color: '#fff' }}>🏆 Bảng thành tích & Huy hiệu cá nhân</h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
              {(dashboardData?.achievements || []).map((b: any) => (
                <div
                  key={b.id}
                  style={{
                    padding: '12px 14px',
                    borderRadius: 12,
                    background: b.unlocked ? 'rgba(49,213,160,0.1)' : 'rgba(255,255,255,0.025)',
                    border: `1px solid ${b.unlocked ? 'rgba(49,213,160,0.4)' : 'var(--line)'}`,
                    opacity: b.unlocked ? 1 : 0.65
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                    <strong style={{ fontSize: 13, color: b.unlocked ? '#31d5a0' : '#cbd5e1' }}>{b.title}</strong>
                    <span style={{ fontSize: 10, fontWeight: 700, color: b.unlocked ? '#31d5a0' : 'var(--muted)' }}>
                      {b.unlocked ? '✓ ĐÃ ĐẠT' : `${b.progress}/${b.target}`}
                    </span>
                  </div>
                  <p style={{ margin: 0, fontSize: 11.5, color: 'var(--muted)' }}>{b.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* VIEW 0.5: Topic & Difficulty Self-Practice Builder */}
      {activeTab === 'practice' && (() => {
        const filteredTopicRows = (practiceOptions?.topics || []).filter(
          (t: any) =>
            (practiceSubjectId === 'all' || String(t.subject_id) === practiceSubjectId) &&
            (practiceTopic === 'all' || t.topic === practiceTopic)
        )
        const maxAvailablePracticeQ = filteredTopicRows.reduce((sum: number, t: any) => {
          if (practiceDifficulty === 'all') return sum + (Number(t.total) || 0)
          return sum + (Number(t[practiceDifficulty]) || 0)
        }, 0)
        const dynamicCountOptions = Array.from(
          new Set(
            [5, 10, 15, 20]
              .filter((n) => n <= maxAvailablePracticeQ)
              .concat(maxAvailablePracticeQ > 0 ? [maxAvailablePracticeQ] : [])
          )
        ).sort((a, b) => a - b)
        const effectivePracticeCount =
          maxAvailablePracticeQ === 0
            ? 0
            : dynamicCountOptions.includes(practiceCount)
            ? practiceCount
            : dynamicCountOptions[dynamicCountOptions.length - 1]

        return (
        <section className="content-wrap" style={{ maxWidth: 1050, paddingTop: 36 }}>
          <div style={{ marginBottom: 24 }}>
            <div className="eyebrow"><Target size={13} /> CHỦ ĐỘNG ÔN TẬP THEO CHỦ ĐỀ & MỨC ĐỘ</div>
            <h1 style={{ margin: '8px 0 6px', fontSize: 26, fontWeight: 800, color: '#fff' }}>
              Tự tạo bài Luyện tập theo Chủ đề & Mức độ khó
            </h1>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--muted)' }}>
              Chọn môn học, chuyên đề và mức độ nhận thức (Nhận biết → Vận dụng cao) để hệ thống sinh ngay bộ câu hỏi trắc nghiệm cho bạn.
            </p>
          </div>

          <div className="panel" style={{ padding: '24px 26px', marginBottom: 22 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 14, marginBottom: 18 }}>
              <div>
                <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: 'var(--muted)', marginBottom: 6 }}>MÔN HỌC</label>
                <select
                  value={practiceSubjectId}
                  onChange={(e) => { setPracticeSubjectId(e.target.value); setPracticeTopic('all') }}
                  style={{ width: '100%', padding: '10px 12px', borderRadius: 9, background: '#121727', border: '1px solid var(--line)', color: '#fff', fontSize: 13 }}
                >
                  <option value="all">Tất cả môn học</option>
                  {(practiceOptions?.subjects || []).map((s: any) => (
                    <option key={s.id} value={String(s.id)}>{s.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: 'var(--muted)', marginBottom: 6 }}>CHỦ ĐỀ / CHƯƠNG</label>
                <select
                  value={practiceTopic}
                  onChange={(e) => setPracticeTopic(e.target.value)}
                  style={{ width: '100%', padding: '10px 12px', borderRadius: 9, background: '#121727', border: '1px solid var(--line)', color: '#fff', fontSize: 13 }}
                >
                  <option value="all">Mọi chủ đề</option>
                  {(practiceOptions?.topics || [])
                    .filter((t: any) => practiceSubjectId === 'all' || String(t.subject_id) === practiceSubjectId)
                    .map((t: any) => (
                      <option key={`${t.subject_id}_${t.topic}`} value={t.topic}>
                        {t.topic} ({t.total} câu)
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: 'var(--muted)', marginBottom: 6 }}>MỨC ĐỘ KHÓ</label>
                <select
                  value={practiceDifficulty}
                  onChange={(e) => setPracticeDifficulty(e.target.value)}
                  style={{ width: '100%', padding: '10px 12px', borderRadius: 9, background: '#121727', border: '1px solid var(--line)', color: '#fff', fontSize: 13 }}
                >
                  <option value="all">Tất cả mức độ ({practiceOptions?.total_questions ?? 0} câu)</option>
                  <option value="nhan_biet">Nhận biết ({practiceOptions?.difficulty_counts?.nhan_biet ?? 0} câu)</option>
                  <option value="thong_hieu">Thông hiểu ({practiceOptions?.difficulty_counts?.thong_hieu ?? 0} câu)</option>
                  <option value="van_dung">Vận dụng ({practiceOptions?.difficulty_counts?.van_dung ?? 0} câu)</option>
                  <option value="van_dung_cao">Vận dụng cao ({practiceOptions?.difficulty_counts?.van_dung_cao ?? 0} câu)</option>
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: 'var(--muted)', marginBottom: 6 }}>
                  SỐ LƯỢNG CÂU HỎI (TỐI ĐA {maxAvailablePracticeQ} CÂU)
                </label>
                <select
                  value={effectivePracticeCount}
                  disabled={maxAvailablePracticeQ === 0}
                  onChange={(e) => setPracticeCount(Number(e.target.value))}
                  style={{ width: '100%', padding: '10px 12px', borderRadius: 9, background: '#121727', border: '1px solid var(--line)', color: '#fff', fontSize: 13 }}
                >
                  {dynamicCountOptions.length === 0 ? (
                    <option value={0}>0 câu khả dụng</option>
                  ) : (
                    dynamicCountOptions.map((n) => (
                      <option key={n} value={n}>{n} câu trắc nghiệm</option>
                    ))
                  )}
                </select>
              </div>
            </div>

            <button
              type="button"
              className="primary-button"
              disabled={isGeneratingPractice || maxAvailablePracticeQ === 0}
              onClick={() => handleStartCustomPractice({ count: effectivePracticeCount })}
              style={{ padding: '12px 24px', fontSize: 14, opacity: maxAvailablePracticeQ === 0 ? 0.5 : 1 }}
            >
              <Zap size={16} />{' '}
              {maxAvailablePracticeQ === 0
                ? 'Không có câu hỏi phù hợp bộ lọc này'
                : isGeneratingPractice
                ? 'Đang tạo bộ câu hỏi...'
                : `Bắt đầu bài luyện tập (${effectivePracticeCount} câu) →`}
            </button>
          </div>
        </section>
        )
      })()}

      {/* VIEW 1: Available Exams Portal */}
      {activeTab === 'exams' && (
        <section className="content-wrap" style={{ maxWidth: 1200, paddingTop: 40 }}>
          {/* Device Lock Conflict Alert */}
          <AnimatePresence>
            {deviceLockAlert && (
              <motion.div
                initial={{ opacity: 0, y: -12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                style={{
                  marginBottom: 22,
                  padding: '16px 20px',
                  borderRadius: 14,
                  background: 'linear-gradient(135deg, rgba(239,95,112,0.22), rgba(185,28,28,0.16))',
                  border: '1.5px solid rgba(239,95,112,0.65)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 16
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <ShieldAlert size={26} color="#ef5f70" />
                  <div>
                    <strong style={{ display: 'block', fontSize: 13.5, color: '#ef5f70' }}>
                      CHẶN ĐĂNG NHẬP THIẾT BỊ THỨ 2 — CHỐNG LÀM HỘ BÀI TỪ BÊN NGOÀI
                    </strong>
                    <span style={{ fontSize: 12.5, color: '#fff', lineHeight: 1.45 }}>{deviceLockAlert}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDeviceLockAlert(null)}
                  style={{ background: 'none', border: 0, color: '#fff', cursor: 'pointer' }}
                >
                  <X size={18} />
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Welcome Student Banner */}
          <div
            style={{
              background: 'linear-gradient(135deg, rgba(139,124,246,0.18), rgba(65,45,150,0.1))',
              border: '1px solid rgba(139,124,246,0.3)',
              borderRadius: 18,
              padding: '28px 32px',
              marginBottom: 22,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 16
            }}
          >
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#a99bff', fontSize: 11, fontWeight: 700, letterSpacing: '0.1em' }}>
                <Zap size={14} /> KHÔNG GIAN HỌC SINH · BẢO MẬT 1 THIẾT BỊ DUY NHẤT
              </div>
              <h1 style={{ margin: '8px 0 6px 0', fontSize: 26, fontWeight: 700, color: '#fff' }}>
                Xin chào, {user?.full_name || 'Nguyễn Văn An'} 👋
              </h1>
              <p style={{ margin: 0, fontSize: 13, color: '#c1cae1' }}>
                Mã số: <strong>{user?.code || 'HS001'}</strong> · Lớp: <strong>Lớp 10A1</strong> · Thiết bị định danh:{' '}
                <strong style={{ color: '#31d5a0' }}>{getDeviceName()}</strong>
              </p>
            </div>

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button
                onClick={() => {
                  setActiveTab('recovery')
                  fetchRecoveryQuestions()
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '10px 16px',
                  borderRadius: 10,
                  background: 'rgba(49,213,160,0.14)',
                  border: '1px solid rgba(49,213,160,0.4)',
                  color: '#31d5a0',
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                <BrainCircuit size={16} /> Phục hồi kiến thức {(recoveryData?.summary?.pending_recovery_count ?? 0) > 0 ? `(${recoveryData.summary.pending_recovery_count} câu sai)` : ''}
              </button>

              <button
                onClick={() => setActiveTab('wallet')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '10px 16px',
                  borderRadius: 10,
                  background: 'rgba(245,173,82,0.12)',
                  border: '1px solid rgba(245,173,82,0.3)',
                  color: '#f5ad52',
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                <Coins size={16} /> Xem ví thưởng
              </button>
            </div>
          </div>

          {/* SMART KNOWLEDGE RECOVERY PROMO BANNER */}
          {(recoveryData?.summary?.total_mistakes_found ?? 0) > 0 && (
            <div
              style={{
                marginBottom: 30,
                padding: '20px 24px',
                borderRadius: 16,
                background: 'linear-gradient(135deg, rgba(16,185,129,0.14), rgba(18,23,39,0.92))',
                border: '1px solid rgba(49,213,160,0.38)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 16
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                <div
                  style={{
                    width: 46,
                    height: 46,
                    borderRadius: 12,
                    background: 'rgba(49,213,160,0.18)',
                    border: '1px solid rgba(49,213,160,0.4)',
                    display: 'grid',
                    placeItems: 'center',
                    color: '#31d5a0'
                  }}
                >
                  <BrainCircuit size={24} />
                </div>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 10.5, fontWeight: 800, color: '#31d5a0', letterSpacing: '0.07em' }}>
                      HỆ THỐNG TỰ ĐỘNG LỌC CÂU HỎI TỪNG TRẢ LỜI SAI TRONG LỊCH SỬ
                    </span>
                    <span style={{ padding: '2px 8px', borderRadius: 99, background: 'rgba(245,173,82,0.18)', color: '#f5ad52', fontSize: 10, fontWeight: 700 }}>
                      +5 xu & +3 điểm / câu sửa đúng
                    </span>
                  </div>
                  <h3 style={{ margin: '4px 0 2px', fontSize: 16.5, fontWeight: 700, color: '#fff' }}>
                    Bài luyện tập Phục hồi Kiến thức Cá nhân hóa ({recoveryData.summary.pending_recovery_count} câu cần ôn lại · Đã nắm vững {recoveryData.summary.recovered_count} câu)
                  </h3>
                  <p style={{ margin: 0, fontSize: 12, color: '#9ba4b5' }}>
                    Hệ thống tự động tổng hợp các câu bạn từng chọn sai ở các đề thi trước và đảo lại đáp án A-B-C-D để bạn ôn luyện đến khi nắm chắc 100%.
                  </p>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 10 }}>
                <button
                  type="button"
                  onClick={() => setActiveTab('recovery')}
                  className="secondary-button"
                  style={{ fontSize: 12 }}
                >
                  Xem danh sách câu từng sai
                </button>
                <button
                  type="button"
                  onClick={() => handleStartRecoveryPractice(true)}
                  className="primary-button"
                  style={{ background: 'linear-gradient(135deg, #10b981, #059669)', fontSize: 12 }}
                >
                  Luyện tập Phục hồi ngay <ArrowRight size={14} />
                </button>
              </div>
            </div>
          )}

          {/* Section Header */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
            <div>
              <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: '#fff' }}>Đề thi & Luyện tập đang mở</h2>
              <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--muted)' }}>Các đề thi được giáo viên bộ môn phát trực tiếp cho lớp bạn (Yêu cầu mã PIN ca thi & giới hạn 1 thiết bị)</p>
            </div>

            <button
              onClick={fetchAvailableExams}
              style={{ background: 'none', border: '1px solid var(--line)', color: '#8b7cf6', borderRadius: 8, padding: '6px 12px', fontSize: 11, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}
            >
              <RotateCcw size={13} /> Làm mới danh sách
            </button>
          </div>

          {/* Exams Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: availableExams.length > 0 ? 'repeat(auto-fill, minmax(360px, 1fr))' : '1fr', gap: 18 }}>
            {isLoadingExams ? (
              <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--muted)' }}>
                Đang kiểm tra danh sách đề thi...
              </div>
            ) : availableExams.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '60px 20px', background: 'rgba(18,23,39,0.5)', border: '1px dashed var(--line)', borderRadius: 14, color: 'var(--muted)' }}>
                <BookOpen size={40} style={{ opacity: 0.35, margin: '0 auto 14px', color: '#8b7cf6' }} />
                <h3 style={{ fontSize: 17, color: '#fff', margin: '0 0 8px 0', fontWeight: 600 }}>Hiện không có đề thi nào đang mở cho lớp của bạn</h3>
                <p style={{ fontSize: 13, margin: 0, maxWidth: 520, marginInline: 'auto', lineHeight: 1.6, color: '#9ba4b5' }}>
                  Giáo viên đã tắt trạng thái phát đề hoặc chưa đến giờ mở thi. Khi giáo viên kích hoạt phát đề (bật trạng thái MỞ), đề thi sẽ xuất hiện ngay tại đây để bạn làm bài.
                </p>
              </div>
            ) : (
              availableExams.map((exam) => {
                const attempt = exam.student_attempt
                const isCompleted = attempt?.status === 'completed'
                const isInProgress = attempt?.status === 'in_progress'

                return (
                <div
                  key={exam.exam_id}
                  style={{
                    background: 'rgba(18,23,39,0.85)',
                    border: '1px solid var(--line)',
                    borderRadius: 14,
                    padding: '22px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 16
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ fontSize: 10, fontWeight: 700, color: '#8b7cf6', background: 'rgba(139,124,246,0.12)', padding: '3px 8px', borderRadius: 6 }}>
                        {exam.code}
                      </span>
                      {exam.requires_pin !== false && (
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            fontSize: 10,
                            fontWeight: 700,
                            color: '#f5ad52',
                            background: 'rgba(245,173,82,0.14)',
                            padding: '3px 8px',
                            borderRadius: 6
                          }}
                        >
                          <KeyRound size={11} /> Mã PIN Ca thi
                        </span>
                      )}
                    </div>

                    {/* Status Badge */}
                    <span
                      style={{
                        fontSize: 11,
                        fontWeight: 700,
                        padding: '4px 9px',
                        borderRadius: 6,
                        background: isCompleted ? 'rgba(49,213,160,0.15)' : isInProgress ? 'rgba(245,173,82,0.15)' : 'rgba(255,255,255,0.06)',
                        color: isCompleted ? '#31d5a0' : isInProgress ? '#f5ad52' : 'var(--muted)'
                      }}
                    >
                      {isCompleted ? `ĐÃ NỘP · ${attempt.total_score}đ` : isInProgress ? 'ĐANG LÀM DỞ' : 'CHƯA LÀM'}
                    </span>
                  </div>

                  <div>
                    <h3 style={{ margin: '0 0 6px', fontSize: 16, fontWeight: 600, color: '#fff', lineHeight: 1.3 }}>{exam.title}</h3>
                    <p style={{ margin: 0, fontSize: 12, color: 'var(--muted)', lineHeight: 1.4 }}>{exam.description}</p>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 10, fontSize: 11, color: 'var(--muted)', borderTop: '1px solid var(--line)', paddingTop: 12 }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      <Clock3 size={13} style={{ color: '#8b7cf6' }} /> {exam.duration_minutes} phút
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      <FileText size={13} style={{ color: '#31d5a0' }} /> {exam.total_questions} câu hỏi
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      <GraduationCap size={13} style={{ color: '#f5ad52' }} /> {exam.teacher?.full_name || 'Giáo viên'}
                    </span>
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        padding: '2px 7px',
                        borderRadius: 6,
                        background: 'rgba(49,213,160,0.1)',
                        color: '#31d5a0',
                        fontSize: 10,
                        fontWeight: 600
                      }}
                    >
                      <Shuffle size={11} /> Đảo đề & A-B-C-D
                    </span>
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        padding: '2px 7px',
                        borderRadius: 6,
                        background: 'rgba(56,189,248,0.12)',
                        color: '#38bdf8',
                        fontSize: 10,
                        fontWeight: 600
                      }}
                    >
                      <Laptop size={11} /> Khóa 1 Thiết bị
                    </span>
                  </div>

                  <button
                    onClick={() => handleRequestStartExam(exam)}
                    className="primary-button"
                    style={{ width: '100%', justifyContent: 'center', marginTop: 'auto' }}
                  >
                    <Lock size={14} />
                    {isCompleted ? 'Nhập PIN & Làm lại đề thi' : isInProgress ? 'Tiếp tục làm bài' : 'Nhập PIN & Bắt đầu làm bài'}
                    <ArrowRight size={15} />
                  </button>
                </div>
              )
            }))}
          </div>
        </section>
      )}

      {/* VIEW 2: Active Test-Taking Canvas */}
      {activeTab === 'testing' && activeQ && (
        <div className="exam-body">
          <section className="question-area">
            <div className="question-meta">
              <span>CÂU HỎI {currentQIndex + 1} / {questions.length}</span>
              <span
                className="question-tag"
                style={
                  activeQ.question_type === 'true_false'
                    ? { background: 'rgba(49,213,160,0.14)', color: '#31d5a0', border: '1px solid rgba(49,213,160,0.35)' }
                    : activeQ.question_type === 'short_answer'
                    ? { background: 'rgba(245,173,82,0.16)', color: '#f5ad52', border: '1px solid rgba(245,173,82,0.38)' }
                    : undefined
                }
              >
                {activeQ.question_type === 'true_false'
                  ? 'Đúng / Sai (4 ý a, b, c, d)'
                  : activeQ.question_type === 'short_answer'
                  ? 'Trả lời ngắn'
                  : 'Trắc nghiệm 4 đáp án'}
              </span>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  padding: '3px 8px',
                  borderRadius: 6,
                  background: 'rgba(139,124,246,0.12)',
                  color: '#a78bfa',
                  fontSize: 10,
                  fontWeight: 600
                }}
              >
                <Shuffle size={11} /> Thứ tự câu & đáp án ngẫu nhiên ({currentExam?.variant_code || 'MĐ-Riêng'})
              </span>
              <span style={{ marginLeft: 'auto', color: '#f5ad52', fontSize: 11, fontWeight: 600 }}>{activeQ.points || 2.0} điểm</span>
              <button
                type="button"
                onClick={() =>
                  setFlaggedQuestions((prev) => ({
                    ...prev,
                    [activeQ.id]: !prev[activeQ.id]
                  }))
                }
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  padding: '4px 10px',
                  borderRadius: 7,
                  border: `1px solid ${flaggedQuestions[activeQ.id] ? 'rgba(245,158,11,0.65)' : 'var(--line)'}`,
                  background: flaggedQuestions[activeQ.id] ? 'rgba(245,158,11,0.18)' : 'rgba(255,255,255,0.03)',
                  color: flaggedQuestions[activeQ.id] ? '#fbbf24' : 'var(--muted)',
                  fontSize: 11,
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
                title="Đánh dấu câu hỏi khó cần xem lại trước khi nộp bài"
              >
                <Flag size={12} />
                {flaggedQuestions[activeQ.id] ? 'Đã đánh dấu xem lại' : 'Đánh dấu câu hỏi'}
              </button>
            </div>

            <h1>{cleanMathText(activeQ.content)}</h1>

            {activeQ.image_url && (
              <div className="question-img-wrap" style={{ maxWidth: 760, margin: '20px 0' }}>
                <div className="question-img-badge">
                  <ImageIcon size={12} /> HÌNH ẢNH MINH HỌA CÂU HỎI
                </div>
                <img src={activeQ.image_url} alt={`Hình minh họa câu ${currentQIndex + 1}`} />
              </div>
            )}

            <p className="question-help">
              {activeQ.question_type === 'true_false'
                ? 'Xét tính Đúng hoặc Sai cho cả 4 mệnh đề a), b), c), d) bên dưới (Thang điểm: đúng 1 ý = 10%, 2 ý = 25%, 3 ý = 50%, 4 ý = 100%).'
                : activeQ.question_type === 'short_answer'
                ? 'Nhập đáp số hoặc câu trả lời ngắn gọn của bạn vào ô bên dưới (hệ thống chấp nhận cả dấu phẩy hoặc dấu chấm thập phân, ví dụ 2,5 hoặc 2.5).'
                : 'Chọn một phương án đúng nhất bằng cách bấm vào các ô bên dưới.'}
            </p>

            {/* Answer Input Area by Question Type */}
            {activeQ.question_type === 'short_answer' ? (
              <div
                style={{
                  marginTop: 14,
                  padding: '20px 22px',
                  borderRadius: 14,
                  background: 'var(--panel)',
                  border: `1.5px solid ${(shortAnswers[activeQ.id] || '').trim() ? '#31d5a0' : 'var(--line)'}`,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                  <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--muted)' }}>
                    CÂU TRẢ LỜI NGẮN CỦA BẠN:
                  </label>
                  {(shortAnswers[activeQ.id] || '').trim() && (
                    <span style={{ fontSize: 11, fontWeight: 700, color: '#31d5a0', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <CheckCircle2 size={13} /> Đã ghi nhận câu trả lời
                    </span>
                  )}
                </div>
                <input
                  type="text"
                  value={shortAnswers[activeQ.id] || ''}
                  onChange={(e) => {
                    const val = e.target.value
                    const updated = { ...shortAnswers, [activeQ.id]: val }
                    setShortAnswers(updated)
                    if (currentExam?.id) {
                      localStorage.setItem(`edutest_short_${currentExam.id}`, JSON.stringify(updated))
                    }
                  }}
                  placeholder="Nhập đáp số hoặc câu trả lời ngắn tại đây..."
                  style={{
                    width: '100%',
                    padding: '13px 16px',
                    borderRadius: 11,
                    border: '1px solid var(--line)',
                    background: 'rgba(139,124,246,0.06)',
                    color: 'var(--text)',
                    fontSize: 16,
                    fontWeight: 700,
                    outline: 'none'
                  }}
                />
              </div>
            ) : activeQ.question_type === 'true_false' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 11, marginTop: 12 }}>
                {(activeQ.options || []).map((opt: any, index: number) => {
                  const optKey = (opt.option_key || String.fromCharCode(97 + index)).toLowerCase()
                  const currentChoice = tfAnswers[activeQ.id]?.[opt.id]
                  const chosenTrue = currentChoice === true
                  const chosenFalse = currentChoice === false
                  return (
                    <div
                      key={opt.id || index}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 14,
                        padding: '14px 16px',
                        borderRadius: 13,
                        background: 'var(--panel)',
                        border: `1.5px solid ${
                          chosenTrue
                            ? 'rgba(49,213,160,0.55)'
                            : chosenFalse
                            ? 'rgba(239,95,112,0.55)'
                            : 'var(--line)'
                        }`,
                        flexWrap: 'wrap'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flex: '1 1 280px' }}>
                        <span
                          style={{
                            width: 30,
                            height: 30,
                            borderRadius: 8,
                            background: 'rgba(139,124,246,0.16)',
                            color: '#a78bfa',
                            fontWeight: 800,
                            fontSize: 13.5,
                            display: 'grid',
                            placeItems: 'center',
                            flexShrink: 0
                          }}
                        >
                          {optKey})
                        </span>
                        <span style={{ fontSize: 14.5, fontWeight: 500, color: 'var(--text)', lineHeight: 1.45 }}>
                          {cleanMathText(opt.content)}
                        </span>
                      </div>

                      <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
                        <button
                          type="button"
                          onClick={() => {
                            const nextForQ = { ...(tfAnswers[activeQ.id] || {}), [opt.id]: true }
                            const updated = { ...tfAnswers, [activeQ.id]: nextForQ }
                            setTfAnswers(updated)
                            if (currentExam?.id) {
                              localStorage.setItem(`edutest_tf_${currentExam.id}`, JSON.stringify(updated))
                            }
                          }}
                          style={{
                            padding: '8px 16px',
                            borderRadius: 9,
                            border: `1.5px solid ${chosenTrue ? '#31d5a0' : 'var(--line)'}`,
                            background: chosenTrue ? '#31d5a0' : 'transparent',
                            color: chosenTrue ? '#04130e' : 'var(--muted)',
                            fontWeight: 800,
                            fontSize: 13,
                            cursor: 'pointer',
                            minWidth: 82
                          }}
                        >
                          ✓ Đúng
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const nextForQ = { ...(tfAnswers[activeQ.id] || {}), [opt.id]: false }
                            const updated = { ...tfAnswers, [activeQ.id]: nextForQ }
                            setTfAnswers(updated)
                            if (currentExam?.id) {
                              localStorage.setItem(`edutest_tf_${currentExam.id}`, JSON.stringify(updated))
                            }
                          }}
                          style={{
                            padding: '8px 16px',
                            borderRadius: 9,
                            border: `1.5px solid ${chosenFalse ? '#ef5f70' : 'var(--line)'}`,
                            background: chosenFalse ? '#ef5f70' : 'transparent',
                            color: chosenFalse ? '#fff' : 'var(--muted)',
                            fontWeight: 800,
                            fontSize: 13,
                            cursor: 'pointer',
                            minWidth: 82
                          }}
                        >
                          ✕ Sai
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            ) : (
              <div className="answer-list">
                {(activeQ.options || []).map((opt: any, index: number) => {
                  const isSelected = answers[activeQ.id] === opt.id
                  return (
                    <button
                      key={opt.id || index}
                      onClick={() => {
                        const updated = { ...answers, [activeQ.id]: opt.id }
                        setAnswers(updated)
                        if (currentExam?.id) {
                          localStorage.setItem(`edutest_answers_${currentExam.id}`, JSON.stringify(updated))
                        }
                      }}
                      className={`answer-card ${isSelected ? 'selected' : ''}`}
                    >
                      <span className="answer-key">{opt.option_key || String.fromCharCode(65 + index)}</span>
                      <span>{cleanMathText(opt.content)}</span>
                      {isSelected && <Check size={18} color="#31d5a0" style={{ marginLeft: 'auto' }} />}
                    </button>
                  )
                })}
              </div>
            )}

            {/* Navigation Bottom Footer */}
            <div className="question-footer">
              <button
                className="secondary-button"
                disabled={currentQIndex === 0}
                onClick={() => setCurrentQIndex((prev) => prev - 1)}
              >
                ← Câu trước
              </button>

              <span>Đáp án được lưu tự động trên hệ thống</span>

              {currentQIndex === questions.length - 1 ? (
                <button
                  className="primary-button"
                  onClick={handleSubmitExam}
                  disabled={isSubmitting}
                  style={{ background: 'linear-gradient(135deg, #10b981, #059669)' }}
                >
                  {isSubmitting ? 'Đang chấm điểm...' : 'Nộp bài thi'} <ArrowRight size={16} />
                </button>
              ) : (
                <button
                  className="primary-button"
                  onClick={() => setCurrentQIndex((prev) => prev + 1)}
                >
                  Câu tiếp → <ArrowRight size={16} />
                </button>
              )}
            </div>
          </section>

          {/* Right Question Palette */}
          <aside className="question-map">
            <div>
              <h2>Bảng câu hỏi</h2>
              <p>
                {answeredQuestionsCount} / {questions.length} đã trả lời
                {Object.values(flaggedQuestions).filter(Boolean).length > 0 && (
                  <span style={{ color: '#fbbf24', marginLeft: 8, fontWeight: 700 }}>
                    · ⚑ {Object.values(flaggedQuestions).filter(Boolean).length} đánh dấu
                  </span>
                )}
              </p>
            </div>

            <div className="question-grid">
              {questions.map((q, idx) => {
                const isAnswered = isQuestionAnswered(q)
                const isCurrent = currentQIndex === idx
                const isFlagged = Boolean(flaggedQuestions[q.id])
                return (
                  <button
                    key={q.id || idx}
                    onClick={() => setCurrentQIndex(idx)}
                    className={`${isCurrent ? 'current' : ''} ${isAnswered ? 'answered' : ''}`}
                    style={
                      isFlagged
                        ? {
                            position: 'relative',
                            borderColor: '#f59e0b',
                            boxShadow: isCurrent ? '0 0 0 2px #f59e0b' : 'inset 0 0 0 1px rgba(245,158,11,0.6)'
                          }
                        : undefined
                    }
                    title={isFlagged ? `Câu ${idx + 1} (Đã đánh dấu xem lại)` : `Câu ${idx + 1}`}
                  >
                    {idx + 1}
                    {isFlagged && (
                      <span
                        style={{
                          position: 'absolute',
                          top: 2,
                          right: 3,
                          fontSize: 9,
                          color: '#fbbf24',
                          lineHeight: 1
                        }}
                      >
                        ⚑
                      </span>
                    )}
                  </button>
                )
              })}
            </div>

            <div className="map-legend">
              <span><i className="legend-current" />Đang làm</span>
              <span><i className="legend-answered" />Đã chọn</span>
              <span><i style={{ background: '#f59e0b' }} />Đánh dấu xem lại</span>
              <span><i />Chưa chọn</span>
            </div>

            <div className="focus-card" style={{ borderColor: 'rgba(49,213,160,0.3)', background: 'rgba(49,213,160,0.06)' }}>
              <Shuffle size={17} color="#31d5a0" />
              <strong style={{ color: '#31d5a0' }}>Mã đề riêng: {currentExam?.variant_code || 'MĐ-Ngẫu nhiên'}</strong>
              <span>Thứ tự câu hỏi và vị trí phương án A-B-C-D của bạn được đảo ngẫu nhiên độc lập để chống nhìn bài.</span>
            </div>

            <div className="focus-card">
              <Zap size={17} />
              <strong>Giám sát & Cảnh báo trực tiếp</strong>
              <span>
                {tabSwitchWarnings > 0
                  ? `⚠️ Bạn đã rời màn hình ${tabSwitchWarnings} lần (đã báo về Giáo viên).`
                  : 'Hệ thống kết nối trực tiếp với Giáo viên coi thi. Không tự ý chuyển tab khi đang làm bài.'}
              </span>
            </div>
          </aside>
        </div>
      )}

      {/* VIEW 2.5: Smart Knowledge Recovery (Mistake Bank Practice) */}
      {activeTab === 'recovery' && (
        <section className="content-wrap" style={{ maxWidth: 1180, paddingTop: 38 }}>
          <div
            style={{
              background: 'linear-gradient(135deg, rgba(16,185,129,0.16), rgba(18,23,39,0.92))',
              border: '1px solid rgba(49,213,160,0.38)',
              borderRadius: 18,
              padding: '26px 30px',
              marginBottom: 26,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 18
            }}
          >
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#31d5a0', fontSize: 11, fontWeight: 800, letterSpacing: '0.08em' }}>
                <BrainCircuit size={15} /> HỆ THỐNG TỰ ĐỘNG LỌC CÂU HỎI TỪNG TRẢ LỜI SAI TRONG LỊCH SỬ
              </div>
              <h1 style={{ margin: '6px 0 4px', fontSize: 24, fontWeight: 800, color: '#fff' }}>
                Luyện tập Phục hồi Kiến thức Cá nhân hóa
              </h1>
              <p style={{ margin: 0, fontSize: 12.5, color: '#9ba4b5', maxWidth: 680 }}>
                Tổng hợp toàn bộ câu hỏi bạn đã từng chọn sai ở các đề thi trước. Khi bấm luyện tập, hệ thống sẽ tự động đảo ngẫu nhiên vị trí phương án A-B-C-D và thưởng thêm <strong>+5 xu & +3 điểm</strong> cho mỗi câu sửa sai thành công.
              </p>
            </div>

            {(recoveryData?.summary?.total_mistakes_found ?? 0) > 0 && (
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() => handleStartRecoveryPractice(true)}
                  className="primary-button"
                  style={{ background: 'linear-gradient(135deg, #10b981, #059669)' }}
                >
                  <BrainCircuit size={16} /> Luyện tập các câu cần phục hồi ({recoveryData?.summary?.pending_recovery_count ?? 0} câu)
                </button>

                <button
                  type="button"
                  onClick={() => handleStartRecoveryPractice(false)}
                  className="secondary-button"
                >
                  Ôn lại toàn bộ ({recoveryData?.summary?.total_mistakes_found ?? 0} câu)
                </button>
              </div>
            )}
          </div>

          {/* Recovery Summary Stats */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14, marginBottom: 22 }}>
            <div className="panel" style={{ padding: '16px 18px' }}>
              <span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 700 }}>TỔNG CÂU TỪNG LÀM SAI</span>
              <div style={{ fontSize: 26, fontWeight: 800, color: '#fff', marginTop: 6 }}>
                {recoveryData?.summary?.total_mistakes_found ?? 0} câu
              </div>
            </div>

            <div className="panel" style={{ padding: '16px 18px' }}>
              <span style={{ fontSize: 11, color: '#ef5f70', fontWeight: 700 }}>CẦN PHỤC HỒI NGAY</span>
              <div style={{ fontSize: 26, fontWeight: 800, color: '#ef5f70', marginTop: 6 }}>
                {recoveryData?.summary?.pending_recovery_count ?? 0} câu
              </div>
            </div>

            <div className="panel" style={{ padding: '16px 18px' }}>
              <span style={{ fontSize: 11, color: '#31d5a0', fontWeight: 700 }}>ĐÃ PHỤC HỒI KIẾN THỨC</span>
              <div style={{ fontSize: 26, fontWeight: 800, color: '#31d5a0', marginTop: 6 }}>
                {recoveryData?.summary?.recovered_count ?? 0} câu
              </div>
            </div>

            <div className="panel" style={{ padding: '16px 18px' }}>
              <span style={{ fontSize: 11, color: '#f5ad52', fontWeight: 700 }}>SỐ LƯỢT ÔN PHỤC HỒI</span>
              <div style={{ fontSize: 26, fontWeight: 800, color: '#f5ad52', marginTop: 6 }}>
                {recoveryData?.summary?.sessions_completed ?? 0} lượt
              </div>
            </div>
          </div>

          {/* Filter Tabs */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <div style={{ display: 'flex', gap: 8 }}>
              {[
                { key: 'all', label: `Tất cả (${(recoveryData?.questions || []).length})` },
                { key: 'pending', label: `Cần ôn tập (${recoveryData?.summary?.pending_recovery_count ?? 0})` },
                { key: 'recovered', label: `Đã nắm vững (${recoveryData?.summary?.recovered_count ?? 0})` }
              ].map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setRecoveryFilter(t.key as any)}
                  style={{
                    padding: '6px 12px',
                    borderRadius: 8,
                    border: '1px solid var(--line)',
                    background: recoveryFilter === t.key ? 'rgba(49,213,160,0.16)' : 'transparent',
                    color: recoveryFilter === t.key ? '#31d5a0' : 'var(--muted)',
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={fetchRecoveryQuestions}
              className="secondary-button"
              style={{ fontSize: 11.5 }}
            >
              <RotateCcw size={13} /> Đồng bộ lại lịch sử sai
            </button>
          </div>

          {/* Mistake Questions List */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {isLoadingRecovery ? (
              <div style={{ textAlign: 'center', padding: 48, color: 'var(--muted)' }}>
                Đang quét lịch sử làm bài và lọc các câu từng trả lời sai...
              </div>
            ) : (recoveryData?.questions || []).length === 0 ? (
              <div
                className="panel"
                style={{
                  textAlign: 'center',
                  padding: '54px 24px',
                  borderRadius: 16,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 12
                }}
              >
                <div
                  style={{
                    width: 58,
                    height: 58,
                    borderRadius: '50%',
                    background: 'rgba(49,213,160,0.12)',
                    display: 'grid',
                    placeItems: 'center',
                    color: '#31d5a0',
                    marginBottom: 4
                  }}
                >
                  <CheckCircle2 size={30} />
                </div>
                <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: '#fff' }}>
                  Bạn chưa có câu hỏi nào cần phục hồi!
                </h3>
                <p style={{ margin: 0, fontSize: 13, color: 'var(--muted)', maxWidth: 520, lineHeight: 1.6 }}>
                  Hệ thống chỉ lưu lại những câu bạn trả lời sai trong các bài kiểm tra thực tế. Khi bạn làm đề và có câu trả lời chưa chính xác, câu hỏi sẽ xuất hiện tại đây kèm phân tích chi tiết để bạn ôn luyện lại.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('exams')}
                  className="primary-button"
                  style={{ marginTop: 8 }}
                >
                  <BookOpen size={15} /> Làm bài kiểm tra ngay
                </button>
              </div>
            ) : (
              (recoveryData?.questions || [])
                .filter((q: any) => {
                  if (recoveryFilter === 'pending') return !q.is_recovered
                  if (recoveryFilter === 'recovered') return q.is_recovered
                  return true
                })
                .map((q: any, idx: number) => (
                  <div
                    key={q.question_id || idx}
                    className="panel"
                    style={{
                      padding: '18px 20px',
                      border: `1px solid ${q.is_recovered ? 'rgba(49,213,160,0.35)' : 'rgba(239,95,112,0.35)'}`
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, flexWrap: 'wrap', gap: 8 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span
                          style={{
                            padding: '3px 9px',
                            borderRadius: 6,
                            background: q.is_recovered ? 'rgba(49,213,160,0.15)' : 'rgba(239,95,112,0.15)',
                            color: q.is_recovered ? '#31d5a0' : '#ef5f70',
                            fontSize: 11,
                            fontWeight: 800
                          }}
                        >
                          {q.is_recovered ? '✓ ĐÃ PHỤC HỒI KIẾN THỨC' : `✗ CẦN ÔN LẠI · SAI ${q.times_wrong || 1} LẦN`}
                        </span>
                        <span style={{ fontSize: 11.5, color: '#a78bfa', fontWeight: 700 }}>
                          {q.subject_name || 'Toán học'} · Nguồn đề: {q.exam_title} ({q.exam_code})
                        </span>
                      </div>
                    </div>

                    <h3 style={{ margin: '0 0 10px', fontSize: 15, color: '#fff', lineHeight: 1.45 }}>
                      {cleanMathText(q.content)}
                    </h3>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, fontSize: 12, padding: '10px 12px', borderRadius: 10, background: 'rgba(255,255,255,0.025)' }}>
                      <span style={{ color: '#ef5f70', fontWeight: 600 }}>
                        Phương án bạn từng chọn sai: <strong>{q.last_chosen_option_key}</strong> ({cleanMathText(q.last_chosen_option_content || '')})
                      </span>
                      {q.is_recovered && (
                        <span style={{ color: '#31d5a0', fontWeight: 700 }}>
                          ✓ Đáp án đúng đã nắm vững: {q.correct_option_key} ({cleanMathText(q.correct_option_content || '')})
                        </span>
                      )}
                    </div>
                  </div>
                ))
            )}
          </div>
        </section>
      )}

      {/* VIEW 2.6: Student Exam History */}
      {activeTab === 'history' && (
        <section className="content-wrap" style={{ maxWidth: 1080, paddingTop: 40 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 22 }}>
            <div>
              <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700, color: '#fff' }}>Lịch sử làm bài của bạn</h2>
              <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--muted)' }}>
                Hệ thống tự động trích xuất các câu sai từ lịch sử này để tạo Bài luyện tập Phục hồi Kiến thức
              </p>
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <button
                type="button"
                onClick={() => setActiveTab('recovery')}
                className="primary-button"
                style={{ background: 'linear-gradient(135deg, #10b981, #059669)' }}
              >
                <BrainCircuit size={15} /> Mở Luyện tập Phục hồi Kiến thức
              </button>
              <button className="secondary-button" onClick={() => setActiveTab('exams')}>
                ← Quay lại danh sách đề
              </button>
            </div>
          </div>

          <div className="panel" style={{ padding: 20 }}>
            {historyList.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '36px 16px', color: 'var(--muted)', fontSize: 13 }}>
                Bạn chưa có lịch sử nộp bài nào hoặc dữ liệu đang được đồng bộ.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {historyList.map((item: any) => {
                  const submittedTime = item.submitted_at || item.created_at || item.createdAt
                  return (
                    <div
                      key={item.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: 12,
                        padding: '14px 16px',
                        borderRadius: 12,
                        background: 'rgba(255,255,255,0.025)',
                        border: '1px solid var(--line)'
                      }}
                    >
                      <div>
                        <strong style={{ fontSize: 14, color: '#fff', display: 'block' }}>
                          {item.exam?.title || 'Đề kiểm tra trực tuyến'} ({item.exam?.code || 'DE_THI'})
                        </strong>
                        <span style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                          Trạng thái: {item.status === 'completed' ? 'Đã hoàn thành' : 'Đang làm'} · Đúng {item.correct_answers_count ?? 0}/{item.exam?.total_questions ?? 5} câu
                          {submittedTime ? ` · ${new Date(submittedTime).toLocaleString('vi-VN')}` : ''}
                        </span>
                        {item.teacher_note && (
                          <div style={{ marginTop: 6, padding: '6px 10px', borderRadius: 8, background: 'rgba(245,173,82,0.1)', border: '1px solid rgba(245,173,82,0.3)', fontSize: 11.5, color: '#fde68a' }}>
                            📝 <strong>Nhận xét GV:</strong> {item.teacher_note}
                          </div>
                        )}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                        <strong style={{ fontSize: 18, color: Number(item.total_score ?? 0) >= 5 ? '#31d5a0' : '#ef5f70' }}>
                          {item.total_score ?? 0} / 10đ
                        </strong>
                        <button
                          type="button"
                          disabled={isLoadingHistoryDetail}
                          onClick={() => handleOpenHistoryDetail(item.id)}
                          className="primary-button"
                          style={{ padding: '7px 12px', fontSize: 11.5 }}
                        >
                          <FileText size={13} /> Xem chi tiết bài làm
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveTab('recovery')
                            fetchRecoveryQuestions()
                          }}
                          className="secondary-button"
                          style={{ fontSize: 11.5 }}
                        >
                          Ôn lại câu sai
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* Modal Chi tiết lượt thi (Đồng nhất 100% với Mobile App) */}
          <AnimatePresence>
            {selectedHistoryAttempt && (
              <div className="modal-overlay" onClick={() => setSelectedHistoryAttempt(null)}>
                <motion.div
                  initial={{ opacity: 0, scale: 0.96, y: 12 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96, y: 12 }}
                  onClick={(e) => e.stopPropagation()}
                  className="panel"
                  style={{
                    width: 'min(860px, 95vw)',
                    maxHeight: '88vh',
                    overflowY: 'auto',
                    padding: '24px 26px',
                    borderRadius: 18
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 16 }}>
                    <div>
                      <span className="eyebrow" style={{ color: '#a78bfa' }}>
                        <History size={13} /> CHI TIẾT BÀI LÀM & LỜI GIẢI
                      </span>
                      <h3 style={{ margin: '4px 0', fontSize: 19, color: '#fff' }}>
                        {selectedHistoryAttempt.exam?.title || 'Đề kiểm tra'} ({selectedHistoryAttempt.exam?.code || 'DE_THI'})
                      </h3>
                      <span style={{ fontSize: 12, color: 'var(--muted)' }}>
                        Điểm đạt: <strong style={{ color: '#31d5a0' }}>{selectedHistoryAttempt.total_score ?? 0}/10đ</strong> · Đúng{' '}
                        {selectedHistoryAttempt.correct_answers_count ?? 0}/{(selectedHistoryAttempt.details || []).length} câu
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedHistoryAttempt(null)}
                      className="secondary-button"
                      style={{ padding: '6px 12px', fontSize: 12 }}
                    >
                      <X size={15} /> Đóng
                    </button>
                  </div>

                  {selectedHistoryAttempt.teacher_note && (
                    <div
                      style={{
                        marginBottom: 16,
                        padding: '10px 14px',
                        borderRadius: 10,
                        background: 'rgba(245,173,82,0.1)',
                        border: '1px solid rgba(245,173,82,0.35)',
                        fontSize: 12.5,
                        color: '#fde68a'
                      }}
                    >
                      📝 <strong>Nhận xét của Giáo viên:</strong> {selectedHistoryAttempt.teacher_note}
                    </div>
                  )}

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                    {(selectedHistoryAttempt.details || []).map((d: any, idx: number) => {
                      const q = d.question || {}
                      const qType = q.question_type || 'single_choice'
                      const isRight = Boolean(d.is_correct)
                      return (
                        <div
                          key={d.id || idx}
                          style={{
                            padding: '14px 16px',
                            borderRadius: 12,
                            background: 'rgba(255,255,255,0.025)',
                            border: `1px solid ${isRight ? 'rgba(49,213,160,0.35)' : Number(d.points_earned) > 0 ? 'rgba(245,173,82,0.35)' : 'rgba(239,95,112,0.32)'}`
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                            <strong style={{ fontSize: 12.5, color: '#fff' }}>
                              CÂU {idx + 1}{' '}
                              <span style={{ color: '#a78bfa', fontWeight: 600, fontSize: 11 }}>
                                · {qType === 'true_false' ? 'Đúng/Sai 4 ý' : qType === 'short_answer' ? 'Trả lời ngắn' : 'Trắc nghiệm'}
                              </span>
                            </strong>
                            <span
                              style={{
                                fontSize: 11,
                                fontWeight: 700,
                                color: isRight ? '#31d5a0' : Number(d.points_earned) > 0 ? '#f5ad52' : '#ef5f70'
                              }}
                            >
                              {isRight
                                ? `✓ ĐÚNG (+${d.points_earned ?? 0}đ)`
                                : Number(d.points_earned) > 0
                                ? `◑ ĐÚNG MỘT PHẦN (+${d.points_earned}đ)`
                                : '✗ CHƯA ĐÚNG'}
                            </span>
                          </div>

                          <p style={{ margin: '0 0 10px', fontSize: 13.5, color: 'var(--text)', lineHeight: 1.5 }}>
                            {cleanMathText(q.content || '')}
                          </p>

                          {q.image_url && (
                            <div className="question-img-wrap" style={{ margin: '8px 0', maxHeight: 220 }}>
                              <img src={q.image_url} alt={`Câu ${idx + 1}`} style={{ maxHeight: 200 }} />
                            </div>
                          )}

                          {qType === 'short_answer' ? (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12 }}>
                              <div style={{ padding: '7px 10px', borderRadius: 7, background: isRight ? 'rgba(49,213,160,0.12)' : 'rgba(239,95,112,0.12)', color: isRight ? '#31d5a0' : '#ef5f70', fontWeight: 700 }}>
                                Bạn điền: <strong>{d.answer_text || '(Bỏ trống)'}</strong>
                              </div>
                              {!isRight && (
                                <div style={{ padding: '7px 10px', borderRadius: 7, background: 'rgba(49,213,160,0.12)', color: '#31d5a0', fontWeight: 700 }}>
                                  ✓ Đáp án đúng: <strong>{q.correct_answer_text || '—'}</strong>
                                </div>
                              )}
                            </div>
                          ) : qType === 'true_false' ? (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                              {(() => {
                                let tfMap: Record<string, boolean> = {}
                                if (d.answer_text) {
                                  try {
                                    tfMap = JSON.parse(d.answer_text)
                                  } catch {}
                                }
                                return [...(q.options || [])]
                                  .sort((a: any, b: any) => String(a.option_key || '').localeCompare(String(b.option_key || '')))
                                  .map((opt: any, sIdx: number) => {
                                    const sKey = (opt.option_key || String.fromCharCode(97 + sIdx)).toLowerCase()
                                    const rightVal = Boolean(opt.is_correct)
                                    const chosenVal = tfMap[opt.id] ?? tfMap[String(opt.id)] ?? tfMap[sKey]
                                    const stmtOk = chosenVal !== undefined && chosenVal === rightVal
                                    return (
                                      <div
                                        key={opt.id || sIdx}
                                        style={{
                                          fontSize: 12,
                                          padding: '7px 10px',
                                          borderRadius: 7,
                                          background: stmtOk ? 'rgba(49,213,160,0.1)' : 'rgba(239,95,112,0.1)',
                                          border: `1px solid ${stmtOk ? 'rgba(49,213,160,0.28)' : 'rgba(239,95,112,0.28)'}`,
                                          display: 'flex',
                                          justifyContent: 'space-between',
                                          gap: 8,
                                          flexWrap: 'wrap'
                                        }}
                                      >
                                        <span><strong style={{ color: '#c4b5fd' }}>{sKey})</strong> {cleanMathText(opt.content)}</span>
                                        <span style={{ fontWeight: 700, color: stmtOk ? '#31d5a0' : '#ef5f70' }}>
                                          {stmtOk ? '✓ ' : '✗ '}Bạn chọn: {chosenVal === true ? 'Đúng' : chosenVal === false ? 'Sai' : 'Bỏ trống'} · Đáp án: {rightVal ? 'Đúng' : 'Sai'}
                                        </span>
                                      </div>
                                    )
                                  })
                              })()}
                            </div>
                          ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                              {(q.options || []).map((o: any, oIdx: number) => {
                                const isChosen = d.selected_option_id === o.id
                                const isOptRight = Boolean(o.is_correct)
                                return (
                                  <div
                                    key={o.id || oIdx}
                                    style={{
                                      fontSize: 12,
                                      padding: '6px 10px',
                                      borderRadius: 7,
                                      background: isOptRight ? 'rgba(49,213,160,0.12)' : isChosen ? 'rgba(239,95,112,0.1)' : 'transparent',
                                      color: isOptRight ? '#31d5a0' : isChosen ? '#ef5f70' : 'var(--muted)',
                                      display: 'flex',
                                      alignItems: 'center',
                                      gap: 8
                                    }}
                                  >
                                    <strong>{o.option_key || String.fromCharCode(65 + oIdx)}.</strong>
                                    <span>{cleanMathText(o.content)}</span>
                                    {isOptRight && <span style={{ marginLeft: 'auto', fontWeight: 700, fontSize: 10 }}>[ĐÁP ÁN ĐÚNG]</span>}
                                    {isChosen && !isOptRight && <span style={{ marginLeft: 'auto', fontWeight: 700, fontSize: 10 }}>[BẠN CHỌN]</span>}
                                  </div>
                                )
                              })}
                            </div>
                          )}

                          {(q.explanation || q.explanation_image_url) && (
                            <div style={{ marginTop: 8, padding: '8px 10px', background: 'rgba(139,124,246,0.08)', borderRadius: 7, borderLeft: '3px solid #8b7cf6', fontSize: 11.5 }}>
                              {q.explanation && <div><strong style={{ color: '#fff' }}>Lời giải:</strong> {cleanMathText(q.explanation)}</div>}
                              {q.explanation_image_url && (
                                <img src={q.explanation_image_url} alt="Lời giải" style={{ maxHeight: 170, marginTop: 6 }} />
                              )}
                            </div>
                          )}

                          {/* AI 3-Mode Explanation */}
                          <div style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                            <span style={{ fontSize: 10.5, color: '#a78bfa', fontWeight: 700 }}>✨ Giải thích AI:</span>
                            {[
                              { mode: 'short', label: 'Ngắn gọn' },
                              { mode: 'detailed', label: 'Chi tiết' },
                              { mode: 'step_by_step', label: 'Từng bước' }
                            ].map((m) => (
                              <button
                                key={m.mode}
                                type="button"
                                disabled={aiExplanations[Number(q.id)]?.loading}
                                onClick={() =>
                                  handleExplainQuestionWithAI(
                                    {
                                      question_id: q.id,
                                      question_type: qType,
                                      content: q.content,
                                      options: q.options || [],
                                      correct_option_id: (q.options || []).find((o: any) => o.is_correct)?.id,
                                      selected_option_id: d.selected_option_id,
                                      answer_text: d.answer_text,
                                      correct_answer_text: q.correct_answer_text,
                                      explanation: q.explanation
                                    },
                                    m.mode as any
                                  )
                                }
                                style={{
                                  padding: '3px 9px',
                                  borderRadius: 6,
                                  border: '1px solid rgba(139,124,246,0.35)',
                                  background:
                                    aiExplanations[Number(q.id)]?.mode === m.mode
                                      ? 'rgba(139,124,246,0.28)'
                                      : 'rgba(139,124,246,0.08)',
                                  color: '#d6d1ff',
                                  fontSize: 10.5,
                                  fontWeight: 600,
                                  cursor: 'pointer'
                                }}
                              >
                                {m.label}
                              </button>
                            ))}
                          </div>

                          {aiExplanations[Number(q.id)] && (
                            <div style={{ marginTop: 8, padding: '8px 10px', borderRadius: 7, background: 'rgba(49,213,160,0.08)', border: '1px solid rgba(49,213,160,0.28)', fontSize: 11.5, color: '#e2e8f0', whiteSpace: 'pre-line', lineHeight: 1.5 }}>
                              {aiExplanations[Number(q.id)].loading
                                ? '✨ AI đang soạn lời giải cho bạn...'
                                : aiExplanations[Number(q.id)].text}
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </motion.div>
              </div>
            )}
          </AnimatePresence>
        </section>
      )}

      {/* VIEW 3: Wallet & History Modal */}
      {activeTab === 'wallet' && (
        <section className="content-wrap" style={{ maxWidth: 1000, paddingTop: 40 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
            <div>
              <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700, color: '#fff' }}>Ví thưởng & Lịch sử học tập</h2>
              <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--muted)' }}>Theo dõi điểm tích lũy và số dư xu thưởng của bạn</p>
            </div>
            <button className="secondary-button" onClick={() => setActiveTab('exams')}>← Quay lại danh sách đề</button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 30 }}>
            <div style={{ padding: '24px', background: 'rgba(245,173,82,0.1)', border: '1px solid rgba(245,173,82,0.3)', borderRadius: 16 }}>
              <span style={{ fontSize: 12, color: '#f5ad52', fontWeight: 600 }}>SỐ DƯ VÍ XU THƯỞNG</span>
              <div style={{ fontSize: 32, fontWeight: 800, color: '#f5ad52', margin: '8px 0' }}>
                🪙 {user?.wallet_coins ?? walletData.balance?.wallet_coins ?? 80} xu
              </div>
              <p style={{ margin: 0, fontSize: 11, color: 'var(--muted)' }}>Dùng để đổi quà và mở khóa biểu tượng thành tích</p>
            </div>

            <div style={{ padding: '24px', background: 'rgba(139,124,246,0.1)', border: '1px solid rgba(139,124,246,0.3)', borderRadius: 16 }}>
              <span style={{ fontSize: 12, color: '#8b7cf6', fontWeight: 600 }}>ĐIỂM TÍCH LŨY RÈN LUYỆN</span>
              <div style={{ fontSize: 32, fontWeight: 800, color: '#8b7cf6', margin: '8px 0' }}>
                ⭐ {user?.reward_points ?? walletData.balance?.reward_points ?? 40} điểm
              </div>
              <p style={{ margin: 0, fontSize: 11, color: 'var(--muted)' }}>Đóng góp vào bảng xếp hạng thành tích của lớp và trường</p>
            </div>
          </div>

          <div className="panel" style={{ padding: '20px' }}>
            <h3 style={{ margin: '0 0 14px', fontSize: 15, fontWeight: 600 }}>Lịch sử biến động gần đây</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {(walletData.transactions || [
                { id: 1, type: 'coins', amount: 40, reason: 'Thưởng hoàn thành đề thi DE_TOAN_10_01 (4 câu đúng)', created_at: 'Hôm nay' },
                { id: 2, type: 'points', amount: 20, reason: 'Điểm tích lũy đề thi DE_TOAN_10_01', created_at: 'Hôm nay' }
              ]).map((t: any) => (
                <div key={t.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '12px 14px', background: 'rgba(255,255,255,0.025)', borderRadius: 10, border: '1px solid var(--line)' }}>
                  <div>
                    <strong style={{ fontSize: 12, color: '#fff', display: 'block' }}>{t.reason}</strong>
                    <span style={{ fontSize: 10, color: 'var(--muted)' }}>Giao dịch tự động</span>
                  </div>
                  <span style={{ color: t.type === 'coins' ? '#f5ad52' : '#8b7cf6', fontWeight: 700, fontSize: 13 }}>
                    +{t.amount} {t.type === 'coins' ? 'xu 🪙' : 'điểm ⭐'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Submission Result Celebration Overlay */}
      {submissionResult && (
        <div className="result-overlay">
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="result-card"
          >
            <div className="result-icon">
              <Trophy size={28} />
            </div>

            <span className="eyebrow" style={{ justifyContent: 'center', color: '#48dbb0' }}>
              HOÀN THÀNH BÀI THI XUẤT SẮC!
            </span>

            <h2>Chúc mừng bạn đã nộp bài thành công</h2>
            <p>Hệ thống đã tự động chấm điểm và ghi nhận vào hồ sơ cá nhân của bạn.</p>

            <div className="result-stats">
              <div>
                <strong style={{ color: '#48dbb0' }}>{submissionResult.total_score} / 10</strong>
                <span>Điểm số ({submissionResult.correct_answers_count}/{submissionResult.total_questions || 5} câu đúng)</span>
              </div>
              <div>
                <strong style={{ color: '#f5ad52' }}>+{submissionResult.earned_coins || 40}</strong>
                <span>Xu thưởng 🪙</span>
              </div>
              <div>
                <strong style={{ color: '#8b7cf6' }}>+{submissionResult.earned_points || 20}</strong>
                <span>Điểm thưởng ⭐</span>
              </div>
            </div>

            {submissionResult.questions_result && submissionResult.questions_result.length > 0 && (
              <button
                type="button"
                onClick={() => setShowReviewSolutions(!showReviewSolutions)}
                className="secondary-button"
                style={{ width: '100%', justifyContent: 'center', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 6 }}
              >
                <BookOpen size={15} />
                <span>{showReviewSolutions ? 'Thu gọn lời giải chi tiết' : 'Xem đáp án & lời giải chi tiết (kèm hình)'}</span>
              </button>
            )}

            {showReviewSolutions && submissionResult.questions_result && (
              <div style={{ maxHeight: 380, overflowY: 'auto', textAlign: 'left', marginBottom: 16, display: 'flex', flexDirection: 'column', gap: 12, paddingRight: 4 }}>
                {submissionResult.questions_result.map((res: any, rIdx: number) => (
                  <div
                    key={res.question_id || rIdx}
                    style={{
                      background: 'rgba(255,255,255,0.03)',
                      border: `1px solid ${res.is_correct ? 'rgba(49,213,160,0.3)' : 'rgba(239,95,112,0.3)'}`,
                      borderRadius: 10,
                      padding: '12px 14px'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <strong style={{ fontSize: 12, color: '#fff' }}>CÂU {rIdx + 1}</strong>
                        <span style={{ fontSize: 10, color: '#a78bfa', fontWeight: 600 }}>
                          {res.question_type === 'true_false'
                            ? '· Đúng/Sai 4 ý'
                            : res.question_type === 'short_answer'
                            ? '· Trả lời ngắn'
                            : '· Trắc nghiệm'}
                        </span>
                      </div>
                      <span
                        style={{
                          fontSize: 10,
                          fontWeight: 700,
                          color: res.is_correct
                            ? '#31d5a0'
                            : Number(res.points_earned) > 0
                            ? '#f5ad52'
                            : '#ef5f70'
                        }}
                      >
                        {(() => {
                          if (res.question_type === 'true_false' && Array.isArray(res.tf_breakdown)) {
                            const rightCnt = res.tf_breakdown.filter((s: any) =>
                              s.is_stmt_correct !== undefined ? Boolean(s.is_stmt_correct) : Boolean(s.is_correct)
                            ).length
                            const totalCnt = res.tf_breakdown.length || 4
                            if (res.is_correct) return `✓ ĐÚNG ${rightCnt}/${totalCnt} Ý (+${res.points_earned}đ)`
                            if (Number(res.points_earned) > 0) return `◑ ĐÚNG ${rightCnt}/${totalCnt} Ý (+${res.points_earned}đ)`
                            return `✗ ĐÚNG ${rightCnt}/${totalCnt} Ý (0đ)`
                          }
                          return res.is_correct
                            ? `✓ ĐÚNG (+${res.points_earned}đ)`
                            : Number(res.points_earned) > 0
                            ? `◑ ĐÚNG MỘT PHẦN (+${res.points_earned}đ)`
                            : '✗ CHƯA CHÍNH XÁC'
                        })()}
                      </span>
                    </div>

                    <p style={{ margin: '0 0 8px', fontSize: 12, color: '#d0d5e2' }}>{cleanMathText(res.content)}</p>

                    {/* Question image */}
                    {res.image_url && (
                      <div className="question-img-wrap" style={{ margin: '8px 0', maxHeight: 200 }}>
                        <img src={res.image_url} alt={`Câu ${rIdx + 1}`} style={{ maxHeight: 190 }} />
                      </div>
                    )}

                    {/* Answer breakdown by type */}
                    {res.question_type === 'short_answer' ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 5, margin: '8px 0', fontSize: 11.5 }}>
                        <div
                          style={{
                            padding: '6px 10px',
                            borderRadius: 7,
                            background: res.is_correct ? 'rgba(49,213,160,0.12)' : 'rgba(239,95,112,0.12)',
                            color: res.is_correct ? '#31d5a0' : '#ef5f70',
                            fontWeight: 700
                          }}
                        >
                          Câu trả lời của bạn: <strong>{res.answer_text || '(Bỏ trống)'}</strong>
                        </div>
                        {!res.is_correct && (
                          <div
                            style={{
                              padding: '6px 10px',
                              borderRadius: 7,
                              background: 'rgba(49,213,160,0.12)',
                              color: '#31d5a0',
                              fontWeight: 700
                            }}
                          >
                            Đáp án đúng: <strong>{res.correct_answer_text || '—'}</strong>
                          </div>
                        )}
                      </div>
                    ) : res.question_type === 'true_false' ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 5, margin: '8px 0' }}>
                        {(res.tf_breakdown || res.options || []).map((st: any, sIdx: number) => {
                          const sKey = (st.option_key || String.fromCharCode(97 + sIdx)).toLowerCase()
                          const rightVal =
                            st.expected !== undefined
                              ? Boolean(st.expected)
                              : st.correct_choice !== undefined
                              ? Boolean(st.correct_choice)
                              : Boolean(st.is_correct)
                          const chosenVal =
                            st.selected !== undefined
                              ? st.selected
                              : st.student_choice !== undefined
                              ? st.student_choice
                              : tfAnswers[Number(res.question_id)]?.[st.option_id || st.id]
                          const stmtOk =
                            st.is_stmt_correct !== undefined
                              ? Boolean(st.is_stmt_correct)
                              : chosenVal !== null && chosenVal !== undefined && Boolean(chosenVal) === rightVal
                          return (
                            <div
                              key={st.option_id || st.id || sIdx}
                              style={{
                                fontSize: 11,
                                padding: '6px 9px',
                                borderRadius: 6,
                                background: stmtOk ? 'rgba(49,213,160,0.1)' : 'rgba(239,95,112,0.1)',
                                border: `1px solid ${stmtOk ? 'rgba(49,213,160,0.28)' : 'rgba(239,95,112,0.28)'}`,
                                display: 'flex',
                                alignItems: 'center',
                                gap: 8,
                                flexWrap: 'wrap'
                              }}
                            >
                              <strong style={{ color: '#c4b5fd' }}>{sKey})</strong>
                              <span style={{ flex: 1, color: '#e2e8f0' }}>{cleanMathText(st.content)}</span>
                              <span style={{ fontWeight: 700, color: stmtOk ? '#31d5a0' : '#ef5f70', fontSize: 10 }}>
                                {stmtOk ? '✓ ' : '✗ '}Bạn chọn: {chosenVal === true ? 'Đúng' : chosenVal === false ? 'Sai' : 'Bỏ trống'} · Đáp án: {rightVal ? 'Đúng' : 'Sai'}
                              </span>
                            </div>
                          )
                        })}
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, margin: '8px 0' }}>
                        {(res.options || []).map((o: any) => {
                          const isChosen = res.selected_option_id === o.id
                          const isRight = res.correct_option_id === o.id
                          return (
                            <div
                              key={o.id}
                              style={{
                                fontSize: 11,
                                padding: '5px 8px',
                                borderRadius: 6,
                                background: isRight ? 'rgba(49,213,160,0.12)' : isChosen ? 'rgba(239,95,112,0.1)' : 'transparent',
                                color: isRight ? '#31d5a0' : isChosen ? '#ef5f70' : 'var(--muted)',
                                display: 'flex',
                                alignItems: 'center',
                                gap: 6
                              }}
                            >
                              <strong>{o.option_key}.</strong>
                              <span>{cleanMathText(o.content)}</span>
                              {isRight && <span style={{ marginLeft: 'auto', fontWeight: 700, fontSize: 9 }}>[ĐÁP ÁN ĐÚNG]</span>}
                              {isChosen && !isRight && <span style={{ marginLeft: 'auto', fontWeight: 700, fontSize: 9 }}>[BẠN CHỌN]</span>}
                            </div>
                          )
                        })}
                      </div>
                    )}

                    {/* Explanation text & image */}
                    {(res.explanation || res.explanation_image_url) && (
                      <div style={{ marginTop: 8, padding: '8px 10px', background: 'rgba(139,124,246,0.08)', borderRadius: 7, borderLeft: '3px solid #8b7cf6', fontSize: 11 }}>
                        {res.explanation && <div><strong style={{ color: '#fff' }}>Hướng dẫn giải:</strong> {cleanMathText(res.explanation)}</div>}
                        {res.explanation_image_url && (
                          <div className="explanation-img-wrap" style={{ marginTop: 6 }}>
                            <span style={{ fontSize: 9, color: '#a99bff', fontWeight: 600, display: 'block', marginBottom: 4 }}>Hình minh họa lời giải:</span>
                            <img src={res.explanation_image_url} alt="Hình minh họa lời giải" style={{ maxHeight: 170 }} />
                          </div>
                        )}
                      </div>
                    )}

                    {/* AI 3-Mode Explanation Buttons */}
                    <div style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                      <span style={{ fontSize: 10, color: '#a78bfa', fontWeight: 700 }}>✨ Giải thích AI:</span>
                      {[
                        { mode: 'short', label: 'Ngắn gọn' },
                        { mode: 'detailed', label: 'Chi tiết' },
                        { mode: 'step_by_step', label: 'Từng bước' }
                      ].map((m) => (
                        <button
                          key={m.mode}
                          type="button"
                          disabled={aiExplanations[Number(res.question_id)]?.loading}
                          onClick={() => handleExplainQuestionWithAI(res, m.mode as any)}
                          style={{
                            padding: '3px 9px',
                            borderRadius: 6,
                            border: '1px solid rgba(139,124,246,0.35)',
                            background:
                              aiExplanations[Number(res.question_id)]?.mode === m.mode
                                ? 'rgba(139,124,246,0.28)'
                                : 'rgba(139,124,246,0.08)',
                            color: '#d6d1ff',
                            fontSize: 10.5,
                            fontWeight: 600,
                            cursor: 'pointer'
                          }}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>

                    {aiExplanations[Number(res.question_id)] && (
                      <div style={{ marginTop: 8, padding: '8px 10px', borderRadius: 7, background: 'rgba(49,213,160,0.08)', border: '1px solid rgba(49,213,160,0.28)', fontSize: 11.5, color: '#e2e8f0', whiteSpace: 'pre-line', lineHeight: 1.5 }}>
                        {aiExplanations[Number(res.question_id)].loading
                          ? '✨ AI đang soạn lời giải cho bạn...'
                          : (
                            <>
                              <strong style={{ color: '#31d5a0', display: 'block', marginBottom: 3 }}>
                                ✨ AI ({aiExplanations[Number(res.question_id)].modeLabel || 'Giải thích'}):
                              </strong>
                              {aiExplanations[Number(res.question_id)].text}
                            </>
                          )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            <button
              className="primary-button"
              onClick={() => {
                setSubmissionResult(null)
                setShowReviewSolutions(false)
                setActiveTab('exams')
              }}
              style={{ width: '100%', justifyContent: 'center' }}
            >
              Quay lại danh sách đề thi <ArrowRight size={16} />
            </button>
          </motion.div>
        </div>
      )}

      {/* ==================== MODAL NHẬP MÃ PIN CA THI & KHÓA 1 THIẾT BỊ ==================== */}
      <AnimatePresence>
        {pinModalExam && (
          <div className="modal-overlay" onClick={() => !isStartingExam && setPinModalExam(null)}>
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 15 }}
              onClick={(e) => e.stopPropagation()}
              style={{
                width: '100%',
                maxWidth: 460,
                background: 'linear-gradient(145deg, #13192b 0%, #0d1220 100%)',
                border: '1px solid rgba(139, 124, 246, 0.45)',
                borderRadius: 20,
                padding: '26px 26px 22px',
                boxShadow: '0 24px 60px rgba(0, 0, 0, 0.65)',
                color: '#fff'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: 12,
                      background: 'linear-gradient(135deg, #f59e0b, #d97706)',
                      display: 'grid',
                      placeItems: 'center',
                      color: '#fff',
                      boxShadow: '0 8px 20px rgba(245, 158, 11, 0.35)'
                    }}
                  >
                    <KeyRound size={22} />
                  </div>
                  <div>
                    <span style={{ fontSize: 10, fontWeight: 800, color: '#fbbf24', letterSpacing: 0.6 }}>
                      BẢO MẬT CA THI & CHỐNG THI HỘ
                    </span>
                    <h3 style={{ margin: '2px 0 0', fontSize: 17, fontWeight: 800 }}>
                      Nhập Mã PIN Ca Thi
                    </h3>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPinModalExam(null)}
                  style={{ background: 'transparent', border: 0, color: '#94a3b8', cursor: 'pointer', padding: 4 }}
                >
                  <X size={18} />
                </button>
              </div>

              <div
                style={{
                  padding: '12px 14px',
                  borderRadius: 12,
                  background: 'rgba(255, 255, 255, 0.03)',
                  border: '1px solid rgba(255, 255, 255, 0.08)',
                  marginBottom: 16
                }}
              >
                <div style={{ fontSize: 11, color: '#a99bff', fontWeight: 700, marginBottom: 3 }}>
                  {pinModalExam.code} · Thời gian: {pinModalExam.duration_minutes} phút
                </div>
                <div style={{ fontSize: 14, fontWeight: 700, color: '#f8fafc' }}>
                  {pinModalExam.title}
                </div>
              </div>

              {/* Single-Device Lock Notice */}
              <div
                style={{
                  padding: '10px 12px',
                  borderRadius: 10,
                  background: 'rgba(56, 189, 248, 0.08)',
                  border: '1px solid rgba(56, 189, 248, 0.28)',
                  marginBottom: 16,
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 10
                }}
              >
                <Smartphone size={18} color="#38bdf8" style={{ flexShrink: 0, marginTop: 2 }} />
                <div style={{ fontSize: 11.5, color: '#bae6fd', lineHeight: 1.45 }}>
                  <strong style={{ color: '#fff' }}>Cơ chế khóa 1 thiết bị duy nhất:</strong> Ngay khi xác thực mã PIN, tài khoản của bạn sẽ được khóa cố định trên thiết bị <strong style={{ color: '#38bdf8' }}>{getDeviceName()}</strong>. Mọi đăng nhập mở đề từ máy thứ 2 bên ngoài sẽ bị chặn tự động để chống làm hộ bài.
                </div>
              </div>

              <div style={{ marginBottom: 16 }}>
                <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, fontWeight: 700, color: '#cbd5e1', marginBottom: 8 }}>
                  <span>Mã PIN 6 chữ số do Giáo viên cung cấp:</span>
                  <button
                    type="button"
                    onClick={() => {
                      const defaultPin = String(((Number(pinModalExam.exam_id || 1) * 13579 + 1 * 24680 + 102938) % 900000) + 100000)
                      setEnteredPin(defaultPin)
                      setPinError(null)
                    }}
                    style={{
                      border: '1px solid rgba(251, 191, 36, 0.35)',
                      background: 'rgba(251, 191, 36, 0.1)',
                      color: '#fbbf24',
                      borderRadius: 6,
                      padding: '2px 8px',
                      fontSize: 10.5,
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                    title="Điền nhanh mã PIN mặc định của ca thi (Dành cho Demo)"
                  >
                    ⚡ Điền PIN mẫu ({String(((Number(pinModalExam.exam_id || 1) * 13579 + 1 * 24680 + 102938) % 900000) + 100000)})
                  </button>
                </label>

                <input
                  type="text"
                  maxLength={6}
                  value={enteredPin}
                  onChange={(e) => {
                    setEnteredPin(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))
                    setPinError(null)
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && enteredPin.length >= 4 && !isStartingExam) {
                      handleStartExam(pinModalExam.exam_id, enteredPin, pinModalExam)
                    }
                  }}
                  placeholder="Nhập 6 chữ số (VD: 241197)"
                  autoFocus
                  style={{
                    width: '100%',
                    padding: '13px 16px',
                    borderRadius: 12,
                    border: pinError ? '1.5px solid #ef4444' : '1.5px solid rgba(139, 124, 246, 0.5)',
                    background: 'rgba(10, 14, 26, 0.9)',
                    color: '#fbbf24',
                    fontSize: 22,
                    fontWeight: 800,
                    letterSpacing: 8,
                    textAlign: 'center',
                    outline: 'none'
                  }}
                />

                {pinError && (
                  <div
                    style={{
                      marginTop: 10,
                      padding: '9px 12px',
                      borderRadius: 8,
                      background: 'rgba(239, 68, 68, 0.14)',
                      border: '1px solid rgba(239, 68, 68, 0.4)',
                      color: '#fca5a5',
                      fontSize: 12,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8
                    }}
                  >
                    <AlertTriangle size={15} color="#f87171" style={{ flexShrink: 0 }} />
                    <span>{pinError}</span>
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', gap: 10 }}>
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => setPinModalExam(null)}
                  disabled={isStartingExam}
                  style={{ flex: 1, justifyContent: 'center' }}
                >
                  Hủy bỏ
                </button>
                <button
                  type="button"
                  className="primary-button"
                  disabled={!enteredPin.trim() || isStartingExam}
                  onClick={() => handleStartExam(pinModalExam.exam_id, enteredPin, pinModalExam)}
                  style={{
                    flex: 1.5,
                    justifyContent: 'center',
                    background: 'linear-gradient(135deg, #f59e0b, #d97706)',
                    opacity: !enteredPin.trim() || isStartingExam ? 0.6 : 1
                  }}
                >
                  <Lock size={15} />
                  <span>{isStartingExam ? 'Đang xác thực...' : 'Xác nhận PIN & Mở đề'}</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      </section>
    </main>
  )
}
