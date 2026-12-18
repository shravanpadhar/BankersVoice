export function PersonaAvatar({ name, color, speaking = false, size = 96 }: { name: string; color: string; speaking?: boolean; size?: number }) {
  const initials = name.replace("Mr. ", "").split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  return (
    <div
      className={`rounded-full flex items-center justify-center font-semibold text-white ${speaking ? "bv-speaking" : ""}`}
      style={{ width: size, height: size, background: color, fontSize: size / 3, boxShadow: `0 0 0 4px white, 0 0 0 7px ${color}33`, ["--ring" as string]: `${color}66` }}
      aria-hidden
    >
      {initials}
    </div>
  );
}
