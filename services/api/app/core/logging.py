import logging


def configure_logging() -> None:
    """Configure concise logs; request bodies, artifacts, and excerpts are never logged."""
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
