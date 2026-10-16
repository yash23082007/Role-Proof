from collections.abc import Generator
import sqlite3

from .db.session import connect


def get_db() -> Generator[sqlite3.Connection, None, None]:
    db = connect()
    try:
        yield db
    finally:
        db.close()
