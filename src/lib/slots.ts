// G/A/I slot metadata — single source of truth for labels + colors.
// Mirrors project_jellieglass_ig cadence.
export type Slot = "growth" | "authority" | "income";

export const SLOTS: Record<Slot, { label: string; day: string; color: number; hex: string; emoji: string }> = {
  growth: { label: "Growth", day: "Thu", color: 0x3b82f6, hex: "#3b82f6", emoji: "📈" },
  authority: { label: "Authority", day: "Fri", color: 0xa855f7, hex: "#a855f7", emoji: "🏆" },
  income: { label: "Income", day: "Tue", color: 0xec4899, hex: "#ec4899", emoji: "📍" },
};

export function slotMeta(slot: string | null | undefined) {
  return (slot && SLOTS[slot as Slot]) || { label: slot ?? "—", day: "", color: 0x9ca3af, hex: "#9ca3af", emoji: "•" };
}
