import "dotenv/config";
import express, { type Express, type Request, Response, NextFunction } from "express";
import { registerRoutes } from "./routes";
import { serveStatic } from "./static";
import { createServer } from "http";
import { seedDatabase } from "./seed";

// Log uncaught errors to Cursor terminal so you see them when running npm run dev
process.on("uncaughtException", (err) => {
  console.error("\n[ERROR] Uncaught exception (server):");
  console.error(err);
  console.error(err.stack ?? "");
});
process.on("unhandledRejection", (reason, promise) => {
  console.error("\n[ERROR] Unhandled rejection (server):");
  console.error("Reason:", reason);
  console.error("Promise:", promise);
});

declare module "http" {
  interface IncomingMessage {
    rawBody: unknown;
  }
}

export function log(message: string, source = "express") {
  const formattedTime = new Date().toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });

  console.log(`${formattedTime} [${source}] ${message}`);
}

type AppResult = { app: Express; httpServer: ReturnType<typeof createServer> };
let initPromise: Promise<AppResult> | null = null;

async function init(): Promise<AppResult> {
  if (!initPromise) {
    initPromise = (async () => {
      const app = express();
      const httpServer = createServer(app);

      app.use(
        express.json({
          verify: (req, _res, buf) => {
            req.rawBody = buf;
          },
        }),
      );

      app.use(express.urlencoded({ extended: false }));

      app.use((req, res, next) => {
        const start = Date.now();
        const path = req.path;

        res.on("finish", () => {
          const duration = Date.now() - start;
          if (path.startsWith("/api")) {
            log(`${req.method} ${path} ${res.statusCode} in ${duration}ms`);
          }
        });

        next();
      });

      await registerRoutes(httpServer, app);

      await seedDatabase().catch(console.error);

      app.use((err: any, _req: Request, res: Response, next: NextFunction) => {
        const status = err.status || err.statusCode || 500;
        const message = err.message || "Internal Server Error";

        console.error("\n[ERROR] Express error (request failed):");
        console.error(err.message);
        if (err.stack) console.error(err.stack);

        if (res.headersSent) {
          return next(err);
        }

        return res.status(status).json({ message });
      });

      if (process.env.NODE_ENV === "production") {
        serveStatic(app);
      } else {
        const { setupVite } = await import("./vite");
        await setupVite(httpServer, app);
      }

      return { app, httpServer };
    })();
  }
  return initPromise;
}

/** Returns the Express app after routes and middleware are ready. Used by Vercel serverless. */
export function getApp(): Promise<Express> {
  return init().then(({ app }) => app);
}

// When not on Vercel, start the HTTP server
if (!process.env.VERCEL) {
  init().then(({ httpServer }) => {
    const port = parseInt(process.env.PORT || "5000", 10);
    httpServer.listen(
      {
        port,
        host: process.env.NODE_ENV === "production" ? "0.0.0.0" : "127.0.0.1",
      },
      () => {
        log(`serving on port ${port}`);
      },
    );
  });
}
