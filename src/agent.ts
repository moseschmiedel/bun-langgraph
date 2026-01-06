import { StateGraph, START, END } from "@langchain/langgraph";
import { AIMessage, type BaseMessage } from "@langchain/core/messages";

import { AgentState, getLastAIMessageContent } from "./utils/state";
import { OrderNode, RetrievalNode, ValidationNode } from "./utils/nodes";
import { InvalidInputError, SystemSignalError } from "./utils/errors";
import { Effect, Either, Logger, LogLevel, Option } from "effect";
import { Terminal } from "@effect/platform"
import { BunRuntime, BunTerminal } from "@effect/platform-bun";
import { readLine } from "./utils/readline";

// Node names as constants
const CHECKER = "checker";
const RETRIEVAL = "retrieval";
const ORDER_FORM = "order_form";


const KEYWORDS: string[] = ["order", "pizza"]
const KEYWORDS_STR = KEYWORDS.map(k => `'${k}'`).join(", ");
function validatePizzaOrder(msg: BaseMessage) {
  const msgContent = msg.content.toString().toLowerCase();
  for (const keyword of KEYWORDS) {
    if (!msgContent.includes(keyword)) {
      return Effect.fail(new InvalidInputError({ reason: `Expected keyword '${keyword}' was not found. All of [${KEYWORDS_STR}] must occur at least once in your input!` }))
    }
  }

  return Effect.succeed({});
}



const program = Effect.gen(function* () {
  // Create node instances
  const orderNode = OrderNode();
  const retrievalNode = RetrievalNode();

  // Build the graph
  const graph = new StateGraph(AgentState)
    .addNode(CHECKER, ValidationNode(validatePizzaOrder, { successNode: RETRIEVAL, errorNode: END}), { ends: [RETRIEVAL, END]})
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


// Run the main function
BunRuntime.runMain(
  Effect
    .scoped(program)
    .pipe(
      Effect.provide(Logger.minimumLogLevel(LogLevel.Info)),
      Effect.provide(BunTerminal.layer),
    )
);
