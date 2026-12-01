import { createReactionCommand } from "../../lib/reactionCommand.js";

export default createReactionCommand({
  name: "cuddle",
  endpoint: "cuddle",
  description: "Merangkul seseorang dengan hangat (cuddle)",
  slashDescription: "Mengirimkan GIF anime rangkulan hangat ke seseorang",
  requiresTarget: true,
  targetDescription: "User yang ingin dirangkul",
  missingTargetMessage: "Mention seseorang yang ingin dirangkul!",
  formatTitle: (author, target) => `🥰 ${author} cuddles ${target}!`,
  caption: "Hangat dan nyaman~",
});
