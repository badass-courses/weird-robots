import { Predicate, Schema } from "effect";

type FetchHandler = (request: Request) => Promise<Response>;

export const WorkerModule = Schema.Struct({
  default: Schema.Struct({
    fetch: Schema.declare((input): input is FetchHandler =>
      Predicate.isFunction(input)
    ),
  }),
});

// @effect-diagnostics-next-line asyncFunction:off -- Call the emitted Worker's native Fetch API.
export const fetchFromWorker = async (
  { default: worker }: typeof WorkerModule.Type,
  request: Request
) => {
  const response: unknown = await worker.fetch(request);

  if (!(response instanceof Response)) {
    throw new TypeError("Vite Worker did not return a Response");
  }

  return response;
};
