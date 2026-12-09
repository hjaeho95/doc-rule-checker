import { useRef, useState, type DragEvent } from 'react'
import { ClipboardCheck, FileText, ListChecks, Send, ScrollText, Upload, Users, type LucideIcon } from 'lucide-react'
import { ACCEPT, importFile } from '../fileImport'
import { DOC_TYPE_LABEL, type DocType } from '../rules'
import { SAMPLES } from '../samples'
import { useStore } from '../store'
import { Button, Card, go, Stepper, useToast } from '../ui'

const PLACEHOLDER = `작성일: 2026-10-06

1. 시험 개요
시험 대상: ...
2. 시험 결과
...
3. 문서 이력
v1.0 / 2026-10-06 / 최초 작성`

const DOC_ICON: Record<DocType, LucideIcon> = { report: ClipboardCheck, minutes: Users, procedure: ListChecks }

const HOW: { icon: LucideIcon; title: string; desc: string }[] = [
  { icon: Upload, title: '문서 넣기', desc: '파일 끌어 놓기 · 붙여넣기' },
  { icon: ScrollText, title: '위반 확인', desc: '규칙 9개 자동 점검' },
  { icon: Send, title: '검토 요청', desc: '필수 0건이면 요청' },
]

export default function CheckPage() {
  const { state, startCheck } = useStore()
  const toast = useToast()
  const [docType, setDocType] = useState<DocType>(state.draft?.docType ?? 'report')
  const [fileName, setFileName] = useState(state.draft?.fileName ?? '')
  const [body, setBody] = useState(state.draft?.body ?? '')
  const [loaded, setLoaded] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const rejected = state.requests.find((r) => r.status === 'rejected')

  if (state.role === 'reviewer') {
    return (
      <Card className="p-6 text-sm text-slate-600">
        문서 점검은 작성자 기능입니다. 상단에서 <b>작성자</b>로 전환하거나{' '}
        <a href="#/inbox" className="text-brand-600 underline">검토함</a>으로 이동하세요.
      </Card>
    )
  }

  const loadSample = (i: number) => {
    const s = SAMPLES[i]
    setDocType(s.docType)
    setFileName(s.fileName)
    setBody(s.body)
    setLoaded(s.label)
  }

  const loadFile = async (file?: File) => {
    if (!file) return
    try {
      const doc = await importFile(file)
      if (!doc.body) return toast('파일에서 본문을 찾지 못했습니다')
      setDocType(doc.docType)
      setFileName(doc.fileName)
      setBody(doc.body)
      setLoaded(null)
      toast(`불러옴: ${doc.fileName} (${DOC_TYPE_LABEL[doc.docType]})`)
    } catch (e) {
      toast(e instanceof Error ? e.message : '파일을 읽지 못했습니다')
    }
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDragging(false)
    loadFile(e.dataTransfer.files[0])
  }

  const submit = () => {
    if (!body.trim()) return toast('본문을 입력하세요')
    startCheck({ docType, fileName: fileName.trim(), body })
    go('result')
  }

  return (
    <div className="space-y-5">
      <Stepper current="check" enabled={!!state.draft} />

      <div className="grid gap-3 sm:grid-cols-3">
        {HOW.map(({ icon: Icon, title, desc }, i) => (
          <div key={title} className="flex items-center gap-3 rounded-lg bg-brand-700 px-4 py-3 text-white">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/15">
              <Icon size={20} />
            </span>
            <div>
              <div className="text-sm font-semibold">
                {i + 1}. {title}
              </div>
              <div className="text-xs text-brand-100">{desc}</div>
            </div>
          </div>
        ))}
      </div>

      {rejected && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <span className="rounded bg-red-600 px-2 py-0.5 text-xs font-bold text-white">반려</span>
          <span className="font-mono">{rejected.fileName}</span>
          <span className="text-red-700">— {rejected.rejectReason}</span>
          <a href="#/inbox" className="ml-auto underline">
            내 요청 보기
          </a>
        </div>
      )}

      <div>
        <div className="mb-2 text-sm font-semibold text-slate-700">샘플로 바로 체험</div>
        <div className="grid gap-3 sm:grid-cols-3">
          {SAMPLES.map((s, i) => {
            const Icon = DOC_ICON[s.docType]
            const ok = s.expected === '검토 요청 가능'
            return (
              <button
                key={s.fileName}
                onClick={() => loadSample(i)}
                className={`flex items-center gap-3 rounded-lg border bg-white px-4 py-3 text-left transition-colors hover:border-brand-500 ${loaded === s.label ? 'border-brand-500 ring-2 ring-brand-100' : 'border-slate-200'}`}
              >
                <Icon size={22} className="shrink-0 text-brand-600" />
                <span className="min-w-0 flex-1 text-sm font-medium text-slate-900">{s.label}</span>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${ok ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'}`}>
                  {ok ? '통과' : '보완'}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      <Card className="space-y-4 p-4">
        <div>
          <div className="mb-2 text-sm font-semibold text-slate-700">문서 종류</div>
          <div className="grid grid-cols-3 gap-2">
            {(Object.keys(DOC_TYPE_LABEL) as DocType[]).map((t) => {
              const Icon = DOC_ICON[t]
              const on = docType === t
              return (
                <button
                  key={t}
                  onClick={() => setDocType(t)}
                  aria-pressed={on}
                  className={`flex items-center justify-center gap-2 rounded-md border px-3 py-2 text-sm ${on ? 'border-brand-600 bg-brand-600 font-semibold text-white' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}
                >
                  <Icon size={16} />
                  {DOC_TYPE_LABEL[t]}
                </button>
              )
            })}
          </div>
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          onClick={() => fileInput.current?.click()}
          className={`flex cursor-pointer items-center justify-center gap-3 rounded-lg border-2 border-dashed px-4 py-5 text-sm transition-colors ${dragging ? 'border-brand-500 bg-brand-50' : 'border-slate-300 hover:border-brand-400 hover:bg-slate-50'}`}
        >
          <Upload size={22} className="text-brand-600" />
          <span>
            <b className="text-slate-900">파일을 끌어다 놓거나 클릭</b>
            <span className="ml-2 text-slate-500">.docx · .txt · .md</span>
          </span>
          <input
            ref={fileInput}
            type="file"
            accept={ACCEPT}
            className="hidden"
            data-testid="file-input"
            onChange={(e) => {
              loadFile(e.target.files?.[0])
              e.target.value = ''
            }}
          />
        </div>

        <label className="block text-sm">
          <span className="mb-1 flex items-center gap-1.5 font-medium text-slate-700">
            <FileText size={14} /> 파일명
          </span>
          <input
            value={fileName}
            onChange={(e) => setFileName(e.target.value)}
            placeholder="[프로젝트]_[문서명]_[yyyyMMdd].docx"
            className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-[13px] focus:border-brand-500 focus:outline-none"
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-slate-700">본문</span>
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) submit()
            }}
            placeholder={PLACEHOLDER}
            rows={12}
            className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-[13px] leading-6 focus:border-brand-500 focus:outline-none"
          />
        </label>
        <div className="flex items-center justify-end gap-3">
          <span className="hidden text-xs text-slate-400 sm:inline">Ctrl + Enter</span>
          <Button onClick={submit} disabled={!body.trim()}>
            점검하기
          </Button>
        </div>
      </Card>
    </div>
  )
}
