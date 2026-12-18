import { CallDetail } from "@/components/calls/CallDetail";
export const metadata = { title: "Call detail — BankersVoice" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CallDetail id={id} />;
}
