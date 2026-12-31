import { ConflictException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../../../prisma.service.js";

type FeeAccountInput = { studentId: string; academicYearId: string; amountDue: number };
type PaymentInput = { amount: number; payerName: string; method: "CASH" | "BANK_TRANSFER" | "MOBILE_MONEY" | "CHEQUE" | "OTHER"; reference?: string | undefined };

@Injectable()
export class SchoolFeesService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async list(tenantId: string, academicYearId?: string, queryRaw?: string) {
    const query = queryRaw?.trim().slice(0, 100);
    const accounts = await this.prisma.withTenant(tenantId, (tx) => tx.feeAccount.findMany({
      where: { tenantId, ...(academicYearId ? { academicYearId } : {}), ...(query ? { student: { OR: [{ matricule: { contains: query, mode: "insensitive" } }, { givenName: { contains: query, mode: "insensitive" } }, { familyName: { contains: query, mode: "insensitive" } }] } } : {}) },
      select: { id: true, studentId: true, academicYearId: true, amountDue: true, currency: true, student: { select: { matricule: true, givenName: true, familyName: true, enrollments: { where: { status: "ACTIVE" }, take: 1, select: { schoolClass: { select: { name: true } } } } } }, academicYear: { select: { name: true } }, payments: { orderBy: { createdAt: "desc" }, select: { id: true, amount: true, method: true, reference: true, payerName: true, recordedBy: true, status: true, reversalReason: true, createdAt: true } } }, orderBy: [{ student: { familyName: "asc" } }, { student: { givenName: "asc" } }], take: 500,
    }));
    const recorderIds = [...new Set(accounts.flatMap((account) => account.payments.map((payment) => payment.recordedBy)))];
    const recorders = recorderIds.length ? await this.prisma.withTenant(tenantId, (tx) => tx.tenantMember.findMany({ where: { tenantId, id: { in: recorderIds } }, select: { id: true, fullName: true } })) : [];
    const recorderNames = new Map(recorders.map((recorder) => [recorder.id, recorder.fullName]));
    return { data: accounts.map((account) => { const paid = account.payments.filter((payment) => payment.status === "POSTED").reduce((sum, payment) => sum + Number(payment.amount), 0); return { id: account.id, studentId: account.studentId, academicYearId: account.academicYearId, academicYear: account.academicYear.name, studentName: `${account.student.givenName} ${account.student.familyName}`, matricule: account.student.matricule, className: account.student.enrollments[0]?.schoolClass.name ?? null, amountDue: Number(account.amountDue), amountPaid: paid, balance: Math.max(0, Number(account.amountDue) - paid), currency: account.currency, payments: account.payments.map((payment) => ({ ...payment, recordedByName: recorderNames.get(payment.recordedBy) ?? null, amount: Number(payment.amount) })) }; }) };
  }

  async upsertAccount(tenantId: string, actorId: string, requestId: string, input: FeeAccountInput) {
    return this.prisma.withTenantSerializable(tenantId, async (tx) => {
      const [student, year] = await Promise.all([tx.student.findFirst({ where: { id: input.studentId, tenantId }, select: { id: true } }), tx.academicYear.findFirst({ where: { id: input.academicYearId, tenantId }, select: { id: true } })]);
      if (!student || !year) throw new NotFoundException({ code: "FEE_CONTEXT_NOT_FOUND" });
      const account = await tx.feeAccount.upsert({ where: { tenantId_studentId_academicYearId: { tenantId, studentId: student.id, academicYearId: year.id } }, create: { tenantId, studentId: student.id, academicYearId: year.id, amountDue: input.amountDue }, update: { amountDue: input.amountDue } });
      await tx.auditEvent.create({ data: { tenantId, actorId, action: "FEE_ACCOUNT_CONFIGURED", targetType: "FeeAccount", targetId: account.id, requestId, metadata: { studentId: student.id, academicYearId: year.id } } });
      return { data: account };
    });
  }

  async recordPayment(tenantId: string, actorId: string, requestId: string, accountId: string, input: PaymentInput) {
    return this.prisma.withTenantSerializable(tenantId, async (tx) => {
      const account = await tx.feeAccount.findFirst({ where: { id: accountId, tenantId }, select: { id: true, amountDue: true, payments: { where: { status: "POSTED" }, select: { amount: true } } } });
      if (!account) throw new NotFoundException({ code: "FEE_ACCOUNT_NOT_FOUND" });
      const paid = account.payments.reduce((sum, payment) => sum + Number(payment.amount), 0);
      if (paid + input.amount > Number(account.amountDue)) throw new ConflictException({ code: "PAYMENT_EXCEEDS_BALANCE", message: "Payment cannot exceed the current account balance." });
      const payment = await tx.feePayment.create({ data: { tenantId, accountId, amount: input.amount, payerName: input.payerName, method: input.method, ...(input.reference ? { reference: input.reference } : {}), recordedBy: actorId }, select: { id: true, amount: true, payerName: true, method: true, reference: true, status: true, createdAt: true } });
      await tx.auditEvent.create({ data: { tenantId, actorId, action: "FEE_PAYMENT_RECORDED", targetType: "FeePayment", targetId: payment.id, requestId, metadata: { accountId, amount: input.amount, payerName: input.payerName, method: input.method } } });
      return { data: { ...payment, amount: Number(payment.amount), receiptNumber: `R-${payment.id.slice(0, 8).toUpperCase()}` } };
    });
  }

  async reversePayment(tenantId: string, actorId: string, requestId: string, paymentId: string, reason: string) {
    return this.prisma.withTenantSerializable(tenantId, async (tx) => {
      const changed = await tx.feePayment.updateMany({ where: { id: paymentId, tenantId, status: "POSTED" }, data: { status: "REVERSED", reversedBy: actorId, reversalReason: reason, reversedAt: new Date() } });
      if (changed.count !== 1) throw new ConflictException({ code: "PAYMENT_NOT_REVERSIBLE" });
      await tx.auditEvent.create({ data: { tenantId, actorId, action: "FEE_PAYMENT_REVERSED", targetType: "FeePayment", targetId: paymentId, reason, requestId } });
      return { data: { id: paymentId, status: "REVERSED" } };
    });
  }
}
