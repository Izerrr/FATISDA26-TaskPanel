import { EmbedBuilder, SlashCommandBuilder } from "discord.js";
import { all, create } from "mathjs";
import { Command } from "../../types.js";
import { getAuthor, isSlash, reply } from "../../lib/context.js";
import { BRAND_COLOR, FOOTER_ICON, FOOTER_TEXT } from "../../lib/constants.js";

const math = create(all);
const limitedEvaluate = math.evaluate;

math.import(
  {
    import: () => {
      throw new Error("Function import is disabled");
    },
    createUnit: () => {
      throw new Error("Function createUnit is disabled");
    },
    evaluate: () => {
      throw new Error("Function evaluate is disabled");
    },
    parse: () => {
      throw new Error("Function parse is disabled");
    },
    simplify: () => {
      throw new Error("Function simplify is disabled");
    },
    derivative: () => {
      throw new Error("Function derivative is disabled");
    },
    resolve: () => {
      throw new Error("Function resolve is disabled");
    },
    range: () => {
      throw new Error("Function range is disabled");
    },
    matrix: () => {
      throw new Error("Function matrix is disabled");
    },
    ones: () => {
      throw new Error("Function ones is disabled");
    },
    zeros: () => {
      throw new Error("Function zeros is disabled");
    },
    identity: () => {
      throw new Error("Function identity is disabled");
    },
  },
  { override: true },
);

const command: Command = {
  name: "calculate",
  category: "utility",
  description: "Kalkulator matematika",
  data: new SlashCommandBuilder()
    .setName("calculate")
    .setDescription("Kalkulator matematika")
    .addStringOption((option) =>
      option
        .setName("ekspresi")
        .setDescription("Rumus/angka matematika (Contoh: 10 + 5 * 2)")
        .setMaxLength(200)
        .setRequired(true),
    ),

  async run(_client, context, args) {
    const author = getAuthor(context);
    const expression = (isSlash(context) ? context.options.getString("ekspresi") : args.join(" "))?.trim();

    if (!expression) {
      await reply(context, {
        content: isSlash(context) ? "Masukkan rumus matematika!" : "Please provide a math expression",
        ephemeral: true,
      });
      return;
    }

    if (expression.length > 200 || /[\r\n;]/.test(expression)) {
      await reply(context, {
        content: "❌ Ekspresi maksimal 200 karakter satu baris tanpa titik koma (`;`).",
        ephemeral: true,
      });
      return;
    }

    let resp: unknown;
    try {
      resp = limitedEvaluate(expression, Object.create(null) as Record<string, unknown>);
      if (typeof resp === "function") {
        throw new Error("Invalid function output");
      }
    } catch {
      await reply(context, { content: "Please provide a **valid** math expression", ephemeral: true });
      return;
    }

    const safeExpr = expression.replace(/```/g, "'''").slice(0, 900);
    const safeAns = String(resp).replace(/```/g, "'''").slice(0, 900);

    const embed = new EmbedBuilder()
      .setColor(BRAND_COLOR)
      .setTitle("Calculator")
      .addFields(
        { name: "Expression", value: `\`\`\`css\n${safeExpr}\`\`\`` },
        { name: "Answer", value: `\`\`\`css\n${safeAns}\`\`\`` }
      )
      .setFooter({ text: `${FOOTER_TEXT} | Command requested by: ${author.tag}`, iconURL: FOOTER_ICON });

    await reply(context, { embeds: [embed] });
  },
};

export default command;
