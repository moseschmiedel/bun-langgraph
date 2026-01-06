import {
  AIMessage,
  FunctionMessage,
  ChatMessage,
  HumanMessage,
  type BaseMessage,
} from "@langchain/core/messages";

import { AgentState } from "./state";
import { Effect, Either, Logger, LogLevel } from "effect";
import { Command, START, END, } from "@langchain/langgraph";
import { InvalidInputError, MissingMessageError } from "./errors";

export type Nodes = typeof START | "checker" | "order_form" | "retrieval" | typeof END;

export enum OrderSlots {
  PIZZA_NAME = "current_pizza_name",
  USER_NAME = "user_name",
}

// Simple logger utility
const logger = {
  info: (message: string) => console.log(`[INFO] ${message}`),
};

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
  validationFunction: (msg: BaseMessage) => Effect.Effect<{}, InvalidInputError | MissingMessageError>,
  { errorNode, successNode }: { errorNode: Nodes, successNode: Nodes }
) => (
    state: typeof AgentState.State,
  ) => {
    const program = Effect.gen(function* () {
      yield* Effect.logDebug("State: ", state)
      const safeValidationFn = Effect.gen(function* () {
        const msg = state.input
        yield* Effect.logDebug(`Validating message: ${msg}`)
        if (!msg) {
          yield* new MissingMessageError();
        }
        yield* Effect.logDebug("Run validation");
        const result = yield* validationFunction(new HumanMessage(msg))
        yield* Effect.logDebug("Validation result: ", result)
        return result
      });

      const validationResult = yield* Effect.either(safeValidationFn);

      if (Either.isLeft(validationResult)) {
        const error = validationResult.left;
        if (error._tag === "MissingMessageError") {
          yield* Effect.logDebug("Missing message")
          state.messages.push(
            new AIMessage({ content: "Empty message received. Please provide valid input." })
          );
        } else
          if (error._tag === "InvalidInputError") {
            yield* Effect.logDebug("Invalid input")
            state.messages.push(
              new AIMessage({ content: `Invalid input received: ${error.reason}` })
            );
          }

        return new Command({
          update: {
              messages: state.messages,
          },
          goto: errorNode,
        });
      }

      state.messages.push(
        new AIMessage({ content: "Thank you for your input. Proceeding with the order." })
      );

      return new Command({
        update: {
          messages: state.messages,
        },
        goto: successNode,
      });
    });

    return Effect.runSync(program.pipe(Logger.withMinimumLogLevel(LogLevel.Info)));
  };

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
