import { Suspense } from "react";
import { CallPanel } from "@/components/call/CallPanel";
import { Skeleton } from "@/components/common/States";

export const metadata = { title: "Try a call — BankersVoice" };

export default function TryPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-7xl p-6"><Skeleton className="h-[480px]" /></div>}>
      <CallPanel />
    </Suspense>
  );
}
