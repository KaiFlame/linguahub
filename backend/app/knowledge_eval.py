"""Compara a recuperação textual e vetorial sem usar geração."""

import json
import sys
from statistics import median
from time import perf_counter

from app.database import get_engine
from app.knowledge import Mode, retrieve


def main() -> None:
    cases = json.load(sys.stdin)
    if len(cases) > 30:
        raise ValueError("Conjunto de avaliação grande demais.")
    summary = {}
    modes: tuple[Mode, Mode] = ("text", "vector")
    with get_engine().connect() as db:
        for mode in modes:
            ranks: list[int] = []
            abstentions: list[bool] = []
            elapsed: list[float] = []
            misses = []
            for case in cases:
                start = perf_counter()
                hits = retrieve(db, case["question"], "de", mode=mode, limit=4)
                elapsed.append((perf_counter() - start) * 1000)
                if case["expected"] is None:
                    abstentions.append(not hits)
                    continue
                rank = next(
                    (
                        i
                        for i, hit in enumerate(hits, 1)
                        if hit["slug"] == case["expected"] and hit["section"] == case["section"]
                    ),
                    0,
                )
                ranks.append(rank)
                if not rank:
                    misses.append(case["expected"])
            summary[mode] = {
                "found_at_4": sum(rank > 0 for rank in ranks),
                "relevant_cases": len(ranks),
                "recall_at_4": sum(rank > 0 for rank in ranks) / len(ranks),
                "mrr_at_4": sum(1 / rank for rank in ranks if rank) / len(ranks),
                "out_of_scope_without_candidates": sum(abstentions),
                "out_of_scope_cases": len(abstentions),
                "median_ms": round(median(elapsed), 1),
                "misses": misses,
            }
    print(json.dumps(summary, ensure_ascii=False))


if __name__ == "__main__":
    main()
