import React, { createContext, useContext, useEffect, useState } from 'react'
import { io, Socket } from 'socket.io-client'
import { getSocketUrl } from '../constants/config'
import { studentApi } from '../api/student.api'
import { useAuth } from './AuthContext'

export interface BroadcastNotification {
  id?: string
  title?: string
  sender_name?: string
  senderName?: string
  studentId?: number | null
  message: string
  level?: 'info' | 'warning' | 'urgent'
  timestamp?: string
  pinCode?: string
}

interface SocketContextType {
  socket: Socket | null
  isConnected: boolean
  activeBroadcast: BroadcastNotification | null
  broadcasts: BroadcastNotification[]
  unreadBroadcastCount: number
  markBroadcastsRead: () => void
  refreshBroadcasts: () => Promise<void>
  dismissBroadcast: () => void
  joinExamRoom: (examId: number, classId: number) => void
  leaveExamRoom: (examId: number, classId: number) => void
  reportCheatingWarning: (examId: number, reason: string, count: number) => void
}

const SocketContext = createContext<SocketContextType>({} as SocketContextType)

export const SocketProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, token } = useAuth()
  const [socket, setSocket] = useState<Socket | null>(null)
  const [isConnected, setIsConnected] = useState(false)
  const [activeBroadcast, setActiveBroadcast] = useState<BroadcastNotification | null>(null)
  const [broadcasts, setBroadcasts] = useState<BroadcastNotification[]>([])
  const [unreadBroadcastCount, setUnreadBroadcastCount] = useState(0)

  const refreshBroadcasts = async () => {
    if (!user?.id) return
    const classId = user.classroom_id || (user as any)?.class_id || 1
    try {
      const res = await studentApi.getBroadcasts({ classId, studentId: user.id })
      if (Array.isArray(res?.data)) {
        setBroadcasts(res.data)
      }
    } catch {}
  }

  useEffect(() => {
    let newSocket: Socket | null = null

    const initSocket = async () => {
      if (!token || !user) {
        setBroadcasts([])
        setUnreadBroadcastCount(0)
        return
      }

      refreshBroadcasts()

      const socketUrl = await getSocketUrl()
      const classId = user.classroom_id || (user as any)?.class_id || 1

      newSocket = io(socketUrl, {
        transports: ['websocket', 'polling'],
        auth: { token }
      })

      newSocket.on('connect', () => {
        setIsConnected(true)
        newSocket?.emit('join_student_channel', {
          classId,
          studentId: user.id,
          name: user.full_name
        })
      })

      newSocket.on('disconnect', () => {
        setIsConnected(false)
      })

      const handleIncomingBroadcast = (data: any) => {
        if (data?.studentId && Number(data.studentId) !== Number(user.id)) {
          return
        }
        const normalized: BroadcastNotification = {
          id: data?.id || String(Date.now()),
          title: data?.title,
          sender_name: data?.senderName || data?.sender_name || 'Giáo viên coi thi',
          senderName: data?.senderName || data?.sender_name || 'Giáo viên coi thi',
          studentId: data?.studentId ?? null,
          message: data?.message || data?.text || 'Thông báo từ giáo viên',
          level: data?.level || 'info',
          timestamp: data?.timestamp || new Date().toISOString(),
          pinCode: data?.pinCode
        }
        setBroadcasts((prev) => {
          if (normalized.id && prev.some((b) => b.id === normalized.id)) return prev
          return [normalized, ...prev].slice(0, 30)
        })
        setActiveBroadcast(normalized)
        setUnreadBroadcastCount((prev) => prev + 1)
      }

      // Đồng bộ cả 2 tên sự kiện với Web & Backend Socket.IO
      newSocket.on('teacher_broadcast', handleIncomingBroadcast)
      newSocket.on('exam_broadcast', handleIncomingBroadcast)

      setSocket(newSocket)
    }

    initSocket()

    return () => {
      if (newSocket) {
        newSocket.disconnect()
      }
    }
  }, [token, user?.id])

  const dismissBroadcast = () => {
    setActiveBroadcast(null)
  }

  const markBroadcastsRead = () => {
    setUnreadBroadcastCount(0)
  }

  const joinExamRoom = (examId: number, classId: number) => {
    if (!socket || !user) return
    socket.emit('join_monitor_room', {
      examId,
      classId,
      studentId: user.id,
      role: 'student',
      name: user.full_name
    })
    socket.emit('join_student_channel', {
      classId,
      studentId: user.id,
      examId,
      name: user.full_name
    })
  }

  const leaveExamRoom = (examId: number, classId: number) => {
    if (!socket || !user) return
    socket.emit('leave_monitor_room', {
      examId,
      classId
    })
  }

  const reportCheatingWarning = (examId: number, reason: string, count: number) => {
    if (!socket || !user) return
    const classId = user.classroom_id || (user as any)?.class_id || 1
    socket.emit('student_cheat_warning', {
      examId,
      classId,
      student_id: user.id,
      student_code: user.student_code,
      full_name: user.full_name,
      reason,
      warningCount: count,
      timestamp: new Date().toISOString()
    })
  }

  return (
    <SocketContext.Provider
      value={{
        socket,
        isConnected,
        activeBroadcast,
        broadcasts,
        unreadBroadcastCount,
        markBroadcastsRead,
        refreshBroadcasts,
        dismissBroadcast,
        joinExamRoom,
        leaveExamRoom,
        reportCheatingWarning
      }}
    >
      {children}
    </SocketContext.Provider>
  )
}

export const useSocket = () => useContext(SocketContext)

