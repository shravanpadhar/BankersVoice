"use client";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export function RocChart({ fpr, tpr }: { fpr: number[]; tpr: number[] }) {
  const data = fpr.map((x, i) => ({ fpr: Math.round(x * 1000) / 1000, tpr: tpr[i], chance: x }));
  return (
    <ResponsiveContainer width="100%" height={240}>
      <LineChart data={data}>
        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
        <XAxis dataKey="fpr" type="number" domain={[0, 1]} fontSize={12} label={{ value: "False positive rate", position: "insideBottom", offset: -2, fontSize: 11 }} />
        <YAxis domain={[0, 1]} fontSize={12} />
        <Tooltip />
        <Line dataKey="tpr" stroke="#1E3A8A" dot={false} strokeWidth={2} name="ROC" />
        <Line dataKey="chance" stroke="#94A3B8" dot={false} strokeDasharray="4 4" name="Chance" />
      </LineChart>
    </ResponsiveContainer>
  );
}
