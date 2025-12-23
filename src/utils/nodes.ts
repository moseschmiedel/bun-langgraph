import {
  AIMessage,
  FunctionMessage,
  type BaseMessage,
} from "@langchain/core/messages";

import { AgentState } from "./state";
import { END } from "@langchain/langgraph";

export type Nodes = "entry" | "checker" | "order_form" | "retrieval" | "end";

export enum OrderSlots {
  PIZZA_NAME = "current_pizza_name",
  USER_NAME = "user_name",
}

// Simple logger utility
const logger = {
  info: (message: string) => console.log(`[INFO] ${message}`),
};

export const CheckerNode = (keywords: string[] = ["order", "pizza"]) => ({
  invoke: (state: typeof AgentState.State) => {
    if (state.active_order) return state;

    const _input = state.input.toLowerCase();
    if (!keywords.every((keyword) => _input.includes(keyword))) {
      state.messages.push(
        new AIMessage(
          "Invalid order. Please specify a pizza order. Try writing 'I want to order a pizza'.",
        ),
      );
      return {
        ...state,
        message_is_valid: false,
      };
    } else {
      return {
        ...state,
        active_order: true,
        message_is_valid: true,
      };
    }
  },
  route: (state: typeof AgentState.State) => {
    if (state.active_order) {
      logger.info("Routing to retrieval node");
      return "retrieval";
    } else {
      logger.info("Routing to end node");
      return END;
    }
  },
});

/**
 * Collects the slots for the pizza order
 */
export const OrderNode = () => ({
  invoke: (
    state: typeof AgentState.State,
  ): Partial<typeof AgentState.State> => {
    const missingSlots: OrderSlots[] = [];

    if (!state.current_pizza_name) {
      missingSlots.push(OrderSlots.PIZZA_NAME);
    }
    if (!state.user_name) {
      missingSlots.push(OrderSlots.USER_NAME);
    }

    if (missingSlots.length === 0) {
      state.messages.push(
        new AIMessage(
          "Thank you for providing all the details. Your order is being processed!",
        ),
      );
      logger.info("Order completed");
      return {
        messages: state.messages,
        ended: true,
        message_is_valid: true,
      };
    }

    const nextSlot = missingSlots[0];

    if (nextSlot === OrderSlots.PIZZA_NAME) {
      state.messages.push(new AIMessage("What pizza would you like to order?"));
      state.messages.push(
        new FunctionMessage({
          content: OrderSlots.PIZZA_NAME,
          name: OrderSlots.PIZZA_NAME,
        }),
      );
      logger.info("Requesting pizza name");
      return {
        messages: state.messages,
        ended: state.ended,
        message_is_valid: false,
      };
    } else if (nextSlot === OrderSlots.USER_NAME) {
      state.messages.push(new AIMessage("What is your name?"));
      state.messages.push(
        new FunctionMessage({
          content: OrderSlots.USER_NAME,
          name: OrderSlots.USER_NAME,
        }),
      );
      logger.info("Requesting user name");
      return {
        messages: state.messages,
        ended: state.ended,
        message_is_valid: false,
      };
    }

    return state;
  },
});

/**
 * This node validates the last user message with a provided function
 */
export const ValidationNode = (
  validationFunction: (msg: BaseMessage) => boolean,
  errorNode: Nodes = "end",
  successNode: Nodes = "end",
) => ({
  invoke: (
    state: typeof AgentState.State,
  ): Partial<typeof AgentState.State> => {
    const msg = state.messages.at(-1);

    if (!msg || !validationFunction(msg)) {
      state.messages.push(
        new AIMessage({ content: "Invalid input. Please try again." }),
      );
      return {
        messages: state.messages,
        ended: state.ended,
        message_is_valid: false,
      };
    } else {
      return {
        messages: state.messages,
        ended: state.ended,
        message_is_valid: true,
      };
    }
  },
  route: (state: typeof AgentState.State): Nodes => {
    if (state.message_is_valid) {
      return successNode;
    } else {
      return errorNode;
    }
  },
});

/**
 * This node extracts the information from user input
 */
export const RetrievalNode = () => ({
  invoke: (
    state: typeof AgentState.State,
  ): Partial<typeof AgentState.State> => {
    const lastMessage: BaseMessage | string | undefined =
      state.messages.length > 0 ? state.messages.at(-1) : "No message";

    if (
      !state.active_order ||
      !lastMessage ||
      !(lastMessage instanceof FunctionMessage)
    ) {
      logger.info("Not active order or not function message.");
      return {
        messages: state.messages,
        ended: state.ended,
      };
    }

    const _input = state.input.toLowerCase();

    if (lastMessage.content === OrderSlots.PIZZA_NAME) {
      logger.info(`Pizza name collected: ${_input}`);
      const pizzas = state.pizzas ?? new Map();
      const currentAmount = pizzas.get(_input) ?? 0;
      pizzas.set(_input, currentAmount + 1);
      return {
        messages: state.messages,
        current_pizza_name: _input,
        pizzas: pizzas,
        ended: state.ended,
      };
    } else if (lastMessage.content === OrderSlots.USER_NAME) {
      logger.info(`User name collected: ${_input}`);
      return {
        messages: state.messages,
        user_name: _input,
        ended: state.ended,
      };
    }

    return {
      messages: state.messages,
      ended: state.ended,
    };
  },
});
