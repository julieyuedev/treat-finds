// G/A/I slot metadata — single source of truth for labels + colors.
// Day-of-week pins removed 2026-08-07: posting-timing doctrine dropped, the
// calendar is flexible now, and the pinned days read as obligations.
export type Slot = "growth" | "authority" | "income";

export const SLOTS: Record<Slot, { label: string; color: number; hex: string; emoji: string }> = {
  growth: { label: "Growth", color: 0x3b82f6, hex: "#3b82f6", emoji: "📈" },
  authority: { label: "Authority", color: 0xa855f7, hex: "#a855f7", emoji: "🏆" },
  income: { label: "Income", color: 0xec4899, hex: "#ec4899", emoji: "📍" },
};

export function slotMeta(slot: string | null | undefined) {
  return (slot && SLOTS[slot as Slot]) || { label: slot ?? "—", color: 0x9ca3af, hex: "#9ca3af", emoji: "•" };
}
