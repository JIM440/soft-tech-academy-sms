import "reflect-metadata";
import "./load-env.js";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { AppModule } from "./app.module.js";

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.useBodyParser("json", { limit: "8mb" });
  const helmetModule = await import("helmet");
  const helmet = (helmetModule as unknown as {
    default: (options: { crossOriginResourcePolicy: { policy: "cross-origin" } }) => (...args: any[]) => void;
  }).default;
  app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
  const origins = (process.env.WEB_ORIGINS ?? "http://localhost:3000").split(",").map((value) => value.trim());
  app.enableCors({ origin: origins, credentials: true, methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"] });
  app.setGlobalPrefix("api");
  const config = new DocumentBuilder().setTitle("SoftTech School Management System API").setDescription("Versioned API for the school management platform").setVersion("1.0").build();
  SwaggerModule.setup("api/docs", app, SwaggerModule.createDocument(app, config));
  await app.listen(Number(process.env.PORT ?? 4000), "0.0.0.0");
}

void bootstrap();
