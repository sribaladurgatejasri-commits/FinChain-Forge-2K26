"""Train on generated financial scenarios only; no customer records."""
from pathlib import Path
import csv, json
import numpy as np
import joblib
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import train_test_split
from sklearn.metrics import accuracy_score, roc_auc_score, confusion_matrix

BASE = Path(__file__).resolve().parent
FEATURES = ["monthly_income", "monthly_debt", "missed_payments", "amount", "tenure_months", "debt_to_income", "installment_to_income"]

def features(income, debt, missed, amount, tenure):
    return [income, debt, missed, amount, tenure, debt / income, (amount / tenure) / income]

def train():
    rng = np.random.default_rng(42)
    n = 3600
    income = rng.integers(12000, 180001, n)
    debt = (income * rng.uniform(0, .75, n)).astype(int)
    missed = rng.integers(0, 7, n)
    amount = rng.integers(5000, 600001, n)
    tenure = rng.integers(3, 61, n)
    x = np.array([features(*row) for row in zip(income, debt, missed, amount, tenure)])
    # Labels generated from a noisy, explicitly synthetic rule; not real defaults.
    logits = -3.2 + 4.0*x[:,5] + 0.55*x[:,2] + 3.0*x[:,6] - .000004*x[:,0]
    probability = 1/(1+np.exp(-np.clip(logits, -30, 30)))
    y = rng.binomial(1, probability)
    idx = np.arange(n)
    train_idx, test_idx = train_test_split(idx, test_size=.25, random_state=42, stratify=y)
    model = Pipeline([("scale", StandardScaler()), ("classifier", LogisticRegression(max_iter=1000, random_state=42))])
    model.fit(x[train_idx], y[train_idx])
    test_y = model.predict(x[test_idx])
    meta = {"version":"synthetic-logistic-v1","records":n,"training_records":len(train_idx),"test_records":len(test_idx),
            "accuracy":round(float(accuracy_score(y[test_idx],test_y)),4),
            "roc_auc":round(float(roc_auc_score(y[test_idx],model.predict_proba(x[test_idx])[:,1])),4),
            "confusion_matrix":confusion_matrix(y[test_idx],test_y).tolist(),
            "features":FEATURES,"label":"synthetic simulated default (1)","random_seed":42}
    with (BASE/"dataset.csv").open("w",newline="") as f:
        writer=csv.writer(f); writer.writerow(FEATURES+["synthetic_default"])
        writer.writerows([list(row)+[int(label)] for row,label in zip(x,y)])
    joblib.dump(model,BASE/"model.joblib")
    (BASE/"metrics.json").write_text(json.dumps(meta,indent=2))
    print(json.dumps(meta,indent=2))
    return model,meta

if __name__ == "__main__":
    train()
