import { createContext, useContext } from 'react'
import type { PreviewRole } from './previewTypes'

type PreviewContextValue = {
  role: PreviewRole | null
  startPreview: (role: PreviewRole) => void
  endPreview: () => void
}

const defaultPreviewContext: PreviewContextValue = {
  role: null,
  startPreview: () => undefined,
  endPreview: () => undefined,
}

export const PreviewContext = createContext<PreviewContextValue>(
  defaultPreviewContext,
)

export function usePreview(): PreviewContextValue {
  return useContext(PreviewContext)
}
