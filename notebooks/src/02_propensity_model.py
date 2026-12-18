# %% [markdown]
# # 02 · Propensity-to-pay model (CPU)
# Trains on the public Kaggle dataset **"Give Me Some Credit"** (add it via *Add Input*).
# Target `SeriousDlqin2yrs` = serious delinquency within 2 years; propensity to pay = 1 − p.
#
# * **Shipped:** logistic regression on standardised features (the app re-implements it in TypeScript).
# * **Comparison:** LightGBM.
# * Reports ROC-AUC, PR-AUC, Brier score and a calibration table.
#
# Output: `/kaggle/working/propensity_model.json` → commit to `data/exports/`.

# %%
import glob, json, numpy as np, pandas as pd
from sklearn.model_selection import train_test_split
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score, average_precision_score, brier_score_loss, roc_curve
from sklearn.calibration import calibration_curve

path = glob.glob("/kaggle/input/**/cs-training.csv", recursive=True)
assert path, "Add the 'Give Me Some Credit' dataset as notebook input"
df = pd.read_csv(path[0]).drop(columns=[c for c in ["Unnamed: 0"] if c in pd.read_csv(path[0], nrows=1).columns])
FEATURES = ["RevolvingUtilizationOfUnsecuredLines","age","NumberOfTime30-59DaysPastDueNotWorse","DebtRatio",
            "MonthlyIncome","NumberOfOpenCreditLinesAndLoans","NumberOfTimes90DaysLate","NumberRealEstateLoansOrLines",
            "NumberOfTime60-89DaysPastDueNotWorse","NumberOfDependents"]
print(df.shape, df["SeriousDlqin2yrs"].mean().round(4))

# %% [markdown]
# ## Preprocessing (kept simple so TypeScript can reproduce it): median-impute, clip at the 99th percentile

# %%
X = df[FEATURES].copy()
y = df["SeriousDlqin2yrs"].values
X["MonthlyIncome"] = X["MonthlyIncome"].fillna(X["MonthlyIncome"].median())
X["NumberOfDependents"] = X["NumberOfDependents"].fillna(0)
clips = {c: float(X[c].quantile(.99)) for c in FEATURES}
for c in FEATURES:
    X[c] = X[c].clip(upper=clips[c])
X_tr, X_te, y_tr, y_te = train_test_split(X.values, y, test_size=.2, random_state=42, stratify=y)
means, stds = X_tr.mean(0), X_tr.std(0) + 1e-9
Z_tr, Z_te = (X_tr - means) / stds, (X_te - means) / stds

# %%
lr = LogisticRegression(max_iter=2000, C=1.0).fit(Z_tr, y_tr)
p_lr = lr.predict_proba(Z_te)[:, 1]
res = {"roc_auc": roc_auc_score(y_te, p_lr), "pr_auc": average_precision_score(y_te, p_lr), "brier": brier_score_loss(y_te, p_lr)}
print({k: round(v, 4) for k, v in res.items()})

# %%
try:
    import lightgbm as lgb
    gbm = lgb.LGBMClassifier(n_estimators=400, learning_rate=.05, num_leaves=31, subsample=.8, colsample_bytree=.8, random_state=42, verbose=-1)
    gbm.fit(X_tr, y_tr)
    p_gbm = gbm.predict_proba(X_te)[:, 1]
    res["lgbm_roc_auc"] = roc_auc_score(y_te, p_gbm)
    res["lgbm_pr_auc"] = average_precision_score(y_te, p_gbm)
    print("LightGBM", round(res["lgbm_roc_auc"], 4), round(res["lgbm_pr_auc"], 4))
except ImportError:
    print("lightgbm not available; skipping comparison")

# %% [markdown]
# ## Calibration (10 bins)

# %%
frac_pos, mean_pred = calibration_curve(y_te, p_lr, n_bins=10, strategy="quantile")
pd.DataFrame({"mean_predicted": mean_pred.round(4), "observed_rate": frac_pos.round(4)})

# %% [markdown]
# ## Export for the app (coefficients + 10 parity examples for `tests/propensity.test.ts`)

# %%
fpr, tpr, _ = roc_curve(y_te, p_lr)
idx = np.linspace(0, len(fpr) - 1, 60).astype(int)
examples = [{"x": [float(v) for v in X_te[i]], "p": float(p_lr[i])} for i in range(10)]
model = {
    "placeholder": False,
    "dataset": "Give Me Some Credit (Kaggle)",
    "target": "SeriousDlqin2yrs (score = P(delinquency); propensity to pay = 1 - score)",
    "features": FEATURES, "clip_upper": clips,
    "means": means.tolist(), "stds": stds.tolist(),
    "coef": lr.coef_[0].tolist(), "intercept": float(lr.intercept_[0]),
    **{k: float(v) for k, v in res.items()},
    "n_train": int(len(y_tr)), "n_test": int(len(y_te)),
    "roc_curve": {"fpr": [float(fpr[i]) for i in idx], "tpr": [float(tpr[i]) for i in idx]},
    "feature_importance": [{"feature": f, "coef": float(c)} for f, c in zip(FEATURES, lr.coef_[0])],
    "examples": examples,
}
with open("/kaggle/working/propensity_model.json", "w") as f:
    json.dump(model, f, indent=1)
print("saved; ROC-AUC", round(res["roc_auc"], 4))
