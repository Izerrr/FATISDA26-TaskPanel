import { createReactionCommand } from "../../lib/reactionCommand.js";

export default createReactionCommand({
  name: "hug",
  endpoint: "hug",
  description: "Memeluk seseorang",
  slashDescription: "Memeluk seseorang menggunakan GIF anime",
  requiresTarget: true,
  targetDescription: "User yang ingin kamu peluk",
  missingTargetMessage: "Mention seseorang yang ingin kamu peluk!",
  formatTitle: (author, target) => `🤗 ${author} memeluk ${target}!`,
  caption: "That's sweet~ ✨",
});
