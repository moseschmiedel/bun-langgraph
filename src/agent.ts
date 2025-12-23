import { StateGraph, START, END } from "@langchain/langgraph";
import { AIMessage, type BaseMessage } from "@langchain/core/messages";
import * as readline from "readline";

import { AgentState } from "./utils/state";
import { CheckerNode, OrderNode, RetrievalNode } from "./utils/nodes";

// Node names as constants
const CHECKER = "checker";
const RETRIEVAL = "retrieval";
const ORDER_FORM = "order_form";

// Create node instances
const checkerNode = CheckerNode();
const orderNode = OrderNode();
const retrievalNode = RetrievalNode();

// Build the graph
const graph = new StateGraph(AgentState)
  .addNode(CHECKER, checkerNode.invoke)
  .addNode(RETRIEVAL, retrievalNode.invoke)
  .addNode(ORDER_FORM, orderNode.invoke)
  .addEdge(START, CHECKER)
  .addEdge(RETRIEVAL, ORDER_FORM)
  .addEdge(ORDER_FORM, END)
  .addConditionalEdges(CHECKER, checkerNode.route, {
    [RETRIEVAL]: RETRIEVAL,
    [END]: END,
  })
  .compile();

// Helper function to read input from console
async function readInput(prompt: string): Promise<string> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  return new Promise((resolve) => {
    rl.question(prompt, (answer) => {
      rl.close();
      resolve(answer);
    });
  });
}

// Helper function to get the last AI message content
function getLastAIMessageContent(messages: BaseMessage[]): string | undefined {
  const aiMessages = messages.filter((m) => m instanceof AIMessage);
  if (aiMessages.length === 0) {
    return undefined;
  }
  const lastMessage = aiMessages[aiMessages.length - 1];
  if (!lastMessage) {
    return undefined;
  }
  const content = lastMessage.content;
  return typeof content === "string" ? content : JSON.stringify(content);
}

// Main function
async function main() {
  // START DIALOGUE: first message
  console.log(
    "-- Chatbot:",
    "Hi! I am a pizza bot. I can help you order a pizza. What would you like to order?",
  );

  const initialInput = await readInput("-> Your response: ");

  let outputs = await graph.invoke({
    input: initialInput,
    messages: [],
    active_order: false,
    ended: false,
    message_is_valid: false,
    pizzas: new Map(),
    user_name: undefined,
    current_pizza_name: undefined,
  });

  while (true) {
    // Print chatbot response
    const lastMessage = getLastAIMessageContent(outputs.messages);
    if (lastMessage) {
      console.log("-- Chatbot:", lastMessage);
    }

    // Check if the conversation has ended
    if (outputs.ended) {
      break;
    }

    const input = await readInput("-> Your response: ");

    outputs = await graph.invoke({
      input: input,
      messages: outputs.messages,
      active_order: outputs.active_order,
      ended: outputs.ended,
      message_is_valid: outputs.message_is_valid,
      pizzas: outputs.pizzas,
      user_name: outputs.user_name,
      current_pizza_name: outputs.current_pizza_name,
    });
  }
}

// Run the main function
main().catch(console.error);
