import { getApiClient } from './client'
import { getOrCreateDeviceId } from '../utils/device'

export const studentApi = {
  // 1. Xác thực đăng nhập
  login: async (credentials: { username?: string; student_code?: string; password: string }) => {
    const client = await getApiClient()
    const res = await client.post('/auth/student/login', credentials)
    return res.data
  },

  getProfile: async () => {
    const client = await getApiClient()
    const res = await client.get('/student/profile')
    return res.data
  },

  // 2. Danh sách bài thi được giao cho lớp học sinh
  getAvailableExams: async () => {
    const client = await getApiClient()
    const res = await client.get('/student/exams')
    return res.data
  },

  // 3. Bắt đầu ca thi (Kiểm tra PIN 6 số & Khóa 1 Thiết Bị Duy Nhất Anti-Proxy)
  startExam: async (examId: number, pinCode?: string) => {
    const client = await getApiClient()
    const deviceId = await getOrCreateDeviceId()
    const res = await client.get(`/student/exams/${examId}/start`, {
      params: {
        ...(pinCode ? { pin: pinCode } : {}),
        device_id: deviceId,
        device_name: `EduTest Mobile (${deviceId.slice(0, 8)})`
      }
    })
    return res.data
  },

  // 4. Nộp bài thi
  submitExam: async (
    examId: number,
    payload: {
      attempt_id?: number
      answers: Array<{
        question_id: number
        selected_option_id?: number | null
        answer_text?: string | null
        tf_answers?: Record<string, boolean>
      }>
      duration_seconds?: number
      cheatWarnings?: number
    }
  ) => {
    const client = await getApiClient()
    const res = await client.post(`/student/exams/${examId}/submit`, payload)
    return res.data
  },

  // 5. Lịch sử bài thi
  getHistory: async () => {
    const client = await getApiClient()
    const res = await client.get('/student/history')
    return res.data
  },

  // 6. Chi tiết kết quả 1 lượt thi
  getAttemptDetail: async (attemptId: number) => {
    const client = await getApiClient()
    const res = await client.get(`/student/attempts/${attemptId}`)
    return res.data
  },

  // 7. Phục hồi kiến thức thông minh (Mistake Bank)
  getRecovery: async () => {
    const client = await getApiClient()
    const res = await client.get('/student/recovery')
    return res.data
  },

  // 8. Nộp bài luyện tập phục hồi kiến thức
  submitRecovery: async (payload: {
    answers: Array<{
      question_id: number
      selected_option_id?: number | null
      answer_text?: string | null
      tf_answers?: Record<string, boolean>
    }>
  }) => {
    const client = await getApiClient()
    const res = await client.post('/student/recovery/submit', payload)
    return res.data
  },

  // 9. Ví EduCoins & EduPoints
  getWallet: async () => {
    const client = await getApiClient()
    const res = await client.get('/student/wallet')
    return res.data
  },

  // 10. Chatbot Trợ lý AI Ôn thi
  sendChatMessage: async (params: string | { message: string; history?: any[]; userName?: string; userRole?: string }) => {
    const client = await getApiClient()
    const payload = typeof params === 'string'
      ? { message: params, userRole: 'student' }
      : {
          message: params.message,
          history: params.history || [],
          userRole: params.userRole || 'student',
          userName: params.userName || 'Học sinh'
        }
    const res = await client.post('/chat', payload)
    return res.data
  },

  // 11. Dashboard học tập cá nhân (Điểm TB, thời gian TB, huy hiệu, chủ đề yếu, lịch thi)
  getDashboard: async () => {
    const client = await getApiClient()
    const res = await client.get('/student/dashboard')
    return res.data
  },

  // 12. Luyện tập chủ động theo Chủ đề & Mức độ khó
  getPracticeOptions: async () => {
    const client = await getApiClient()
    const res = await client.get('/student/practice/options')
    return res.data
  },

  generatePractice: async (params: {
    subject_id?: number | string | null
    topic?: string
    difficulty?: string
    count?: number
  }) => {
    const client = await getApiClient()
    const res = await client.post('/student/practice/generate', params)
    return res.data
  },

  submitPractice: async (payload: {
    title?: string
    answers: Array<{
      question_id: number
      selected_option_id?: number | null
      answer_text?: string | null
      tf_answers?: Record<string, boolean>
    }>
  }) => {
    const client = await getApiClient()
    const res = await client.post('/student/practice/submit', payload)
    return res.data
  },

  // 13. Ghi log cảnh báo gian lận vào DB
  recordCheatLog: async (payload: { exam_id: number; event_type?: string; reason?: string }) => {
    const client = await getApiClient()
    const res = await client.post('/student/cheat-log', payload)
    return res.data
  },

  // 14. AI Giải thích đáp án theo 3 chế độ (short / detailed / step_by_step)
  explainQuestion: async (payload: {
    question_content: string
    options?: any[]
    correct_option?: string
    selected_option?: string
    existing_explanation?: string
    mode: 'short' | 'detailed' | 'step_by_step'
  }) => {
    const client = await getApiClient()
    const res = await client.post('/chat/explain-question', payload)
    return res.data
  },

  // 15. AI Phân tích lỗ hổng kiến thức & Lộ trình ôn tập cá nhân hóa
  getStudyRoadmap: async () => {
    const client = await getApiClient()
    const res = await client.post('/chat/study-roadmap', {})
    return res.data
  },

  // 16. Lấy lịch sử thông báo từ Giáo viên (đồng bộ với Web)
  getBroadcasts: async (params?: { examId?: number; classId?: number; studentId?: number }) => {
    const client = await getApiClient()
    const res = await client.get('/monitor/broadcasts', { params })
    return res.data
  }
}

