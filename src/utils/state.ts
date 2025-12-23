import type { BaseMessage } from "@langchain/core/messages";
import {
  Annotation,
  messagesStateReducer,
  type Messages,
} from "@langchain/langgraph";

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
