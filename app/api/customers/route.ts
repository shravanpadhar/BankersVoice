import { getStore } from "@/lib/db";
import { json, safe } from "@/lib/http";
import { SCENARIOS } from "@/lib/personas/scenarios";

export const dynamic = "force-dynamic";

/** Synthetic customers for the picker. Masked; the identity hint is shown so demo users can pass verification. */
export const GET = safe(async () => {
  const rows = await getStore().listCustomers();
  return json({
    customers: rows.map(({ customer: c, loan: l }) => {
      const [first, ...rest] = c.fullName.split(" ");
      return {
        id: c.id,
        name: `${first} ${rest.join(" ").charAt(0)}.`,
        language: c.preferredLanguage,
        phoneMasked: c.phoneMasked,
        riskBand: c.riskBand,
        product: l.product,
        accountMasked: `XXXX${l.accountLast4}`,
        daysPastDue: l.daysPastDue,
        status: l.status,
        collectionsPaused: c.collectionsPaused,
        verifyHint: { dobYear: c.dobYear, mobileLast4: c.mobileLast4 },
        eligibleScenarios: SCENARIOS.filter((s) => s.direction === "inbound" || s.eligible(c, l)).map((s) => s.id),
      };
    }),
  });
});
