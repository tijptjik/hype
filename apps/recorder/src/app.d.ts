declare global {
  interface Window {
    RecorderPhotoViewer?: { postMessage(state: 'open' | 'closed'): void }
    RecorderSignIn?: {
      onmessage: ((event: MessageEvent<string>) => void) | null
      postMessage(message: string): void
    }
  }
  namespace App {
    interface PageState {
      photoViewer?: string
      recorder?: { visit?: string; sessionId: string; view: 'session' | 'records' | 'map' | 'search' | 'recordMap' | 'globalMap' | 'sessionMap' | 'edit'; recordId?: string; newRecord?: boolean; chooseAddress?: boolean }
    }
  }
}
export {}
