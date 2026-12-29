import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import dotenv from "dotenv";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, type Prisma } from "../src/generated/prisma/client.js";

dotenv.config({ path: "../../.env.test" });
const connectionString = process.env.TEST_DATABASE_URL;

test("PostgreSQL row-level security isolates student records by tenant", { skip: !connectionString }, async () => {
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: connectionString! }) });
  const tenantA = randomUUID();
  const tenantB = randomUUID();
  const createTenant = async (id: string, suffix: string) => prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT set_config('app.tenant_id', ${id}, true)`;
    return tx.tenant.create({ data: { id, code: `IT${suffix}`, slug: `integration-${suffix}-${id.slice(0, 8)}`, name: `Integration ${suffix}`, town: "Test town", region: "Test region", division: "Test division" }, select: { id: true } });
  });
  const withTenant = async <T>(tenantId: string, operation: (tx: Prisma.TransactionClient) => Promise<T>) => prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT set_config('app.tenant_id', ${tenantId}, true)`;
    return operation(tx);
  });
  try {
    await createTenant(tenantA, `A${tenantA.slice(0, 6)}`);
    await createTenant(tenantB, `B${tenantB.slice(0, 6)}`);
    await withTenant(tenantA, (tx) => tx.student.create({ data: { tenantId: tenantA, matricule: "RLS-ONLY-A", givenName: "Tenant", familyName: "A" }, select: { id: true } }));
    await withTenant(tenantB, (tx) => tx.student.create({ data: { tenantId: tenantB, matricule: "RLS-ONLY-B", givenName: "Tenant", familyName: "B" }, select: { id: true } }));

    const ownRows = await withTenant(tenantA, (tx) => tx.student.findMany({ where: { matricule: "RLS-ONLY-A" }, select: { tenantId: true, matricule: true } }));
    const foreignRows = await withTenant(tenantB, (tx) => tx.student.findMany({ where: { matricule: "RLS-ONLY-A" }, select: { tenantId: true, matricule: true } }));
    const reverseForeignRows = await withTenant(tenantA, (tx) => tx.student.findMany({ where: { matricule: "RLS-ONLY-B" }, select: { tenantId: true, matricule: true } }));
    const crossTenantUpdate = await withTenant(tenantA, (tx) => tx.student.updateMany({ where: { tenantId: tenantB, matricule: "RLS-ONLY-B" }, data: { familyName: "Changed" } }));

    assert.equal(ownRows.length, 1);
    assert.equal(ownRows[0]?.tenantId, tenantA);
    assert.deepEqual(foreignRows, []);
    assert.deepEqual(reverseForeignRows, []);
    assert.equal(crossTenantUpdate.count, 0);
    await assert.rejects(withTenant(tenantA, (tx) => tx.student.create({ data: { tenantId: tenantB, matricule: "RLS-CROSS-WRITE", givenName: "Wrong", familyName: "Tenant" } })));
  } finally {
    for (const tenantId of [tenantA, tenantB]) {
      await withTenant(tenantId, async (tx) => {
        await tx.student.deleteMany({ where: { tenantId } });
        await tx.tenant.deleteMany({ where: { id: tenantId } });
      }).catch(() => undefined);
    }
    await prisma.$disconnect();
  }
});
