"""과제 6 — 개선 전후 성능 평가

테스트 데이터 60건(data/test_cases_v2.json)을 개선 전(v1)·개선 후(v2) 프롬프트로 각각 판정하고,
정확도·정밀도·재현율·F1을 비교한다. 기준선으로 패턴 판정, 조합안으로 하이브리드(C-03만 패턴)를 함께 계산한다.

실행:
    python evaluate.py              # v1, v2 순서로 실행 (약 1시간)
    python evaluate.py --mock       # 모델 없이 흐름만 확인
    python evaluate.py --versions v2

중간에 끊겨도 다시 실행하면 끝난 문장은 건너뛰고 이어서 실행한다 (results/eval/*.jsonl).
"""
import argparse
import json
import time
from collections import defaultdict
from pathlib import Path

import pattern_judge
from llm_judge import DEFAULT_MODEL, KananaJudge, MockJudge

HERE = Path(__file__).parent
OUT = HERE / "results" / "eval"
RULE_IDS = ["C-03", "C-04", "C-06", "M-01", "P-02"]


def metrics(rows, pred_key):
    """위반을 양성(positive)으로 보고 혼동행렬 기반 지표를 계산한다."""
    tp = fp = fn = tn = 0
    for r in rows:
        p, e = r[pred_key], r["expected"]
        tp += p and e
        fp += p and not e
        fn += (not p) and e
        tn += (not p) and (not e)
    n = len(rows)
    precision = tp / (tp + fp) if tp + fp else 0.0
    recall = tp / (tp + fn) if tp + fn else 0.0
    f1 = 2 * precision * recall / (precision + recall) if precision + recall else 0.0
    return {"n": n, "acc": (tp + tn) / n if n else 0.0, "precision": precision, "recall": recall,
            "f1": f1, "tp": tp, "fp": fp, "fn": fn, "tn": tn}


def run_version(judge, version, cases, tag):
    path = OUT / f"{tag}_{version}.jsonl"
    done = {}
    if path.exists():
        for line in path.read_text(encoding="utf-8").splitlines():
            rec = json.loads(line)
            done[rec["id"]] = rec
    todo = [c for c in cases if c["id"] not in done]
    print(f"\n[{version}] 전체 {len(cases)}건 중 완료 {len(done)}건, 남은 {len(todo)}건")
    judge.set_prompt(version)
    with path.open("a", encoding="utf-8") as f:
        for i, c in enumerate(todo, 1):
            t0 = time.time()
            ai = judge.judge(c["rule"], c["text"])
            rec = {"id": c["id"], "version": version, "pred": ai["violation"], "reason": ai["reason"],
                   "suggestion": ai.get("suggestion", ""), "parse_error": bool(ai.get("parse_error")),
                   "raw": ai.get("raw", ""), "seconds": round(time.time() - t0, 1)}
            f.write(json.dumps(rec, ensure_ascii=False) + "\n")
            f.flush()  # 한 건마다 저장 — 중간에 끊겨도 이어서 실행 가능
            done[c["id"]] = rec
            ok = "O" if rec["pred"] == c["expected"] else "X"
            print(f"  [{version} {len(done):>2}/{len(cases)}] #{c['id']:>2} {c['rule']} {ok} {rec['seconds']:5.1f}초 | {c['text'][:30]}")
    return done


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--versions", default="v1,v2")
    ap.add_argument("--model", default=DEFAULT_MODEL)
    ap.add_argument("--data", default=str(HERE / "data" / "test_cases_v2.json"))
    ap.add_argument("--mock", action="store_true")
    args = ap.parse_args()

    OUT.mkdir(parents=True, exist_ok=True)
    cases = json.loads(Path(args.data).read_text(encoding="utf-8"))
    versions = [v.strip() for v in args.versions.split(",") if v.strip()]
    tag = "mock" if args.mock else args.model.split("/")[-1]
    judge = MockJudge() if args.mock else KananaJudge(args.model)

    preds = {v: run_version(judge, v, cases, tag) for v in versions}

    # 판정 결과 합치기
    rows = []
    for c in cases:
        r = dict(c)
        r["pattern"] = pattern_judge.judge(c["rule"], c["text"])["violation"]
        for v in versions:
            r[v] = preds[v][c["id"]]["pred"]
        if "v2" in versions:
            # 하이브리드: 형태로 판정되는 C-03은 패턴, 나머지 문맥 규칙은 v2
            r["hybrid"] = r["pattern"] if c["rule"] == "C-03" else r["v2"]
        rows.append(r)

    methods = ["pattern"] + versions + (["hybrid"] if "v2" in versions else [])
    names = {"pattern": "패턴 (기준선)", "v1": "AI v1 (개선 전)", "v2": "AI v2 (개선 후)", "hybrid": "하이브리드 (C-03 패턴 + v2)"}
    summary = {m: metrics(rows, m) for m in methods}
    by_rule = {m: {rid: metrics([r for r in rows if r["rule"] == rid], m) for rid in RULE_IDS} for m in methods}
    extra = {}
    for v in versions:
        recs = list(preds[v].values())
        extra[v] = {"parse_errors": sum(r["parse_error"] for r in recs),
                    "avg_sec": sum(r["seconds"] for r in recs) / len(recs)}

    # 화면 출력
    print("\n" + "=" * 72)
    print(f"{'방법':<28}{'정확도':>8}{'정밀도':>8}{'재현율':>8}{'F1':>8}{'과잉판정':>8}{'놓침':>6}")
    for m in methods:
        s = summary[m]
        print(f"{names[m]:<24}{s['acc']:>9.1%}{s['precision']:>9.1%}{s['recall']:>9.1%}{s['f1']:>9.3f}{s['fp']:>8}{s['fn']:>7}")
    print("\n규칙별 정확도")
    print(f"{'방법':<28}" + "".join(f"{rid:>8}" for rid in RULE_IDS))
    for m in methods:
        print(f"{names[m]:<24}" + "".join(f"{by_rule[m][rid]['acc']:>9.0%}" for rid in RULE_IDS))
    for v in versions:
        print(f"\n{v}: JSON 형식 오류 {extra[v]['parse_errors']}건, 문장당 평균 {extra[v]['avg_sec']:.1f}초")
    print("=" * 72)

    write_report(rows, cases, preds, versions, methods, names, summary, by_rule, extra, tag)


def write_report(rows, cases, preds, versions, methods, names, summary, by_rule, extra, tag):
    md = [f"# 개선 전후 평가 결과 — {tag}", "", f"- 테스트 데이터: {len(cases)}건 (규칙 5개 × 위반 6 / 정상 6)", ""]
    md += ["## 전체 지표 (위반 = 양성)", "", "| 방법 | 정확도 | 정밀도 | 재현율 | F1 | 과잉 판정(FP) | 놓침(FN) |", "|---|---|---|---|---|---|---|"]
    for m in methods:
        s = summary[m]
        md.append(f"| {names[m]} | {s['acc']:.1%} | {s['precision']:.1%} | {s['recall']:.1%} | {s['f1']:.3f} | {s['fp']} | {s['fn']} |")
    md += ["", "## 규칙별 정확도", "", "| 방법 | " + " | ".join(RULE_IDS) + " |", "|---|" + "---|" * len(RULE_IDS)]
    for m in methods:
        md.append(f"| {names[m]} | " + " | ".join(f"{by_rule[m][rid]['acc']:.0%}" for rid in RULE_IDS) + " |")
    for v in versions:
        md += ["", f"- {v}: JSON 형식 오류 {extra[v]['parse_errors']}건, 문장당 평균 {extra[v]['avg_sec']:.1f}초"]
    md += ["", "## 문장별 결과", "", "| # | 규칙 | 문장 | 유형 | 정답 | 패턴 | " + " | ".join(versions) + " |",
           "|---|---|---|---|---|---|" + "---|" * len(versions)]
    lab = lambda x: "위반" if x else "정상"
    for r in rows:
        cells = [f"{lab(r[m])}{'' if r[m] == r['expected'] else ' ✗'}" for m in ["pattern"] + versions]
        md.append(f"| {r['id']} | {r['rule']} | {r['text']} | {r.get('type', '')} | {lab(r['expected'])} | " + " | ".join(cells) + " |")
    for v in versions:
        md += ["", f"## {v} 오답 상세", "", "| # | 규칙 | 문장 | 정답 | 모델 이유 | 모델 수정안 |", "|---|---|---|---|---|---|"]
        for c in cases:
            p = preds[v][c["id"]]
            if p["pred"] != c["expected"]:
                md.append(f"| {c['id']} | {c['rule']} | {c['text']} | {lab(c['expected'])} | {p['reason']} | {p['suggestion']} |")
    path = OUT / f"compare_{tag}.md"
    path.write_text("\n".join(md) + "\n", encoding="utf-8")
    print(f"\n결과 저장: {path.relative_to(HERE)}")


if __name__ == "__main__":
    main()
