import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { ASSISTANT_DOCSTRING } from "./constants";
import { generateText } from "ai";

const openrouter = createOpenRouter({
  apiKey:
    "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",
});

async function ask(user_input: string) {
  const deepseek_v3_2 = openrouter.chat("deepseek/deepseek-v3.2-speciale");
  const { text } = await generateText({
    model: deepseek_v3_2,
    messages: [
      {
        role: "system",
        content: [
          "You are a Named Entity Recognition Tool. ",
          "Recognize named entities and output the structured data as a JSON. \n",
          "**Output ONLY the structured data.**",
          "Below is a text for you to analyze.",
        ].join(""),
      },
      {
        role: "user",
        content: "My address is Gustav-Freytag Straße 12A in Leipzig.",
      },
      { role: "assistant", content: ASSISTANT_DOCSTRING },
      { role: "user", content: user_input },
    ],
  });

  return text;
}
