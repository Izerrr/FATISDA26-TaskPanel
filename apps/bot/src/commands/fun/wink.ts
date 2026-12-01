import { createReactionCommand } from "../../lib/reactionCommand.js";

export default createReactionCommand({
  name: "wink",
  endpoint: "wink",
  description: "Mengedipkan mata (wink)",
  slashDescription: "Mengirimkan GIF anime mengedipkan mata (wink)",
  requiresTarget: false,
  formatTitle: (author) => `😉 ${author} winks!`,
});
