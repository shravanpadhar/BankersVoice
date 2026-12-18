# %% [markdown]
# # 01 · Synthetic Nova Demo Bank portfolio (CPU)
# Generates **2,000** fictional customers + loans with realistic INR distributions, then a **60-row demo subset**
# (`customers_demo.json`) that covers every BankersVoice scenario (≥ 3 eligible customers each).
#
# Outputs in `/kaggle/working/`: `portfolio.csv`, `customers_demo.json`. Download them and commit to `data/exports/`.
# No real people, no real bank data.

# %%
import json, uuid, numpy as np, pandas as pd
from datetime import date, timedelta

rng = np.random.default_rng(42)
TODAY = date.today()
N = 2000

FIRST = ["Aarav","Vivaan","Aditya","Rohan","Karan","Siddharth","Rahul","Vikram","Arjun","Manish","Ananya","Diya",
         "Priyanka","Sneha","Kavya","Pooja","Neha","Lakshmi","Meenakshi","Fatima","Imran","Harpreet","Gurpreet",
         "Suresh","Ramesh","Deepa","Anjali","Nikhil","Tanvi","Farhan","Sanjay","Bhavna","Yusuf","Jaya","Arvind"]
LAST = ["Sharma","Verma","Iyer","Nair","Reddy","Patel","Shah","Gupta","Singh","Kulkarni","Deshpande","Banerjee",
        "Chatterjee","Menon","Rao","Khan","Joshi","Mehta","Pillai","Gill","Das","Bose","Kapoor","Naidu"]
PROFILES = ["due_soon","card_current","card_overdue","dpd_bounce","dpd_mid","dpd_severe","closed",
            "foreclosure","fd_maturing","kyc_due","new_loan","home_low_risk"]
# Portfolio mix: most accounts are current; a realistic minority is delinquent.
PROFILE_P = np.array([30,10,4,5,4,2,8,2,8,8,12,7], dtype=float); PROFILE_P /= PROFILE_P.sum()

def r50(x, to=50): return int(round(x / to) * to)

def make(profile):
    product = rng.choice(["home","car","personal"], p=[.3,.3,.4])
    if profile in ("card_current","card_overdue"): product = "card"
    if profile == "home_low_risk": product = "home"
    # log-normal principal per product (INR)
    principal = {"home": r50(np.clip(rng.lognormal(15.2, .45), 1.2e6, 1.2e7), 10000),
                 "car": r50(np.clip(rng.lognormal(13.5, .35), 3e5, 2e6), 5000),
                 "personal": r50(np.clip(rng.lognormal(12.6, .5), 5e4, 1.5e6), 5000),
                 "card": r50(np.clip(rng.lognormal(11.6, .5), 3e4, 5e5), 5000)}[product]
    tenure = {"home":240,"car":60,"personal":36,"card":12}[product]
    emi = r50(principal*0.05, 10) if product == "card" else r50(principal*1.35/tenure, 10)
    dpd, status, bounce, charge, fd, kyc = 0, "active", None, 0, None, None
    outstanding = r50(principal * rng.uniform(.3, .9), 10)
    risk = rng.uniform(.15, .45)
    if profile == "card_overdue": dpd, status, risk = int(rng.integers(3, 29)), "overdue", rng.uniform(.5,.8)
    if profile == "dpd_bounce": dpd = int(rng.integers(2, 15)); status="overdue"; bounce=str(TODAY - timedelta(days=dpd)); charge=590; risk=rng.uniform(.45,.75)
    if profile == "dpd_mid": dpd = int(rng.integers(15, 31)); status="overdue"; bounce=str(TODAY - timedelta(days=dpd)); charge=590; risk=rng.uniform(.6,.85)
    if profile == "dpd_severe": dpd, status, charge, risk = int(rng.integers(60, 91)), "overdue", 1180, rng.uniform(.8,.95)
    if profile == "closed": status, outstanding, risk = "closed", 0, rng.uniform(.05,.15)
    if profile == "foreclosure": status = "foreclosure_requested"
    if profile == "fd_maturing": fd = str(TODAY + timedelta(days=int(rng.integers(5, 26))))
    if profile == "kyc_due": kyc = str(TODAY + timedelta(days=int(rng.integers(3, 29))))
    if profile == "new_loan": outstanding = r50(principal * rng.uniform(.96, 1.0), 10)
    if profile == "home_low_risk": risk = rng.uniform(.05, .15)
    band = "low" if risk < .3 else "med" if risk < .6 else "high"
    cid, last4 = str(uuid.UUID(int=int(rng.integers(0, 2**63)) << 64 | int(rng.integers(0, 2**63)), version=4)), str(rng.integers(1000, 10000))
    customer = dict(id=cid, fullName=f"{rng.choice(FIRST)} {rng.choice(LAST)}",
                    preferredLanguage=str(rng.choice(["en-IN","multi","hi-IN"], p=[.6,.3,.1])),
                    phoneMasked=f"+91 XXXXX X{last4}", dobYear=int(rng.integers(1958, 2001)), mobileLast4=last4,
                    segment=str(rng.choice(["salaried","self-employed","senior-citizen","student"], p=[.55,.25,.12,.08])),
                    riskScore=round(float(risk),3), riskBand=band, collectionsPaused=False)
    loan = dict(id=str(uuid.uuid4()), customerId=cid, product=str(product), accountLast4=str(rng.integers(1000,10000)),
                principalInr=int(principal), outstandingInr=int(outstanding), emiInr=int(emi),
                emiDueDay=int(rng.choice([1,5,7,10,15])), daysPastDue=int(dpd), lastBounceDate=bounce,
                bounceChargeInr=int(charge), status=status, fdMaturityDate=fd, kycDueDate=kyc)
    return profile, customer, loan

rows = [make(p) for p in rng.choice(PROFILES, size=N, p=PROFILE_P)]
portfolio = pd.DataFrame([{**c, **{f"loan_{k}": v for k, v in l.items()}, "profile": p} for p, c, l in rows])
portfolio.to_csv("/kaggle/working/portfolio.csv", index=False)
portfolio.groupby(["profile"]).agg(n=("id","count"), avg_principal=("loan_principalInr","mean"), avg_dpd=("loan_daysPastDue","mean")).round(0)

# %% [markdown]
# ## Distribution checks

# %%
print(portfolio["loan_product"].value_counts(normalize=True).round(3))
print(portfolio["riskBand"].value_counts(normalize=True).round(3))
portfolio.groupby("loan_product")["loan_principalInr"].describe(percentiles=[.1,.5,.9]).round(0)

# %% [markdown]
# ## 60-row demo subset: 5 per profile so every scenario has ≥ 3 eligible customers

# %%
demo = []
for p in PROFILES:
    demo += [r for r in rows if r[0] == p][:5]
out = {"customers": [c for _, c, _ in demo], "loans": [l for _, _, l in demo]}
with open("/kaggle/working/customers_demo.json", "w") as f:
    json.dump(out, f, indent=1)
print(len(out["customers"]), "demo customers written")
