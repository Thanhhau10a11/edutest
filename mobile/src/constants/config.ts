import { Platform } from 'react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'

// Mặc định Mobile App kết nối tới Server API trên VPS (https://edutest.io.vn/api/v1)
export const PRODUCTION_API_URL = 'https://edutest.io.vn/api/v1'
export const LOCAL_DEV_API_URL =
  Platform.OS === 'android'
    ? 'http://10.0.2.2:5000/api/v1'
    : 'http://localhost:5000/api/v1'

export const DEFAULT_API_URL = PRODUCTION_API_URL

export const STORAGE_KEYS = {
  TOKEN: '@edutest_token',
  USER: '@edutest_user',
  DEVICE_ID: '@edutest_device_id',
  BASE_URL: '@edutest_base_url'
}

export const getBaseUrl = async (): Promise<string> => {
  try {
    const saved = await AsyncStorage.getItem(STORAGE_KEYS.BASE_URL)
    if (saved && saved.trim()) return saved.trim()
  } catch {}
  return DEFAULT_API_URL
}

export const getSocketUrl = async (): Promise<string> => {
  const baseUrl = await getBaseUrl()
  return baseUrl.replace(/\/api\/v1\/?$/, '')
}

export const saveCustomBaseUrl = async (url: string): Promise<void> => {
  const cleaned = url.trim().replace(/\/+$/, '')
  await AsyncStorage.setItem(STORAGE_KEYS.BASE_URL, cleaned)
}

export const resetBaseUrl = async (): Promise<void> => {
  await AsyncStorage.removeItem(STORAGE_KEYS.BASE_URL)
}

