import type { DocType } from './rules'

export interface ImportedDoc {
  fileName: string
  body: string
  docType: DocType
}

export const ACCEPT = '.docx,.txt,.md'

/** 파일명으로 문서 종류 추정 */
export function guessDocType(name: string): DocType {
  if (/회의록|minutes/i.test(name)) return 'minutes'
  if (/절차서|procedure/i.test(name)) return 'procedure'
  return 'report'
}

export async function importFile(file: File): Promise<ImportedDoc> {
  const ext = file.name.split('.').pop()?.toLowerCase()
  let body: string
  if (ext === 'docx') {
    body = await docxToText(await file.arrayBuffer())
  } else if (ext === 'txt' || ext === 'md') {
    body = await file.text()
  } else {
    throw new Error('지원하지 않는 형식 (.docx, .txt, .md만 가능)')
  }
  return { fileName: file.name, body: normalize(body), docType: guessDocType(file.name) }
}

function normalize(text: string): string {
  return text
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.replace(/\s+$/, ''))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/**
 * Word 문서 → 본문 텍스트.
 * 순수 텍스트 추출은 Word 자동 번호("1. 시험 개요")를 잃어버려 절 구조가 깨지므로,
 * HTML로 변환한 뒤 번호 목록(ol)의 번호를 직접 붙인다. 1단계는 "1.", 2단계는 "1)".
 */
async function docxToText(buf: ArrayBuffer): Promise<string> {
  // mammoth는 크기가 커서 파일을 올릴 때만 불러온다
  const mammoth = await import('mammoth/mammoth.browser')
  const { value: html } = await mammoth.convertToHtml({ arrayBuffer: buf })
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const lines: string[] = []
  // Word는 절 제목 사이에 본문 문단이 끼면 목록이 여러 개로 나뉘어도 번호를 이어 붙이므로, 최상위 번호는 문서 전체에서 이어 센다
  let top = 0
  const walk = (el: Element, depth: number) => {
    for (const child of Array.from(el.children)) {
      const tag = child.tagName.toLowerCase()
      if (tag === 'ol' || tag === 'ul') {
        let n = 0
        for (const li of Array.from(child.children)) {
          n = tag === 'ol' && depth === 0 ? ++top : n + 1
          const own = Array.from(li.childNodes)
            .filter((c) => !(c instanceof Element && ['ol', 'ul'].includes(c.tagName.toLowerCase())))
            .map((c) => c.textContent ?? '')
            .join('')
            .trim()
          const prefix = tag === 'ol' ? (depth === 0 ? `${n}. ` : `${n}) `) : ''
          if (own) lines.push(prefix + own)
          walk(li, depth + 1)
        }
      } else if (tag === 'table') {
        for (const tr of Array.from(child.querySelectorAll('tr'))) {
          lines.push(Array.from(tr.children).map((td) => (td.textContent ?? '').trim()).join(' / '))
        }
      } else if (['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6'].includes(tag)) {
        const t = (child.textContent ?? '').trim()
        lines.push(t)
      } else {
        walk(child, depth)
      }
    }
  }
  walk(doc.body, 0)
  return lines.join('\n')
}
