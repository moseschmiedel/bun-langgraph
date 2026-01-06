import { AIMessage, type BaseMessage } from "@langchain/core/messages";
import {
  Annotation,
  messagesStateReducer,
  type Messages,
} from "@langchain/langgraph";
import { Effect } from "effect";
import { MissingMessageError } from "./errors";

type OrderSlots = "pizza_name" | "customer_address";

type PizzaId = number;
type PizzaName = string;
type PizzaAmount = number;

export const AgentState = Annotation.Root({
  messages: Annotation<BaseMessage[], Messages>({
    reducer: messagesStateReducer,
    default: () => [],
  }),
  input: Annotation<string>(),
  active_order: Annotation<boolean>(),
  ended: Annotation<boolean>(),
  message_is_valid: Annotation<boolean>(),
  pizzas: Annotation<Map<PizzaName, PizzaAmount>>(),
  user_name: Annotation<string | undefined>(),
  current_pizza_name: Annotation<PizzaName | undefined>(),
});

// Helper function to get the last AI message content
export function getLastAIMessageContent(messages: BaseMessage[]): Effect.Effect<string, MissingMessageError> {
  const aiMessages = messages.filter((m) => m instanceof AIMessage);
  if (aiMessages.length === 0) {
    return Effect.fail(new MissingMessageError());
  }
  const lastMessage = aiMessages[aiMessages.length - 1];
  if (!lastMessage) {
    return Effect.fail(new MissingMessageError());
  }

  const content = lastMessage.content;
  if (typeof content === "string") {
    return Effect.succeed(content);
  } else {
    return Effect.succeed(JSON.stringify(content));
  }
}
