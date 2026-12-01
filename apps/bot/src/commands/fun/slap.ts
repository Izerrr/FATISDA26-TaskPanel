import { createReactionCommand } from "../../lib/reactionCommand.js";

export default createReactionCommand({
  name: "slap",
  endpoint: "slap",
  description: "Menampar seseorang secara bercanda",
  slashDescription: "Mengirimkan GIF anime tamparan bercanda ke seseorang",
  requiresTarget: true,
  targetDescription: "User target",
  missingTargetMessage: "Mention seseorang untuk command ini!",
  formatTitle: (author, target) => `👋 ${author} menampar ${target}!`,
  caption: "Waduh, auto sadar deadline!",
});
