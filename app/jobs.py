"""Lightweight background job tracker for long-running Drive, Gemini, and Export tasks."""

from __future__ import annotations

import threading
import traceback
import uuid
from dataclasses import dataclass, field
from typing import Any, Callable

from app.state import utc_now


@dataclass
class Job:
    id: str
    job_type: str
    title: str
    status: str = "queued"  # queued | running | completed | failed
    progress: int = 0
    total: int = 100
    message: str = ""
    logs: list[str] = field(default_factory=list)
    result: dict[str, Any] | None = None
    error: str | None = None
    started_at: str = field(default_factory=utc_now)
    finished_at: str | None = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "job_type": self.job_type,
            "title": self.title,
            "status": self.status,
            "progress": self.progress,
            "total": self.total,
            "message": self.message,
            "logs": self.logs[-80:],
            "result": self.result,
            "error": self.error,
            "started_at": self.started_at,
            "finished_at": self.finished_at,
        }


class JobManager:
    def __init__(self) -> None:
        self._lock = threading.RLock()
        self._jobs: list[Job] = []

    def start_job(
        self,
        job_type: str,
        title: str,
        fn: Callable[[Callable[[str, int | None, int | None], None]], dict[str, Any]],
    ) -> dict[str, Any]:
        job = Job(id=uuid.uuid4().hex[:10], job_type=job_type, title=title, status="running")
        with self._lock:
            self._jobs.insert(0, job)
            self._jobs = self._jobs[:30]

        def update(message: str, progress: int | None = None, total: int | None = None) -> None:
            with self._lock:
                job.message = message
                if progress is not None:
                    job.progress = progress
                if total is not None:
                    job.total = total
                job.logs.append(message)

        def runner() -> None:
            try:
                result = fn(update)
                with self._lock:
                    job.status = "completed"
                    job.progress = job.total
                    job.result = result
                    job.finished_at = utc_now()
            except Exception as exc:
                tb = traceback.format_exc(limit=4)
                with self._lock:
                    job.status = "failed"
                    job.error = str(exc)
                    job.message = f"Failed: {exc}"
                    job.logs.append(f"ERROR: {exc}\n{tb}")
                    job.finished_at = utc_now()

        thread = threading.Thread(target=runner, daemon=True)
        thread.start()
        return job.to_dict()

    def list_jobs(self) -> list[dict[str, Any]]:
        with self._lock:
            return [j.to_dict() for j in self._jobs]

    def get_job(self, job_id: str) -> dict[str, Any] | None:
        with self._lock:
            for job in self._jobs:
                if job.id == job_id:
                    return job.to_dict()
            return None


jobs = JobManager()
