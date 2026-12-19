"""Compatibility shim re-exporting FastAPI app from top-level main.py."""

from main import app

__all__ = ["app"]
