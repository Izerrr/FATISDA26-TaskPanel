import { createReactionCommand } from "../../lib/reactionCommand.js";

export default createReactionCommand({
  name: "punch",
  endpoint: "punch",
  description: "Memukul seseorang",
  slashDescription: "Memukul seseorang menggunakan GIF anime",
  requiresTarget: true,
  targetDescription: "User yang ingin dipukul",
  missingTargetMessage: "Mention seseorang yang ingin dipukul!",
  formatTitle: (author, target) => `👊 ${author} memukul ${target}!`,
  caption: "Pasti sakit tuh...",
});
