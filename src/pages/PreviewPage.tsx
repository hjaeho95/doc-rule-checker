import { useMemo } from 'react'
import { check, diffLines, splitLines } from '../checker'
import { revisedOf, useStore } from '../store'
import { Clock, Copy, Download, FileText, GitCompare } from 'lucide-react'
import { Button, Card, CardHeader, go, StatTile, Stepper, useToast } from '../ui'
import { NoDraft } from './ResultPage'

export default function PreviewPage() {
  const { state, updateDraft } = useStore()
  const toast = useToast()
  const draft = state.draft

  const data = useMemo(() => {
    if (!draft) return null
    const result = check(draft)
    const revised = revisedOf(draft, result.violations)
    const ops = diffLines(splitLines(draft.original.body), splitLines(revised.body))
    const pending = result.violations.filter((v) => v.fix && draft.decisions[v.key] === 'accepted').length
    return { revised, ops, pending }
  }, [draft])

  if (!draft || !data) return <NoDraft />
  const { revised, ops, pending } = data
  const nameChanged = draft.original.fileName !== revised.fileName
  const changed = ops.filter((o) => o.type !== 'same').length

  const download = () => {
    const blob = new Blob([`파일명: ${revised.fileName}\n\n${revised.body}\n`], { type: 'text/plain;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `${revised.fileName.replace(/\.[^.]+$/, '') || '수정본'}.txt`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(revised.body)
      toast('수정본 본문을 복사했습니다')
    } catch {
      toast('복사하지 못했습니다 — 다운로드를 이용하세요')
    }
  }

  const recheck = () => {
    updateDraft({ fileName: revised.fileName, body: revised.body, decisions: {} })
    const after = check(revised)
    toast(`수정본 재점검: 필수 ${after.must}건 / 권고 ${after.rec}건`)
    go('result')
  }

  return (
    <div className="space-y-5">
      <Stepper current="preview" />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatTile label="변경된 줄" value={`${changed}줄`} tone="brand" icon={<GitCompare size={18} />} sub="처음 점검한 원본 대비" />
        <StatTile label="반영 대기 (수락)" value={`${pending}건`} tone={pending ? 'amber' : 'slate'} icon={<Clock size={18} />} sub="재점검 시 본문 반영" />
        <StatTile label="파일명" value={nameChanged ? '변경됨' : '그대로'} tone={nameChanged ? 'green' : 'slate'} icon={<FileText size={18} />} sub={revised.fileName} />
      </div>

      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={() => go('result')}>
          ← 결과
        </Button>
        <Button variant="secondary" onClick={copy}>
          <Copy size={14} /> 복사
        </Button>
        <Button variant="secondary" onClick={download}>
          <Download size={14} /> 다운로드
        </Button>
        <Button onClick={recheck}>수정본으로 재점검</Button>
      </div>

      <Card>
        <CardHeader
          title="변경 비교"
          right={
            <span className="flex gap-3 text-xs">
              <span className="text-red-700 line-through">삭제</span>
              <span className="rounded bg-emerald-100 px-1 text-emerald-800">추가</span>
            </span>
          }
        />
        <div className="overflow-x-auto py-2 font-mono text-[13px] leading-6">
          <div className="px-3 pb-1 text-xs text-slate-500">파일명</div>
          {nameChanged ? (
            <>
              <DiffRow type="del" text={draft.original.fileName} />
              <DiffRow type="add" text={revised.fileName} />
            </>
          ) : (
            <DiffRow type="same" text={revised.fileName} />
          )}
          <div className="my-1 border-t border-dashed border-slate-200" />
          {ops.map((o, i) => (
            <DiffRow key={i} type={o.type} text={o.text} />
          ))}
        </div>
      </Card>
    </div>
  )
}

function DiffRow({ type, text }: { type: 'same' | 'add' | 'del'; text: string }) {
  const cls =
    type === 'add' ? 'bg-emerald-50 text-emerald-900' : type === 'del' ? 'bg-red-50 text-red-700 line-through decoration-red-400' : ''
  const mark = type === 'add' ? '+' : type === 'del' ? '−' : ' '
  return (
    <div className={`flex gap-3 px-3 ${cls}`}>
      <span className="w-4 shrink-0 select-none text-center text-slate-400">{mark}</span>
      <span className="whitespace-pre-wrap break-all">{text || ' '}</span>
    </div>
  )
}
