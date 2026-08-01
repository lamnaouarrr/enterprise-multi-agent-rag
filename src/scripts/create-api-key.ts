import { generateApiKey, hashApiKey } from "../auth/api-key.js";
import { MongoApiKeyRepository } from "../auth/mongo-api-key.repository.js";
import { initializeDocumentIndexes } from "../db/indexes.js";
import { connectMongo, disconnectMongo } from "../db/mongo.js";
import {
  parseCliArguments,
  reportCliError,
  stringArgument,
  validateTenantId
} from "./cli-utils.js";

async function main(): Promise<void> {
  const args = parseCliArguments(process.argv.slice(2));
  const tenantId = validateTenantId(stringArgument(args, "tenant", true) ?? "");
  const label = stringArgument(args, "label") ?? "default";
  if (!/^[A-Za-z0-9_. -]{1,100}$/.test(label)) {
    throw new Error("API key label is invalid");
  }
  const database = await connectMongo();
  if (!database) throw new Error("MongoDB is not configured");
  await initializeDocumentIndexes(database);
  const apiKey = generateApiKey();
  await new MongoApiKeyRepository().create({
    tenantId,
    keyHash: hashApiKey(apiKey),
    label,
    createdAt: new Date()
  });
  process.stdout.write(
    `${JSON.stringify({
      tenantId,
      label,
      apiKey,
      warning: "Store this key securely. It will not be shown again."
    })}\n`
  );
}

main()
  .catch(reportCliError)
  .finally(async () => {
    await disconnectMongo();
  });
