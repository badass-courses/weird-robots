import { createClientEntrypoint } from "alchemy-fatedb/worker";

export * from "alchemy-fatedb/worker";

export { default } from "alchemy-fatedb/worker";

export class JoelBuildWebClient extends createClientEntrypoint(
  "joel-build-web"
) {}
