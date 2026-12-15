from collections.abc import Generator
import sqlite3

from .db.session import db_session


def get_db() -> Generator[sqlite3.Connection, None, None]:
    with db_session() as db:
        yield db
