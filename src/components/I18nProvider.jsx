'use client'

import { createContext, useContext } from 'react'
import { translations } from '../lib/i18n'

const EN_LOCALE = 'en'

function translateEn(key) {
  const keys = String(key).split('.')
  let value = translations[EN_LOCALE]
  for (const k of keys) {
    if (value && typeof value === 'object' && k in value) value = value[k]
    else return key
  }
  return value
}

// 站点已统一为英文站：固定上下文对象不随渲染重建引用，也不读 cookie（避免触发动态渲染与首屏闪烁）
const EN_VALUE = { locale: EN_LOCALE, t: translateEn }

const I18nContext = createContext(EN_VALUE)

export function I18nProvider({ children }) {
  return <I18nContext.Provider value={EN_VALUE}>{children}</I18nContext.Provider>
}

export function useTranslation() {
  return useContext(I18nContext)
}
