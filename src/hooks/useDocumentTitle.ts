import { useEffect } from 'react'

const BASE_TITLE = 'Fieldr'

/** Sets the browser tab title to "<name> | Fieldr" (or just "Fieldr" when empty). */
export function useDocumentTitle(name: string | null | undefined): void {
  useEffect(() => {
    const previous = document.title
    const trimmed = (name ?? '').trim()
    document.title = trimmed ? `${trimmed} | ${BASE_TITLE}` : BASE_TITLE
    return () => {
      document.title = previous
    }
  }, [name])
}
