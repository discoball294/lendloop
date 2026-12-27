export const categories = ["power tools", "hand tools", "garden", "kitchen", "camping", "other"] as const;
export const conditions = ["like new", "good", "worn"] as const;

export type Category = (typeof categories)[number];
export type Condition = (typeof conditions)[number];
