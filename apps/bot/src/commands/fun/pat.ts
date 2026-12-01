import { createReactionCommand } from "../../lib/reactionCommand.js";

export default createReactionCommand({
  name: "pat",
  endpoint: "pat",
  description: "Mengelus kepala seseorang (pat)",
  slashDescription: "Mengelus kepala seseorang menggunakan GIF anime",
  requiresTarget: true,
  targetDescription: "User yang ingin dielus",
  missingTargetMessage: "Mention seseorang yang ingin dielus!",
  formatTitle: (author, target) => `🫶 ${author} mengelus kepala ${target}!`,
  caption: "Puk puk, semangat nugasnya~",
});
