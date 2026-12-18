from pathlib import Path
import json
import joblib
from fastapi import FastAPI
from pydantic import BaseModel, Field, ConfigDict
from train_model import features, FEATURES, train

BASE = Path(__file__).resolve().parent
if not (BASE/"model.joblib").exists() or not (BASE/"metrics.json").exists():
    MODEL, META = train()
else:
    MODEL = joblib.load(BASE/"model.joblib")
    META = json.loads((BASE/"metrics.json").read_text())

app = FastAPI(title="FinChain Forge Risk Engine", version="1.0.0")
class LoanInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    monthly_income: int = Field(ge=1000,le=1000000)
    monthly_debt: int = Field(ge=0,le=1000000)
    missed_payments: int = Field(ge=0,le=24)
    amount: int = Field(ge=1000,le=1000000)
    tenure_months: int = Field(ge=3,le=60)

@app.get("/health")
def health():
    return {"status":"ok","model":META["version"]}

@app.get("/metrics")
def metrics():
    return META

@app.post("/predict")
def predict(loan: LoanInput):
    x = features(loan.monthly_income,loan.monthly_debt,loan.missed_payments,loan.amount,loan.tenure_months)
    probability = float(MODEL.predict_proba([x])[0,1])
    scaled = MODEL.named_steps["scale"].transform([x])[0]
    contributions = scaled*MODEL.named_steps["classifier"].coef_[0]
    factors = [{"feature":FEATURES[i],"value":round(float(x[i]),4),"contribution":round(float(contributions[i]),4),"direction":"raises risk" if contributions[i]>0 else "lowers risk"} for i in sorted(range(len(x)),key=lambda i:abs(contributions[i]),reverse=True)]
    return {"probability":round(probability,4),"risk_score":round(probability*100,2),"category":"LOW" if probability<.35 else "MEDIUM" if probability<.65 else "HIGH",
            "factors":factors,"model":META["version"],"synthetic_only":True,
            "disclaimer":"Synthetic logistic regression demonstration. Not an actual credit decision."}

