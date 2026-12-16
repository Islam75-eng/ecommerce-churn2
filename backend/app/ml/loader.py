"""Singleton ML artifact loader and inference wrapper."""

from contextlib import contextmanager
from dataclasses import dataclass
import json
from pathlib import Path
import struct
import threading
from typing import Any

import joblib
import numpy as np
import pandas as pd
import shap
import xgboost as xgb

from app.config import settings

DEFAULT_FEATURES: list[str] = [
    "Recency",
    "Tenure",
    "Frequency",
    "Monetary",
    "TotalItems",
    "UniqueProducts",
    "AvgOrderValue",
]

_UNPICKLE_LOCK = threading.Lock()
_UBJ_INT_MAP: dict[str, tuple[int, str]] = {
    "i": (1, ">b"),
    "U": (1, ">B"),
    "I": (2, ">h"),
    "l": (4, ">i"),
    "L": (8, ">q"),
}
_UBJ_FLT_MAP: dict[str, tuple[int, str]] = {
    "d": (4, ">f"),
    "D": (8, ">d"),
}
_UBJ_FIXED_ELEM_SIZES: dict[str, int] = {
    "i": 1,
    "U": 1,
    "C": 1,
    "I": 2,
    "l": 4,
    "d": 4,
    "L": 8,
    "D": 8,
}


def _ubj_skip_or_read(
    buf: bytes, pos: int, decode: bool = True, marker: str | None = None
) -> tuple[Any, int]:
    """Traverse or decode a UBJSON value starting at `pos`."""
    if marker is None:
        t = chr(buf[pos])
        pos += 1
    else:
        t = marker

    if t in ("Z", "N"):
        return None, pos
    if t == "T":
        return True, pos
    if t == "F":
        return False, pos
    if t in _UBJ_INT_MAP:
        sz, fmt = _UBJ_INT_MAP[t]
        return (struct.unpack_from(fmt, buf, pos)[0] if decode else None), pos + sz
    if t in _UBJ_FLT_MAP:
        sz, fmt = _UBJ_FLT_MAP[t]
        return (struct.unpack_from(fmt, buf, pos)[0] if decode else None), pos + sz
    if t == "C":
        return (chr(buf[pos]) if decode else None), pos + 1
    if t == "S":
        ln, pos = _ubj_skip_or_read(buf, pos, True)
        val = buf[pos : pos + ln].decode("utf-8") if decode else None
        return val, pos + ln
    if t == "[":
        nxt = chr(buf[pos])
        if nxt == "$":
            elem_type = chr(buf[pos + 1])
            pos += 2
            if chr(buf[pos]) != "#":
                raise ValueError(f"Expected '#' after typed UBJSON array at {pos}")
            pos += 1
            cnt, pos = _ubj_skip_or_read(buf, pos, True)
            if not decode and elem_type in _UBJ_FIXED_ELEM_SIZES:
                return None, pos + cnt * _UBJ_FIXED_ELEM_SIZES[elem_type]
            out = [] if decode else None
            for _ in range(cnt):
                val, pos = _ubj_skip_or_read(buf, pos, decode, elem_type)
                if decode:
                    out.append(val)
            return out, pos
        if nxt == "#":
            pos += 1
            cnt, pos = _ubj_skip_or_read(buf, pos, True)
            out = [] if decode else None
            for _ in range(cnt):
                val, pos = _ubj_skip_or_read(buf, pos, decode)
                if decode:
                    out.append(val)
            return out, pos
        out = [] if decode else None
        while chr(buf[pos]) != "]":
            val, pos = _ubj_skip_or_read(buf, pos, decode)
            if decode:
                out.append(val)
        return out, pos + 1
    if t == "{":
        out = {} if decode else None
        while chr(buf[pos]) != "}":
            ln, pos = _ubj_skip_or_read(buf, pos, True)
            key = buf[pos : pos + ln].decode("utf-8")
            pos += ln
            val, pos = _ubj_skip_or_read(buf, pos, decode)
            if decode:
                out[key] = val
        return out, pos + 1
    raise ValueError(f"Unsupported UBJSON marker {t!r} at offset {pos - 1}")


def _split_booster_ubj(buf: bytes) -> tuple[dict[str, Any] | None, bytes | None]:
    """Extract decoded Config dict and untouched raw Model UBJSON bytes from Booster state."""
    if not buf or chr(buf[0]) != "{":
        return None, None
    pos = 1
    config_obj: dict[str, Any] | None = None
    model_raw: bytes | None = None
    while chr(buf[pos]) != "}":
        ln, pos = _ubj_skip_or_read(buf, pos, True)
        key = buf[pos : pos + ln].decode("utf-8")
        pos += ln
        val_start = pos
        if key == "Config":
            config_obj, pos = _ubj_skip_or_read(buf, pos, True)
        elif key == "Model":
            _, pos = _ubj_skip_or_read(buf, pos, False)
            model_raw = buf[val_start:pos]
        else:
            _, pos = _ubj_skip_or_read(buf, pos, False)
    return config_obj, model_raw


@contextmanager
def _portable_xgboost_unpickle():
    """
    Allow Linux-serialized XGBoost pickles to load on Windows MSVC STL.

    Native `XGBoosterUnserializeFromBuffer` runs first (zero overhead on Linux).
    Only if MSVC rejects Linux's 625-token `std::mt19937` `rng_state` with
    `input stream corrupted`, load the untouched `Model` UBJSON bytes and apply
    `Config` with the host's `rng_state` (PRNG state is unused during inference).
    """
    with _UNPICKLE_LOCK:
        orig_setstate = xgb.Booster.__setstate__

        def _safe_setstate(self: xgb.Booster, state: dict[str, Any]) -> None:
            try:
                orig_setstate(self, state)
                return
            except xgb.core.XGBoostError as exc:
                if "input stream corrupted" not in str(exc) or state.get("handle") is None:
                    raise
                cfg, model_raw = _split_booster_ubj(bytes(state["handle"]))
                if model_raw is None or not isinstance(cfg, dict):
                    raise
                booster = xgb.Booster()
                booster.load_model(bytearray(model_raw))
                host_rng = json.loads(booster.save_config())["learner"][
                    "generic_param"
                ]["rng_state"]
                cfg["learner"]["generic_param"]["rng_state"] = host_rng
                booster.load_config(json.dumps(cfg))
                new_state = dict(state)
                new_state["handle"] = booster.handle
                booster.handle = None
                self.__dict__.update(new_state)

        xgb.Booster.__setstate__ = _safe_setstate
        try:
            yield
        finally:
            xgb.Booster.__setstate__ = orig_setstate


def _unpack_artifact(path: Path) -> tuple[Any, list[str]]:
    """Load a joblib artifact and extract its estimator and expected feature list."""
    if not path.exists():
        raise FileNotFoundError(f"Required ML artifact not found: {path}")
    with _portable_xgboost_unpickle():
        obj = joblib.load(path)
    if isinstance(obj, dict):
        if "model" not in obj:
            raise ValueError(f"Artifact {path.name} is a dict without a 'model' key.")
        model = obj["model"]
        features = list(obj.get("features") or DEFAULT_FEATURES)
        return model, features
    return obj, list(DEFAULT_FEATURES)


def _describe_model(model: Any) -> str:
    """Return a clean human-readable class description for an estimator."""
    cls_name = type(model).__name__
    inner = getattr(model, "regressor_", None) or getattr(model, "regressor", None)
    if inner is not None:
        return f"{cls_name}({type(inner).__name__})"
    return cls_name


@dataclass
class ModelRegistry:
    """Holds pre-loaded churn, CLV, and SHAP models plus the TreeExplainer."""

    churn_model: Any
    churn_features: list[str]
    clv_model: Any
    clv_features: list[str]
    shap_model: Any
    shap_features: list[str]
    explainer: shap.TreeExplainer

    def predict_churn(self, df: pd.DataFrame) -> np.ndarray:
        """Predict 90-day churn probabilities clamped to [0.0, 1.0]."""
        X = df[self.churn_features]
        proba = self.churn_model.predict_proba(X)[:, 1]
        return np.clip(np.asarray(proba, dtype=float), 0.0, 1.0)

    def predict_clv(self, df: pd.DataFrame) -> np.ndarray:
        """Predict non-negative 90-day customer lifetime value in GBP."""
        X = df[self.clv_features]
        preds = self.clv_model.predict(X)
        return np.maximum(0.0, np.asarray(preds, dtype=float))

    def predict_shap_proba(self, df: pd.DataFrame) -> np.ndarray:
        """Predict churn probabilities using the SHAP explainer's XGBClassifier."""
        X = df[self.shap_features]
        proba = self.shap_model.predict_proba(X)[:, 1]
        return np.clip(np.asarray(proba, dtype=float), 0.0, 1.0)

    def metadata(self) -> dict[str, str]:
        """Return loaded model class names for health diagnostics."""
        return {
            "churn_model": _describe_model(self.churn_model),
            "clv_model": _describe_model(self.clv_model),
            "shap_model": _describe_model(self.shap_model),
        }


_registry: ModelRegistry | None = None


def load_artifacts(artifacts_dir: Path | None = None) -> ModelRegistry:
    """Load all ML artifacts once into a module-level singleton."""
    global _registry
    if _registry is not None:
        return _registry

    base_dir = artifacts_dir or settings.ARTIFACTS_DIR
    churn_model, churn_features = _unpack_artifact(base_dir / "churn_model.pkl")
    clv_model, clv_features = _unpack_artifact(base_dir / "clv_model.pkl")
    shap_model, shap_features = _unpack_artifact(base_dir / "shap_model.pkl")

    explainer = shap.TreeExplainer(shap_model)

    _registry = ModelRegistry(
        churn_model=churn_model,
        churn_features=churn_features,
        clv_model=clv_model,
        clv_features=clv_features,
        shap_model=shap_model,
        shap_features=shap_features,
        explainer=explainer,
    )
    return _registry


def get_models() -> ModelRegistry:
    """Return the loaded ModelRegistry, initializing it if needed."""
    if _registry is None:
        return load_artifacts()
    return _registry
