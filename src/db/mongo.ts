import { MongoClient, type Db } from "mongodb";

import { env } from "../config/env.js";
import { logger } from "../config/logger.js";

let client: MongoClient | undefined;
let database: Db | undefined;
let connected = false;

export type MongoReadiness = "ready" | "not_configured" | "disconnected";

export function isMongoConfigured(): boolean {
  return Boolean(env.mongodbUri);
}

export async function connectMongo(): Promise<Db | undefined> {
  if (!env.mongodbUri) {
    connected = false;
    database = undefined;
    return undefined;
  }

  if (client && database && connected) {
    return database;
  }

  if (!client) {
    client = new MongoClient(env.mongodbUri, {
      serverSelectionTimeoutMS: 5_000,
      connectTimeoutMS: 5_000,
      socketTimeoutMS: 10_000
    });
  }

  await client.connect();
  database = client.db(env.mongodbDbName);
  await database.command({ ping: 1 });
  connected = true;
  logger.info({ database: env.mongodbDbName }, "MongoDB connection established");

  return database;
}

export function getMongoDatabase(): Db {
  if (!database || !connected) {
    throw new Error("MongoDB is not connected");
  }

  return database;
}

export function getMongoReadiness(): MongoReadiness {
  if (!env.mongodbUri) {
    return "not_configured";
  }

  return connected ? "ready" : "disconnected";
}

export async function disconnectMongo(): Promise<void> {
  if (!client) {
    connected = false;
    database = undefined;
    return;
  }

  await client.close();
  client = undefined;
  database = undefined;
  connected = false;
  logger.info("MongoDB connection closed");
}
