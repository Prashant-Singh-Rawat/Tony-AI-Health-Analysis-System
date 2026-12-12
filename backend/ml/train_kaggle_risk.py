"""
Optional Kaggle Tabular Clinical Risk Training Pipeline
=======================================================
Supports:
  1. Loading a local CSV or downloading a Kaggle dataset via the `kaggle` CLI.
  2. Mapping dataset columns to canonical clinical parameters.
  3. Group/patient-aware train / validation / test splitting (preventing leakage).
  4. Median imputation fit ONLY on training data + explicit `<feature>_missing` indicators.
  5. Training a calibrated Logistic Regression baseline (+ LightGBM / XGBoost when installed).
  6. Computing ROC-AUC, PR-AUC, F1, Brier score, Expected Calibration Error (ECE),
     and optional subgroup evaluation slices.
  7. Saving versioned model artifacts (`model.json`, `metadata.json`, and optional `model.joblib`).

Disclaimer: Models produced by this pipeline are for educational and decision-support
analytics only and are NOT a substitute for licensed medical diagnosis.
"""
import argparse
import csv
import datetime
import json
import logging
import math
import os
import random
import subprocess
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Tuple

from ml.canonical_schema import normalize_feature_name

logger = logging.getLogger(__name__)

ARTIFACTS_ROOT = Path(__file__).resolve().parent / "artifacts"
DISCLAIMER = (
    "Educational and decision-support analytics only; not a validated clinical device "
    "or substitute for licensed medical diagnosis."
)


# ─── Math & Evaluation Utilities (Dependency-Free) ───────────────────────────

def _sigmoid(z: float) -> float:
    if z >= 0:
        return 1.0 / (1.0 + math.exp(-min(z, 60.0)))
    ez = math.exp(max(z, -60.0))
    return ez / (1.0 + ez)


def compute_roc_auc(y_true: Sequence[int], y_prob: Sequence[float]) -> Optional[float]:
    positives = [p for y, p in zip(y_true, y_prob) if y == 1]
    negatives = [p for y, p in zip(y_true, y_prob) if y == 0]
    if not positives or not negatives:
        return None
    wins = 0.0
    for p_pos in positives:
        for p_neg in negatives:
            if p_pos > p_neg:
                wins += 1.0
            elif p_pos == p_neg:
                wins += 0.5
    return round(wins / (len(positives) * len(negatives)), 4)


def compute_pr_auc(y_true: Sequence[int], y_prob: Sequence[float]) -> Optional[float]:
    total_pos = sum(1 for y in y_true if y == 1)
    if total_pos == 0:
        return None
    paired = sorted(zip(y_prob, y_true), key=lambda x: x[0], reverse=True)
    tp = 0
    fp = 0
    prev_recall = 0.0
    ap = 0.0
    for _, label in paired:
        if label == 1:
            tp += 1
        else:
            fp += 1
        precision = tp / (tp + fp)
        recall = tp / total_pos
        ap += precision * (recall - prev_recall)
        prev_recall = recall
    return round(ap, 4)


def compute_f1(y_true: Sequence[int], y_prob: Sequence[float], threshold: float = 0.5) -> float:
    tp = sum(1 for y, p in zip(y_true, y_prob) if y == 1 and p >= threshold)
    fp = sum(1 for y, p in zip(y_true, y_prob) if y == 0 and p >= threshold)
    fn = sum(1 for y, p in zip(y_true, y_prob) if y == 1 and p < threshold)
    if tp == 0:
        return 0.0
    precision = tp / (tp + fp)
    recall = tp / (tp + fn)
    return round(2 * precision * recall / (precision + recall), 4)


def compute_brier_and_ece(
    y_true: Sequence[int],
    y_prob: Sequence[float],
    n_bins: int = 10,
) -> Tuple[float, float]:
    n = len(y_true)
    if n == 0:
        return 0.0, 0.0
    brier = sum((p - y) ** 2 for y, p in zip(y_true, y_prob)) / n
    ece = 0.0
    for b in range(n_bins):
        low = b / n_bins
        high = (b + 1) / n_bins
        indices = [
            i for i, p in enumerate(y_prob)
            if (low <= p < high) or (b == n_bins - 1 and p == 1.0)
        ]
        if not indices:
            continue
        avg_conf = sum(y_prob[i] for i in indices) / len(indices)
        avg_acc = sum(y_true[i] for i in indices) / len(indices)
        ece += (len(indices) / n) * abs(avg_acc - avg_conf)
    return round(brier, 4), round(ece, 4)


def evaluate_predictions(
    y_true: Sequence[int],
    y_prob: Sequence[float],
    subgroups: Optional[Sequence[Any]] = None,
) -> Dict[str, Any]:
    brier, ece = compute_brier_and_ece(y_true, y_prob)
    metrics: Dict[str, Any] = {
        "count": len(y_true),
        "positive_rate": round(sum(y_true) / max(len(y_true), 1), 4),
        "roc_auc": compute_roc_auc(y_true, y_prob),
        "pr_auc": compute_pr_auc(y_true, y_prob),
        "f1_at_0_5": compute_f1(y_true, y_prob, 0.5),
        "brier_score": brier,
        "ece": ece,
    }
    if subgroups is not None:
        slices: Dict[str, Dict[str, Any]] = {}
        unique_groups = sorted({str(g) for g in subgroups if g is not None and str(g).strip()})
        for grp in unique_groups:
            idx = [i for i, g in enumerate(subgroups) if str(g) == grp]
            if len(idx) < 4:
                continue
            sub_y = [y_true[i] for i in idx]
            sub_p = [y_prob[i] for i in idx]
            sub_brier, sub_ece = compute_brier_and_ece(sub_y, sub_p)
            slices[grp] = {
                "count": len(idx),
                "roc_auc": compute_roc_auc(sub_y, sub_p),
                "f1_at_0_5": compute_f1(sub_y, sub_p, 0.5),
                "brier_score": sub_brier,
                "ece": sub_ece,
            }
        metrics["subgroup_slices"] = slices
    return metrics


# ─── Data Ingestion & Group-Aware Splitting ──────────────────────────────────

def download_kaggle_dataset(dataset_slug: str, output_dir: Path) -> Path:
    """Download and unzip a Kaggle dataset via the official `kaggle` CLI."""
    output_dir.mkdir(parents=True, exist_ok=True)
    cmd = [
        "kaggle", "datasets", "download",
        "-d", dataset_slug,
        "-p", str(output_dir),
        "--unzip",
    ]
    logger.info(f"[Kaggle] Running: {' '.join(cmd)}")
    proc = subprocess.run(cmd, capture_output=True, text=True)
    if proc.returncode != 0:
        raise RuntimeError(
            f"Kaggle CLI download failed (exit {proc.returncode}): {proc.stderr or proc.stdout}. "
            "Ensure `kaggle` is installed and ~/.kaggle/kaggle.json is configured."
        )
    csv_files = sorted(output_dir.glob("*.csv"))
    if not csv_files:
        raise FileNotFoundError(f"No CSV files found after downloading {dataset_slug} into {output_dir}")
    return csv_files[0]


def _coerce_float(val: Any) -> Optional[float]:
    if val is None:
        return None
    s = str(val).strip()
    if s == "" or s.lower() in ("na", "nan", "null", "none", "?"):
        return None
    try:
        num = float(s)
        return None if math.isnan(num) or math.isinf(num) else num
    except ValueError:
        return None


def _coerce_binary_label(val: Any) -> Optional[int]:
    if val is None:
        return None
    s = str(val).strip().lower()
    if s in ("1", "1.0", "true", "yes", "positive", "high", "disease", "present"):
        return 1
    if s in ("0", "0.0", "false", "no", "negative", "low", "healthy", "absent"):
        return 0
    num = _coerce_float(s)
    if num is not None:
        return 1 if num >= 1.0 else 0
    return None


def load_csv_records(
    csv_path: Path,
    target_col: str,
    group_col: Optional[str] = None,
    subgroup_col: Optional[str] = None,
    feature_cols: Optional[List[str]] = None,
) -> Tuple[List[Dict[str, Any]], List[str]]:
    """
    Load CSV rows, coerce target to binary 0/1, and map feature columns
    to canonical clinical names where applicable.
    """
    records: List[Dict[str, Any]] = []
    with open(csv_path, "r", encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f)
        if not reader.fieldnames:
            raise ValueError(f"CSV file '{csv_path}' has no header row.")
        if target_col not in reader.fieldnames:
            raise ValueError(f"Target column '{target_col}' not found in {reader.fieldnames}")

        raw_features = feature_cols or [
            c for c in reader.fieldnames
            if c not in {target_col, group_col, subgroup_col}
        ]
        # Map raw column -> canonical name (or cleaned lowercase key)
        col_map: Dict[str, str] = {}
        canonical_names: List[str] = []
        for col in raw_features:
            canon = normalize_feature_name(col) or col.strip().lower().replace(" ", "_")
            if canon not in col_map.values():
                col_map[col] = canon
                canonical_names.append(canon)

        for idx, row in enumerate(reader):
            y = _coerce_binary_label(row.get(target_col))
            if y is None:
                continue
            feat_vals = {
                canon: _coerce_float(row.get(raw_col))
                for raw_col, canon in col_map.items()
            }
            group_val = str(row.get(group_col)).strip() if group_col and row.get(group_col) else f"row_{idx}"
            sub_val = str(row.get(subgroup_col)).strip() if subgroup_col and row.get(subgroup_col) else None
            records.append({
                "features": feat_vals,
                "label": y,
                "group": group_val,
                "subgroup": sub_val,
            })

    # Keep only feature columns that have at least one non-null numeric observation
    valid_features = [
        feat for feat in canonical_names
        if any(r["features"].get(feat) is not None for r in records)
    ]
    if not records or not valid_features:
        raise ValueError("No valid numeric clinical features and binary labels found in dataset.")
    return records, valid_features


def group_aware_split(
    records: List[Dict[str, Any]],
    val_frac: float = 0.15,
    test_frac: float = 0.20,
    seed: int = 42,
) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]], List[Dict[str, Any]]]:
    """
    Split records strictly by group ID so no patient/group appears in multiple splits.
    """
    groups_map: Dict[str, List[Dict[str, Any]]] = {}
    for rec in records:
        groups_map.setdefault(rec["group"], []).append(rec)

    group_keys = list(groups_map.keys())
    rng = random.Random(seed)
    rng.shuffle(group_keys)

    n_groups = len(group_keys)
    n_test = max(1, int(round(n_groups * test_frac))) if n_groups >= 5 else 1
    n_val = max(1, int(round(n_groups * val_frac))) if n_groups >= 6 else 1
    if n_test + n_val >= n_groups:
        n_test = max(1, n_groups // 4)
        n_val = max(1, n_groups // 5)

    test_keys = set(group_keys[:n_test])
    val_keys = set(group_keys[n_test:n_test + n_val])

    train_recs, val_recs, test_recs = [], [], []
    for g_key, grp_rows in groups_map.items():
        if g_key in test_keys:
            test_recs.extend(grp_rows)
        elif g_key in val_keys:
            val_recs.extend(grp_rows)
        else:
            train_recs.extend(grp_rows)

    return train_recs, val_recs, test_recs


# ─── Preprocessing: Train-Only Imputation + Missingness Indicators ───────────

def fit_preprocessor(train_records: List[Dict[str, Any]], feature_names: List[str]) -> Dict[str, Any]:
    """Fit median imputer and standardization stats strictly on training data."""
    medians: Dict[str, float] = {}
    means: Dict[str, float] = {}
    stds: Dict[str, float] = {}

    for feat in feature_names:
        vals = sorted(
            r["features"][feat] for r in train_records
            if r["features"].get(feat) is not None
        )
        if vals:
            mid = len(vals) // 2
            med = vals[mid] if len(vals) % 2 == 1 else 0.5 * (vals[mid - 1] + vals[mid])
        else:
            med = 0.0
        medians[feat] = float(med)

        imputed = [
            float(r["features"][feat]) if r["features"].get(feat) is not None else float(med)
            for r in train_records
        ]
        mean = sum(imputed) / max(len(imputed), 1)
        var = sum((x - mean) ** 2 for x in imputed) / max(len(imputed), 1)
        std = math.sqrt(var) if var > 1e-9 else 1.0
        means[feat] = float(mean)
        stds[feat] = float(std)

    expanded_features = list(feature_names) + [f"{f}_missing" for f in feature_names]
    return {
        "feature_names": feature_names,
        "expanded_features": expanded_features,
        "medians": medians,
        "means": means,
        "stds": stds,
    }


def transform_records(
    records: List[Dict[str, Any]],
    preprocessor: Dict[str, Any],
) -> Tuple[List[List[float]], List[int], List[Any]]:
    """Transform records into standardized numeric matrix + missingness indicators."""
    feature_names = preprocessor["feature_names"]
    medians = preprocessor["medians"]
    means = preprocessor["means"]
    stds = preprocessor["stds"]

    X: List[List[float]] = []
    y: List[int] = []
    subgroups: List[Any] = []

    for rec in records:
        numeric_part = []
        missing_part = []
        for feat in feature_names:
            raw_val = rec["features"].get(feat)
            if raw_val is None:
                missing_part.append(1.0)
                filled = medians[feat]
            else:
                missing_part.append(0.0)
                filled = float(raw_val)
            numeric_part.append((filled - means[feat]) / stds[feat])
        X.append(numeric_part + missing_part)
        y.append(int(rec["label"]))
        subgroups.append(rec.get("subgroup"))

    return X, y, subgroups


# ─── Portable Calibrated Logistic Baseline (Always Available) ───────────────

def fit_logistic_platt(
    X_train: List[List[float]],
    y_train: List[int],
    X_val: List[List[float]],
    y_val: List[int],
    l2: float = 0.05,
    epochs: int = 250,
    lr: float = 0.15,
) -> Dict[str, Any]:
    """
    Train an L2-regularized Logistic Regression model with Platt sigmoid calibration
    fit on the validation split (dependency-free fallback & portable artifact).
    """
    n_samples = len(X_train)
    n_features = len(X_train[0])
    weights = [0.0] * n_features
    bias = 0.0

    for _ in range(epochs):
        grad_w = [0.0] * n_features
        grad_b = 0.0
        for row, label in zip(X_train, y_train):
            z = bias + sum(w * x for w, x in zip(weights, row))
            pred = _sigmoid(z)
            err = pred - label
            grad_b += err
            for j, x in enumerate(row):
                grad_w[j] += err * x
        inv_n = 1.0 / max(n_samples, 1)
        bias -= lr * grad_b * inv_n
        for j in range(n_features):
            weights[j] -= lr * (grad_w[j] * inv_n + l2 * weights[j])

    # Platt calibration on validation logits: p = sigmoid(a * logit + b)
    a_cal, b_cal = 1.0, 0.0
    if X_val:
        val_logits = [bias + sum(w * x for w, x in zip(weights, row)) for row in X_val]
        for _ in range(120):
            ga, gb = 0.0, 0.0
            for z, label in zip(val_logits, y_val):
                p = _sigmoid(a_cal * z + b_cal)
                err = p - label
                ga += err * z
                gb += err
            inv_v = 1.0 / len(val_logits)
            a_cal -= 0.1 * (ga * inv_v + 0.01 * (a_cal - 1.0))
            b_cal -= 0.1 * (gb * inv_v)

    return {
        "model_type": "calibrated_logistic_regression",
        "weights": weights,
        "bias": bias,
        "platt_a": a_cal,
        "platt_b": b_cal,
    }


def predict_logistic_platt(model_dict: Dict[str, Any], X: List[List[float]]) -> List[float]:
    weights = model_dict["weights"]
    bias = model_dict["bias"]
    a_cal = model_dict.get("platt_a", 1.0)
    b_cal = model_dict.get("platt_b", 0.0)
    probs = []
    for row in X:
        logit = bias + sum(w * x for w, x in zip(weights, row))
        probs.append(_sigmoid(a_cal * logit + b_cal))
    return probs


# ─── Optional LightGBM / XGBoost / Sklearn Trainers ──────────────────────────

def _try_train_optional_gbdt(
    X_train: List[List[float]],
    y_train: List[int],
    X_val: List[List[float]],
    y_val: List[int],
    X_test: List[List[float]],
    y_test: List[int],
    subgroups_test: List[Any],
) -> Tuple[Optional[Any], Optional[Dict[str, Any]]]:
    """Train LightGBM or XGBoost + calibration if installed, else return (None, None)."""
    candidates: List[Tuple[str, Any, Dict[str, Any]]] = []
    try:
        import lightgbm as lgb
        from sklearn.calibration import CalibratedClassifierCV
        base = lgb.LGBMClassifier(
            n_estimators=120, learning_rate=0.05, num_leaves=15,
            random_state=42, verbosity=-1,
        )
        base.fit(X_train, y_train)
        cal = CalibratedClassifierCV(base, method="sigmoid", cv="prefit")
        cal.fit(X_val, y_val)
        val_probs = cal.predict_proba(X_val)[:, 1].tolist()
        test_probs = cal.predict_proba(X_test)[:, 1].tolist()
        candidates.append((
            "calibrated_lightgbm",
            cal,
            {
                "val_metrics": evaluate_predictions(y_val, val_probs),
                "test_metrics": evaluate_predictions(y_test, test_probs, subgroups_test),
            },
        ))
    except Exception:
        pass

    try:
        import xgboost as xgb
        from sklearn.calibration import CalibratedClassifierCV
        base = xgb.XGBClassifier(
            n_estimators=120, learning_rate=0.05, max_depth=4,
            eval_metric="logloss", random_state=42,
        )
        base.fit(X_train, y_train)
        cal = CalibratedClassifierCV(base, method="sigmoid", cv="prefit")
        cal.fit(X_val, y_val)
        val_probs = cal.predict_proba(X_val)[:, 1].tolist()
        test_probs = cal.predict_proba(X_test)[:, 1].tolist()
        candidates.append((
            "calibrated_xgboost",
            cal,
            {
                "val_metrics": evaluate_predictions(y_val, val_probs),
                "test_metrics": evaluate_predictions(y_test, test_probs, subgroups_test),
            },
        ))
    except Exception:
        pass

    if not candidates:
        return None, None

    best_name, best_obj, best_metrics = max(
        candidates,
        key=lambda item: item[2]["val_metrics"].get("roc_auc") or 0.0,
    )
    return best_obj, {"model_type": best_name, **best_metrics}


# ─── End-to-End Pipeline Runner ──────────────────────────────────────────────

def train_pipeline(
    csv_path: Path,
    target_col: str,
    dataset_name: str = "kaggle_clinical",
    group_col: Optional[str] = None,
    subgroup_col: Optional[str] = None,
    feature_cols: Optional[List[str]] = None,
    output_root: Path = ARTIFACTS_ROOT,
    min_present_features: int = 3,
    seed: int = 42,
) -> Dict[str, Any]:
    """Run full group-aware training, evaluation, and versioned artifact persistence."""
    records, feature_names = load_csv_records(
        csv_path=csv_path,
        target_col=target_col,
        group_col=group_col,
        subgroup_col=subgroup_col,
        feature_cols=feature_cols,
    )
    train_recs, val_recs, test_recs = group_aware_split(records, seed=seed)

    preprocessor = fit_preprocessor(train_recs, feature_names)
    X_train, y_train, _ = transform_records(train_recs, preprocessor)
    X_val, y_val, _ = transform_records(val_recs, preprocessor)
    X_test, y_test, sub_test = transform_records(test_recs, preprocessor)

    # Always train portable calibrated logistic baseline
    logistic_model = fit_logistic_platt(X_train, y_train, X_val, y_val)
    val_probs = predict_logistic_platt(logistic_model, X_val)
    test_probs = predict_logistic_platt(logistic_model, X_test)

    val_metrics = evaluate_predictions(y_val, val_probs)
    test_metrics = evaluate_predictions(y_test, test_probs, sub_test)

    # Optionally train LightGBM / XGBoost if installed
    gbdt_obj, gbdt_summary = _try_train_optional_gbdt(
        X_train, y_train, X_val, y_val, X_test, y_test, sub_test
    )

    version = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    artifact_dir = output_root / f"{dataset_name}_v{version}"
    artifact_dir.mkdir(parents=True, exist_ok=True)

    artifact_payload = {
        "version": version,
        "dataset_name": dataset_name,
        "created_at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "disclaimer": DISCLAIMER,
        "min_present_features": min_present_features,
        "preprocessor": preprocessor,
        "model": logistic_model,
        "val_metrics": val_metrics,
        "test_metrics": test_metrics,
        "optional_gbdt": gbdt_summary,
    }

    model_json_path = artifact_dir / "model.json"
    with open(model_json_path, "w", encoding="utf-8") as f:
        json.dump(artifact_payload, f, indent=2)

    metadata_path = artifact_dir / "metadata.json"
    metadata = {
        "version": version,
        "dataset_name": dataset_name,
        "feature_names": feature_names,
        "splits": {"train": len(train_recs), "val": len(val_recs), "test": len(test_recs)},
        "val_metrics": val_metrics,
        "test_metrics": test_metrics,
        "optional_gbdt": gbdt_summary,
        "disclaimer": DISCLAIMER,
    }
    with open(metadata_path, "w", encoding="utf-8") as f:
        json.dump(metadata, f, indent=2)

    if gbdt_obj is not None:
        try:
            import joblib
            joblib.dump({"preprocessor": preprocessor, "model": gbdt_obj}, artifact_dir / "model.joblib")
        except Exception as exc:
            logger.warning(f"[KaggleTrain] Could not serialize model.joblib: {exc}")

    # Update latest pointer
    output_root.mkdir(parents=True, exist_ok=True)
    with open(output_root / "latest.json", "w", encoding="utf-8") as f:
        json.dump({"latest_dir": artifact_dir.name, "model_json": str(model_json_path)}, f, indent=2)

    logger.info(
        f"[KaggleTrain] Saved artifact {artifact_dir.name} | "
        f"test ROC-AUC={test_metrics.get('roc_auc')} | ECE={test_metrics.get('ece')}"
    )
    return {
        "artifact_dir": str(artifact_dir),
        "model_json": str(model_json_path),
        "metadata": metadata,
    }


def main(argv: Optional[List[str]] = None) -> None:
    logging.basicConfig(level=logging.INFO)
    parser = argparse.ArgumentParser(
        description="Train calibrated clinical risk models on Kaggle or local CSV datasets."
    )
    parser.add_argument("--csv", type=str, help="Path to local CSV dataset.")
    parser.add_argument("--kaggle-dataset", type=str, help="Kaggle dataset slug (owner/dataset).")
    parser.add_argument("--target", required=True, help="Binary target column name.")
    parser.add_argument("--dataset-name", default="kaggle_clinical", help="Artifact prefix.")
    parser.add_argument("--group-col", default=None, help="Patient/group ID column for leak-free splits.")
    parser.add_argument("--subgroup-col", default=None, help="Optional subgroup column for slice metrics.")
    parser.add_argument("--min-features", type=int, default=3, help="Minimum real features required at inference.")
    args = parser.parse_args(argv)

    if not args.csv and not args.kaggle_dataset:
        parser.error("Provide either --csv or --kaggle-dataset")

    csv_path = Path(args.csv) if args.csv else download_kaggle_dataset(
        args.kaggle_dataset, ARTIFACTS_ROOT / "raw" / args.dataset_name
    )
    res = train_pipeline(
        csv_path=csv_path,
        target_col=args.target,
        dataset_name=args.dataset_name,
        group_col=args.group_col,
        subgroup_col=args.subgroup_col,
        min_present_features=args.min_features,
    )
    print(json.dumps(res, indent=2))


if __name__ == "__main__":
    main()
