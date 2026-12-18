import { DemoBadge } from "@/components/common/DemoBadge";

export const metadata = { title: "Mock payment link — BankersVoice", robots: { index: false } };

export default function MockPay() {
  return (
    <div className="mx-auto max-w-md px-4 py-16 text-center">
      <DemoBadge />
      <h1 className="mt-6 text-2xl font-semibold">Mock payment link</h1>
      <p className="mt-3 text-sm text-muted">In a real bank this would open the official payment page. This demo never collects card numbers, UPI PINs or OTPs, and no money moves.</p>
    </div>
  );
}
