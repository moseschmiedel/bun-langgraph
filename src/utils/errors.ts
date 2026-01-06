import type { Signal } from "@effect/platform/CommandExecutor";
import { Data } from "effect";

export class InvalidInputError extends Data.TaggedError("InvalidInputError")<{ reason: string }> {}
export class MissingMessageError extends Data.TaggedError("MissingMessageError")<{}> {}
export class SystemSignalError extends Data.TaggedError("SystemSignalError")<{ signal: Signal }> {}
