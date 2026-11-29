import React, { useMemo, useState } from 'react'
import { View, Text, StyleSheet, TouchableOpacity, Platform, StatusBar, Modal, ScrollView } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { RADIUS, SPACING, ThemeColors } from '../constants/theme'
import { useTheme } from '../context/ThemeContext'
import { useAuth } from '../context/AuthContext'
import { useSocket } from '../context/SocketContext'
import { LogOut, Coins, Award, Sun, Moon, Bell, Megaphone, X } from 'lucide-react-native'

interface HeaderProps {
  title?: string
  subtitle?: string
  showUserStats?: boolean
}

export const Header: React.FC<HeaderProps> = ({ title, subtitle, showUserStats = true }) => {
  const { user, logout } = useAuth()
  const { broadcasts = [], unreadBroadcastCount = 0, markBroadcastsRead, refreshBroadcasts } = useSocket()
  const { colors, isDark, toggleTheme } = useTheme()
  const [showBroadcastModal, setShowBroadcastModal] = useState(false)
  const styles = useMemo(() => createStyles(colors), [colors])
  const insets = useSafeAreaInsets()

  // Đảm bảo khoảng cách an toàn, tránh hoàn toàn phần Notch, Camera nốt ruồi và Status Bar
  const statusBarHeight = Platform.OS === 'android' ? (StatusBar.currentHeight || 28) : 20
  const safeTop = Math.max(insets.top, statusBarHeight) + 8

  return (
    <View style={[styles.container, { paddingTop: safeTop }]}>
      <View style={styles.left}>
        <View style={styles.brandMark}>
          <Text style={styles.brandMarkText}>ET</Text>
        </View>
        <View style={styles.infoCol}>
          <Text style={styles.title} numberOfLines={1}>
            {title || user?.full_name || 'Học sinh'}
          </Text>
          <Text style={styles.subtitle} numberOfLines={1}>
            {subtitle || (user?.classroom_name ? `Lớp ${user.classroom_name}` : 'EduTest Mobile')}
          </Text>
        </View>
      </View>

      <View style={styles.right}>
        {showUserStats && (
          <>
            <View style={styles.statBadge}>
              <Coins size={13} color={colors.coin} />
              <Text style={styles.statValue}>{user?.wallet_coins ?? 0}</Text>
            </View>

            <View style={[styles.statBadge, styles.pointBadge]}>
              <Award size={13} color={colors.point} />
              <Text style={[styles.statValue, { color: colors.point }]}>
                {user?.reward_points ?? 0}
              </Text>
            </View>
          </>
        )}

        {/* Chuông lịch sử Thông báo từ Giáo viên (Đồng nhất với Web) */}
        <TouchableOpacity
          onPress={() => {
            setShowBroadcastModal(true)
            markBroadcastsRead && markBroadcastsRead()
            refreshBroadcasts && refreshBroadcasts()
          }}
          style={[
            styles.iconBtn,
            unreadBroadcastCount > 0 && { borderColor: colors.warning, backgroundColor: 'rgba(245,173,82,0.16)' }
          ]}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          activeOpacity={0.75}
        >
          <Bell size={15} color={unreadBroadcastCount > 0 ? colors.warning : colors.primary} />
          {unreadBroadcastCount > 0 && (
            <View
              style={{
                position: 'absolute',
                top: -4,
                right: -4,
                minWidth: 15,
                height: 15,
                borderRadius: 99,
                backgroundColor: colors.danger,
                alignItems: 'center',
                justifyContent: 'center',
                paddingHorizontal: 3
              }}
            >
              <Text style={{ color: '#fff', fontSize: 9, fontWeight: '800' }}>
                {unreadBroadcastCount}
              </Text>
            </View>
          )}
        </TouchableOpacity>

        {/* Nút chuyển đổi giao diện Sáng / Tối (Hiển thị đúng trạng thái hiện tại) */}
        <TouchableOpacity
          onPress={toggleTheme}
          style={styles.iconBtn}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          activeOpacity={0.75}
        >
          {isDark ? (
            <Moon size={16} color={colors.primary} />
          ) : (
            <Sun size={16} color={colors.coin} />
          )}
        </TouchableOpacity>

        {showUserStats && (
          <TouchableOpacity
            onPress={logout}
            style={styles.iconBtn}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            activeOpacity={0.75}
          >
            <LogOut size={16} color={colors.textMuted} />
          </TouchableOpacity>
        )}
      </View>

      {/* Modal Ngăn kéo Thông báo từ Giáo viên */}
      <Modal visible={showBroadcastModal} transparent animationType="fade" onRequestClose={() => setShowBroadcastModal(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'center', padding: SPACING.lg }}>
          <View
            style={{
              maxHeight: '78%',
              backgroundColor: colors.panelSolid,
              borderRadius: RADIUS.xl,
              borderWidth: 1,
              borderColor: 'rgba(139,124,246,0.4)',
              overflow: 'hidden'
            }}
          >
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: SPACING.md,
                borderBottomWidth: 1,
                borderBottomColor: colors.cardBorder
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Megaphone size={16} color={colors.primary} />
                <Text style={{ fontSize: 14, fontWeight: '800', color: colors.text }}>
                  Kênh Thông báo từ Giáo viên ({broadcasts.length})
                </Text>
              </View>
              <TouchableOpacity onPress={() => setShowBroadcastModal(false)}>
                <X size={18} color={colors.textMuted} />
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={{ padding: SPACING.md, gap: 10 }}>
              {broadcasts.length === 0 ? (
                <Text style={{ textAlign: 'center', color: colors.textMuted, fontSize: 12.5, paddingVertical: 24 }}>
                  Hiện chưa có thông báo hoặc nhắc nhở nào từ Giáo viên coi thi.
                </Text>
              ) : (
                broadcasts.map((b, idx) => {
                  const lvl = b.level || 'info'
                  const lvlColor = lvl === 'urgent' ? colors.danger : lvl === 'warning' ? colors.warning : colors.primary
                  return (
                    <View
                      key={b.id || idx}
                      style={{
                        padding: 12,
                        borderRadius: RADIUS.md,
                        backgroundColor: colors.subtleBg,
                        borderWidth: 1,
                        borderColor: lvl === 'urgent' ? 'rgba(239,95,112,0.4)' : lvl === 'warning' ? 'rgba(245,173,82,0.38)' : colors.cardBorder,
                        gap: 4
                      }}
                    >
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Text style={{ fontSize: 10.5, fontWeight: '800', color: lvlColor }}>
                          {lvl === 'urgent' ? '🚨 KHẨN CẤP' : lvl === 'warning' ? '⚠️ NHẮC NHỞ' : '📢 THÔNG BÁO'} · {b.senderName || b.sender_name || 'Giáo viên'}
                        </Text>
                        <Text style={{ fontSize: 10, color: colors.textMuted }}>
                          {b.timestamp ? new Date(b.timestamp).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : ''}
                        </Text>
                      </View>
                      <Text style={{ fontSize: 12.5, color: colors.text, lineHeight: 18 }}>{b.message}</Text>
                    </View>
                  )
                })
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  )
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: SPACING.lg,
      paddingBottom: SPACING.md,
      backgroundColor: colors.headerBg,
      borderBottomWidth: 1,
      borderBottomColor: colors.cardBorder
    },
    left: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      flex: 1,
      marginRight: SPACING.sm
    },
    brandMark: {
      width: 36,
      height: 36,
      borderRadius: RADIUS.md,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: colors.primary,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.35,
      shadowRadius: 4,
      elevation: 4
    },
    brandMarkText: {
      color: '#fff',
      fontWeight: '800',
      fontSize: 14
    },
    infoCol: {
      flex: 1,
      minWidth: 0
    },
    title: {
      color: colors.text,
      fontSize: 14,
      fontWeight: '700'
    },
    subtitle: {
      color: colors.textMuted,
      fontSize: 11,
      marginTop: 1
    },
    right: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      flexShrink: 0
    },
    statBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 8,
      paddingVertical: 5,
      borderRadius: RADIUS.md,
      backgroundColor: colors.subtleBg,
      borderWidth: 1,
      borderColor: 'rgba(245, 173, 82, 0.3)'
    },
    pointBadge: {
      borderColor: 'rgba(139, 124, 246, 0.3)'
    },
    statValue: {
      color: colors.coin,
      fontSize: 11,
      fontWeight: '700'
    },
    iconBtn: {
      padding: 7,
      borderRadius: RADIUS.md,
      backgroundColor: colors.subtleBg,
      borderWidth: 1,
      borderColor: colors.cardBorder
    }
  })
