"""Synchronous analysis entrypoint; durable background jobs are not enabled in the MVP."""
from collections.abc import Callable
from typing import TypeVar

T = TypeVar("T")


def run_analysis(operation: Callable[..., T], *args, **kwargs) -> T:
    return operation(*args, **kwargs)
