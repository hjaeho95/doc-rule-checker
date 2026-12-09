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
        lines.push(...tableToLines(child))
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

/**
 * Word 표 → 본문 줄.
 * - 2열 표(문서 정보 등): 행마다 "항목: 값"  예) 작성일: 2026-10-06
 * - 3열 이상 표(Action Item, 문서 이력 등): 첫 행을 머리행으로 보고 데이터 행마다
 *   "첫 칸 / 머리2: 값2 / 머리3: 값3"  예) 시험 결과 공유 / 담당: 작성자A / 기한: 2026-10-10
 *   점검 규칙이 "담당:", "기한:" 같은 항목 이름으로 판정하므로 머리행 이름을 붙여 준다.
 */
function tableToLines(table: Element): string[] {
  const rows = Array.from(table.querySelectorAll('tr')).map((tr) =>
    Array.from(tr.children).map((td) => (td.textContent ?? '').replace(/\s+/g, ' ').trim()),
  )
  if (rows.length === 0) return []
  if (rows.every((r) => r.length === 2)) return rows.filter((r) => r[0]).map(([k, v]) => `${k}: ${v}`)
  const [head, ...body] = rows
  return body
    .filter((r) => r.some(Boolean))
    .map((r) => r.map((c, i) => (i === 0 || !head[i] ? c : `${head[i]}: ${c}`)).join(' / '))
}
