// Content pillars — single source of truth for labels + colors.
//
// Replaced Growth / Authority / Income on 2026-08-10. Those were business
// outcomes, not content angles, so they described what Julie wanted FROM a post
// rather than what the post is ABOUT. The new four are angles a viewer can feel.
//
// A food item can serve any pillar. The item does not determine the pillar; the
// lens does. The same cake is Skill if you show how it is built, Mindset if it
// is about permission to enjoy it, Lifestyle if it is Tuesday, and Passions if
// there is 600 years of history behind it.
export type Slot = "skill" | "mindset" | "lifestyle" | "passions";

export const SLOTS: Record<Slot, { label: string; color: number; hex: string; emoji: string }> = {
  skill: { label: "Skill", color: 0x0ea5e9, hex: "#0ea5e9", emoji: "🔪" },
  mindset: { label: "Mindset", color: 0xa855f7, hex: "#a855f7", emoji: "🧠" },
  lifestyle: { label: "Lifestyle", color: 0x10b981, hex: "#10b981", emoji: "🧺" },
  passions: { label: "Passions", color: 0xf43f5e, hex: "#f43f5e", emoji: "🔥" },
};

export function slotMeta(slot: string | null | undefined) {
  return (slot && SLOTS[slot as Slot]) || { label: slot ?? "—", color: 0x9ca3af, hex: "#9ca3af", emoji: "•" };
}
