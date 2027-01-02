
def rank_findings(_findings: list[dict]) -> list[dict]:
    """Identity ranking preserves deterministic rule order; no model inference is enabled."""
    return list(_findings)
