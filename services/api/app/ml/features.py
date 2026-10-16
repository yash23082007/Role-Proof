from collections.abc import Mapping
import re


def extract_features(text: str) -> Mapping[str, float]:
    """Small, inspectable lexical features for future offline experiments only."""
    normalized = text.casefold()
    return {
        "mentions_payment": float(bool(re.search(r"\b(fee|deposit|payment|transfer)\b", normalized))),
        "mentions_guarantee": float(bool(re.search(r"\b(guaranteed|assured|100% placement)\b", normalized))),
        "contains_email": float(bool(re.search(r"[\w.+-]+@[\w.-]+\.[a-z]{2,}", normalized))),
        "character_count_log": float(min(len(normalized), 30000).bit_length()),
    }
