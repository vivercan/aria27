"use client";
import { useTheme } from "@/contexts/ThemeContext";
// Fixed distribution keeps the animation stable across renders and hydration.
const particles = Array.from({ length: 20 }, (_, id) => ({
  id, x: (id * 37 + 13) % 100, y: (id * 61 + 7) % 100,
  delay: ((id * 17) % 80) / 10, size: 28 + (id * 7) % 24,
  duration: 10 + ((id * 11) % 50) / 10,
}));

const SeasonEffects = () => {
  const { season } = useTheme();
  if (season === "normal" || particles.length === 0) return null;

  const getEmoji = () => {
    switch (season) {
      case "valentine": return ["💕", "❤️", "💗", "💖", "🌹", "💘"];
      case "halloween": return ["👻", "🎃", "🦇", "💀", "🕷️", "🕸️"];
      case "christmas": return ["❄️", "🎄", "⭐", "🎅", "🎁", "☃️"];
      case "diademuertos": return ["💀", "🌺", "🕯️", "💐", "✨", "🦋"];
      default: return [];
    }
  };

  const emojis = getEmoji();

  return (
    <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
      {particles.map((p) => (
        <div
          key={p.id}
          className="absolute animate-float"
          style={{
            left: `${p.x}%`,
            top: `${p.y}%`,
            fontSize: `${p.size}px`,
            animationDelay: `${p.delay}s`,
            animationDuration: `${p.duration}s`,
            opacity: 0.4,
          }}
        >
          {emojis[p.id % emojis.length]}
        </div>
      ))}
    </div>
  );
};

export default SeasonEffects;
