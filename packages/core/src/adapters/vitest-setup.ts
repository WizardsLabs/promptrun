/** Vitest setup file: default the adapter judge to mock unless overridden. */
import { setAdapterJudge } from "./session.js";

setAdapterJudge({ provider: "mock", votes: 1 });
