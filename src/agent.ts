import { StateGraph, START, END } from "@langchain/langgraph";
import { AIMessage, type BaseMessage } from "@langchain/core/messages";

import { AgentState, getLastAIMessageContent } from "./utils/state";
import { OrderNode, RetrievalNode, ValidationNode } from "./utils/nodes";
import { InvalidInputError, SystemSignalError } from "./utils/errors";
import { Effect, Either, Logger, LogLevel, Option } from "effect";
import { Terminal } from "@effect/platform"
import { BunRuntime, BunTerminal } from "@effect/platform-bun";

// Node names as constants
const CHECKER = "checker";
const RETRIEVAL = "retrieval";
const ORDER_FORM = "order_form";


const KEYWORDS: string[] = ["order", "pizza"]
const KEYWORDS_STR = KEYWORDS.map(k => `'${k}'`).join(", ");
function validatePizzaOrder(msg: BaseMessage) {
  return Effect.sync(() => {
    const msgContent = msg.content.toString().toLowerCase();
    for (const keyword of KEYWORDS) {
      if (!msgContent.includes(keyword)) {
        return Effect.fail(new InvalidInputError({ reason: `Expected keyword '${keyword}' was not found. All of [${KEYWORDS_STR}] must occur at least once in your input!` }))
      }
    }

    return Effect.succeed({});
  })
}



const program = Effect.gen(function* () {
  // Create node instances
  const orderNode = OrderNode();
  const retrievalNode = RetrievalNode();

  // Build the graph
  const graph = new StateGraph(AgentState)
    .addNode(CHECKER, ValidationNode(validatePizzaOrder, { successNode: RETRIEVAL, errorNode: CHECKER}), { ends: [RETRIEVAL, CHECKER]})
    .addNode(RETRIEVAL, retrievalNode.invoke)
    .addNode(ORDER_FORM, orderNode.invoke)
    .addEdge(START, CHECKER)
    .addEdge(RETRIEVAL, ORDER_FORM)
    .addEdge(ORDER_FORM, END)
    .compile();

  const terminal = yield* Terminal.Terminal

  let state: typeof AgentState.State = {
    input: "",
    messages: [
      new AIMessage({ content: "Hi! I am a pizza bot. I can help you order a pizza. What would you like to order?", }),
    ],
    active_order: false,
    ended: false,
    message_is_valid: false,
    pizzas: new Map(),
    user_name: undefined,
    current_pizza_name: undefined,
  };

  while (true) {
    const lastMessage = yield* getLastAIMessageContent(state.messages);
    yield* terminal.display(
      `-- Chatbot: ${lastMessage}\n`,
    );

    state.input = yield* readLine("-> Your response: ")

    state = yield* Effect.tryPromise(async () => graph.invoke(state));

    if (state.ended) {
      return;
    }
  }
}).pipe(
  Effect.catchTag("SystemSignalError", () => Effect.succeed({})),
  Effect.catchAll((error) => Effect.logFatal(`An error occured: ${error}`))
)

/**
 * Reads a line from the terminal with the given prompt.
 * @param prompt The prompt to display to the user.
 * @returns The line read from the terminal. Excludes the newline character.
 */
const readLine = (prompt: string) => Effect.gen(function* () {
  const terminal = yield* Terminal.Terminal
  yield* terminal.display(prompt)
  let line = ""
  const mailbox = yield* terminal.readInput

  while (true) {
    const message = yield* Effect.either(mailbox.take)
    yield* Effect.logDebug(`Received message: ${JSON.stringify(message)}`)
    if (Either.isRight(message)) {
      const input = message.right
      if (input.key.name === "c" && input.key.ctrl && !input.key.meta && !input.key.shift) {
        return yield* new SystemSignalError({ signal: "SIGINT" })
      } else
      if (
        (input.key.name === "d" && input.key.ctrl && !input.key.meta && !input.key.shift)
        || (input.key.name === "return")
      ) {
        break
      }
    } else {
      break
    }

    const token = message.right.input.pipe(Option.getOrElse(() => ""))
    yield* terminal.display(token)
    line += token
  }

  yield* terminal.display("\n")
  return line
})

// Run the main function
BunRuntime.runMain(
  Effect
    .scoped(program)
    .pipe(
      Effect.provide(Logger.minimumLogLevel(LogLevel.Info)),
      Effect.provide(BunTerminal.layer),
    )
);
