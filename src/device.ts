export const android = import.meta.env.MODE === 'android'

declare global {
  interface Window {
    ForgeAndroid?: { save: (content: string, extension: string) => void }
    forgeSaved?: (success: boolean) => void
    forgeBack?: () => boolean
  }
}

export function saveDocument(content: string, extension: string): Promise<boolean> {
  const files = window.ForgeAndroid
  if (!files || window.forgeSaved) return Promise.resolve(false)
  return new Promise((resolve) => {
    window.forgeSaved = (success) => {
      delete window.forgeSaved
      resolve(success)
    }
    try {
      files.save(content, extension)
    } catch {
      window.forgeSaved(false)
    }
  })
}
