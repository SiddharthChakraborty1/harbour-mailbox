const COLOURS = ["#1f5fbf", "#13294b", "#3b6ea8", "#5a4fb3", "#2f7d8c", "#8a5a00", "#6b7587"];

/** Initials in a coloured circle; the colour is stable per name. */
export default function Avatar({ name, size = 34 }: { name: string; size?: number }) {
  const initials = name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();
  const colour = COLOURS[[...name].reduce((sum, c) => sum + c.charCodeAt(0), 0) % COLOURS.length];
  return (
    <span className="avatar" style={{ width: size, height: size, background: colour, fontSize: size * 0.38 }}>
      {initials}
    </span>
  );
}
