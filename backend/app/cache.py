"""Thread-safe in-memory TTL cache for live computed analytics and artifacts."""

from collections.abc import Callable
import threading
import time
from typing import Any, TypeVar

T = TypeVar("T")

CACHE_KEY_OVERVIEW = "overview"
CACHE_KEY_CLV_THRESHOLD = "live_clv_threshold"
CACHE_KEY_MODEL_METRICS = "model_metrics"


class TTLCache:
    """Thread-safe in-memory key-value cache with monotonic TTL expiration."""

    def __init__(self, default_ttl: float = 60.0) -> None:
        self._default_ttl = default_ttl
        self._lock = threading.RLock()
        self._store: dict[str, tuple[float, Any]] = {}

    def get(self, key: str) -> tuple[bool, Any]:
        """Return (True, value) if present and unexpired, else (False, None)."""
        now = time.monotonic()
        with self._lock:
            entry = self._store.get(key)
            if entry is None:
                return False, None
            expires_at, value = entry
            if now >= expires_at:
                self._store.pop(key, None)
                return False, None
            return True, value

    def set(self, key: str, value: Any, ttl: float | None = None) -> None:
        """Store a value under key for ttl seconds (defaults to cache default_ttl)."""
        effective_ttl = self._default_ttl if ttl is None else ttl
        expires_at = time.monotonic() + effective_ttl
        with self._lock:
            self._store[key] = (expires_at, value)

    def get_or_set(
        self, key: str, loader: Callable[[], T], ttl: float | None = None
    ) -> T:
        """Return cached value or compute via loader outside the lock and store it."""
        hit, value = self.get(key)
        if hit:
            return value
        computed = loader()
        self.set(key, computed, ttl=ttl)
        return computed

    def invalidate(self, key: str) -> None:
        """Remove a single key from the cache if present."""
        with self._lock:
            self._store.pop(key, None)

    def clear(self) -> None:
        """Evict all cached entries."""
        with self._lock:
            self._store.clear()


app_cache = TTLCache(default_ttl=60.0)


def invalidate_all_caches() -> None:
    """Invalidate all cached backend responses and thresholds after data updates."""
    app_cache.clear()
