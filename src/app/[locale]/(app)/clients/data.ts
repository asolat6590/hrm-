import "server-only";
import { and, asc, eq, ne, sql } from "drizzle-orm";
import { db, schema } from "@/db";

export async function listClients() {
  return db
    .select({
      id: schema.clients.id,
      name: schema.clients.name,
      phone: schema.clients.phone,
      address: schema.clients.address,
      lat: schema.clients.lat,
      lng: schema.clients.lng,
      openRequests: sql<number>`count(${schema.requests.id})`,
    })
    .from(schema.clients)
    .leftJoin(
      schema.requests,
      and(
        eq(schema.requests.clientId, schema.clients.id),
        ne(schema.requests.status, "done"),
      ),
    )
    .groupBy(schema.clients.id)
    .orderBy(asc(schema.clients.name));
}

export type ClientRow = Awaited<ReturnType<typeof listClients>>[number];

export function getClient(id: string) {
  return db.query.clients.findFirst({ where: eq(schema.clients.id, id) });
}
