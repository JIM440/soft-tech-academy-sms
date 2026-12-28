ALTER TABLE "ParentStudentAccess" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "ParentStudentAccess"
  USING ("tenantId" = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);